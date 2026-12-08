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

// Sample cycle time: days from NPD request creation to sample dispatch and customer approval.
// Dispatch = earliest actual completion date of a production entry for the NPD's sample plans.
// Approval = earliest "Approved" customer feedback on those entries (null => Pending).
// Cycle time = request date to dispatch date, in days (null until dispatched).
router.get("/sample-cycle-time", async (_req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT n.request_code, n.customer_style,
              DATE(n.created_at) AS request_date,
              (SELECT s.style_number FROM sample_plans p JOIN styles s ON s.id = p.style_id
                 WHERE p.npd_request_id = n.id ORDER BY p.updated_at DESC, p.id DESC LIMIT 1) AS style_number,
              (SELECT s.style_name FROM sample_plans p JOIN styles s ON s.id = p.style_id
                 WHERE p.npd_request_id = n.id ORDER BY p.updated_at DESC, p.id DESC LIMIT 1) AS style_name,
              (SELECT MIN(e.actual_completion_date) FROM sample_production_entries e
                 JOIN sample_plans p ON p.id = e.sample_plan_id
                 WHERE p.npd_request_id = n.id AND e.actual_completion_date IS NOT NULL) AS dispatch_date,
              (SELECT DATE(MIN(f.updated_at)) FROM customer_feedback f
                 JOIN sample_production_entries e ON e.id = f.production_entry_id
                 JOIN sample_plans p ON p.id = e.sample_plan_id
                 WHERE p.npd_request_id = n.id AND f.decision = 'Approved') AS approval_date
       FROM npd_requests n
       ORDER BY n.created_at DESC
       LIMIT 500`
    );
    const iso = (d) => (d ? (d instanceof Date ? d.toLocaleDateString("en-CA") : String(d).slice(0, 10)) : null);
    const data = rows.map(r => {
      const requestDate = iso(r.request_date);
      const dispatchDate = iso(r.dispatch_date);
      const cycleDays = requestDate && dispatchDate
        ? Math.max(0, Math.round((new Date(`${dispatchDate}T00:00:00`).getTime() - new Date(`${requestDate}T00:00:00`).getTime()) / 86400000))
        : null;
      return {
        npdRequestId: r.request_code || "",
        style: r.style_number ? `${r.style_number}${r.style_name ? ` · ${r.style_name}` : ""}` : (r.customer_style || "—"),
        requestDate,
        sampleDispatch: dispatchDate,
        approvalDate: iso(r.approval_date),
        cycleTimeDays: cycleDays,
      };
    });
    res.json({ data });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not build the sample cycle time report. Ensure the NPD, Sample Planning, Sample Production and Customer Feedback tables exist." });
  }
});

// Material development status: one row per sample material with its supplier, swatch / lab dip
// state (from the material's status), testing state and a derived readiness.
// Testing is taken from the latest QC result of each production entry for the material's style:
// any Fail => Failed, all Pass => Passed, some Pass => In Progress, none recorded => Not Started.
router.get("/material-status", async (_req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT m.id, m.material_code, m.description, m.supplier, m.status, m.style_id,
              s.style_number, s.style_name
       FROM sample_materials m
       LEFT JOIN styles s ON s.id = m.style_id
       ORDER BY m.updated_at DESC, m.id DESC
       LIMIT 500`
    );

    // Latest QC result per production entry, grouped by style.
    const [qc] = await pool.query(
      `SELECT p.style_id, q.result
       FROM testing_qc_results q
       JOIN sample_production_entries e ON e.id = q.sample_production_id
       JOIN sample_plans p ON p.id = e.sample_plan_id
       WHERE q.revision = (SELECT MAX(q2.revision) FROM testing_qc_results q2 WHERE q2.sample_production_id = q.sample_production_id)`
    );
    const resultsByStyle = new Map();
    for (const r of qc) {
      const key = Number(r.style_id);
      if (!resultsByStyle.has(key)) resultsByStyle.set(key, []);
      resultsByStyle.get(key).push(r.result);
    }

    const swatchOf = (status) =>
      status === "Under Evaluation" ? "In Progress" : (status || "Pending");

    const testingOf = (styleId) => {
      const list = styleId ? resultsByStyle.get(Number(styleId)) : null;
      if (!list || !list.length) return "Not Started";
      if (list.some(x => x === "Fail / rework required")) return "Failed";
      if (list.every(x => x === "Pass")) return "Passed";
      return "In Progress";
    };

    const readinessOf = (swatch, testing) => {
      if (swatch === "Rejected" || testing === "Failed") return "Blocked";
      if (swatch === "Approved" && testing === "Passed") return "Ready";
      if (swatch === "Pending" && testing === "Not Started") return "Blocked";
      return "In Progress";
    };

    const data = rows.map(r => {
      const swatchLabDip = swatchOf(r.status);
      const testing = testingOf(r.style_id);
      return {
        style: r.style_number ? `${r.style_number}${r.style_name ? ` · ${r.style_name}` : ""}` : "—",
        material: r.description || r.material_code || "—",
        supplier: r.supplier || "—",
        swatchLabDip,
        testing,
        readiness: readinessOf(swatchLabDip, testing),
      };
    });
    res.json({ data });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not build the material development status report. Ensure the Sample Materials and Testing & QC tables exist." });
  }
});

// Customer approval pending: submitted samples whose customer review is still "Under review".
// Submitted on = when the feedback record was created; age = whole days since then.
router.get("/customer-approval-pending", async (_req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT f.id, f.sample_reference, f.follow_up_owner, DATE(f.created_at) AS submitted_on,
              DATEDIFF(CURDATE(), DATE(f.created_at)) AS age_days,
              e.sample_order,
              COALESCE(NULLIF(e.customer, ''), n.customer) AS customer,
              s.style_number, s.style_name
       FROM customer_feedback f
       LEFT JOIN sample_production_entries e ON e.id = f.production_entry_id
       LEFT JOIN sample_plans p ON p.id = e.sample_plan_id
       LEFT JOIN npd_requests n ON n.id = p.npd_request_id
       LEFT JOIN styles s ON s.id = p.style_id
       WHERE f.decision = 'Under review'
       ORDER BY f.created_at ASC
       LIMIT 500`
    );
    const data = rows.map(r => ({
      sampleId: r.sample_reference || r.sample_order || `FB-${r.id}`,
      style: r.style_number ? `${r.style_number}${r.style_name ? ` · ${r.style_name}` : ""}` : "—",
      customer: r.customer || "—",
      submittedOn: r.submitted_on instanceof Date ? r.submitted_on.toLocaleDateString("en-CA") : (r.submitted_on ? String(r.submitted_on).slice(0, 10) : null),
      followUpOwner: r.follow_up_owner || "—",
      ageDays: Math.max(0, Number(r.age_days) || 0),
    }));
    res.json({ data });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not build the customer approval pending report. Ensure the Customer Feedback and Sample Production tables exist." });
  }
});

// Revision & change history: every saved revision of a tech pack, tech specification and
// BOM / BOT record, newest first. Only these records are versioned in the app, so styles and
// colourways do not appear. "Changed by" exists only on tech packs (prepared by); the reason is
// the tech pack revision notes, or the spec's approval comment / engineering notes.
router.get("/revision-history", async (_req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT * FROM (
         SELECT t.updated_at AS changed_at, CONCAT(s.style_number, ' · ', s.style_name) AS style,
                'Tech Pack' COLLATE utf8mb4_unicode_ci AS area, CAST(t.revision AS CHAR) COLLATE utf8mb4_unicode_ci AS revision,
                t.prepared_by COLLATE utf8mb4_unicode_ci AS changed_by, t.revision_notes COLLATE utf8mb4_unicode_ci AS reason
         FROM tech_packs t JOIN styles s ON s.id = t.style_id
         UNION ALL
         SELECT x.updated_at, CONCAT(s.style_number, ' · ', s.style_name),
                'Tech Specification' COLLATE utf8mb4_unicode_ci, CAST(x.revision AS CHAR) COLLATE utf8mb4_unicode_ci,
                '' COLLATE utf8mb4_unicode_ci, COALESCE(NULLIF(x.approval_comment, ''), x.engineering_notes) COLLATE utf8mb4_unicode_ci
         FROM tech_specifications x JOIN styles s ON s.id = x.style_id
         UNION ALL
         SELECT h.updated_at, h.article COLLATE utf8mb4_unicode_ci, h.bom_type COLLATE utf8mb4_unicode_ci, h.revision COLLATE utf8mb4_unicode_ci, '' COLLATE utf8mb4_unicode_ci, '' COLLATE utf8mb4_unicode_ci
         FROM bom_headers h
       ) h
       ORDER BY changed_at DESC
       LIMIT 500`
    );
    const revLabel = (v) => {
      const n = Number(v);
      return Number.isFinite(n) && String(v).trim() !== "" ? `Rev ${String(n).padStart(2, "0")}` : `Rev ${v}`;
    };
    const data = rows.map(r => ({
      changeDate: r.changed_at instanceof Date ? r.changed_at.toLocaleDateString("en-CA") : (r.changed_at ? String(r.changed_at).slice(0, 10) : null),
      style: r.style || "—",
      area: r.area,
      revision: revLabel(r.revision),
      changedBy: r.changed_by || "—",
      reason: (r.reason || "").trim() || "—",
    }));
    res.json({ data });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not build the revision & change history report. Ensure the Tech Pack, Tech Specification and BOM tables exist." });
  }
});

// First-time sample approval: one row per sample plan that has production entries.
// First submission result = customer decision on the first sample (lowest revision) of the plan
// ("Under review" or no feedback => Pending). Revisions = extra sample revisions after the first.
// QC result = latest Testing & QC result on the plan's most recent tested sample.
router.get("/first-time-approval", async (_req, res) => {
  try {
    const [plans] = await pool.query(
      `SELECT p.id, n.customer, s.style_number, s.style_name
       FROM sample_plans p
       JOIN styles s ON s.id = p.style_id
       LEFT JOIN npd_requests n ON n.id = p.npd_request_id
       WHERE EXISTS (SELECT 1 FROM sample_production_entries e WHERE e.sample_plan_id = p.id)
       ORDER BY p.updated_at DESC, p.id DESC
       LIMIT 500`
    );
    if (!plans.length) return res.json({ data: [] });
    const planIds = plans.map(p => p.id);

    const [entries] = await pool.query(
      `SELECT id, sample_plan_id, revision FROM sample_production_entries
       WHERE sample_plan_id IN (?) ORDER BY revision ASC, id ASC`, [planIds]);
    const entryIds = entries.map(e => e.id);

    const [feedback] = await pool.query(
      `SELECT id, production_entry_id, decision, feedback_details FROM customer_feedback
       WHERE production_entry_id IN (?) ORDER BY id ASC`, [entryIds]);
    const [qc] = await pool.query(
      `SELECT id, sample_production_id, result, revision FROM testing_qc_results
       WHERE sample_production_id IN (?) ORDER BY revision ASC, id ASC`, [entryIds]);

    const entriesByPlan = new Map();
    for (const e of entries) {
      const k = Number(e.sample_plan_id);
      if (!entriesByPlan.has(k)) entriesByPlan.set(k, []);
      entriesByPlan.get(k).push(e);
    }
    const firstFeedback = new Map();   // entry id -> earliest feedback
    for (const f of feedback) { const k = Number(f.production_entry_id); if (!firstFeedback.has(k)) firstFeedback.set(k, f); }
    const latestQc = new Map();        // entry id -> latest QC result
    for (const q of qc) latestQc.set(Number(q.sample_production_id), q);

    const decisionLabel = (d) => (d === "Approved" ? "Approved" : d === "Rejected / revision required" ? "Rejected" : "Pending");
    const qcLabel = (r) => (r === "Pass" ? "Passed" : r === "Fail / rework required" ? "Failed" : "Pending");

    const data = plans.map(p => {
      const list = entriesByPlan.get(Number(p.id)) || [];
      const first = list[0];
      const fb = first ? firstFeedback.get(Number(first.id)) : null;
      const firstResult = fb ? decisionLabel(fb.decision) : "Pending";
      const maxRev = list.reduce((m, e) => Math.max(m, Number(e.revision) || 1), 1);
      const revisions = Math.max(maxRev - 1, list.length - 1);
      // Most recent sample that has been tested.
      let qcResult = "Not tested";
      for (let i = list.length - 1; i >= 0; i--) {
        const q = latestQc.get(Number(list[i].id));
        if (q) { qcResult = qcLabel(q.result); break; }
      }
      const remarks =
        firstResult === "Approved" ? (revisions === 0 ? "Approved first time" : `Approved after ${revisions} revision${revisions > 1 ? "s" : ""}`)
        : firstResult === "Rejected" ? ((fb?.feedback_details || "").trim() || "Revision required")
        : "Awaiting customer review";
      return {
        style: `${p.style_number}${p.style_name ? ` · ${p.style_name}` : ""}`,
        customer: p.customer || "—",
        firstSubmissionResult: firstResult,
        revisions,
        qcResult,
        remarks,
      };
    });
    res.json({ data });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not build the first-time sample approval report. Ensure the Sample Production, Customer Feedback and Testing & QC tables exist." });
  }
});

// Production release readiness: one row per style with the four release gates.
//  - Tech Pack: latest revision Approved/Released => Ready, any other status => In Progress, none => Pending.
//  - BOM / BOT: records whose article matches the style number; all Approved => Ready, none => Pending,
//    otherwise In Progress.
//  - Sample QC: latest QC result of each sample of the style; any fail => Failed, all pass => Passed,
//    none => Pending, otherwise In Progress.
//  - Customer approval: the most recent customer decision on the style's samples (none / under review => Pending).
// Release status is "Ready for Release" only when all four gates are cleared, otherwise "Blocked".
router.get("/release-readiness", async (_req, res) => {
  try {
    const [styles] = await pool.query(
      "SELECT id, style_number, style_name FROM styles ORDER BY id DESC LIMIT 500"
    );
    if (!styles.length) return res.json({ data: [] });

    const [packs] = await pool.query("SELECT style_id, status FROM tech_packs ORDER BY revision ASC, id ASC");
    const [headers] = await pool.query("SELECT article, approval_status FROM bom_headers");
    const [qc] = await pool.query(
      `SELECT p.style_id, q.result
       FROM testing_qc_results q
       JOIN sample_production_entries e ON e.id = q.sample_production_id
       JOIN sample_plans p ON p.id = e.sample_plan_id
       WHERE q.revision = (SELECT MAX(q2.revision) FROM testing_qc_results q2 WHERE q2.sample_production_id = q.sample_production_id)`
    );
    const [feedback] = await pool.query(
      `SELECT p.style_id, f.decision
       FROM customer_feedback f
       JOIN sample_production_entries e ON e.id = f.production_entry_id
       JOIN sample_plans p ON p.id = e.sample_plan_id
       ORDER BY f.id ASC`
    );

    const latestPack = new Map();          // style id -> status of highest revision
    for (const p of packs) latestPack.set(Number(p.style_id), p.status);
    const headersByArticle = new Map();    // lower-cased article -> approval statuses
    for (const h of headers) {
      const k = String(h.article || "").trim().toLowerCase();
      if (!headersByArticle.has(k)) headersByArticle.set(k, []);
      headersByArticle.get(k).push(h.approval_status || "Draft");
    }
    const qcByStyle = new Map();
    for (const q of qc) {
      const k = Number(q.style_id);
      if (!qcByStyle.has(k)) qcByStyle.set(k, []);
      qcByStyle.get(k).push(q.result);
    }
    const latestDecision = new Map();      // style id -> most recent decision
    for (const f of feedback) latestDecision.set(Number(f.style_id), f.decision);

    const data = styles.map(s => {
      const packStatus = latestPack.get(Number(s.id));
      const techPack = !packStatus ? "Pending" : (packStatus === "Approved" || packStatus === "Released" ? "Ready" : "In Progress");

      const hs = headersByArticle.get(String(s.style_number || "").trim().toLowerCase()) || [];
      const bomBot = !hs.length ? "Pending" : (hs.every(x => x === "Approved") ? "Ready" : "In Progress");

      const results = qcByStyle.get(Number(s.id)) || [];
      const sampleQc = !results.length ? "Pending"
        : results.some(r => r === "Fail / rework required") ? "Failed"
        : results.every(r => r === "Pass") ? "Passed" : "In Progress";

      const d = latestDecision.get(Number(s.id));
      const customerApproval = d === "Approved" ? "Approved" : d === "Rejected / revision required" ? "Rejected" : "Pending";

      const ready = techPack === "Ready" && bomBot === "Ready" && sampleQc === "Passed" && customerApproval === "Approved";
      return {
        style: `${s.style_number}${s.style_name ? ` · ${s.style_name}` : ""}`,
        techPack, bomBot, sampleQc, customerApproval,
        releaseStatus: ready ? "Ready for Release" : "Blocked",
      };
    });
    res.json({ data });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not build the production release readiness report. Ensure the Styles, Tech Pack, BOM, Testing & QC and Customer Feedback tables exist." });
  }
});

// NPD Tracker: stage-wise target vs actual. One row per NPD request across the 11 PLM stages.
//  Target: the app stores no per-stage targets, so the window from the request date to the NPD
//    target date (or 33 days when none is set) is split evenly across the stages.
//  Actual: taken from each module's records - start = earliest record created, finish = when
//    every record of that stage is complete (approved / passed / decided).
const TRACKER_STAGES = [
  "NPD Request", "Style & Colourways", "Sample Materials", "Sample Planning", "Tech Specification",
  "BOM / BOT", "Tech Pack", "Sample Production", "Testing & QC", "Customer Feedback", "Approvals & Release",
];
const addDays = (iso, n) => {
  const d = new Date(`${iso}T00:00:00`);
  d.setDate(d.getDate() + n);
  return dateOnly(d);
};
const diffDays = (a, b) => Math.round((new Date(`${b}T00:00:00`) - new Date(`${a}T00:00:00`)) / 86400000);

router.get("/stage-tracker", async (_req, res) => {
  try {
    const [npds] = await pool.query(
      `SELECT n.id, n.request_code, n.customer, n.status, n.created_at, n.target_date,
              p.id AS plan_id, p.sample_stage, p.responsible_developer, p.created_at AS plan_created,
              s.id AS style_id, s.style_number, s.style_name, s.created_at AS style_created
       FROM npd_requests n
       LEFT JOIN sample_plans p
         ON p.id = (SELECT p2.id FROM sample_plans p2 WHERE p2.npd_request_id = n.id ORDER BY p2.updated_at DESC, p2.id DESC LIMIT 1)
       LEFT JOIN styles s ON s.id = p.style_id
       ORDER BY n.created_at DESC
       LIMIT 200`
    );
    if (!npds.length) return res.json({ data: [], stages: TRACKER_STAGES });

    const styleIds = [...new Set(npds.map(r => r.style_id).filter(Boolean))];
    const planIds = [...new Set(npds.map(r => r.plan_id).filter(Boolean))];
    const articles = [...new Set(npds.map(r => String(r.style_number || "").trim().toLowerCase()).filter(Boolean))];
    const none = [0];
    const keyed = (rows, k) => new Map(rows.map(r => [String(r[k]).toLowerCase(), r]));

    const [colourways] = await pool.query(
      "SELECT style_id, COUNT(*) AS n, MIN(created_at) AS first_at, MAX(created_at) AS last_at FROM style_colourways WHERE style_id IN (?) GROUP BY style_id", [styleIds.length ? styleIds : none]);
    const [materials] = await pool.query(
      "SELECT style_id, COUNT(*) AS n, SUM(status = 'Approved') AS done, MIN(created_at) AS first_at, MAX(updated_at) AS last_at FROM sample_materials WHERE style_id IN (?) GROUP BY style_id", [styleIds.length ? styleIds : none]);
    const [activities] = await pool.query(
      "SELECT sample_plan_id AS plan_id, COUNT(*) AS n, SUM(status = 'Completed') AS done, MIN(created_at) AS first_at, MAX(updated_at) AS last_at FROM sample_plan_activities WHERE sample_plan_id IN (?) GROUP BY sample_plan_id", [planIds.length ? planIds : none]);
    const [specs] = await pool.query(
      "SELECT style_id, COUNT(*) AS n, SUM(status = 'Approved') AS done, MIN(created_at) AS first_at, MAX(updated_at) AS last_at FROM tech_specifications WHERE style_id IN (?) GROUP BY style_id", [styleIds.length ? styleIds : none]);
    const [boms] = await pool.query(
      "SELECT LOWER(TRIM(article)) AS article, COUNT(*) AS n, SUM(approval_status = 'Approved') AS done, MIN(created_at) AS first_at, MAX(updated_at) AS last_at FROM bom_headers WHERE LOWER(TRIM(article)) IN (?) GROUP BY LOWER(TRIM(article))", [articles.length ? articles : ["-"]]);
    const [packs] = await pool.query(
      "SELECT style_id, COUNT(*) AS n, SUM(status IN ('Approved','Released')) AS done, SUM(status = 'Released') AS released, MIN(created_at) AS first_at, MAX(updated_at) AS last_at FROM tech_packs WHERE style_id IN (?) GROUP BY style_id", [styleIds.length ? styleIds : none]);
    const [production] = await pool.query(
      "SELECT sample_plan_id AS plan_id, COUNT(*) AS n, SUM(actual_completion_date IS NOT NULL) AS done, MIN(created_at) AS first_at, MAX(actual_completion_date) AS last_at FROM sample_production_entries WHERE sample_plan_id IN (?) GROUP BY sample_plan_id", [planIds.length ? planIds : none]);
    const [qc] = await pool.query(
      `SELECT e.sample_plan_id AS plan_id, COUNT(*) AS n, SUM(q.result = 'Pass') AS done, MIN(q.created_at) AS first_at, MAX(q.updated_at) AS last_at
       FROM testing_qc_results q JOIN sample_production_entries e ON e.id = q.sample_production_id
       WHERE e.sample_plan_id IN (?) AND q.revision = (SELECT MAX(q2.revision) FROM testing_qc_results q2 WHERE q2.sample_production_id = q.sample_production_id)
       GROUP BY e.sample_plan_id`, [planIds.length ? planIds : none]);
    const [feedback] = await pool.query(
      `SELECT e.sample_plan_id AS plan_id, COUNT(*) AS n, SUM(f.decision <> 'Under review') AS done, MIN(f.created_at) AS first_at, MAX(f.updated_at) AS last_at
       FROM customer_feedback f JOIN sample_production_entries e ON e.id = f.production_entry_id
       WHERE e.sample_plan_id IN (?) GROUP BY e.sample_plan_id`, [planIds.length ? planIds : none]);

    const m = {
      colourways: keyed(colourways, "style_id"), materials: keyed(materials, "style_id"), activities: keyed(activities, "plan_id"),
      specs: keyed(specs, "style_id"), boms: keyed(boms, "article"), packs: keyed(packs, "style_id"),
      production: keyed(production, "plan_id"), qc: keyed(qc, "plan_id"), feedback: keyed(feedback, "plan_id"),
    };

    // Turns an aggregate row into { actualStart, actualEnd, state, progress }.
    const actual = (r, doneOverride) => {
      if (!r || !Number(r.n)) return { actualStart: null, actualEnd: null, state: "none", progress: null };
      const n = Number(r.n);
      const done = doneOverride != null ? doneOverride : Number(r.done || 0);
      const finished = done >= n;
      return {
        actualStart: dateOnly(r.first_at),
        actualEnd: finished ? dateOnly(r.last_at) : null,
        state: finished ? "done" : "progress",
        progress: finished ? 100 : Math.round((done / n) * 100),
      };
    };

    const data = npds.map(r => {
      const start = dateOnly(r.created_at);
      const end = dateOnly(r.target_date) && diffDays(start, dateOnly(r.target_date)) >= TRACKER_STAGES.length
        ? dateOnly(r.target_date) : addDays(start, 3 * TRACKER_STAGES.length);
      const span = diffDays(start, end);
      const targetOf = (i) => {
        const a = Math.round((i * span) / TRACKER_STAGES.length);
        const b = Math.max(Math.round(((i + 1) * span) / TRACKER_STAGES.length), a + 1);
        return { targetStart: addDays(start, a), targetEnd: addDays(start, b) };
      };

      const sid = r.style_id ? String(r.style_id) : null;
      const pid = r.plan_id ? String(r.plan_id) : null;
      const art = String(r.style_number || "").trim().toLowerCase();
      const pack = sid ? m.packs.get(sid) : null;

      const stageActual = [
        // 1 NPD Request: finished once approved.
        { actualStart: start, actualEnd: r.status === "Approved" ? dateOnly(r.created_at) : null, state: r.status === "Approved" ? "done" : "progress", progress: r.status === "Approved" ? 100 : null },
        // 2 Style & Colourways: started with the style, finished once a colourway exists.
        (() => { const c = sid ? m.colourways.get(sid) : null; return r.style_id
          ? { actualStart: dateOnly(r.style_created), actualEnd: c ? dateOnly(c.last_at) : null, state: c ? "done" : "progress", progress: c ? 100 : null }
          : actual(null); })(),
        actual(sid ? m.materials.get(sid) : null),
        actual(pid ? m.activities.get(pid) : null),
        actual(sid ? m.specs.get(sid) : null),
        actual(art ? m.boms.get(art) : null),
        actual(pack),
        actual(pid ? m.production.get(pid) : null),
        actual(pid ? m.qc.get(pid) : null),
        actual(pid ? m.feedback.get(pid) : null),
        // 11 Approvals & Release: finished when the tech pack is Released.
        pack && Number(pack.released) > 0
          ? { actualStart: dateOnly(pack.last_at), actualEnd: dateOnly(pack.last_at), state: "done", progress: 100 }
          : pack && Number(pack.done) > 0
            ? { actualStart: dateOnly(pack.last_at), actualEnd: null, state: "progress", progress: null }
            : actual(null),
      ];

      return {
        id: Number(r.id),
        npdRequestId: r.request_code || "",
        style: r.style_number ? `${r.style_number}${r.style_name ? ` · ${r.style_name}` : ""}` : "—",
        styleName: r.style_name || "",
        styleNumber: r.style_number || "",
        customer: r.customer || "",
        owner: r.responsible_developer || "",
        currentStage: r.sample_stage || "",
        stages: stageActual.map((a, i) => ({ stage: TRACKER_STAGES[i], ...targetOf(i), ...a })),
      };
    });

    res.json({ data, stages: TRACKER_STAGES });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not build the NPD stage tracker. Ensure the NPD, Styles, Sample Planning, Tech Spec, BOM, Tech Pack, Production, QC and Feedback tables exist." });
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

// Cost breakdown document (CBD): one entry per BOM record.
//  - Material rows come from the BOM lines (cost per pair, INR). Rate = cost per pair / usage.
//  - Tool rows come from the latest BOT record with the same article. Tool cost per pair =
//    line total / expected tool life (pairs), or the full line total when no tool life is set.
//  - Customer, sample type, season and image come from the style, its sample plan and the BOM record.
//  - Currency, exchange rate, target cost, other costs, remarks and sign-off names are saved in bom_cbd.
const parseJsonSafe = (v, fb) => { if (v == null) return fb; if (typeof v !== "string") return v; try { return JSON.parse(v); } catch { return fb; } };
const round2 = (n) => Math.round(n * 100) / 100;

router.get("/cost-breakdown", async (_req, res) => {
  try {
    const [headers] = await pool.query(
      "SELECT id, article, season, revision, status, approval_status, updated_at FROM bom_headers WHERE bom_type = 'BOM' ORDER BY updated_at DESC, id DESC LIMIT 500"
    );
    const ids = headers.map(h => h.id);
    let lines = [], cbds = [];
    if (ids.length) {
      [lines] = await pool.query(
        "SELECT header_id, component, material, uom, usage_qty, cost_per_pair FROM bom_lines WHERE header_id IN (?) ORDER BY sort_order, id", [ids]);
      [cbds] = await pool.query("SELECT * FROM bom_cbd WHERE header_id IN (?)", [ids]);
    }
    const linesBy = new Map();
    for (const l of lines) {
      const k = Number(l.header_id);
      if (!linesBy.has(k)) linesBy.set(k, []);
      const usage = Number(l.usage_qty), cost = Number(l.cost_per_pair || 0);
      linesBy.get(k).push({ component: l.component, material: l.material, uom: l.uom || "", usageQty: usage, costPerPair: cost, rate: usage > 0 ? round2(cost / usage) : 0 });
    }
    const cbdBy = new Map(cbds.map(c => [Number(c.header_id), c]));

    const data = [];
    for (const h of headers) {
      const [styles] = await pool.query(
        `SELECT s.id, s.style_number, s.style_name, s.brand,
                (SELECT c.id FROM style_colourways c WHERE c.style_id = s.id AND c.image_data IS NOT NULL ORDER BY c.id LIMIT 1) AS image_cw
         FROM styles s WHERE LOWER(TRIM(s.style_number)) = LOWER(TRIM(?)) LIMIT 1`, [h.article]);
      const s = styles[0];
      let customer = s?.brand || "", sampleType = "";
      if (s) {
        const [plans] = await pool.query(
          `SELECT p.sample_stage, n.customer FROM sample_plans p LEFT JOIN npd_requests n ON n.id = p.npd_request_id
           WHERE p.style_id = ? ORDER BY p.updated_at DESC, p.id DESC LIMIT 1`, [s.id]);
        if (plans[0]) { sampleType = plans[0].sample_stage || ""; customer = plans[0].customer || customer; }
      }
      const [bots] = await pool.query(
        "SELECT id FROM bom_headers WHERE bom_type = 'BOT' AND LOWER(TRIM(article)) = LOWER(TRIM(?)) ORDER BY updated_at DESC, id DESC LIMIT 1", [h.article]);
      let tools = [];
      if (bots[0]) {
        const [bl] = await pool.query("SELECT tool, supplier_reference, amortization_method, expected_tool_life, total_cost FROM bot_lines WHERE header_id = ? ORDER BY sort_order, id", [bots[0].id]);
        tools = bl.map(t => {
          const life = Number(t.expected_tool_life || 0), total = Number(t.total_cost || 0);
          return { tool: t.tool, description: t.supplier_reference || t.amortization_method || "", costPerPair: round2(life > 0 ? total / life : total) };
        });
      }
      const c = cbdBy.get(Number(h.id));
      const materialCost = round2((linesBy.get(Number(h.id)) || []).reduce((a, l) => a + l.costPerPair, 0));
      data.push({
        id: Number(h.id), article: h.article, season: h.season || "", revision: h.revision || "1",
        approvalStatus: h.approval_status || "Draft",
        styleName: s?.style_name || "", customer, sampleType,
        imageUrl: s?.image_cw ? `/api/styles/${s.id}/colourways/${s.image_cw}/image` : null,
        date: dateOnly(h.updated_at),
        materials: linesBy.get(Number(h.id)) || [], tools, materialCost,
        currency: c?.currency || "USD", exchangeRate: Number(c?.exchange_rate || 85), targetCost: Number(c?.target_cost || 0),
        otherCosts: parseJsonSafe(c?.other_costs, []), remarks: c?.remarks ?? "",
        preparedBy: c?.prepared_by || "", checkedBy: c?.checked_by || "", approvedBy: c?.approved_by || "",
      });
    }
    res.json({ data });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not build the cost breakdown report. Run 026 and 027 migrations." });
  }
});

// Saves the editable CBD fields for one BOM record.
router.put("/cost-breakdown/:headerId", async (req, res) => {
  try {
    const b = req.body || {};
    const rate = Number(b.exchangeRate), target = Number(b.targetCost || 0);
    if (!Number.isFinite(rate) || rate <= 0 || rate >= 1e6) return res.status(400).json({ error: "Exchange rate must be greater than zero." });
    if (!Number.isFinite(target) || target < 0 || target >= 1e12) return res.status(400).json({ error: "Target cost must be zero or more." });
    const others = (Array.isArray(b.otherCosts) ? b.otherCosts : []).slice(0, 50).map(o => ({
      name: String(o.name || "").trim().slice(0, 120), description: String(o.description || "").trim().slice(0, 255),
      costInr: Math.max(0, Number(o.costInr) || 0),
    })).filter(o => o.name || o.costInr);
    const currency = ["USD", "EUR", "GBP"].includes(b.currency) ? b.currency : "USD";
    const [h] = await pool.query("SELECT id FROM bom_headers WHERE id = ?", [req.params.headerId]);
    if (!h.length) return res.status(404).json({ error: "BOM record not found." });
    await pool.execute(
      `INSERT INTO bom_cbd (header_id, currency, exchange_rate, target_cost, other_costs, remarks, prepared_by, checked_by, approved_by)
       VALUES (?,?,?,?,?,?,?,?,?)
       ON DUPLICATE KEY UPDATE currency=VALUES(currency), exchange_rate=VALUES(exchange_rate), target_cost=VALUES(target_cost),
         other_costs=VALUES(other_costs), remarks=VALUES(remarks), prepared_by=VALUES(prepared_by), checked_by=VALUES(checked_by), approved_by=VALUES(approved_by)`,
      [req.params.headerId, currency, rate, target, JSON.stringify(others), String(b.remarks || "").slice(0, 2000),
       String(b.preparedBy || "").slice(0, 120), String(b.checkedBy || "").slice(0, 120), String(b.approvedBy || "").slice(0, 120)]
    );
    res.json({ ok: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not save the cost breakdown." });
  }
});

export default router;
