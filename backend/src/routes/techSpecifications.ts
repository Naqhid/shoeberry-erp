// @ts-nocheck
import { Router } from "express";
import { pool } from "../db.js";
import { requireAuth } from "../auth.js";

const router = Router();
// Only these statuses may be edited. Submitted / Pending Approval / Approved revisions are locked.
const EDITABLE = ["Draft", "Changes Required"];
const IN_FLIGHT = ["Draft", "Changes Required", "Submitted", "Pending Approval"];

const parseJson = (value, fallback) => {
  if (value == null) return fallback;
  if (typeof value !== "string") return value;
  try { return JSON.parse(value); } catch { return fallback; }
};

const SELECT = `SELECT t.*, s.style_number, s.style_name
  FROM tech_specifications t JOIN styles s ON s.id = t.style_id`;

const shape = (row) => ({
  id: Number(row.id),
  styleId: Number(row.style_id),
  styleNumber: row.style_number,
  styleName: row.style_name,
  revision: Number(row.revision),
  lastModelCode: row.last_model_code || "",
  sizeRange: row.size_range || "",
  upperMaterial: row.upper_material || "",
  soleConstruction: row.sole_construction || "",
  checklist: parseJson(row.checklist, {}),
  engineeringNotes: row.engineering_notes || "",
  status: row.status,
  approvalComment: row.approval_comment || "",
  approvals: parseJson(row.approvals, []),
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

const contentOf = (b) => [
  b.lastModelCode || "", b.sizeRange || "", b.upperMaterial || "", b.soleConstruction || "",
  JSON.stringify(parseJson(b.checklist, {})), b.engineeringNotes || "",
];

const loadOne = async (id) => {
  const [rows] = await pool.query(`${SELECT} WHERE t.id = ?`, [id]);
  return rows[0] ? shape(rows[0]) : null;
};

// Without ?page= returns a plain array (optionally ?styleId=, newest revision first).
// With ?page= returns { data, pagination } for the saved-specifications table.
router.get("/", async (req, res) => {
  try {
    const conds = [];
    const params = [];
    if (req.query.styleId) { conds.push("t.style_id = ?"); params.push(Number(req.query.styleId)); }
    const search = String(req.query.search || "").trim();
    if (search) {
      conds.push("(s.style_number LIKE ? OR s.style_name LIKE ? OR t.status LIKE ? OR t.upper_material LIKE ?)");
      params.push(...Array(4).fill(`%${search}%`));
    }
    const where = conds.length ? `WHERE ${conds.join(" AND ")}` : "";
    const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 500);

    if (req.query.page !== undefined) {
      const page = Math.max(Number(req.query.page) || 1, 1);
      const [countRows] = await pool.query(
        `SELECT COUNT(*) AS total FROM tech_specifications t JOIN styles s ON s.id = t.style_id ${where}`, params);
      const total = Number(countRows[0]?.total || 0);
      const [rows] = await pool.query(
        `${SELECT} ${where} ORDER BY t.updated_at DESC, t.id DESC LIMIT ? OFFSET ?`,
        [...params, limit, (page - 1) * limit]);
      return res.json({ data: rows.map(shape), pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) } });
    }

    const order = req.query.styleId ? "t.revision DESC" : "t.updated_at DESC, t.id DESC";
    const [rows] = await pool.query(`${SELECT} ${where} ORDER BY ${order} LIMIT ?`, [...params, limit]);
    res.json(rows.map(shape));
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not fetch tech specifications. Run 009_tech_specifications.sql." });
  }
});

router.get("/:id", async (req, res) => {
  try {
    const spec = await loadOne(req.params.id);
    if (!spec) return res.status(404).json({ error: "Tech specification not found." });
    res.json(spec);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not fetch tech specification." });
  }
});

// Creates the next revision for a style as a Draft. The revision number is assigned by the server.
router.post("/", async (req, res) => {
  try {
    const b = req.body || {};
    const styleId = Number(b.styleId);
    if (!styleId) return res.status(400).json({ error: "Select a style before saving." });
    const [result] = await pool.execute(
      `INSERT INTO tech_specifications
       (style_id, revision, last_model_code, size_range, upper_material, sole_construction, checklist, engineering_notes, status)
       SELECT ?, COALESCE(MAX(revision), 0) + 1, ?, ?, ?, ?, ?, ?, 'Draft'
       FROM tech_specifications WHERE style_id = ?`,
      [styleId, ...contentOf(b), styleId]
    );
    res.status(201).json(await loadOne(result.insertId));
  } catch (error) {
    console.error(error);
    if (error.code === "ER_NO_REFERENCED_ROW_2") return res.status(400).json({ error: "Selected style does not exist." });
    if (error.code === "ER_DUP_ENTRY") return res.status(409).json({ error: "That revision already exists. Reload and try again." });
    res.status(500).json({ error: "Could not save tech specification." });
  }
});

// Content edits are only allowed while the revision is a Draft or has been returned for changes.
router.put("/:id", async (req, res) => {
  try {
    const [cur] = await pool.query("SELECT status, revision FROM tech_specifications WHERE id = ?", [req.params.id]);
    if (!cur.length) return res.status(404).json({ error: "Tech specification not found." });
    if (!EDITABLE.includes(cur[0].status)) {
      return res.status(409).json({ error: `Revision ${String(cur[0].revision).padStart(2, "0")} is ${cur[0].status} and locked. Create a new revision to make changes.` });
    }
    await pool.execute(
      `UPDATE tech_specifications SET last_model_code=?, size_range=?, upper_material=?, sole_construction=?,
       checklist=?, engineering_notes=? WHERE id=?`,
      [...contentOf(req.body || {}), req.params.id]
    );
    res.json(await loadOne(req.params.id));
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not update tech specification." });
  }
});

// Submit for approval: locks the revision and starts the approval chain (steps supplied by the client).
router.post("/:id/submit", async (req, res) => {
  try {
    const approvals = parseJson(req.body?.approvals, []);
    if (!Array.isArray(approvals) || !approvals.length) return res.status(400).json({ error: "An approval chain is required." });
    const [cur] = await pool.query("SELECT status, revision FROM tech_specifications WHERE id = ?", [req.params.id]);
    if (!cur.length) return res.status(404).json({ error: "Tech specification not found." });
    if (!EDITABLE.includes(cur[0].status)) {
      return res.status(409).json({ error: `Revision ${String(cur[0].revision).padStart(2, "0")} is already ${cur[0].status}.` });
    }
    await pool.execute(
      "UPDATE tech_specifications SET status='Submitted', approvals=?, approval_comment='' WHERE id=?",
      [JSON.stringify(approvals), req.params.id]
    );
    res.json(await loadOne(req.params.id));
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not submit tech specification." });
  }
});

// Starts the next revision from an approved one. The approved revision itself is never modified.
router.post("/:id/revisions", async (req, res) => {
  try {
    const [rows] = await pool.query("SELECT * FROM tech_specifications WHERE id = ?", [req.params.id]);
    if (!rows.length) return res.status(404).json({ error: "Tech specification not found." });
    const src = rows[0];
    if (src.status !== "Approved") {
      return res.status(409).json({ error: "Only an approved revision can be revised. Edit the current draft instead." });
    }
    const [open] = await pool.query(
      `SELECT revision FROM tech_specifications WHERE style_id = ? AND status IN (${IN_FLIGHT.map(() => "?").join(",")}) LIMIT 1`,
      [src.style_id, ...IN_FLIGHT]
    );
    if (open.length) {
      return res.status(409).json({ error: `Revision ${String(open[0].revision).padStart(2, "0")} is already in progress for this style.` });
    }
    const [result] = await pool.execute(
      `INSERT INTO tech_specifications
       (style_id, revision, last_model_code, size_range, upper_material, sole_construction, checklist, engineering_notes, status)
       SELECT ?, COALESCE(MAX(revision), 0) + 1, ?, ?, ?, ?, ?, ?, 'Draft'
       FROM tech_specifications WHERE style_id = ?`,
      [src.style_id, src.last_model_code, src.size_range, src.upper_material, src.sole_construction,
       JSON.stringify(parseJson(src.checklist, {})), src.engineering_notes ?? null, src.style_id]
    );
    res.status(201).json(await loadOne(result.insertId));
  } catch (error) {
    console.error(error);
    res.status(error.code === "ER_DUP_ENTRY" ? 409 : 500).json({ error: "Could not create a new revision." });
  }
});

// Role-based approval, same contract as the NPD and material request routes.
router.patch("/:id/approval", requireAuth, async (req, res) => {
  try {
    if (!req.user?.canApprove) return res.status(403).json({ error: "Your role is not permitted to approve requests." });
    const [cur] = await pool.query("SELECT status FROM tech_specifications WHERE id = ?", [req.params.id]);
    if (!cur.length) return res.status(404).json({ error: "Tech specification not found." });
    if (!["Submitted", "Pending Approval"].includes(cur[0].status)) {
      return res.status(409).json({ error: "This revision is not awaiting approval." });
    }
    const b = req.body || {};
    const status = ["Pending Approval", "Approved", "Changes Required"].includes(b.status) ? b.status : "Pending Approval";
    const incoming = parseJson(b.approvals, []);
    const approvals = Array.isArray(incoming) ? incoming.map(step => {
      if (step && step.role === req.user.roleName && (step.status === "Approved" || step.status === "Changes Required")) {
        return { ...step, approver: req.user.employeeName, decidedBy: req.user.username, decidedAt: new Date().toISOString() };
      }
      return step;
    }) : incoming;
    await pool.execute(
      "UPDATE tech_specifications SET status=?, approval_comment=?, approvals=? WHERE id=?",
      [status, b.approvalComment || "", JSON.stringify(approvals), req.params.id]
    );
    res.json(await loadOne(req.params.id));
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not update approval." });
  }
});

export default router;
