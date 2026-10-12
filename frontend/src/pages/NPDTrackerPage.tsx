import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Filter, RefreshCw } from "lucide-react";
import { Badge, Button, Card, Table } from "../components/PageUI";
import { useToast } from "../components/ToastProvider";

type NpdRequest = {
  id: number;
  requestCode: string;
  customer: string;
  category: string;
  requestType: string;
  targetDate: string;
  customerStyle: string;
  priority: string;
  status: string;
  updatedAt?: string;
  createdAt?: string;
};

const tone = (s: string): "green" | "amber" | "red" | "blue" | "gray" =>
  s === "Approved" || s === "Completed" || s === "On Track" ? "green"
  : s === "Overdue" || s === "Rejected" || s === "Changes Required" || s === "Failed" ? "red"
  : s === "Pending Approval" || s === "Pending" || s === "Submitted" || s === "Not Started" ? "amber"
  : s === "In Progress" || s === "Under Evaluation" || s === "Draft" ? "blue"
  : "gray";

const fmtDate = (value?: string) => {
  if (!value) return "—";
  const d = new Date(value);
  return isNaN(d.getTime()) ? value : d.toLocaleDateString(undefined, { day: "2-digit", month: "short", year: "numeric" });
};

export default function NPDTrackerPage() {
  const toast = useToast();
  const navigate = useNavigate();
  const [requests, setRequests] = useState<NpdRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("");
  const [tab, setTab] = useState("All");

  const load = () => {
    setLoading(true);
    fetch("/api/npd-requests?limit=100")
      .then(r => (r.ok ? r.json() : Promise.reject(new Error(`API error (${r.status})`))))
      .then((data: NpdRequest[]) => setRequests(Array.isArray(data) ? data : []))
      .catch((e: Error) => { setRequests([]); toast(e.message || "Could not load NPD requests. Is the API server running?"); })
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  const statuses = useMemo(() => ["All", ...Array.from(new Set(requests.map(r => r.status)))], [requests]);
  const rows = requests.filter(p =>
    (!filter || [p.requestCode, p.customer, p.customerStyle, p.category, p.requestType].join(" ").toLowerCase().includes(filter.toLowerCase()))
    && (tab === "All" || p.status === tab)
  );

  const counts = useMemo(() => ({
    total: requests.length,
    pending: requests.filter(r => ["Submitted", "Pending Approval", "Pending"].includes(r.status)).length,
    approved: requests.filter(r => r.status === "Approved").length,
  }), [requests]);

  const stats: [string, number][] = [["Total requests", counts.total], ["Awaiting approval", counts.pending], ["Approved", counts.approved]];

  return <div className="space-y-5">
    <div className="grid gap-3 sm:grid-cols-3">{stats.map(([label, value]) =>
      <div key={label} className="rounded-xl border border-[#dce4ec] bg-white p-4"><div className="text-[10px] text-[#718096]">{label}</div><div className="mt-1 text-2xl font-bold text-[#142b45]">{loading ? "…" : value}</div></div>
    )}</div>

    <Card title="NPD project tracker" action={<Button onClick={load}><RefreshCw size={13} className="mr-1 inline" /> Refresh</Button>}>
      <div className="mb-4 flex flex-wrap gap-2">
        <input value={filter} onChange={e => setFilter(e.target.value)} placeholder="Search request code, customer, style or category..." className="min-w-48 flex-1 rounded-lg border border-[#dce4ec] px-3 py-2 text-xs" />
        <select value={tab} onChange={e => setTab(e.target.value)} className="rounded-lg border border-[#dce4ec] px-3 py-2 text-xs">{statuses.map(s => <option key={s}>{s}</option>)}</select>
      </div>

      {loading ? <div className="py-10 text-center text-xs text-[#718096]">Loading requests…</div>
      : requests.length === 0 ? <div className="flex flex-col items-center gap-1 py-12 text-center"><Filter size={22} className="text-[#9db0c3]" /><div className="text-sm font-bold text-[#34465a]">No NPD requests yet</div><p className="max-w-md text-xs text-[#718096]">Submitted requests from the NPD Request page will appear here. Create one to get started.</p><Button variant="primary" onClick={() => navigate("/npd-request")}>＋ New NPD Request</Button></div>
      : rows.length === 0 ? <div className="py-10 text-center text-xs text-[#718096]">No requests match your search or filter.</div>
      : <Table
          headers={["Request / Style", "Customer", "Category", "Type", "Target date", "Status", ""]}
          rows={rows.map(p => [
            <><b>{p.requestCode}</b><div className="mt-1 text-[10px] text-[#718096]">{p.customerStyle || "No style ref"}</div></>,
            p.customer || "—",
            p.category || "—",
            p.requestType || "—",
            fmtDate(p.targetDate),
            <Badge tone={tone(p.status)}>{p.status}</Badge>,
            <button onClick={() => navigate(`/npd-request/${p.id}`)} className="rounded-md border border-[#dce4ec] px-2.5 py-1.5 text-[11px] font-semibold text-[#527da4] hover:bg-blue-50">Open</button>
          ])}
        />}
    </Card>
  </div>;
}
