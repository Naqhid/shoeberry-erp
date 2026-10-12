import MasterFormPage from "./MasterFormPage";
export default function NPDStagePage() { return <MasterFormPage title="NPD Stage" endpoint="plm_npd_stages" fields={[
{ label: "Stage code", name: "code", type: "text" },
{ label: "Stage name", name: "name", type: "text" },
{ label: "Sequence", name: "sequence", type: "number" }
]} />; }
