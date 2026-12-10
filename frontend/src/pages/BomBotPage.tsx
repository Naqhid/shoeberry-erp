import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Check, Pencil, Plus, Save, Trash2, X } from "lucide-react";
import { Badge, Button, Card } from "../components/PageUI";
import { useToast } from "../components/ToastProvider";
import SearchSelect from "../components/SearchSelect";
import { defaultApprovalChain } from "../approvalChain";
import type { ApprovalStep } from "../approvalChain";
import { pageToSlug } from "../nav";

type BomType = "BOM" | "BOT";
type Line = { id: number; headerId: number | null; component: string; material: string; usageQty: number; uom: string; costPerPair: number };
type Draft = { id: number | null; component: string; material: string; usageQty: string; uom: string; costPerPair: string };
type Header = { id: number; bomType: BomType; article: string; season: string; revision: string; status: string; approvalStatus: string; approvals: ApprovalStep[] };
type HeaderDraft = { id: number | null; article: string; season: string; revision: string; status: string };

const API = "/api/bom";
// BOT (Bill of Tooling) lines per record. Total cost = qty x tool cost.
type BotLine = { id: number; headerId: number; tool: string; toolCost: number; expectedToolLife: number; supplierReference: string; amortizationMethod: string; uom: string; qty: number; totalCost: number };
type BotDraft = { id: number | null; tool: string; toolCost: string; expectedToolLife: string; supplierReference: string; amortizationMethod: string; uom: string; qty: string };
const AMORTIZATION = ["Per pair", "Straight-line", "One-time / upfront", "Customer paid"];
const money = (n: number) => n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const emptyBot = (): BotDraft => ({ id: null, tool: "", toolCost: "", expectedToolLife: "", supplierReference: "", amortizationMethod: "", uom: "", qty: "1" });
const cell = "w-full rounded-lg border border-[#ccd6e0] bg-white px-2.5 py-2 text-[12px] text-[#243447] outline-none focus:border-[#527da4] focus:ring-2 focus:ring-[#e4edf6]";
const inputClass = "w-full rounded-lg border border-[#ccd6e0] bg-white px-3 py-2.5 text-[12px] text-[#243447] outline-none transition placeholder:text-[#8a97a5] focus:border-[#527da4] focus:ring-2 focus:ring-[#e4edf6]";
const labelClass = "mb-1.5 block text-[11px] font-semibold text-[#526274]";
const rowsOf = <T,>(d: unknown): T[] => Array.isArray(d) ? (d as T[]) : d && typeof d === "object" && Array.isArray((d as { data?: unknown }).data) ? (d as { data: T[] }).data : [];
const emptyHeader = (): HeaderDraft => ({ id: null, article: "", season: "", revision: "1", status: "Active" });
const apprTone = (s: string): "green" | "amber" | "red" | "blue" | "gray" =>
  s === "Approved" ? "green" : s === "Changes Required" ? "red" : s === "Submitted" || s === "Pending Approval" ? "amber" : "blue";

export default function BomBotPage({ bomType = "BOM" }: { bomType?: BomType }) {
  const toast = useToast();
  const navigate = useNavigate();
  const isBot = bomType === "BOT";
  const fullName = isBot ? "BOT (Bill of Tooling)" : "BOM";
  // Style numbers (with style name + colourways) come from Style & Colourways.
  const [styleOpts, setStyleOpts] = useState<{ number: string; name: string; colourways: string[] }[]>([]);
  useEffect(() => {
    fetch("/api/styles/colourways/all").then(r => (r.ok ? r.json() : Promise.reject())).then(d => {
      const map = new Map<string, { number: string; name: string; colourways: string[] }>();
      (Array.isArray(d) ? d : []).forEach((c: { styleNumber: string; styleName: string; colourwayCode: string; colourwayName: string }) => {
        const e = map.get(c.styleNumber) || { number: c.styleNumber, name: c.styleName, colourways: [] };
        e.colourways.push(`${c.colourwayCode} ${c.colourwayName}`.trim()); map.set(c.styleNumber, e);
      });
      setStyleOpts([...map.values()]);
    }).catch(() => setStyleOpts([]));
  }, []);

  // ---- Main content (header) records ----
  const [headers, setHeaders] = useState<Header[]>([]);
  const [headerForm, setHeaderForm] = useState<HeaderDraft>(emptyHeader);
  const [headerBusy, setHeaderBusy] = useState(false);
  // The record whose lines are being worked on.
  const [activeId, setActiveId] = useState<number | null>(null);

  // ---- BOM lines / BOT lines (per record) ----
  const [lines, setLines] = useState<Line[]>([]);
  const [botLines, setBotLines] = useState<BotLine[]>([]);
  const [loading, setLoading] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [botDraft, setBotDraft] = useState<BotDraft | null>(null);
  const [saving, setSaving] = useState(false);
  const [suppliers, setSuppliers] = useState<string[]>([]);
  const [uoms, setUoms] = useState<string[]>([]);
  const [materials, setMaterials] = useState<string[]>([]);
  // UOM per material, taken from the Material / Components master.
  const [materialUom, setMaterialUom] = useState<Record<string, string>>({});

  // UOM and material suggestions come from master data.
  useEffect(() => {
    const master = (endpoint: string, pick: (r: Record<string, unknown>) => string, apply: (v: string[]) => void) =>
      fetch(`/api/masters/${endpoint}?page=1&limit=100&sort=id&direction=asc`).then(r => (r.ok ? r.json() : Promise.reject()))
        .then(d => apply(rowsOf<Record<string, unknown>>(d).filter(r => (r.status ?? "Active") === "Active").map(pick).filter(Boolean)))
        .catch(() => apply([]));
    void master("plm_uom_master", r => String(r.description ?? r.code ?? ""), setUoms);
    void master("plm_supplier_master", r => String(r.name ?? r.code ?? ""), setSuppliers);
    void master("plm_material_components", r => String(r.description ?? r.code ?? ""), setMaterials);
    fetch("/api/masters/plm_material_components?page=1&limit=100&sort=id&direction=asc").then(r => (r.ok ? r.json() : Promise.reject()))
      .then(d => { const map: Record<string, string> = {}; rowsOf<Record<string, unknown>>(d).forEach(r => { const u = String(r.uom ?? ""); if (u) { map[String(r.description ?? "")] = u; map[String(r.code ?? "")] = u; } }); setMaterialUom(map); })
      .catch(() => setMaterialUom({}));
  }, []);

  const loadHeaders = useCallback(() => {
    fetch(`${API}/headers?type=${bomType}`)
      .then(r => (r.ok ? r.json() : Promise.reject(new Error(`Could not load ${bomType} records`))))
      .then(d => setHeaders(rowsOf<Header>(d)))
      .catch(() => setHeaders([]));
  }, [bomType]);
  useEffect(() => { loadHeaders(); }, [loadHeaders]);

  const loadDetail = useCallback((id: number | null) => {
    if (!id) { setLines([]); setBotLines([]); return; }
    setLoading(true);
    const url = bomType === "BOT" ? `${API}/bot-lines?headerId=${id}` : `${API}?headerId=${id}`;
    fetch(url)
      .then(async r => { if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || `Could not load the ${bomType} (${r.status})`); return r.json(); })
      .then(d => { if (bomType === "BOT") setBotLines(Array.isArray(d) ? d : []); else setLines(d.lines || []); })
      .catch((e: Error) => { setLines([]); setBotLines([]); toast(e.message, "error"); })
      .finally(() => setLoading(false));
  }, [toast, bomType]);
  useEffect(() => { setDraft(null); setBotDraft(null); loadDetail(activeId); }, [activeId, loadDetail]);

  const activeHeader = headers.find(h => h.id === activeId) || null;

  // ---- Header handlers ----
  const setHeaderField = (key: keyof HeaderDraft, value: string) => setHeaderForm(f => ({ ...f, [key]: value }));
  function editHeader(h: Header) {
    setHeaderForm({ id: h.id, article: h.article, season: h.season, revision: h.revision, status: h.status });
    setActiveId(h.id);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  function resetHeader() { setHeaderForm(emptyHeader()); }

  async function saveHeader() {
    if (!headerForm.article.trim()) { toast("Style number is required.", "error"); return; }
    setHeaderBusy(true);
    try {
      const body = { bomType, article: headerForm.article, season: headerForm.season, revision: headerForm.revision, status: headerForm.status };
      const r = await fetch(headerForm.id ? `${API}/headers/${headerForm.id}` : `${API}/headers`, {
        method: headerForm.id ? "PUT" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
      });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || `Save failed (${r.status})`);
      const saved: Header = await r.json();
      toast(headerForm.id ? `${bomType} record updated.` : `${bomType} record added.`);
      setActiveId(saved.id);
      setHeaderForm({ id: saved.id, article: saved.article, season: saved.season, revision: saved.revision, status: saved.status });
      loadHeaders();
    } catch (e) { toast(e instanceof Error ? e.message : "Could not save record.", "error"); }
    finally { setHeaderBusy(false); }
  }

  async function removeHeader(h: Header) {
    if (!window.confirm(`Delete ${bomType} record for style ${h.article}?`)) return;
    try {
      const r = await fetch(`${API}/headers/${h.id}`, { method: "DELETE" });
      if (!r.ok && r.status !== 204) throw new Error((await r.json().catch(() => ({}))).error || "Delete failed");
      toast(`${bomType} record removed.`);
      if (headerForm.id === h.id) resetHeader();
      if (activeId === h.id) setActiveId(null);
      loadHeaders();
    } catch (e) { toast(e instanceof Error ? e.message : "Could not delete record.", "error"); }
  }

  // Submit a header for approval so it appears in Approvals & Release with an approval status.
  async function submitHeader(h: Header) {
    try {
      const r = await fetch(`${API}/headers/${h.id}/submit`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ approvals: defaultApprovalChain() }),
      });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || "Submit failed");
      toast(`${bomType} ${h.article} submitted for approval.`); loadHeaders();
    } catch (e) { toast(e instanceof Error ? e.message : "Could not submit for approval.", "error"); }
  }

  function newRecord() { resetHeader(); setActiveId(null); window.scrollTo({ top: 0, behavior: "smooth" }); }

  // ---- Line handlers ----
  function startAdd() { setDraft({ id: null, component: "", material: "", usageQty: "", uom: "", costPerPair: "" }); }
  function startEdit(l: Line) { setDraft({ id: l.id, component: l.component, material: l.material, usageQty: String(l.usageQty), uom: l.uom, costPerPair: l.costPerPair ? String(l.costPerPair) : "" }); }
  const setDraftField = (key: keyof Draft, value: string) => setDraft(d => (d ? { ...d, [key]: value, ...(key === "material" && materialUom[value] ? { uom: materialUom[value] } : {}) } : d));

  async function saveLine() {
    if (!draft || !activeId) return;
    if (!draft.component.trim() || !draft.material.trim()) { toast("Component and material are required.", "error"); return; }
    if (!(Number(draft.usageQty) > 0)) { toast("Usage per pair must be greater than zero.", "error"); return; }
    if (uoms.length && !draft.uom) { toast("Select a unit of measure.", "error"); return; }
    if (draft.costPerPair !== "" && !(Number(draft.costPerPair) >= 0)) { toast("Cost per pair must be zero or more.", "error"); return; }
    setSaving(true);
    try {
      const r = await fetch(draft.id ? `${API}/lines/${draft.id}` : `${API}/lines`, {
        method: draft.id ? "PUT" : "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ headerId: activeId, component: draft.component, material: draft.material, usageQty: Number(draft.usageQty), uom: draft.uom, costPerPair: Number(draft.costPerPair || 0) }),
      });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || `Save failed (${r.status})`);
      toast(draft.id ? "Line updated." : "Line added.");
      setDraft(null); loadDetail(activeId);
    } catch (e) { toast(e instanceof Error ? e.message : "Could not save line.", "error"); }
    finally { setSaving(false); }
  }

  async function removeLine(l: Line) {
    if (!window.confirm(`Remove ${l.component} (${l.material})?`)) return;
    try {
      const r = await fetch(`${API}/lines/${l.id}`, { method: "DELETE" });
      if (!r.ok && r.status !== 204) throw new Error((await r.json().catch(() => ({}))).error || "Delete failed");
      toast("Line removed."); loadDetail(activeId);
    } catch (e) { toast(e instanceof Error ? e.message : "Could not remove line.", "error"); }
  }

  // ---- BOT line handlers ----
  function startBotEdit(l: BotLine) {
    setBotDraft({ id: l.id, tool: l.tool, toolCost: String(l.toolCost), expectedToolLife: l.expectedToolLife ? String(l.expectedToolLife) : "", supplierReference: l.supplierReference, amortizationMethod: l.amortizationMethod, uom: l.uom, qty: String(l.qty) });
  }
  // Picking a tool auto-fills its UOM from the Material / Components master.
  const setBotField = (key: keyof BotDraft, value: string) =>
    setBotDraft(d => (d ? { ...d, [key]: value, ...(key === "tool" ? { uom: materialUom[value] || "" } : {}) } : d));
  const draftTotal = botDraft ? (Number(botDraft.qty) || 0) * (Number(botDraft.toolCost) || 0) : 0;

  async function saveBotLine() {
    if (!botDraft || !activeId) return;
    if (!botDraft.tool.trim()) { toast("Tool is required.", "error"); return; }
    if (botDraft.toolCost === "" || !(Number(botDraft.toolCost) >= 0)) { toast("Enter a valid tool cost.", "error"); return; }
    if (!(Number(botDraft.qty) > 0)) { toast("Qty must be greater than zero.", "error"); return; }
    setSaving(true);
    try {
      const r = await fetch(botDraft.id ? `${API}/bot-lines/${botDraft.id}` : `${API}/bot-lines`, {
        method: botDraft.id ? "PUT" : "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          headerId: activeId, tool: botDraft.tool, toolCost: Number(botDraft.toolCost), expectedToolLife: Number(botDraft.expectedToolLife || 0),
          supplierReference: botDraft.supplierReference, amortizationMethod: botDraft.amortizationMethod, uom: botDraft.uom, qty: Number(botDraft.qty),
        }),
      });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || `Save failed (${r.status})`);
      toast(botDraft.id ? "BOT line updated." : "BOT line added.");
      setBotDraft(null); loadDetail(activeId);
    } catch (e) { toast(e instanceof Error ? e.message : "Could not save BOT line.", "error"); }
    finally { setSaving(false); }
  }

  async function removeBotLine(l: BotLine) {
    if (!window.confirm(`Remove ${l.tool}?`)) return;
    try {
      const r = await fetch(`${API}/bot-lines/${l.id}`, { method: "DELETE" });
      if (!r.ok && r.status !== 204) throw new Error((await r.json().catch(() => ({}))).error || "Delete failed");
      toast("BOT line removed."); loadDetail(activeId);
    } catch (e) { toast(e instanceof Error ? e.message : "Could not remove BOT line.", "error"); }
  }

  const viewCbd = (id: number) => navigate(`/${pageToSlug["Reports & Analytics"]}/cost-breakdown?bomId=${id}`);

  const renderDraftRow = (key: string) => draft && <tr key={key} className="border-t border-[#edf1f5] bg-[#f8fbfe] align-top">
    <td className="px-3 py-2"><SearchSelect className={cell} master="Material / Components" value={draft.component} onChange={v => setDraftField("component", v)} options={materials} placeholder="Select component" ariaLabel="Component" /></td>
    <td className="px-3 py-2"><SearchSelect className={cell} master="Material / Components" value={draft.material} onChange={v => setDraftField("material", v)} options={materials} placeholder="Select material" ariaLabel="Material" /></td>
    <td className="px-3 py-2"><SearchSelect className={cell} master="Unit of Measure" value={draft.uom} onChange={v => setDraftField("uom", v)} options={uoms} placeholder="UOM" ariaLabel="Unit of measure" /></td>
    <td className="px-3 py-2"><input className={cell} type="number" min="0" step="0.001" value={draft.usageQty} onChange={e => setDraftField("usageQty", e.target.value)} placeholder="Qty" aria-label="Usage per pair" /></td>
    <td className="px-3 py-2"><input className={cell} type="number" min="0" step="0.01" value={draft.costPerPair} onChange={e => setDraftField("costPerPair", e.target.value)} placeholder="0.00" aria-label="Cost per pair in INR" /></td>
    <td className="px-3 py-2 text-right"><div className="inline-flex gap-1">
      <button onClick={() => void saveLine()} disabled={saving} title="Save line" className="rounded-md border border-[#d7e1ec] p-1.5 text-emerald-700 hover:bg-emerald-50 disabled:opacity-40"><Check size={14} /></button>
      <button onClick={() => setDraft(null)} title="Cancel" className="rounded-md border border-[#d7e1ec] p-1.5 text-[#718096] hover:bg-slate-50"><X size={14} /></button></div></td>
  </tr>;

  const renderBotDraftRow = (key: string) => botDraft && <tr key={key} className="border-t border-[#edf1f5] bg-[#f8fbfe] align-top">
    <td className="min-w-[170px] px-3 py-2"><SearchSelect className={cell} master="Material / Components" value={botDraft.tool} onChange={v => setBotField("tool", v)} options={materials} placeholder="Select tool" ariaLabel="Tool" /></td>
    <td className="px-3 py-2"><input className={`${cell} w-28`} type="number" min="0" step="0.01" value={botDraft.toolCost} onChange={e => setBotField("toolCost", e.target.value)} placeholder="0.00" aria-label="Tool cost" /></td>
    <td className="px-3 py-2"><input className={`${cell} w-28`} type="number" min="0" step="1" value={botDraft.expectedToolLife} onChange={e => setBotField("expectedToolLife", e.target.value)} placeholder="Pairs" aria-label="Expected tool life in pairs" /></td>
    <td className="min-w-[160px] px-3 py-2"><SearchSelect className={cell} master="Supplier" value={botDraft.supplierReference} onChange={v => setBotField("supplierReference", v)} options={suppliers} placeholder="Select supplier" ariaLabel="Supplier reference" /></td>
    <td className="min-w-[150px] px-3 py-2"><SearchSelect className={cell} value={botDraft.amortizationMethod} onChange={v => setBotField("amortizationMethod", v)} options={AMORTIZATION} placeholder="Select method" ariaLabel="Amortization method" /></td>
    <td className="px-3 py-2"><input className={`${cell} w-24 bg-[#f4f7fa]`} value={botDraft.uom} readOnly placeholder="Auto" title="Fetched from the Material / Components master" aria-label="Unit of measure" /></td>
    <td className="px-3 py-2"><input className={`${cell} w-20`} type="number" min="0" step="0.001" value={botDraft.qty} onChange={e => setBotField("qty", e.target.value)} aria-label="Qty" /></td>
    <td className="px-3 py-2"><input className={`${cell} w-28 bg-[#f4f7fa] font-semibold`} value={money(draftTotal)} readOnly title="Qty × tool cost" aria-label="Total cost" /></td>
    <td className="px-3 py-2 text-right"><div className="inline-flex gap-1">
      <button onClick={() => void saveBotLine()} disabled={saving} title="Save line" className="rounded-md border border-[#d7e1ec] p-1.5 text-emerald-700 hover:bg-emerald-50 disabled:opacity-40"><Check size={14} /></button>
      <button onClick={() => setBotDraft(null)} title="Cancel" className="rounded-md border border-[#d7e1ec] p-1.5 text-[#718096] hover:bg-slate-50"><X size={14} /></button></div></td>
  </tr>;

  return <div className="space-y-5 text-[#243447]">
    {/* Main content: article / season / revision / status */}
    <Card title={`${fullName} main content`} action={headerForm.id ? <Button onClick={newRecord}><Plus size={13} className="mr-1 inline" /> New record</Button> : undefined}>
      <div className="grid gap-x-4 gap-y-3 sm:grid-cols-2 xl:grid-cols-4">
        <label className="block"><span className={labelClass}>Style number</span>
          <select className={inputClass} value={headerForm.article} onChange={e => setHeaderField("article", e.target.value)}>
            <option value="">{styleOpts.length ? "Select style number" : "No styles in Style & Colourways"}</option>
            {headerForm.article && !styleOpts.some(s => s.number === headerForm.article) && <option value={headerForm.article}>{headerForm.article}</option>}
            {styleOpts.map(s => <option key={s.number} value={s.number}>{s.number} · {s.name} ({s.colourways.length} colourway{s.colourways.length === 1 ? "" : "s"})</option>)}
          </select></label>
        <label className="block"><span className={labelClass}>Season</span>
          <input className={inputClass} value={headerForm.season} onChange={e => setHeaderField("season", e.target.value)} placeholder="e.g. SS-26" /></label>
        <label className="block"><span className={labelClass}>Revision</span>
          <input className={`${inputClass} bg-[#f4f7fa]`} value={headerForm.id ? headerForm.revision : "1"} readOnly title="Revision increases automatically each time the record is updated" /></label>
        <label className="block"><span className={labelClass}>Status</span>
          <select className={inputClass} value={headerForm.status} onChange={e => setHeaderField("status", e.target.value)}><option>Active</option><option>Inactive</option></select></label>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button variant="primary" onClick={() => void saveHeader()} disabled={headerBusy}><Save size={14} className="mr-1.5 inline" />{headerBusy ? "Saving…" : headerForm.id ? `Update ${bomType}` : `Save ${bomType}`}</Button>
        <span className="self-center text-[10px] text-[#8a98a9]">Save the record, then add {isBot ? "BOT lines" : "BOM lines"} below.</span>
      </div>
    </Card>

    {/* Per-record detail: BOM lines, or BOT lines */}
    {!isBot && <Card title={activeHeader ? `BOM lines · ${activeHeader.article}` : "BOM lines"}>
      {!activeId ? <div className="rounded-lg border border-dashed border-[#dce4ec] py-10 text-center text-xs text-[#718096]">Save or open a main-content record above to add its BOM lines.</div>
      : <>
        <div className="overflow-x-auto rounded-lg"><table className="w-full min-w-[1040px] table-fixed text-left text-xs">
          <thead className="bg-[#f4f7fa] text-[10px] font-bold uppercase tracking-wide text-[#718096]"><tr><th className="w-[180px] px-3 py-3">Component</th><th className="min-w-[320px] px-3 py-3">Material</th><th className="w-[120px] px-3 py-3">UOM</th><th className="w-[130px] px-3 py-3">Usage / pair</th><th className="w-[150px] px-3 py-3">Cost / pair (INR)</th><th className="w-[84px] px-3 py-3 text-right"></th></tr></thead>
          <tbody>
            {loading ? <tr><td colSpan={6} className="p-6 text-center text-[#718096]">Loading BOM…</td></tr>
            : lines.length === 0 && !draft ? <tr><td colSpan={6} className="p-6 text-center text-[#718096]">No BOM lines yet. Use “Add BOM line” to start.</td></tr>
            : lines.map(l => draft?.id === l.id ? renderDraftRow(`edit-${l.id}`)
              : <tr key={l.id} className="border-t border-[#edf1f5] hover:bg-[#fafcff]">
                  <td className="px-3 py-3 text-[#34465a]">{l.component}</td>
                  <td className="px-3 py-3 text-[#34465a]">{l.material}</td>
                  <td className="px-3 py-3 text-[#34465a]">{l.uom || "—"}</td>
                  <td className="px-3 py-3 text-[#34465a]">{l.usageQty}</td>
                  <td className="px-3 py-3 text-[#34465a]">{money(l.costPerPair)}</td>
                  <td className="px-3 py-2 text-right"><div className="inline-flex gap-1">
                    <button onClick={() => startEdit(l)} disabled={Boolean(draft)} title="Edit line" className="rounded-md border border-[#d7e1ec] p-1.5 text-[#527da4] hover:bg-blue-50 disabled:opacity-40"><Pencil size={13} /></button>
                    <button onClick={() => void removeLine(l)} disabled={Boolean(draft)} title="Remove line" className="rounded-md border border-[#d7e1ec] p-1.5 text-[#718096] hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40"><Trash2 size={13} /></button></div></td>
                </tr>)}
            {draft && draft.id === null && renderDraftRow("new")}
          </tbody>
        </table></div>
        <div className="mt-4 flex flex-wrap gap-2"><Button onClick={startAdd} disabled={Boolean(draft)}><Plus size={13} className="mr-1 inline" /> Add BOM line</Button>
          <Button onClick={() => viewCbd(activeId)}>View CBD</Button></div>
      </>}
    </Card>}

    {isBot && <Card title={activeHeader ? `BOT (Bill of Tooling) lines · ${activeHeader.article}` : "BOT lines"}>
      {!activeId ? <div className="rounded-lg border border-dashed border-[#dce4ec] py-10 text-center text-xs text-[#718096]">Save or open a main-content record above to add its BOT lines.</div>
      : <>
        <div className="overflow-x-auto rounded-lg"><table className="w-full min-w-[1100px] text-left text-xs">
          <thead className="bg-[#f4f7fa] text-[10px] font-bold uppercase tracking-wide text-[#718096]"><tr>
            <th className="px-3 py-3">Tool</th><th className="px-3 py-3">Tool cost</th><th className="px-3 py-3">Expected tool life (pairs)</th><th className="px-3 py-3">Supplier reference</th><th className="px-3 py-3">Amortization method</th><th className="px-3 py-3">UOM</th><th className="px-3 py-3">Qty</th><th className="px-3 py-3">Total cost</th><th className="px-3 py-3 text-right"></th>
          </tr></thead>
          <tbody>
            {loading ? <tr><td colSpan={9} className="p-6 text-center text-[#718096]">Loading BOT…</td></tr>
            : botLines.length === 0 && !botDraft ? <tr><td colSpan={9} className="p-6 text-center text-[#718096]">No BOT lines yet. Use “Add BOT line” to start.</td></tr>
            : botLines.map(l => botDraft?.id === l.id ? renderBotDraftRow(`edit-${l.id}`)
              : <tr key={l.id} className="border-t border-[#edf1f5] hover:bg-[#fafcff]">
                  <td className="px-3 py-3 font-semibold text-[#243447]">{l.tool}</td>
                  <td className="px-3 py-3 text-[#34465a]">{money(l.toolCost)}</td>
                  <td className="px-3 py-3 text-[#34465a]">{l.expectedToolLife ? l.expectedToolLife.toLocaleString() : "—"}</td>
                  <td className="px-3 py-3 text-[#34465a]">{l.supplierReference || "—"}</td>
                  <td className="px-3 py-3 text-[#34465a]">{l.amortizationMethod || "—"}</td>
                  <td className="px-3 py-3 text-[#34465a]">{l.uom || "—"}</td>
                  <td className="px-3 py-3 text-[#34465a]">{l.qty}</td>
                  <td className="px-3 py-3 font-semibold text-[#243447]">{money(l.totalCost)}</td>
                  <td className="px-3 py-2 text-right"><div className="inline-flex gap-1">
                    <button onClick={() => startBotEdit(l)} disabled={Boolean(botDraft)} title="Edit line" className="rounded-md border border-[#d7e1ec] p-1.5 text-[#527da4] hover:bg-blue-50 disabled:opacity-40"><Pencil size={13} /></button>
                    <button onClick={() => void removeBotLine(l)} disabled={Boolean(botDraft)} title="Remove line" className="rounded-md border border-[#d7e1ec] p-1.5 text-[#718096] hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40"><Trash2 size={13} /></button></div></td>
                </tr>)}
            {botDraft && botDraft.id === null && renderBotDraftRow("new")}
          </tbody>
          {botLines.length > 0 && <tfoot><tr className="border-t border-[#dce4ec] bg-[#f8fafc]">
            <td colSpan={7} className="px-3 py-3 text-right text-[11px] font-bold text-[#526274]">Total tooling cost</td>
            <td className="px-3 py-3 font-bold text-[#142b45]">{money(botLines.reduce((s, l) => s + l.totalCost, 0))}</td><td />
          </tr></tfoot>}
        </table></div>
        <div className="mt-4"><Button onClick={() => setBotDraft(emptyBot())} disabled={Boolean(botDraft)}><Plus size={13} className="mr-1 inline" /> Add BOT line</Button></div>
      </>}
    </Card>}

    {/* Saved records at the bottom, with status + approval status */}
    <Card title={`Saved ${bomType} records`}>
      {headers.length === 0 ? <div className="py-8 text-center text-xs text-[#718096]">No {bomType} records yet. Fill in the main content above and save.</div>
      : <>
        <div className="overflow-x-auto rounded-lg border border-[#e1e8ef]"><table className="w-full min-w-[680px] text-left text-xs">
          <thead className="bg-[#f8fafc] text-[9px] font-bold uppercase tracking-wide text-[#718096]"><tr><th className="px-4 py-3">Style number</th><th className="px-4 py-3">Season</th><th className="px-4 py-3">Revision</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Approval</th><th className="px-4 py-3 text-right">Actions</th></tr></thead>
          <tbody>{headers.map(h => <tr key={h.id} className={`border-t border-[#edf1f5] hover:bg-[#fafcff] ${h.id === activeId ? "bg-[#f4f8fc]" : ""}`}>
            <td className="px-4 py-3 font-semibold text-[#243447]">{h.article}</td>
            <td className="px-4 py-3 text-[#34465a]">{h.season || "—"}</td>
            <td className="px-4 py-3 text-[#34465a]">{h.revision}</td>
            <td className="px-4 py-3"><Badge tone={h.status === "Active" ? "green" : "gray"}>{h.status}</Badge></td>
            <td className="px-4 py-3">
              <Badge tone={apprTone(h.approvalStatus)}>{h.approvalStatus}</Badge>
              {h.approvals?.length ? <span className="ml-1.5 text-[10px] text-[#8795a5]">{h.approvals.filter(a => a.status === "Approved").length}/{h.approvals.length}</span> : null}
            </td>
            <td className="px-4 py-2 text-right"><div className="inline-flex gap-1">
              {!isBot && <button onClick={() => viewCbd(h.id)} title="View cost breakdown" className="rounded-md border border-[#d7e1ec] px-2 py-1.5 text-[10px] font-semibold text-[#527da4] hover:bg-blue-50">View CBD</button>}
              {["Draft", "Changes Required"].includes(h.approvalStatus) && <button onClick={() => void submitHeader(h)} title="Submit for approval" className="rounded-md border border-[#d7e1ec] px-2 py-1.5 text-[10px] font-semibold text-[#527da4] hover:bg-blue-50">Submit</button>}
              <button onClick={() => editHeader(h)} title="Open / edit" className="rounded-md border border-[#d7e1ec] p-1.5 text-[#527da4] hover:bg-blue-50"><Pencil size={13} /></button>
              <button onClick={() => void removeHeader(h)} title="Delete" className="rounded-md border border-[#d7e1ec] p-1.5 text-[#718096] hover:bg-rose-50 hover:text-rose-600"><Trash2 size={13} /></button></div></td>
          </tr>)}</tbody>
        </table></div>
        <button type="button" onClick={() => navigate("/approvals-and-release")} className="mt-3 text-[11px] font-bold text-[#527da4] hover:underline">Go to Approvals &amp; Release →</button>
      </>}
    </Card>
  </div>;
}
