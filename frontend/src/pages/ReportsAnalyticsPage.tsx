import { useToast } from "../components/ToastProvider";

// Reports & Analytics landing: a grid of report launch cards. Matches the prototype mockup —
// each card has a title, a short description and a dark "Open report" button.
type Report = { title: string; description: string; cta?: string };

const reports: Report[] = [
  { title: "Planning report · Gantt chart", description: "Visual schedule of sample-development activities, owners, dates and status by style.", cta: "Open Gantt report" },
  { title: "NPD stage-wise WIP", description: "Projects by stage, customer, category and owner." },
  { title: "Critical path & overdue tasks", description: "Planned vs actual dates, delayed dependencies and aging." },
  { title: "Sample cycle time", description: "Days from request to sample dispatch and approval." },
  { title: "Material development status", description: "Swatches, lab dips, test status and readiness." },
  { title: "Customer approval pending", description: "Samples awaiting customer decisions and follow-up owner." },
  { title: "Revision & change history", description: "Style, specification, BOM and tech pack changes." },
  { title: "First-time sample approval", description: "Pass rates, revisions and quality feedback." },
  { title: "Production release readiness", description: "Mandatory gate completion and blockers." },
];

export default function ReportsAnalyticsPage() {
  const toast = useToast();
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      {reports.map(r => (
        <section key={r.title} className="rounded-xl border border-[#dce4ec] bg-white p-6">
          <h3 className="text-[15px] font-bold text-[#243447]">{r.title}</h3>
          <p className="mt-2 text-[12px] leading-relaxed text-[#718096]">{r.description}</p>
          <button
            onClick={() => toast(`${r.title}: report ready to open.`, "info")}
            className="mt-5 rounded-lg bg-[#142b45] px-4 py-2.5 text-[11px] font-bold text-white transition hover:bg-[#203e5d]"
          >
            {r.cta || "Open report"}
          </button>
        </section>
      ))}
    </div>
  );
}
