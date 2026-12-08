import { useCallback, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { CheckCircle2, ClipboardList, Plus, RefreshCw, Save, Trash2 } from "lucide-react";
import { useToast } from "../components/ToastProvider";
import { Pager } from "../components/Pager";
import SearchSelect from "../components/SearchSelect";

type Activity = { id?: number; title: string; department: string; owner: string; dueDate: string; status: string; sortOrder: number; leadDays?: number };
type Plan = { id: number; npdRequestId: string; styleId: number | null; styleNumber: string; styleName: string; stage: string; responsibleDeveloper: string; plannedCompletionDate: string; activities: Activity[] };
type Option = { id: number; label: string; value: string; styleName?: string };

const API = "/api/sample-planning";
const input = "w-full rounded-lg border border-[#ccd6e0] bg-white px-3 py-2.5 text-[12px] text-[#243447] outline-none focus:border-[#527da4] focus:ring-2 focus:ring-[#e4edf6]";
const label = "mb-1.5 block text-[11px] font-semibold text-[#526274]";
// Inline text that reads like the mockup but is editable in place.
const inline = "rounded border-0 bg-transparent px-1 -mx-1 outline-none hover:bg-[#f4f7fa] focus:bg-[#f4f7fa]";
// Activity status values are a fixed set (database enum).
const STATUSES = ["Not Started", "In Progress", "Completed", "Blocked"];

const emptyPlan = (template: Activity[]): Plan => ({
  id: 0, npdRequestId: "", styleId: null, styleNumber: "", styleName: "", stage: "", responsibleDeveloper: "",
  plannedCompletionDate: "", activities: template.map(a => ({ ...a })),
});
const dateValue = (v?: string) => (v ? String(v).slice(0, 10) : "");
const fmtDate = (v: string) => { const d = dateValue(v); if (!d) return ""; const dt = new Date(d); return isNaN(dt.getTime()) ? d : dt.toLocaleDateString("en-GB", { day: "2-digit", month: "short" }); };
const addDays = (iso: string, days: number) => { const d = new Date(`${iso}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0, 10); };
// Back-schedule blank due dates from the completion date using each activity's standard lead time.
// Dates the user already entered are never overwritten.
const scheduleBlanks = (activities: Activity[], completion: string): Activity[] => {
  if (!completion) return activities;
  const out = [...activities];
  let later = 0;
  for (let i = out.length - 1; i >= 0; i--) {
    const a = out[i];
    if (!a.dueDate && a.leadDays !== undefined) out[i] = { ...a, dueDate: addDays(completion, -later) };
    later += a.leadDays ?? 0;
  }
  return out;
};
const rowsOf = <T,>(d: unknown): T[] => Array.isArray(d) ? (d as T[]) : d && typeof d === "object" && Array.isArray((d as { data?: unknown }).data) ? (d as { data: T[] }).data : [];

function Field({ name, children }: { name: string; children: ReactNode }) {
  return <label className="block min-w-0"><span className={label}>{name}</span>{children}</label>;
}

export default function SamplePlanningPage() {
  const toast = useToast();
  const [form, setForm] = useState<Plan>(() => emptyPlan([]));
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  // Option sources
  const [npdOptions, setNpdOptions] = useState<Option[]>([]);
  const [styleOptions, setStyleOptions] = useState<Option[]>([]);
  const [stages, setStages] = useState<string[]>([]);
  const [developers, setDevelopers] = useState<string[]>([]);
  const [departments, setDepartments] = useState<string[]>([]);
  const [template, setTemplate] = useState<Activity[]>([]);
  const templateApplied = useRef(false);

  // Saved plans (server-side paginated)
  const [plans, setPlans] = useState<Plan[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(5);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  const set = <K extends keyof Plan>(key: K, value: Plan[K]) => setForm(old => ({ ...old, [key]: value }));

  useEffect(() => {
    fetch(`${API}/options`).then(r => (r.ok ? r.json() : Promise.reject())).then(d => {
      setNpdOptions(d.npdRequests || []); setStyleOptions(d.styles || []);
    }).catch(() => { setNpdOptions([]); setStyleOptions([]); });

    const master = (endpoint: string) =>
      fetch(`/api/masters/${endpoint}?page=1&limit=100&sort=id&direction=asc`).then(r => (r.ok ? r.json() : Promise.reject()))
        .then(d => rowsOf<Record<string, unknown>>(d).filter(r => (r.status ?? "Active") === "Active")).catch(() => [] as Record<string, unknown>[]);
    void master("plm_sample_types").then(rows => setStages(rows.map(r => String(r.description || r.code || "")).filter(Boolean)));
    void master("plm_user_role_master").then(rows => setDevelopers(rows.map(r => String(r.employee_name || "")).filter(Boolean)));
    void master("plm_department_teams").then(rows => setDepartments(rows.map(r => String(r.name || "")).filter(Boolean)));
    // Default activities and their standard lead times come from the NPD Activity master.
    void master("plm_npd_activities").then(rows => setTemplate(rows.map((r, i) => ({
      title: String(r.name || ""), department: "", owner: "", dueDate: "", status: "Not Started",
      sortOrder: i + 1, leadDays: Number(r.standard_lead_time_days) || 0,
    })).filter(a => a.title)));
  }, []);

  // Pre-fill a pristine new plan once the activity master has loaded.
  useEffect(() => {
    if (templateApplied.current || !template.length) return;
    templateApplied.current = true;
    setForm(f => (selectedId === null && f.activities.length === 0 ? { ...f, activities: template.map(a => ({ ...a })) } : f));
  }, [template, selectedId]);

  const load = useCallback(() => {
    setLoading(true); setError("");
    fetch(`${API}?page=${page}&limit=${pageSize}`)
      .then(r => (r.ok ? r.json() : Promise.reject(new Error("Could not load sample plans."))))
      .then(d => { setPlans(rowsOf<Plan>(d)); setTotalPages(d.pagination?.totalPages || 1); setTotal(d.pagination?.total ?? 0); })
      .catch((e: Error) => { setPlans([]); setTotalPages(1); setTotal(0); setError(e.message || "Could not connect to the backend."); })
      .finally(() => setLoading(false));
  }, [page, pageSize]);
  useEffect(() => { load(); }, [load]);

  const completed = form.activities.filter(a => a.status === "Completed").length;
  const progress = form.activities.length ? Math.round((completed / form.activities.length) * 100) : 0;

  function newPlan() {
    setForm(emptyPlan(template)); setSelectedId(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function openPlan(id: number) {
    try {
      const r = await fetch(`${API}/${id}`);
      if (!r.ok) throw new Error("Could not load plan.");
      const d = await r.json();
      setForm({ ...d, plannedCompletionDate: dateValue(d.plannedCompletionDate), activities: (d.activities || []).map((a: Activity) => ({ ...a, dueDate: dateValue(a.dueDate) })) });
      setSelectedId(id);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e) { toast(e instanceof Error ? e.message : "Could not load plan.", "error"); }
  }

  function updateActivity(index: number, key: keyof Activity, value: string | number) {
    setForm(old => ({ ...old, activities: old.activities.map((a, i) => (i === index ? { ...a, [key]: value } : a)) }));
  }
  function addActivity() {
    setForm(old => ({ ...old, activities: [...old.activities, { title: "", department: "", owner: "", dueDate: "", status: "Not Started", sortOrder: old.activities.length + 1, leadDays: 0 }] }));
  }
  function removeActivity(index: number) {
    setForm(old => ({ ...old, activities: old.activities.filter((_, i) => i !== index).map((a, i) => ({ ...a, sortOrder: i + 1 })) }));
  }

  async function save() {
    if (!form.npdRequestId || !form.styleId || !form.plannedCompletionDate || !form.stage) { toast("Select an NPD Request, style, sample stage and planned completion date.", "error"); return; }
    if (form.activities.some(a => !a.title.trim())) { toast("Every activity needs a title.", "error"); return; }
    setBusy(true);
    try {
      const payload = { npdRequestId: form.npdRequestId, styleId: form.styleId, stage: form.stage, responsibleDeveloper: form.responsibleDeveloper, plannedCompletionDate: form.plannedCompletionDate, activities: form.activities };
      const r = await fetch(selectedId ? `${API}/${selectedId}` : API, { method: selectedId ? "PUT" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || "Unable to save sample plan.");
      if (d.id) setSelectedId(Number(d.id));
      toast("Sample plan saved successfully.");
      if (page === 1) load(); else setPage(1);
    } catch (e) { toast(e instanceof Error ? e.message : "Unable to save sample plan.", "error"); }
    finally { setBusy(false); }
  }

  return <div className="space-y-5 text-[#243447]">
    <div className="flex items-center justify-between gap-3">
      <div className="text-[11px] text-[#718096]">{selectedId ? <>Editing saved plan · <span className="font-semibold text-[#527da4]">{form.npdRequestId}</span></> : "New sample plan (unsaved)"}</div>
      <button onClick={newPlan} className="rounded-lg bg-[#142b45] px-4 py-2.5 text-[12px] font-bold text-white hover:bg-[#203e5d]">＋ New Sample Planning</button>
    </div>

    <section className="rounded-xl border border-[#dce4ec] bg-white p-4 md:p-5">
      <h3 className="mb-2 text-[14px] font-bold text-[#142b45]">Sample plan &amp; critical path</h3>
      <p className="mb-4 text-[11px] text-[#718096]">Linked record: NPD Request ID → Style Number → Sample Plan → Sample Production. Select the NPD request and style this plan belongs to.</p>
      <div className="grid gap-3 md:grid-cols-2">
        <Field name="NPD Request ID">
          <select className={input} value={form.npdRequestId} onChange={e => set("npdRequestId", e.target.value)}>
            <option value="">{npdOptions.length ? "Select NPD request" : "No NPD requests saved yet"}</option>
            {npdOptions.map(o => <option key={o.id} value={o.value}>{o.label}</option>)}
          </select>
        </Field>
        <Field name="Style number">
          <select className={input} value={form.styleId ?? ""} onChange={e => {
            const s = styleOptions.find(x => String(x.id) === e.target.value);
            setForm(old => ({ ...old, styleId: s?.id || null, styleNumber: s?.value || "", styleName: s?.styleName || "" }));
          }}>
            <option value="">{styleOptions.length ? "Select style" : "No styles saved yet"}</option>
            {styleOptions.map(o => <option key={o.id} value={o.id}>{o.value} · {o.styleName}</option>)}
          </select>
        </Field>
        <Field name="Sample stage">
          <SearchSelect className={input} master="Sample Type" value={form.stage} onChange={v => set("stage", v)} options={stages} placeholder={stages.length ? "Select sample stage" : "No sample types in master data"} />
        </Field>
        <Field name="Responsible developer">
          <SearchSelect className={input} master="User / Role" value={form.responsibleDeveloper} onChange={v => set("responsibleDeveloper", v)} options={developers} placeholder="Select developer" />
        </Field>
        <Field name="Planned completion date">
          <input type="date" className={input} value={form.plannedCompletionDate} onChange={e => setForm(old => ({ ...old, plannedCompletionDate: e.target.value, activities: scheduleBlanks(old.activities, e.target.value) }))} />
        </Field>
      </div>
    </section>

    <section className="rounded-xl border border-[#dce4ec] bg-white p-4 md:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-[14px] font-bold text-[#142b45]">Stage-wise activities</h3>
        <span className="text-[11px] text-[#718096]">{completed}/{form.activities.length} completed · {progress}%</span>
      </div>
      <p className="mb-3 mt-2 text-[11px] text-[#718096]">Update each activity status directly. Status changes are saved with the sample plan. Click a title, department, owner or date to edit it.</p>
      <div className="mb-4 h-2 overflow-hidden rounded-full bg-[#edf1f5]"><div className="h-full rounded-full bg-[#27805b] transition-all" style={{ width: `${progress}%` }} /></div>

      {form.activities.length === 0 && <div className="rounded-lg border border-dashed border-[#dce4ec] py-8 text-center text-xs text-[#718096]">No activities yet. Add activities in Master Data → NPD Activity to pre-fill new plans, or use “Add activity”.</div>}

      <div className="divide-y divide-[#e8edf2]">
        {form.activities.map((a, i) => <div key={i} className="flex flex-wrap items-center gap-3 py-3.5 first:pt-0 last:pb-0">
          <div className={`grid h-6 w-6 shrink-0 place-items-center rounded-full text-[11px] font-bold ${a.status === "Completed" ? "bg-[#dff3e9] text-[#24734e]" : "bg-[#e8edf2] text-[#526d86]"}`}>{a.status === "Completed" ? <CheckCircle2 size={14} /> : i + 1}</div>
          <div className="min-w-0 flex-1">
            <input className={`${inline} w-full text-[12px] font-bold text-[#243447]`} value={a.title} onChange={e => updateActivity(i, "title", e.target.value)} placeholder="Activity title" aria-label="Activity title" />
            <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[11px] text-[#718096]">
              <div className="w-32"><SearchSelect className={`${inline} w-full`} master="Department / Team" value={a.department} onChange={v => updateActivity(i, "department", v)} options={departments} placeholder="Department" ariaLabel="Department" /></div>·
              <div className="w-32"><SearchSelect className={`${inline} w-full`} master="User / Role" value={a.owner} onChange={v => updateActivity(i, "owner", v)} options={developers} placeholder="Owner" ariaLabel="Owner" /></div>
            </div>
            <div className="mt-0.5 flex items-center gap-1 text-[11px] text-[#718096]">Due
              <input type="date" className={`${inline} text-[11px]`} value={a.dueDate} onChange={e => updateActivity(i, "dueDate", e.target.value)} aria-label="Due date" />
              <span className="ml-3">Lead time (days)</span>
              <input type="number" min="0" step="1" className={`${inline} w-16 text-[11px]`} value={a.leadDays ?? 0} onChange={e => updateActivity(i, "leadDays", Math.max(0, Math.floor(Number(e.target.value)) || 0))} aria-label="Lead time in days" />
            </div>
          </div>
          <label className="shrink-0"><span className="mb-1 block text-[11px] font-semibold text-[#526274]">Status</span>
            <select className={`${input} w-[150px]`} value={a.status} onChange={e => updateActivity(i, "status", e.target.value)}>{STATUSES.map(s => <option key={s}>{s}</option>)}</select>
          </label>
          <button onClick={() => removeActivity(i)} title="Remove activity" className="self-end rounded-lg border border-[#e5eaf0] p-2 text-[#8a98a9] hover:bg-rose-50 hover:text-rose-600"><Trash2 size={14} /></button>
        </div>)}
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        <button onClick={() => void save()} disabled={busy} className="rounded-lg bg-[#142b45] px-4 py-2.5 text-[11px] font-bold text-white hover:bg-[#203e5d] disabled:opacity-50"><Save size={13} className="mr-1 inline" />{busy ? "Saving…" : "Save sample plan"}</button>
        <button onClick={addActivity} className="rounded-lg border border-[#dce4ec] bg-white px-3 py-2.5 text-[11px] font-semibold text-[#34465a] hover:bg-slate-50"><Plus size={13} className="mr-1 inline" /> Add activity</button>
      </div>
    </section>

    <section className="rounded-xl border border-[#dce4ec] bg-white p-4 md:p-5">
      <div className="mb-4 flex items-center justify-between">
        <div><h3 className="text-[14px] font-bold text-[#142b45]">Saved sample plans</h3><p className="mt-1 text-[11px] text-[#718096]">Open a plan to review its critical path and update activity progress.</p></div>
        <button onClick={load} className="rounded-lg border border-[#dce4ec] p-2 text-[#718096] hover:bg-slate-50" title="Refresh"><RefreshCw size={14} /></button>
      </div>
      {loading ? <div className="py-10 text-center text-xs text-[#718096]">Loading sample plans…</div>
      : error ? <div className="rounded-lg bg-rose-50 p-4 text-xs text-rose-700">{error}</div>
      : plans.length === 0 ? <div className="rounded-lg border border-dashed border-[#dce4ec] py-10 text-center">
          <ClipboardList size={26} className="mx-auto mb-2 text-[#9aa8b7]" />
          <div className="text-sm font-semibold">No sample plans yet</div>
          <p className="mt-1 text-xs text-[#718096]">Fill in the plan above and save it to start tracking its critical path.</p>
        </div>
      : <>
          <div className="overflow-x-auto"><table className="w-full min-w-[700px] text-left text-xs">
            <thead><tr className="border-b border-[#dce4ec] text-[10px] uppercase tracking-wide text-[#718096]"><th className="px-3 py-3">NPD Request</th><th className="px-3 py-3">Style</th><th className="px-3 py-3">Stage</th><th className="px-3 py-3">Developer</th><th className="px-3 py-3">Completion</th><th className="px-3 py-3">Progress</th><th className="px-3 py-3"></th></tr></thead>
            <tbody>{plans.map(p => {
              const done = p.activities?.filter(a => a.status === "Completed").length || 0;
              const count = p.activities?.length || 0;
              return <tr key={p.id} className={`border-b border-[#edf1f5] hover:bg-[#fafcff] ${p.id === selectedId ? "bg-[#f4f8fc]" : ""}`}>
                <td className="px-3 py-3 font-semibold text-[#35658c]">{p.npdRequestId}</td>
                <td className="px-3 py-3">{p.styleNumber} · {p.styleName}</td>
                <td className="px-3 py-3">{p.stage}</td>
                <td className="px-3 py-3">{p.responsibleDeveloper || "—"}</td>
                <td className="px-3 py-3">{fmtDate(p.plannedCompletionDate) || "—"}</td>
                <td className="px-3 py-3"><span className="font-semibold">{count ? Math.round((done / count) * 100) : 0}%</span></td>
                <td className="px-3 py-3"><button onClick={() => void openPlan(p.id)} className="rounded-md border border-[#dce4ec] px-3 py-1.5 font-semibold text-[#35658c] hover:bg-[#eaf1f7]">Open</button></td>
              </tr>;
            })}</tbody>
          </table></div>
          <Pager page={page} pageSize={pageSize} total={total} count={plans.length} totalPages={totalPages} onPage={setPage} onPageSize={n => { setPageSize(n); setPage(1); }} />
        </>}
    </section>
  </div>;
}
