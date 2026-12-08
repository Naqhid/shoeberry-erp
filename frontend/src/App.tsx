import { Suspense, lazy, useState } from "react";
import { Navigate, Route, Routes, useLocation, useNavigate, useParams } from "react-router-dom";
import { Bell, LogOut, Menu, PanelLeftClose, PanelLeftOpen, Search, X } from "lucide-react";
import { useAuth } from "./auth/AuthContext";
import LoginPage from "./pages/LoginPage";
const UsersPage = lazy(() => import("./pages/UsersPage"));
const DashboardPage = lazy(() => import("./pages/DashboardPage"));
const NPDTrackerPage = lazy(() => import("./pages/NPDTrackerPage"));
const NPDRequestPage = lazy(() => import("./pages/NPDRequestPage"));
const StyleColourwaysPage = lazy(() => import("./pages/StyleColourwaysPage"));
const SampleMaterialsPage = lazy(() => import("./pages/SampleMaterialsPage"));
const SamplePlanningPage = lazy(() => import("./pages/SamplePlanningPage"));
const TechSpecificationPage = lazy(() => import("./pages/TechSpecificationPage"));
const BomBotPage = lazy(() => import("./pages/BomBotPage"));
const TechPackPage = lazy(() => import("./pages/TechPackPage"));
const SampleProductionPage = lazy(() => import("./pages/SampleProductionPage"));
const TestingQCPage = lazy(() => import("./pages/TestingQCPage"));
const CustomerFeedbackPage = lazy(() => import("./pages/CustomerFeedbackPage"));
const ApprovalsReleasePage = lazy(() => import("./pages/ApprovalsReleasePage"));
const ReportsAnalyticsPage = lazy(() => import("./pages/ReportsAnalyticsPage"));
const GanttReportPage = lazy(() => import("./pages/ReportsAnalyticsPage").then(m => ({ default: m.GanttReportPage })));
const WipReportPage = lazy(() => import("./pages/ReportsAnalyticsPage").then(m => ({ default: m.WipReportPage })));
const CycleTimeReportPage = lazy(() => import("./pages/ReportsAnalyticsPage").then(m => ({ default: m.CycleTimeReportPage })));
const MaterialStatusReportPage = lazy(() => import("./pages/ReportsAnalyticsPage").then(m => ({ default: m.MaterialStatusReportPage })));
const ApprovalPendingReportPage = lazy(() => import("./pages/ReportsAnalyticsPage").then(m => ({ default: m.ApprovalPendingReportPage })));
const RevisionHistoryReportPage = lazy(() => import("./pages/ReportsAnalyticsPage").then(m => ({ default: m.RevisionHistoryReportPage })));
const FirstTimeApprovalReportPage = lazy(() => import("./pages/ReportsAnalyticsPage").then(m => ({ default: m.FirstTimeApprovalReportPage })));
const ReleaseReadinessReportPage = lazy(() => import("./pages/ReportsAnalyticsPage").then(m => ({ default: m.ReleaseReadinessReportPage })));
const CostBreakdownReportPage = lazy(() => import("./pages/ReportsAnalyticsPage").then(m => ({ default: m.CostBreakdownReportPage })));
const StageTrackerReportPage = lazy(() => import("./pages/ReportsAnalyticsPage").then(m => ({ default: m.StageTrackerReportPage })));
const CriticalPathReportPage = lazy(() => import("./pages/ReportsAnalyticsPage").then(m => ({ default: m.CriticalPathReportPage })));
const MasterDataPage = lazy(() => import("./pages/MasterDataPage"));
import { ToastProvider, useToast } from "./components/ToastProvider";
import type { ComponentType } from "react";
import { groups, masterNames, masterToSlug, pageToSlug, slugToMaster, slugToPage } from "./nav";

const BomPage = () => <BomBotPage bomType="BOM" />;
const BotPage = () => <BomBotPage bomType="BOT" />;
const pages: Record<string, ComponentType> = {
 "Dashboard":DashboardPage,"NPD Tracker":NPDTrackerPage,"NPD Request":NPDRequestPage,"Style & Colourways":StyleColourwaysPage,"Sample Materials":SampleMaterialsPage,"Sample Planning":SamplePlanningPage,"Tech Specification":TechSpecificationPage,"BOM":BomPage,"BOT":BotPage,"Tech Pack":TechPackPage,"Sample Production":SampleProductionPage,"Testing & QC":TestingQCPage,"Customer Feedback":CustomerFeedbackPage,"Approvals & Release":ApprovalsReleasePage,"Reports & Analytics":ReportsAnalyticsPage
};
function Shell(){
 const navigate=useNavigate(); const location=useLocation(); const params=useParams(); const {user,logout}=useAuth();
 const [collapsed,setCollapsed]=useState(false); const [mobileOpen,setMobileOpen]=useState(false); const [globalSearch,setGlobalSearch]=useState(""); const toast=useToast();
 // Derive the active page/master from the URL.
 const isMaster=location.pathname.startsWith("/master-data");
 const isNpdRequest=location.pathname.startsWith("/npd-request");
 const isUsers=location.pathname.startsWith("/user-management");
 const isReports=location.pathname.startsWith("/reports-and-analytics");
 const active=isMaster?"Master Data":isNpdRequest?"NPD Request":isUsers?"User Management":isReports?"Reports & Analytics":(slugToPage[location.pathname.replace(/^\//,"")]||"Dashboard");
 // Shell is not rendered by the :master route, so useParams() is empty here.
 // Derive the master slug straight from the pathname (/master-data/<slug>).
 const masterSlug=params.master||location.pathname.split("/")[2]||"";
 const activeMaster=isMaster?(slugToMaster[masterSlug]||masterNames[0]):masterNames[0];
 const masterOpen=isMaster;
 const goTo=(name:string)=>{setMobileOpen(false); if(name==="User Management"){navigate("/user-management");return;} navigate(name==="Master Data"?`/master-data/${masterToSlug[masterNames[0]]}`:`/${pageToSlug[name]||""}`);};
 const goToMaster=(m:string)=>{setMobileOpen(false); navigate(`/master-data/${masterToSlug[m]}`);};
 const iconFor=(name:string)=>{const common="w-[20px] shrink-0 text-center text-[16px] leading-none"; const map:Record<string,string>={"Dashboard":"▦","NPD Tracker":"⌘","NPD Request":"＋","Style & Colourways":"◈","Sample Materials":"▤","Sample Planning":"◷","Tech Specification":"⌗","BOM":"◇","BOT":"⚒","Tech Pack":"▧","Sample Production":"⚒","Testing & QC":"✓","Customer Feedback":"☏","Approvals & Release":"♢","Master Data":"▦","Reports & Analytics":"▥","User Management":"⚇"};return <span className={common}>{map[name]||"◇"}</span>;};
 return <div className="min-h-screen bg-[#f4f7fa] text-[#243447]">
  {mobileOpen&&<button aria-label="Close menu" className="fixed inset-0 z-30 bg-slate-950/40 lg:hidden" onClick={()=>setMobileOpen(false)}/>}
  {/* Full-width dark navy brand header — mirrors the mockup .top bar. */}
  <header className="sticky top-0 z-50 flex flex-wrap items-center justify-between gap-4 bg-[#142b45] px-5 py-3.5 text-white md:px-6">
   <div className="flex items-center gap-3">
    <button className="rounded-lg p-2 text-white/80 hover:bg-white/10 lg:hidden" onClick={()=>setMobileOpen(true)} aria-label="Open menu"><Menu size={20}/></button>
    <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#e6b86b] text-lg font-bold text-[#142b45]">T</div>
    <div className="min-w-0"><div className="text-[16px] font-bold leading-tight tracking-wide">TexNode PLM</div><div className="mt-0.5 text-[9px] tracking-[.14em] text-white/60">PRODUCT LIFECYCLE MANAGEMENT</div></div>
   </div>
   <div className="flex items-center gap-2 md:gap-3">
    <span className="hidden rounded-full bg-white/10 px-3 py-1.5 text-[11px] font-semibold text-white/90 sm:inline-flex">Footwear · PED</span>
    <span className="hidden rounded-full bg-white/10 px-3 py-1.5 text-[11px] font-semibold text-white/90 sm:inline-flex">Prototype · Demo data</span>
    <button className="inline-flex items-center gap-2 rounded-lg bg-white px-3.5 py-2 text-[12px] font-semibold text-[#142b45] hover:bg-[#f0f4f8]" onClick={()=>toast("Notifications: 6 approvals and 3 overdue tasks need attention.")}><Bell size={15}/> Notifications</button>
   </div>
  </header>
  <aside className={`fixed bottom-0 left-0 top-[68px] z-40 flex flex-col border-r border-[#dce4ec] bg-white text-[#243447] transition-all duration-200 ${collapsed?"w-[76px]":"w-[270px]"} ${mobileOpen?"translate-x-0":"-translate-x-full lg:translate-x-0"}`}>
   <div className="flex h-[52px] items-center border-b border-[#dce4ec] px-3"><button className="ml-auto hidden rounded-lg p-1.5 text-[#718096] hover:bg-[#f4f7fa] lg:block" onClick={()=>setCollapsed(v=>!v)} aria-label="Toggle sidebar">{collapsed?<PanelLeftOpen size={18}/>:<PanelLeftClose size={18}/>}</button><button className="ml-auto rounded-lg p-1.5 text-[#718096] hover:bg-[#f4f7fa] lg:hidden" onClick={()=>setMobileOpen(false)} aria-label="Close sidebar"><X size={18}/></button></div>
   <nav className="flex-1 overflow-y-auto px-3 py-4">{groups.map(group=><div key={group.label} className="mb-5"><div className={`mb-2 px-3 text-[9px] font-bold tracking-[.19em] text-[#8795a5] ${collapsed?"text-center":""}`}>{collapsed?"•":group.label}</div>{group.items.map(name=><div key={name}><button title={collapsed?name:undefined} onClick={()=>goTo(name)} className={`mb-1 flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-[12px] transition ${active===name?"bg-[#e4edf6] text-[#173b5c] font-semibold shadow-sm":"text-[#243447] hover:bg-[#f4f7fa] hover:text-[#142b45]"}`}>{iconFor(name)}{!collapsed&&<><span className="flex-1">{name}</span></>}</button>{name==="Master Data"&&masterOpen&&!collapsed&&<div className="ml-4 border-l border-[#dce4ec] py-1 pl-3">{masterNames.map(m=><button key={m} onClick={()=>goToMaster(m)} className={`mb-0.5 block w-full rounded-md px-2.5 py-2 text-left text-[11px] ${active==="Master Data"&&activeMaster===m?"bg-[#e6b86b] font-semibold text-[#142b45]":"text-[#718096] hover:bg-[#f4f7fa] hover:text-white"}`}>{m}</button>)}</div>}</div>)}</div>)}{user?.isAdmin&&<div className="mb-5"><div className={`mb-2 px-3 text-[9px] font-bold tracking-[.19em] text-[#8795a5] ${collapsed?"text-center":""}`}>{collapsed?"•":"ACCESS CONTROL"}</div><button title={collapsed?"User Management":undefined} onClick={()=>goTo("User Management")} className={`mb-1 flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-[12px] transition ${active==="User Management"?"bg-[#e4edf6] text-[#173b5c] font-semibold shadow-sm":"text-[#243447] hover:bg-[#f4f7fa] hover:text-[#142b45]"}`}>{iconFor("User Management")}{!collapsed&&<span className="flex-1">User Management</span>}</button></div>}</nav>
   {!collapsed&&<div className="border-t border-[#dce4ec] p-4"><div className="rounded-xl bg-[#f4f7fa] p-3"><div className="text-[10px] font-semibold text-[#526274]">FOOTWEAR · PED</div><div className="mt-1 text-[10px] text-[#8795a5]">Prototype · Demo data</div></div></div>}
  </aside>
  <div className={`min-h-screen transition-all duration-200 ${collapsed?"lg:ml-[76px]":"lg:ml-[270px]"}`}>
   <div className="flex h-[64px] items-center justify-between border-b border-[#dce4ec] bg-white px-5 md:px-8"><div><h1 className="text-[17px] font-bold text-[#142b45]">{active==="Master Data"?activeMaster:active}</h1><div className="mt-0.5 text-[10px] text-[#718096]">{active==="User Management"?"Access Control / User Management":`Product Development & Engineering / ${active==="Master Data"?`Master Data / ${activeMaster}`:active}`}</div></div><div className="flex items-center gap-3"><label className="hidden items-center gap-2 rounded-lg border border-[#dce4ec] bg-[#f8fafc] px-3 py-2 md:flex"><Search size={15} className="text-[#718096]"/><input value={globalSearch} onChange={e=>setGlobalSearch(e.target.value)} placeholder="Search workspace..." className="w-36 bg-transparent text-xs outline-none placeholder:text-[#8a98a9]"/></label><div className="hidden text-right sm:block"><div className="text-[12px] font-semibold text-[#142b45]">{user?.employeeName}</div><div className="text-[10px] text-[#718096]">{user?.roleName}</div></div><div className="grid h-9 w-9 place-items-center rounded-full bg-[#e8eff6] text-xs font-bold text-[#294967]">{(user?.employeeName||"?").split(" ").map(s=>s[0]).join("").slice(0,2).toUpperCase()}</div><button onClick={logout} title="Sign out" className="rounded-lg border border-[#dce4ec] p-2 text-[#718096] hover:bg-rose-50 hover:text-rose-600" aria-label="Sign out"><LogOut size={16}/></button></div></div>
   <main className="mx-auto max-w-[1600px] p-4 md:p-7"><div className="mb-6 flex flex-wrap items-end justify-between gap-3"><div><div className="mb-1 text-[10px] font-bold uppercase tracking-[.19em] text-[#527da4]">{active==="Master Data"?"MASTER SETUP":active==="User Management"?"ACCESS CONTROL":"PRODUCT LIFECYCLE MANAGEMENT"}</div><h2 className="text-[25px] font-bold tracking-[-.03em] text-[#142b45]">{active==="Master Data"?activeMaster:active}</h2><p className="mt-1 max-w-3xl text-[12px] text-[#718096]">{active==="Master Data"?`Manage ${activeMaster.toLowerCase()} reference data used throughout the footwear development workflow.`:active==="User Management"?"Create and manage user accounts and roles. Roles determine who can approve NPD requests.":pageSubtitle(active)}</p></div>{active!=="Master Data"&&active!=="NPD Request"&&active!=="Style & Colourways"&&active!=="Sample Materials"&&active!=="Sample Planning"&&active!=="Tech Specification"&&active!=="BOM"&&active!=="BOT"&&active!=="Tech Pack"&&active!=="User Management"&&<button onClick={()=>active==="Dashboard"?goTo("NPD Request"):toast(`${active}: ready to create a new record.`)} className="rounded-lg bg-[#142b45] px-4 py-2.5 text-[11px] font-bold text-white shadow-sm hover:bg-[#203e5d]">＋ {active==="Dashboard"?"New NPD Request":`New ${active}`}</button>}</div>
    <Suspense fallback={<div className="py-16 text-center text-sm text-[#718096]">Loading�</div>}>
    <Routes>
     <Route path="/" element={<Navigate to={`/${pageToSlug["Dashboard"]}`} replace/>}/>
     <Route path="/master-data" element={<Navigate to={`/master-data/${masterToSlug[masterNames[0]]}`} replace/>}/>
     <Route path="/master-data/:master" element={<MasterDataPage key={activeMaster} activeMaster={activeMaster} onSelectMaster={goToMaster}/>}/>
     <Route path="/npd-request/:id" element={<NPDRequestById/>}/>
     <Route path={`/${pageToSlug["Reports & Analytics"]}/gantt`} element={<GanttReportPage/>}/>
     <Route path={`/${pageToSlug["Reports & Analytics"]}/npd-wip`} element={<WipReportPage/>}/>
     <Route path={`/${pageToSlug["Reports & Analytics"]}/sample-cycle-time`} element={<CycleTimeReportPage/>}/>
     <Route path={`/${pageToSlug["Reports & Analytics"]}/material-status`} element={<MaterialStatusReportPage/>}/>
     <Route path={`/${pageToSlug["Reports & Analytics"]}/customer-approval-pending`} element={<ApprovalPendingReportPage/>}/>
     <Route path={`/${pageToSlug["Reports & Analytics"]}/revision-history`} element={<RevisionHistoryReportPage/>}/>
     <Route path={`/${pageToSlug["Reports & Analytics"]}/first-time-approval`} element={<FirstTimeApprovalReportPage/>}/>
     <Route path={`/${pageToSlug["Reports & Analytics"]}/release-readiness`} element={<ReleaseReadinessReportPage/>}/>
     <Route path={`/${pageToSlug["Reports & Analytics"]}/stage-tracker`} element={<StageTrackerReportPage/>}/>
     <Route path={`/${pageToSlug["Reports & Analytics"]}/cost-breakdown`} element={<CostBreakdownReportPage/>}/>
     <Route path={`/${pageToSlug["Reports & Analytics"]}/critical-path`} element={<CriticalPathReportPage/>}/>
     {user?.isAdmin&&<Route path="/user-management" element={<UsersPage/>}/>}
     {Object.keys(pages).map(name=><Route key={name} path={`/${pageToSlug[name]}`} element={<RenderPage name={name} pages={pages}/>}/>)}
     <Route path="*" element={<Navigate to={`/${pageToSlug["Dashboard"]}`} replace/>}/>
    </Routes>
    </Suspense>
    <footer className="mt-8 flex flex-wrap items-center justify-between gap-2 border-t border-[#dce4ec] pt-4 text-[10px] text-[#8a98a9]"><span>TexNode PLM · Connected to Master Data API</span><button onClick={()=>goTo("Reports & Analytics")} className="font-bold text-[#527da4] hover:text-[#142b45] hover:underline">View saved data in Reports &amp; Analytics →</button></footer></main>
  </div>
 </div>
}
function RenderPage({name,pages}:{name:string;pages:Record<string,ComponentType>}){const Page=pages[name]||DashboardPage;return <Page key={name}/>;}
function NPDRequestById(){const {id}=useParams();return <NPDRequestPage key={id} requestId={id}/>;}
function pageSubtitle(page:string){const subtitles:Record<string,string>={Dashboard:"A live overview of footwear development, milestones, approvals, and delivery health.","NPD Tracker":"Track every footwear style from request through sample approval and production release.","NPD Request":"Create and route new product development requests through the PED workflow.","Style & Colourways":"Manage style details, seasonal colourways, and customer-specific variants.","Sample Materials":"Coordinate upper, lining, outsole, and component materials for each sample.","Sample Planning":"Plan sample milestones, owners, capacity, and target completion dates.","Tech Specification":"Maintain construction, dimensions, material specifications, and technical requirements.","BOM":"Review the bill of materials for footwear styles.","BOT":"Review the bill of tooling for footwear styles.","Tech Pack":"Compile technical documents and controlled revisions for sample production.","Sample Production":"Monitor sample room work orders, operation progress, and completion dates.","Testing & QC":"Record footwear test requirements, results, and quality disposition.","Customer Feedback":"Capture customer comments, fit feedback, and required revisions.","Approvals & Release":"Manage technical approvals, sign-offs, and controlled release status.","Reports & Analytics":"Review development performance, milestone trends, and delivery metrics."};return subtitles[page]||"Manage footwear product lifecycle information."}
function Gate(){
 const {user,loading}=useAuth();
 if(loading) return <div className="flex min-h-screen items-center justify-center bg-[#f4f7fa] text-sm text-[#718096]">Loading…</div>;
 if(!user) return <LoginPage/>;
 return <Shell/>;
}
export default function App(){return <ToastProvider><Gate/></ToastProvider>}
