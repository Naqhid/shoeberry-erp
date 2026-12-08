// @ts-nocheck
import { Router } from "express";
import { pool } from "../db.js";
import { requireAuth } from "../auth.js";

const router = Router();

const parseJson = (value, fallback) => {
  if (value == null) return fallback;
  if (typeof value !== "string") return value;
  try { return JSON.parse(value); } catch { return fallback; }
};

const shapeLine = (row) => ({
  id: Number(row.id),
  headerId: row.header_id ? Number(row.header_id) : null,
  component: row.component,
  material: row.material,
  usageQty: Number(row.usage_qty),
  uom: row.uom || "",
  costPerPair: Number(row.cost_per_pair || 0),
  sortOrder: Number(row.sort_order),
});

// Validates a BOM line payload. Returns { error } or { values: [component, material, usageQty, uom, costPerPair] }.
function readLine(b) {
  const component = String(b.component || "").trim();
  const material = String(b.material || "").trim();
  const usageQty = Number(b.usageQty);
  if (!component || !material) return { error: "Component and material are required." };
  if (!Number.isFinite(usageQty) || usageQty <= 0 || usageQty >= 10000000) return { error: "Usage per pair must be a number greater than zero." };
  const costPerPair = Number(b.costPerPair || 0);
  if (!Number.isFinite(costPerPair) || costPerPair < 0 || costPerPair >= 1e12) return { error: "Cost per pair must be zero or more." };
  return { values: [component, material, usageQty, String(b.uom || "").trim(), costPerPair] };
}

// ---- BOM / BOT header records ("main content": article, season, revision, status) ----
const shapeHeader = (row) => ({
  id: Number(row.id),
  bomType: row.bom_type,
  article: row.article,
  season: row.season || "",
  revision: row.revision || "1",
  status: row.status || "Active",
  approvalStatus: row.approval_status || "Draft",
  approvals: parseJson(row.approvals, []),
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

const readHeader = (b) => {
  const article = String(b.article || "").trim();
  if (!article) return { error: "Article is required." };
  const bomType = String(b.bomType || "BOM").toUpperCase() === "BOT" ? "BOT" : "BOM";
  const status = String(b.status || "Active") === "Inactive" ? "Inactive" : "Active";
  return { values: [bomType, article, String(b.season || "").trim(), status] };
};

// List header records, optionally filtered by ?type=BOM|BOT.
router.get("/headers", async (req, res) => {
  try {
    const type = String(req.query.type || "").toUpperCase();
    const where = type === "BOM" || type === "BOT" ? "WHERE bom_type = ?" : "";
    const params = where ? [type] : [];
    const [rows] = await pool.query(`SELECT * FROM bom_headers ${where} ORDER BY updated_at DESC, id DESC`, params);
    res.json(rows.map(shapeHeader));
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not load records. Run 013_bom_headers.sql." });
  }
});

router.post("/headers", async (req, res) => {
  try {
    const parsed = readHeader(req.body || {});
    if (parsed.error) return res.status(400).json({ error: parsed.error });
    const [result] = await pool.execute(
      "INSERT INTO bom_headers (bom_type, article, season, revision, status) VALUES (?, ?, ?, '1', ?)",
      parsed.values
    );
    const [rows] = await pool.query("SELECT * FROM bom_headers WHERE id = ?", [result.insertId]);
    res.status(201).json(shapeHeader(rows[0]));
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not save record." });
  }
});

router.put("/headers/:id", async (req, res) => {
  try {
    const parsed = readHeader(req.body || {});
    if (parsed.error) return res.status(400).json({ error: parsed.error });
    const [result] = await pool.execute(
      "UPDATE bom_headers SET bom_type=?, article=?, season=?, status=?, revision=CAST(COALESCE(NULLIF(revision, ''), '0') AS UNSIGNED) + 1 WHERE id=?",
      [...parsed.values, req.params.id]
    );
    if (!result.affectedRows) return res.status(404).json({ error: "Record not found." });
    const [rows] = await pool.query("SELECT * FROM bom_headers WHERE id = ?", [req.params.id]);
    res.json(shapeHeader(rows[0]));
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not update record." });
  }
});

router.delete("/headers/:id", async (req, res) => {
  try {
    const [result] = await pool.execute("DELETE FROM bom_headers WHERE id = ?", [req.params.id]);
    if (!result.affectedRows) return res.status(404).json({ error: "Record not found." });
    res.status(204).send();
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not delete record." });
  }
});

// Submit a header record for approval: starts the approval chain and surfaces it in Approvals & Release.
router.post("/headers/:id/submit", async (req, res) => {
  try {
    const approvals = parseJson(req.body?.approvals, []);
    if (!Array.isArray(approvals) || !approvals.length) return res.status(400).json({ error: "An approval chain is required." });
    const [result] = await pool.execute(
      "UPDATE bom_headers SET approval_status='Submitted', approvals=? WHERE id=?",
      [JSON.stringify(approvals), req.params.id]
    );
    if (!result.affectedRows) return res.status(404).json({ error: "Record not found." });
    const [rows] = await pool.query("SELECT * FROM bom_headers WHERE id = ?", [req.params.id]);
    res.json(shapeHeader(rows[0]));
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not submit record." });
  }
});

// Role-based approval — same contract as the other resources (used by Approvals & Release).
router.patch("/headers/:id/approval", requireAuth, async (req, res) => {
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
      "UPDATE bom_headers SET approval_status=?, approvals=? WHERE id=?",
      [b.status || "Pending Approval", JSON.stringify(approvals), req.params.id]
    );
    if (!result.affectedRows) return res.status(404).json({ error: "Record not found." });
    const [rows] = await pool.query("SELECT * FROM bom_headers WHERE id = ?", [req.params.id]);
    res.json(shapeHeader(rows[0]));
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not update approval." });
  }
});

// BOM lines and the tooling checklist for one main-content header record.
router.get("/", async (req, res) => {
  try {
    const headerId = Number(req.query.headerId);
    if (!headerId) return res.status(400).json({ error: "headerId is required." });
    const [lines] = await pool.query("SELECT * FROM bom_lines WHERE header_id = ? ORDER BY sort_order, id", [headerId]);
    const [tooling] = await pool.query("SELECT checklist FROM bom_header_tooling WHERE header_id = ?", [headerId]);
    res.json({ lines: lines.map(shapeLine), tooling: { checklist: parseJson(tooling[0]?.checklist, {}) } });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not load the BOM. Run 010_bom.sql and 015_bom_header_detail.sql." });
  }
});

router.post("/lines", async (req, res) => {
  try {
    const headerId = Number(req.body?.headerId);
    if (!headerId) return res.status(400).json({ error: "Save the main-content record before adding lines." });
    const parsed = readLine(req.body || {});
    if (parsed.error) return res.status(400).json({ error: parsed.error });
    const [result] = await pool.execute(
      `INSERT INTO bom_lines (header_id, component, material, usage_qty, uom, cost_per_pair, sort_order)
       SELECT ?, ?, ?, ?, ?, ?, COALESCE(MAX(sort_order), 0) + 1 FROM bom_lines WHERE header_id = ?`,
      [headerId, ...parsed.values, headerId]
    );
    const [rows] = await pool.query("SELECT * FROM bom_lines WHERE id = ?", [result.insertId]);
    res.status(201).json(shapeLine(rows[0]));
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not add BOM line." });
  }
});

router.put("/lines/:id", async (req, res) => {
  try {
    const parsed = readLine(req.body || {});
    if (parsed.error) return res.status(400).json({ error: parsed.error });
    await pool.execute(
      "UPDATE bom_lines SET component=?, material=?, usage_qty=?, uom=?, cost_per_pair=? WHERE id=?",
      [...parsed.values, req.params.id]
    );
    const [rows] = await pool.query("SELECT * FROM bom_lines WHERE id = ?", [req.params.id]);
    if (!rows.length) return res.status(404).json({ error: "BOM line not found." });
    res.json(shapeLine(rows[0]));
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not update BOM line." });
  }
});

router.delete("/lines/:id", async (req, res) => {
  try {
    const [result] = await pool.execute("DELETE FROM bom_lines WHERE id = ?", [req.params.id]);
    if (!result.affectedRows) return res.status(404).json({ error: "BOM line not found." });
    res.status(204).send();
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not delete BOM line." });
  }
});

// ---- BOT lines (Bill of Tooling) ----
const shapeBotLine = (row) => ({
  id: Number(row.id),
  headerId: Number(row.header_id),
  tool: row.tool,
  toolCost: Number(row.tool_cost),
  expectedToolLife: Number(row.expected_tool_life),
  supplierReference: row.supplier_reference || "",
  amortizationMethod: row.amortization_method || "",
  uom: row.uom || "",
  qty: Number(row.qty),
  totalCost: Number(row.total_cost),
});

// Validates a BOT line. Total cost is always computed server-side as qty x tool cost.
function readBotLine(b) {
  const tool = String(b.tool || "").trim();
  const toolCost = Number(b.toolCost);
  const toolLife = Number(b.expectedToolLife || 0);
  const qty = Number(b.qty);
  if (!tool) return { error: "Tool is required." };
  if (!Number.isFinite(toolCost) || toolCost < 0 || toolCost >= 1e12) return { error: "Tool cost must be zero or more." };
  if (!Number.isInteger(toolLife) || toolLife < 0) return { error: "Expected tool life must be a whole number of pairs." };
  if (!Number.isFinite(qty) || qty <= 0 || qty >= 1e9) return { error: "Qty must be greater than zero." };
  const totalCost = Math.round(qty * toolCost * 100) / 100;
  return { values: [tool, toolCost, toolLife, String(b.supplierReference || "").trim(), String(b.amortizationMethod || "").trim(), String(b.uom || "").trim(), qty, totalCost] };
}

router.get("/bot-lines", async (req, res) => {
  try {
    const headerId = Number(req.query.headerId);
    if (!headerId) return res.status(400).json({ error: "headerId is required." });
    const [rows] = await pool.query("SELECT * FROM bot_lines WHERE header_id = ? ORDER BY sort_order, id", [headerId]);
    res.json(rows.map(shapeBotLine));
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not load BOT lines. Run 020_bot_lines.sql." });
  }
});

router.post("/bot-lines", async (req, res) => {
  try {
    const headerId = Number(req.body?.headerId);
    if (!headerId) return res.status(400).json({ error: "Save the main-content record before adding lines." });
    const parsed = readBotLine(req.body || {});
    if (parsed.error) return res.status(400).json({ error: parsed.error });
    const [result] = await pool.execute(
      `INSERT INTO bot_lines (header_id, tool, tool_cost, expected_tool_life, supplier_reference, amortization_method, uom, qty, total_cost, sort_order)
       SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, COALESCE(MAX(sort_order), 0) + 1 FROM bot_lines WHERE header_id = ?`,
      [headerId, ...parsed.values, headerId]
    );
    const [rows] = await pool.query("SELECT * FROM bot_lines WHERE id = ?", [result.insertId]);
    res.status(201).json(shapeBotLine(rows[0]));
  } catch (error) {
    console.error(error);
    if (error.code === "ER_NO_REFERENCED_ROW_2") return res.status(400).json({ error: "Selected record does not exist." });
    res.status(500).json({ error: "Could not add BOT line." });
  }
});

router.put("/bot-lines/:id", async (req, res) => {
  try {
    const parsed = readBotLine(req.body || {});
    if (parsed.error) return res.status(400).json({ error: parsed.error });
    await pool.execute(
      "UPDATE bot_lines SET tool=?, tool_cost=?, expected_tool_life=?, supplier_reference=?, amortization_method=?, uom=?, qty=?, total_cost=? WHERE id=?",
      [...parsed.values, req.params.id]
    );
    const [rows] = await pool.query("SELECT * FROM bot_lines WHERE id = ?", [req.params.id]);
    if (!rows.length) return res.status(404).json({ error: "BOT line not found." });
    res.json(shapeBotLine(rows[0]));
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not update BOT line." });
  }
});

router.delete("/bot-lines/:id", async (req, res) => {
  try {
    const [result] = await pool.execute("DELETE FROM bot_lines WHERE id = ?", [req.params.id]);
    if (!result.affectedRows) return res.status(404).json({ error: "BOT line not found." });
    res.status(204).send();
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not delete BOT line." });
  }
});

// Saves (creates or replaces) the tooling checklist for a header record.
router.put("/tooling/:headerId", async (req, res) => {
  try {
    const checklist = parseJson(req.body?.checklist, {});
    if (!checklist || typeof checklist !== "object" || Array.isArray(checklist)) return res.status(400).json({ error: "Checklist must be an object." });
    await pool.execute(
      "INSERT INTO bom_header_tooling (header_id, checklist) VALUES (?, ?) ON DUPLICATE KEY UPDATE checklist = VALUES(checklist)",
      [req.params.headerId, JSON.stringify(checklist)]
    );
    res.json({ headerId: Number(req.params.headerId), checklist });
  } catch (error) {
    console.error(error);
    if (error.code === "ER_NO_REFERENCED_ROW_2") return res.status(400).json({ error: "Selected record does not exist." });
    res.status(500).json({ error: "Could not save the tooling checklist." });
  }
});

export default router;
