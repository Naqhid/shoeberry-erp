import { useCallback, useEffect, useMemo, useState } from "react";
import { CheckCircle2, Clock3, RefreshCw } from "lucide-react";
import { Badge, Card } from "../components/PageUI";
import { useToast } from "../components/ToastProvider";
import { authFetch, useAuth } from "../auth/AuthContext";
import type { AuthUser } from "../auth/AuthContext";

type Approval = { id?: number; role: string; approver?: string; status: string; comment?: string };
type RequestRow = {
  kind: "NPD" | "Material" | "Tech Spec" | "Tech Pack" | "BOM" | "BOT";
  id: number;
  requestCode: string;
  title: string;
  customer: string;
  status: string;
  approvals: Approval[];
  updatedAt?: string;
};

const tone = (s: string): "green" | "amber" | "red" | "blue" | "gray" =>
  s === "Approved" || s === "Released" || s === "Completed" ? "green"
  : s === "Rejected" || s === "Changes Required" || s === "Overdue" ? "red"
  : s === "Pending Approval" || s === "Pending" || s === "Submitted" ? "amber"
  : s === "In Progress" || s === "Draft" ? "blue" : "gray";

const endpointFor = (kind: RequestRow["kind"]) =>
  kind === "NPD" ? "/api/npd-requests" : kind === "Material" ? "/api/material-requests" : kind === "Tech Spec" ? "/api/tech-specifications"
  : kind === "BOM" || kind === "BOT" ? "/api/bom/headers" : "/api/tech-packs";

function canUserActOn(r: RequestRow, user: AuthUser | null) {
  if (!user?.canApprove) return false;
  const idx = r.approvals.findIndex(a => a.role === user.roleName);
  if (idx < 0) return false;
  const step = r.approvals[idx];
  const priorPending = idx > 0 && r.approvals.slice(0, idx).some(a => a.status !== "Approved");
  return step.status === "Pending" && !priorPending;
}

export default function ApprovalsReleasePage() {
  const toast = useToast();
  const { user } = useAuth();
  const [rows, setRows] = useState<RequestRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState("All");
  const [search, setSearch] = useState("");
  const [comment, setComment] = useState<Record<string, string>>({});

  const load = useCallback(() => {
    setLoading(true);
    Promise.all([
      authFetch("/api/npd-requests?limit=100").then(r => r.ok ? r.json() : []).catch(() => []),
      authFetch("/api/material-requests?limit=100").then(r => r.ok ? r.json() : []).catch(() => []),
      authFetch("/api/tech-specifications?limit=100").then(r => r.ok ? r.json() : []).catch(() => []),
      authFetch("/api/tech-packs?limit=100").then(r => r.ok ? r.json() : []).catch(() => []),
      authFetch("/api/bom/headers").then(r => r.ok ? r.json() : []).catch(() => []),
    ]).then(([npd, mat, spec, pack, headers]) => {
      const npdRows: RequestRow[] = (Array.isArray(npd) ? npd : []).map((r: any) => ({
        kind: "NPD", id: r.id, requestCode: r.requestCode, title: r.customerStyle || r.customer || "—",
        customer: r.customer || "—", status: r.status, approvals: Array.isArray(r.approvals) ? r.approvals : [], updatedAt: r.updatedAt,
      }));
      const matRows: RequestRow[] = (Array.isArray(mat) ? mat : []).map((r: any) => ({
        kind: "Material", id: r.id, requestCode: r.requestCode, title: r.materialName || "—",
        customer: r.customer || r.supplier || "—", status: r.status, approvals: Array.isArray(r.approvals) ? r.approvals : [], updatedAt: r.updatedAt,
      }));
      // Drafts have no approval chain yet, so only submitted tech spec revisions are queued.
      const specRows: RequestRow[] = (Array.isArray(spec) ? spec : []).filter((r: any) => r.status !== "Draft").map((r: any) => ({
        kind: "Tech Spec", id: r.id, requestCode: `${r.styleNumber}-R${String(r.revision).padStart(2, "0")}`, title: r.styleName || "—",
        customer: `Revision ${String(r.revision).padStart(2, "0")}`, status: r.status, approvals: Array.isArray(r.approvals) ? r.approvals : [], updatedAt: r.updatedAt,
      }));
      const packRows: RequestRow[] = (Array.isArray(pack) ? pack : []).filter((r: any) => r.status !== "Draft").map((r: any) => ({
        kind: "Tech Pack", id: r.id, requestCode: `${r.styleNumber}-TP${String(r.revision).padStart(2, "0")}`, title: r.styleName || "—",
        customer: `Revision ${String(r.revision).padStart(2, "0")}`, status: r.status, approvals: Array.isArray(r.approvals) ? r.approvals : [], updatedAt: r.updatedAt,
      }));
      // BOM / BOT main-content records use approvalStatus and a bomType discriminator.
      const headerRows: RequestRow[] = (Array.isArray(headers) ? headers : [])
        .filter((r: any) => r.approvalStatus && r.approvalStatus !== "Draft")
        .map((r: any) => ({
          kind: r.bomType === "BOT" ? "BOT" : "BOM", id: r.id,
          requestCode: `${r.bomType}-${r.article}`, title: r.article,
          customer: `${r.season || "—"} · Rev ${r.revision}`, status: r.approvalStatus,
          approvals: Array.isArray(r.approvals) ? r.approvals : [], updatedAt: r.updatedAt,
        }));
      setRows([...npdRows, ...matRows, ...specRows, ...packRows, ...headerRows]);
    }).finally(() => setLoading(false));
  }, []);

  useEffect(() => { load(); }, [load]);

  const filtered = useMemo(() => rows.filter(r =>
    (category === "All" || r.kind === category) &&
    (!search || [r.requestCode, r.title, r.customer, r.status].join(" ").toLowerCase().includes(search.toLowerCase()))
  ), [rows, category, search]);

  const stats = useMemo(() => ({
    awaiting: rows.filter(r => ["Submitted", "Pending Approval"].includes(r.status)).length,
    approved: rows.filter(r => r.status === "Approved" || r.status === "Released").length,
    mine: rows.filter(r => canUserActOn(r, user)).length,
  }), [rows, user]);

  function myStepInfo(r: RequestRow) {
    const idx = r.approvals.findIndex(a => a.role === user?.roleName);
    const step = idx >= 0 ? r.approvals[idx] : null;
    const priorPending = idx > 0 && r.approvals.slice(0, idx).some(a => a.status !== "Approved");
    const canAct = Boolean(user?.canApprove && step && step.status === "Pending" && !priorPending);
    return { idx, step, canAct, priorPending };
  }

  async function decide(r: RequestRow, decision: "Approved" | "Changes Required") {
    const { idx, canAct } = myStepInfo(r);
    if (!canAct) { toast("You can't act on this step yet.", "error"); return; }
    const key = `${r.kind}-${r.id}`;
    const next = r.approvals.map((a, i) => i === idx
      ? { ...a, status: decision, approver: user?.employeeName || a.approver, comment: comment[key] || "" }
      : a);
    const allApproved = next.every(a => a.status === "Approved");
    const nextStatus = decision === "Changes Required" ? "Changes Required" : allApproved ? "Approved" : "Pending Approval";
    try {
      const res = await authFetch(`${endpointFor(r.kind)}/${r.id}/approval`, {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus, approvalComment: comment[key] || "", approvals: next }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || "Approval failed");
      toast(decision === "Approved" ? `${user?.roleName} approval recorded.` : "Returned for revision.");
      setComment(c => ({ ...c, [key]: "" }));
      load();
    } catch (e) { toast(e instanceof Error ? e.message : "Backend update failed.", "error"); }
  }

  return <div className="space-y-5">
    <div className="grid gap-4 sm:grid-cols-3">
      {[["Awaiting approval", stats.awaiting, "Across all categories"], ["Approved", stats.approved, "Completed workflows"], ["Needs your action", stats.mine, `As ${user?.roleName || "—"}`]].map(([a, b, c]) =>
        <div key={String(a)} className="rounded-xl border border-[#dce4ec] bg-white p-4"><div className="text-[10px] text-[#718096]">{a}</div><div className="mt-1 text-2xl font-bold text-[#142b45]">{loading ? "…" : b}</div><div className="mt-1 text-[10px] text-[#718096]">{c}</div></div>)}
    </div>

    <Card title="Approval queue" action={<button onClick={load} className="rounded-lg border border-[#dce4ec] bg-white px-3 py-2 text-[11px] font-bold text-[#34465a] hover:bg-slate-50"><RefreshCw size={13} className="mr-1 inline" /> Refresh</button>}>
      <div className="mb-4 flex flex-wrap gap-2">
        <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search request code, style, material or customer..." className="min-w-48 flex-1 rounded-lg border border-[#dce4ec] px-3 py-2 text-xs outline-none" />
        <select value={category} onChange={e => setCategory(e.target.value)} className="rounded-lg border border-[#dce4ec] px-3 py-2 text-xs">
          <option value="All">All categories</option>
          <option value="NPD">NPD</option>
          <option value="Material">Material</option>
          <option value="Tech Spec">Tech Specification</option>
          <option value="Tech Pack">Tech Pack</option>
          <option value="BOM">BOM</option>
          <option value="BOT">BOT</option>
        </select>
      </div>

      {loading ? <div className="py-10 text-center text-xs text-[#718096]">Loading approvals…</div>
      : filtered.length === 0 ? <div className="py-12 text-center text-xs text-[#718096]">No requests found for this filter.</div>
      : <div className="space-y-3">
          {filtered.map(r => {
            const { step, canAct, priorPending, idx } = myStepInfo(r);
            const key = `${r.kind}-${r.id}`;
            return <div key={key} className="rounded-xl border border-[#e1e8ef] p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${r.kind === "NPD" ? "bg-[#e4edf6] text-[#173b5c]" : r.kind === "Material" ? "bg-[#f3ebdc] text-[#8a5b0e]" : r.kind === "Tech Spec" ? "bg-[#e3f1ea] text-[#24734e]" : r.kind === "BOM" || r.kind === "BOT" ? "bg-[#e7eef2] text-[#2c5566]" : "bg-[#eee8f7] text-[#5b3f8f]"}`}>{r.kind}</span>
                    <b className="text-[13px] text-[#142b45]">{r.requestCode}</b>
                  </div>
                  <div className="mt-1 text-[12px] text-[#34465a]">{r.title} <span className="text-[#8795a5]">· {r.customer}</span></div>
                </div>
                <Badge tone={tone(r.status)}>{r.status}</Badge>
              </div>

              <div className="mt-3 flex flex-wrap gap-2">
                {r.approvals.length === 0 ? <span className="text-[11px] text-[#8795a5]">No approval steps recorded yet.</span>
                : r.approvals.map((a, i) => <span key={i} className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] ${a.status === "Approved" ? "border-emerald-200 bg-emerald-50 text-emerald-700" : a.status === "Changes Required" ? "border-rose-200 bg-rose-50 text-rose-700" : "border-[#dce4ec] bg-[#f8fafc] text-[#526274]"}`}>
                    {a.status === "Approved" ? <CheckCircle2 size={13} /> : <Clock3 size={13} />}
                    <b>{a.role}</b>{a.approver && a.approver !== "—" ? ` · ${a.approver}` : ""} · {a.status}
                  </span>)}
              </div>

              {idx >= 0 && (canAct ? <div className="mt-3 flex flex-wrap items-center gap-2">
                  <input value={comment[key] || ""} onChange={e => setComment(c => ({ ...c, [key]: e.target.value }))} placeholder="Approval comment (optional)" className="min-w-48 flex-1 rounded-lg border border-[#dce4ec] px-3 py-2 text-xs outline-none" />
                  <button onClick={() => void decide(r, "Approved")} className="rounded-lg bg-[#142b45] px-4 py-2 text-[11px] font-bold text-white hover:bg-[#203e5d]">Approve</button>
                  <button onClick={() => void decide(r, "Changes Required")} className="rounded-lg border border-[#dce4ec] bg-white px-4 py-2 text-[11px] font-bold text-[#b54747] hover:bg-rose-50">Return / Reject</button>
                </div>
                : <div className="mt-3 text-[11px] text-[#8795a5]">{step?.status !== "Pending" ? `You already recorded: ${step?.status}.` : priorPending ? "Waiting on an earlier approver." : ""}</div>)}
            </div>;
          })}
        </div>}
    </Card>
  </div>;
}
