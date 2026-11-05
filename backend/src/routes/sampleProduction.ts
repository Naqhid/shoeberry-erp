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

const STATUSES = ["Not Started", "In Progress", "Pending Approval", "Completed", "Overdue"];
// MySQL DATE comes back as a JS Date; produce a stable YYYY-MM-DD without timezone drift.
const dateOnly = (v) => {
  if (!v) return "";
  if (v instanceof Date) {
    return `${v.getFullYear()}-${String(v.getMonth() + 1).padStart(2, "0")}-${String(v.getDate()).padStart(2, "0")}`;
  }
  return String(v).slice(0, 10);
};
const toInt = (v) => Math.max(0, Math.round(Number(v) || 0));

// Joins the sample plan so the entry carries the inherited NPD / style / planned date.
const SELECT = `SELECT e.*, p.sample_stage AS plan_stage, p.planned_completion_date,
  n.request_code AS npd_request_id, s.id AS style_id, s.style_number, s.style_name
  FROM sample_production_entries e
  JOIN sample_plans p ON p.id = e.sample_plan_id
  JOIN npd_requests n ON n.id = p.npd_request_id
  JOIN styles s ON s.id = p.style_id`;

const shape = (row, photos = []) => ({
  id: Number(row.id),
  samplePlanId: Number(row.sample_plan_id),
  npdRequestId: row.npd_request_id,
  styleId: Number(row.style_id),
  styleNumber: row.style_number,
  styleName: row.style_name,
  sampleOrder: row.sample_order || "",
  stage: row.stage || row.plan_stage || "Proto 1",
  plannedPairs: Number(row.planned_pairs || 0),
  producedPairs: Number(row.produced_pairs || 0),
  sampleRoomOwner: row.sample_room_owner || "",
  plannedCompletionDate: dateOnly(row.planned_completion_date),
  actualCompletionDate: dateOnly(row.actual_completion_date),
  remarks: row.remarks || "",
  status: row.status,
  photos,
  updatedAt: row.updated_at,
});

const fields = (b) => [
  Number(b.samplePlanId),
  String(b.sampleOrder || "").trim(),
  String(b.stage || "Proto 1").trim(),
  toInt(b.plannedPairs),
  toInt(b.producedPairs),
  String(b.sampleRoomOwner || "").trim(),
  b.actualCompletionDate || null,
  String(b.remarks || "").trim(),
  STATUSES.includes(b.status) ? b.status : "In Progress",
];

// Sample plans to choose from — each carries the inherited NPD / style / planned date.
router.get("/plans", async (_req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT p.id, p.sample_stage, p.planned_completion_date, n.request_code, s.id AS style_id, s.style_number, s.style_name
       FROM sample_plans p JOIN npd_requests n ON n.id = p.npd_request_id JOIN styles s ON s.id = p.style_id
       ORDER BY p.updated_at DESC LIMIT 500`
    );
    res.json(rows.map(r => ({
      id: Number(r.id),
      npdRequestId: r.request_code,
      styleId: Number(r.style_id),
      styleNumber: r.style_number,
      styleName: r.style_name,
      stage: r.sample_stage,
      plannedCompletionDate: dateOnly(r.planned_completion_date),
      label: `${r.request_code} · ${r.style_number} · ${r.style_name}`,
    })));
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not load sample plans. Run 008_sample_planning.sql." });
  }
});

const loadPhotos = async (entryId) => {
  const [rows] = await pool.query(
    "SELECT id, file_name, OCTET_LENGTH(image_data) AS len FROM sample_production_photos WHERE entry_id = ? ORDER BY id", [entryId]);
  return rows.map(r => ({ id: Number(r.id), fileName: r.file_name || null, url: r.len ? `/api/sample-production/photos/${r.id}` : null }));
};

const loadOne = async (id) => {
  const [rows] = await pool.query(`${SELECT} WHERE e.id = ?`, [id]);
  if (!rows.length) return null;
  return shape(rows[0], await loadPhotos(id));
};

// Paginated list + summary.
router.get("/", async (req, res) => {
  try {
    const page = Math.max(Number(req.query.page) || 1, 1);
    const limit = Math.min(Math.max(Number(req.query.limit) || 10, 1), 100);
    const offset = (page - 1) * limit;
    const search = String(req.query.search || "").trim();
    const conds = [];
    const params = [];
    if (search) {
      conds.push("(n.request_code LIKE ? OR s.style_number LIKE ? OR s.style_name LIKE ? OR e.sample_order LIKE ? OR e.status LIKE ?)");
      params.push(...Array(5).fill(`%${search}%`));
    }
    const where = conds.length ? `WHERE ${conds.join(" AND ")}` : "";
    const [countRows] = await pool.query(
      `SELECT COUNT(*) AS total FROM sample_production_entries e JOIN sample_plans p ON p.id=e.sample_plan_id JOIN npd_requests n ON n.id=p.npd_request_id JOIN styles s ON s.id=p.style_id ${where}`, params);
    const total = Number(countRows[0]?.total || 0);
    const [rows] = await pool.query(`${SELECT} ${where} ORDER BY e.updated_at DESC, e.id DESC LIMIT ? OFFSET ?`, [...params, limit, offset]);
    res.json({ data: rows.map(r => shape(r)), pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) } });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not fetch production entries. Run 016_sample_production.sql." });
  }
});

router.get("/summary", async (_req, res) => {
  try {
    const [rows] = await pool.query("SELECT status, COUNT(*) AS n FROM sample_production_entries GROUP BY status");
    const byStatus = Object.fromEntries(rows.map(r => [r.status, Number(r.n)]));
    const [agg] = await pool.query("SELECT COUNT(*) AS total, COALESCE(SUM(planned_pairs),0) AS planned, COALESCE(SUM(produced_pairs),0) AS produced FROM sample_production_entries");
    const total = Number(agg[0]?.total || 0);
    const planned = Number(agg[0]?.planned || 0);
    const produced = Number(agg[0]?.produced || 0);
    res.json({
      total,
      inProgress: byStatus["In Progress"] || 0,
      awaiting: (byStatus["Pending Approval"] || 0) + (byStatus["Not Started"] || 0),
      completed: byStatus["Completed"] || 0,
      plannedPairs: planned,
      producedPairs: produced,
      outputPct: planned ? Math.round((produced / planned) * 100) : 0,
      byStatus,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not compute summary." });
  }
});

router.get("/photos/:photoId", async (req, res) => {
  try {
    const [rows] = await pool.query("SELECT mime_type, image_data FROM sample_production_photos WHERE id = ?", [req.params.photoId]);
    if (!rows.length || !rows[0].image_data) return res.status(404).json({ error: "Photo not found." });
    res.setHeader("Content-Type", rows[0].mime_type || "application/octet-stream");
    res.setHeader("Cache-Control", "private, max-age=3600");
    res.send(rows[0].image_data);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not retrieve photo." });
  }
});

router.get("/:id", async (req, res) => {
  try {
    const entry = await loadOne(req.params.id);
    if (!entry) return res.status(404).json({ error: "Production entry not found." });
    res.json(entry);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not fetch production entry." });
  }
});

router.post("/", async (req, res) => {
  try {
    const b = req.body || {};
    if (!Number(b.samplePlanId)) return res.status(400).json({ error: "Select a sample plan (NPD request + style)." });
    const [result] = await pool.execute(
      `INSERT INTO sample_production_entries
       (sample_plan_id, sample_order, stage, planned_pairs, produced_pairs, sample_room_owner, actual_completion_date, remarks, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      fields(b)
    );
    res.status(201).json(await loadOne(result.insertId));
  } catch (error) {
    console.error(error);
    if (error.code === "ER_NO_REFERENCED_ROW_2") return res.status(400).json({ error: "Selected sample plan does not exist." });
    res.status(500).json({ error: "Could not save production entry." });
  }
});

router.put("/:id", async (req, res) => {
  try {
    const b = req.body || {};
    const [result] = await pool.execute(
      `UPDATE sample_production_entries SET sample_plan_id=?, sample_order=?, stage=?, planned_pairs=?,
       produced_pairs=?, sample_room_owner=?, actual_completion_date=?, remarks=?, status=? WHERE id=?`,
      [...fields(b), req.params.id]
    );
    if (!result.affectedRows) {
      const [exists] = await pool.query("SELECT id FROM sample_production_entries WHERE id=?", [req.params.id]);
      if (!exists.length) return res.status(404).json({ error: "Production entry not found." });
    }
    res.json(await loadOne(req.params.id));
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not update production entry." });
  }
});

router.patch("/:id/status", async (req, res) => {
  try {
    const status = req.body?.status;
    if (!STATUSES.includes(status)) return res.status(400).json({ error: `Status must be one of: ${STATUSES.join(", ")}.` });
    const [result] = await pool.execute("UPDATE sample_production_entries SET status=? WHERE id=?", [status, req.params.id]);
    if (!result.affectedRows) return res.status(404).json({ error: "Production entry not found." });
    res.json(await loadOne(req.params.id));
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not update status." });
  }
});

// Attach production photos (one or more images) to an entry.
router.post("/:id/photos", upload.array("photos", 10), async (req, res) => {
  try {
    const [exists] = await pool.query("SELECT id FROM sample_production_entries WHERE id = ?", [req.params.id]);
    if (!exists.length) return res.status(404).json({ error: "Production entry not found." });
    const files = req.files || [];
    if (!files.length) return res.status(400).json({ error: "No photos uploaded." });
    for (const f of files) {
      await pool.execute(
        "INSERT INTO sample_production_photos (entry_id, file_name, mime_type, image_data) VALUES (?, ?, ?, ?)",
        [req.params.id, f.originalname, f.mimetype, f.buffer]
      );
    }
    res.status(201).json(await loadPhotos(req.params.id));
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not attach photos." });
  }
});

router.delete("/:id", async (req, res) => {
  try {
    const [result] = await pool.execute("DELETE FROM sample_production_entries WHERE id = ?", [req.params.id]);
    if (!result.affectedRows) return res.status(404).json({ error: "Production entry not found." });
    res.status(204).send();
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not delete production entry." });
  }
});

router.use((error, _req, res, _next) => {
  res.status(400).json({ error: error.message || "Invalid request." });
});

export default router;
