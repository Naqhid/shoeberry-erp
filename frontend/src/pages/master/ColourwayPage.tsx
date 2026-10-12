import MasterFormPage from "./MasterFormPage";
export default function ColourwayPage() { return <MasterFormPage title="Colourway" endpoint="plm_colourways" fields={[
{ label: "Colourway code", name: "code", type: "text" },
{ label: "Colourway name", name: "name", type: "text" },
{ label: "Colour reference / Pantone", name: "colour_reference_pantone", type: "text" }
]} />; }
