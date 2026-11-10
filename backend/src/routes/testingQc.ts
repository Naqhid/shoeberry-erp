// @ts-nocheck
import { Router } from "express";
import { pool } from "../db.js";

const router = Router();
const RESULTS = ["Pass", "Pending test", "Fail / rework required"];

// QC results joined to the linked sample production entry (sample order) for customer / style / NPD / qty / size.
const SELECT = `SELECT q.*, e.sample_order, e.revision AS sp_revision, e.produced_pairs,
  COALESCE(NULLIF(e.customer, ''), n.customer) AS sp_customer, COALESCE(NULLIF(e.size, ''), s.size_range) AS sp_size,
  n.request_code AS npd_request_id, s.style_number, s.style_name
  FROM testing_qc_results q
  LEFT JOIN sample_production_entries e ON e.id = q.sample_production_id
  LEFT JOIN sample_plans p ON p.id = e.sample_plan_id
  LEFT JOIN npd_requests n ON n.id = p.npd_request_id
  LEFT JOIN styles s ON s.id = p.style_id`;

const shape = (row) => ({
  id: Number(row.id),
  sampleProductionId: row.sample_production_id ? Number(row.sample_production_id) : null,
  sampleOrder: row.sample_order || "",
  sampleRevision: row.sp_revision ? Number(row.sp_revision) : null,
  customer: row.sp_customer || "",
  styleNumber: row.style_number || "",
  styleName: row.style_name || "",
  npdRequestId: row.npd_request_id || "",
  producedQty: row.produced_pairs == null ? null : Number(row.produced_pairs),
  size: row.sp_size || "",
  sampleReference: row.sample_reference,
  revision: Number(row.revision || 1),
  testStandard: row.test_standard || "",
  result: row.result,
  failQty: row.fail_qty == null ? 0 : Number(row.fail_qty),
  observations: row.observations || "",
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

// fail_qty only applies to "Fail / rework required"; it is forced to 0 for other results.
const failQtyOf = (b) => {
  const result = RESULTS.includes(b.result) ? b.result : "Pending test";
  if (result !== "Fail / rework required") return 0;
  const n = Math.floor(Number(b.failQty));
  return Number.isFinite(n) && n > 0 ? n : 0;
};

const fields = (b) => [
  Number(b.sampleProductionId) || null,
  String(b.sampleReference || "").trim(),
  String(b.testStandard || "").trim(),
  RESULTS.includes(b.result) ? b.result : "Pending test",
  String(b.observations || "").trim(),
  failQtyOf(b),
];

// Paginated list: { data, pagination }.
router.get("/", async (req, res) => {
  try {
    const page = Math.max(Number(req.query.page) || 1, 1);
    const limit = Math.min(Math.max(Number(req.query.limit) || 5, 1), 100);
    const offset = (page - 1) * limit;
    const search = String(req.query.search || "").trim();
    const params = [];
    let where = "";
    if (search) {
      where = "WHERE q.sample_reference LIKE ? OR q.test_standard LIKE ? OR q.result LIKE ? OR q.observations LIKE ? OR e.sample_order LIKE ? OR n.customer LIKE ? OR s.style_number LIKE ?";
      params.push(...Array(7).fill(`%${search}%`));
    }
    const [countRows] = await pool.query(
      `SELECT COUNT(*) AS total FROM testing_qc_results q
       LEFT JOIN sample_production_entries e ON e.id = q.sample_production_id
       LEFT JOIN sample_plans p ON p.id = e.sample_plan_id
       LEFT JOIN npd_requests n ON n.id = p.npd_request_id
       LEFT JOIN styles s ON s.id = p.style_id ${where}`, params);
    const total = Number(countRows[0]?.total || 0);
    const [rows] = await pool.query(
      `${SELECT} ${where} ORDER BY q.updated_at DESC, q.id DESC LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );
    res.json({ data: rows.map(shape), pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) } });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not fetch QC results. Run 017_testing_qc.sql." });
  }
});

router.get("/summary", async (_req, res) => {
  try {
    const [rows] = await pool.query("SELECT result, COUNT(*) AS n FROM testing_qc_results GROUP BY result");
    const byResult = Object.fromEntries(rows.map(r => [r.result, Number(r.n)]));
    const [totalRows] = await pool.query("SELECT COUNT(*) AS total FROM testing_qc_results");
    const total = Number(totalRows[0]?.total || 0);
    const pass = byResult["Pass"] || 0;
    const pending = byResult["Pending test"] || 0;
    const fail = byResult["Fail / rework required"] || 0;
    const pct = (n) => (total ? Math.round((n / total) * 100) : 0);
    res.json({ total, pass, pending, fail, byResult, workflow: { pass: pct(pass), pending: pct(pending), fail: pct(fail) } });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not compute summary." });
  }
});

router.get("/:id", async (req, res) => {
  try {
    const [rows] = await pool.query(`${SELECT} WHERE q.id = ?`, [req.params.id]);
    if (!rows.length) return res.status(404).json({ error: "QC result not found." });
    res.json(shape(rows[0]));
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not fetch QC result." });
  }
});

router.post("/", async (req, res) => {
  try {
    const b = req.body || {};
    if (!String(b.sampleReference || "").trim()) return res.status(400).json({ error: "Sample reference is required." });
    // Each save for the same sample order creates a new record with the next revision number.
    // Results not linked to a sample order are grouped by their sample reference instead.
    const values = fields(b);
    const [spId, sampleRef] = values;
    const [result] = await pool.execute(
      `INSERT INTO testing_qc_results (sample_production_id, sample_reference, test_standard, result, observations, fail_qty, revision)
       SELECT ?, ?, ?, ?, ?, ?, COALESCE(MAX(revision), 0) + 1 FROM testing_qc_results
       WHERE (? IS NOT NULL AND sample_production_id = ?) OR (? IS NULL AND sample_production_id IS NULL AND sample_reference = ?)`,
      [...values, spId, spId, spId, sampleRef]
    );
    const [rows] = await pool.query(`${SELECT} WHERE q.id = ?`, [result.insertId]);
    res.status(201).json(shape(rows[0]));
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not save QC result." });
  }
});

router.put("/:id", async (req, res) => {
  try {
    const b = req.body || {};
    const [result] = await pool.execute(
      "UPDATE testing_qc_results SET sample_production_id=?, sample_reference=?, test_standard=?, result=?, observations=?, fail_qty=? WHERE id=?",
      [...fields(b), req.params.id]
    );
    if (!result.affectedRows) {
      const [exists] = await pool.query("SELECT id FROM testing_qc_results WHERE id=?", [req.params.id]);
      if (!exists.length) return res.status(404).json({ error: "QC result not found." });
    }
    const [rows] = await pool.query(`${SELECT} WHERE q.id = ?`, [req.params.id]);
    res.json(shape(rows[0]));
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not update QC result." });
  }
});

router.patch("/:id/result", async (req, res) => {
  try {
    const result = req.body?.result;
    if (!RESULTS.includes(result)) return res.status(400).json({ error: `Result must be one of: ${RESULTS.join(", ")}.` });
    const [r] = await pool.execute("UPDATE testing_qc_results SET result=? WHERE id=?", [result, req.params.id]);
    if (!r.affectedRows) return res.status(404).json({ error: "QC result not found." });
    const [rows] = await pool.query(`${SELECT} WHERE q.id = ?`, [req.params.id]);
    res.json(shape(rows[0]));
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not update result." });
  }
});

router.delete("/:id", async (req, res) => {
  try {
    const [result] = await pool.execute("DELETE FROM testing_qc_results WHERE id = ?", [req.params.id]);
    if (!result.affectedRows) return res.status(404).json({ error: "QC result not found." });
    res.status(204).send();
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not delete QC result." });
  }
});

export default router;
