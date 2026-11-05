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

const parseJson = (value, fallback = {}) => {
  if (value == null) return fallback;
  if (typeof value !== "string") return value;
  try { return JSON.parse(value); } catch { return fallback; }
};

function shapeStyle(row) {
  return {
    id: row.id,
    styleNumber: row.style_number,
    styleName: row.style_name,
    brand: row.brand || "",
    lastFitReference: row.last_fit_reference || "",
    sizeRange: row.size_range || "",
    construction: row.construction || "",
    styleNotes: row.style_notes || "",
    attributes: parseJson(row.attributes, {}),
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

const shapeColourway = (row, styleId) => ({
  id: row.id,
  colourwayCode: row.colourway_code,
  colourwayName: row.colourway_name,
  colourReference: row.colour_reference || "",
  status: row.status,
  fileName: row.file_name || null,
  url: row.image_data_len ? `/api/styles/${styleId}/colourways/${row.id}/image` : null,
});

// ---- Styles ----
router.get("/", async (req, res) => {
  try {
    // Server-side pagination. Returns { data, pagination } unless legacy limit-only use is detected.
    const page = Math.max(Number(req.query.page) || 1, 1);
    const limit = Math.min(Math.max(Number(req.query.limit) || 100, 1), 500);
    const offset = (page - 1) * limit;
    const search = String(req.query.search || "").trim();

    const params: unknown[] = [];
    let where = "";
    if (search) {
      where = "WHERE style_number LIKE ? OR style_name LIKE ? OR brand LIKE ? OR status LIKE ?";
      params.push(`%${search}%`, `%${search}%`, `%${search}%`, `%${search}%`);
    }

    const [countRows] = await pool.query(`SELECT COUNT(*) AS total FROM styles ${where}`, params);
    const total = Number((countRows as { total: number }[])[0]?.total || 0);
    const [rows] = await pool.query(
      `SELECT * FROM styles ${where} ORDER BY updated_at DESC, id DESC LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );
    res.json({
      data: (rows as any[]).map(shapeStyle),
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not fetch styles. Run 006_styles.sql." });
  }
});

router.get("/:id", async (req, res) => {
  try {
    const [rows] = await pool.query("SELECT * FROM styles WHERE id = ?", [req.params.id]);
    if (!rows.length) return res.status(404).json({ error: "Style not found." });
    const style = shapeStyle(rows[0]);
    const [cw] = await pool.query(
      `SELECT id, colourway_code, colourway_name, colour_reference, status, file_name,
              OCTET_LENGTH(image_data) AS image_data_len
       FROM style_colourways WHERE style_id = ? ORDER BY id`, [req.params.id]
    );
    style.colourways = cw.map(c => shapeColourway(c, req.params.id));
    res.json(style);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not fetch style." });
  }
});

router.post("/", async (req, res) => {
  try {
    const b = req.body || {};
    if (!b.styleNumber || !b.styleName) return res.status(400).json({ error: "Style number and style name are required." });
    const [result] = await pool.execute(
      `INSERT INTO styles (style_number, style_name, brand, last_fit_reference, size_range, construction, style_notes, attributes, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [b.styleNumber, b.styleName, b.brand || "", b.lastFitReference || "", b.sizeRange || "",
       b.construction || "", b.styleNotes || "", JSON.stringify(parseJson(b.attributes, {})), b.status || "In Progress"]
    );
    const [rows] = await pool.query("SELECT * FROM styles WHERE id = ?", [result.insertId]);
    res.status(201).json(shapeStyle(rows[0]));
  } catch (error) {
    console.error(error);
    res.status(error.code === "ER_DUP_ENTRY" ? 409 : 500).json({
      error: error.code === "ER_DUP_ENTRY" ? "Style number already exists." : "Could not save style."
    });
  }
});

router.put("/:id", async (req, res) => {
  try {
    const b = req.body || {};
    const [result] = await pool.execute(
      `UPDATE styles SET style_number=?, style_name=?, brand=?, last_fit_reference=?, size_range=?,
       construction=?, style_notes=?, attributes=?, status=? WHERE id=?`,
      [b.styleNumber, b.styleName, b.brand || "", b.lastFitReference || "", b.sizeRange || "",
       b.construction || "", b.styleNotes || "", JSON.stringify(parseJson(b.attributes, {})), b.status || "In Progress", req.params.id]
    );
    if (!result.affectedRows) {
      const [exists] = await pool.query("SELECT id FROM styles WHERE id=?", [req.params.id]);
      if (!exists.length) return res.status(404).json({ error: "Style not found." });
    }
    const [rows] = await pool.query("SELECT * FROM styles WHERE id = ?", [req.params.id]);
    res.json(shapeStyle(rows[0]));
  } catch (error) {
    console.error(error);
    res.status(error.code === "ER_DUP_ENTRY" ? 409 : 500).json({
      error: error.code === "ER_DUP_ENTRY" ? "Style number already exists." : "Could not update style."
    });
  }
});

router.delete("/:id", async (req, res) => {
  try {
    const [result] = await pool.execute("DELETE FROM styles WHERE id = ?", [req.params.id]);
    if (!result.affectedRows) return res.status(404).json({ error: "Style not found." });
    res.status(204).send();
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not delete style." });
  }
});

// Flat list of every colourway across all styles — used by Sample Materials to
// source colour references and swatches. Returns [{ id, styleId, styleNumber,
// styleName, colourwayCode, colourwayName, colourReference, status, url }].
router.get("/colourways/all", async (_req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT c.id, c.style_id, c.colourway_code, c.colourway_name, c.colour_reference, c.status,
              OCTET_LENGTH(c.image_data) AS image_data_len,
              s.style_number, s.style_name
       FROM style_colourways c JOIN styles s ON s.id = c.style_id
       ORDER BY s.style_number, c.id`
    );
    res.json((rows as any[]).map(r => ({
      id: r.id,
      styleId: r.style_id,
      styleNumber: r.style_number,
      styleName: r.style_name,
      colourwayCode: r.colourway_code,
      colourwayName: r.colourway_name,
      colourReference: r.colour_reference || "",
      status: r.status,
      url: r.image_data_len ? `/api/styles/${r.style_id}/colourways/${r.id}/image` : null,
    })));
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not fetch colourways." });
  }
});

// ---- Colourways (image library) ----
router.post("/:id/colourways", upload.single("image"), async (req, res) => {
  try {
    const [styles] = await pool.query("SELECT id FROM styles WHERE id=?", [req.params.id]);
    if (!styles.length) return res.status(404).json({ error: "Save the style before adding colourways." });
    const b = req.body || {};
    if (!b.colourwayCode || !b.colourwayName) return res.status(400).json({ error: "Colourway code and name are required." });
    const file = req.file;
    const [result] = await pool.execute(
      `INSERT INTO style_colourways (style_id, colourway_code, colourway_name, colour_reference, status, file_name, mime_type, image_data)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [req.params.id, b.colourwayCode, b.colourwayName, b.colourReference || "", b.status || "Pending",
       file ? file.originalname : null, file ? file.mimetype : null, file ? file.buffer : null]
    );
    res.status(201).json({
      id: result.insertId, colourwayCode: b.colourwayCode, colourwayName: b.colourwayName,
      colourReference: b.colourReference || "", status: b.status || "Pending",
      fileName: file ? file.originalname : null,
      url: file ? `/api/styles/${req.params.id}/colourways/${result.insertId}/image` : null,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not add colourway." });
  }
});

router.get("/:styleId/colourways/:cwId/image", async (req, res) => {
  try {
    const [rows] = await pool.query(
      "SELECT file_name, mime_type, image_data FROM style_colourways WHERE id=? AND style_id=?",
      [req.params.cwId, req.params.styleId]
    );
    if (!rows.length || !rows[0].image_data) return res.status(404).json({ error: "Image not found." });
    res.setHeader("Content-Type", rows[0].mime_type || "application/octet-stream");
    res.setHeader("Cache-Control", "private, max-age=3600");
    res.send(rows[0].image_data);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not retrieve image." });
  }
});

router.delete("/:styleId/colourways/:cwId", async (req, res) => {
  try {
    const [result] = await pool.execute("DELETE FROM style_colourways WHERE id=? AND style_id=?", [req.params.cwId, req.params.styleId]);
    if (!result.affectedRows) return res.status(404).json({ error: "Colourway not found." });
    res.status(204).send();
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not delete colourway." });
  }
});

router.use((error, _req, res, _next) => {
  res.status(400).json({ error: error.message || "Invalid request." });
});

export default router;
