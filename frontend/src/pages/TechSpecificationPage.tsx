import { useCallback, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { Lock, Save } from "lucide-react";
import { Badge, Button, Card } from "../components/PageUI";
import { Pager } from "../components/Pager";
import { useToast } from "../components/ToastProvider";
import { defaultApprovalChain } from "../approvalChain";
import type { ApprovalStep } from "../approvalChain";

type Tone = "green" | "amber" | "red" | "blue" | "gray";
type StyleOpt = { id: number; styleNumber: string; styleName: string; lastFitReference: string; sizeRange: string; construction: string };
type Spec = {
  id: number; styleId: number; styleNumber: string; styleName: string; revision: number;
  lastModelCode: string; sizeRange: string; upperMaterial: string; soleConstruction: string;
  checklist: Record<string, boolean>; engineeringNotes: string; status: string; approvalComment: string;
  approvals: ApprovalStep[]; updatedAt?: string;
};
type SpecForm = Omit<Spec, "id" | "styleId" | "styleNumber" | "styleName" | "updatedAt"> & { id: number | null; styleId: number | null };

const API = "/api/tech-specifications";
// Checklist items are part of the form structure; selections are stored as JSON keyed by `key`.
const CHECKLIST: { key: string; label: string }[] = [
  { key: "pattern", label: "Pattern / component details" },
  { key: "material", label: "Material thickness and colour" },
  { key: "last", label: "Last, fitting and grading" },
  { key: "construction", label: "Upper / sole construction" },
  { key: "logo", label: "Logo and artwork placement" },
  { key: "stitching", label: "Stitching and assembly details" },
  { key: "performance", label: "Performance and compliance requirements" },
  { key: "packaging", label: "Packaging and labelling" },
];
const EDITABLE = ["Draft", "Changes Required"];
const inputClass = "w-full rounded-lg border border-[#ccd6e0] bg-white px-3 py-2.5 text-[12px] text-[#243447] outline-none transition placeholder:text-[#8a97a5] focus:border-[#527da4] focus:ring-2 focus:ring-[#e4edf6] disabled:cursor-not-allowed disabled:bg-[#f4f7fa] disabled:text-[#718096]";
const labelClass = "mb-1.5 block text-[11px] font-semibold text-[#526274]";

const pad = (n: number) => String(n).padStart(2, "0");
const toneOf = (s: string): Tone =>
  s === "Approved" ? "green" : s === "Changes Required" ? "red" : s === "Submitted" || s === "Pending Approval" ? "amber" : "blue";
const fmtDate = (v?: string) => { if (!v) return "—"; const d = new Date(v); return isNaN(d.getTime()) ? "—" : d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }); };
const rowsOf = <T,>(d: unknown): T[] => Array.isArray(d) ? (d as T[]) : d && typeof d === "object" && Array.isArray((d as { data?: unknown }).data) ? (d as { data: T[] }).data : [];
const blankForm = (): SpecForm => ({
  id: null, styleId: null, revision: 1, lastModelCode: "", sizeRange: "", upperMaterial: "", soleConstruction: "",
  checklist: {}, engineeringNotes: "", status: "Draft", approvalComment: "", approvals: [],
});

function Field({ name, children }: { name: string; children: ReactNode }) {
  return <label className="block min-w-0"><span className={labelClass}>{name}</span>{children}</label>;
}

export default function TechSpecificationPage() {
  const toast = useToast();
  const navigate = useNavigate();
  const [form, setForm] = useState<SpecForm>(blankForm);
  const [revisions, setRevisions] = useState<Spec[]>([]);
  const [busy, setBusy] = useState(false);

  // Option sources
  const [styles, setStyles] = useState<StyleOpt[]>([]);
  const [sizeRanges, setSizeRanges] = useState<string[]>([]);
  const [constructions, setConstructions] = useState<string[]>([]);
  const [materials, setMaterials] = useState<string[]>([]);

  // Saved specifications (server-side paginated)
  const [specs, setSpecs] = useState<Spec[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(5);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  const locked = form.id !== null && !EDITABLE.includes(form.status);
  const set = <K extends keyof SpecForm>(key: K, value: SpecForm[K]) => setForm(old => ({ ...old, [key]: value }));

  useEffect(() => {
    fetch("/api/styles?page=1&limit=500").then(r => (r.ok ? r.json() : Promise.reject())).then(d => setStyles(rowsOf<StyleOpt>(d))).catch(() => setStyles([]));
    const master = (endpoint: string, pick: (r: Record<string, unknown>) => string, apply: (v: string[]) => void) =>
      fetch(`/api/masters/${endpoint}?page=1&limit=100&sort=id&direction=asc`).then(r => (r.ok ? r.json() : Promise.reject()))
        .then(d => apply(rowsOf<Record<string, unknown>>(d).filter(r => (r.status ?? "Active") === "Active").map(pick).filter(Boolean)))
        .catch(() => apply([]));
    void master("plm_size_ranges", r => String(r.code ?? r.sizing_system ?? ""), setSizeRanges);
    void master("plm_construction_processes", r => String(r.construction_type ?? r.code ?? ""), setConstructions);
    void master("plm_material_components", r => String(r.description ?? r.code ?? ""), setMaterials);
  }, []);

  const loadList = useCallback(() => {
    setLoading(true);
    fetch(`${API}?page=${page}&limit=${pageSize}`)
      .then(r => (r.ok ? r.json() : Promise.reject(new Error(`Could not load specifications (${r.status})`))))
      .then(d => { setSpecs(rowsOf<Spec>(d)); setTotalPages(d.pagination?.totalPages || 1); setTotal(d.pagination?.total ?? 0); })
      .catch((e: Error) => { setSpecs([]); setTotalPages(1); setTotal(0); toast(e.message, "error"); })
      .finally(() => setLoading(false));
  }, [page, pageSize, toast]);
  useEffect(() => { loadList(); }, [loadList]);

  const refreshList = () => { if (page === 1) loadList(); else setPage(1); };
  const fetchRevisions = (styleId: number): Promise<Spec[]> =>
    fetch(`${API}?styleId=${styleId}`).then(r => (r.ok ? r.json() : [])).then(d => rowsOf<Spec>(d)).catch(() => []);

  function applySpec(s: Spec) {
    setForm({
      id: s.id, styleId: s.styleId, revision: s.revision, lastModelCode: s.lastModelCode, sizeRange: s.sizeRange,
      upperMaterial: s.upperMaterial, soleConstruction: s.soleConstruction, checklist: s.checklist || {},
      engineeringNotes: s.engineeringNotes, status: s.status, approvalComment: s.approvalComment, approvals: s.approvals || [],
    });
  }

  // Choosing a style loads its latest revision, or starts Revision 01 pre-filled from the style record.
  async function selectStyle(value: string) {
    const s = styles.find(x => String(x.id) === value);
    if (!s) { setForm(blankForm()); setRevisions([]); return; }
    const revs = await fetchRevisions(s.id);
    setRevisions(revs);
    if (revs.length) applySpec(revs[0]);
    else setForm({ ...blankForm(), styleId: s.id, lastModelCode: s.lastFitReference, sizeRange: s.sizeRange, soleConstruction: s.construction });
  }

  async function openSpec(s: Spec) {
    setRevisions(await fetchRevisions(s.styleId));
    applySpec(s);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function newSpec() { setForm(blankForm()); setRevisions([]); window.scrollTo({ top: 0, behavior: "smooth" }); }

  async function persist(): Promise<Spec> {
    if (!form.styleId) throw new Error("Select a style number first.");
    const r = await fetch(form.id ? `${API}/${form.id}` : API, {
      method: form.id ? "PUT" : "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ styleId: form.styleId, lastModelCode: form.lastModelCode, sizeRange: form.sizeRange, upperMaterial: form.upperMaterial, soleConstruction: form.soleConstruction, checklist: form.checklist, engineeringNotes: form.engineeringNotes }),
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || `Save failed (${r.status})`);
    return d as Spec;
  }

  async function saveDraft() {
    setBusy(true);
    try {
      const saved = await persist();
      applySpec(saved); setRevisions(await fetchRevisions(saved.styleId)); refreshList();
      toast(`Revision ${pad(saved.revision)} saved as draft.`);
    } catch (e) { toast(e instanceof Error ? e.message : "Could not save.", "error"); }
    finally { setBusy(false); }
  }

  async function submitForApproval() {
    setBusy(true);
    try {
      const saved = await persist();
      const r = await fetch(`${API}/${saved.id}/submit`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ approvals: defaultApprovalChain() }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || `Submit failed (${r.status})`);
      applySpec(d as Spec); setRevisions(await fetchRevisions((d as Spec).styleId)); refreshList();
      toast(`Revision ${pad((d as Spec).revision)} submitted for approval.`);
    } catch (e) { toast(e instanceof Error ? e.message : "Could not submit.", "error"); }
    finally { setBusy(false); }
  }

  async function newRevision() {
    if (!form.id) return;
    setBusy(true);
    try {
      const r = await fetch(`${API}/${form.id}/revisions`, { method: "POST" });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || `Could not create revision (${r.status})`);
      applySpec(d as Spec); setRevisions(await fetchRevisions((d as Spec).styleId)); refreshList();
      toast(`Revision ${pad((d as Spec).revision)} created as a draft.`);
    } catch (e) { toast(e instanceof Error ? e.message : "Could not create revision.", "error"); }
    finally { setBusy(false); }
  }

  // Selects must keep showing a saved value even if it is no longer in the master list.
  const withCurrent = (options: string[], current: string) => (current && !options.includes(current) ? [current, ...options] : options);

  return <div className="space-y-5 text-[#243447]">
    <div className="flex items-center justify-between gap-3">
      <div className="text-[11px] text-[#718096]">{form.id ? <>Editing saved specification · <span className="font-semibold text-[#527da4]">Revision {pad(form.revision)}</span></> : "New specification (unsaved)"}</div>
      <Button variant="primary" onClick={newSpec}>＋ New Tech Specification</Button>
    </div>

    <Card title="Technical specification" action={<div className="flex items-center gap-2">{form.id && <Badge tone={toneOf(form.status)}>{form.status}</Badge>}<Badge tone="gray">Revision {pad(form.revision)}</Badge></div>}>
      {locked && <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-[11px] text-amber-800">
        <span className="inline-flex items-center gap-2"><Lock size={13} />Revision {pad(form.revision)} is {form.status} and locked. {form.status === "Approved" ? "Approved revisions are never overwritten; create a new revision to make changes." : "It can be edited again only if an approver returns it."}</span>
        {form.status === "Approved" && <Button variant="primary" onClick={() => void newRevision()} disabled={busy}>Create new revision</Button>}
      </div>}

      <div className="grid gap-x-4 gap-y-3 sm:grid-cols-2">
        <Field name="Style number">
          <select className={inputClass} value={form.styleId ?? ""} onChange={e => void selectStyle(e.target.value)}>
            <option value="">{styles.length ? "Select style" : "No styles saved yet"}</option>
            {styles.map(s => <option key={s.id} value={s.id}>{s.styleNumber} · {s.styleName}</option>)}
          </select>
        </Field>
        <Field name="Specification revision">
          <select className={inputClass} disabled={!form.styleId} value={form.id ?? "new"} onChange={e => { const r = revisions.find(x => String(x.id) === e.target.value); if (r) applySpec(r); }}>
            {!form.styleId && <option value="new">Select a style first</option>}
            {form.styleId && form.id === null && <option value="new">{pad(form.revision)} · New draft</option>}
            {revisions.map(r => <option key={r.id} value={r.id}>{pad(r.revision)} · {r.status}</option>)}
          </select>
        </Field>
        <Field name="Last / model code"><input className={inputClass} disabled={locked} value={form.lastModelCode} onChange={e => set("lastModelCode", e.target.value)} placeholder="e.g. LAST-UR-08" /></Field>
        <Field name="Size range">
          <select className={inputClass} disabled={locked} value={form.sizeRange} onChange={e => set("sizeRange", e.target.value)}>
            <option value="">{sizeRanges.length ? "Select size range" : "No size ranges in master data"}</option>
            {withCurrent(sizeRanges, form.sizeRange).map(v => <option key={v}>{v}</option>)}
          </select>
        </Field>
        <Field name="Upper material">
          <input className={inputClass} list="upper-material-options" disabled={locked} value={form.upperMaterial} onChange={e => set("upperMaterial", e.target.value)} placeholder="e.g. Engineered mesh" />
          <datalist id="upper-material-options">{materials.map(m => <option key={m} value={m} />)}</datalist>
        </Field>
        <Field name="Sole construction">
          <select className={inputClass} disabled={locked} value={form.soleConstruction} onChange={e => set("soleConstruction", e.target.value)}>
            <option value="">{constructions.length ? "Select construction" : "No constructions in master data"}</option>
            {withCurrent(constructions, form.soleConstruction).map(v => <option key={v}>{v}</option>)}
          </select>
        </Field>
      </div>

      <h4 className="mb-2 mt-5 text-[13px] font-bold text-[#243447]">Specification checklist</h4>
      <div className="divide-y divide-[#edf1f5]">
        {CHECKLIST.map(item => <label key={item.key} className={`flex items-center gap-3 py-2.5 text-[12px] text-[#34465a] ${locked ? "cursor-not-allowed opacity-70" : "cursor-pointer"}`}>
          <input type="checkbox" disabled={locked} checked={Boolean(form.checklist[item.key])} onChange={() => setForm(old => ({ ...old, checklist: { ...old.checklist, [item.key]: !old.checklist[item.key] } }))} className="h-4 w-4 rounded border-[#ccd6e0] accent-[#527da4]" />{item.label}
        </label>)}
      </div>

      <div className="mt-3"><Field name="Engineering notes"><textarea rows={3} className={inputClass} disabled={locked} value={form.engineeringNotes} onChange={e => set("engineeringNotes", e.target.value)} placeholder="Fit comments, tolerances and construction changes" /></Field></div>

      <div className="mt-4 flex flex-wrap gap-2">
        <Button variant="primary" onClick={() => void saveDraft()} disabled={busy || locked}><Save size={14} className="mr-1.5 inline" />{busy ? "Working…" : "Save draft"}</Button>
        <Button onClick={() => void submitForApproval()} disabled={busy || locked}>Submit for approval</Button>
      </div>
      <p className="mt-3 text-[11px] text-[#718096]">Approved revisions must not be silently overwritten. Every sample and tech pack should reference an exact specification revision.</p>

      {form.approvals.length > 0 && <div className="mt-4 rounded-lg bg-[#f4f7fa] p-3">
        <div className="mb-2 text-[11px] font-semibold text-[#526274]">Approval status</div>
        <div className="flex flex-wrap items-center gap-2">
          {form.approvals.map((a, i) => <span key={i} className={`rounded-lg border px-2.5 py-1.5 text-[11px] ${a.status === "Approved" ? "border-emerald-200 bg-emerald-50 text-emerald-700" : a.status === "Changes Required" ? "border-rose-200 bg-rose-50 text-rose-700" : "border-[#dce4ec] bg-white text-[#526274]"}`}>
            <b>{a.role}</b>{a.approver && a.approver !== "—" ? ` · ${a.approver}` : ""} · {a.status}</span>)}
          <button type="button" onClick={() => navigate("/approvals-and-release")} className="text-[11px] font-bold text-[#527da4] hover:underline">Go to Approvals &amp; Release →</button>
        </div>
      </div>}
    </Card>

    <Card title="Saved specifications">
      {loading ? <div className="py-8 text-center text-xs text-[#718096]">Loading specifications…</div>
      : specs.length === 0 ? <div className="py-8 text-center text-xs text-[#718096]">No specifications saved yet. Fill in the form above and save a draft.</div>
      : <>
          <div className="overflow-x-auto rounded-lg border border-[#e1e8ef]"><table className="w-full min-w-[560px] text-left text-xs">
            <thead className="bg-[#f8fafc] text-[9px] font-bold uppercase tracking-wide text-[#718096]"><tr><th className="px-4 py-3">Style</th><th className="px-4 py-3">Revision</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Updated</th><th className="px-4 py-3 text-right">Open</th></tr></thead>
            <tbody>{specs.map(s => <tr key={s.id} className={`border-t border-[#edf1f5] hover:bg-[#fafcff] ${s.id === form.id ? "bg-[#f4f8fc]" : ""}`}>
              <td className="px-4 py-3 font-semibold text-[#243447]">{s.styleNumber} · {s.styleName}</td>
              <td className="px-4 py-3 text-[#34465a]">{pad(s.revision)}</td>
              <td className="px-4 py-3"><Badge tone={toneOf(s.status)}>{s.status}</Badge></td>
              <td className="px-4 py-3 text-[#718096]">{fmtDate(s.updatedAt)}</td>
              <td className="px-4 py-2 text-right"><button onClick={() => void openSpec(s)} className="rounded-md border border-[#d7e1ec] px-2.5 py-1.5 text-[11px] font-semibold text-[#527da4] hover:bg-blue-50">Open</button></td>
            </tr>)}</tbody>
          </table></div>
          <Pager page={page} pageSize={pageSize} total={total} count={specs.length} totalPages={totalPages} onPage={setPage} onPageSize={n => { setPageSize(n); setPage(1); }} />
        </>}
    </Card>
  </div>;
}
