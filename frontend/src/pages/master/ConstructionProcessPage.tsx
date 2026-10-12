import MasterFormPage from "./MasterFormPage";
export default function ConstructionProcessPage() { return <MasterFormPage title="Construction / Process" endpoint="plm_construction_processes" fields={[
{ label: "Construction code", name: "code", type: "text" },
{ label: "Construction type", name: "construction_type", type: "text" },
{ label: "Operation sequence", name: "operation_sequence", type: "textarea" }
]} />; }
