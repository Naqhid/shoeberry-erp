import { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import JsBarcode from "jsbarcode";
import { Printer, X } from "lucide-react";

export type TagEntry = { id: number; styleNumber: string; styleName: string; stage: string; size: string };
type Colourway = { styleNumber: string; colourwayCode: string; colourwayName: string; colourReference: string; url: string | null };

const rowsOf = <T,>(d: unknown): T[] => Array.isArray(d) ? (d as T[]) : [];
const NAVY = "#0b2a55";

// Sample tag shown once a sample production entry is Completed. "Print / Save PDF" uses the browser print dialog.
export default function SampleTag({ entry, onClose }: { entry: TagEntry; onClose: () => void }) {
  const [season, setSeason] = useState("");
  const [colour, setColour] = useState<Colourway | null>(null);
  const [qr, setQr] = useState("");
  const barcode = useRef<SVGSVGElement>(null);
  const code = `SB-${entry.styleNumber.replace(/[^A-Za-z0-9]/g, "")}-${String(entry.id).padStart(4, "0")}`;

  useEffect(() => {
    fetch("/api/styles/colourways/all").then(r => (r.ok ? r.json() : [])).catch(() => [])
      .then(d => setColour(rowsOf<Colourway>(d).find(c => c.styleNumber === entry.styleNumber) || null));
    fetch("/api/bom/headers?type=BOM").then(r => (r.ok ? r.json() : [])).catch(() => [])
      .then(d => setSeason(rowsOf<{ article: string; season: string }>(d).find(h => h.article.trim().toLowerCase() === entry.styleNumber.trim().toLowerCase() && h.season)?.season || ""));
  }, [entry.styleNumber]);

  useEffect(() => { void QRCode.toDataURL(code, { margin: 0, width: 240 }).then(setQr); }, [code]);
  useEffect(() => {
    if (barcode.current) JsBarcode(barcode.current, code, { format: "CODE128", displayValue: true, fontSize: 16, height: 56, margin: 0, width: 1.6 });
  }, [code]);

  const swatch = colour && typeof CSS !== "undefined" && CSS.supports("color", colour.colourwayName.toLowerCase()) ? colour.colourwayName.toLowerCase() : "#9aa8b7";
  const rows: [string, React.ReactNode][] = [
    ["Style", entry.styleNumber], ["Article", entry.styleName.toUpperCase()], ["Season", season || "—"], ["Sample Type", entry.stage || "—"],
    ["Size", entry.size || "—"],
    ["Color", <span key="c" className="flex items-center gap-2"><i className="inline-block h-5 w-5 rounded" style={{ background: swatch }} />{colour?.colourwayName || "—"}</span>],
  ];

  return (
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/50 p-4 print:static print:block print:bg-white print:p-0">
      <style>{`@media print{body *{visibility:hidden}#sample-tag,#sample-tag *{visibility:visible}#sample-tag{position:fixed;left:50%;top:0;transform:translateX(-50%)}}`}</style>
      <div className="w-full max-w-[420px]">
        <div className="mb-3 flex justify-end gap-2 print:hidden">
          <button onClick={() => window.print()} className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3.5 py-2 text-[11px] font-bold text-[#142b45] hover:bg-slate-100"><Printer size={14} /> Print / Save PDF</button>
          <button onClick={onClose} className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3.5 py-2 text-[11px] font-bold text-[#142b45] hover:bg-slate-100"><X size={14} /> Close</button>
        </div>

        <div id="sample-tag" className="rounded-[28px] p-[10px] text-[#142b45]" style={{ background: NAVY, width: 380, margin: "0 auto", printColorAdjust: "exact", WebkitPrintColorAdjust: "exact" }}>
          <div className="flex flex-col items-center pb-4 pt-3">
            <div className="mb-3 h-6 w-6 rounded-full bg-white" />
            <img src="/shoeberry-logo.png" alt="Shoeberry Footwear" className="h-14 object-contain" style={{ filter: "brightness(0) invert(1)" }} />
          </div>
          <div className="rounded-[20px] bg-white p-4">
            <div className="grid grid-cols-[1fr_1px_1fr] items-center gap-3">
              <div className="grid h-[130px] place-items-center overflow-hidden rounded-xl border border-[#d9e1ea] bg-white">
                {colour?.url ? <img src={colour.url} alt={entry.styleName} className="max-h-full max-w-full object-contain" /> : <span className="text-[10px] text-[#8795a5]">No style image</span>}
              </div>
              <div className="h-[130px] bg-[#9aa8b7]" />
              <div className="text-center">
                {qr && <img src={qr} alt="QR code" className="mx-auto h-[100px] w-[100px]" />}
                <div className="mt-1 text-[18px] font-bold">{entry.styleNumber}</div>
              </div>
            </div>

            <div className="mt-4 space-y-1">
              {rows.map(([k, v]) => (
                <div key={k} className="grid grid-cols-[110px_1fr] gap-2 text-[14px]">
                  <div className="rounded-md bg-[#eceff3] px-2.5 py-1.5 font-semibold">{k}<span className="float-right">:</span></div>
                  <div className="border-b border-[#d9e1ea] px-1 py-1.5 font-semibold">{v}</div>
                </div>
              ))}
            </div>

            <div className="mt-4 flex justify-center"><svg ref={barcode} /></div>
          </div>
        </div>
      </div>
    </div>
  );
}
