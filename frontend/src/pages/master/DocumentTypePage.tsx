import MasterFormPage from "./MasterFormPage";
export default function DocumentTypePage() { return <MasterFormPage title="Document Type" endpoint="plm_document_types" fields={[
{ label: "Document type code", name: "code", type: "text" },
{ label: "Document type", name: "document_type", type: "text" },
{ label: "Mandatory at stage", name: "mandatory_at_stage", type: "text" }
]} />; }
