// @ts-nocheck
import { Router } from "express";
import { pool } from "../db.js";

const router = Router();
const DECISIONS = ["Approved", "Under review", "Rejected / revision required"];

// Details of a sample production entry, used for the sample selector and the review log.
// Customer / size fall back to the NPD request customer and style size range for older entries.
const SAMPLE_COLS = `e.sample_order, e.revision AS sp_revision, e.stage, e.produced_pairs,
  COALESCE(NULLIF(e.customer, ''), n.customer) AS sp_customer, COALESCE(NULLIF(e.size, ''), s.size_range) AS sp_size,
  n.request_code, s.style_number, s.style_name`;
const SAMPLE_JOINS = `LEFT JOIN sample_plans p ON p.id = e.sample_plan_id
  LEFT JOIN npd_requests n ON n.id = p.npd_request_id
  LEFT JOIN styles s ON s.id = p.style_id`;
const SELECT = `SELECT f.*, ${SAMPLE_COLS} FROM customer_feedback f
  LEFT JOIN sample_production_entries e ON e.id = f.production_entry_id ${SAMPLE_JOINS}`;

const sampleInfo = (row) => ({
  sampleOrder: row.sample_order || "",
  sampleRevision: row.sp_revision ? Number(row.sp_revision) : null,
  stage: row.stage || "",
  customer: row.sp_customer || "",
  size: row.sp_size || "",
  producedQty: row.produced_pairs == null ? null : Number(row.produced_pairs),
  npdRequestId: row.request_code || "",
  styleNumber: row.style_number || "",
  styleName: row.style_name || "",
});

const shape = (row) => ({
  id: Number(row.id),
  productionEntryId: row.production_entry_id ? Number(row.production_entry_id) : null,
  ...sampleInfo(row),
  sampleReference: row.sample_reference || "",
  decision: row.decision,
  rejectQty: row.reject_qty == null ? 0 : Number(row.reject_qty),
  feedbackDetails: row.feedback_details || "",
  followUpOwner: row.follow_up_owner || "",
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

// reject_qty only applies to "Rejected / revision required"; forced to 0 for other decisions.
const rejectQtyOf = (b) => {
  const decision = DECISIONS.includes(b.decision) ? b.decision : "Under review";
  if (decision !== "Rejected / revision required") return 0;
  const n = Math.floor(Number(b.rejectQty));
  return Number.isFinite(n) && n > 0 ? n : 0;
};

const fields = (b) => [
  b.productionEntryId ? Number(b.productionEntryId) : null,
  String(b.sampleReference || "").trim(),
  DECISIONS.includes(b.decision) ? b.decision : "Under review",
  String(b.feedbackDetails || "").trim(),
  String(b.followUpOwner || "").trim(),
  rejectQtyOf(b),
];

// Options for the form: submitted samples (production entries) + follow-up owners (users).
router.get("/options", async (_req, res) => {
  try {
    const [entries] = await pool.query(
      `SELECT e.id, ${SAMPLE_COLS}
       FROM sample_production_entries e ${SAMPLE_JOINS}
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
        label: `${e.sample_order || e.request_code} · Rev ${e.sp_revision || 1} · ${e.stage} · ${e.style_number || ""}`,
        sampleReference: `${e.sample_order || e.request_code} · ${e.stage}`,
        ...sampleInfo(e),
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
      where = "WHERE f.sample_reference LIKE ? OR f.decision LIKE ? OR f.feedback_details LIKE ? OR f.follow_up_owner LIKE ? OR n.customer LIKE ? OR s.style_number LIKE ?";
      params.push(...Array(6).fill(`%${search}%`));
    }
    const [countRows] = await pool.query(`SELECT COUNT(*) AS total FROM customer_feedback f LEFT JOIN sample_production_entries e ON e.id = f.production_entry_id ${SAMPLE_JOINS} ${where}`, params);
    const total = Number(countRows[0]?.total || 0);
    const [rows] = await pool.query(
      `${SELECT} ${where} ORDER BY f.updated_at DESC, f.id DESC LIMIT ? OFFSET ?`,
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
    const [rows] = await pool.query(`${SELECT} WHERE f.id = ?`, [req.params.id]);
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
      "INSERT INTO customer_feedback (production_entry_id, sample_reference, decision, feedback_details, follow_up_owner, reject_qty) VALUES (?, ?, ?, ?, ?, ?)",
      fields(b)
    );
    const [rows] = await pool.query(`${SELECT} WHERE f.id = ?`, [result.insertId]);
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
      "UPDATE customer_feedback SET production_entry_id=?, sample_reference=?, decision=?, feedback_details=?, follow_up_owner=?, reject_qty=? WHERE id=?",
      [...fields(b), req.params.id]
    );
    if (!result.affectedRows) {
      const [exists] = await pool.query("SELECT id FROM customer_feedback WHERE id=?", [req.params.id]);
      if (!exists.length) return res.status(404).json({ error: "Feedback not found." });
    }
    const [rows] = await pool.query(`${SELECT} WHERE f.id = ?`, [req.params.id]);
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
    const [rows] = await pool.query(`${SELECT} WHERE f.id = ?`, [req.params.id]);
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
