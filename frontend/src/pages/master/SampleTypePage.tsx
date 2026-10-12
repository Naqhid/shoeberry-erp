import MasterFormPage from "./MasterFormPage";
export default function SampleTypePage() { return <MasterFormPage title="Sample Type" endpoint="plm_sample_types" fields={[
{ label: "Sample type code", name: "code", type: "text" },
{ label: "Description", name: "description", type: "textarea" },
{ label: "Default quantity (pairs)", name: "default_quantity_pairs", type: "number" }
]} />; }
