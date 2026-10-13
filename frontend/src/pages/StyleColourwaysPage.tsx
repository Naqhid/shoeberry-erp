import { useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { ImagePlus, Plus, Save, Trash2, X } from "lucide-react";
import { Badge, Button, Card } from "../components/PageUI";
import { useToast } from "../components/ToastProvider";

type Option = { label: string; value: string };
type Colourway = { id?: number; colourwayCode: string; colourwayName: string; colourReference: string; status: string; url?: string | null; fileName?: string | null };
type StyleForm = {
  id: number | null; styleNumber: string; styleName: string; brand: string;
  lastFitReference: string; sizeRange: string; construction: string; styleNotes: string;
  attributes: Record<string, boolean>; status: string;
};

const STYLE_ATTRIBUTES = ["Last / size range", "Upper construction", "Sole construction", "Logo & branding placement", "Packaging requirement", "Customer reference images"];
const CONSTRUCTION_FALLBACK = ["Cemented", "Strobel", "Direct injection", "Vulcanised"];
const inputClass = "w-full rounded-lg border border-[#ccd6e0] bg-white px-3 py-2.5 text-[12px] text-[#243447] outline-none transition placeholder:text-[#8a97a5] focus:border-[#527da4] focus:ring-2 focus:ring-[#e4edf6]";
const labelClass = "mb-1.5 block text-[11px] font-semibold text-[#526274]";
const genStyleNumber = () => `FW-${String(Date.now()).slice(-5)}`;
const makeForm = (): StyleForm => ({ id: null, styleNumber: genStyleNumber(), styleName: "", brand: "", lastFitReference: "", sizeRange: "", construction: "", styleNotes: "", attributes: {}, status: "In Progress" });

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block min-w-0"><span className={labelClass}>{label}</span>{children}</label>;
}
function ShoeIllustration() {
  return <svg viewBox="0 0 250 130" className="h-[104px] w-full max-w-[230px]" role="img" aria-label="Colourway reference">
    <path d="M18 91 Q35 80 52 72 L86 46 Q99 40 112 55 L143 75 Q169 89 208 89 Q228 90 230 103 L227 112 L32 112 Q15 108 18 91Z" fill="#8299ad" stroke="#344d65" strokeWidth="3" />
    <path d="M83 53 L104 69 L135 83 M66 67 L88 79 M97 62 L119 78" stroke="#e9eef3" strokeWidth="4" fill="none" />
  </svg>;
}

export default function StyleColourwaysPage() {
  const toast = useToast();
  const [form, setForm] = useState<StyleForm>(makeForm);
  const [styles, setStyles] = useState<Array<{ id: number; styleNumber: string; styleName: string; brand: string; status: string }>>([]);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(5);
  const [totalPages, setTotalPages] = useState(1);
  const [totalStyles, setTotalStyles] = useState(0);
  const [colourways, setColourways] = useState<Colourway[]>([]);
  const [brands, setBrands] = useState<Option[]>([]);
  const [sizeRanges, setSizeRanges] = useState<Option[]>([]);
  const [constructions, setConstructions] = useState<Option[]>([]);
  const [busy, setBusy] = useState(false);
  const [showCwForm, setShowCwForm] = useState(false);
  const [cwForm, setCwForm] = useState<Colourway>({ colourwayCode: "", colourwayName: "", colourReference: "", status: "Pending" });
  const cwFileRef = useRef<HTMLInputElement>(null);
  const [cwFile, setCwFile] = useState<File | null>(null);

  const set = <K extends keyof StyleForm>(key: K, value: StyleForm[K]) => setForm(old => ({ ...old, [key]: value }));

  // Load option sources from master data (no hardcoded lists where a master exists).
  const loadOptions = useCallback(() => {
    const grab = (endpoint: string, map: (r: Record<string, unknown>) => string) =>
      fetch(`/api/masters/${endpoint}?page=1&limit=500`).then(r => (r.ok ? r.json() : Promise.reject()))
        .then(d => (Array.isArray(d) ? d : Array.isArray(d.data) ? d.data : []).map((row: Record<string, unknown>) => ({ label: map(row), value: map(row) })).filter((o: Option) => o.value))
        .catch(() => []);
    grab("plm_customer_brand", r => String(r.name ?? r.code ?? "")).then(setBrands);
    grab("plm_size_ranges", r => String(r.code ?? r.sizing_system ?? "")).then(setSizeRanges);
    grab("plm_construction_processes", r => String(r.construction_type ?? r.code ?? "")).then(d => setConstructions(d.length ? d : CONSTRUCTION_FALLBACK.map(v => ({ label: v, value: v }))));
  }, []);

  const loadStyles = useCallback(() => {
    fetch(`/api/styles?page=${page}&limit=${pageSize}`)
      .then(r => (r.ok ? r.json() : { data: [], pagination: { totalPages: 1, total: 0 } }))
      .then(d => {
        const rows = Array.isArray(d) ? d : Array.isArray(d.data) ? d.data : [];
        setStyles(rows);
        setTotalPages(d.pagination?.totalPages || 1);
        setTotalStyles(d.pagination?.total ?? rows.length);
      })
      .catch(() => { setStyles([]); setTotalPages(1); setTotalStyles(0); });
  }, [page, pageSize]);

  useEffect(() => { loadOptions(); }, [loadOptions]);
  useEffect(() => { loadStyles(); }, [loadStyles]);

  const toggleAttr = (label: string) => setForm(old => ({ ...old, attributes: { ...old.attributes, [label]: !old.attributes[label] } }));

  async function saveStyle(e?: FormEvent) {
    e?.preventDefault();
    setBusy(true);
    try {
      const isEdit = Boolean(form.id);
      const r = await fetch(isEdit ? `/api/styles/${form.id}` : "/api/styles", {
        method: isEdit ? "PUT" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form),
      });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || `Save failed (${r.status})`);
      const saved = await r.json();
      set("id", saved.id);
      toast(isEdit ? "Style updated." : "Style saved.");
      loadStyles();
    } catch (err) { toast(err instanceof Error ? err.message : "Could not save style.", "error"); }
    finally { setBusy(false); }
  }

  async function openStyle(id: number) {
    try {
      const r = await fetch(`/api/styles/${id}`);
      if (!r.ok) throw new Error("Could not load style.");
      const d = await r.json();
      setForm({ id: d.id, styleNumber: d.styleNumber, styleName: d.styleName, brand: d.brand || "", lastFitReference: d.lastFitReference || "", sizeRange: d.sizeRange || "", construction: d.construction || "", styleNotes: d.styleNotes || "", attributes: d.attributes || {}, status: d.status || "In Progress" });
      setColourways(Array.isArray(d.colourways) ? d.colourways : []);
    } catch (err) { toast(err instanceof Error ? err.message : "Could not load style.", "error"); }
  }

  function newStyle() { setForm(makeForm()); setColourways([]); setShowCwForm(false); }

  async function addColourway(e: FormEvent) {
    e.preventDefault();
    if (!form.id) { toast("Save the style before adding colourways.", "error"); return; }
    try {
      const data = new FormData();
      data.append("colourwayCode", cwForm.colourwayCode);
      data.append("colourwayName", cwForm.colourwayName);
      data.append("colourReference", cwForm.colourReference);
      data.append("status", cwForm.status);
      if (cwFile) data.append("image", cwFile);
      const r = await fetch(`/api/styles/${form.id}/colourways`, { method: "POST", body: data });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || "Could not add colourway");
      const saved = await r.json();
      setColourways(old => [...old, saved]);
      setCwForm({ colourwayCode: "", colourwayName: "", colourReference: "", status: "Pending" });
      setCwFile(null); setShowCwForm(false);
      toast("Colourway added.");
    } catch (err) { toast(err instanceof Error ? err.message : "Could not add colourway.", "error"); }
  }

  async function removeColourway(cw: Colourway) {
    if (!form.id || !cw.id) return;
    if (!window.confirm(`Remove colourway ${cw.colourwayCode}?`)) return;
    try {
      const r = await fetch(`/api/styles/${form.id}/colourways/${cw.id}`, { method: "DELETE" });
      if (!r.ok && r.status !== 204) throw new Error("Delete failed");
      setColourways(old => old.filter(c => c.id !== cw.id));
      toast("Colourway removed.");
    } catch (err) { toast(err instanceof Error ? err.message : "Could not remove colourway.", "error"); }
  }

  return <div className="space-y-5 text-[#243447]">
    {/* Meta row — shell provides the page title. */}
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="text-[11px] text-[#718096]">Style: <span className="font-semibold text-[#527da4]">{form.styleNumber}</span>{form.id ? <> · <Badge tone="blue">{form.status}</Badge></> : <span className="ml-1 text-[#8795a5]">(unsaved)</span>}</div>
      <div className="flex items-center gap-2"><Button variant="primary" onClick={newStyle}>＋ New Style &amp; Colourways</Button></div>
    </div>

    <div className="grid items-start gap-4 xl:grid-cols-2">
      {/* Style development record */}
      <Card title="Style development record">
        <form onSubmit={saveStyle}>
          <div className="grid gap-x-3 gap-y-3 sm:grid-cols-2">
            <Field label="Style number"><input className={inputClass} value={form.styleNumber} onChange={e => set("styleNumber", e.target.value)} required /></Field>
            <Field label="Style name"><input className={inputClass} value={form.styleName} onChange={e => set("styleName", e.target.value)} placeholder="e.g. Urban Runner" required /></Field>
            <Field label="Brand"><select className={inputClass} value={form.brand} onChange={e => set("brand", e.target.value)}><option value="">{brands.length ? "Select brand" : "No brands in master data"}</option>{brands.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}</select></Field>
            <Field label="Last / fit reference"><input className={inputClass} value={form.lastFitReference} onChange={e => set("lastFitReference", e.target.value)} placeholder="e.g. LAST-UR-08" /></Field>
            <Field label="Size range"><select className={inputClass} value={form.sizeRange} onChange={e => set("sizeRange", e.target.value)}><option value="">{sizeRanges.length ? "Select size range" : "No size ranges in master data"}</option>{sizeRanges.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}</select></Field>
            <Field label="Construction"><select className={inputClass} value={form.construction} onChange={e => set("construction", e.target.value)}><option value="">Select construction</option>{constructions.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}</select></Field>
            <div className="sm:col-span-2"><Field label="Style notes"><textarea rows={3} className={inputClass} value={form.styleNotes} onChange={e => set("styleNotes", e.target.value)} placeholder="Design, fit and customer-specific notes" /></Field></div>
          </div>
          <div className="mt-4"><Button variant="primary" onClick={() => void saveStyle()} disabled={busy}><Save size={14} className="mr-1.5 inline" />{busy ? "Saving…" : form.id ? "Update style" : "Save style"}</Button></div>
        </form>
      </Card>

      {/* Colourway library */}
      <Card title="Colourway library">
        <div className="grid gap-3 sm:grid-cols-2">
          {colourways.length === 0 && <div className="sm:col-span-2 flex min-h-[180px] flex-col items-center justify-center rounded-xl border border-dashed border-[#c6d2de] bg-[#f8fafc] p-5 text-center"><ShoeIllustration /><div className="mt-2 text-[12px] font-bold text-[#344d65]">No colourways yet</div><div className="mt-0.5 text-[10px] text-[#718096]">Add colourways with colour codes, references and image.</div></div>}
          {colourways.map(cw => <div key={cw.id} className="relative flex min-h-[180px] flex-col items-center justify-center overflow-hidden rounded-xl border border-[#dce4ec] bg-[#f8fafc] p-3 text-center">
            {cw.url ? <img src={cw.url} alt={cw.colourwayName} className="h-[120px] w-full object-contain" /> : <ShoeIllustration />}
            <div className="mt-2 text-[12px] font-bold text-[#344d65]">{cw.colourwayCode} · {cw.colourwayName}</div>
            <div className="text-[10px] text-[#718096]">{cw.colourReference || "No colour reference"}</div>
            <div className="mt-1"><Badge tone={cw.status === "Approved" ? "green" : cw.status === "Rejected" ? "red" : "amber"}>{cw.status}</Badge></div>
            <button aria-label="Remove colourway" onClick={() => void removeColourway(cw)} className="absolute right-2 top-2 rounded-full bg-white p-1.5 text-[#718096] shadow hover:text-rose-600"><Trash2 size={13} /></button>
          </div>)}
        </div>

        {showCwForm ? <form onSubmit={addColourway} className="mt-4 rounded-xl border border-[#dce4ec] p-3">
          <div className="grid gap-2 sm:grid-cols-2">
            <input className={inputClass} value={cwForm.colourwayCode} onChange={e => setCwForm(p => ({ ...p, colourwayCode: e.target.value }))} placeholder="Colourway code (e.g. CW-01)" required />
            <input className={inputClass} value={cwForm.colourwayName} onChange={e => setCwForm(p => ({ ...p, colourwayName: e.target.value }))} placeholder="Colourway name (e.g. Black / Grey)" required />
            <input className={inputClass} value={cwForm.colourReference} onChange={e => setCwForm(p => ({ ...p, colourReference: e.target.value }))} placeholder="Colour reference / Pantone" />
            <select className={inputClass} value={cwForm.status} onChange={e => setCwForm(p => ({ ...p, status: e.target.value }))}><option>Pending</option><option>Under Evaluation</option><option>Approved</option><option>Rejected</option></select>
          </div>
          <input ref={cwFileRef} type="file" accept="image/*" className="hidden" onChange={e => setCwFile(e.target.files?.[0] || null)} />
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Button onClick={() => cwFileRef.current?.click()}><ImagePlus size={14} className="mr-1 inline" />{cwFile ? cwFile.name.slice(0, 20) : "Attach image"}</Button>
            <button type="submit" className="rounded-lg bg-[#142b45] px-4 py-2 text-[11px] font-bold text-white hover:bg-[#203e5d]">Save colourway</button>
            <button type="button" onClick={() => { setShowCwForm(false); setCwFile(null); }} className="rounded-lg border border-[#dce4ec] px-3 py-2 text-[11px] font-semibold text-[#34465a] hover:bg-slate-50"><X size={13} className="mr-1 inline" />Cancel</button>
          </div>
        </form>
        : <div className="mt-4"><Button variant="primary" onClick={() => { if (!form.id) { toast("Save the style first, then add colourways.", "error"); return; } setShowCwForm(true); }}><Plus size={14} className="mr-1 inline" /> Add colourway</Button></div>}
      </Card>
    </div>

    {/* Style attributes */}
    <Card title="Style attributes">
      <div className="divide-y divide-[#edf1f5]">
        {STYLE_ATTRIBUTES.map(attr => <label key={attr} className="flex cursor-pointer items-center gap-3 py-3 first:pt-0 last:pb-0 text-[12px] text-[#34465a]">
          <input type="checkbox" checked={Boolean(form.attributes[attr])} onChange={() => toggleAttr(attr)} className="h-4 w-4 rounded border-[#ccd6e0] accent-[#527da4]" />{attr}
        </label>)}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-[#edf1f5] pt-4">
        <Button variant="primary" onClick={() => void saveStyle()} disabled={busy}><Save size={14} className="mr-1.5 inline" />{busy ? "Saving…" : form.id ? "Update style & attributes" : "Save style & attributes"}</Button>
        <span className="text-[10px] text-[#8a98a9]">Attribute selections are saved together with the style record.</span>
      </div>
    </Card>

    {/* Saved styles list (server-side paginated) */}
    {totalStyles > 0 && <Card title="Saved styles" action={
      <label className="flex items-center gap-2 text-[11px] text-[#718096]">Rows
        <select value={pageSize} onChange={e => { setPageSize(Number(e.target.value)); setPage(1); }} className="rounded-lg border border-[#dce4ec] px-2 py-1.5 text-[11px] outline-none">
          {[5, 10, 20, 30, 50].map(n => <option key={n} value={n}>{n}</option>)}
        </select>
      </label>}>
      <div className="overflow-x-auto rounded-lg border border-[#e1e8ef]">
        <table className="w-full min-w-[560px] text-left text-xs">
          <thead className="bg-[#f8fafc] text-[9px] font-bold uppercase tracking-wide text-[#718096]"><tr><th className="px-4 py-3">Style number</th><th className="px-4 py-3">Style name</th><th className="px-4 py-3">Brand</th><th className="px-4 py-3">Status</th><th className="px-4 py-3 text-right">Open</th></tr></thead>
          <tbody>
            {styles.map(s => <tr key={s.id} className="border-t border-[#edf1f5] hover:bg-[#fafcff]">
              <td className="px-4 py-3 font-semibold text-[#243447]">{s.styleNumber}</td>
              <td className="px-4 py-3 text-[#34465a]">{s.styleName}</td>
              <td className="px-4 py-3 text-[#34465a]">{s.brand || "—"}</td>
              <td className="px-4 py-3"><Badge tone="blue">{s.status}</Badge></td>
              <td className="px-4 py-2 text-right"><button onClick={() => void openStyle(s.id)} className="rounded-md border border-[#d7e1ec] px-2.5 py-1.5 text-[11px] font-semibold text-[#527da4] hover:bg-blue-50">Open</button></td>
            </tr>)}
          </tbody>
        </table>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <p className="text-[11px] text-[#718096]">Showing {styles.length ? (page - 1) * pageSize + 1 : 0}–{(page - 1) * pageSize + styles.length} of {totalStyles}</p>
        <div className="flex items-center gap-1">
          <button disabled={page <= 1} onClick={() => setPage(p => Math.max(1, p - 1))} className="rounded-md border border-[#d7e1ec] px-2.5 py-1.5 text-[11px] disabled:opacity-40">Prev</button>
          <span className="px-2 text-[11px] text-[#718096]">Page {page} of {totalPages}</span>
          <button disabled={page >= totalPages} onClick={() => setPage(p => Math.min(totalPages, p + 1))} className="rounded-md border border-[#d7e1ec] px-2.5 py-1.5 text-[11px] disabled:opacity-40">Next</button>
        </div>
      </div>
    </Card>}
  </div>;
}
