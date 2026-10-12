import MasterFormPage from "./MasterFormPage";
export default function SupplierPage() { return <MasterFormPage title="Supplier" endpoint="plm_supplier_master" fields={[
{ label: "Supplier code", name: "code", type: "text" },
{ label: "Supplier name", name: "name", type: "text" },
{ label: "Approved material categories", name: "approved_material_categories", type: "textarea" }
]} />; }
