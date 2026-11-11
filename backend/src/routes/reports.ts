// @ts-nocheck
import { Router } from "express";
import { pool } from "../db.js";

const router = Router();

const dateOnly = (v) => {
  if (!v) return null;
  if (v instanceof Date) return `${v.getFullYear()}-${String(v.getMonth() + 1).padStart(2, "0")}-${String(v.getDate()).padStart(2, "0")}`;
  return String(v).slice(0, 10);
};

// Planning report / Gantt chart data source.
// Each "project" is a sample plan (NPD request + style). Its activities carry owner,
// department, status and a start/end date range so the frontend can draw timeline bars.
router.get("/gantt", async (_req, res) => {
  try {
    const [plans] = await pool.query(
      `SELECT p.id, p.sample_stage, p.responsible_developer, p.planned_completion_date,
              n.request_code, n.customer,
              s.id AS style_id, s.style_number, s.style_name, s.brand
       FROM sample_plans p
       JOIN npd_requests n ON n.id = p.npd_request_id
       JOIN styles s ON s.id = p.style_id
       ORDER BY p.updated_at DESC, p.id DESC
       LIMIT 500`
    );

    const ids = plans.map(p => p.id);
    let activities = [];
    if (ids.length) {
      const [rows] = await pool.query(
        `SELECT sample_plan_id, id, title, department, owner, start_date, due_date, status, sort_order
         FROM sample_plan_activities WHERE sample_plan_id IN (?) ORDER BY sort_order, id`,
        [ids]
      );
      activities = rows;
    }

    const byPlan = new Map();
    for (const a of activities) {
      const key = Number(a.sample_plan_id);
      if (!byPlan.has(key)) byPlan.set(key, []);
      const start = dateOnly(a.start_date) || dateOnly(a.due_date);
      const end = dateOnly(a.due_date) || dateOnly(a.start_date);
      byPlan.get(key).push({
        id: Number(a.id),
        title: a.title,
        department: a.department || "",
        owner: a.owner || "",
        startDate: start,
        endDate: end,
        status: a.status,
        sortOrder: Number(a.sort_order || 0),
      });
    }

    const data = plans.map(p => {
      const acts = byPlan.get(Number(p.id)) || [];
      const counts = {
        total: acts.length,
        completed: acts.filter(a => a.status === "Completed").length,
        inProgress: acts.filter(a => a.status === "In Progress").length,
        blocked: acts.filter(a => a.status === "Blocked").length,
        notStarted: acts.filter(a => a.status === "Not Started").length,
      };
      return {
        id: Number(p.id),
        projectCode: p.style_number ? `${p.style_number}` : p.request_code,
        label: `${p.style_number} · ${p.style_name}`,
        npdRequestId: p.request_code || "",
        customer: p.customer || p.brand || "",
        owner: p.responsible_developer || "",
        stage: p.sample_stage || "",
        styleNumber: p.style_number || "",
        styleName: p.style_name || "",
        plannedCompletionDate: dateOnly(p.planned_completion_date),
        counts,
        activities: acts,
      };
    });

    res.json({ data });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not build the planning report. Run 008_sample_planning.sql and 025_activity_start_date.sql." });
  }
});

// NPD stage-wise WIP: one row per NPD request showing its style, customer, current stage,
// responsible owner and a derived work status. Stage/owner come from the NPD's sample plan
// (if one exists); the status is derived from that plan's activities.
router.get("/npd-wip", async (_req, res) => {
  try {
    // Latest sample plan per NPD request (by most recently updated), with its style.
    const [rows] = await pool.query(
      `SELECT n.id AS npd_id, n.request_code, n.customer, n.customer_style, n.status AS npd_status,
              p.id AS plan_id, p.sample_stage, p.responsible_developer,
              s.style_number, s.style_name
       FROM npd_requests n
       LEFT JOIN sample_plans p
         ON p.id = (SELECT p2.id FROM sample_plans p2 WHERE p2.npd_request_id = n.id ORDER BY p2.updated_at DESC, p2.id DESC LIMIT 1)
       LEFT JOIN styles s ON s.id = p.style_id
       ORDER BY n.created_at DESC
       LIMIT 500`
    );

    const planIds = rows.map(r => r.plan_id).filter(Boolean);
    const activitiesByPlan = new Map();
    if (planIds.length) {
      const [acts] = await pool.query(
        `SELECT sample_plan_id, status FROM sample_plan_activities WHERE sample_plan_id IN (?)`,
        [planIds]
      );
      for (const a of acts) {
        const key = Number(a.sample_plan_id);
        if (!activitiesByPlan.has(key)) activitiesByPlan.set(key, []);
        activitiesByPlan.get(key).push(a.status);
      }
    }

    // Derive a WIP status from the plan's activity statuses; fall back to the NPD status.
    const deriveStatus = (planId, npdStatus) => {
      const list = planId ? activitiesByPlan.get(Number(planId)) : null;
      if (!list || !list.length) return npdStatus || "Not Started";
      if (list.some(s => s === "Blocked")) return "On Hold";
      if (list.some(s => s === "In Progress")) return "In Progress";
      if (list.every(s => s === "Completed")) return "Completed";
      return "Not Started";
    };

    const data = rows.map(r => ({
      npdRequestId: r.request_code || "",
      style: r.style_number ? `${r.style_number}${r.style_name ? ` · ${r.style_name}` : ""}` : (r.customer_style || "—"),
      customer: r.customer || "",
      currentStage: r.sample_stage || "—",
      owner: r.responsible_developer || "—",
      status: deriveStatus(r.plan_id, r.npd_status),
    }));

    res.json({ data });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not build the NPD WIP report. Ensure the NPD, Styles and Sample Planning tables exist." });
  }
});

// Critical path & overdue tasks: activities that need attention based on their due date
// and dependency (the preceding activity in the plan). Only unfinished activities are listed.
// Status: Overdue (due date already passed), At Risk (due within 3 days), On Track (later).
router.get("/critical-path", async (_req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT a.id, a.title, a.owner, a.department, a.due_date, a.status, a.sort_order,
              n.request_code, s.style_number, s.style_name,
              (SELECT a2.title FROM sample_plan_activities a2
                WHERE a2.sample_plan_id = a.sample_plan_id AND a2.sort_order < a.sort_order
                ORDER BY a2.sort_order DESC, a2.id DESC LIMIT 1) AS dependency
       FROM sample_plan_activities a
       JOIN sample_plans p ON p.id = a.sample_plan_id
       JOIN npd_requests n ON n.id = p.npd_request_id
       JOIN styles s ON s.id = p.style_id
       WHERE a.status <> 'Completed'
       ORDER BY (a.due_date IS NULL), a.due_date ASC, a.sort_order ASC
       LIMIT 500`
    );

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const AT_RISK_DAYS = 3;

    const data = rows.map(r => {
      const due = r.due_date ? new Date(`${dateOnly(r.due_date)}T00:00:00`) : null;
      let status = "On Track";
      if (r.status === "Blocked") {
        status = "At Risk";
      } else if (due) {
        const diffDays = Math.round((due.getTime() - today.getTime()) / 86400000);
        if (diffDays < 0) status = "Overdue";
        else if (diffDays <= AT_RISK_DAYS) status = "At Risk";
      }
      return {
        npdRequestId: r.request_code || "",
        activity: r.title || "",
        owner: r.owner || r.department || "—",
        plannedDue: dateOnly(r.due_date),
        dependency: r.dependency || "—",
        status,
      };
    });

    res.json({ data });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not build the critical path report. Run 008_sample_planning.sql." });
  }
});

export default router;
