import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useToast } from "../components/ToastProvider";
import { pageToSlug } from "../nav";

// Route slugs for the report sub-pages, e.g. /reports-and-analytics/gantt
const REPORTS_SLUG = pageToSlug["Reports & Analytics"];
export const GANTT_ROUTE = `/${REPORTS_SLUG}/gantt`;
export const WIP_ROUTE = `/${REPORTS_SLUG}/npd-wip`;
export const CRITICAL_ROUTE = `/${REPORTS_SLUG}/critical-path`;

// Reports & Analytics landing: a grid of report launch cards. The Planning report opens
// a real Gantt chart fed by the sample-planning data (GET /api/reports/gantt).
type Report = { title: string; description: string; cta?: string; key?: string };

const reports: Report[] = [
  { title: "Planning report · Gantt chart", description: "Visual schedule of sample-development activities, owners, dates and status by style.", cta: "Open Gantt report", key: "gantt" },
  { title: "NPD stage-wise WIP", description: "Projects grouped by current stage, customer and owner.", key: "npd-wip" },
  { title: "Critical path & overdue tasks", description: "Tasks requiring attention based on due dates and dependencies.", key: "critical-path" },
  { title: "Sample cycle time", description: "Days from request to sample dispatch and approval." },
  { title: "Material development status", description: "Swatches, lab dips, test status and readiness." },
  { title: "Customer approval pending", description: "Samples awaiting customer decisions and follow-up owner." },
  { title: "Revision & change history", description: "Style, specification, BOM and tech pack changes." },
  { title: "First-time sample approval", description: "Pass rates, revisions and quality feedback." },
  { title: "Production release readiness", description: "Mandatory gate completion and blockers." },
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
            onClick={() => (r.key === "gantt" ? navigate(GANTT_ROUTE) : r.key === "npd-wip" ? navigate(WIP_ROUTE) : r.key === "critical-path" ? navigate(CRITICAL_ROUTE) : toast(`${r.title}: report ready to open.`, "info"))}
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
