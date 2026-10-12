import MasterFormPage from "./MasterFormPage";
export default function SizeRangePage() { return <MasterFormPage title="Size Range" endpoint="plm_size_ranges" fields={[
{ label: "Size range code", name: "code", type: "text" },
{ label: "Sizing system", name: "sizing_system", type: "text" },
{ label: "Size values / grading chart", name: "size_values_grading_chart", type: "textarea" }
]} />; }
