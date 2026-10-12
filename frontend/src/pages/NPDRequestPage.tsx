import { useEffect, useMemo, useRef, useState } from "react";
import type React from "react";
import { CheckCircle2, ImagePlus, Paperclip, X, FileImage } from "lucide-react";
import { Badge, Button, Card } from "../components/PageUI";
import { useToast } from "../components/ToastProvider";

type RequestStatus = "Draft" | "Pending Approval" | "Approved" | "Changes Required" | "Submitted";
type RequestForm = {
  id: number | null; requestCode: string; customer: string; category: string; requestType: string;
  targetDate: string; customerStyle: string; priority: string; description: string;
  approvalComment: string; checklist: { brief: boolean; images: boolean; cost: boolean; compliance: boolean };
  status: RequestStatus;
};
type Approval = { id: number; role: string; approver: string; status: string; comment?: string };
type Attachment = { id?: number; name: string; url?: string; file?: File; preview?: string };
type Option = { label: string; value: string };
const genRequestCode = () => `NPD-${new Date().getFullYear()}-${String(Date.now()).slice(-3)}`;
const makeInitialForm = (): RequestForm => ({
  id: null, requestCode: genRequestCode(), customer: "", category: "",
  requestType: "", targetDate: "", customerStyle: "", priority: "Normal",
  description: "", approvalComment: "",
  checklist: { brief: false, images: false, cost: false, compliance: false }, status: "Draft"
});
const inputClass = "w-full rounded-lg border border-[#ccd6e0] bg-white px-3 py-2.5 text-[12px] text-[#243447] outline-none transition placeholder:text-[#8a97a5] focus:border-[#527da4] focus:ring-2 focus:ring-[#e4edf6]";
const labelClass = "mb-1.5 block text-[11px] font-semibold text-[#526274]";
const tone = (s: string): "green" | "amber" | "red" | "blue" | "gray" =>
  s === "Approved" ? "green" : s === "Rejected" || s === "Changes Required" ? "red" : s === "Pending" || s === "Pending Approval" ? "amber" : s === "Submitted" ? "blue" : "gray";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block min-w-0"><span className={labelClass}>{label}</span>{children}</label>;
}
function ShoeIllustration() {
  return <svg viewBox="0 0 250 130" className="h-[116px] w-full max-w-[250px]" role="img" aria-label="Illustrative footwear sketch">
    <path d="M18 91 Q35 80 52 72 L86 46 Q99 40 112 55 L143 75 Q169 89 208 89 Q228 90 230 103 L227 112 L32 112 Q15 108 18 91Z" fill="#8299ad" stroke="#344d65" strokeWidth="3"/>
    <path d="M83 53 L104 69 L135 83 M66 67 L88 79 M97 62 L119 78" stroke="#e9eef3" strokeWidth="4" fill="none"/>
    <path d="M27 100 Q95 107 226 101" stroke="#f7f9fb" strokeWidth="3" fill="none"/>
    <circle cx="80" cy="88" r="2" fill="#fff"/><circle cx="94" cy="91" r="2" fill="#fff"/><circle cx="108" cy="94" r="2" fill="#fff"/>
  </svg>;
}
export default function NPDRequestPage({ requestId }: { requestId?: string | number } = {}) {
  const toast = useToast();
  const [form, setForm] = useState<RequestForm>(makeInitialForm);
  const [approvals, setApprovals] = useState<Approval[]>([]);
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [customers, setCustomers] = useState<Option[]>([]);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const statusTone = tone(form.status);
  const apiBase = "/api/npd-requests";
  const set = <K extends keyof RequestForm>(key: K, value: RequestForm[K]) => setForm(old => ({ ...old, [key]: value }));
  const setChecklist = (key: keyof RequestForm["checklist"], value: boolean) =>
    setForm(old => ({ ...old, checklist: { ...old.checklist, [key]: value } }));

  // Populate the Customer / Brand dropdown from the master data table (no hardcoded list).
  useEffect(() => {
    let live = true;
    fetch("/api/masters/plm_customer_brand?page=1&limit=500")
      .then(r => (r.ok ? r.json() : Promise.reject()))
      .then(d => {
        if (!live) return;
        const rows: Array<Record<string, unknown>> = Array.isArray(d) ? d : Array.isArray(d.data) ? d.data : [];
        setCustomers(rows
          .map(row => ({ label: String(row.name ?? row.code ?? ""), value: String(row.name ?? row.code ?? "") }))
          .filter(o => o.value));
      })
      .catch(() => { if (live) setCustomers([]); });
    return () => { live = false; };
  }, []);

  // When opened with a requestId (from the NPD Tracker), load that record from the backend.
  useEffect(() => {
    if (requestId == null || requestId === "") { setForm(makeInitialForm()); setApprovals([]); setAttachments([]); return; }
    let live = true;
    fetch(`${apiBase}/${requestId}`)
      .then(r => (r.ok ? r.json() : Promise.reject(new Error(`Request not found (${r.status})`))))
      .then((data: Record<string, unknown>) => {
        if (!live) return;
        const checklist = typeof data.checklist === "string" ? JSON.parse(data.checklist as string) : (data.checklist as RequestForm["checklist"]);
        setForm(old => ({
          ...old,
          id: (data.id as number) ?? null,
          requestCode: String(data.requestCode ?? ""),
          customer: String(data.customer ?? ""),
          category: String(data.category ?? ""),
          requestType: String(data.requestType ?? ""),
          targetDate: String(data.targetDate ?? ""),
          customerStyle: String(data.customerStyle ?? ""),
          priority: String(data.priority ?? "Normal"),
          description: String(data.description ?? ""),
          approvalComment: String(data.approvalComment ?? ""),
          checklist: checklist || old.checklist,
          status: (data.status as RequestStatus) ?? "Draft"
        }));
        setApprovals(Array.isArray(data.approvals) ? (data.approvals as Approval[]) : []);
        setAttachments(Array.isArray(data.attachments) ? (data.attachments as Attachment[]).map(a => ({ ...a, url: a.url })) : []);
      })
      .catch((e: Error) => { if (live) toast(e.message || "Could not load the request."); });
    return () => { live = false; };
  }, [requestId]);

  const formPayload = useMemo(() => ({ ...form, checklist: JSON.stringify(form.checklist) }), [form]);
  async function save(nextStatus: RequestStatus) {
    setBusy(true);
    const payload = { ...formPayload, status: nextStatus, approvals };
    try {
      const isEdit = Boolean(form.id);
      const response = await fetch(isEdit ? `${apiBase}/${form.id}` : apiBase, {
        method: isEdit ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload)
      });
      if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error || `API error (${response.status})`);
      const saved = await response.json();
      const savedId: number | null = saved.id ?? form.id ?? null;
      if (saved.id) set("id", saved.id);
      set("status", nextStatus);
      // Automatically upload any staged images now that the request has an id (no separate step needed).
      const hasPendingImages = attachments.some(a => a.file);
      if (hasPendingImages && savedId) {
        try {
          await uploadAttachments(savedId);
          toast(nextStatus === "Draft" ? "Draft saved and images uploaded." : "Request submitted and images uploaded.");
        } catch {
          toast("Request saved, but image upload failed. Try the Upload images button again.");
        }
      } else {
        toast(nextStatus === "Draft" ? "NPD request draft saved." : "NPD request submitted for approval.");
      }
    } catch (error) {
      toast(`Could not save to backend: ${error instanceof Error ? error.message : "Check the API server."}`);
    } finally { setBusy(false); }
  }
  async function decide(decision: "Approved" | "Changes Required") {
    const target = approvals.findIndex(a => a.status === "Pending");
    const next = approvals.map((a, i) => i === target ? { ...a, status: decision === "Approved" ? "Approved" : "Changes Required", comment: form.approvalComment } : a);
    setApprovals(next);
    const nextStatus: RequestStatus = decision === "Approved" ? "Approved" : "Changes Required";
    if (form.id) {
      try {
        const response = await fetch(`${apiBase}/${form.id}/approval`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status: nextStatus, approvalComment: form.approvalComment, approvals: next }) });
        if (!response.ok) throw new Error();
        set("status", nextStatus); toast(decision === "Approved" ? "PED Manager approval recorded." : "Request returned for revision.");
      } catch { toast("Approval changed locally, but the backend update failed. Check the API server."); }
    } else {
      set("status", nextStatus); toast("Decision updated in the form. Save the request to persist it.");
    }
  }
  function newRecord() {
    setForm(makeInitialForm());
    setApprovals([]); setAttachments([]);
  }
  function addFiles(files: FileList | null) {
    if (!files) return;
    const accepted = Array.from(files).filter(file => file.type.startsWith("image/"));
    if (accepted.length !== files.length) toast("Only image files can be attached.");
    setAttachments(old => [...old, ...accepted.map(file => ({ name: file.name, file, preview: URL.createObjectURL(file) }))]);
    setChecklist("images", accepted.length > 0 || form.checklist.images);
  }
  async function uploadAttachments(targetId?: number | null) {
    const id = targetId ?? form.id;
    if (!id || !attachments.some(a => a.file)) return;
    const data = new FormData();
    attachments.forEach(a => { if (a.file) data.append("images", a.file); });
    const response = await fetch(`${apiBase}/${id}/attachments`, { method: "POST", body: data });
    if (!response.ok) throw new Error("Attachment upload failed");
    const saved = await response.json();
    setAttachments(old => old.filter(a => !a.file).concat((saved.attachments || []).map((a: Attachment) => ({ ...a, url: a.url }))));
  }
  const checklistItems: { key: keyof RequestForm["checklist"]; label: string }[] = [
    { key: "brief", label: "Customer brief attached" }, { key: "images", label: "Reference images available" },
    { key: "cost", label: "Target cost confirmed" }, { key: "compliance", label: "Compliance requirements reviewed" }
  ];

  return <div className="space-y-5 text-[#243447]">
    {/* Request meta row — the page title/New button are provided by the app shell header. */}
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="text-[11px] text-[#718096]">Request ID: <span className="font-semibold text-[#527da4]">{form.requestCode}</span></div>
      <div className="flex items-center gap-3">
        <Badge tone={statusTone}>{form.status}</Badge>
        <Button variant="primary" onClick={newRecord}>＋ New NPD Request</Button>
      </div>
    </div>

    {/* Keep the mockup's numbered order: 1 and 3 on the left, 2 and checklist on the right. */}
    <div className="grid items-start gap-4 xl:grid-cols-2">
      <div className="space-y-4">
        <Card title="1. Request details">
          <div className="grid gap-x-3 gap-y-3 sm:grid-cols-2">
            <Field label="Customer / Brand"><select className={inputClass} value={form.customer} onChange={e => set("customer", e.target.value)}><option value="">{customers.length ? "Select customer / brand" : "No customers in master data"}</option>{customers.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}</select></Field>
            <Field label="Product category"><select className={inputClass} value={form.category} onChange={e => set("category", e.target.value)}><option value="">Select category</option>{["Sports footwear", "Casual footwear", "Formal footwear", "Safety footwear", "Other"].map(v => <option key={v}>{v}</option>)}</select></Field>
            <Field label="Request type"><select className={inputClass} value={form.requestType} onChange={e => set("requestType", e.target.value)}><option value="">Select request type</option>{["New style", "Style revision", "Customer adaptation"].map(v => <option key={v}>{v}</option>)}</select></Field>
            <Field label="Target sample date"><input type="date" className={inputClass} value={form.targetDate} onChange={e => set("targetDate", e.target.value)} /></Field>
            <Field label="Customer style reference"><input className={inputClass} value={form.customerStyle} onChange={e => set("customerStyle", e.target.value)} /></Field>
            <Field label="Priority"><select className={inputClass} value={form.priority} onChange={e => set("priority", e.target.value)}>{["Normal", "High", "Critical"].map(v => <option key={v}>{v}</option>)}</select></Field>
            <div className="sm:col-span-2"><Field label="Product description / brief"><textarea rows={3} className={inputClass} value={form.description} onChange={e => set("description", e.target.value)} /></Field></div>
          </div>
        </Card>

        <Card title="3. Approval workflow">
          <div className="divide-y divide-[#edf1f5]">
            {approvals.length === 0 && <div className="py-4 text-[11px] text-[#718096]">No approval steps yet. The approval chain is recorded against the request once it is saved and routed.</div>}
            {approvals.map((a, i) => <div key={a.id} className="flex items-center gap-3 py-3.5 first:pt-0 last:pb-0">
              <div className={`grid h-6 w-6 shrink-0 place-items-center rounded-full text-[11px] font-bold ${a.status === "Approved" ? "bg-[#dff2e7] text-[#26734e]" : "bg-[#e7edf3] text-[#4c6b88]"}`}>{a.status === "Approved" ? <CheckCircle2 size={15} /> : i + 1}</div>
              <div className="min-w-0 flex-1"><div className="text-[12px] font-bold text-[#243447]">{a.role}</div><div className="mt-0.5 text-[11px] text-[#718096]">{a.approver}</div></div>
              <Badge tone={tone(a.status)}>{a.status}</Badge>
            </div>)}
          </div>
          <div className="mt-3"><Field label="Approval comment"><textarea rows={3} className={inputClass} placeholder="Enter review comments or required changes" value={form.approvalComment} onChange={e => set("approvalComment", e.target.value)} /></Field></div>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button variant="primary" onClick={() => void decide("Approved")} disabled={!approvals.some(a => a.status === "Pending")}>Approve</Button>
            <button className="rounded-lg border border-[#dce4ec] bg-white px-3.5 py-2 text-[11px] font-bold text-[#b54747] hover:bg-rose-50 disabled:opacity-40" disabled={!approvals.some(a => a.status === "Pending")} onClick={() => void decide("Changes Required")}>Return / Reject</button>
            <Button onClick={() => void save("Submitted")} disabled={busy}>{busy ? "Submitting…" : "Submit request"}</Button>
          </div>
        </Card>
      </div>

      <div className="space-y-4">
        <Card title="2. Shoe images & references">
          <div className="grid gap-3 sm:grid-cols-2">
            {attachments.length === 0 && <div className="sm:col-span-2 flex min-h-[200px] flex-col items-center justify-center rounded-xl border border-dashed border-[#c6d2de] bg-[#f8fafc] p-5 text-center"><ShoeIllustration /><div className="mt-2 text-[12px] font-bold text-[#344d65]">No images attached yet</div><div className="mt-0.5 text-[10px] text-[#718096]">Attach reference shoe photos or design sketches below.</div></div>}
            {attachments.map((a, i) => <div key={`${a.name}-${i}`} className="relative flex min-h-[190px] flex-col items-center justify-center overflow-hidden rounded-xl border border-[#dce4ec] bg-[#f8fafc] p-3 text-center">{a.preview || a.url ? <img src={a.preview || a.url} alt={a.name} className="h-[135px] w-full object-contain" /> : <FileImage size={42} className="text-[#527da4]" />}<div className="mt-2 max-w-full truncate text-[11px] font-semibold">{a.name}</div><button aria-label="Remove attachment" className="absolute right-2 top-2 rounded-full bg-white p-1.5 text-[#718096] shadow" onClick={() => setAttachments(old => old.filter((_, j) => i !== j))}><X size={13} /></button></div>)}
          </div>
          <input ref={fileRef} type="file" accept="image/*" multiple className="hidden" onChange={e => addFiles(e.target.files)} />
          <div className="mt-3 flex flex-wrap gap-2">
            <Button onClick={() => fileRef.current?.click()}><span className="inline-flex items-center gap-2"><ImagePlus size={14} /> Attach / capture images</span></Button>
            {attachments.some(a => a.file) && <Button variant="primary" onClick={() => { if (!form.id) { toast("Submit the request first, then upload images."); return; } void uploadAttachments().then(() => toast("Images uploaded.")).catch(() => toast("Image upload failed. Check the backend.")); }}><Paperclip size={14} /> Upload images</Button>}
          </div>
          <p className="mt-3 text-[11px] leading-relaxed text-[#718096]">Store original image, view type, version, uploader and upload date. Link sample photos to each sample revision.</p>
        </Card>

        <Card title="Request checklist">
          <div className="divide-y divide-[#edf1f5]">
            {checklistItems.map(item => <label key={item.key} className="flex cursor-pointer items-center gap-3 py-3 first:pt-0 last:pb-0 text-[12px] text-[#34465a]"><input type="checkbox" checked={form.checklist[item.key]} onChange={e => setChecklist(item.key, e.target.checked)} className="h-4 w-4 rounded border-[#ccd6e0] accent-[#527da4]" />{item.label}</label>)}
          </div>
        </Card>
      </div>
    </div>
  </div>;
}
