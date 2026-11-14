import { useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { ImagePlus, Plus, Save } from "lucide-react";
import { Badge, Button, Card } from "../components/PageUI";
import { useToast } from "../components/ToastProvider";
import SearchSelect from "../components/SearchSelect";
import { defaultApprovalChain } from "../approvalChain";
import type { ApprovalStep } from "../approvalChain";

type Tab = "Materials" | "Colour & Swatches" | "Requests";
type Tone = "green" | "amber" | "red" | "blue" | "gray";
type Material = {
  id: number; materialCode: string; description: string; category: string; uom: string; supplier: string;
  sampleRequirement: string; notes: string; status: string; url?: string | null;
  styleId?: number | null; colourwayId?: number | null; colourReference?: string;
};
type MaterialForm = Omit<Material, "id" | "url"> & { id: number | null };
type MaterialRequest = {
  id: number; requestCode: string; materialName: string; supplier: string; quantity: string; status: string; approvals: ApprovalStep[];
};
// A colourway sourced from Style & Colourways (feeds the Colour & Swatches selector/list).
type StyleColourway = {
  id: number; styleId: number; styleNumber: string; styleName: string;
  colourwayCode: string; colourwayName: string; colourReference: string; status: string; url?: string | null;
};

const TABS: Tab[] = ["Materials", "Colour & Swatches", "Requests"];
// No master table exists for material category, so this list is fixed (as in the mockup).
const CATEGORIES = ["Leather", "Textile", "Synthetic", "Sole component", "Accessory"];
const STATUSES = ["Pending", "Under Evaluation", "Approved", "Rejected"];
const PRIORITIES = ["Normal", "High", "Critical"];
const PAGE_SIZES = [5, 10, 20, 30, 50];

const inputClass = "w-full rounded-lg border border-[#ccd6e0] bg-white px-3 py-2.5 text-[12px] text-[#243447] outline-none transition placeholder:text-[#8a97a5] focus:border-[#527da4] focus:ring-2 focus:ring-[#e4edf6]";
const labelClass = "mb-1.5 block text-[11px] font-semibold text-[#526274]";
const TONE_CLASS: Record<Tone, string> = {
  green: "bg-emerald-50 text-emerald-700", amber: "bg-amber-50 text-amber-700", red: "bg-rose-50 text-rose-700",
  blue: "bg-blue-50 text-blue-700", gray: "bg-slate-100 text-slate-600",
};
const toneOf = (s: string): Tone =>
  s === "Approved" ? "green"
  : s === "Rejected" || s === "Changes Required" ? "red"
  : s === "Pending" || s === "Submitted" || s === "Pending Approval" ? "amber"
  : s === "Under Evaluation" || s === "In Progress" || s === "Draft" ? "blue" : "gray";

const genCode = (prefix: string) => `${prefix}-${String(Date.now()).slice(-5)}`;
const makeForm = (): MaterialForm => ({
  id: null, materialCode: genCode("MAT"), description: "", category: "", uom: "", supplier: "",
  sampleRequirement: "", notes: "", status: "Pending", styleId: null, colourwayId: null, colourReference: "",
});
const emptyRequest = { materialId: "", quantity: "", targetDate: "", priority: "Normal" };
const rowsOf = <T,>(d: unknown): T[] =>
  Array.isArray(d) ? (d as T[]) : d && typeof d === "object" && Array.isArray((d as { data?: unknown }).data) ? ((d as { data: T[] }).data) : [];

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="block min-w-0"><span className={labelClass}>{label}</span>{children}</label>;
}

function StatusSelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return <select value={value} onChange={e => onChange(e.target.value)} aria-label="Change status"
    className={`cursor-pointer rounded-full border-0 px-2.5 py-1 text-[10px] font-bold outline-none ${TONE_CLASS[toneOf(value)]}`}>
    {STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
  </select>;
}

type PagerProps = { page: number; pageSize: number; total: number; count: number; totalPages: number; onPage: (p: number) => void; onPageSize: (n: number) => void };
function Pager({ page, pageSize, total, count, totalPages, onPage, onPageSize }: PagerProps) {
  if (total <= 5 && pageSize === 5) return null; // nothing to paginate yet
  return <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
    <p className="text-[11px] text-[#718096]">Showing {count ? (page - 1) * pageSize + 1 : 0}–{(page - 1) * pageSize + count} of {total}</p>
    <div className="flex items-center gap-2">
      <label className="flex items-center gap-1.5 text-[11px] text-[#718096]">Rows
        <select value={pageSize} onChange={e => onPageSize(Number(e.target.value))} className="rounded-lg border border-[#dce4ec] px-2 py-1.5 text-[11px] outline-none">
          {PAGE_SIZES.map(n => <option key={n} value={n}>{n}</option>)}
        </select>
      </label>
      <button type="button" disabled={page <= 1} onClick={() => onPage(page - 1)} className="rounded-md border border-[#d7e1ec] px-2.5 py-1.5 text-[11px] disabled:opacity-40">Prev</button>
      <span className="text-[11px] text-[#718096]">Page {page} of {totalPages}</span>
      <button type="button" disabled={page >= totalPages} onClick={() => onPage(page + 1)} className="rounded-md border border-[#d7e1ec] px-2.5 py-1.5 text-[11px] disabled:opacity-40">Next</button>
    </div>
  </div>;
}

export default function SampleMaterialsPage() {
  const toast = useToast();
  const navigate = useNavigate();
  const [tab, setTab] = useState<Tab>("Materials");

  // Materials form
  const [form, setForm] = useState<MaterialForm>(makeForm);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const [uoms, setUoms] = useState<string[]>([]);
  const [suppliers, setSuppliers] = useState<string[]>([]);

  // Colourways sourced from Style & Colourways — for the colour selector + Colour & Swatches tab.
  const [colourways, setColourways] = useState<StyleColourway[]>([]);
  const [cwLoading, setCwLoading] = useState(true);

  // Colour & Swatches list (server-side paginated)
  const [materials, setMaterials] = useState<Material[]>([]);
  const [mLoading, setMLoading] = useState(true);
  const [mPage, setMPage] = useState(1);
  const [mPageSize, setMPageSize] = useState(5);
  const [mTotalPages, setMTotalPages] = useState(1);
  const [mTotal, setMTotal] = useState(0);

  // Requests list (server-side paginated)
  const [requests, setRequests] = useState<MaterialRequest[]>([]);
  const [rLoading, setRLoading] = useState(true);
  const [rPage, setRPage] = useState(1);
  const [rPageSize, setRPageSize] = useState(5);
  const [rTotalPages, setRTotalPages] = useState(1);
  const [rTotal, setRTotal] = useState(0);
  const [showReqForm, setShowReqForm] = useState(false);
  const [reqForm, setReqForm] = useState(emptyRequest);
  const [reqBusy, setReqBusy] = useState(false);
  const [allMaterials, setAllMaterials] = useState<Material[]>([]);

  const set = <K extends keyof MaterialForm>(key: K, value: MaterialForm[K]) => setForm(old => ({ ...old, [key]: value }));

  // UOM and supplier suggestions come from master data.
  useEffect(() => {
    const names = (endpoint: string, pick: (r: Record<string, unknown>) => string, apply: (v: string[]) => void) =>
      fetch(`/api/masters/${endpoint}?page=1&limit=100`).then(r => (r.ok ? r.json() : Promise.reject()))
        .then(d => apply(rowsOf<Record<string, unknown>>(d).map(pick).filter(Boolean)))
        .catch(() => apply([]));
    void names("plm_uom_master", r => String(r.description ?? r.code ?? ""), setUoms);
    void names("plm_supplier_master", r => String(r.name ?? r.code ?? ""), setSuppliers);
  }, []);

  // Colours & swatches come from what was added in Style & Colourways.
  const loadColourways = useCallback(() => {
    setCwLoading(true);
    fetch("/api/styles/colourways/all")
      .then(r => (r.ok ? r.json() : Promise.reject(new Error(`Could not load colourways (${r.status})`))))
      .then(d => setColourways(Array.isArray(d) ? d : []))
      .catch(() => setColourways([]))
      .finally(() => setCwLoading(false));
  }, []);
  useEffect(() => { loadColourways(); }, [loadColourways]);

  const loadMaterials = useCallback(() => {
    setMLoading(true);
    fetch(`/api/sample-materials?page=${mPage}&limit=${mPageSize}`)
      .then(r => (r.ok ? r.json() : Promise.reject(new Error(`Could not load materials (${r.status})`))))
      .then(d => { setMaterials(rowsOf<Material>(d)); setMTotalPages(d.pagination?.totalPages || 1); setMTotal(d.pagination?.total ?? 0); })
      .catch((e: Error) => { setMaterials([]); setMTotalPages(1); setMTotal(0); toast(e.message, "error"); })
      .finally(() => setMLoading(false));
  }, [mPage, mPageSize, toast]);

  const loadRequests = useCallback(() => {
    setRLoading(true);
    fetch(`/api/material-requests?page=${rPage}&limit=${rPageSize}`)
      .then(r => (r.ok ? r.json() : Promise.reject(new Error(`Could not load requests (${r.status})`))))
      .then(d => { setRequests(rowsOf<MaterialRequest>(d)); setRTotalPages(d.pagination?.totalPages || 1); setRTotal(d.pagination?.total ?? 0); })
      .catch((e: Error) => { setRequests([]); setRTotalPages(1); setRTotal(0); toast(e.message, "error"); })
      .finally(() => setRLoading(false));
  }, [rPage, rPageSize, toast]);

  useEffect(() => { loadMaterials(); }, [loadMaterials]);
  useEffect(() => { loadRequests(); }, [loadRequests]);

  function newMaterial() {
    if (preview?.startsWith("blob:")) URL.revokeObjectURL(preview);
    setForm(makeForm()); setImageFile(null); setPreview(null); setTab("Materials");
  }

  function openMaterial(m: Material) {
    if (preview?.startsWith("blob:")) URL.revokeObjectURL(preview);
    setForm({ id: m.id, materialCode: m.materialCode, description: m.description, category: m.category, uom: m.uom, supplier: m.supplier, sampleRequirement: m.sampleRequirement, notes: m.notes, status: m.status, styleId: m.styleId ?? null, colourwayId: m.colourwayId ?? null, colourReference: m.colourReference || "" });
    setImageFile(null); setPreview(m.url || null); setTab("Materials");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function pickFile(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/")) { toast("Only image files can be attached.", "error"); return; }
    if (preview?.startsWith("blob:")) URL.revokeObjectURL(preview);
    setPreview(URL.createObjectURL(file));
    setImageFile(file);
  }

  async function saveMaterial(e?: FormEvent) {
    e?.preventDefault();
    setBusy(true);
    try {
      const isEdit = Boolean(form.id);
      const data = new FormData();
      (["materialCode", "description", "category", "uom", "supplier", "sampleRequirement", "notes", "status"] as const).forEach(k => data.append(k, form[k]));
      data.append("styleId", form.styleId ? String(form.styleId) : "");
      data.append("colourwayId", form.colourwayId ? String(form.colourwayId) : "");
      data.append("colourReference", form.colourReference || "");
      if (imageFile) data.append("image", imageFile);
      const r = await fetch(isEdit ? `/api/sample-materials/${form.id}` : "/api/sample-materials", { method: isEdit ? "PUT" : "POST", body: data });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || `Save failed (${r.status})`);
      const saved: Material = await r.json();
      setForm(f => ({ ...f, id: saved.id, status: saved.status }));
      if (saved.url) { if (preview?.startsWith("blob:")) URL.revokeObjectURL(preview); setPreview(saved.url); }
      setImageFile(null);
      toast(isEdit ? "Material updated." : "Material saved.");
      loadMaterials();
    } catch (err) { toast(err instanceof Error ? err.message : "Could not save material.", "error"); }
    finally { setBusy(false); }
  }

  // Pick a colourway from Style & Colourways: copies its colour reference and shows its swatch.
  function pickColourway(colourwayId: string) {
    const cw = colourways.find(c => String(c.id) === colourwayId);
    setForm(old => ({
      ...old,
      styleId: cw ? cw.styleId : null,
      colourwayId: cw ? cw.id : null,
      colourReference: cw ? cw.colourReference : "",
    }));
    // Only preview the colourway swatch when the material has no image of its own.
    if (cw?.url && !imageFile) {
      if (preview?.startsWith("blob:")) URL.revokeObjectURL(preview);
      setPreview(cw.url);
    }
  }

  // Submit a saved material into the approval flow via a material request so it
  // surfaces on the Approvals & Release page (kind "Material").
  async function submitForApproval(m: Material) {
    try {
      const r = await fetch("/api/material-requests", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          requestCode: genCode("MR"), materialName: m.description, materialType: m.category || "Material",
          supplier: m.supplier, colourReference: m.colourReference || "", quantity: m.sampleRequirement || "",
          description: m.notes, status: "Submitted", approvals: defaultApprovalChain(),
        }),
      });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || `Submit failed (${r.status})`);
      toast(`${m.materialCode} submitted for approval.`);
      if (rPage === 1) loadRequests(); else setRPage(1);
    } catch (err) { toast(err instanceof Error ? err.message : "Could not submit for approval.", "error"); }
  }

  async function changeStatus(m: Material, status: string) {
    try {
      const r = await fetch(`/api/sample-materials/${m.id}/status`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status }) });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || "Status update failed");
      setMaterials(old => old.map(x => (x.id === m.id ? { ...x, status } : x)));
      if (form.id === m.id) set("status", status);
      toast(`${m.materialCode} marked ${status}.`);
    } catch (err) { toast(err instanceof Error ? err.message : "Could not update status.", "error"); }
  }

  function toggleRequestForm() {
    const next = !showReqForm;
    setShowReqForm(next);
    if (next) {
      fetch("/api/sample-materials?page=1&limit=100").then(r => (r.ok ? r.json() : Promise.reject()))
        .then(d => setAllMaterials(rowsOf<Material>(d))).catch(() => setAllMaterials([]));
    }
  }

  async function submitRequest(e: FormEvent) {
    e.preventDefault();
    const m = allMaterials.find(x => String(x.id) === reqForm.materialId);
    if (!m) { toast("Select a material for the request.", "error"); return; }
    setReqBusy(true);
    try {
      const r = await fetch("/api/material-requests", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          requestCode: genCode("MR"), materialName: m.description, materialType: m.category || "Material", supplier: m.supplier,
          quantity: reqForm.quantity, targetDate: reqForm.targetDate, priority: reqForm.priority, description: m.notes,
          status: "Submitted", approvals: defaultApprovalChain(),
        }),
      });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || `Request failed (${r.status})`);
      toast("Material request submitted for approval.");
      setShowReqForm(false); setReqForm(emptyRequest);
      if (rPage === 1) loadRequests(); else setRPage(1);
    } catch (err) { toast(err instanceof Error ? err.message : "Could not create request.", "error"); }
    finally { setReqBusy(false); }
  }

  return <div className="space-y-5 text-[#243447]">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="text-[11px] text-[#718096]">Material: <span className="font-semibold text-[#527da4]">{form.materialCode}</span>
        {form.id ? <> · <Badge tone={toneOf(form.status)}>{form.status}</Badge></> : <span className="ml-1 text-[#8795a5]">(unsaved)</span>}</div>
      <Button variant="primary" onClick={newMaterial}>＋ New Sample Materials</Button>
    </div>

    <Card title="Sample material development">
      <div className="mb-4 flex flex-wrap gap-2">
        {TABS.map(t => <button key={t} type="button" onClick={() => setTab(t)}
          className={`rounded-lg border px-3.5 py-2 text-[12px] font-semibold transition ${tab === t ? "border-[#142b45] bg-[#142b45] text-white" : "border-[#dce4ec] bg-white text-[#34465a] hover:bg-[#f8fafc]"}`}>{t}</button>)}
      </div>

      {tab === "Materials" && <form onSubmit={e => void saveMaterial(e)} className="space-y-4">
        <div className="grid gap-x-4 gap-y-3 sm:grid-cols-2">
          <Field label="Material / component code"><input className={inputClass} value={form.materialCode} onChange={e => set("materialCode", e.target.value)} required /></Field>
          <Field label="Material description"><input className={inputClass} value={form.description} onChange={e => set("description", e.target.value)} placeholder="e.g. Engineered mesh upper fabric" required /></Field>
          <Field label="Material category"><select className={inputClass} value={form.category} onChange={e => set("category", e.target.value)} required><option value="">Select category</option>{CATEGORIES.map(c => <option key={c}>{c}</option>)}</select></Field>
          <Field label="UOM"><SearchSelect className={inputClass} master="Unit of Measure" value={form.uom} onChange={v => set("uom", v)} options={uoms} placeholder={uoms.length ? "Select UOM" : "No UOM in master data"} /></Field>
          <Field label="Supplier / source">
            <SearchSelect className={inputClass} master="Supplier" value={form.supplier} onChange={v => set("supplier", v)} options={suppliers} placeholder="Select supplier" />
          </Field>
          <Field label="Sample requirement"><input className={inputClass} value={form.sampleRequirement} onChange={e => set("sampleRequirement", e.target.value)} placeholder="e.g. 5 metres" /></Field>
          <Field label="Colour / swatch (from Style & Colourways)">
            <select className={inputClass} value={form.colourwayId ? String(form.colourwayId) : ""} onChange={e => pickColourway(e.target.value)}>
              <option value="">{cwLoading ? "Loading colourways…" : colourways.length ? "Select a colourway" : "No colourways in Style & Colourways"}</option>
              {colourways.map(c => <option key={c.id} value={c.id}>{c.styleNumber} · {c.colourwayCode} · {c.colourwayName}{c.colourReference ? ` (${c.colourReference})` : ""}</option>)}
            </select>
          </Field>
          <Field label="Colour reference / Pantone"><input className={inputClass} value={form.colourReference || ""} onChange={e => set("colourReference", e.target.value)} placeholder="Auto-filled from the selected colourway" /></Field>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex min-h-[170px] flex-col items-center justify-center rounded-xl border border-dashed border-[#c6d2de] bg-[#f8fafc] p-3 text-center">
            {preview ? <img loading="lazy" decoding="async" src={preview} alt="Material swatch" className="h-[120px] w-full object-contain" /> : <ImagePlus size={38} className="text-[#9db0c3]" />}
            <div className="mt-2 text-[12px] font-bold text-[#344d65]">Actual material swatch</div>
            <div className="text-[10px] text-[#718096]">{preview ? (imageFile ? "New image — save to store it" : "Stored image") : "No image attached yet"}</div>
          </div>
        </div>

        <Field label="Development status / notes"><textarea rows={3} className={inputClass} value={form.notes} onChange={e => set("notes", e.target.value)} placeholder="Requested, under evaluation, lab dip pending, approved or rejected" /></Field>

        <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={e => { pickFile(e.target.files?.[0]); e.target.value = ""; }} />
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => fileRef.current?.click()}><ImagePlus size={14} className="mr-1.5 inline" />Attach material image</Button>
          <Button variant="primary" type="submit" disabled={busy}><Save size={14} className="mr-1.5 inline" />{busy ? "Saving…" : form.id ? "Update material" : "Save material"}</Button>
        </div>
      </form>}

      {tab === "Colour & Swatches" && <div>
        <div className="mb-3 flex items-center justify-between gap-2">
          <p className="text-[11px] text-[#718096]">Colours and swatches sourced from <span className="font-semibold text-[#527da4]">Style &amp; Colourways</span>.</p>
          <Button onClick={loadColourways}>Refresh</Button>
        </div>
        {cwLoading ? <div className="py-6 text-center text-xs text-[#718096]">Loading colourways…</div>
        : colourways.length === 0 ? <div className="py-6 text-xs text-[#718096]">No colourways yet. Add them in Style &amp; Colourways.</div>
        : <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {colourways.map(c => <div key={c.id} className="flex items-center gap-3 rounded-xl border border-[#e1e8ef] p-3">
              {c.url ? <img loading="lazy" decoding="async" src={c.url} alt={c.colourwayName} className="h-12 w-12 shrink-0 rounded-lg border border-[#dce4ec] object-cover" />
                : <div className="grid h-12 w-12 shrink-0 place-items-center rounded-lg border border-dashed border-[#c6d2de] bg-[#f8fafc] text-[9px] text-[#9db0c3]">No swatch</div>}
              <div className="min-w-0 flex-1">
                <div className="truncate text-[12px] font-bold text-[#243447]">{c.colourwayCode} · {c.colourwayName}</div>
                <div className="mt-0.5 truncate text-[11px] text-[#718096]">{c.styleNumber} · {c.colourReference || "No reference"}</div>
              </div>
              <Button onClick={() => { pickColourway(String(c.id)); setTab("Materials"); window.scrollTo({ top: 0, behavior: "smooth" }); }}>Use</Button>
            </div>)}
          </div>}
      </div>}

      {tab === "Requests" && <div>
        {rLoading ? <div className="py-6 text-center text-xs text-[#718096]">Loading requests…</div>
        : requests.length === 0 ? <div className="py-6 text-xs text-[#718096]">No material requests yet.</div>
        : requests.map(r => {
            const approved = r.approvals.filter(a => a.status === "Approved").length;
            return <div key={r.id} className="flex items-center gap-3 border-b border-[#edf1f5] py-3 last:border-0">
              <div className="min-w-0 flex-1">
                <div className="truncate text-[12px] font-bold text-[#243447]">{r.requestCode} · {r.materialName}</div>
                <div className="mt-0.5 text-[11px] text-[#718096]">{r.quantity || "—"} · {r.approvals.length ? `${approved} of ${r.approvals.length} approved` : "Not yet submitted"}</div>
              </div>
              <Badge tone={toneOf(r.status)}>{r.status}</Badge>
            </div>;
          })}
        <Pager page={rPage} pageSize={rPageSize} total={rTotal} count={requests.length} totalPages={rTotalPages} onPage={setRPage} onPageSize={n => { setRPageSize(n); setRPage(1); }} />

        {showReqForm && <form onSubmit={e => void submitRequest(e)} className="mt-4 rounded-xl border border-[#dce4ec] p-4">
          <div className="grid gap-x-4 gap-y-3 sm:grid-cols-2">
            <Field label="Material"><select className={inputClass} value={reqForm.materialId} onChange={e => setReqForm(p => ({ ...p, materialId: e.target.value }))} required>
              <option value="">{allMaterials.length ? "Select saved material" : "Save a material first (Materials tab)"}</option>
              {allMaterials.map(m => <option key={m.id} value={m.id}>{m.materialCode} · {m.description}</option>)}</select></Field>
            <Field label="Required quantity"><input className={inputClass} value={reqForm.quantity} onChange={e => setReqForm(p => ({ ...p, quantity: e.target.value }))} placeholder="e.g. 5 metres" required /></Field>
            <Field label="Target date"><input type="date" className={inputClass} value={reqForm.targetDate} onChange={e => setReqForm(p => ({ ...p, targetDate: e.target.value }))} /></Field>
            <Field label="Priority"><select className={inputClass} value={reqForm.priority} onChange={e => setReqForm(p => ({ ...p, priority: e.target.value }))}>{PRIORITIES.map(p => <option key={p}>{p}</option>)}</select></Field>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button variant="primary" type="submit" disabled={reqBusy || !allMaterials.length}>{reqBusy ? "Submitting…" : "Submit for approval"}</Button>
            <Button onClick={() => { setShowReqForm(false); setReqForm(emptyRequest); }}>Cancel</Button>
          </div>
        </form>}

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Button variant="primary" onClick={toggleRequestForm}><Plus size={14} className="mr-1 inline" /> Create material request</Button>
          <Button onClick={() => navigate("/approvals-and-release")}>Go to Approvals &amp; Release →</Button>
        </div>
      </div>}
    </Card>

    {/* Saved sample materials — shown at the bottom once materials are saved. */}
    <Card title="Saved sample materials">
      {mLoading ? <div className="py-6 text-center text-xs text-[#718096]">Loading materials…</div>
      : materials.length === 0 ? <div className="py-6 text-xs text-[#718096]">No materials saved yet. Add one in the Materials tab.</div>
      : <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] border-collapse text-left text-[12px]">
            <thead>
              <tr className="border-b border-[#dce4ec] bg-[#f8fafc] text-[11px] font-semibold uppercase tracking-wide text-[#526274]">
                {["Image", "Code", "Description", "Category", "UOM", "Supplier", "Colour ref", "Status", "Action"].map(h => <th key={h} className="px-3 py-2.5">{h}</th>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#edf1f5]">
              {materials.map(m => <tr key={m.id} className="hover:bg-[#f8fafc]">
                <td className="px-3 py-2.5">{m.url ? <img loading="lazy" decoding="async" src={m.url} alt="" className="h-10 w-10 rounded-lg border border-[#dce4ec] object-cover" />
                  : <div className="grid h-10 w-10 place-items-center rounded-lg border border-dashed border-[#c6d2de] bg-[#f8fafc] text-[9px] text-[#9db0c3]">—</div>}</td>
                <td className="px-3 py-2.5 font-semibold text-[#527da4]">{m.materialCode}</td>
                <td className="px-3 py-2.5 font-bold text-[#243447]">{m.description}</td>
                <td className="px-3 py-2.5">{m.category || "—"}</td>
                <td className="px-3 py-2.5">{m.uom || "—"}</td>
                <td className="px-3 py-2.5">{m.supplier || "—"}</td>
                <td className="px-3 py-2.5">{m.colourReference || "—"}</td>
                <td className="px-3 py-2.5"><Badge tone={toneOf(m.status)}>{m.status}</Badge></td>
                <td className="px-3 py-2.5"><button type="button" onClick={() => openMaterial(m)} className="rounded-md border border-[#d7e1ec] px-2.5 py-1.5 text-[11px] font-semibold text-[#527da4] hover:bg-blue-50">Open</button></td>
              </tr>)}
            </tbody>
          </table>
        </div>}
      <Pager page={mPage} pageSize={mPageSize} total={mTotal} count={materials.length} totalPages={mTotalPages} onPage={setMPage} onPageSize={n => { setMPageSize(n); setMPage(1); }} />
    </Card>
  </div>;
}
