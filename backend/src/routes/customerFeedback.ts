// @ts-nocheck
import { Router } from "express";
import { pool } from "../db.js";

const router = Router();
const DECISIONS = ["Approved", "Under review", "Rejected / revision required"];

const shape = (row) => ({
  id: Number(row.id),
  productionEntryId: row.production_entry_id ? Number(row.production_entry_id) : null,
  sampleReference: row.sample_reference || "",
  decision: row.decision,
  feedbackDetails: row.feedback_details || "",
  followUpOwner: row.follow_up_owner || "",
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

const fields = (b) => [
  b.productionEntryId ? Number(b.productionEntryId) : null,
  String(b.sampleReference || "").trim(),
  DECISIONS.includes(b.decision) ? b.decision : "Under review",
  String(b.feedbackDetails || "").trim(),
  String(b.followUpOwner || "").trim(),
];

// Options for the form: submitted samples (production entries) + follow-up owners (users).
router.get("/options", async (_req, res) => {
  try {
    const [entries] = await pool.query(
      `SELECT e.id, e.sample_order, e.stage, n.request_code, s.style_number
       FROM sample_production_entries e
       JOIN sample_plans p ON p.id = e.sample_plan_id
       JOIN npd_requests n ON n.id = p.npd_request_id
       JOIN styles s ON s.id = p.style_id
       ORDER BY e.updated_at DESC LIMIT 500`
    );
    let owners = [];
    try {
      const [ownerRows] = await pool.query(
        "SELECT employee_name FROM plm_user_role_master WHERE COALESCE(status,'Active')='Active' AND employee_name<>'' ORDER BY employee_name LIMIT 500"
      );
      owners = ownerRows.map(r => r.employee_name).filter(Boolean);
    } catch { owners = []; }
    res.json({
      samples: entries.map(e => ({
        id: Number(e.id),
        label: `${e.sample_order || e.request_code} · ${e.stage}`,
        sampleReference: `${e.sample_order || e.request_code} · ${e.stage}`,
      })),
      owners,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not load feedback options." });
  }
});

router.get("/", async (req, res) => {
  try {
    const page = Math.max(Number(req.query.page) || 1, 1);
    const limit = Math.min(Math.max(Number(req.query.limit) || 5, 1), 100);
    const offset = (page - 1) * limit;
    const search = String(req.query.search || "").trim();
    const params = [];
    let where = "";
    if (search) {
      where = "WHERE sample_reference LIKE ? OR decision LIKE ? OR feedback_details LIKE ? OR follow_up_owner LIKE ?";
      params.push(...Array(4).fill(`%${search}%`));
    }
    const [countRows] = await pool.query(`SELECT COUNT(*) AS total FROM customer_feedback ${where}`, params);
    const total = Number(countRows[0]?.total || 0);
    const [rows] = await pool.query(
      `SELECT * FROM customer_feedback ${where} ORDER BY updated_at DESC, id DESC LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );
    res.json({ data: rows.map(shape), pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) } });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not fetch customer feedback. Run 018_customer_feedback.sql." });
  }
});

router.get("/summary", async (_req, res) => {
  try {
    const [rows] = await pool.query("SELECT decision, COUNT(*) AS n FROM customer_feedback GROUP BY decision");
    const byDecision = Object.fromEntries(rows.map(r => [r.decision, Number(r.n)]));
    const [totalRows] = await pool.query("SELECT COUNT(*) AS total FROM customer_feedback");
    const total = Number(totalRows[0]?.total || 0);
    const approved = byDecision["Approved"] || 0;
    const underReview = byDecision["Under review"] || 0;
    const rejected = byDecision["Rejected / revision required"] || 0;
    const pct = (n) => (total ? Math.round((n / total) * 100) : 0);
    res.json({ total, approved, underReview, rejected, byDecision, workflow: { approved: pct(approved), underReview: pct(underReview), rejected: pct(rejected) } });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not compute summary." });
  }
});

router.get("/:id", async (req, res) => {
  try {
    const [rows] = await pool.query("SELECT * FROM customer_feedback WHERE id = ?", [req.params.id]);
    if (!rows.length) return res.status(404).json({ error: "Feedback not found." });
    res.json(shape(rows[0]));
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not fetch feedback." });
  }
});

router.post("/", async (req, res) => {
  try {
    const b = req.body || {};
    if (!String(b.sampleReference || "").trim()) return res.status(400).json({ error: "Select the submitted sample." });
    const [result] = await pool.execute(
      "INSERT INTO customer_feedback (production_entry_id, sample_reference, decision, feedback_details, follow_up_owner) VALUES (?, ?, ?, ?, ?)",
      fields(b)
    );
    const [rows] = await pool.query("SELECT * FROM customer_feedback WHERE id = ?", [result.insertId]);
    res.status(201).json(shape(rows[0]));
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not save feedback." });
  }
});

router.put("/:id", async (req, res) => {
  try {
    const b = req.body || {};
    const [result] = await pool.execute(
      "UPDATE customer_feedback SET production_entry_id=?, sample_reference=?, decision=?, feedback_details=?, follow_up_owner=? WHERE id=?",
      [...fields(b), req.params.id]
    );
    if (!result.affectedRows) {
      const [exists] = await pool.query("SELECT id FROM customer_feedback WHERE id=?", [req.params.id]);
      if (!exists.length) return res.status(404).json({ error: "Feedback not found." });
    }
    const [rows] = await pool.query("SELECT * FROM customer_feedback WHERE id = ?", [req.params.id]);
    res.json(shape(rows[0]));
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not update feedback." });
  }
});

router.patch("/:id/decision", async (req, res) => {
  try {
    const decision = req.body?.decision;
    if (!DECISIONS.includes(decision)) return res.status(400).json({ error: `Decision must be one of: ${DECISIONS.join(", ")}.` });
    const [r] = await pool.execute("UPDATE customer_feedback SET decision=? WHERE id=?", [decision, req.params.id]);
    if (!r.affectedRows) return res.status(404).json({ error: "Feedback not found." });
    const [rows] = await pool.query("SELECT * FROM customer_feedback WHERE id = ?", [req.params.id]);
    res.json(shape(rows[0]));
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not update decision." });
  }
});

router.delete("/:id", async (req, res) => {
  try {
    const [result] = await pool.execute("DELETE FROM customer_feedback WHERE id = ?", [req.params.id]);
    if (!result.affectedRows) return res.status(404).json({ error: "Feedback not found." });
    res.status(204).send();
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not delete feedback." });
  }
});

export default router;
