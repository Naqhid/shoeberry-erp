import MasterFormPage from "./MasterFormPage";
export default function UnitOfMeasurePage() { return <MasterFormPage title="Unit of Measure" endpoint="plm_uom_master" fields={[
{ label: "UOM code", name: "code", type: "text" },
{ label: "Description", name: "description", type: "text" },
{ label: "Conversion factor", name: "conversion_factor", type: "number" }
]} />; }
