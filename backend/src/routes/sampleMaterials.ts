// @ts-nocheck
import { Router } from "express";
import multer from "multer";
import { pool } from "../db.js";

const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (["image/jpeg", "image/png", "image/webp", "image/gif"].includes(file.mimetype)) cb(null, true);
    else cb(new Error("Only JPEG, PNG, WEBP, or GIF images are accepted."));
  },
});

const STATUSES = ["Pending", "Under Evaluation", "Approved", "Rejected"];

// Never select image_data in list queries; only its length so the UI knows a swatch exists.
const LIST_COLUMNS = `id, material_code, description, category, uom, supplier, sample_requirement,
  notes, status, style_id, colourway_id, colour_reference, file_name, OCTET_LENGTH(image_data) AS image_len, updated_at`;

const shape = (row) => ({
  id: row.id,
  materialCode: row.material_code,
  description: row.description,
  category: row.category || "",
  uom: row.uom || "",
  supplier: row.supplier || "",
  sampleRequirement: row.sample_requirement || "",
  notes: row.notes || "",
  status: row.status,
  styleId: row.style_id ?? null,
  colourwayId: row.colourway_id ?? null,
  colourReference: row.colour_reference || "",
  fileName: row.file_name || null,
  // updated_at in the query string busts the browser cache when the swatch is replaced.
  url: row.image_len ? `/api/sample-materials/${row.id}/image?v=${new Date(row.updated_at).getTime()}` : null,
  updatedAt: row.updated_at,
});

const fields = (b) => [
  String(b.materialCode || "").trim(), String(b.description || "").trim(), b.category || "", b.uom || "",
  b.supplier || "", b.sampleRequirement || "", b.notes || "",
  STATUSES.includes(b.status) ? b.status : "Pending",
  b.styleId ? Number(b.styleId) : null, b.colourwayId ? Number(b.colourwayId) : null,
  String(b.colourReference || "").trim(),
];

// Server-side paginated list: { data, pagination }.
router.get("/", async (req, res) => {
  try {
    const page = Math.max(Number(req.query.page) || 1, 1);
    const limit = Math.min(Math.max(Number(req.query.limit) || 5, 1), 100);
    const offset = (page - 1) * limit;
    const search = String(req.query.search || "").trim();
    const params = [];
    let where = "";
    if (search) {
      where = "WHERE material_code LIKE ? OR description LIKE ? OR supplier LIKE ? OR category LIKE ?";
      params.push(...Array(4).fill(`%${search}%`));
    }
    const [countRows] = await pool.query(`SELECT COUNT(*) AS total FROM sample_materials ${where}`, params);
    const total = Number(countRows[0]?.total || 0);
    const [rows] = await pool.query(
      `SELECT ${LIST_COLUMNS} FROM sample_materials ${where} ORDER BY updated_at DESC, id DESC LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );
    res.json({ data: rows.map(shape), pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) } });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not fetch sample materials. Run 007_sample_materials.sql." });
  }
});

router.get("/:id/image", async (req, res) => {
  try {
    const [rows] = await pool.query("SELECT mime_type, image_data FROM sample_materials WHERE id=?", [req.params.id]);
    if (!rows.length || !rows[0].image_data) return res.status(404).json({ error: "Image not found." });
    res.setHeader("Content-Type", rows[0].mime_type || "application/octet-stream");
    res.setHeader("Cache-Control", "private, max-age=3600");
    res.send(rows[0].image_data);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not retrieve image." });
  }
});

// multipart/form-data: text fields + optional "image" file (stored in the MEDIUMBLOB column).
router.post("/", upload.single("image"), async (req, res) => {
  try {
    const f = fields(req.body || {});
    if (!f[0] || !f[1]) return res.status(400).json({ error: "Material code and description are required." });
    const file = req.file;
    const [result] = await pool.execute(
      `INSERT INTO sample_materials
       (material_code, description, category, uom, supplier, sample_requirement, notes, status, style_id, colourway_id, colour_reference, file_name, mime_type, image_data)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [...f, file ? file.originalname : null, file ? file.mimetype : null, file ? file.buffer : null]
    );
    const [rows] = await pool.query(`SELECT ${LIST_COLUMNS} FROM sample_materials WHERE id=?`, [result.insertId]);
    res.status(201).json(shape(rows[0]));
  } catch (error) {
    console.error(error);
    res.status(error.code === "ER_DUP_ENTRY" ? 409 : 500).json({
      error: error.code === "ER_DUP_ENTRY" ? "Material code already exists." : "Could not save material.",
    });
  }
});

// The existing swatch is kept unless a new "image" file is sent.
router.put("/:id", upload.single("image"), async (req, res) => {
  try {
    const f = fields(req.body || {});
    if (!f[0] || !f[1]) return res.status(400).json({ error: "Material code and description are required." });
    const sets = ["material_code=?", "description=?", "category=?", "uom=?", "supplier=?", "sample_requirement=?", "notes=?", "status=?", "style_id=?", "colourway_id=?", "colour_reference=?"];
    const params = [...f];
    if (req.file) {
      sets.push("file_name=?", "mime_type=?", "image_data=?");
      params.push(req.file.originalname, req.file.mimetype, req.file.buffer);
    }
    params.push(req.params.id);
    const [result] = await pool.execute(`UPDATE sample_materials SET ${sets.join(", ")} WHERE id=?`, params);
    if (!result.affectedRows) {
      const [exists] = await pool.query("SELECT id FROM sample_materials WHERE id=?", [req.params.id]);
      if (!exists.length) return res.status(404).json({ error: "Material not found." });
    }
    const [rows] = await pool.query(`SELECT ${LIST_COLUMNS} FROM sample_materials WHERE id=?`, [req.params.id]);
    res.json(shape(rows[0]));
  } catch (error) {
    console.error(error);
    res.status(error.code === "ER_DUP_ENTRY" ? 409 : 500).json({
      error: error.code === "ER_DUP_ENTRY" ? "Material code already exists." : "Could not update material.",
    });
  }
});

router.patch("/:id/status", async (req, res) => {
  try {
    const status = req.body?.status;
    if (!STATUSES.includes(status)) return res.status(400).json({ error: `Status must be one of: ${STATUSES.join(", ")}.` });
    const [result] = await pool.execute("UPDATE sample_materials SET status=? WHERE id=?", [status, req.params.id]);
    if (!result.affectedRows) {
      const [exists] = await pool.query("SELECT id FROM sample_materials WHERE id=?", [req.params.id]);
      if (!exists.length) return res.status(404).json({ error: "Material not found." });
    }
    res.json({ id: Number(req.params.id), status });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not update status." });
  }
});

router.use((error, _req, res, _next) => {
  res.status(400).json({ error: error.message || "Invalid request." });
});

export default router;
