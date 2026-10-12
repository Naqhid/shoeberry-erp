import MasterFormPage from "./MasterFormPage";
export default function UserRolePage() { return <MasterFormPage title="User / Role" endpoint="plm_user_role_master" fields={[
{ label: "User ID", name: "user_id", type: "text" },
{ label: "Employee name", name: "employee_name", type: "text" },
{ label: "Department", name: "department", type: "text" }
]} />; }
