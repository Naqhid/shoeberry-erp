import { useCallback, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { ImagePlus, Lock } from "lucide-react";
import { Badge, Button, Card } from "../components/PageUI";
import { Pager } from "../components/Pager";
import { useToast } from "../components/ToastProvider";
import SearchSelect from "../components/SearchSelect";
import { authFetch, useAuth } from "../auth/AuthContext";
import { defaultApprovalChain } from "../approvalChain";
import type { ApprovalStep } from "../approvalChain";

type Tone = "green" | "amber" | "red" | "blue" | "gray";
type StyleOpt = { id: number; styleNumber: string; styleName: string; brand?: string };
type Pack = {
  id: number; styleId: number; customer: string; styleNumber: string; styleName: string; revision: number;
  techSpecId: number | null; techSpecRevision: number | null; preparedBy: string; revisionNotes: string; status: string;
  pdfName: string | null; pdfSize: number; pdfUrl: string | null; approvals: ApprovalStep[]; approvalComment: string;
  releasedAt: string | null; releasedBy: string | null; updatedAt?: string;
};
type PackForm = Omit<Pack, "id" | "styleId" | "styleNumber" | "styleName" | "techSpecId" | "approvalComment" | "updatedAt"> & { id: number | null; styleId: number | null };
type Content = { key: string; label: string; ready: boolean; detail: string };

const API = "/api/tech-packs";
const EDITABLE = ["Draft", "Changes Required"];
const PACK_STATUSES = ["Draft", "Submitted", "Pending Approval", "Changes Required", "Approved", "Released"];
const MAX_PDF = 15 * 1024 * 1024;
const inputClass = "w-full rounded-lg border border-[#ccd6e0] bg-white px-3 py-2.5 text-[12px] text-[#243447] outline-none transition placeholder:text-[#8a97a5] focus:border-[#527da4] focus:ring-2 focus:ring-[#e4edf6] disabled:cursor-not-allowed disabled:bg-[#f4f7fa] disabled:text-[#718096]";
const labelClass = "mb-1.5 block text-[11px] font-semibold text-[#526274]";

const pad = (n: number) => String(n).padStart(2, "0");
const toneOf = (s: string): Tone =>
  s === "Approved" || s === "Released" ? "green" : s === "Changes Required" ? "red" : s === "Submitted" || s === "Pending Approval" ? "amber" : "blue";
const fmtDate = (v?: string | null) => { if (!v) return "—"; const d = new Date(v); return isNaN(d.getTime()) ? "—" : d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }); };
const fmtSize = (n: number) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
const rowsOf = <T,>(d: unknown): T[] => Array.isArray(d) ? (d as T[]) : d && typeof d === "object" && Array.isArray((d as { data?: unknown }).data) ? (d as { data: T[] }).data : [];
const blankForm = (preparedBy: string): PackForm => ({
  id: null, styleId: null, customer: "", revision: 1, preparedBy, revisionNotes: "", status: "Draft", techSpecRevision: null,
  pdfName: null, pdfSize: 0, pdfUrl: null, approvals: [], releasedAt: null, releasedBy: null,
});

function Field({ name, children }: { name: string; children: ReactNode }) {
  return <label className="block min-w-0"><span className={labelClass}>{name}</span>{children}</label>;
}

export default function TechPackPage() {
  const toast = useToast();
  const navigate = useNavigate();
  const { user } = useAuth();
  const me = user?.employeeName || "";
  const [form, setForm] = useState<PackForm>(() => blankForm(me));
  const [revisions, setRevisions] = useState<Pack[]>([]);
  const [styles, setStyles] = useState<StyleOpt[]>([]);
  const [contents, setContents] = useState<Content[]>([]);
  const [cover, setCover] = useState<string | null>(null);
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [fileKey, setFileKey] = useState(0);
  const [busy, setBusy] = useState(false);

  // Saved tech packs (server-side paginated)
  const [packs, setPacks] = useState<Pack[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(5);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  const locked = form.id !== null && !EDITABLE.includes(form.status);
  const style = styles.find(s => s.id === form.styleId);
  const set = <K extends keyof PackForm>(key: K, value: PackForm[K]) => setForm(old => ({ ...old, [key]: value }));

  const [customers, setCustomers] = useState<string[]>([]);
  useEffect(() => {
    fetch("/api/styles?page=1&limit=500").then(r => (r.ok ? r.json() : Promise.reject())).then(d => setStyles(rowsOf<StyleOpt>(d))).catch(() => setStyles([]));
    // Customers come from the Customer / Brand master.
    fetch("/api/masters/plm_customer_brand?page=1&limit=100&sort=id&direction=asc").then(r => (r.ok ? r.json() : Promise.reject()))
      .then(d => setCustomers(rowsOf<Record<string, unknown>>(d).filter(r => (r.status ?? "Active") === "Active").map(r => String(r.name ?? r.code ?? "")).filter(Boolean)))
      .catch(() => setCustomers([]));
  }, []);

  // Pack contents and the cover visual are worked out from the data that exists for the selected style.
  useEffect(() => {
    if (!form.styleId) { setContents([]); setCover(null); return; }
    let live = true;
    fetch(`${API}/readiness?styleId=${form.styleId}`).then(r => (r.ok ? r.json() : Promise.reject()))
      .then(d => { if (live) setContents(d.items || []); }).catch(() => { if (live) setContents([]); });
    fetch(`/api/styles/${form.styleId}`).then(r => (r.ok ? r.json() : null))
      .then(d => { if (live) setCover((d?.colourways || []).find((c: { url?: string | null }) => c.url)?.url || null); })
      .catch(() => { if (live) setCover(null); });
    return () => { live = false; };
  }, [form.styleId]);

  const loadList = useCallback(() => {
    setLoading(true);
    fetch(`${API}?page=${page}&limit=${pageSize}`)
      .then(r => (r.ok ? r.json() : Promise.reject(new Error(`Could not load tech packs (${r.status})`))))
      .then(d => { setPacks(rowsOf<Pack>(d)); setTotalPages(d.pagination?.totalPages || 1); setTotal(d.pagination?.total ?? 0); })
      .catch((e: Error) => { setPacks([]); setTotalPages(1); setTotal(0); toast(e.message, "error"); })
      .finally(() => setLoading(false));
  }, [page, pageSize, toast]);
  useEffect(() => { loadList(); }, [loadList]);

  const refreshList = () => { if (page === 1) loadList(); else setPage(1); };
  const fetchRevisions = (styleId: number): Promise<Pack[]> =>
    fetch(`${API}?styleId=${styleId}`).then(r => (r.ok ? r.json() : [])).then(d => rowsOf<Pack>(d)).catch(() => []);

  function applyPack(p: Pack) {
    setForm({
      id: p.id, styleId: p.styleId, customer: p.customer || "", revision: p.revision, preparedBy: p.preparedBy, revisionNotes: p.revisionNotes, status: p.status,
      techSpecRevision: p.techSpecRevision, pdfName: p.pdfName, pdfSize: p.pdfSize, pdfUrl: p.pdfUrl, approvals: p.approvals || [],
      releasedAt: p.releasedAt, releasedBy: p.releasedBy,
    });
    setPdfFile(null); setFileKey(k => k + 1);
  }

  // Choosing a style loads its latest pack revision, or starts Revision 01.
  async function selectStyle(value: string) {
    const s = styles.find(x => String(x.id) === value);
    setPdfFile(null); setFileKey(k => k + 1);
    if (!s) { setForm(blankForm(me)); setRevisions([]); return; }
    const revs = await fetchRevisions(s.id);
    setRevisions(revs);
    if (revs.length) applyPack(revs[0]);
    else setForm({ ...blankForm(me), styleId: s.id, customer: s.brand || "" });
  }

  async function openPack(p: Pack) {
    setRevisions(await fetchRevisions(p.styleId));
    applyPack(p);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function newPack() { setForm(blankForm(me)); setRevisions([]); setPdfFile(null); setFileKey(k => k + 1); window.scrollTo({ top: 0, behavior: "smooth" }); }

  function pickPdf(file: File | undefined) {
    if (!file) { setPdfFile(null); return; }
    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) { toast("Only PDF files can be uploaded.", "error"); setFileKey(k => k + 1); setPdfFile(null); return; }
    if (file.size > MAX_PDF) { toast("The PDF must be 15 MB or smaller.", "error"); setFileKey(k => k + 1); setPdfFile(null); return; }
    setPdfFile(file);
  }

  async function persist(): Promise<Pack> {
    if (!form.styleId) throw new Error("Select a style number first.");
    const data = new FormData();
    data.append("styleId", String(form.styleId));
    data.append("customer", form.customer);
    data.append("preparedBy", form.preparedBy);
    data.append("revisionNotes", form.revisionNotes);
    if (pdfFile) data.append("pdf", pdfFile);
    const r = await fetch(form.id ? `${API}/${form.id}` : API, { method: form.id ? "PUT" : "POST", body: data });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || `Save failed (${r.status})`);
    return d as Pack;
  }

  async function saveDraft() {
    setBusy(true);
    try {
      const saved = await persist();
      applyPack(saved); setRevisions(await fetchRevisions(saved.styleId)); refreshList();
      toast(`Revision ${pad(saved.revision)} saved as draft.`);
    } catch (e) { toast(e instanceof Error ? e.message : "Could not save.", "error"); }
    finally { setBusy(false); }
  }

  async function submitForApproval() {
    if (!form.pdfName && !pdfFile) { toast("Upload the tech pack PDF before submitting for approval.", "error"); return; }
    const pending = contents.filter(c => !c.ready).length;
    if (pending && !window.confirm(`${pending} pack content item${pending === 1 ? " is" : "s are"} still pending. Submit for approval anyway?`)) return;
    setBusy(true);
    try {
      const saved = await persist();
      const r = await fetch(`${API}/${saved.id}/submit`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ approvals: defaultApprovalChain() }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || `Submit failed (${r.status})`);
      applyPack(d as Pack); setRevisions(await fetchRevisions((d as Pack).styleId)); refreshList();
      toast(`Revision ${pad((d as Pack).revision)} submitted for approval.`);
    } catch (e) { toast(e instanceof Error ? e.message : "Could not submit.", "error"); }
    finally { setBusy(false); }
  }

  async function release() {
    if (!form.id) return;
    if (!window.confirm(`Release Revision ${pad(form.revision)} of ${style?.styleNumber || "this style"}? Released tech packs are final.`)) return;
    setBusy(true);
    try {
      const r = await authFetch(`${API}/${form.id}/release`, { method: "POST" });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || `Release failed (${r.status})`);
      applyPack(d as Pack); setRevisions(await fetchRevisions((d as Pack).styleId)); refreshList();
      toast(`Revision ${pad((d as Pack).revision)} released.`);
    } catch (e) { toast(e instanceof Error ? e.message : "Could not release.", "error"); }
    finally { setBusy(false); }
  }

  async function newRevision() {
    if (!form.id) return;
    setBusy(true);
    try {
      const r = await fetch(`${API}/${form.id}/revisions`, { method: "POST" });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || `Could not create revision (${r.status})`);
      applyPack(d as Pack); setRevisions(await fetchRevisions((d as Pack).styleId)); refreshList();
      toast(`Revision ${pad((d as Pack).revision)} created as a draft.`);
    } catch (e) { toast(e instanceof Error ? e.message : "Could not create revision.", "error"); }
    finally { setBusy(false); }
  }

  async function changeStatus(status: string) {
    if (!form.id || status === form.status) return;
    setBusy(true);
    try {
      const r = await fetch(`${API}/${form.id}/status`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || `Status update failed (${r.status})`);
      applyPack(d as Pack); setRevisions(await fetchRevisions((d as Pack).styleId)); refreshList();
      toast(`Status set to ${status}.`);
    } catch (e) { toast(e instanceof Error ? e.message : "Could not update status.", "error"); }
    finally { setBusy(false); }
  }

  // Status change straight from the saved tech packs table.
  async function changeRowStatus(p: Pack, status: string) {
    if (status === p.status) return;
    try {
      const r = await fetch(`${API}/${p.id}/status`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || `Status update failed (${r.status})`);
      setPacks(old => old.map(x => (x.id === p.id ? (d as Pack) : x)));
      if (form.id === p.id) { applyPack(d as Pack); setRevisions(await fetchRevisions(p.styleId)); }
      toast(`${p.styleNumber} revision ${pad(p.revision)} set to ${status}.`);
    } catch (e) { toast(e instanceof Error ? e.message : "Could not update status.", "error"); }
  }

  const statusPill = (s: string) => {
    const t = toneOf(s);
    return t === "green" ? "bg-emerald-50 text-emerald-700" : t === "red" ? "bg-rose-50 text-rose-700" : t === "amber" ? "bg-amber-50 text-amber-700" : "bg-blue-50 text-blue-700";
  };

  function preview() {
    if (pdfFile) { window.open(URL.createObjectURL(pdfFile), "_blank"); return; }
    if (form.pdfUrl) { window.open(form.pdfUrl, "_blank"); return; }
    toast("Upload a tech pack PDF first.", "error");
  }

  const showStatusPanel = form.approvals.length > 0 || Boolean(form.releasedAt);

  return <div className="space-y-5 text-[#243447]">
    <div className="flex items-center justify-between gap-3">
      <div className="text-[11px] text-[#718096]">{form.id ? <>Editing saved tech pack · <span className="font-semibold text-[#527da4]">Revision {pad(form.revision)}</span></> : "New tech pack (unsaved)"}</div>
      <Button variant="primary" onClick={newPack}>＋ New Tech Pack</Button>
    </div>

    {locked && <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-[11px] text-amber-800">
      <span className="inline-flex items-center gap-2"><Lock size={13} />Revision {pad(form.revision)} is {form.status} and locked. {form.status === "Approved" || form.status === "Released" ? "Create a new revision to make changes." : "It can be edited again only if an approver returns it."}</span>
      {(form.status === "Approved" || form.status === "Released") && <Button variant="primary" onClick={() => void newRevision()} disabled={busy}>Create new revision</Button>}
    </div>}

    <div className="grid items-start gap-4 xl:grid-cols-2">
      <Card title="Tech pack overview" action={form.id ? <Badge tone={toneOf(form.status)}>{form.status}</Badge> : undefined}>
        <div className="flex h-[170px] flex-col items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br from-[#dbe3eb] to-[#f8fafc] p-3 text-center">
          {cover ? <img loading="lazy" decoding="async" src={cover} alt="Style visual" className="h-[115px] max-w-full object-contain" /> : <ImagePlus size={40} className="text-[#9db0c3]" />}
          <div className="mt-2 text-[12px] font-bold text-[#344d65]">Footwear technical pack visual</div>
          <div className="text-[10px] text-[#718096]">{cover ? "From the style's colourway library" : form.styleId ? "No colourway image for this style yet" : "Select a style to load its visual"}</div>
        </div>

        <div className="mt-3 grid gap-x-3 gap-y-3 sm:grid-cols-2">
          <Field name="Style number">
            <select className={inputClass} value={form.styleId ?? ""} onChange={e => void selectStyle(e.target.value)}>
              <option value="">{styles.length ? "Select style" : "No styles saved yet"}</option>
              {styles.map(s => <option key={s.id} value={s.id}>{s.styleNumber} · {s.styleName}</option>)}
            </select>
          </Field>
          <Field name="Revision">
            <select className={inputClass} disabled={!form.styleId} value={form.id ?? "new"} onChange={e => { const r = revisions.find(x => String(x.id) === e.target.value); if (r) applyPack(r); }}>
              {!form.styleId && <option value="new">Select a style first</option>}
              {form.styleId && form.id === null && <option value="new">{pad(form.revision)} · New draft</option>}
              {revisions.map(r => <option key={r.id} value={r.id}>{pad(r.revision)} · {r.status}</option>)}
            </select>
          </Field>
          <Field name="Pack status">
            <select className={inputClass} disabled={!form.id} value={form.status} onChange={e => void changeStatus(e.target.value)}>
              {PACK_STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </Field>
          <Field name="Customer">
            <SearchSelect className={inputClass} master="Customer / Brand" disabled={locked} value={form.customer} onChange={v => set("customer", v)} options={customers} placeholder={customers.length ? "Select customer" : "No customers in master data"} />
          </Field>
          <Field name="Prepared by">
            <input className={inputClass} disabled={locked} value={form.preparedBy} onChange={e => set("preparedBy", e.target.value)} placeholder="Name of the preparer" />
          </Field>
          <div className="sm:col-span-2">
            <Field name="Revision notes">
              <textarea rows={3} className={inputClass} disabled={locked} value={form.revisionNotes} onChange={e => set("revisionNotes", e.target.value)} placeholder="Describe changes from previous revision" />
            </Field>
          </div>
          <div className="sm:col-span-2">
            <Field name="Upload tech pack PDF">
              <input key={fileKey} type="file" accept="application/pdf,.pdf" disabled={locked} onChange={e => pickPdf(e.target.files?.[0])} className={`${inputClass} cursor-pointer p-1.5`} />
            </Field>
            <p className="mt-1.5 text-[10px] text-[#718096]">PDF only · Select the technical pack PDF for this revision.</p>
            {form.pdfName && !pdfFile && <p className="mt-1 text-[11px] text-[#34465a]">Saved PDF: <span className="font-semibold">{form.pdfName}</span> ({fmtSize(form.pdfSize)})</p>}
            {pdfFile && <p className="mt-1 text-[11px] text-[#34465a]">Ready to upload: <span className="font-semibold">{pdfFile.name}</span> ({fmtSize(pdfFile.size)}). Save the draft to store it.</p>}
          </div>
          {form.id && <p className="text-[11px] text-[#718096] sm:col-span-2">Built against: {form.techSpecRevision ? <span className="font-semibold text-[#34465a]">Tech Specification Revision {pad(form.techSpecRevision)}</span> : "no approved tech specification yet"}</p>}
        </div>
      </Card>

      {showStatusPanel && <Card title="Approval & release">
        {form.approvals.length > 0 && <div className="flex flex-wrap gap-2">
          {form.approvals.map((a, i) => <span key={i} className={`rounded-lg border px-2.5 py-1.5 text-[11px] ${a.status === "Approved" ? "border-emerald-200 bg-emerald-50 text-emerald-700" : a.status === "Changes Required" ? "border-rose-200 bg-rose-50 text-rose-700" : "border-[#dce4ec] bg-[#f8fafc] text-[#526274]"}`}>
            <b>{a.role}</b>{a.approver && a.approver !== "—" ? ` · ${a.approver}` : ""} · {a.status}</span>)}
        </div>}
        {form.releasedAt && <p className="mt-3 text-[12px] text-[#24734e]">Released by <b>{form.releasedBy || "—"}</b> on {fmtDate(form.releasedAt)}.</p>}
        <button type="button" onClick={() => navigate("/approvals-and-release")} className="mt-3 text-[11px] font-bold text-[#527da4] hover:underline">Go to Approvals &amp; Release →</button>
      </Card>}
    </div>

    <Card title="Pack contents">
      {!form.styleId ? <div className="py-6 text-center text-xs text-[#718096]">Select a style to see what is ready for its tech pack.</div>
      : contents.length === 0 ? <div className="py-6 text-center text-xs text-[#718096]">Loading pack contents…</div>
      : <div className="divide-y divide-[#edf1f5]">
          {contents.map((c, i) => <div key={c.key} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
            <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[#e8edf2] text-[10px] font-bold text-[#526d86]">{pad(i + 1)}</span>
            <div className="min-w-0 flex-1"><div className="text-[12px] text-[#243447]">{c.label}</div><div className="mt-0.5 truncate text-[10px] text-[#8a98a9]">{c.detail}</div></div>
            <Badge tone={c.ready ? "gray" : "amber"}>{c.ready ? "Ready" : "Pending"}</Badge>
          </div>)}
        </div>}
    </Card>

    <Card title="Actions">
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => void saveDraft()} disabled={busy || locked}>Save draft</Button>
        <Button onClick={preview}>Preview pack</Button>
        <Button variant="primary" onClick={() => void submitForApproval()} disabled={busy || locked}>Submit for approval</Button>
        <Button onClick={() => void release()} disabled={busy || form.status !== "Approved"}>Release approved tech pack</Button>
      </div>
    </Card>

    <Card title="Saved tech packs">
      {loading ? <div className="py-8 text-center text-xs text-[#718096]">Loading tech packs…</div>
      : packs.length === 0 ? <div className="py-8 text-center text-xs text-[#718096]">No tech packs saved yet. Select a style, upload its PDF and save a draft.</div>
      : <>
          <div className="overflow-x-auto rounded-lg border border-[#e1e8ef]"><table className="w-full min-w-[760px] text-left text-xs">
            <thead className="bg-[#f8fafc] text-[9px] font-bold uppercase tracking-wide text-[#718096]"><tr><th className="px-4 py-3">Style</th><th className="px-4 py-3">Customer</th><th className="px-4 py-3">Revision</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Prepared by</th><th className="px-4 py-3">Updated</th><th className="px-4 py-3 text-right">Open</th></tr></thead>
            <tbody>{packs.map(p => <tr key={p.id} className={`border-t border-[#edf1f5] hover:bg-[#fafcff] ${p.id === form.id ? "bg-[#f4f8fc]" : ""}`}>
              <td className="px-4 py-3 font-semibold text-[#243447]">{p.styleNumber} · {p.styleName}</td>
              <td className="px-4 py-3 text-[#34465a]">{p.customer || "—"}</td>
              <td className="px-4 py-3 text-[#34465a]">{pad(p.revision)}</td>
              <td className="px-4 py-3"><select value={p.status} onChange={e => void changeRowStatus(p, e.target.value)} aria-label={`Status for ${p.styleNumber} revision ${pad(p.revision)}`}
                className={`cursor-pointer rounded-full border-0 px-2.5 py-1 text-[10px] font-bold outline-none ${statusPill(p.status)}`}>
                {PACK_STATUSES.map(s => <option key={s} value={s}>{s}</option>)}</select></td>
              <td className="px-4 py-3 text-[#34465a]">{p.preparedBy || "—"}</td>
              <td className="px-4 py-3 text-[#718096]">{fmtDate(p.updatedAt)}</td>
              <td className="px-4 py-2 text-right"><button onClick={() => void openPack(p)} className="rounded-md border border-[#d7e1ec] px-2.5 py-1.5 text-[11px] font-semibold text-[#527da4] hover:bg-blue-50">Open</button></td>
            </tr>)}</tbody>
          </table></div>
          <Pager page={page} pageSize={pageSize} total={total} count={packs.length} totalPages={totalPages} onPage={setPage} onPageSize={n => { setPageSize(n); setPage(1); }} />
        </>}
    </Card>
  </div>;
}
