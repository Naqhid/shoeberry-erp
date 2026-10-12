import MasterFormPage from "./MasterFormPage";
export default function TestStandardPage() { return <MasterFormPage title="Test Standard" endpoint="plm_test_standards" fields={[
{ label: "Test code", name: "code", type: "text" },
{ label: "Test name", name: "name", type: "text" },
{ label: "Acceptance criteria", name: "acceptance_criteria", type: "textarea" }
]} />; }
