// @ts-nocheck
import { Router } from "express";
import { pool } from "../db.js";
import { requireAuth } from "../auth.js";

const router = Router();

const parseJson = (value, fallback = []) => {
  if (value == null) return fallback;
  if (typeof value !== "string") return value;
  try { return JSON.parse(value); } catch { return fallback; }
};

function shape(row) {
  return {
    id: row.id,
    requestCode: row.request_code,
    materialName: row.material_name,
    materialType: row.material_type,
    supplier: row.supplier || "",
    customer: row.customer || "",
    colourReference: row.colour_reference || "",
    quantity: row.quantity || "",
    targetDate: row.target_date ? new Date(row.target_date).toISOString().slice(0, 10) : "",
    priority: row.priority,
    description: row.description || "",
    approvalComment: row.approval_comment || "",
    status: row.status,
    approvals: parseJson(row.approvals, []),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

router.get("/", async (req, res) => {
  try {
    const limit = Math.min(Math.max(Number(req.query.limit || 50), 1), 100);

    // Server-side pagination when ?page= is supplied: returns { data, pagination }.
    // Without ?page= the plain array is returned (used by Approvals & Release).
    if (req.query.page !== undefined) {
      const page = Math.max(Number(req.query.page) || 1, 1);
      const offset = (page - 1) * limit;
      const search = String(req.query.search || "").trim();
      const params = [];
      let where = "";
      if (search) {
        where = "WHERE request_code LIKE ? OR material_name LIKE ? OR material_type LIKE ? OR supplier LIKE ? OR status LIKE ?";
        params.push(...Array(5).fill(`%${search}%`));
      }
      const [countRows] = await pool.query(`SELECT COUNT(*) AS total FROM material_requests ${where}`, params);
      const total = Number(countRows[0]?.total || 0);
      const [rows] = await pool.query(
        `SELECT * FROM material_requests ${where} ORDER BY updated_at DESC, id DESC LIMIT ? OFFSET ?`,
        [...params, limit, offset]
      );
      return res.json({
        data: rows.map(shape),
        pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
      });
    }

    const [rows] = await pool.query(`SELECT * FROM material_requests ORDER BY updated_at DESC, id DESC LIMIT ?`, [limit]);
    res.json(rows.map(shape));
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not fetch material requests. Run 005_material_requests.sql." });
  }
});

router.get("/:id", async (req, res) => {
  try {
    const [rows] = await pool.query("SELECT * FROM material_requests WHERE id = ?", [req.params.id]);
    if (!rows.length) return res.status(404).json({ error: "Material request not found." });
    res.json(shape(rows[0]));
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not fetch material request." });
  }
});

router.post("/", async (req, res) => {
  try {
    const b = req.body || {};
    if (!b.requestCode || !b.materialName || !b.materialType) {
      return res.status(400).json({ error: "Request code, material name and material type are required." });
    }
    const [result] = await pool.execute(
      `INSERT INTO material_requests
       (request_code, material_name, material_type, supplier, customer, colour_reference,
        target_date, priority, description, approval_comment, status, approvals, quantity)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        b.requestCode, b.materialName, b.materialType, b.supplier || "", b.customer || "",
        b.colourReference || "", b.targetDate || null, b.priority || "Normal",
        b.description || "", b.approvalComment || "", b.status || "Draft",
        JSON.stringify(parseJson(b.approvals, [])), b.quantity || "",
      ]
    );
    const [rows] = await pool.query("SELECT * FROM material_requests WHERE id = ?", [result.insertId]);
    res.status(201).json(shape(rows[0]));
  } catch (error) {
    console.error(error);
    res.status(error.code === "ER_DUP_ENTRY" ? 409 : 500).json({
      error: error.code === "ER_DUP_ENTRY" ? "Request code already exists." : "Could not save material request."
    });
  }
});

router.put("/:id", async (req, res) => {
  try {
    const b = req.body || {};
    const [result] = await pool.execute(
      `UPDATE material_requests SET request_code=?, material_name=?, material_type=?, supplier=?,
       customer=?, colour_reference=?, target_date=?, priority=?, description=?, approval_comment=?,
       status=?, approvals=?, quantity=? WHERE id=?`,
      [
        b.requestCode, b.materialName, b.materialType, b.supplier || "", b.customer || "",
        b.colourReference || "", b.targetDate || null, b.priority || "Normal",
        b.description || "", b.approvalComment || "", b.status || "Draft",
        JSON.stringify(parseJson(b.approvals, [])), b.quantity || "", req.params.id,
      ]
    );
    if (!result.affectedRows) {
      const [exists] = await pool.query("SELECT id FROM material_requests WHERE id=?", [req.params.id]);
      if (!exists.length) return res.status(404).json({ error: "Material request not found." });
    }
    const [rows] = await pool.query("SELECT * FROM material_requests WHERE id = ?", [req.params.id]);
    res.json(shape(rows[0]));
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not update material request." });
  }
});

// Role-based approval — mirrors npd-requests. Only users whose role can approve, acting on the matching step.
router.patch("/:id/approval", requireAuth, async (req, res) => {
  try {
    if (!req.user?.canApprove) return res.status(403).json({ error: "Your role is not permitted to approve requests." });
    const b = req.body || {};
    const incoming = parseJson(b.approvals, []);
    const approvals = Array.isArray(incoming) ? incoming.map(step => {
      if (step && step.role === req.user.roleName && (step.status === "Approved" || step.status === "Changes Required")) {
        return { ...step, approver: req.user.employeeName, decidedBy: req.user.username, decidedAt: new Date().toISOString() };
      }
      return step;
    }) : incoming;

    const [result] = await pool.execute(
      "UPDATE material_requests SET status=?, approval_comment=?, approvals=? WHERE id=?",
      [b.status || "Pending Approval", b.approvalComment || "", JSON.stringify(approvals), req.params.id]
    );
    if (!result.affectedRows) return res.status(404).json({ error: "Material request not found." });
    const [rows] = await pool.query("SELECT * FROM material_requests WHERE id=?", [req.params.id]);
    res.json(shape(rows[0]));
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not update approval." });
  }
});

export default router;
