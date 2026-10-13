// @ts-nocheck
import { Router } from "express";
import multer from "multer";
import { pool } from "../db.js";
import { requireAuth } from "../auth.js";

const router = Router();
// Memory storage is intentional: uploaded image bytes are inserted directly into MySQL BLOB columns.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024, files: 10 },
  fileFilter: (_req, file, cb) => {
    if (["image/jpeg", "image/png", "image/webp", "image/gif"].includes(file.mimetype)) cb(null, true);
    else cb(new Error("Only JPEG, PNG, WEBP, or GIF images are accepted."));
  }
});

const parseJson = (value, fallback = []) => {
  if (value == null) return fallback;
  if (typeof value !== "string") return value;
  try { return JSON.parse(value); } catch { return fallback; }
};

function shapeRequest(row) {
  return {
    id: row.id,
    requestCode: row.request_code,
    customer: row.customer,
    category: row.category,
    requestType: row.request_type,
    targetDate: row.target_date ? new Date(row.target_date).toISOString().slice(0, 10) : "",
    customerStyle: row.customer_style,
    priority: row.priority,
    description: row.description || "",
    approvalComment: row.approval_comment || "",
    checklist: parseJson(row.checklist, {}),
    status: row.status,
    approvals: parseJson(row.approvals, []),
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

router.get("/", async (req, res) => {
  try {
    const limit = Math.min(Math.max(Number(req.query.limit || 50), 1), 100);
    const [rows] = await pool.query(
      `SELECT * FROM npd_requests ORDER BY updated_at DESC, id DESC LIMIT ?`, [limit]
    );
    res.json(rows.map(shapeRequest));
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not fetch NPD requests. Import the SQL schema and check database settings." });
  }
});

router.get("/:id", async (req, res) => {
  try {
    const [rows] = await pool.query("SELECT * FROM npd_requests WHERE id = ?", [req.params.id]);
    if (!rows.length) return res.status(404).json({ error: "NPD request not found." });
    const request = shapeRequest(rows[0]);
    const [images] = await pool.query(
      `SELECT id, file_name AS name, mime_type AS mimeType, view_type AS viewType,
              version_number AS versionNumber, OCTET_LENGTH(image_data) AS size,
              uploaded_at AS uploadedAt
       FROM npd_request_images WHERE npd_request_id = ? ORDER BY id`, [req.params.id]
    );
    request.attachments = images.map(image => ({ ...image, url: `/api/npd-requests/${req.params.id}/images/${image.id}` }));
    res.json(request);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not fetch NPD request." });
  }
});

router.post("/", async (req, res) => {
  try {
    const b = req.body || {};
    if (!b.requestCode || !b.customer || !b.category || !b.requestType) {
      return res.status(400).json({ error: "Request code, customer, product category and request type are required." });
    }
    const [result] = await pool.execute(
      `INSERT INTO npd_requests
       (request_code, customer, category, request_type, target_date, customer_style,
        priority, description, approval_comment, checklist, status, approvals)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        b.requestCode, b.customer, b.category, b.requestType, b.targetDate || null,
        b.customerStyle || "", b.priority || "Normal", b.description || "",
        b.approvalComment || "", JSON.stringify(parseJson(b.checklist, {})),
        b.status || "Draft", JSON.stringify(parseJson(b.approvals, []))
      ]
    );
    const [rows] = await pool.query("SELECT * FROM npd_requests WHERE id = ?", [result.insertId]);
    res.status(201).json(shapeRequest(rows[0]));
  } catch (error) {
    console.error(error);
    res.status(error.code === "ER_DUP_ENTRY" ? 409 : 500).json({
      error: error.code === "ER_DUP_ENTRY" ? "Request code already exists." : "Could not save NPD request."
    });
  }
});

router.put("/:id", async (req, res) => {
  try {
    const b = req.body || {};
    const [result] = await pool.execute(
      `UPDATE npd_requests SET request_code=?, customer=?, category=?, request_type=?,
       target_date=?, customer_style=?, priority=?, description=?, approval_comment=?,
       checklist=?, status=?, approvals=? WHERE id=?`,
      [
        b.requestCode, b.customer, b.category, b.requestType, b.targetDate || null,
        b.customerStyle || "", b.priority || "Normal", b.description || "",
        b.approvalComment || "", JSON.stringify(parseJson(b.checklist, {})),
        b.status || "Draft", JSON.stringify(parseJson(b.approvals, [])), req.params.id
      ]
    );
    if (!result.affectedRows) {
      const [exists] = await pool.query("SELECT id FROM npd_requests WHERE id=?", [req.params.id]);
      if (!exists.length) return res.status(404).json({ error: "NPD request not found." });
    }
    const [rows] = await pool.query("SELECT * FROM npd_requests WHERE id = ?", [req.params.id]);
    res.json(shapeRequest(rows[0]));
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not update NPD request." });
  }
});

router.patch("/:id/approval", requireAuth, async (req, res) => {
  try {
    if (!req.user?.canApprove) return res.status(403).json({ error: "Your role is not permitted to approve requests." });
    const b = req.body || {};
    // Stamp the acting approver onto the matching approval step (match by role name).
    const incoming = parseJson(b.approvals, []);
    const approvals = Array.isArray(incoming) ? incoming.map(step => {
      if (step && step.role === req.user.roleName && (step.status === "Approved" || step.status === "Changes Required")) {
        return { ...step, approver: req.user.employeeName, decidedBy: req.user.username, decidedAt: new Date().toISOString() };
      }
      return step;
    }) : incoming;

    const [result] = await pool.execute(
      "UPDATE npd_requests SET status=?, approval_comment=?, approvals=? WHERE id=?",
      [b.status || "Pending Approval", b.approvalComment || "",
       JSON.stringify(approvals), req.params.id]
    );
    if (!result.affectedRows) return res.status(404).json({ error: "NPD request not found." });
    const [rows] = await pool.query("SELECT * FROM npd_requests WHERE id=?", [req.params.id]);
    res.json(shapeRequest(rows[0]));
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not update approval." });
  }
});

// Uploads actual image bytes directly to image_data MEDIUMBLOB in MySQL.
// FormData field: images; optional parallel fields viewTypes (e.g. "Reference shoe", "Design sketch").
router.post("/:id/attachments", upload.array("images", 10), async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const [requests] = await conn.query("SELECT id FROM npd_requests WHERE id=?", [req.params.id]);
    if (!requests.length) return res.status(404).json({ error: "Save the NPD request before uploading images." });
    const files = req.files || [];
    if (!files.length) return res.status(400).json({ error: "Select at least one image." });

    await conn.beginTransaction();
    const created = [];
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const rawView = req.body.viewTypes;
      const viewType = Array.isArray(rawView) ? (rawView[i] || "Reference") : (rawView || "Reference");
      const [result] = await conn.execute(
        `INSERT INTO npd_request_images
         (npd_request_id, file_name, mime_type, image_data, view_type, version_number)
         VALUES (?, ?, ?, ?, ?, 1)`,
        [req.params.id, file.originalname, file.mimetype, file.buffer, viewType]
      );
      created.push({
        id: result.insertId, name: file.originalname, mimeType: file.mimetype,
        viewType, versionNumber: 1, size: file.size,
        url: `/api/npd-requests/${req.params.id}/images/${result.insertId}`
      });
    }
    await conn.commit();
    res.status(201).json({ attachments: created });
  } catch (error) {
    await conn.rollback();
    console.error(error);
    res.status(500).json({ error: "Could not store image data in MySQL." });
  } finally {
    conn.release();
  }
});

// Stream an image back from MySQL so the frontend can use the URL as an <img src>.
router.get("/:requestId/images/:imageId", async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT file_name, mime_type, image_data FROM npd_request_images
       WHERE id=? AND npd_request_id=?`,
      [req.params.imageId, req.params.requestId]
    );
    if (!rows.length) return res.status(404).json({ error: "Image not found." });
    res.setHeader("Content-Type", rows[0].mime_type);
    res.setHeader("Content-Disposition", `inline; filename*=UTF-8''${encodeURIComponent(rows[0].file_name)}`);
    res.setHeader("Cache-Control", "private, max-age=3600");
    res.send(rows[0].image_data);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not retrieve image from MySQL." });
  }
});

router.delete("/:requestId/images/:imageId", async (req, res) => {
  try {
    const [result] = await pool.execute(
      "DELETE FROM npd_request_images WHERE id=? AND npd_request_id=?",
      [req.params.imageId, req.params.requestId]
    );
    if (!result.affectedRows) return res.status(404).json({ error: "Image not found." });
    res.json({ ok: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not delete image." });
  }
});

router.use((error, _req, res, _next) => {
  res.status(400).json({ error: error.message || "Invalid request." });
});

export default router;
