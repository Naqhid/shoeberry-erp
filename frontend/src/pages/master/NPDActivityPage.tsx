import MasterFormPage from "./MasterFormPage";
export default function NPDActivityPage() { return <MasterFormPage title="NPD Activity" endpoint="plm_npd_activities" fields={[
{ label: "Activity code", name: "code", type: "text" },
{ label: "Activity name", name: "name", type: "text" },
{ label: "Standard lead time (days)", name: "standard_lead_time_days", type: "number" }
]} />; }
