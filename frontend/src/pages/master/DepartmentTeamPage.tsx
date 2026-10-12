import MasterFormPage from "./MasterFormPage";
export default function DepartmentTeamPage() { return <MasterFormPage title="Department / Team" endpoint="plm_department_teams" fields={[
{ label: "Department code", name: "code", type: "text" },
{ label: "Department name", name: "name", type: "text" },
{ label: "Department head", name: "department_head", type: "text" }
]} />; }
