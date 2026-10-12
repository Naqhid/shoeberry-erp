import MasterFormPage from "./MasterFormPage";
export default function PEDSetupPage() { return <MasterFormPage title="PED Setup" endpoint="plm_ped_setup" fields={[
{ label: "Setup code", name: "code", type: "text" },
{ label: "Setup name", name: "name", type: "text" },
{ label: "Business unit", name: "business_unit", type: "text" }
]} />; }
