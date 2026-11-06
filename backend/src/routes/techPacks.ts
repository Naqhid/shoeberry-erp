// @ts-nocheck
import { Router } from "express";
import multer from "multer";
import { pool } from "../db.js";
import { requireAuth } from "../auth.js";

const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype === "application/pdf") cb(null, true);
    else cb(new Error("Only PDF files can be uploaded as the tech pack."));
  },
});

// Only these statuses may be edited. Submitted / Pending Approval / Approved / Released packs are locked.
const EDITABLE = ["Draft", "Changes Required"];
const IN_FLIGHT = ["Draft", "Changes Required", "Submitted", "Pending Approval"];
const pad = (n) => String(n).padStart(2, "0");
const isPdf = (buffer) => buffer.subarray(0, 5).toString("latin1") === "%PDF-";

const parseJson = (value, fallback) => {
  if (value == null) return fallback;
  if (typeof value !== "string") return value;
  try { return JSON.parse(value); } catch { return fallback; }
};

// The PDF itself (pdf_data) is never selected here, only its size.
const SELECT = `SELECT p.id, p.style_id, p.customer, s.brand AS style_brand, p.revision, p.tech_spec_id, p.prepared_by, p.revision_notes, p.status, p.pdf_name,
  OCTET_LENGTH(p.pdf_data) AS pdf_size, p.approval_comment, p.approvals, p.released_at, p.released_by,
  p.created_at, p.updated_at, s.style_number, s.style_name, ts.revision AS spec_revision
  FROM tech_packs p
  JOIN styles s ON s.id = p.style_id
  LEFT JOIN tech_specifications ts ON ts.id = p.tech_spec_id`;

const shape = (row) => ({
  id: Number(row.id),
  styleId: Number(row.style_id),
  // Falls back to the style's brand for packs saved before the customer field existed.
  customer: row.customer || row.style_brand || "",
  styleNumber: row.style_number,
  styleName: row.style_name,
  revision: Number(row.revision),
  techSpecId: row.tech_spec_id ? Number(row.tech_spec_id) : null,
  techSpecRevision: row.spec_revision ? Number(row.spec_revision) : null,
  preparedBy: row.prepared_by || "",
  revisionNotes: row.revision_notes || "",
  status: row.status,
  pdfName: row.pdf_name || null,
  pdfSize: Number(row.pdf_size || 0),
  pdfUrl: row.pdf_size ? `/api/tech-packs/${row.id}/pdf?v=${new Date(row.updated_at).getTime()}` : null,
  approvals: parseJson(row.approvals, []),
  approvalComment: row.approval_comment || "",
  releasedAt: row.released_at || null,
  releasedBy: row.released_by || null,
  updatedAt: row.updated_at,
});

const loadOne = async (id) => {
  const [rows] = await pool.query(`${SELECT} WHERE p.id = ?`, [id]);
  return rows[0] ? shape(rows[0]) : null;
};

// A pack revision always references the latest approved tech specification at the time it is saved.
const latestApprovedSpecId = async (styleId) => {
  const [rows] = await pool.query(
    "SELECT id FROM tech_specifications WHERE style_id = ? AND status = 'Approved' ORDER BY revision DESC LIMIT 1", [styleId]);
  return rows[0] ? Number(rows[0].id) : null;
};

// Without ?page= returns a plain array (optionally ?styleId=, newest revision first).
// With ?page= returns { data, pagination } for the saved tech packs table.
router.get("/", async (req, res) => {
  try {
    const conds = [];
    const params = [];
    if (req.query.styleId) { conds.push("p.style_id = ?"); params.push(Number(req.query.styleId)); }
    const search = String(req.query.search || "").trim();
    if (search) {
      conds.push("(s.style_number LIKE ? OR s.style_name LIKE ? OR p.status LIKE ? OR p.prepared_by LIKE ? OR p.customer LIKE ?)");
      params.push(...Array(5).fill(`%${search}%`));
    }
    const where = conds.length ? `WHERE ${conds.join(" AND ")}` : "";
    const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 500);

    if (req.query.page !== undefined) {
      const page = Math.max(Number(req.query.page) || 1, 1);
      const [countRows] = await pool.query(
        `SELECT COUNT(*) AS total FROM tech_packs p JOIN styles s ON s.id = p.style_id ${where}`, params);
      const total = Number(countRows[0]?.total || 0);
      const [rows] = await pool.query(
        `${SELECT} ${where} ORDER BY p.updated_at DESC, p.id DESC LIMIT ? OFFSET ?`,
        [...params, limit, (page - 1) * limit]);
      return res.json({ data: rows.map(shape), pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) } });
    }

    const order = req.query.styleId ? "p.revision DESC" : "p.updated_at DESC, p.id DESC";
    const [rows] = await pool.query(`${SELECT} ${where} ORDER BY ${order} LIMIT ?`, [...params, limit]);
    res.json(rows.map(shape));
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not fetch tech packs. Run 011_tech_packs.sql." });
  }
});

// Pack contents checklist for a style, worked out from the data that already exists for it.
router.get("/readiness", async (req, res) => {
  try {
    const styleId = Number(req.query.styleId);
    if (!styleId) return res.status(400).json({ error: "styleId is required." });
    const [styles] = await pool.query("SELECT style_number, construction, size_range FROM styles WHERE id = ?", [styleId]);
    if (!styles.length) return res.status(404).json({ error: "Style not found." });
    const style = styles[0];
    const [cw] = await pool.query(
      "SELECT COUNT(*) AS total, COALESCE(SUM(image_data IS NOT NULL), 0) AS with_image FROM style_colourways WHERE style_id = ?", [styleId]);
    const [bom] = await pool.query("SELECT COUNT(*) AS total FROM bom_lines WHERE style_id = ?", [styleId]);
    const [specs] = await pool.query(
      "SELECT revision, checklist FROM tech_specifications WHERE style_id = ? AND status = 'Approved' ORDER BY revision DESC LIMIT 1", [styleId]);

    const colourways = Number(cw[0]?.total || 0);
    const images = Number(cw[0]?.with_image || 0);
    const bomLines = Number(bom[0]?.total || 0);
    const spec = specs[0] || null;
    const specChecklist = spec ? parseJson(spec.checklist, {}) : {};
    const testingReady = Boolean(spec && specChecklist.performance && specChecklist.packaging);

    const items = [
      { key: "cover", label: "Cover & style reference", ready: true, detail: style.style_number },
      { key: "images", label: "Design sketches / product images", ready: images > 0, detail: images ? `${images} image${images === 1 ? "" : "s"} in the colourway library` : "No colourway images yet" },
      { key: "colourways", label: "Colourways & material swatches", ready: colourways > 0, detail: colourways ? `${colourways} colourway${colourways === 1 ? "" : "s"}` : "No colourways yet" },
      { key: "spec", label: "Technical specification", ready: Boolean(spec), detail: spec ? `Revision ${pad(spec.revision)} approved` : "No approved revision" },
      { key: "bom", label: "BOM & component details", ready: bomLines > 0, detail: bomLines ? `${bomLines} BOM line${bomLines === 1 ? "" : "s"}` : "No BOM lines yet" },
      { key: "construction", label: "Construction / operation details", ready: Boolean(style.construction), detail: style.construction || "Construction not set on the style" },
      { key: "sizes", label: "Size chart / grading", ready: Boolean(style.size_range), detail: style.size_range || "Size range not set on the style" },
      { key: "testing", label: "Testing / packaging requirements", ready: testingReady, detail: testingReady ? "Performance and packaging confirmed in the tech spec" : "Needs an approved tech spec with performance and packaging ticked" },
    ];
    res.json({ items });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not work out pack contents." });
  }
});

router.get("/:id", async (req, res) => {
  try {
    const pack = await loadOne(req.params.id);
    if (!pack) return res.status(404).json({ error: "Tech pack not found." });
    res.json(pack);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not fetch tech pack." });
  }
});

router.get("/:id/pdf", async (req, res) => {
  try {
    const [rows] = await pool.query("SELECT pdf_name, pdf_data FROM tech_packs WHERE id = ?", [req.params.id]);
    if (!rows.length || !rows[0].pdf_data) return res.status(404).json({ error: "No PDF uploaded for this tech pack." });
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `inline; filename*=UTF-8''${encodeURIComponent(rows[0].pdf_name || "tech-pack.pdf")}`);
    res.setHeader("Cache-Control", "private, max-age=3600");
    res.send(rows[0].pdf_data);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not retrieve the PDF." });
  }
});

// multipart/form-data: styleId, preparedBy, revisionNotes and an optional "pdf" file.
// Creates the next revision for the style as a Draft; the revision number is assigned by the server.
router.post("/", upload.single("pdf"), async (req, res) => {
  try {
    const b = req.body || {};
    const styleId = Number(b.styleId);
    if (!styleId) return res.status(400).json({ error: "Select a style before saving." });
    const file = req.file;
    if (file && !isPdf(file.buffer)) return res.status(400).json({ error: "The uploaded file is not a valid PDF." });
    const specId = await latestApprovedSpecId(styleId);
    const [result] = await pool.execute(
      `INSERT INTO tech_packs (style_id, customer, revision, tech_spec_id, prepared_by, revision_notes, status, pdf_name, pdf_mime, pdf_data)
       SELECT ?, ?, COALESCE(MAX(revision), 0) + 1, ?, ?, ?, 'Draft', ?, ?, ? FROM tech_packs WHERE style_id = ?`,
      [styleId, String(b.customer || "").trim(), specId, b.preparedBy || "", b.revisionNotes || "",
       file ? file.originalname : null, file ? file.mimetype : null, file ? file.buffer : null, styleId]
    );
    res.status(201).json(await loadOne(result.insertId));
  } catch (error) {
    console.error(error);
    if (error.code === "ER_NO_REFERENCED_ROW_2") return res.status(400).json({ error: "Selected style does not exist." });
    if (error.code === "ER_DUP_ENTRY") return res.status(409).json({ error: "That revision already exists. Reload and try again." });
    res.status(500).json({ error: "Could not save tech pack." });
  }
});

// Edits are only allowed while the pack is a Draft or has been returned for changes.
// The stored PDF is kept unless a new "pdf" file is sent.
router.put("/:id", upload.single("pdf"), async (req, res) => {
  try {
    const [cur] = await pool.query("SELECT style_id, status, revision FROM tech_packs WHERE id = ?", [req.params.id]);
    if (!cur.length) return res.status(404).json({ error: "Tech pack not found." });
    if (!EDITABLE.includes(cur[0].status)) {
      return res.status(409).json({ error: `Revision ${pad(cur[0].revision)} is ${cur[0].status} and locked. Create a new revision to make changes.` });
    }
    const file = req.file;
    if (file && !isPdf(file.buffer)) return res.status(400).json({ error: "The uploaded file is not a valid PDF." });
    const b = req.body || {};
    const sets = ["customer=?", "prepared_by=?", "revision_notes=?", "tech_spec_id=?"];
    const params = [String(b.customer || "").trim(), b.preparedBy || "", b.revisionNotes || "", await latestApprovedSpecId(cur[0].style_id)];
    if (file) {
      sets.push("pdf_name=?", "pdf_mime=?", "pdf_data=?");
      params.push(file.originalname, file.mimetype, file.buffer);
    }
    params.push(req.params.id);
    await pool.execute(`UPDATE tech_packs SET ${sets.join(", ")} WHERE id=?`, params);
    res.json(await loadOne(req.params.id));
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not update tech pack." });
  }
});

// Submit for approval: needs an uploaded PDF. Locks the pack and starts the approval chain.
router.post("/:id/submit", async (req, res) => {
  try {
    const approvals = parseJson(req.body?.approvals, []);
    if (!Array.isArray(approvals) || !approvals.length) return res.status(400).json({ error: "An approval chain is required." });
    const [cur] = await pool.query("SELECT style_id, status, revision, OCTET_LENGTH(pdf_data) AS pdf_size FROM tech_packs WHERE id = ?", [req.params.id]);
    if (!cur.length) return res.status(404).json({ error: "Tech pack not found." });
    if (!EDITABLE.includes(cur[0].status)) return res.status(409).json({ error: `Revision ${pad(cur[0].revision)} is already ${cur[0].status}.` });
    if (!Number(cur[0].pdf_size)) return res.status(400).json({ error: "Upload the tech pack PDF before submitting for approval." });
    await pool.execute(
      "UPDATE tech_packs SET status='Submitted', approvals=?, approval_comment='', tech_spec_id=? WHERE id=?",
      [JSON.stringify(approvals), await latestApprovedSpecId(cur[0].style_id), req.params.id]
    );
    res.json(await loadOne(req.params.id));
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not submit tech pack." });
  }
});

// Manual status change from the Tech Pack page. Allows moving between the
// workflow statuses without going through the approval actions.
const PACK_STATUSES = ["Draft", "Submitted", "Pending Approval", "Changes Required", "Approved", "Released"];
router.patch("/:id/status", async (req, res) => {
  try {
    const status = req.body?.status;
    if (!PACK_STATUSES.includes(status)) return res.status(400).json({ error: `Status must be one of: ${PACK_STATUSES.join(", ")}.` });
    const [cur] = await pool.query("SELECT id FROM tech_packs WHERE id = ?", [req.params.id]);
    if (!cur.length) return res.status(404).json({ error: "Tech pack not found." });
    // Clearing the release stamp if moved out of Released keeps the record consistent.
    if (status === "Released") {
      await pool.execute("UPDATE tech_packs SET status='Released', released_at=CURRENT_TIMESTAMP WHERE id=?", [req.params.id]);
    } else {
      await pool.execute("UPDATE tech_packs SET status=?, released_at=NULL, released_by=NULL WHERE id=?", [status, req.params.id]);
    }
    res.json(await loadOne(req.params.id));
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not update status." });
  }
});

// Role-based approval, same contract as the NPD, material and tech specification routes.
router.patch("/:id/approval", requireAuth, async (req, res) => {
  try {
    if (!req.user?.canApprove) return res.status(403).json({ error: "Your role is not permitted to approve requests." });
    const [cur] = await pool.query("SELECT status FROM tech_packs WHERE id = ?", [req.params.id]);
    if (!cur.length) return res.status(404).json({ error: "Tech pack not found." });
    if (!["Submitted", "Pending Approval"].includes(cur[0].status)) return res.status(409).json({ error: "This tech pack is not awaiting approval." });
    const b = req.body || {};
    const status = ["Pending Approval", "Approved", "Changes Required"].includes(b.status) ? b.status : "Pending Approval";
    const incoming = parseJson(b.approvals, []);
    const approvals = Array.isArray(incoming) ? incoming.map(step => {
      if (step && step.role === req.user.roleName && (step.status === "Approved" || step.status === "Changes Required")) {
        return { ...step, approver: req.user.employeeName, decidedBy: req.user.username, decidedAt: new Date().toISOString() };
      }
      return step;
    }) : incoming;
    await pool.execute("UPDATE tech_packs SET status=?, approval_comment=?, approvals=? WHERE id=?",
      [status, b.approvalComment || "", JSON.stringify(approvals), req.params.id]);
    res.json(await loadOne(req.params.id));
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not update approval." });
  }
});

// Releases an approved tech pack. Released packs are final.
router.post("/:id/release", requireAuth, async (req, res) => {
  try {
    if (!req.user?.canApprove) return res.status(403).json({ error: "Your role is not permitted to release tech packs." });
    const [cur] = await pool.query("SELECT status, revision FROM tech_packs WHERE id = ?", [req.params.id]);
    if (!cur.length) return res.status(404).json({ error: "Tech pack not found." });
    if (cur[0].status !== "Approved") return res.status(409).json({ error: "Only an approved tech pack can be released." });
    await pool.execute("UPDATE tech_packs SET status='Released', released_at=CURRENT_TIMESTAMP, released_by=? WHERE id=?",
      [req.user.employeeName, req.params.id]);
    res.json(await loadOne(req.params.id));
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not release tech pack." });
  }
});

// Starts the next revision from an approved or released one. The source revision is never modified.
// The new revision needs its own PDF and starts with blank revision notes.
router.post("/:id/revisions", async (req, res) => {
  try {
    const [rows] = await pool.query("SELECT style_id, customer, status, prepared_by FROM tech_packs WHERE id = ?", [req.params.id]);
    if (!rows.length) return res.status(404).json({ error: "Tech pack not found." });
    const src = rows[0];
    if (!["Approved", "Released"].includes(src.status)) {
      return res.status(409).json({ error: "Only an approved or released tech pack can be revised. Edit the current draft instead." });
    }
    const [open] = await pool.query(
      `SELECT revision FROM tech_packs WHERE style_id = ? AND status IN (${IN_FLIGHT.map(() => "?").join(",")}) LIMIT 1`,
      [src.style_id, ...IN_FLIGHT]
    );
    if (open.length) return res.status(409).json({ error: `Revision ${pad(open[0].revision)} is already in progress for this style.` });
    const [result] = await pool.execute(
      `INSERT INTO tech_packs (style_id, customer, revision, tech_spec_id, prepared_by, revision_notes, status)
       SELECT ?, ?, COALESCE(MAX(revision), 0) + 1, ?, ?, '', 'Draft' FROM tech_packs WHERE style_id = ?`,
      [src.style_id, src.customer || "", await latestApprovedSpecId(src.style_id), src.prepared_by || "", src.style_id]
    );
    res.status(201).json(await loadOne(result.insertId));
  } catch (error) {
    console.error(error);
    res.status(error.code === "ER_DUP_ENTRY" ? 409 : 500).json({ error: "Could not create a new revision." });
  }
});

router.use((error, _req, res, _next) => {
  const message = error.code === "LIMIT_FILE_SIZE" ? "The PDF must be 15 MB or smaller." : (error.message || "Invalid request.");
  res.status(400).json({ error: message });
});

export default router;
