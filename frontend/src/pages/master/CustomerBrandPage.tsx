import MasterFormPage from "./MasterFormPage";
export default function CustomerBrandPage() { return <MasterFormPage title="Customer / Brand" endpoint="plm_customer_brand" fields={[
{ label: "Customer code", name: "code", type: "text" },
{ label: "Customer / brand name", name: "name", type: "text" },
{ label: "Customer style numbering rule", name: "customer_style_numbering_rule", type: "textarea" }
]} />; }
