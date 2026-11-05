// @ts-nocheck
import { Router } from "express";
import { pool } from "../db.js";

const router = Router();
const RESULTS = ["Pass", "Pending test", "Fail / rework required"];

const shape = (row) => ({
  id: Number(row.id),
  sampleReference: row.sample_reference,
  testStandard: row.test_standard || "",
  result: row.result,
  observations: row.observations || "",
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

const fields = (b) => [
  String(b.sampleReference || "").trim(),
  String(b.testStandard || "").trim(),
  RESULTS.includes(b.result) ? b.result : "Pending test",
  String(b.observations || "").trim(),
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
      where = "WHERE sample_reference LIKE ? OR test_standard LIKE ? OR result LIKE ? OR observations LIKE ?";
      params.push(...Array(4).fill(`%${search}%`));
    }
    const [countRows] = await pool.query(`SELECT COUNT(*) AS total FROM testing_qc_results ${where}`, params);
    const total = Number(countRows[0]?.total || 0);
    const [rows] = await pool.query(
      `SELECT * FROM testing_qc_results ${where} ORDER BY updated_at DESC, id DESC LIMIT ? OFFSET ?`,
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
    const [rows] = await pool.query("SELECT * FROM testing_qc_results WHERE id = ?", [req.params.id]);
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
    const [result] = await pool.execute(
      "INSERT INTO testing_qc_results (sample_reference, test_standard, result, observations) VALUES (?, ?, ?, ?)",
      fields(b)
    );
    const [rows] = await pool.query("SELECT * FROM testing_qc_results WHERE id = ?", [result.insertId]);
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
      "UPDATE testing_qc_results SET sample_reference=?, test_standard=?, result=?, observations=? WHERE id=?",
      [...fields(b), req.params.id]
    );
    if (!result.affectedRows) {
      const [exists] = await pool.query("SELECT id FROM testing_qc_results WHERE id=?", [req.params.id]);
      if (!exists.length) return res.status(404).json({ error: "QC result not found." });
    }
    const [rows] = await pool.query("SELECT * FROM testing_qc_results WHERE id = ?", [req.params.id]);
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
    const [rows] = await pool.query("SELECT * FROM testing_qc_results WHERE id = ?", [req.params.id]);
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
