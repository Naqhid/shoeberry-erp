import MasterFormPage from "./MasterFormPage";
export default function MaterialComponentsPage() { return <MasterFormPage title="Material / Components" endpoint="plm_material_components" fields={[
{ label: "Material code", name: "code", type: "text" },
{ label: "Description", name: "description", type: "textarea" },
{ label: "Image / swatch reference", name: "image_swatch_reference", type: "text" }
]} />; }
