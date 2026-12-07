import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { MessageSquare, Trash2 } from "lucide-react";
import { Badge, Button, Card } from "../components/PageUI";
import { Pager } from "../components/Pager";
import { useToast } from "../components/ToastProvider";
import SearchSelect from "../components/SearchSelect";

type Tone = "green" | "amber" | "red" | "blue" | "gray";
// Sample production details carried by each submitted sample and each feedback row.
type SampleInfo = {
  sampleOrder: string; sampleRevision: number | null; stage: string; customer: string; size: string;
  producedQty: number | null; npdRequestId: string; styleNumber: string; styleName: string;
};
type SampleOpt = SampleInfo & { id: number; label: string; sampleReference: string };
type Feedback = SampleInfo & { id: number; productionEntryId: number | null; sampleReference: string; decision: string; rejectQty: number; feedbackDetails: string; followUpOwner: string; updatedAt?: string };
type FeedbackForm = { id: number | null; productionEntryId: string; sampleReference: string; decision: string; rejectQty: string; feedbackDetails: string; followUpOwner: string };

const DECISIONS = ["Approved", "Under review", "Rejected / revision required"];
const REJECT_DECISION = "Rejected / revision required";
const inputClass = "w-full rounded-lg border border-[#ccd6e0] bg-white px-3 py-2.5 text-[12px] text-[#243447] outline-none transition placeholder:text-[#8a97a5] focus:border-[#527da4] focus:ring-2 focus:ring-[#e4edf6]";
const labelClass = "mb-1.5 block text-[11px] font-semibold text-[#526274]";
const tone = (s: string): Tone => s === "Approved" ? "green" : s === "Rejected / revision required" ? "red" : "amber";
const rowsOf = <T,>(d: unknown): T[] => Array.isArray(d) ? (d as T[]) : d && typeof d === "object" && Array.isArray((d as { data?: unknown }).data) ? (d as { data: T[] }).data : [];
const makeForm = (): FeedbackForm => ({ id: null, productionEntryId: "", sampleReference: "", decision: "Under review", rejectQty: "", feedbackDetails: "", followUpOwner: "" });

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block min-w-0"><span className={labelClass}>{label}</span>{children}</label>;
}

export default function CustomerFeedbackPage() {
  const toast = useToast();
  const [form, setForm] = useState<FeedbackForm>(makeForm);
  const [samples, setSamples] = useState<SampleOpt[]>([]);
  const [owners, setOwners] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const [items, setItems] = useState<Feedback[]>([]);
  const [summary, setSummary] = useState<{ total: number; approved: number; underReview: number; rejected: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(5);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  const set = <K extends keyof FeedbackForm>(k: K, v: FeedbackForm[K]) => setForm(o => ({ ...o, [k]: v }));

  const [searchParams, setSearchParams] = useSearchParams();
  useEffect(() => {
    fetch("/api/customer-feedback/options").then(r => (r.ok ? r.json() : Promise.reject()))
      .then(d => { setSamples(Array.isArray(d.samples) ? d.samples : []); setOwners(Array.isArray(d.owners) ? d.owners : []); })
      .catch(() => { setSamples([]); setOwners([]); });
  }, []);

  // When opened from Sample Production via ?entry=<id>, preselect that submitted sample in the form.
  useEffect(() => {
    const entry = searchParams.get("entry");
    if (!entry || !samples.length) return;
    const s = samples.find(x => String(x.id) === entry);
    if (s) {
      setForm(o => ({ ...o, productionEntryId: String(s.id), sampleReference: s.sampleReference }));
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
    searchParams.delete("entry");
    setSearchParams(searchParams, { replace: true });
  }, [samples, searchParams, setSearchParams]);

  const loadSummary = useCallback(() => {
    fetch("/api/customer-feedback/summary").then(r => (r.ok ? r.json() : Promise.reject())).then(setSummary).catch(() => setSummary(null));
  }, []);

  const loadItems = useCallback(() => {
    setLoading(true);
    const q = new URLSearchParams({ page: String(page), limit: String(pageSize) });
    if (search) q.set("search", search);
    fetch(`/api/customer-feedback?${q}`)
      .then(r => (r.ok ? r.json() : Promise.reject(new Error(`Could not load feedback (${r.status})`))))
      .then(d => { setItems(rowsOf<Feedback>(d)); setTotalPages(d.pagination?.totalPages || 1); setTotal(d.pagination?.total ?? 0); })
      .catch((e: Error) => { setItems([]); setTotalPages(1); setTotal(0); toast(e.message, "error"); })
      .finally(() => setLoading(false));
  }, [page, pageSize, search, toast]);

  useEffect(() => { loadItems(); }, [loadItems]);
  useEffect(() => { loadSummary(); }, [loadSummary]);

  const selected = samples.find(s => String(s.id) === form.productionEntryId) || null;
  const producedQty = selected && selected.producedQty != null ? selected.producedQty : null;
  // Accepted summary shown when a rejected quantity is entered: produced / (produced - rejected) - accepted %.
  const rejectQtyNum = Math.max(0, Math.floor(Number(form.rejectQty)) || 0);
  const acceptQty = producedQty != null ? Math.max(0, producedQty - rejectQtyNum) : null;
  const acceptPct = producedQty && producedQty > 0 && acceptQty != null ? Math.round((acceptQty / producedQty) * 100) : null;

  function pickSample(value: string) {
    const s = samples.find(x => String(x.id) === value);
    setForm(o => ({ ...o, productionEntryId: value, sampleReference: s ? s.sampleReference : "" }));
  }

  function newFeedback() { setForm(makeForm()); window.scrollTo({ top: 0, behavior: "smooth" }); }
  function openFeedback(f: Feedback) {
    setForm({ id: f.id, productionEntryId: f.productionEntryId ? String(f.productionEntryId) : "", sampleReference: f.sampleReference, decision: f.decision, rejectQty: f.rejectQty ? String(f.rejectQty) : "", feedbackDetails: f.feedbackDetails, followUpOwner: f.followUpOwner });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function saveFeedback(e?: FormEvent) {
    e?.preventDefault();
    if (!form.sampleReference.trim()) { toast("Select the submitted sample.", "error"); return; }
    if (form.decision === REJECT_DECISION) {
      const qty = Math.floor(Number(form.rejectQty));
      if (!Number.isFinite(qty) || qty <= 0) { toast("Enter the rejected quantity.", "error"); return; }
      if (producedQty != null && qty > producedQty) { toast(`Rejected quantity cannot exceed produced quantity (${producedQty}).`, "error"); return; }
    }
    setBusy(true);
    try {
      const isEdit = Boolean(form.id);
      const body = {
        productionEntryId: form.productionEntryId ? Number(form.productionEntryId) : null,
        sampleReference: form.sampleReference, decision: form.decision, rejectQty: form.rejectQty, feedbackDetails: form.feedbackDetails, followUpOwner: form.followUpOwner,
      };
      const r = await fetch(isEdit ? `/api/customer-feedback/${form.id}` : "/api/customer-feedback", {
        method: isEdit ? "PUT" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
      });
      const saved = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(saved.error || `Save failed (${r.status})`);
      toast(isEdit ? "Feedback updated." : "Feedback saved.");
      setForm(makeForm());
      if (!isEdit && page !== 1) setPage(1); else loadItems();
      loadSummary();
    } catch (err) { toast(err instanceof Error ? err.message : "Could not save feedback.", "error"); }
    finally { setBusy(false); }
  }

  async function changeDecision(f: Feedback, decision: string) {
    try {
      const r = await fetch(`/api/customer-feedback/${f.id}/decision`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ decision }) });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || "Update failed");
      setItems(old => old.map(x => (x.id === f.id ? { ...x, decision } : x)));
      if (form.id === f.id) set("decision", decision);
      loadSummary();
      toast(`${f.sampleReference} · ${decision}.`);
    } catch (err) { toast(err instanceof Error ? err.message : "Could not update decision.", "error"); }
  }

  async function removeFeedback(f: Feedback) {
    if (!window.confirm(`Delete feedback for ${f.sampleReference}?`)) return;
    try {
      const r = await fetch(`/api/customer-feedback/${f.id}`, { method: "DELETE" });
      if (!r.ok && r.status !== 204) throw new Error((await r.json().catch(() => ({}))).error || "Delete failed");
      toast("Feedback deleted."); if (form.id === f.id) newFeedback(); loadItems(); loadSummary();
    } catch (err) { toast(err instanceof Error ? err.message : "Could not delete feedback.", "error"); }
  }

  const cards: [string, string | number, string][] = [
    ["Total feedback", summary?.total ?? "…", "Review records"],
    ["Approved", summary?.approved ?? "…", "Customer sign-off"],
    ["Under review / rejected", summary ? summary.underReview + summary.rejected : "…", "Needs follow-up"],
  ];

  return <div className="space-y-5 text-[#243447]">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="text-[11px] text-[#718096]">{form.id ? <>Editing feedback · <span className="font-semibold text-[#527da4]">{form.sampleReference || "—"}</span></> : "New customer feedback (unsaved)"}</div>
      <Button variant="primary" onClick={newFeedback}>＋ New Customer Feedback</Button>
    </div>

    <div className="grid gap-4 sm:grid-cols-3">
      {cards.map(([a, b, c]) => <div key={a} className="rounded-xl border border-[#dce4ec] bg-white p-4">
        <div className="text-[10px] text-[#718096]">{a}</div><div className="mt-1 text-2xl font-bold text-[#142b45]">{b}</div><div className="mt-1 text-[10px] text-[#718096]">{c}</div>
      </div>)}
    </div>

    <Card title="Customer feedback & sample review">
      <form onSubmit={saveFeedback}>
        <Field label="Sample submitted">
          <SearchSelect className={inputClass} value={form.productionEntryId} onChange={pickSample}
            options={samples.map(s => ({ value: String(s.id), label: s.label }))}
            placeholder={samples.length ? "Select submitted sample" : "No submitted samples — add one in Sample Production"} />
        </Field>

        {/* Read-only details brought in from the selected sample production entry. */}
        <div className="mt-3 grid gap-x-4 gap-y-3 sm:grid-cols-2 xl:grid-cols-4">
          <Field label="Customer"><input className={inputClass} disabled value={selected?.customer || ""} placeholder="From sample production" /></Field>
          <Field label="Style"><input className={inputClass} disabled value={selected ? `${selected.styleNumber} · ${selected.styleName}` : ""} placeholder="From sample production" /></Field>
          <Field label="NPD request number"><input className={inputClass} disabled value={selected?.npdRequestId || ""} placeholder="From sample production" /></Field>
          <Field label="Sample order · revision"><input className={inputClass} disabled value={selected ? `${selected.sampleOrder || "—"} · Rev ${selected.sampleRevision ?? 1}` : ""} placeholder="From sample production" /></Field>
          <Field label="Stage"><input className={inputClass} disabled value={selected?.stage || ""} placeholder="From sample production" /></Field>
          <Field label="Size"><input className={inputClass} disabled value={selected?.size || ""} placeholder="From sample production" /></Field>
          <Field label="Produced quantity (pairs)"><input className={inputClass} disabled value={selected?.producedQty != null ? String(selected.producedQty) : ""} placeholder="From sample production" /></Field>
        </div>

        <div className="mt-3">
          <span className={labelClass}>Customer decision</span>
          <div className="space-y-2">
            {DECISIONS.map(d => <label key={d} className="flex cursor-pointer items-center gap-2 text-[12px] text-[#34465a]">
              <input type="radio" name="cf-decision" checked={form.decision === d} onChange={() => setForm(o => ({ ...o, decision: d, rejectQty: d === REJECT_DECISION ? o.rejectQty : "" }))} className="h-4 w-4 accent-[#527da4]" />{d}
            </label>)}
          </div>
        </div>

        {/* On rejection, capture an integer rejected quantity (≤ produced quantity) and show the accepted rate. */}
        {form.decision === REJECT_DECISION && <div className="mt-3 rounded-lg border border-rose-200 bg-rose-50/40 p-3">
          <Field label={`Rejected quantity (pairs)${producedQty != null ? ` · max ${producedQty}` : ""}`}>
            <input type="number" min="1" step="1" max={producedQty ?? undefined} className={inputClass} value={form.rejectQty}
              onChange={e => {
                let v = e.target.value.replace(/[^0-9]/g, "");
                if (producedQty != null && v !== "" && Number(v) > producedQty) v = String(producedQty);
                set("rejectQty", v);
              }} placeholder="e.g. 2" />
          </Field>
          {producedQty == null
            ? <div className="mt-2 text-[11px] font-semibold text-rose-600">Select a submitted sample above to load its produced quantity.</div>
            : form.rejectQty !== "" && acceptQty != null && acceptPct != null && <div className="mt-3 text-center">
                <span className={`inline-block rounded-lg px-4 py-2 text-[24px] font-extrabold shadow-sm ring-1 ${acceptQty === producedQty ? "bg-[#39ff14] text-[#0a3d0a] ring-green-500" : "bg-red-100 text-red-700 ring-red-400"}`}>
                  {producedQty}/{acceptQty} - {acceptPct}% pass
                </span>
              </div>}
        </div>}

        <div className="mt-3"><Field label="Feedback details"><textarea rows={3} className={inputClass} value={form.feedbackDetails} onChange={e => set("feedbackDetails", e.target.value)} placeholder="Fit, appearance, colour, construction, pricing or customer comments" /></Field></div>

        <div className="mt-3"><Field label="Follow-up owner">
          <select className={inputClass} value={form.followUpOwner} onChange={e => set("followUpOwner", e.target.value)}>
            <option value="">{owners.length ? "Select follow-up owner" : "No users in master data"}</option>
            {form.followUpOwner && !owners.includes(form.followUpOwner) && <option>{form.followUpOwner}</option>}
            {owners.map(o => <option key={o}>{o}</option>)}
          </select>
        </Field></div>

        <div className="mt-4 flex flex-wrap gap-2">
          <Button variant="primary" type="submit" disabled={busy}><MessageSquare size={14} className="mr-1.5 inline" />{busy ? "Saving…" : form.id ? "Update feedback" : "Save feedback"}</Button>
          {form.id && <Button onClick={newFeedback}>Cancel edit</Button>}
        </div>
      </form>
    </Card>

    <Card title="Customer review log">
      <div className="mb-4 flex flex-wrap gap-2">
        <input value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} placeholder="Search by sample, decision, owner or comment..." className="min-w-48 flex-1 rounded-lg border border-[#dce4ec] px-3 py-2 text-xs outline-none" />
      </div>
      {loading ? <div className="py-10 text-center text-xs text-[#718096]">Loading feedback…</div>
      : items.length === 0 ? <div className="py-12 text-center text-xs text-[#718096]">No customer feedback yet. Record one using the form above.</div>
      : <div className="overflow-x-auto rounded-lg border border-[#e1e8ef]"><table className="w-full min-w-[1000px] text-left text-xs">
          <thead className="bg-[#f8fafc] text-[9px] font-bold uppercase tracking-wide text-[#718096]"><tr><th className="px-4 py-3">Sample</th><th className="px-4 py-3">Customer</th><th className="px-4 py-3">Style · NPD</th><th className="px-4 py-3">Size</th><th className="px-4 py-3">Feedback details</th><th className="px-4 py-3">Follow-up owner</th><th className="px-4 py-3">Decision</th><th className="px-4 py-3 text-right">Actions</th></tr></thead>
          <tbody>{items.map(f => <tr key={f.id} className={`border-t border-[#edf1f5] hover:bg-[#fafcff] ${f.id === form.id ? "bg-[#f4f8fc]" : ""}`}>
            <td className="px-4 py-3 font-semibold text-[#243447]">{f.sampleReference}{f.sampleRevision ? <span className="ml-1 font-normal text-[#8795a5]">Rev {f.sampleRevision}</span> : null}</td>
            <td className="px-4 py-3 text-[#34465a]">{f.customer || "—"}</td>
            <td className="px-4 py-3 text-[#34465a]">{f.styleNumber ? `${f.styleNumber} · ${f.npdRequestId}` : "—"}</td>
            <td className="px-4 py-3 text-[#34465a]">{f.size || "—"}</td>
            <td className="max-w-[200px] truncate px-4 py-3 text-[#718096]">{f.feedbackDetails || "—"}</td>
            <td className="px-4 py-3 text-[#34465a]">{f.followUpOwner || "—"}</td>
            <td className="px-4 py-3"><select value={f.decision} onChange={e => void changeDecision(f, e.target.value)} className={`cursor-pointer rounded-full border-0 px-2.5 py-1 text-[10px] font-bold outline-none ${tone(f.decision) === "green" ? "bg-emerald-50 text-emerald-700" : tone(f.decision) === "red" ? "bg-rose-50 text-rose-700" : "bg-amber-50 text-amber-700"}`}>{DECISIONS.map(s => <option key={s} value={s}>{s}</option>)}</select></td>
            <td className="px-4 py-2 text-right"><div className="inline-flex gap-1">
              <button onClick={() => openFeedback(f)} className="rounded-md border border-[#d7e1ec] px-2.5 py-1.5 text-[11px] font-semibold text-[#527da4] hover:bg-blue-50">Open</button>
              <button onClick={() => void removeFeedback(f)} title="Delete" className="rounded-md border border-[#d7e1ec] p-1.5 text-[#718096] hover:bg-rose-50 hover:text-rose-600"><Trash2 size={13} /></button></div></td>
          </tr>)}</tbody>
        </table></div>}
      <Pager page={page} pageSize={pageSize} total={total} count={items.length} totalPages={totalPages} onPage={setPage} onPageSize={n => { setPageSize(n); setPage(1); }} />
    </Card>
  </div>;
}
