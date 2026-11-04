import { useCallback, useEffect, useState } from "react";
import { Check, Pencil, Plus, Save, Trash2, X } from "lucide-react";
import { Button, Card } from "../components/PageUI";
import { useToast } from "../components/ToastProvider";

type StyleOpt = { id: number; styleNumber: string; styleName: string };
type Line = { id: number; styleId: number; component: string; material: string; usageQty: number; uom: string; revision: number };
type Draft = { id: number | null; component: string; material: string; usageQty: string; uom: string; revision: string };

const API = "/api/bom";
// Tooling checklist items are part of the form structure; selections are stored per style as JSON keyed by `key`.
const TOOLING: { key: string; label: string }[] = [
  { key: "dies", label: "Cutting dies" },
  { key: "soleMould", label: "Sole mould" },
  { key: "toeMould", label: "Toe / counter mould" },
  { key: "forming", label: "Forming tools" },
  { key: "toolCost", label: "Tool cost and currency" },
  { key: "toolLife", label: "Expected tool life in pairs" },
  { key: "supplier", label: "Supplier and purchase reference" },
  { key: "amortization", label: "Amortization method" },
];
const cell = "w-full rounded-lg border border-[#ccd6e0] bg-white px-2.5 py-2 text-[12px] text-[#243447] outline-none focus:border-[#527da4] focus:ring-2 focus:ring-[#e4edf6]";
const pad = (n: number) => String(n).padStart(2, "0");
const rowsOf = <T,>(d: unknown): T[] => Array.isArray(d) ? (d as T[]) : d && typeof d === "object" && Array.isArray((d as { data?: unknown }).data) ? (d as { data: T[] }).data : [];

export default function BomBotPage() {
  const toast = useToast();
  const [styles, setStyles] = useState<StyleOpt[]>([]);
  const [styleId, setStyleId] = useState("");
  const [lines, setLines] = useState<Line[]>([]);
  const [checklist, setChecklist] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  const [toolingBusy, setToolingBusy] = useState(false);
  const [uoms, setUoms] = useState<string[]>([]);
  const [materials, setMaterials] = useState<string[]>([]);

  // Styles, UOMs and material suggestions all come from the database.
  useEffect(() => {
    fetch("/api/styles?page=1&limit=500").then(r => (r.ok ? r.json() : Promise.reject())).then(d => {
      const list = rowsOf<StyleOpt>(d);
      setStyles(list);
      if (list.length) setStyleId(String(list[0].id)); // latest style first
    }).catch(() => setStyles([]));
    const master = (endpoint: string, pick: (r: Record<string, unknown>) => string, apply: (v: string[]) => void) =>
      fetch(`/api/masters/${endpoint}?page=1&limit=100&sort=id&direction=asc`).then(r => (r.ok ? r.json() : Promise.reject()))
        .then(d => apply(rowsOf<Record<string, unknown>>(d).filter(r => (r.status ?? "Active") === "Active").map(pick).filter(Boolean)))
        .catch(() => apply([]));
    void master("plm_uom_master", r => String(r.description ?? r.code ?? ""), setUoms);
    void master("plm_material_components", r => String(r.description ?? r.code ?? ""), setMaterials);
  }, []);

  const loadBom = useCallback((id: string) => {
    if (!id) { setLines([]); setChecklist({}); return; }
    setLoading(true);
    fetch(`${API}?styleId=${id}`)
      .then(r => (r.ok ? r.json() : Promise.reject(new Error(`Could not load the BOM (${r.status})`))))
      .then(d => { setLines(d.lines || []); setChecklist(d.tooling?.checklist || {}); })
      .catch((e: Error) => { setLines([]); setChecklist({}); toast(e.message, "error"); })
      .finally(() => setLoading(false));
  }, [toast]);
  useEffect(() => { setDraft(null); loadBom(styleId); }, [styleId, loadBom]);

  const style = styles.find(s => String(s.id) === styleId);
  const fmtUsage = (l: Line) => `${l.usageQty} ${l.uom}`.trim();

  function startAdd() {
    setDraft({ id: null, component: "", material: "", usageQty: "", uom: "", revision: String(lines.length ? Math.max(...lines.map(l => l.revision)) : 1) });
  }
  function startEdit(l: Line) {
    setDraft({ id: l.id, component: l.component, material: l.material, usageQty: String(l.usageQty), uom: l.uom, revision: String(l.revision) });
  }
  const setDraftField = (key: keyof Draft, value: string) => setDraft(d => (d ? { ...d, [key]: value } : d));

  async function saveLine() {
    if (!draft || !styleId) return;
    if (!draft.component.trim() || !draft.material.trim()) { toast("Component and material are required.", "error"); return; }
    if (!(Number(draft.usageQty) > 0)) { toast("Usage per pair must be greater than zero.", "error"); return; }
    if (uoms.length && !draft.uom) { toast("Select a unit of measure.", "error"); return; }
    setSaving(true);
    try {
      const r = await fetch(draft.id ? `${API}/lines/${draft.id}` : `${API}/lines`, {
        method: draft.id ? "PUT" : "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ styleId: Number(styleId), component: draft.component, material: draft.material, usageQty: Number(draft.usageQty), uom: draft.uom, revision: Number(draft.revision) || 1 }),
      });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || `Save failed (${r.status})`);
      toast(draft.id ? "BOM line updated." : "BOM line added.");
      setDraft(null); loadBom(styleId);
    } catch (e) { toast(e instanceof Error ? e.message : "Could not save BOM line.", "error"); }
    finally { setSaving(false); }
  }

  async function removeLine(l: Line) {
    if (!window.confirm(`Remove ${l.component} (${l.material}) from the BOM?`)) return;
    try {
      const r = await fetch(`${API}/lines/${l.id}`, { method: "DELETE" });
      if (!r.ok && r.status !== 204) throw new Error((await r.json().catch(() => ({}))).error || "Delete failed");
      toast("BOM line removed."); loadBom(styleId);
    } catch (e) { toast(e instanceof Error ? e.message : "Could not remove BOM line.", "error"); }
  }

  async function saveTooling() {
    if (!styleId) return;
    setToolingBusy(true);
    try {
      const r = await fetch(`${API}/tooling/${styleId}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ checklist }) });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || `Save failed (${r.status})`);
      toast("Tooling checklist saved.");
    } catch (e) { toast(e instanceof Error ? e.message : "Could not save the checklist.", "error"); }
    finally { setToolingBusy(false); }
  }

  const renderDraftRow = (key: string) => draft && <tr key={key} className="border-t border-[#edf1f5] bg-[#f8fbfe] align-top">
    <td className="px-3 py-2"><input className={cell} value={draft.component} onChange={e => setDraftField("component", e.target.value)} placeholder="e.g. Upper" aria-label="Component" autoFocus /></td>
    <td className="px-3 py-2"><input className={cell} list="bom-material-options" value={draft.material} onChange={e => setDraftField("material", e.target.value)} placeholder="Material" aria-label="Material" /></td>
    <td className="px-3 py-2"><div className="flex gap-2">
      <input className={`${cell} w-24`} type="number" min="0" step="0.001" value={draft.usageQty} onChange={e => setDraftField("usageQty", e.target.value)} placeholder="Qty" aria-label="Usage per pair" />
      <select className={cell} value={draft.uom} onChange={e => setDraftField("uom", e.target.value)} aria-label="Unit of measure">
        <option value="">{uoms.length ? "UOM" : "No UOM in master"}</option>
        {draft.uom && !uoms.includes(draft.uom) && <option>{draft.uom}</option>}
        {uoms.map(u => <option key={u}>{u}</option>)}
      </select></div></td>
    <td className="px-3 py-2"><input className={`${cell} w-20`} type="number" min="1" step="1" value={draft.revision} onChange={e => setDraftField("revision", e.target.value)} aria-label="Revision" /></td>
    <td className="px-3 py-2 text-right"><div className="inline-flex gap-1">
      <button onClick={() => void saveLine()} disabled={saving} title="Save line" className="rounded-md border border-[#d7e1ec] p-1.5 text-emerald-700 hover:bg-emerald-50 disabled:opacity-40"><Check size={14} /></button>
      <button onClick={() => setDraft(null)} title="Cancel" className="rounded-md border border-[#d7e1ec] p-1.5 text-[#718096] hover:bg-slate-50"><X size={14} /></button></div></td>
  </tr>;

  return <div className="space-y-5 text-[#243447]">
    <div className="flex items-center justify-between gap-3">
      <div className="text-[11px] text-[#718096]">{style ? <>BOM for style · <span className="font-semibold text-[#527da4]">{style.styleNumber} · {style.styleName}</span></> : "No style selected"}</div>
      <Button variant="primary" onClick={() => setStyleId("")}>＋ New BOM / BOT</Button>
    </div>

    <Card title="Engineering BOM & Bill of Tooling" action={
      <select className="rounded-lg border border-[#ccd6e0] bg-white px-3 py-2 text-[12px] outline-none focus:border-[#527da4]" value={styleId} onChange={e => setStyleId(e.target.value)} aria-label="Style">
        <option value="">{styles.length ? "Select style" : "No styles saved yet"}</option>
        {styles.map(s => <option key={s.id} value={s.id}>{s.styleNumber} · {s.styleName}</option>)}
      </select>}>
      <p className="mb-4 text-[11px] text-[#718096]">Distinguish sample-level consumption from the approved bulk BOM.</p>
      {!styleId ? <div className="rounded-lg border border-dashed border-[#dce4ec] py-10 text-center text-xs text-[#718096]">{styles.length ? "Select a style to view or start its BOM." : "Create a style in Style & Colourways first, then build its BOM here."}</div>
      : <>
        <div className="overflow-x-auto rounded-lg"><table className="w-full min-w-[640px] text-left text-xs">
          <thead className="bg-[#f4f7fa] text-[10px] font-bold uppercase tracking-wide text-[#718096]"><tr><th className="px-3 py-3">Component</th><th className="px-3 py-3">Material</th><th className="px-3 py-3">Usage / pair</th><th className="px-3 py-3">Revision</th><th className="px-3 py-3 text-right"></th></tr></thead>
          <tbody>
            {loading ? <tr><td colSpan={5} className="p-6 text-center text-[#718096]">Loading BOM…</td></tr>
            : lines.length === 0 && !draft ? <tr><td colSpan={5} className="p-6 text-center text-[#718096]">No BOM lines yet. Use “Add BOM line” to start this style's BOM.</td></tr>
            : lines.map(l => draft?.id === l.id ? renderDraftRow(`edit-${l.id}`)
              : <tr key={l.id} className="border-t border-[#edf1f5] hover:bg-[#fafcff]">
                  <td className="px-3 py-3 text-[#34465a]">{l.component}</td>
                  <td className="px-3 py-3 text-[#34465a]">{l.material}</td>
                  <td className="px-3 py-3 text-[#34465a]">{fmtUsage(l)}</td>
                  <td className="px-3 py-3 text-[#34465a]">{pad(l.revision)}</td>
                  <td className="px-3 py-2 text-right"><div className="inline-flex gap-1">
                    <button onClick={() => startEdit(l)} disabled={Boolean(draft)} title="Edit line" className="rounded-md border border-[#d7e1ec] p-1.5 text-[#527da4] hover:bg-blue-50 disabled:opacity-40"><Pencil size={13} /></button>
                    <button onClick={() => void removeLine(l)} disabled={Boolean(draft)} title="Remove line" className="rounded-md border border-[#d7e1ec] p-1.5 text-[#718096] hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40"><Trash2 size={13} /></button></div></td>
                </tr>)}
            {draft && draft.id === null && renderDraftRow("new")}
          </tbody>
        </table></div>
        <datalist id="bom-material-options">{materials.map(m => <option key={m} value={m} />)}</datalist>
        <div className="mt-4"><Button onClick={startAdd} disabled={Boolean(draft)}><Plus size={13} className="mr-1 inline" /> Add BOM line</Button></div>
      </>}
    </Card>

    <Card title="Tooling / BOT checklist">
      <div className="divide-y divide-[#edf1f5]">
        {TOOLING.map(item => <label key={item.key} className={`flex items-center gap-3 py-2.5 text-[12px] text-[#34465a] ${styleId ? "cursor-pointer" : "cursor-not-allowed opacity-60"}`}>
          <input type="checkbox" disabled={!styleId} checked={Boolean(checklist[item.key])} onChange={() => setChecklist(c => ({ ...c, [item.key]: !c[item.key] }))} className="h-4 w-4 rounded border-[#ccd6e0] accent-[#527da4]" />{item.label}
        </label>)}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Button variant="primary" onClick={() => void saveTooling()} disabled={!styleId || toolingBusy}><Save size={14} className="mr-1.5 inline" />{toolingBusy ? "Saving…" : "Save tooling checklist"}</Button>
        <span className="text-[10px] text-[#8a98a9]">Saved per style.</span>
      </div>
    </Card>
  </div>;
}
