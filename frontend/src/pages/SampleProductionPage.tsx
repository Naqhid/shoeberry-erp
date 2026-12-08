import { useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { ClipboardCheck, ImagePlus, MessageSquare, Save, Tag, Trash2 } from "lucide-react";
import SampleTag from "../components/SampleTag";
import { Button, Card } from "../components/PageUI";
import { Pager } from "../components/Pager";
import { useToast } from "../components/ToastProvider";
import { pageToSlug } from "../nav";

type Tone = "green" | "amber" | "red" | "blue" | "gray";
type Plan = { id: number; npdRequestId: string; styleId: number; styleNumber: string; styleName: string; customer: string; sizeRange: string; stage: string; plannedCompletionDate: string; label: string };
type Photo = { id: number; fileName: string | null; url: string | null };
type Entry = {
  id: number; samplePlanId: number; npdRequestId: string; styleNumber: string; styleName: string;
  sampleOrder: string; revision: number; customer: string; size: string; stage: string; plannedPairs: number; producedPairs: number; sampleRoomOwner: string;
  plannedCompletionDate: string; actualCompletionDate: string; remarks: string; status: string; photos: Photo[];
  qcId: number | null; qcResult: string | null; feedbackId: number | null; feedbackDecision: string | null;
};
type EntryForm = {
  id: number | null; revision: number | null; samplePlanId: string; sampleOrder: string; customer: string; size: string; stage: string;
  plannedPairs: string; producedPairs: string; sampleRoomOwner: string; actualCompletionDate: string; remarks: string; status: string;
};

const STAGES = ["Proto 1", "Proto 2", "Fit Sample", "Salesman Sample", "Confirmation Sample", "Pre-production"];
const STATUSES = ["Not Started", "In Progress", "Pending Approval", "Completed", "Overdue"];
const inputClass = "w-full rounded-lg border border-[#ccd6e0] bg-white px-3 py-2.5 text-[12px] text-[#243447] outline-none transition placeholder:text-[#8a97a5] focus:border-[#527da4] focus:ring-2 focus:ring-[#e4edf6] disabled:cursor-not-allowed disabled:bg-[#f4f7fa] disabled:text-[#718096]";
const labelClass = "mb-1.5 block text-[11px] font-semibold text-[#526274]";
const tone = (s: string): Tone =>
  s === "Completed" ? "green" : s === "Overdue" ? "red" : s === "Pending Approval" || s === "Not Started" ? "amber" : s === "In Progress" ? "blue" : "gray";
const rowsOf = <T,>(d: unknown): T[] => Array.isArray(d) ? (d as T[]) : d && typeof d === "object" && Array.isArray((d as { data?: unknown }).data) ? (d as { data: T[] }).data : [];
const genOrder = () => `SMP-${String(Date.now()).slice(-6)}`;
const makeForm = (): EntryForm => ({ id: null, revision: null, samplePlanId: "", sampleOrder: genOrder(), customer: "", size: "", stage: "Proto 1", plannedPairs: "", producedPairs: "", sampleRoomOwner: "", actualCompletionDate: "", remarks: "", status: "In Progress" });

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block min-w-0"><span className={labelClass}>{label}</span>{children}</label>;
}

export default function SampleProductionPage() {
  const toast = useToast();
  const navigate = useNavigate();
  const [plans, setPlans] = useState<Plan[]>([]);
  const [form, setForm] = useState<EntryForm>(makeForm);
  const [busy, setBusy] = useState(false);
  const photoRef = useRef<HTMLInputElement>(null);

  const [entries, setEntries] = useState<Entry[]>([]);
  const [tagEntry, setTagEntry] = useState<Entry | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(5);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  const set = <K extends keyof EntryForm>(k: K, v: EntryForm[K]) => setForm(o => ({ ...o, [k]: v }));
  const selectedPlan = plans.find(p => String(p.id) === form.samplePlanId) || null;

  useEffect(() => {
    fetch("/api/sample-production/plans").then(r => (r.ok ? r.json() : Promise.reject())).then(d => setPlans(Array.isArray(d) ? d : [])).catch(() => setPlans([]));
  }, []);

  const loadEntries = useCallback(() => {
    setLoading(true);
    const q = new URLSearchParams({ page: String(page), limit: String(pageSize) });
    if (search) q.set("search", search);
    fetch(`/api/sample-production?${q}`)
      .then(r => (r.ok ? r.json() : Promise.reject(new Error(`Could not load entries (${r.status})`))))
      .then(d => { setEntries(rowsOf<Entry>(d)); setTotalPages(d.pagination?.totalPages || 1); setTotal(d.pagination?.total ?? 0); })
      .catch((e: Error) => { setEntries([]); setTotalPages(1); setTotal(0); toast(e.message, "error"); })
      .finally(() => setLoading(false));
  }, [page, pageSize, search, toast]);
  useEffect(() => { loadEntries(); }, [loadEntries]);

  function pickPlan(value: string) {
    const p = plans.find(x => String(x.id) === value);
    // Customer and size are inherited from the selected sample plan's style / colourways
    // (customer from the NPD style, size from the style's size range). They are read-only.
    setForm(o => ({ ...o, samplePlanId: value, stage: p ? p.stage : o.stage, customer: p?.customer || "", size: p?.sizeRange || "" }));
  }

  function newEntry() { setForm(makeForm()); window.scrollTo({ top: 0, behavior: "smooth" }); }
  function openEntry(e: Entry) {
    setForm({
      id: e.id, revision: e.revision, samplePlanId: String(e.samplePlanId), sampleOrder: e.sampleOrder, customer: e.customer, size: e.size, stage: e.stage,
      plannedPairs: String(e.plannedPairs), producedPairs: String(e.producedPairs), sampleRoomOwner: e.sampleRoomOwner,
      actualCompletionDate: e.actualCompletionDate, remarks: e.remarks, status: e.status,
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function saveEntry(e?: FormEvent) {
    e?.preventDefault();
    if (!form.samplePlanId) { toast("Select an NPD request / style (sample plan) first.", "error"); return; }
    setBusy(true);
    try {
      // Saving never overwrites: every save creates a new record, and the server assigns
      // the next revision for the selected NPD request (Revision 1, 2, 3...).
      const wasOpen = Boolean(form.id);
      const body = {
        samplePlanId: Number(form.samplePlanId), sampleOrder: form.sampleOrder, customer: form.customer, size: form.size, stage: form.stage,
        plannedPairs: Number(form.plannedPairs) || 0, producedPairs: Number(form.producedPairs) || 0,
        sampleRoomOwner: form.sampleRoomOwner, actualCompletionDate: form.actualCompletionDate || null,
        remarks: form.remarks, status: form.status,
      };
      const r = await fetch("/api/sample-production", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
      });
      const saved = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(saved.error || `Save failed (${r.status})`);
      setForm(o => ({ ...o, id: saved.id, revision: saved.revision }));
      toast(`${wasOpen ? "New revision saved" : "Production entry saved"} · ${saved.npdRequestId} Revision ${saved.revision}.`);
      if (page !== 1) setPage(1); else loadEntries();
    } catch (err) { toast(err instanceof Error ? err.message : "Could not save entry.", "error"); }
    finally { setBusy(false); }
  }

  async function attachPhotos(files: FileList | null) {
    if (!files || !files.length) return;
    if (!form.id) { toast("Save the production entry before attaching photos.", "error"); return; }
    const data = new FormData();
    Array.from(files).forEach(f => data.append("photos", f));
    try {
      const r = await fetch(`/api/sample-production/${form.id}/photos`, { method: "POST", body: data });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || "Upload failed");
      toast("Production photos attached."); loadEntries();
    } catch (err) { toast(err instanceof Error ? err.message : "Could not attach photos.", "error"); }
  }

  async function changeStatus(entry: Entry, status: string) {
    try {
      const r = await fetch(`/api/sample-production/${entry.id}/status`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status }) });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || "Status update failed");
      setEntries(old => old.map(x => (x.id === entry.id ? { ...x, status } : x)));
      if (form.id === entry.id) set("status", status);
      toast(`${entry.sampleOrder} marked ${status}.`);
    } catch (err) { toast(err instanceof Error ? err.message : "Could not update status.", "error"); }
  }

  async function removeEntry(entry: Entry) {
    if (!window.confirm(`Delete production entry ${entry.sampleOrder}?`)) return;
    try {
      const r = await fetch(`/api/sample-production/${entry.id}`, { method: "DELETE" });
      if (!r.ok && r.status !== 204) throw new Error((await r.json().catch(() => ({}))).error || "Delete failed");
      toast("Production entry deleted."); if (form.id === entry.id) newEntry(); loadEntries();
    } catch (err) { toast(err instanceof Error ? err.message : "Could not delete entry.", "error"); }
  }

  return <div className="space-y-5 text-[#243447]">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="text-[11px] text-[#718096]">{form.id ? <>Editing entry · <span className="font-semibold text-[#527da4]">{form.sampleOrder}</span></> : "New production entry (unsaved)"}</div>
      <Button variant="primary" onClick={newEntry}>＋ New Sample Production</Button>
    </div>

    <Card title="Sample production entry">
      <p className="mb-4 text-[11px] text-[#718096]">Production inherits the NPD Request ID, Style Number and planned completion date from Sample Planning. The planned date is read-only here; only the actual completion date is editable.</p>
      <form onSubmit={saveEntry}>
        <div className="grid gap-x-4 gap-y-3 sm:grid-cols-2">
          <Field label="NPD Request ID">
            <input className={inputClass} value={selectedPlan?.npdRequestId || ""} placeholder="Select a sample plan →" disabled />
          </Field>
          <Field label="Sample plan (NPD request · style)">
            <select className={inputClass} value={form.samplePlanId} onChange={e => pickPlan(e.target.value)} required>
              <option value="">{plans.length ? "Select sample plan" : "No sample plans — create one in Sample Planning"}</option>
              {plans.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}
            </select>
          </Field>
          <Field label="Style number">
            <input className={inputClass} value={selectedPlan ? `${selectedPlan.styleNumber} · ${selectedPlan.styleName}` : ""} placeholder="Inherited from sample plan" disabled />
          </Field>
          <Field label="Stage">
            <select className={inputClass} disabled value={form.stage} onChange={e => set("stage", e.target.value)}>
              {STAGES.map(s => <option key={s}>{s}</option>)}
              {form.stage && !STAGES.includes(form.stage) && <option>{form.stage}</option>}
            </select>
          </Field>
          <Field label="Customer">
            <input className={inputClass} value={selectedPlan?.customer || form.customer || ""} placeholder="From sample plan style" disabled title="Inherited from the selected sample plan's style" />
          </Field>
          <Field label="Size">
            <input className={inputClass} value={selectedPlan?.sizeRange || form.size || ""} placeholder="From sample plan style" disabled title="Inherited from the selected sample plan's style" />
          </Field>
          <Field label="Sample order"><input className={inputClass} value={form.sampleOrder} onChange={e => set("sampleOrder", e.target.value)} /></Field>
          <Field label="Revision">
            <input className={inputClass} disabled value={form.revision ? `Revision ${form.revision}` : "Assigned on save"} title="Each save for the same NPD request creates the next revision" />
          </Field>
          <Field label="Sample room owner"><input className={inputClass} value={form.sampleRoomOwner} onChange={e => set("sampleRoomOwner", e.target.value)} placeholder="e.g. Sample team" /></Field>
          <Field label="Planned pairs"><input type="number" min="0" className={inputClass} value={form.plannedPairs} onChange={e => set("plannedPairs", e.target.value)} placeholder="e.g. 3" /></Field>
          <Field label="Produced pairs"><input type="number" min="0" className={inputClass} value={form.producedPairs} onChange={e => set("producedPairs", e.target.value)} placeholder="e.g. 2" /></Field>
          <Field label="Planned completion date (from Sample Planning)">
            <input className={inputClass} value={selectedPlan?.plannedCompletionDate || ""} placeholder="Inherited from sample plan" disabled />
          </Field>
          <Field label="Actual completion date">
            <input type="date" className={inputClass} value={form.actualCompletionDate} onChange={e => set("actualCompletionDate", e.target.value)} />
          </Field>
          <div className="sm:col-span-2"><Field label="Production remarks"><textarea rows={3} className={inputClass} value={form.remarks} onChange={e => set("remarks", e.target.value)} placeholder="Process issues, deviations and construction notes" /></Field></div>
          <Field label="Status">
            <select className={inputClass} value={form.status} onChange={e => set("status", e.target.value)}>{STATUSES.map(s => <option key={s}>{s}</option>)}</select>
          </Field>
        </div>

        <input ref={photoRef} type="file" accept="image/*" multiple className="hidden" onChange={e => { void attachPhotos(e.target.files); e.target.value = ""; }} />
        <div className="mt-4 flex flex-wrap gap-2">
          <Button variant="primary" type="submit" disabled={busy}><Save size={14} className="mr-1.5 inline" />{busy ? "Saving…" : form.id ? "Save as new revision" : "Save production entry"}</Button>
          <Button onClick={() => (form.id ? photoRef.current?.click() : toast("Save the entry first, then attach photos.", "error"))}><ImagePlus size={14} className="mr-1.5 inline" />Attach production photos</Button>
        </div>
      </form>
    </Card>

    <Card title="Saved production entries">
      <div className="mb-4 flex flex-wrap gap-2">
        <input value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} placeholder="Search by NPD, style, order, customer, size or status..." className="min-w-48 flex-1 rounded-lg border border-[#dce4ec] px-3 py-2 text-xs outline-none" />
      </div>
      {loading ? <div className="py-10 text-center text-xs text-[#718096]">Loading production entries…</div>
      : entries.length === 0 ? <div className="py-12 text-center text-xs text-[#718096]">No production entries yet. Fill in the form above and save.</div>
      : <div className="overflow-x-auto rounded-lg border border-[#e1e8ef]"><table className="w-full min-w-[1280px] text-left text-xs">
          <thead className="bg-[#f8fafc] text-[9px] font-bold uppercase tracking-wide text-[#718096]"><tr><th className="px-4 py-3">Sample order</th><th className="px-4 py-3">Rev</th><th className="px-4 py-3">NPD · Style</th><th className="px-4 py-3">Customer</th><th className="px-4 py-3">Size</th><th className="px-4 py-3">Stage</th><th className="px-4 py-3">Pairs</th><th className="px-4 py-3">Actual date</th><th className="px-4 py-3">Photos</th><th className="px-4 py-3">Testing &amp; QC</th><th className="px-4 py-3">Customer feedback</th><th className="px-4 py-3">Status</th><th className="px-4 py-3 text-right">Actions</th></tr></thead>
          <tbody>{entries.map(en => <tr key={en.id} className={`border-t border-[#edf1f5] hover:bg-[#fafcff] ${en.id === form.id ? "bg-[#f4f8fc]" : ""}`}>
            <td className="px-4 py-3 font-semibold text-[#243447]">{en.sampleOrder || "—"}</td>
            <td className="px-4 py-3 text-[#34465a]">{en.revision}</td>
            <td className="px-4 py-3 text-[#34465a]">{en.npdRequestId} · {en.styleNumber}</td>
            <td className="px-4 py-3 text-[#34465a]">{en.customer || "—"}</td>
            <td className="px-4 py-3 text-[#34465a]">{en.size || "—"}</td>
            <td className="px-4 py-3 text-[#34465a]">{en.stage}</td>
            <td className="px-4 py-3 text-[#34465a]">{en.producedPairs}/{en.plannedPairs}</td>
            <td className="px-4 py-3 text-[#718096]">{en.actualCompletionDate || "—"}</td>
            <td className="px-4 py-3">{en.photos?.length ? <div className="flex -space-x-2">{en.photos.slice(0, 3).map(p => p.url ? <img loading="lazy" decoding="async" key={p.id} src={p.url} alt="" className="h-7 w-7 rounded border border-white object-cover" /> : null)}{en.photos.length > 3 && <span className="grid h-7 w-7 place-items-center rounded-full border border-white bg-[#eef3f8] text-[9px] font-bold text-[#527da4]">+{en.photos.length - 3}</span>}</div> : <span className="text-[10px] text-[#8795a5]">—</span>}</td>
            <td className="px-4 py-3">
              <button onClick={() => navigate(`/${pageToSlug["Testing & QC"]}?entry=${en.id}`)} className="inline-flex items-center gap-1 rounded-md border border-[#d7e1ec] px-2 py-1 text-[10px] font-semibold text-[#527da4] hover:bg-blue-50" title={en.qcResult ? `Latest QC: ${en.qcResult}` : "No QC recorded yet — open Testing & QC for this sample order"}>
                <ClipboardCheck size={12} />{en.qcResult ? en.qcResult.replace(" / rework required", "") : "Open"}
              </button>
            </td>
            <td className="px-4 py-3">
              <button onClick={() => navigate(`/${pageToSlug["Customer Feedback"]}?entry=${en.id}`)} className="inline-flex items-center gap-1 rounded-md border border-[#d7e1ec] px-2 py-1 text-[10px] font-semibold text-[#527da4] hover:bg-blue-50" title={en.feedbackDecision ? `Latest decision: ${en.feedbackDecision}` : "No feedback recorded yet — open Customer Feedback for this sample order"}>
                <MessageSquare size={12} />{en.feedbackDecision ? en.feedbackDecision.replace(" / revision required", "") : "Open"}
              </button>
            </td>
            <td className="px-4 py-3"><select value={en.status} onChange={e => void changeStatus(en, e.target.value)} className={`cursor-pointer rounded-full border-0 px-2.5 py-1 text-[10px] font-bold outline-none ${tone(en.status) === "green" ? "bg-emerald-50 text-emerald-700" : tone(en.status) === "red" ? "bg-rose-50 text-rose-700" : tone(en.status) === "amber" ? "bg-amber-50 text-amber-700" : tone(en.status) === "blue" ? "bg-blue-50 text-blue-700" : "bg-slate-100 text-slate-600"}`}>{STATUSES.map(s => <option key={s} value={s}>{s}</option>)}</select></td>
            <td className="px-4 py-2 text-right"><div className="inline-flex gap-1">
              {en.status === "Completed" && <button onClick={() => setTagEntry(en)} title="View sample tag" className="inline-flex items-center gap-1 rounded-md border border-[#d7e1ec] px-2.5 py-1.5 text-[11px] font-semibold text-[#527da4] hover:bg-blue-50"><Tag size={12} /> View tag</button>}
              <button onClick={() => openEntry(en)} className="rounded-md border border-[#d7e1ec] px-2.5 py-1.5 text-[11px] font-semibold text-[#527da4] hover:bg-blue-50">Open</button>
              <button onClick={() => void removeEntry(en)} title="Delete" className="rounded-md border border-[#d7e1ec] p-1.5 text-[#718096] hover:bg-rose-50 hover:text-rose-600"><Trash2 size={13} /></button></div></td>
          </tr>)}</tbody>
        </table></div>}
      <Pager page={page} pageSize={pageSize} total={total} count={entries.length} totalPages={totalPages} onPage={setPage} onPageSize={n => { setPageSize(n); setPage(1); }} />
    </Card>
    {tagEntry && <SampleTag entry={tagEntry} onClose={() => setTagEntry(null)} />}
  </div>;
}
