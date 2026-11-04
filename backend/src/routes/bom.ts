// @ts-nocheck
import { Router } from "express";
import { pool } from "../db.js";

const router = Router();

const parseJson = (value, fallback) => {
  if (value == null) return fallback;
  if (typeof value !== "string") return value;
  try { return JSON.parse(value); } catch { return fallback; }
};

const shapeLine = (row) => ({
  id: Number(row.id),
  styleId: Number(row.style_id),
  component: row.component,
  material: row.material,
  usageQty: Number(row.usage_qty),
  uom: row.uom || "",
  revision: Number(row.revision),
  sortOrder: Number(row.sort_order),
});

// Validates a BOM line payload. Returns { error } or { values: [component, material, usageQty, uom, revision] }.
function readLine(b) {
  const component = String(b.component || "").trim();
  const material = String(b.material || "").trim();
  const usageQty = Number(b.usageQty);
  const revision = Number(b.revision ?? 1);
  if (!component || !material) return { error: "Component and material are required." };
  if (!Number.isFinite(usageQty) || usageQty <= 0 || usageQty >= 10000000) return { error: "Usage per pair must be a number greater than zero." };
  if (!Number.isInteger(revision) || revision < 1) return { error: "Revision must be a whole number of 1 or more." };
  return { values: [component, material, usageQty, String(b.uom || "").trim(), revision] };
}

// BOM lines and the tooling checklist for one style.
router.get("/", async (req, res) => {
  try {
    const styleId = Number(req.query.styleId);
    if (!styleId) return res.status(400).json({ error: "styleId is required." });
    const [lines] = await pool.query("SELECT * FROM bom_lines WHERE style_id = ? ORDER BY sort_order, id", [styleId]);
    const [tooling] = await pool.query("SELECT checklist FROM bom_tooling WHERE style_id = ?", [styleId]);
    res.json({ lines: lines.map(shapeLine), tooling: { checklist: parseJson(tooling[0]?.checklist, {}) } });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not load the BOM. Run 010_bom.sql." });
  }
});

router.post("/lines", async (req, res) => {
  try {
    const styleId = Number(req.body?.styleId);
    if (!styleId) return res.status(400).json({ error: "Select a style before adding BOM lines." });
    const parsed = readLine(req.body || {});
    if (parsed.error) return res.status(400).json({ error: parsed.error });
    const [result] = await pool.execute(
      `INSERT INTO bom_lines (style_id, component, material, usage_qty, uom, revision, sort_order)
       SELECT ?, ?, ?, ?, ?, ?, COALESCE(MAX(sort_order), 0) + 1 FROM bom_lines WHERE style_id = ?`,
      [styleId, ...parsed.values, styleId]
    );
    const [rows] = await pool.query("SELECT * FROM bom_lines WHERE id = ?", [result.insertId]);
    res.status(201).json(shapeLine(rows[0]));
  } catch (error) {
    console.error(error);
    if (error.code === "ER_NO_REFERENCED_ROW_2") return res.status(400).json({ error: "Selected style does not exist." });
    res.status(500).json({ error: "Could not add BOM line." });
  }
});

router.put("/lines/:id", async (req, res) => {
  try {
    const parsed = readLine(req.body || {});
    if (parsed.error) return res.status(400).json({ error: parsed.error });
    await pool.execute(
      "UPDATE bom_lines SET component=?, material=?, usage_qty=?, uom=?, revision=? WHERE id=?",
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

// Saves (creates or replaces) the tooling checklist for a style.
router.put("/tooling/:styleId", async (req, res) => {
  try {
    const checklist = parseJson(req.body?.checklist, {});
    if (!checklist || typeof checklist !== "object" || Array.isArray(checklist)) return res.status(400).json({ error: "Checklist must be an object." });
    await pool.execute(
      "INSERT INTO bom_tooling (style_id, checklist) VALUES (?, ?) ON DUPLICATE KEY UPDATE checklist = VALUES(checklist)",
      [req.params.styleId, JSON.stringify(checklist)]
    );
    res.json({ styleId: Number(req.params.styleId), checklist });
  } catch (error) {
    console.error(error);
    if (error.code === "ER_NO_REFERENCED_ROW_2") return res.status(400).json({ error: "Selected style does not exist." });
    res.status(500).json({ error: "Could not save the tooling checklist." });
  }
});

export default router;
