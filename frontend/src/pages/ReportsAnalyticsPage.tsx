import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useToast } from "../components/ToastProvider";
import { pageToSlug } from "../nav";

// Route slugs for the report sub-pages, e.g. /reports-and-analytics/gantt
const REPORTS_SLUG = pageToSlug["Reports & Analytics"];
export const GANTT_ROUTE = `/${REPORTS_SLUG}/gantt`;
export const WIP_ROUTE = `/${REPORTS_SLUG}/npd-wip`;
export const CRITICAL_ROUTE = `/${REPORTS_SLUG}/critical-path`;
export const CYCLE_ROUTE = `/${REPORTS_SLUG}/sample-cycle-time`;
export const MATERIAL_ROUTE = `/${REPORTS_SLUG}/material-status`;
export const APPROVAL_ROUTE = `/${REPORTS_SLUG}/customer-approval-pending`;
export const REVISION_ROUTE = `/${REPORTS_SLUG}/revision-history`;
export const FIRST_TIME_ROUTE = `/${REPORTS_SLUG}/first-time-approval`;
export const RELEASE_ROUTE = `/${REPORTS_SLUG}/release-readiness`;
export const TRACKER_ROUTE = `/${REPORTS_SLUG}/stage-tracker`;
export const COST_ROUTE = `/${REPORTS_SLUG}/cost-breakdown`;

// Reports & Analytics landing: a grid of report launch cards. The Planning report opens
// a real Gantt chart fed by the sample-planning data (GET /api/reports/gantt).
type Report = { title: string; description: string; cta?: string; key?: string };

const reports: Report[] = [
  { title: "Planning report · Gantt chart", description: "Visual schedule of sample-development activities, owners, dates and status by style.", cta: "Open Gantt report", key: "gantt" },
  { title: "NPD stage-wise WIP", description: "Projects grouped by current stage, customer and owner.", key: "npd-wip" },
  { title: "Critical path & overdue tasks", description: "Tasks requiring attention based on due dates and dependencies.", key: "critical-path" },
  { title: "Sample cycle time", description: "Days from request to sample dispatch and approval.", key: "cycle-time" },
  { title: "Material development status", description: "Swatches, lab dips, test status and readiness.", key: "material-status" },
  { title: "Customer approval pending", description: "Samples awaiting customer decisions and follow-up owner.", key: "approval-pending" },
  { title: "Revision & change history", description: "Style, specification, BOM and tech pack changes.", key: "revision-history" },
  { title: "First-time sample approval", description: "Pass rates, revisions and quality feedback.", key: "first-time-approval" },
  { title: "NPD Tracker � stage-wise target vs actual", description: "Stage-wise target and actual start / finish dates for every NPD project.", key: "stage-tracker" },
  { title: "Cost breakdown", description: "Cost per pair (INR) by BOM line, with each line's share of the total.", key: "cost-breakdown" },
  { title: "Production release readiness", description: "Mandatory gate completion and blockers.", key: "release-readiness" },
];

type Activity = { id: number; title: string; department: string; owner: string; startDate: string | null; endDate: string | null; status: string; sortOrder: number };
type Counts = { total: number; completed: number; inProgress: number; blocked: number; notStarted: number };
type Project = {
  id: number; projectCode: string; label: string; npdRequestId: string; customer: string; owner: string;
  stage: string; styleNumber: string; styleName: string; plannedCompletionDate: string | null; counts: Counts; activities: Activity[];
};

export default function ReportsAnalyticsPage() {
  const toast = useToast();
  const navigate = useNavigate();

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      {reports.map(r => (
        <section key={r.title} className="rounded-xl border border-[#dce4ec] bg-white p-6">
          <h3 className="text-[15px] font-bold text-[#243447]">{r.title}</h3>
          <p className="mt-2 text-[12px] leading-relaxed text-[#718096]">{r.description}</p>
          <button
            onClick={() => (r.key === "gantt" ? navigate(GANTT_ROUTE) : r.key === "npd-wip" ? navigate(WIP_ROUTE) : r.key === "critical-path" ? navigate(CRITICAL_ROUTE) : r.key === "cycle-time" ? navigate(CYCLE_ROUTE) : r.key === "material-status" ? navigate(MATERIAL_ROUTE) : r.key === "approval-pending" ? navigate(APPROVAL_ROUTE) : r.key === "revision-history" ? navigate(REVISION_ROUTE) : r.key === "first-time-approval" ? navigate(FIRST_TIME_ROUTE) : r.key === "release-readiness" ? navigate(RELEASE_ROUTE) : r.key === "stage-tracker" ? navigate(TRACKER_ROUTE) : r.key === "cost-breakdown" ? navigate(COST_ROUTE) : toast(`${r.title}: report ready to open.`, "info"))}
            className="mt-5 rounded-lg bg-[#142b45] px-4 py-2.5 text-[11px] font-bold text-white transition hover:bg-[#203e5d]"
          >
            {r.cta || "Open report"}
          </button>
        </section>
      ))}
    </div>
  );
}

// Standalone page rendered at GANTT_ROUTE; navigates back to the report grid.
export function GanttReportPage() {
  const navigate = useNavigate();
  return <GanttReport onBack={() => navigate(`/${REPORTS_SLUG}`)} />;
}

// Standalone page rendered at WIP_ROUTE; navigates back to the report grid.
export function WipReportPage() {
  const navigate = useNavigate();
  return <WipReport onBack={() => navigate(`/${REPORTS_SLUG}`)} />;
}

// Standalone page rendered at COST_ROUTE; ?bomId= preselects a BOM record.
export function CostBreakdownReportPage() {
  const navigate = useNavigate();
  return <CostBreakdownReport onBack={() => navigate(`/${REPORTS_SLUG}`)} />;
}

// Standalone page rendered at TRACKER_ROUTE; navigates back to the report grid.
export function StageTrackerReportPage() {
  const navigate = useNavigate();
  return <StageTrackerReport onBack={() => navigate(`/${REPORTS_SLUG}`)} />;
}

// Standalone page rendered at RELEASE_ROUTE; navigates back to the report grid.
export function ReleaseReadinessReportPage() {
  const navigate = useNavigate();
  return <ReleaseReadinessReport onBack={() => navigate(`/${REPORTS_SLUG}`)} />;
}

// Standalone page rendered at FIRST_TIME_ROUTE; navigates back to the report grid.
export function FirstTimeApprovalReportPage() {
  const navigate = useNavigate();
  return <FirstTimeApprovalReport onBack={() => navigate(`/${REPORTS_SLUG}`)} />;
}

// Standalone page rendered at REVISION_ROUTE; navigates back to the report grid.
export function RevisionHistoryReportPage() {
  const navigate = useNavigate();
  return <RevisionHistoryReport onBack={() => navigate(`/${REPORTS_SLUG}`)} />;
}

// Standalone page rendered at APPROVAL_ROUTE; navigates back to the report grid.
export function ApprovalPendingReportPage() {
  const navigate = useNavigate();
  return <ApprovalPendingReport onBack={() => navigate(`/${REPORTS_SLUG}`)} />;
}

// Standalone page rendered at MATERIAL_ROUTE; navigates back to the report grid.
export function MaterialStatusReportPage() {
  const navigate = useNavigate();
  return <MaterialStatusReport onBack={() => navigate(`/${REPORTS_SLUG}`)} />;
}

// Standalone page rendered at CYCLE_ROUTE; navigates back to the report grid.
export function CycleTimeReportPage() {
  const navigate = useNavigate();
  return <CycleTimeReport onBack={() => navigate(`/${REPORTS_SLUG}`)} />;
}

// Standalone page rendered at CRITICAL_ROUTE; navigates back to the report grid.
export function CriticalPathReportPage() {
  const navigate = useNavigate();
  return <CriticalPathReport onBack={() => navigate(`/${REPORTS_SLUG}`)} />;
}

type CriticalRow = { npdRequestId: string; activity: string; owner: string; plannedDue: string | null; dependency: string; status: string };

const criticalPill = (s: string) =>
  s === "Overdue" ? "bg-rose-50 text-rose-700"
  : s === "At Risk" ? "bg-amber-50 text-amber-700"
  : "bg-emerald-50 text-emerald-700";

const fmtDue = (d: string | null) => {
  if (!d) return "—";
  const dt = new Date(`${d}T00:00:00`);
  return dt.toLocaleDateString(undefined, { day: "2-digit", month: "short", year: "numeric" });
};

function CriticalPathReport({ onBack }: { onBack: () => void }) {
  const toast = useToast();
  const [rows, setRows] = useState<CriticalRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    fetch("/api/reports/critical-path")
      .then(r => (r.ok ? r.json() : Promise.reject(new Error(`Could not load the report (${r.status})`))))
      .then(d => setRows(Array.isArray(d?.data) ? d.data : []))
      .catch((e: Error) => { setRows([]); toast(e.message, "error"); })
      .finally(() => setLoading(false));
  }, [toast]);

  return (
    <div className="rounded-xl border border-[#dce4ec] bg-white">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#edf1f5] px-5 py-4">
        <div>
          <h3 className="text-[14px] font-bold text-[#243447]">Critical path & overdue tasks</h3>
          <p className="mt-1 text-[11px] text-[#718096]">Tasks requiring attention based on due dates and dependencies.</p>
        </div>
        <div className="flex gap-2">
          <button onClick={onBack} className="rounded-lg border border-[#dce4ec] bg-white px-3.5 py-2 text-[11px] font-bold text-[#34465a] hover:bg-[#f8fafc]">← All reports</button>
          <button onClick={() => window.print()} className="rounded-lg border border-[#dce4ec] bg-white px-3.5 py-2 text-[11px] font-bold text-[#34465a] hover:bg-[#f8fafc]">Print / Save PDF</button>
        </div>
      </div>

      <div className="p-5">
        {loading ? <div className="py-12 text-center text-xs text-[#718096]">Loading report…</div>
        : rows.length === 0 ? <div className="py-12 text-center text-xs text-[#718096]">No open activities. All planned tasks are completed or none exist yet.</div>
        : <div className="overflow-x-auto rounded-lg border border-[#e1e8ef]">
            <table className="w-full min-w-[860px] text-left text-xs">
              <thead className="bg-[#f8fafc] text-[9px] font-bold uppercase tracking-wide text-[#718096]">
                <tr>
                  <th className="px-4 py-3">NPD request</th>
                  <th className="px-4 py-3">Activity</th>
                  <th className="px-4 py-3">Owner</th>
                  <th className="px-4 py-3">Planned due</th>
                  <th className="px-4 py-3">Dependency</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={`${r.npdRequestId}-${i}`} className="border-t border-[#edf1f5] hover:bg-[#fafcff]">
                    <td className="px-4 py-3 font-semibold text-[#243447]">{r.npdRequestId || "—"}</td>
                    <td className="px-4 py-3 text-[#34465a]">{r.activity}</td>
                    <td className="px-4 py-3 text-[#34465a]">{r.owner}</td>
                    <td className="px-4 py-3 text-[#34465a]">{fmtDue(r.plannedDue)}</td>
                    <td className="px-4 py-3 text-[#34465a]">{r.dependency}</td>
                    <td className="px-4 py-3"><span className={`inline-flex rounded-full px-2.5 py-1 text-[10px] font-bold ${criticalPill(r.status)}`}>{r.status}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>}
        <p className="mt-3 text-[11px] leading-relaxed text-[#8795a5]">
          Lists unfinished sample-planning activities. Status is derived from each activity's due date: Overdue (past due), At Risk (due within 3 days or Blocked), otherwise On Track. Dependency is the preceding activity in the plan.
        </p>
      </div>
    </div>
  );
}

type TrackerStage = { stage: string; targetStart: string; targetEnd: string; actualStart: string | null; actualEnd: string | null; state: "done" | "progress" | "none"; progress: number | null };
type TrackerRow = { id: number; npdRequestId: string; style: string; styleName: string; styleNumber: string; customer: string; owner: string; currentStage: string; stages: TrackerStage[] };

const shortDate = (d: string | null) => d ? new Date(`${d}T00:00:00`).toLocaleDateString("en-GB", { day: "2-digit", month: "short" }) : "";
const dateRange = (a: string | null, b: string | null) => a ? (b ? `${shortDate(a)}–${shortDate(b)}` : `${shortDate(a)}–…`) : "———";

const trackerField = "w-full rounded-lg border border-[#ccd6e0] bg-white px-3 py-2.5 text-[12px] text-[#243447] outline-none disabled:bg-[#f8fafc]";

function StageTrackerReport({ onBack }: { onBack: () => void }) {
  const toast = useToast();
  const [rows, setRows] = useState<TrackerRow[]>([]);
  const [stages, setStages] = useState<string[]>([]);
  const [selected, setSelected] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    fetch("/api/reports/stage-tracker")
      .then(r => (r.ok ? r.json() : Promise.reject(new Error(`Could not load the report (${r.status})`))))
      .then(d => {
        const list: TrackerRow[] = Array.isArray(d?.data) ? d.data : [];
        setRows(list);
        setStages(Array.isArray(d?.stages) ? d.stages : []);
        setSelected(s => s || (list[0] ? String(list[0].id) : ""));
      })
      .catch((e: Error) => { setRows([]); toast(e.message, "error"); })
      .finally(() => setLoading(false));
  }, [toast]);

  const current = rows.find(r => String(r.id) === selected);

  return (
    <div className="rounded-xl border border-[#dce4ec] bg-white">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#edf1f5] px-5 py-4">
        <div>
          <h3 className="text-[14px] font-bold text-[#243447]">NPD Tracker · PLM stage-wise target vs actual</h3>
          <p className="mt-1 text-[11px] text-[#718096]">Complete stage-wise tracker for the selected NPD project, comparing target and actual start / finish dates.</p>
        </div>
        <div className="flex gap-2">
          <button onClick={onBack} className="rounded-lg border border-[#dce4ec] bg-white px-3.5 py-2 text-[11px] font-bold text-[#34465a] hover:bg-[#f8fafc]">← All reports</button>
          <button onClick={() => window.print()} className="rounded-lg border border-[#dce4ec] bg-white px-3.5 py-2 text-[11px] font-bold text-[#34465a] hover:bg-[#f8fafc]">Print / Save PDF</button>
        </div>
      </div>

      <div className="p-5">
        {loading ? <div className="py-12 text-center text-xs text-[#718096]">Loading report…</div>
        : rows.length === 0 ? <div className="py-12 text-center text-xs text-[#718096]">No NPD requests yet. Create one to populate this report.</div>
        : <>
          <div className="mb-5 grid gap-4 md:grid-cols-2">
            <label className="block"><span className="mb-1.5 block text-[11px] font-semibold text-[#526274]">NPD project / style</span>
              <select className={trackerField} value={selected} onChange={e => setSelected(e.target.value)}>
                {rows.map(r => <option key={r.id} value={r.id}>{r.npdRequestId}{r.styleName ? ` · ${r.styleName}` : ""}</option>)}
              </select></label>
            <label className="block"><span className="mb-1.5 block text-[11px] font-semibold text-[#526274]">Customer / brand</span><input className={trackerField} disabled value={current?.customer || "—"} /></label>
            <label className="block"><span className="mb-1.5 block text-[11px] font-semibold text-[#526274]">Project owner</span><input className={trackerField} disabled value={current?.owner || "—"} /></label>
            <label className="block"><span className="mb-1.5 block text-[11px] font-semibold text-[#526274]">Current stage</span><input className={trackerField} disabled value={current?.currentStage || "—"} /></label>
          </div>

          <div className="overflow-x-auto rounded-lg border border-[#e1e8ef]">
            <table className="w-full border-collapse text-left text-[10px]">
              <thead>
                <tr className="bg-[#eef3f8] text-[#243447]">
                  <th className="sticky left-0 z-10 min-w-[170px] border-b border-r border-[#e1e8ef] bg-[#eef3f8] px-3 py-3 text-[10px] font-bold">Style / NPD project</th>
                  {stages.map((s, i) => <th key={s} className="min-w-[150px] border-b border-r border-[#e1e8ef] px-3 py-3 text-[10px] font-bold"><span className="mr-1.5 rounded bg-[#dbe6f2] px-1.5 py-0.5 text-[9px] text-[#527da4]">{String(i + 1).padStart(2, "0")}</span>{s}</th>)}
                </tr>
              </thead>
              <tbody>
                {rows.map(r => (
                  <tr key={r.id} className={`border-b border-[#edf1f5] ${String(r.id) === selected ? "bg-[#f4f8fc]" : ""}`}>
                    <td className="sticky left-0 z-10 border-r border-[#e1e8ef] bg-[#f8fafc] px-3 py-3 align-top">
                      <div className="text-[11px] font-bold uppercase text-[#34465a]">{r.styleName || "—"}</div>
                      <div className="mt-0.5 text-[9px] text-[#8795a5]">{[r.styleNumber, r.npdRequestId].filter(Boolean).join(" · ")}</div>
                      <div className="mt-0.5 text-[9px] uppercase text-[#8795a5]">{r.customer}</div>
                    </td>
                    {r.stages.map(c => (
                      <td key={c.stage} className="border-r border-[#edf1f5] px-3 py-3 align-top">
                        <div className="flex items-center gap-1.5 text-[#34465a]"><span className="grid h-4 w-4 place-items-center rounded bg-[#e8eff6] text-[8px] font-bold text-[#527da4]">T</span>{dateRange(c.targetStart, c.targetEnd)}</div>
                        <div className="mt-1.5 flex items-center gap-1.5 text-[#34465a]">
                          <span className={`grid h-4 w-4 place-items-center rounded text-[8px] font-bold ${c.state === "done" ? "bg-emerald-100 text-emerald-700" : c.state === "progress" ? "bg-amber-100 text-amber-700" : "bg-[#e8eff6] text-[#527da4]"}`}>A</span>
                          {c.state === "none" ? "———" : dateRange(c.actualStart, c.actualEnd)}
                        </div>
                        {c.state === "progress" && c.progress != null && <div className="mt-1.5 flex items-center gap-1.5"><div className="h-1.5 flex-1 rounded-full bg-[#e8eff6]"><div className="h-1.5 rounded-full bg-amber-400" style={{ width: `${c.progress}%` }} /></div><span className="text-[9px] text-[#8795a5]">{c.progress}%</span></div>}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-4 text-[10px] text-[#718096]">
            <span><b className="text-[#527da4]">T</b> Target start–finish</span>
            <span><b className="text-[#527da4]">A</b> Actual start–finish</span>
            <span className="inline-flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-emerald-500" /> Actual finish recorded</span>
            <span className="inline-flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-amber-400" /> In progress</span>
            <span className="inline-flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-slate-300" /> Not started</span>
          </div>
        </>}
        <p className="mt-3 text-[11px] leading-relaxed text-[#8795a5]">
          Target dates are planned automatically: the time from the request date to the NPD target date (33 days if none is set) is split evenly across the 11 stages. Actual start is the earliest record created in that stage; actual finish is recorded once all records of the stage are complete (approved, passed or decided).
        </p>
      </div>
    </div>
  );
}

type ReleaseRow = { style: string; techPack: string; bomBot: string; sampleQc: string; customerApproval: string; releaseStatus: string };

const releasePill = (s: string) => s === "Ready for Release" ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700";

function ReleaseReadinessReport({ onBack }: { onBack: () => void }) {
  const toast = useToast();
  const [rows, setRows] = useState<ReleaseRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    fetch("/api/reports/release-readiness")
      .then(r => (r.ok ? r.json() : Promise.reject(new Error(`Could not load the report (${r.status})`))))
      .then(d => setRows(Array.isArray(d?.data) ? d.data : []))
      .catch((e: Error) => { setRows([]); toast(e.message, "error"); })
      .finally(() => setLoading(false));
  }, [toast]);

  return (
    <div className="rounded-xl border border-[#dce4ec] bg-white">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#edf1f5] px-5 py-4">
        <div>
          <h3 className="text-[14px] font-bold text-[#243447]">Production release readiness</h3>
          <p className="mt-1 text-[11px] text-[#718096]">Mandatory release gates and outstanding blockers before production handover.</p>
        </div>
        <div className="flex gap-2">
          <button onClick={onBack} className="rounded-lg border border-[#dce4ec] bg-white px-3.5 py-2 text-[11px] font-bold text-[#34465a] hover:bg-[#f8fafc]">← All reports</button>
          <button onClick={() => window.print()} className="rounded-lg border border-[#dce4ec] bg-white px-3.5 py-2 text-[11px] font-bold text-[#34465a] hover:bg-[#f8fafc]">Print / Save PDF</button>
        </div>
      </div>

      <div className="p-5">
        {loading ? <div className="py-12 text-center text-xs text-[#718096]">Loading report…</div>
        : rows.length === 0 ? <div className="py-12 text-center text-xs text-[#718096]">No styles yet. Add one in Style &amp; Colourways to populate this report.</div>
        : <div className="overflow-x-auto rounded-lg border border-[#e1e8ef]">
            <table className="w-full min-w-[820px] text-left text-xs">
              <thead className="bg-[#f8fafc] text-[9px] font-bold uppercase tracking-wide text-[#718096]">
                <tr>
                  <th className="px-4 py-3">Style</th>
                  <th className="px-4 py-3">Tech pack</th>
                  <th className="px-4 py-3">BOM / BOT</th>
                  <th className="px-4 py-3">Sample QC</th>
                  <th className="px-4 py-3">Customer approval</th>
                  <th className="px-4 py-3">Release status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={`${r.style}-${i}`} className="border-t border-[#edf1f5] hover:bg-[#fafcff]">
                    <td className="px-4 py-3 font-semibold text-[#243447]">{r.style}</td>
                    <td className="px-4 py-3 text-[#34465a]">{r.techPack}</td>
                    <td className="px-4 py-3 text-[#34465a]">{r.bomBot}</td>
                    <td className="px-4 py-3 text-[#34465a]">{r.sampleQc}</td>
                    <td className="px-4 py-3 text-[#34465a]">{r.customerApproval}</td>
                    <td className="px-4 py-3"><span className={`inline-flex rounded-full px-2.5 py-1 text-[10px] font-bold ${releasePill(r.releaseStatus)}`}>{r.releaseStatus}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>}
        <p className="mt-3 text-[11px] leading-relaxed text-[#8795a5]">
          One row per style. Tech pack is Ready once its latest revision is Approved or Released. BOM / BOT is Ready when every record whose article matches the style number is Approved. Sample QC is Passed when every sample's latest result is Pass. Customer approval is the most recent customer decision. A style is Ready for Release only when all four gates are cleared; otherwise it is Blocked.
        </p>
      </div>
    </div>
  );
}

type FirstTimeRow = { style: string; customer: string; firstSubmissionResult: string; revisions: number; qcResult: string; remarks: string };

function FirstTimeApprovalReport({ onBack }: { onBack: () => void }) {
  const toast = useToast();
  const [rows, setRows] = useState<FirstTimeRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    fetch("/api/reports/first-time-approval")
      .then(r => (r.ok ? r.json() : Promise.reject(new Error(`Could not load the report (${r.status})`))))
      .then(d => setRows(Array.isArray(d?.data) ? d.data : []))
      .catch((e: Error) => { setRows([]); toast(e.message, "error"); })
      .finally(() => setLoading(false));
  }, [toast]);

  return (
    <div className="rounded-xl border border-[#dce4ec] bg-white">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#edf1f5] px-5 py-4">
        <div>
          <h3 className="text-[14px] font-bold text-[#243447]">First-time sample approval</h3>
          <p className="mt-1 text-[11px] text-[#718096]">First-submission approval performance and revision counts.</p>
        </div>
        <div className="flex gap-2">
          <button onClick={onBack} className="rounded-lg border border-[#dce4ec] bg-white px-3.5 py-2 text-[11px] font-bold text-[#34465a] hover:bg-[#f8fafc]">← All reports</button>
          <button onClick={() => window.print()} className="rounded-lg border border-[#dce4ec] bg-white px-3.5 py-2 text-[11px] font-bold text-[#34465a] hover:bg-[#f8fafc]">Print / Save PDF</button>
        </div>
      </div>

      <div className="p-5">
        {loading ? <div className="py-12 text-center text-xs text-[#718096]">Loading report…</div>
        : rows.length === 0 ? <div className="py-12 text-center text-xs text-[#718096]">No samples have been produced yet.</div>
        : <div className="overflow-x-auto rounded-lg border border-[#e1e8ef]">
            <table className="w-full min-w-[820px] text-left text-xs">
              <thead className="bg-[#f8fafc] text-[9px] font-bold uppercase tracking-wide text-[#718096]">
                <tr>
                  <th className="px-4 py-3">Style</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">First submission result</th>
                  <th className="px-4 py-3">Revisions</th>
                  <th className="px-4 py-3">QC result</th>
                  <th className="px-4 py-3">Remarks</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={`${r.style}-${i}`} className="border-t border-[#edf1f5] hover:bg-[#fafcff]">
                    <td className="px-4 py-3 font-semibold text-[#243447]">{r.style}</td>
                    <td className="px-4 py-3 text-[#34465a]">{r.customer}</td>
                    <td className="px-4 py-3 text-[#34465a]">{r.firstSubmissionResult}</td>
                    <td className="px-4 py-3 text-[#34465a]">{r.revisions}</td>
                    <td className="px-4 py-3 text-[#34465a]">{r.qcResult}</td>
                    <td className="max-w-[300px] truncate px-4 py-3 text-[#34465a]" title={r.remarks}>{r.remarks}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>}
        <p className="mt-3 text-[11px] leading-relaxed text-[#8795a5]">
          One row per sample plan. First submission result is the customer decision on the plan's first sample (no decision or "Under review" = Pending). Revisions counts sample revisions made after the first. QC result is the latest Testing &amp; QC result on the most recently tested sample.
        </p>
      </div>
    </div>
  );
}

type RevisionRow = { changeDate: string | null; style: string; area: string; revision: string; changedBy: string; reason: string };

function RevisionHistoryReport({ onBack }: { onBack: () => void }) {
  const toast = useToast();
  const [rows, setRows] = useState<RevisionRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    fetch("/api/reports/revision-history")
      .then(r => (r.ok ? r.json() : Promise.reject(new Error(`Could not load the report (${r.status})`))))
      .then(d => setRows(Array.isArray(d?.data) ? d.data : []))
      .catch((e: Error) => { setRows([]); toast(e.message, "error"); })
      .finally(() => setLoading(false));
  }, [toast]);

  return (
    <div className="rounded-xl border border-[#dce4ec] bg-white">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#edf1f5] px-5 py-4">
        <div>
          <h3 className="text-[14px] font-bold text-[#243447]">Revision &amp; change history</h3>
          <p className="mt-1 text-[11px] text-[#718096]">Traceable revisions across style, specification, BOM and tech pack.</p>
        </div>
        <div className="flex gap-2">
          <button onClick={onBack} className="rounded-lg border border-[#dce4ec] bg-white px-3.5 py-2 text-[11px] font-bold text-[#34465a] hover:bg-[#f8fafc]">← All reports</button>
          <button onClick={() => window.print()} className="rounded-lg border border-[#dce4ec] bg-white px-3.5 py-2 text-[11px] font-bold text-[#34465a] hover:bg-[#f8fafc]">Print / Save PDF</button>
        </div>
      </div>

      <div className="p-5">
        {loading ? <div className="py-12 text-center text-xs text-[#718096]">Loading report…</div>
        : rows.length === 0 ? <div className="py-12 text-center text-xs text-[#718096]">No revisions recorded yet.</div>
        : <div className="overflow-x-auto rounded-lg border border-[#e1e8ef]">
            <table className="w-full min-w-[820px] text-left text-xs">
              <thead className="bg-[#f8fafc] text-[9px] font-bold uppercase tracking-wide text-[#718096]">
                <tr>
                  <th className="px-4 py-3">Change date</th>
                  <th className="px-4 py-3">Style</th>
                  <th className="px-4 py-3">Area</th>
                  <th className="px-4 py-3">Revision</th>
                  <th className="px-4 py-3">Changed by</th>
                  <th className="px-4 py-3">Reason</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={`${r.area}-${r.style}-${r.revision}-${i}`} className="border-t border-[#edf1f5] hover:bg-[#fafcff]">
                    <td className="px-4 py-3 text-[#34465a]">{fmtDue(r.changeDate)}</td>
                    <td className="px-4 py-3 font-semibold text-[#243447]">{r.style}</td>
                    <td className="px-4 py-3 text-[#34465a]">{r.area}</td>
                    <td className="px-4 py-3 text-[#34465a]">{r.revision}</td>
                    <td className="px-4 py-3 text-[#34465a]">{r.changedBy}</td>
                    <td className="max-w-[320px] truncate px-4 py-3 text-[#34465a]" title={r.reason}>{r.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>}
        <p className="mt-3 text-[11px] leading-relaxed text-[#8795a5]">
          Lists saved revisions of tech packs, tech specifications and BOM / BOT records, newest first. Changed by is recorded for tech packs only; the reason comes from the revision notes (tech pack) or the approval comment / engineering notes (specification). BOM / BOT records show their article in the Style column.
        </p>
      </div>
    </div>
  );
}

type ApprovalRow = { sampleId: string; style: string; customer: string; submittedOn: string | null; followUpOwner: string; ageDays: number };

function ApprovalPendingReport({ onBack }: { onBack: () => void }) {
  const toast = useToast();
  const [rows, setRows] = useState<ApprovalRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    fetch("/api/reports/customer-approval-pending")
      .then(r => (r.ok ? r.json() : Promise.reject(new Error(`Could not load the report (${r.status})`))))
      .then(d => setRows(Array.isArray(d?.data) ? d.data : []))
      .catch((e: Error) => { setRows([]); toast(e.message, "error"); })
      .finally(() => setLoading(false));
  }, [toast]);

  return (
    <div className="rounded-xl border border-[#dce4ec] bg-white">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#edf1f5] px-5 py-4">
        <div>
          <h3 className="text-[14px] font-bold text-[#243447]">Customer approval pending</h3>
          <p className="mt-1 text-[11px] text-[#718096]">Samples awaiting customer decisions and follow-up.</p>
        </div>
        <div className="flex gap-2">
          <button onClick={onBack} className="rounded-lg border border-[#dce4ec] bg-white px-3.5 py-2 text-[11px] font-bold text-[#34465a] hover:bg-[#f8fafc]">← All reports</button>
          <button onClick={() => window.print()} className="rounded-lg border border-[#dce4ec] bg-white px-3.5 py-2 text-[11px] font-bold text-[#34465a] hover:bg-[#f8fafc]">Print / Save PDF</button>
        </div>
      </div>

      <div className="p-5">
        {loading ? <div className="py-12 text-center text-xs text-[#718096]">Loading report…</div>
        : rows.length === 0 ? <div className="py-12 text-center text-xs text-[#718096]">No samples are waiting for a customer decision.</div>
        : <div className="overflow-x-auto rounded-lg border border-[#e1e8ef]">
            <table className="w-full min-w-[820px] text-left text-xs">
              <thead className="bg-[#f8fafc] text-[9px] font-bold uppercase tracking-wide text-[#718096]">
                <tr>
                  <th className="px-4 py-3">Sample ID</th>
                  <th className="px-4 py-3">Style</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Submitted on</th>
                  <th className="px-4 py-3">Follow-up owner</th>
                  <th className="px-4 py-3">Age (days)</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={`${r.sampleId}-${i}`} className="border-t border-[#edf1f5] hover:bg-[#fafcff]">
                    <td className="px-4 py-3 font-semibold text-[#243447]">{r.sampleId}</td>
                    <td className="px-4 py-3 text-[#34465a]">{r.style}</td>
                    <td className="px-4 py-3 text-[#34465a]">{r.customer}</td>
                    <td className="px-4 py-3 text-[#34465a]">{fmtDue(r.submittedOn)}</td>
                    <td className="px-4 py-3 text-[#34465a]">{r.followUpOwner}</td>
                    <td className="px-4 py-3 font-semibold text-[#243447]">{r.ageDays}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>}
        <p className="mt-3 text-[11px] leading-relaxed text-[#8795a5]">
          Lists Customer Feedback records whose decision is still "Under review". Submitted on is the date the review record was created; age is the number of days since then. The oldest samples are listed first.
        </p>
      </div>
    </div>
  );
}

type MaterialRow = { style: string; material: string; supplier: string; swatchLabDip: string; testing: string; readiness: string };

const readinessPill = (s: string) =>
  s === "Ready" ? "bg-emerald-50 text-emerald-700"
  : s === "Blocked" ? "bg-rose-50 text-rose-700"
  : "bg-blue-50 text-blue-700";

function MaterialStatusReport({ onBack }: { onBack: () => void }) {
  const toast = useToast();
  const [rows, setRows] = useState<MaterialRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    fetch("/api/reports/material-status")
      .then(r => (r.ok ? r.json() : Promise.reject(new Error(`Could not load the report (${r.status})`))))
      .then(d => setRows(Array.isArray(d?.data) ? d.data : []))
      .catch((e: Error) => { setRows([]); toast(e.message, "error"); })
      .finally(() => setLoading(false));
  }, [toast]);

  return (
    <div className="rounded-xl border border-[#dce4ec] bg-white">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#edf1f5] px-5 py-4">
        <div>
          <h3 className="text-[14px] font-bold text-[#243447]">Material development status</h3>
          <p className="mt-1 text-[11px] text-[#718096]">Readiness of material swatches, lab dips and required tests.</p>
        </div>
        <div className="flex gap-2">
          <button onClick={onBack} className="rounded-lg border border-[#dce4ec] bg-white px-3.5 py-2 text-[11px] font-bold text-[#34465a] hover:bg-[#f8fafc]">← All reports</button>
          <button onClick={() => window.print()} className="rounded-lg border border-[#dce4ec] bg-white px-3.5 py-2 text-[11px] font-bold text-[#34465a] hover:bg-[#f8fafc]">Print / Save PDF</button>
        </div>
      </div>

      <div className="p-5">
        {loading ? <div className="py-12 text-center text-xs text-[#718096]">Loading report…</div>
        : rows.length === 0 ? <div className="py-12 text-center text-xs text-[#718096]">No sample materials yet. Add one in Sample Materials to populate this report.</div>
        : <div className="overflow-x-auto rounded-lg border border-[#e1e8ef]">
            <table className="w-full min-w-[820px] text-left text-xs">
              <thead className="bg-[#f8fafc] text-[9px] font-bold uppercase tracking-wide text-[#718096]">
                <tr>
                  <th className="px-4 py-3">Style</th>
                  <th className="px-4 py-3">Material / component</th>
                  <th className="px-4 py-3">Supplier</th>
                  <th className="px-4 py-3">Swatch / lab dip</th>
                  <th className="px-4 py-3">Testing</th>
                  <th className="px-4 py-3">Readiness</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={`${r.material}-${i}`} className="border-t border-[#edf1f5] hover:bg-[#fafcff]">
                    <td className="px-4 py-3 font-semibold text-[#243447]">{r.style}</td>
                    <td className="px-4 py-3 text-[#34465a]">{r.material}</td>
                    <td className="px-4 py-3 text-[#34465a]">{r.supplier}</td>
                    <td className="px-4 py-3 text-[#34465a]">{r.swatchLabDip}</td>
                    <td className="px-4 py-3 text-[#34465a]">{r.testing}</td>
                    <td className="px-4 py-3"><span className={`inline-flex rounded-full px-2.5 py-1 text-[10px] font-bold ${readinessPill(r.readiness)}`}>{r.readiness}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>}
        <p className="mt-3 text-[11px] leading-relaxed text-[#8795a5]">
          Swatch / lab dip comes from the material's status in Sample Materials. Testing comes from the latest Testing &amp; QC results for the material's style (none recorded = Not Started). Readiness: Ready when approved and passed; Blocked when rejected, failed, or still pending with no testing started; otherwise In Progress.
        </p>
      </div>
    </div>
  );
}

type CycleRow = { npdRequestId: string; style: string; requestDate: string | null; sampleDispatch: string | null; approvalDate: string | null; cycleTimeDays: number | null };

function CycleTimeReport({ onBack }: { onBack: () => void }) {
  const toast = useToast();
  const [rows, setRows] = useState<CycleRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    fetch("/api/reports/sample-cycle-time")
      .then(r => (r.ok ? r.json() : Promise.reject(new Error(`Could not load the report (${r.status})`))))
      .then(d => setRows(Array.isArray(d?.data) ? d.data : []))
      .catch((e: Error) => { setRows([]); toast(e.message, "error"); })
      .finally(() => setLoading(false));
  }, [toast]);

  return (
    <div className="rounded-xl border border-[#dce4ec] bg-white">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#edf1f5] px-5 py-4">
        <div>
          <h3 className="text-[14px] font-bold text-[#243447]">Sample cycle time</h3>
          <p className="mt-1 text-[11px] text-[#718096]">Elapsed days from request to sample dispatch and approval.</p>
        </div>
        <div className="flex gap-2">
          <button onClick={onBack} className="rounded-lg border border-[#dce4ec] bg-white px-3.5 py-2 text-[11px] font-bold text-[#34465a] hover:bg-[#f8fafc]">← All reports</button>
          <button onClick={() => window.print()} className="rounded-lg border border-[#dce4ec] bg-white px-3.5 py-2 text-[11px] font-bold text-[#34465a] hover:bg-[#f8fafc]">Print / Save PDF</button>
        </div>
      </div>

      <div className="p-5">
        {loading ? <div className="py-12 text-center text-xs text-[#718096]">Loading report…</div>
        : rows.length === 0 ? <div className="py-12 text-center text-xs text-[#718096]">No NPD requests yet. Create one to populate this report.</div>
        : <div className="overflow-x-auto rounded-lg border border-[#e1e8ef]">
            <table className="w-full min-w-[820px] text-left text-xs">
              <thead className="bg-[#f8fafc] text-[9px] font-bold uppercase tracking-wide text-[#718096]">
                <tr>
                  <th className="px-4 py-3">NPD request</th>
                  <th className="px-4 py-3">Style</th>
                  <th className="px-4 py-3">Request date</th>
                  <th className="px-4 py-3">Sample dispatch</th>
                  <th className="px-4 py-3">Approval date</th>
                  <th className="px-4 py-3">Cycle time (days)</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={`${r.npdRequestId}-${i}`} className="border-t border-[#edf1f5] hover:bg-[#fafcff]">
                    <td className="px-4 py-3 font-semibold text-[#243447]">{r.npdRequestId || "—"}</td>
                    <td className="px-4 py-3 text-[#34465a]">{r.style}</td>
                    <td className="px-4 py-3 text-[#34465a]">{fmtDue(r.requestDate)}</td>
                    <td className="px-4 py-3 text-[#34465a]">{r.sampleDispatch ? fmtDue(r.sampleDispatch) : "Pending"}</td>
                    <td className="px-4 py-3 text-[#34465a]">{r.approvalDate ? fmtDue(r.approvalDate) : "Pending"}</td>
                    <td className="px-4 py-3 font-semibold text-[#243447]">{r.cycleTimeDays ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>}
        <p className="mt-3 text-[11px] leading-relaxed text-[#8795a5]">
          Request date is when the NPD request was created. Sample dispatch is the earliest actual completion date in Sample Production. Approval date is the earliest customer feedback marked Approved. Cycle time is request date to sample dispatch.
        </p>
      </div>
    </div>
  );
}

type WipRow = { npdRequestId: string; style: string; customer: string; currentStage: string; owner: string; status: string };

const statusPill = (s: string) =>
  s === "Completed" ? "bg-emerald-50 text-emerald-700"
  : s === "On Hold" ? "bg-amber-50 text-amber-700"
  : s === "In Progress" ? "bg-blue-50 text-blue-700"
  : s === "Blocked" ? "bg-rose-50 text-rose-700"
  : "bg-slate-100 text-slate-600";

function WipReport({ onBack }: { onBack: () => void }) {
  const toast = useToast();
  const [rows, setRows] = useState<WipRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    fetch("/api/reports/npd-wip")
      .then(r => (r.ok ? r.json() : Promise.reject(new Error(`Could not load the report (${r.status})`))))
      .then(d => setRows(Array.isArray(d?.data) ? d.data : []))
      .catch((e: Error) => { setRows([]); toast(e.message, "error"); })
      .finally(() => setLoading(false));
  }, [toast]);

  return (
    <div className="rounded-xl border border-[#dce4ec] bg-white">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#edf1f5] px-5 py-4">
        <div>
          <h3 className="text-[14px] font-bold text-[#243447]">NPD stage-wise WIP</h3>
          <p className="mt-1 text-[11px] text-[#718096]">Projects grouped by current stage, customer and owner.</p>
        </div>
        <div className="flex gap-2">
          <button onClick={onBack} className="rounded-lg border border-[#dce4ec] bg-white px-3.5 py-2 text-[11px] font-bold text-[#34465a] hover:bg-[#f8fafc]">← All reports</button>
          <button onClick={() => window.print()} className="rounded-lg border border-[#dce4ec] bg-white px-3.5 py-2 text-[11px] font-bold text-[#34465a] hover:bg-[#f8fafc]">Print / Save PDF</button>
        </div>
      </div>

      <div className="p-5">
        {loading ? <div className="py-12 text-center text-xs text-[#718096]">Loading report…</div>
        : rows.length === 0 ? <div className="py-12 text-center text-xs text-[#718096]">No NPD requests yet. Create one to populate this report.</div>
        : <div className="overflow-x-auto rounded-lg border border-[#e1e8ef]">
            <table className="w-full min-w-[820px] text-left text-xs">
              <thead className="bg-[#f8fafc] text-[9px] font-bold uppercase tracking-wide text-[#718096]">
                <tr>
                  <th className="px-4 py-3">NPD request</th>
                  <th className="px-4 py-3">Style</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Current stage</th>
                  <th className="px-4 py-3">Owner</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={`${r.npdRequestId}-${i}`} className="border-t border-[#edf1f5] hover:bg-[#fafcff]">
                    <td className="px-4 py-3 font-semibold text-[#243447]">{r.npdRequestId || "—"}</td>
                    <td className="px-4 py-3 text-[#34465a]">{r.style}</td>
                    <td className="px-4 py-3 text-[#34465a]">{r.customer || "—"}</td>
                    <td className="px-4 py-3 text-[#34465a]">{r.currentStage}</td>
                    <td className="px-4 py-3 text-[#34465a]">{r.owner}</td>
                    <td className="px-4 py-3"><span className={`inline-flex rounded-full px-2.5 py-1 text-[10px] font-bold ${statusPill(r.status)}`}>{r.status}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>}
        <p className="mt-3 text-[11px] leading-relaxed text-[#8795a5]">
          Current stage and owner come from each NPD request's latest sample plan; the status is derived from that plan's activities (Blocked → On Hold, any In Progress → In Progress, all Completed → Completed).
        </p>
      </div>
    </div>
  );
}

const field = "w-full rounded-lg border border-[#ccd6e0] bg-white px-3 py-2.5 text-[12px] text-[#243447] outline-none focus:border-[#527da4] focus:ring-2 focus:ring-[#e4edf6] disabled:bg-[#f4f7fa] disabled:text-[#718096]";
const label = "mb-1.5 block text-[11px] font-semibold text-[#526274]";

// Bar colour + legend styling per activity status.
const barClass = (s: string) =>
  s === "Completed" ? "bg-emerald-100 border-emerald-300 text-emerald-800"
  : s === "In Progress" ? "bg-blue-100 border-blue-300 text-blue-800"
  : s === "Blocked" ? "bg-rose-100 border-rose-300 text-rose-800"
  : s === "On hold" ? "bg-amber-100 border-amber-300 text-amber-800"
  : "bg-slate-100 border-slate-300 text-slate-700";

const dayOf = (d: string | null) => (d ? Number(d.slice(8, 10)) : null);
const monthLabel = (d: string | null) => {
  if (!d) return "";
  const dt = new Date(`${d}T00:00:00`);
  return dt.toLocaleDateString(undefined, { day: "2-digit", month: "short" });
};

function GanttReport({ onBack }: { onBack: () => void }) {
  const toast = useToast();
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string>("");

  useEffect(() => {
    setLoading(true);
    fetch("/api/reports/gantt")
      .then(r => (r.ok ? r.json() : Promise.reject(new Error(`Could not load the report (${r.status})`))))
      .then(d => {
        const data: Project[] = Array.isArray(d?.data) ? d.data : [];
        setProjects(data);
        if (data.length) setSelectedId(String(data[0].id));
      })
      .catch((e: Error) => { setProjects([]); toast(e.message, "error"); })
      .finally(() => setLoading(false));
  }, [toast]);

  const project = projects.find(p => String(p.id) === selectedId) || null;

  // Build a day axis that spans the selected project's activities (min start → max end).
  const { days, minDay, span } = useMemo(() => {
    const acts = project?.activities ?? [];
    const dayNums = acts.flatMap(a => [dayOf(a.startDate), dayOf(a.endDate)]).filter((n): n is number => n != null);
    if (!dayNums.length) return { days: [] as number[], minDay: 1, span: 1 };
    const lo = Math.max(1, Math.min(...dayNums) - 1);
    const hi = Math.min(31, Math.max(...dayNums) + 1);
    const list: number[] = [];
    for (let d = lo; d <= hi; d++) list.push(d);
    return { days: list, minDay: lo, span: hi - lo + 1 };
  }, [project]);

  return (
    <div className="rounded-xl border border-[#dce4ec] bg-white">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#edf1f5] px-5 py-4">
        <div>
          <h3 className="text-[14px] font-bold text-[#243447]">Planning Report · Gantt Chart</h3>
          <p className="mt-1 text-[11px] text-[#718096]">Critical path and sample-development activity schedule.</p>
        </div>
        <div className="flex gap-2">
          <button onClick={onBack} className="rounded-lg border border-[#dce4ec] bg-white px-3.5 py-2 text-[11px] font-bold text-[#34465a] hover:bg-[#f8fafc]">← All reports</button>
          <button onClick={() => window.print()} className="rounded-lg border border-[#dce4ec] bg-white px-3.5 py-2 text-[11px] font-bold text-[#34465a] hover:bg-[#f8fafc]">Print / Save PDF</button>
        </div>
      </div>

      <div className="p-5">
        {loading ? <div className="py-12 text-center text-xs text-[#718096]">Loading planning report…</div>
        : projects.length === 0 ? <div className="py-12 text-center text-xs text-[#718096]">No sample plans yet. Create one in Sample Planning to populate this report.</div>
        : <>
          <div className="grid gap-x-4 gap-y-3 sm:grid-cols-2">
            <div>
              <span className={label}>Project / Style</span>
              <select className={field} value={selectedId} onChange={e => setSelectedId(e.target.value)}>
                {projects.map(p => <option key={p.id} value={p.id}>{p.projectCode} · {p.styleName}</option>)}
              </select>
            </div>
            <div><span className={label}>NPD Request ID</span><input className={field} disabled value={project?.npdRequestId || ""} /></div>
            <div><span className={label}>Customer / Brand</span><input className={field} disabled value={project?.customer || ""} /></div>
            <div><span className={label}>Project owner</span><input className={field} disabled value={project?.owner || ""} /></div>
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {([["Activities", project?.counts.total ?? 0], ["Completed", project?.counts.completed ?? 0], ["In progress", project?.counts.inProgress ?? 0], ["Blocked / on hold", project?.counts.blocked ?? 0]] as const).map(([t, v]) => (
              <div key={t} className="rounded-xl border border-[#dce4ec] bg-white p-4">
                <div className="text-[10px] text-[#718096]">{t}</div>
                <div className="mt-1 text-2xl font-bold text-[#142b45]">{v}</div>
              </div>
            ))}
          </div>

          <div className="mt-4 overflow-x-auto rounded-lg border border-[#e1e8ef]">
            <table className="w-full min-w-[920px] text-left text-xs">
              <thead className="bg-[#f8fafc] text-[9px] font-bold uppercase tracking-wide text-[#718096]">
                <tr>
                  <th className="w-64 px-4 py-3">Activity / Owner</th>
                  {days.map(d => <th key={d} className="px-1 py-3 text-center font-semibold text-[#8795a5]">{d}</th>)}
                </tr>
              </thead>
              <tbody>
                {(project?.activities ?? []).map(a => {
                  const s = dayOf(a.startDate);
                  const e = dayOf(a.endDate);
                  const left = s != null ? ((s - minDay) / span) * 100 : 0;
                  const width = s != null && e != null ? (((e - s + 1)) / span) * 100 : (1 / span) * 100;
                  return (
                    <tr key={a.id} className="border-t border-[#edf1f5]">
                      <td className="px-4 py-3 align-top">
                        <div className="font-bold text-[#243447]">{a.title}</div>
                        <div className="mt-0.5 text-[10px] text-[#8795a5]">{[a.department || a.owner, a.owner && a.department ? a.owner : "", a.status].filter(Boolean).join(" · ")}</div>
                      </td>
                      <td className="relative px-2 py-3" colSpan={days.length}>
                        <div className="relative h-7">
                          {s != null && <div className={`absolute top-0 flex h-7 items-center overflow-hidden whitespace-nowrap rounded-md border px-2 text-[10px] font-semibold ${barClass(a.status)}`} style={{ left: `${left}%`, width: `${Math.max(width, 6)}%` }} title={`${monthLabel(a.startDate)} – ${monthLabel(a.endDate)} · ${a.status}`}>
                            {a.startDate === a.endDate ? monthLabel(a.startDate) : `${monthLabel(a.startDate)}–${monthLabel(a.endDate)}`}
                          </div>}
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {!(project?.activities?.length) && <tr><td colSpan={days.length + 1} className="px-4 py-8 text-center text-[#8795a5]">No activities planned for this project yet.</td></tr>}
              </tbody>
            </table>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-4 text-[10px] text-[#718096]">
            {["Completed", "In Progress", "On hold", "Blocked"].map(s => (
              <span key={s} className="inline-flex items-center gap-1.5"><span className={`h-3 w-3 rounded border ${barClass(s)}`} />{s === "In Progress" ? "In progress / not started" : s}</span>
            ))}
          </div>
          <p className="mt-3 text-[11px] leading-relaxed text-[#8795a5]">
            Activity dates and statuses are read from Sample Planning. Set a start date and due date on each activity there to draw the full bar. Use Print / Save PDF to export the visible report.
          </p>
        </>}
      </div>
    </div>
  );
}


type CbdMaterial = { component: string; material: string; uom: string; usageQty: number; costPerPair: number; rate: number };
type CbdTool = { tool: string; description: string; costPerPair: number };
type CbdOther = { name: string; description: string; costInr: number };
type CbdRecord = {
  id: number; article: string; season: string; revision: string; approvalStatus: string; styleName: string; customer: string; sampleType: string;
  imageUrl: string | null; date: string | null; materials: CbdMaterial[]; tools: CbdTool[]; materialCost: number;
  currency: string; exchangeRate: number; targetCost: number; otherCosts: CbdOther[]; remarks: string; preparedBy: string; checkedBy: string; approvedBy: string;
};
type CbdForm = { currency: string; exchangeRate: string; targetCost: string; otherCosts: CbdOther[]; remarks: string; preparedBy: string; checkedBy: string; approvedBy: string };

const NAVY = "bg-[#0b2a55] text-white";
const SYMBOL: Record<string, string> = { USD: "$", EUR: "€", GBP: "£" };
const num = (n: number, d = 2) => n.toLocaleString("en-IN", { minimumFractionDigits: d, maximumFractionDigits: d });
const cbdCell = "border border-[#9db4cf] px-2.5 py-1.5";
const cbdInput = "w-full border border-[#9db4cf] bg-white px-2 py-1 text-[12px] text-[#243447] outline-none focus:border-[#0b2a55] print:border-0";
const cbdFormOf = (r: CbdRecord): CbdForm => ({
  currency: r.currency, exchangeRate: String(r.exchangeRate), targetCost: r.targetCost ? String(r.targetCost) : "", otherCosts: r.otherCosts.map(o => ({ ...o })),
  remarks: r.remarks, preparedBy: r.preparedBy, checkedBy: r.checkedBy, approvedBy: r.approvedBy,
});
const approvalTone = (s: string) => s === "Approved" ? "bg-[#c9f0d2] text-[#14683a]" : s === "Changes Required" ? "bg-[#fbd5d5] text-[#a12626]" : s === "Draft" ? "bg-[#e5e9ef] text-[#52657a]" : "bg-[#c9f0d2] text-[#14683a]";
const approvalLabel = (s: string) => s === "Submitted" || s === "Pending Approval" ? "Under Review" : s;

function CostBreakdownReport({ onBack }: { onBack: () => void }) {
  const toast = useToast();
  const [rows, setRows] = useState<CbdRecord[]>([]);
  const [selected, setSelected] = useState(() => new URLSearchParams(window.location.search).get("bomId") || "");
  const [form, setForm] = useState<CbdForm | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = () => {
    setLoading(true);
    fetch("/api/reports/cost-breakdown")
      .then(r => (r.ok ? r.json() : Promise.reject(new Error(`Could not load the report (${r.status})`))))
      .then(d => {
        const list: CbdRecord[] = Array.isArray(d?.data) ? d.data : [];
        setRows(list);
        setSelected(s => (list.some(r => String(r.id) === s) ? s : list[0] ? String(list[0].id) : ""));
      })
      .catch((e: Error) => { setRows([]); toast(e.message, "error"); })
      .finally(() => setLoading(false));
  };
  useEffect(load, [toast]); // eslint-disable-line react-hooks/exhaustive-deps

  const rec = rows.find(r => String(r.id) === selected) || null;
  useEffect(() => { setForm(rec ? cbdFormOf(rec) : null); }, [rec]);

  const set = <K extends keyof CbdForm>(k: K, v: CbdForm[K]) => setForm(f => (f ? { ...f, [k]: v } : f));
  const setOther = (i: number, k: keyof CbdOther, v: string) =>
    setForm(f => f && { ...f, otherCosts: f.otherCosts.map((o, j) => (j === i ? { ...o, [k]: k === "costInr" ? Number(v) || 0 : v } : o)) });

  async function save() {
    if (!rec || !form) return;
    setSaving(true);
    try {
      const r = await fetch(`/api/reports/cost-breakdown/${rec.id}`, {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, exchangeRate: Number(form.exchangeRate), targetCost: Number(form.targetCost || 0) }),
      });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || `Save failed (${r.status})`);
      toast("Cost breakdown saved."); load();
    } catch (e) { toast(e instanceof Error ? e.message : "Could not save.", "error"); }
    finally { setSaving(false); }
  }

  const rate = Number(form?.exchangeRate) > 0 ? Number(form?.exchangeRate) : 1;
  const sym = SYMBOL[form?.currency || "USD"] || "$";
  const cur = form?.currency || "USD";
  const toolInr = rec ? rec.tools.reduce((s, t) => s + t.costPerPair, 0) : 0;
  const otherInr = form ? form.otherCosts.reduce((s, o) => s + (o.costInr || 0), 0) : 0;
  const matInr = rec?.materialCost || 0;
  const totalInr = matInr + toolInr + otherInr;
  const target = Number(form?.targetCost || 0);
  const variance = target > 0 ? totalInr - target : 0;
  const usd = (n: number) => `${sym} ${num(n / rate)}`;
  const inr = (n: number) => `₹ ${num(n)}`;
  const status = rec ? approvalLabel(rec.approvalStatus) : "";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <label className="flex items-center gap-2 text-[11px] font-semibold text-[#526274]">BOM record
          <select className="rounded-lg border border-[#ccd6e0] bg-white px-3 py-2 text-[12px] text-[#243447]" value={selected} onChange={e => setSelected(e.target.value)}>
            {rows.map(r => <option key={r.id} value={r.id}>{r.article}{r.season ? ` · ${r.season}` : ""} · Rev {r.revision}</option>)}
          </select></label>
        <div className="flex gap-2">
          <button onClick={onBack} className="rounded-lg border border-[#dce4ec] bg-white px-3.5 py-2 text-[11px] font-bold text-[#34465a] hover:bg-[#f8fafc]">← All reports</button>
          <button onClick={() => void save()} disabled={!rec || saving} className="rounded-lg bg-[#142b45] px-3.5 py-2 text-[11px] font-bold text-white hover:bg-[#203e5d] disabled:opacity-40">{saving ? "Saving…" : "Save"}</button>
          <button onClick={() => window.print()} className="rounded-lg border border-[#dce4ec] bg-white px-3.5 py-2 text-[11px] font-bold text-[#34465a] hover:bg-[#f8fafc]">Print / Save PDF</button>
        </div>
      </div>

      {loading ? <div className="rounded-xl border border-[#dce4ec] bg-white py-12 text-center text-xs text-[#718096]">Loading report…</div>
      : !rec || !form ? <div className="rounded-xl border border-[#dce4ec] bg-white py-12 text-center text-xs text-[#718096]">No BOM records yet. Add one in BOM to populate this report.</div>
      : <div className="space-y-3 border border-[#9db4cf] bg-white p-3 text-[12px] text-[#142b45]">
        {/* Title */}
        <div className="grid grid-cols-[230px_1fr] items-stretch gap-3">
          <div className="flex items-center gap-2 px-2"><div className="grid h-10 w-10 place-items-center rounded bg-[#0b2a55] text-[16px] font-bold text-white">S</div>
            <div><div className="text-[15px] font-bold text-[#0b2a55]">Shoeberry Footwear</div><div className="text-[10px] text-[#52657a]">Step Ahead Together</div></div></div>
          <div className={`${NAVY} grid place-items-center py-3 text-[22px] font-bold`}>Footwear Sample Cost Breakdown Document (CBD)</div>
        </div>

        {/* Image / style info / cost summary */}
        <div className="grid gap-3 lg:grid-cols-[250px_1fr_1.1fr]">
          <div className="grid min-h-[200px] place-items-center border border-[#9db4cf] bg-[#f4f8fc] p-2">
            {rec.imageUrl ? <img src={rec.imageUrl} alt={rec.styleName || rec.article} className="max-h-[220px] max-w-full object-contain" /> : <span className="text-[11px] text-[#8795a5]">No style image</span>}
          </div>

          <table className="w-full border-collapse self-start">
            <thead><tr><th colSpan={2} className={`${NAVY} px-3 py-1.5 text-left text-[13px]`}>Style Simple Information</th></tr></thead>
            <tbody>
              {([["Customer", rec.customer], ["Style", rec.article], ["Article", rec.styleName], ["Sample Type", rec.sampleType], ["Season", rec.season]] as const).map(([k, v]) =>
                <tr key={k}><td className={`${cbdCell} w-[38%] bg-[#d6e6f8] font-bold`}>{k}</td><td className={cbdCell}>{v || "—"}</td></tr>)}
              <tr><td className={`${cbdCell} bg-[#d6e6f8] font-bold`}>Currency</td><td className={cbdCell}>
                <select className={cbdInput} value={form.currency} onChange={e => set("currency", e.target.value)}><option>USD</option><option>EUR</option><option>GBP</option></select></td></tr>
              <tr><td className={`${cbdCell} bg-[#d6e6f8] font-bold`}>Exchange Rate</td><td className={cbdCell}>
                <div className="flex items-center gap-2"><input type="number" min="0" step="0.01" className={`${cbdInput} w-24`} value={form.exchangeRate} onChange={e => set("exchangeRate", e.target.value)} /><span className="text-[11px]">INR per {cur}</span></div></td></tr>
              <tr><td className={`${cbdCell} bg-[#d6e6f8] font-bold`}>Date</td><td className={cbdCell}>{rec.date ? new Date(`${rec.date}T00:00:00`).toLocaleDateString("en-GB", { day: "2-digit", month: "2-digit", year: "numeric" }).replace(/\//g, "-") : "—"}</td></tr>
            </tbody>
          </table>

          <table className="w-full border-collapse self-start">
            <thead>
              <tr><th colSpan={3} className={`${NAVY} px-3 py-1.5 text-center text-[13px]`}>Cost Summary (Per Pair)</th></tr>
              <tr className="bg-[#d6e6f8] font-bold"><th className={`${cbdCell} text-center`}>Description</th><th className={`${cbdCell} text-center`}>INR (₹)</th><th className={`${cbdCell} text-center`}>{cur} ({sym})</th></tr>
            </thead>
            <tbody>
              {([["Material Cost (per Pair)", matInr], ["Tool Cost (per Pair)", toolInr], ["Other Cost (per Pair)", otherInr]] as const).map(([k, v]) =>
                <tr key={k}><td className={`${cbdCell} font-bold`}>{k}</td><td className={`${cbdCell} text-right`}>{inr(v)}</td><td className={`${cbdCell} text-right`}>{usd(v)}</td></tr>)}
              <tr className="bg-[#d6e6f8] font-bold"><td className={cbdCell}>Total Cost (per Pair)</td><td className={`${cbdCell} text-right`}>{inr(totalInr)}</td><td className={`${cbdCell} text-right`}>{usd(totalInr)}</td></tr>
              <tr><td className={`${cbdCell} font-bold`}>Target Cost (per Pair)</td>
                <td className={`${cbdCell} text-right`}><input type="number" min="0" step="0.01" className={`${cbdInput} text-right`} value={form.targetCost} onChange={e => set("targetCost", e.target.value)} placeholder="0.00" /></td>
                <td className={`${cbdCell} text-right`}>{usd(target)}</td></tr>
              <tr className="font-bold text-[#c62828]"><td className={`${cbdCell} text-[#142b45]`}>Variance</td><td className={`${cbdCell} text-right`}>{target > 0 ? inr(variance) : "—"}</td><td className={`${cbdCell} text-right`}>{target > 0 ? usd(variance) : "—"}</td></tr>
              <tr><td className={`${cbdCell} font-bold`}>Variance %</td><td colSpan={2} className={`${cbdCell} text-center font-bold ${variance > 0 ? "text-[#c62828]" : "text-[#14683a]"}`}>{target > 0 ? `${num((variance / target) * 100)}%` : "—"}</td></tr>
              <tr><td className={`${cbdCell} font-bold`}>Approval Status</td><td colSpan={2} className={`${cbdCell} text-center font-bold ${approvalTone(rec.approvalStatus)}`}>{status}</td></tr>
            </tbody>
          </table>
        </div>

        {/* Material cost breakdown */}
        <table className="w-full border-collapse">
          <thead>
            <tr><th colSpan={6} className={`${NAVY} px-3 py-1.5 text-left text-[13px]`}>Material Cost Breakdown (Sample Development)</th></tr>
            <tr className="bg-[#d6e6f8] font-bold"><th className={`${cbdCell} w-12 text-left`}>Sl.No</th><th className={`${cbdCell} text-left`}>Component</th><th className={`${cbdCell} text-left`}>Material Description</th><th className={`${cbdCell} text-right`}>Rate (INR)</th><th className={`${cbdCell} text-right`}>Cost (INR)</th><th className={`${cbdCell} text-right`}>Cost ({cur})</th></tr>
          </thead>
          <tbody>
            {rec.materials.length === 0 ? <tr><td colSpan={6} className={`${cbdCell} py-4 text-center text-[#718096]`}>No BOM lines.</td></tr>
            : rec.materials.map((m, i) => <tr key={i}>
              <td className={cbdCell}>{i + 1}</td><td className={cbdCell}>{m.component}</td><td className={cbdCell}>{m.material}</td>
              <td className={`${cbdCell} text-right`}>{inr(m.rate)}{m.uom ? ` /${m.uom}` : ""}</td>
              <td className={`${cbdCell} text-right`}>{inr(m.costPerPair)}</td><td className={`${cbdCell} text-right`}>{usd(m.costPerPair)}</td></tr>)}
            <tr className="bg-[#d6e6f8] font-bold"><td colSpan={4} className={`${cbdCell} text-right`}>Total Material Cost (per Pair)</td><td className={`${cbdCell} text-right`}>{inr(matInr)}</td><td className={`${cbdCell} text-right`}>{usd(matInr)}</td></tr>
          </tbody>
        </table>

        {/* Tool / Other / Remarks */}
        <div className="grid gap-3 lg:grid-cols-[1fr_1fr_220px]">
          <table className="w-full self-start border-collapse">
            <thead>
              <tr><th colSpan={5} className={`${NAVY} px-3 py-1.5 text-left text-[13px]`}>Tool Cost Breakdown (Sample Development)</th></tr>
              <tr className="bg-[#d6e6f8] font-bold"><th className={`${cbdCell} w-10 text-left`}>Sl.No</th><th className={`${cbdCell} text-left`}>Tool / Development</th><th className={`${cbdCell} text-left`}>Description</th><th className={`${cbdCell} text-right`}>Cost (INR)</th><th className={`${cbdCell} text-right`}>Cost ({cur})</th></tr>
            </thead>
            <tbody>
              {rec.tools.length === 0 ? <tr><td colSpan={5} className={`${cbdCell} py-3 text-center text-[#718096]`}>No BOT record for this style.</td></tr>
              : rec.tools.map((t, i) => <tr key={i}><td className={cbdCell}>{i + 1}</td><td className={cbdCell}>{t.tool}</td><td className={cbdCell}>{t.description || "—"}</td><td className={`${cbdCell} text-right`}>{inr(t.costPerPair)}</td><td className={`${cbdCell} text-right`}>{usd(t.costPerPair)}</td></tr>)}
              <tr className="bg-[#d6e6f8] font-bold"><td colSpan={3} className={`${cbdCell} text-right`}>Total Tool Cost (per Pair)</td><td className={`${cbdCell} text-right`}>{inr(toolInr)}</td><td className={`${cbdCell} text-right`}>{usd(toolInr)}</td></tr>
            </tbody>
          </table>

          <table className="w-full self-start border-collapse">
            <thead>
              <tr><th colSpan={5} className={`${NAVY} px-3 py-1.5 text-left text-[13px]`}>Other Cost Breakdown (Sample Development)</th></tr>
              <tr className="bg-[#d6e6f8] font-bold"><th className={`${cbdCell} w-10 text-left`}>Sl.No</th><th className={`${cbdCell} text-left`}>Other Cost</th><th className={`${cbdCell} text-left`}>Description</th><th className={`${cbdCell} text-right`}>Cost (INR)</th><th className={`${cbdCell} text-right`}>Cost ({cur})</th></tr>
            </thead>
            <tbody>
              {form.otherCosts.map((o, i) => <tr key={i}>
                <td className={cbdCell}>{i + 1}</td>
                <td className={cbdCell}><input className={cbdInput} value={o.name} onChange={e => setOther(i, "name", e.target.value)} placeholder="Other cost" /></td>
                <td className={cbdCell}><input className={cbdInput} value={o.description} onChange={e => setOther(i, "description", e.target.value)} placeholder="Description" /></td>
                <td className={cbdCell}><input type="number" min="0" step="0.01" className={`${cbdInput} text-right`} value={o.costInr || ""} onChange={e => setOther(i, "costInr", e.target.value)} placeholder="0.00" /></td>
                <td className={`${cbdCell} text-right`}>{usd(o.costInr || 0)}<button onClick={() => set("otherCosts", form.otherCosts.filter((_, j) => j !== i))} title="Remove" className="ml-1 text-[#a12626] print:hidden">×</button></td></tr>)}
              {form.otherCosts.length === 0 && <tr><td colSpan={5} className={`${cbdCell} py-3 text-center text-[#718096]`}>No other costs.</td></tr>}
              <tr className="bg-[#d6e6f8] font-bold"><td colSpan={3} className={`${cbdCell} text-right`}>Total Other Cost (per Pair)
                <button onClick={() => set("otherCosts", [...form.otherCosts, { name: "", description: "", costInr: 0 }])} className="ml-3 rounded border border-[#0b2a55] px-2 py-0.5 text-[10px] text-[#0b2a55] print:hidden">+ Add</button></td>
                <td className={`${cbdCell} text-right`}>{inr(otherInr)}</td><td className={`${cbdCell} text-right`}>{usd(otherInr)}</td></tr>
            </tbody>
          </table>

          <div className="self-start border border-[#9db4cf]">
            <div className={`${NAVY} px-3 py-1.5 text-[13px] font-bold`}>Remarks</div>
            <textarea className="h-[150px] w-full resize-none bg-white p-2 text-[11px] outline-none print:border-0" value={form.remarks} onChange={e => set("remarks", e.target.value)} placeholder={`• Cost based on current material rates and approved toolings.\n• Exchange rate: 1 ${cur} = ₹ ${num(rate)}.`} />
          </div>
        </div>

        {/* Grand total */}
        <div className="grid grid-cols-[1fr_190px_190px]">
          <div className={`${NAVY} px-4 py-2.5 text-center text-[16px] font-bold`}>Grand Total (Material + Tool + Other)</div>
          <div className="grid place-items-center border border-[#9db4cf] bg-[#d6e6f8] py-2.5 text-[18px] font-bold">{inr(totalInr)}</div>
          <div className="grid place-items-center border border-[#9db4cf] bg-[#d6e6f8] py-2.5 text-[18px] font-bold">{usd(totalInr)}</div>
        </div>

        {/* Sign-off */}
        <div className="grid grid-cols-3">
          {([["Prepared By", "preparedBy"], ["Checked By", "checkedBy"], ["Approved By", "approvedBy"]] as const).map(([label, key]) =>
            <div key={key} className="border border-[#9db4cf]">
              <div className={`${NAVY} px-3 py-1.5 text-center text-[13px] font-bold`}>{label}</div>
              <input className="h-9 w-full bg-white px-3 text-[12px] outline-none print:border-0" value={form[key]} onChange={e => set(key, e.target.value)} placeholder="Name" />
              <div className="border-t border-[#9db4cf] px-3 py-1.5 text-[11px] font-semibold">Date:</div>
            </div>)}
        </div>
      </div>}
    </div>
  );
}
