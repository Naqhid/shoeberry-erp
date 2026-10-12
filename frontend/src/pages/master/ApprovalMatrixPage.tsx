import MasterFormPage from "./MasterFormPage";
export default function ApprovalMatrixPage() { return <MasterFormPage title="Approval Matrix" endpoint="plm_approval_matrix" fields={[
{ label: "Workflow", name: "workflow", type: "text" },
{ label: "Approval level", name: "approval_level", type: "number" },
{ label: "Approver role", name: "approver_role", type: "text" }
]} />; }
