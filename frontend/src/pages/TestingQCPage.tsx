import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { ClipboardCheck, Trash2 } from "lucide-react";
import { Badge, Button, Card } from "../components/PageUI";
import { Pager } from "../components/Pager";
import SearchSelect from "../components/SearchSelect";
import { useToast } from "../components/ToastProvider";

type Tone = "green" | "amber" | "red" | "blue" | "gray";
type Result = {
  id: number; sampleProductionId: number | null; sampleOrder: string; sampleRevision: number | null; customer: string; styleNumber: string; styleName: string;
  npdRequestId: string; producedQty: number | null; size: string;
  sampleReference: string; revision: number; testStandard: string; result: string; failQty: number; observations: string; updatedAt?: string;
};
type ResultForm = { id: number | null; revision: number | null; sampleProductionId: string; sampleReference: string; testStandard: string; result: string; failQty: string; observations: string };
// A sample production entry (sample order) to test against.
type SampleOrder = { id: number; sampleOrder: string; revision: number; npdRequestId: string; styleNumber: string; styleName: string; customer: string; size: string; producedPairs: number };

const RESULTS = ["Pass", "Pending test", "Fail / rework required"];
const inputClass = "w-full rounded-lg border border-[#ccd6e0] bg-white px-3 py-2.5 text-[12px] text-[#243447] outline-none transition placeholder:text-[#8a97a5] focus:border-[#527da4] focus:ring-2 focus:ring-[#e4edf6]";
const labelClass = "mb-1.5 block text-[11px] font-semibold text-[#526274]";
const tone = (s: string): Tone => s === "Pass" ? "green" : s === "Fail / rework required" ? "red" : "amber";
const rowsOf = <T,>(d: unknown): T[] => Array.isArray(d) ? (d as T[]) : d && typeof d === "object" && Array.isArray((d as { data?: unknown }).data) ? (d as { data: T[] }).data : [];
const makeForm = (): ResultForm => ({ id: null, revision: null, sampleProductionId: "", sampleReference: "", testStandard: "", result: "Pending test", failQty: "", observations: "" });
const FAIL_RESULT = "Fail / rework required";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block min-w-0"><span className={labelClass}>{label}</span>{children}</label>;
}

export default function TestingQCPage() {
  const toast = useToast();
  const [form, setForm] = useState<ResultForm>(makeForm);
  const [standards, setStandards] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const [results, setResults] = useState<Result[]>([]);
  const [summary, setSummary] = useState<{ total: number; pass: number; pending: number; fail: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(5);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  const set = <K extends keyof ResultForm>(k: K, v: ResultForm[K]) => setForm(o => ({ ...o, [k]: v }));

  // When opened from Sample Production via ?entry=<id>, the page is view-only (read-only).
  // `hasResult` tells whether a QC result was actually recorded for that sample order.
  const [viewOnly, setViewOnly] = useState(false);
  const [hasResult, setHasResult] = useState(false);

  // Sample orders come from Sample Production; picking one brings in customer, style, NPD, qty and size.
  const [orders, setOrders] = useState<SampleOrder[]>([]);
  const [searchParams, setSearchParams] = useSearchParams();
  useEffect(() => {
    fetch("/api/sample-production?page=1&limit=100")
      .then(r => (r.ok ? r.json() : Promise.reject()))
      .then(d => setOrders(rowsOf<SampleOrder>(d)))
      .catch(() => setOrders([]));
  }, []);

  // When opened from Sample Production via ?entry=<id>, show the latest QC result for that
  // sample order read-only. If no result was recorded yet, the form stays disabled.
  useEffect(() => {
    const entry = searchParams.get("entry");
    if (!entry) return;
    setViewOnly(true);
    let cancelled = false;
    (async () => {
      try {
        const prod = await fetch(`/api/sample-production/${entry}`).then(r => (r.ok ? r.json() : Promise.reject()));
        if (cancelled) return;
        if (prod?.qcId) {
          const qc: Result = await fetch(`/api/testing-qc/${prod.qcId}`).then(r => (r.ok ? r.json() : Promise.reject()));
          if (cancelled) return;
          setForm({ id: qc.id, revision: qc.revision, sampleProductionId: qc.sampleProductionId ? String(qc.sampleProductionId) : String(prod.id), sampleReference: qc.sampleReference, testStandard: qc.testStandard, result: qc.result, failQty: qc.failQty ? String(qc.failQty) : "", observations: qc.observations });
          setHasResult(true);
        } else {
          // No QC recorded yet: show the sample order selected but leave the result empty/disabled.
          setForm(f => ({ ...f, sampleProductionId: String(prod.id), sampleReference: prod.sampleOrder || `${prod.npdRequestId} Rev ${prod.revision}`, result: "" }));
          setHasResult(false);
        }
        window.scrollTo({ top: 0, behavior: "smooth" });
      } catch {
        if (!cancelled) toast("Could not load the QC record for this sample order.", "error");
      }
    })();
    // Clear the param so a later manual action doesn't re-trigger view-only mode.
    searchParams.delete("entry");
    setSearchParams(searchParams, { replace: true });
    return () => { cancelled = true; };
  }, [searchParams, setSearchParams, toast]);
  const orderOptions = orders.map(o => ({ value: String(o.id), label: `${o.sampleOrder || "—"} · Rev ${o.revision} · ${o.npdRequestId} · ${o.styleNumber}` }));
  const selectedOrder = orders.find(o => String(o.id) === form.sampleProductionId) || null;
  const producedQty = selectedOrder ? selectedOrder.producedPairs : null;
  // Pass summary shown when a failed quantity is entered: produced / (produced - failed) - pass %.
  const failQtyNum = Math.max(0, Math.floor(Number(form.failQty)) || 0);
  const passQty = producedQty != null ? Math.max(0, producedQty - failQtyNum) : null;
  const passPct = producedQty && producedQty > 0 && passQty != null ? Math.round((passQty / producedQty) * 100) : null;
  function pickOrder(value: string) {
    const o = orders.find(x => String(x.id) === value);
    setForm(f => ({ ...f, sampleProductionId: value, sampleReference: o ? (o.sampleOrder || `${o.npdRequestId} Rev ${o.revision}`) : "" }));
  }

  // Test standards come from master data.
  useEffect(() => {
    fetch("/api/masters/plm_test_standards?page=1&limit=200&sort=id&direction=asc")
      .then(r => (r.ok ? r.json() : Promise.reject()))
      .then(d => setStandards(rowsOf<Record<string, unknown>>(d).filter(r => (r.status ?? "Active") === "Active").map(r => String(r.name ?? r.code ?? "")).filter(Boolean)))
      .catch(() => setStandards([]));
  }, []);

  const loadSummary = useCallback(() => {
    fetch("/api/testing-qc/summary").then(r => (r.ok ? r.json() : Promise.reject())).then(setSummary).catch(() => setSummary(null));
  }, []);

  const loadResults = useCallback(() => {
    setLoading(true);
    const q = new URLSearchParams({ page: String(page), limit: String(pageSize) });
    if (search) q.set("search", search);
    fetch(`/api/testing-qc?${q}`)
      .then(r => (r.ok ? r.json() : Promise.reject(new Error(`Could not load QC results (${r.status})`))))
      .then(d => { setResults(rowsOf<Result>(d)); setTotalPages(d.pagination?.totalPages || 1); setTotal(d.pagination?.total ?? 0); })
      .catch((e: Error) => { setResults([]); setTotalPages(1); setTotal(0); toast(e.message, "error"); })
      .finally(() => setLoading(false));
  }, [page, pageSize, search, toast]);

  useEffect(() => { loadResults(); }, [loadResults]);
  useEffect(() => { loadSummary(); }, [loadSummary]);

  function newResult() { setViewOnly(false); setHasResult(false); setForm(makeForm()); window.scrollTo({ top: 0, behavior: "smooth" }); }
  function openResult(r: Result) { setViewOnly(false); setHasResult(false); setForm({ id: r.id, revision: r.revision, sampleProductionId: r.sampleProductionId ? String(r.sampleProductionId) : "", sampleReference: r.sampleReference, testStandard: r.testStandard, result: r.result, failQty: r.failQty ? String(r.failQty) : "", observations: r.observations }); window.scrollTo({ top: 0, behavior: "smooth" }); }

  async function recordResult(e?: FormEvent) {
    e?.preventDefault();
    if (viewOnly) return;
    if (!form.sampleProductionId && !form.sampleReference.trim()) { toast("Select a sample order number.", "error"); return; }
    if (form.result === FAIL_RESULT) {
      const qty = Math.floor(Number(form.failQty));
      if (!Number.isFinite(qty) || qty <= 0) { toast("Enter the failed quantity.", "error"); return; }
      if (producedQty != null && qty > producedQty) { toast(`Failed quantity cannot exceed produced quantity (${producedQty}).`, "error"); return; }
    }
    setBusy(true);
    try {
      // Saving never overwrites: every save creates a new record and the server assigns
      // the next revision for the selected sample order (Revision 1, 2, 3...).
      const wasOpen = Boolean(form.id);
      const r = await fetch("/api/testing-qc", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form),
      });
      const saved = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(saved.error || `Save failed (${r.status})`);
      toast(`${wasOpen ? "New QC revision recorded" : "QC result recorded"} · ${saved.sampleOrder || saved.sampleReference} Revision ${saved.revision}.`);
      setForm(makeForm());
      if (page !== 1) setPage(1); else loadResults();
      loadSummary();
    } catch (err) { toast(err instanceof Error ? err.message : "Could not record QC result.", "error"); }
    finally { setBusy(false); }
  }

  async function changeResult(r: Result, result: string) {
    try {
      const res = await fetch(`/api/testing-qc/${r.id}/result`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ result }) });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || "Update failed");
      setResults(old => old.map(x => (x.id === r.id ? { ...x, result } : x)));
      if (form.id === r.id) set("result", result);
      loadSummary();
      toast(`${r.sampleReference} marked ${result}.`);
    } catch (err) { toast(err instanceof Error ? err.message : "Could not update result.", "error"); }
  }

  async function removeResult(r: Result) {
    if (!window.confirm(`Delete QC result for ${r.sampleReference}?`)) return;
    try {
      const res = await fetch(`/api/testing-qc/${r.id}`, { method: "DELETE" });
      if (!res.ok && res.status !== 204) throw new Error((await res.json().catch(() => ({}))).error || "Delete failed");
      toast("QC result deleted."); if (form.id === r.id) newResult(); loadResults(); loadSummary();
    } catch (err) { toast(err instanceof Error ? err.message : "Could not delete result.", "error"); }
  }

  const cards: [string, string | number, string][] = [
    ["Total results", summary?.total ?? "…", "QC records"],
    ["Passed", summary?.pass ?? "…", "Meeting acceptance"],
    ["Pending / failed", summary ? summary.pending + summary.fail : "…", "Needs attention"],
  ];

  return <div className="space-y-5 text-[#243447]">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="text-[11px] text-[#718096]">{viewOnly ? <>Viewing QC for · <span className="font-semibold text-[#527da4]">{form.sampleReference || "—"}</span> <span className="ml-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">View only</span></> : form.id ? <>Editing result · <span className="font-semibold text-[#527da4]">{form.sampleReference || "—"}</span></> : "New QC result (unsaved)"}</div>
      <Button variant="primary" onClick={newResult}>＋ New Testing & QC</Button>
    </div>

    <div className="grid gap-4 sm:grid-cols-3">
      {cards.map(([a, b, c]) => <div key={a} className="rounded-xl border border-[#dce4ec] bg-white p-4">
        <div className="text-[10px] text-[#718096]">{a}</div><div className="mt-1 text-2xl font-bold text-[#142b45]">{b}</div><div className="mt-1 text-[10px] text-[#718096]">{c}</div>
      </div>)}
    </div>

    <Card title="Sample testing & quality">
      {viewOnly && <div className={`mb-4 rounded-lg border px-3 py-2 text-[11px] font-semibold ${hasResult ? "border-blue-200 bg-blue-50 text-blue-700" : "border-amber-200 bg-amber-50 text-amber-700"}`}>
        {hasResult ? "Opened from Sample Production — this QC record is read-only. Use “New Testing & QC” to record a new result." : "No QC result has been recorded for this sample order yet. The form is disabled in view-only mode — use “New Testing & QC” to add one."}
      </div>}
      <form onSubmit={recordResult}>
        <div className="grid gap-x-4 gap-y-3 sm:grid-cols-2">
          <Field label="Sample order number (from Sample Production)">
            <SearchSelect className={inputClass} disabled={viewOnly} value={form.sampleProductionId} onChange={pickOrder} options={orderOptions}
              placeholder={orders.length ? "Select sample order" : form.sampleReference || "No sample production entries yet"} />
          </Field>
          <Field label="Test standard">
            <SearchSelect className={inputClass} disabled={viewOnly} master="Test Standard" value={form.testStandard} onChange={v => set("testStandard", v)} options={standards} placeholder={standards.length ? "Select test standard" : "No test standards in master data"} />
          </Field>
          {/* Read-only details brought in from the selected sample order. */}
          <Field label="Customer"><input className={inputClass} disabled value={selectedOrder?.customer || ""} placeholder="From sample order" /></Field>
          <Field label="Style"><input className={inputClass} disabled value={selectedOrder ? `${selectedOrder.styleNumber} · ${selectedOrder.styleName}` : ""} placeholder="From sample order" /></Field>
          <Field label="NPD request number"><input className={inputClass} disabled value={selectedOrder?.npdRequestId || ""} placeholder="From sample order" /></Field>
          <Field label="Produced quantity (pairs)"><input className={inputClass} disabled value={selectedOrder ? String(selectedOrder.producedPairs) : ""} placeholder="From sample order" /></Field>
          <Field label="Size"><input className={inputClass} disabled value={selectedOrder?.size || ""} placeholder="From sample order" /></Field>
          <Field label="QC revision"><input className={inputClass} disabled value={form.revision ? `Revision ${form.revision}` : "Assigned on save"} title="Each save for the same sample order creates the next revision" /></Field>
        </div>

        <div className="mt-3">
          <span className={labelClass}>Result</span>
          <div className="space-y-2">
            {RESULTS.map(r => <label key={r} className={`flex items-center gap-2 text-[12px] text-[#34465a] ${viewOnly ? "cursor-not-allowed opacity-60" : "cursor-pointer"}`}>
              <input type="radio" name="qc-result" disabled={viewOnly} checked={form.result === r} onChange={() => setForm(o => ({ ...o, result: r, failQty: r === FAIL_RESULT ? o.failQty : "" }))} className="h-4 w-4 accent-[#527da4]" />{r}
            </label>)}
          </div>
          {viewOnly && !hasResult && <div className="mt-2 text-[11px] font-semibold text-amber-700">No result entered.</div>}
        </div>

        {/* On Fail / rework required, capture an integer failed quantity (≤ produced quantity) and show the pass rate. */}
        {form.result === FAIL_RESULT && <div className="mt-3 rounded-lg border border-rose-200 bg-rose-50/40 p-3">
          <Field label={`Failed quantity (pairs)${producedQty != null ? ` · max ${producedQty}` : ""}`}>
            <input type="number" min="1" step="1" max={producedQty ?? undefined} disabled={viewOnly} className={inputClass} value={form.failQty}
              onChange={e => {
                let v = e.target.value.replace(/[^0-9]/g, "");
                if (producedQty != null && v !== "" && Number(v) > producedQty) v = String(producedQty);
                set("failQty", v);
              }} placeholder="e.g. 2" />
          </Field>
          {producedQty == null
            ? <div className="mt-2 text-[11px] font-semibold text-rose-600">Select a sample order above to load its produced quantity.</div>
            : form.failQty !== "" && passQty != null && passPct != null && <div className="mt-3 text-center">
                <span className={`inline-block rounded-lg px-4 py-2 text-[24px] font-extrabold shadow-sm ring-1 ${passQty === producedQty ? "bg-[#39ff14] text-[#0a3d0a] ring-green-500" : "bg-red-100 text-red-700 ring-red-400"}`}>
                  {producedQty}/{passQty} - {passPct}% pass
                </span>
              </div>}
        </div>}

        <div className="mt-3"><Field label="Test observations"><textarea rows={3} disabled={viewOnly} className={inputClass} value={form.observations} onChange={e => set("observations", e.target.value)} placeholder="Record measured values, acceptance limits and defects" /></Field></div>

        <div className="mt-4 flex flex-wrap gap-2">
          {!viewOnly && <Button variant="primary" type="submit" disabled={busy}><ClipboardCheck size={14} className="mr-1.5 inline" />{busy ? "Saving…" : form.id ? "Save as new revision" : "Record QC result"}</Button>}
          {(form.id || viewOnly) && <Button onClick={newResult}>{viewOnly ? "Close view" : "Cancel edit"}</Button>}
        </div>
      </form>
    </Card>

    <Card title="Recorded QC results">
      <div className="mb-4 flex flex-wrap gap-2">
        <input value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} placeholder="Search by sample, standard or result..." className="min-w-48 flex-1 rounded-lg border border-[#dce4ec] px-3 py-2 text-xs outline-none" />
      </div>
      {loading ? <div className="py-10 text-center text-xs text-[#718096]">Loading QC results…</div>
      : results.length === 0 ? <div className="py-12 text-center text-xs text-[#718096]">No QC results yet. Record one using the form above.</div>
      : <div className="overflow-x-auto rounded-lg border border-[#e1e8ef]"><table className="w-full min-w-[1080px] text-left text-xs">
          <thead className="bg-[#f8fafc] text-[9px] font-bold uppercase tracking-wide text-[#718096]"><tr><th className="px-4 py-3">Sample order</th><th className="px-4 py-3">QC rev</th><th className="px-4 py-3">Customer</th><th className="px-4 py-3">Style · NPD</th><th className="px-4 py-3">Qty</th><th className="px-4 py-3">Size</th><th className="px-4 py-3">Test standard</th><th className="px-4 py-3">Observations</th><th className="px-4 py-3">Result</th><th className="px-4 py-3 text-right">Actions</th></tr></thead>
          <tbody>{results.map(r => <tr key={r.id} className={`border-t border-[#edf1f5] hover:bg-[#fafcff] ${r.id === form.id ? "bg-[#f4f8fc]" : ""}`}>
            <td className="px-4 py-3 font-semibold text-[#243447]">{r.sampleOrder || r.sampleReference}{r.sampleRevision ? <span className="ml-1 font-normal text-[#8795a5]">Rev {r.sampleRevision}</span> : null}</td>
            <td className="px-4 py-3 text-[#34465a]">{r.revision}</td>
            <td className="px-4 py-3 text-[#34465a]">{r.customer || "—"}</td>
            <td className="px-4 py-3 text-[#34465a]">{r.styleNumber ? `${r.styleNumber} · ${r.npdRequestId}` : "—"}</td>
            <td className="px-4 py-3 text-[#34465a]">{r.producedQty ?? "—"}</td>
            <td className="px-4 py-3 text-[#34465a]">{r.size || "—"}</td>
            <td className="px-4 py-3 text-[#34465a]">{r.testStandard || "—"}</td>
            <td className="max-w-[200px] truncate px-4 py-3 text-[#718096]">{r.observations || "—"}</td>
            <td className="px-4 py-3"><select value={r.result} onChange={e => void changeResult(r, e.target.value)} className={`cursor-pointer rounded-full border-0 px-2.5 py-1 text-[10px] font-bold outline-none ${tone(r.result) === "green" ? "bg-emerald-50 text-emerald-700" : tone(r.result) === "red" ? "bg-rose-50 text-rose-700" : "bg-amber-50 text-amber-700"}`}>{RESULTS.map(s => <option key={s} value={s}>{s}</option>)}</select></td>
            <td className="px-4 py-2 text-right"><div className="inline-flex gap-1">
              <button onClick={() => openResult(r)} className="rounded-md border border-[#d7e1ec] px-2.5 py-1.5 text-[11px] font-semibold text-[#527da4] hover:bg-blue-50">Open</button>
              <button onClick={() => void removeResult(r)} title="Delete" className="rounded-md border border-[#d7e1ec] p-1.5 text-[#718096] hover:bg-rose-50 hover:text-rose-600"><Trash2 size={13} /></button></div></td>
          </tr>)}</tbody>
        </table></div>}
      <Pager page={page} pageSize={pageSize} total={total} count={results.length} totalPages={totalPages} onPage={setPage} onPageSize={n => { setPageSize(n); setPage(1); }} />
    </Card>
  </div>;
}
