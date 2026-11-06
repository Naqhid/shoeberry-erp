import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { Check, ChevronDown, Plus, Search } from "lucide-react";
import { masterToSlug } from "../nav";

export type SelectOption = string | { label: string; value: string };

type Props = {
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  /** Master Data page title (e.g. "Unit of Measure"). When set, an "Add new" link to that master is shown. */
  master?: string;
  disabled?: boolean;
  className?: string;
  ariaLabel?: string;
};

type Pos = { left: number; top: number; width: number; openUp: boolean };
const POPUP_HEIGHT = 300; // approx. max height of the popup, used to decide whether to open upwards

const norm = (o: SelectOption) => (typeof o === "string" ? { label: o, value: o } : o);

// Searchable dropdown with an optional "+ Add new" shortcut to the matching Master Data page.
// The popup is rendered in a portal (fixed position) so table/card overflow can't clip it.
export default function SearchSelect({ value, onChange, options, placeholder = "Select", master, disabled, className = "", ariaLabel }: Props) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [pos, setPos] = useState<Pos | null>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const items = useMemo(() => options.map(norm), [options]);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? items.filter(o => o.label.toLowerCase().includes(q)) : items;
  }, [items, query]);
  const selected = items.find(o => o.value === value);
  const display = selected?.label ?? value;

  // Position the popup under (or above, if there is no room) the trigger button.
  const place = () => {
    const r = btnRef.current?.getBoundingClientRect();
    if (!r) return;
    const openUp = window.innerHeight - r.bottom < POPUP_HEIGHT && r.top > window.innerHeight - r.bottom;
    setPos({ left: r.left, top: openUp ? r.top - 4 : r.bottom + 4, width: Math.max(r.width, 220), openUp });
  };

  useLayoutEffect(() => { if (open) place(); }, [open]);

  useEffect(() => {
    if (!open) return;
    searchRef.current?.focus();
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!btnRef.current?.contains(t) && !popRef.current?.contains(t)) setOpen(false);
    };
    const onMove = () => place();
    document.addEventListener("mousedown", onDown);
    window.addEventListener("resize", onMove);
    window.addEventListener("scroll", onMove, true); // capture: also catches scrolling inside containers
    return () => {
      document.removeEventListener("mousedown", onDown);
      window.removeEventListener("resize", onMove);
      window.removeEventListener("scroll", onMove, true);
    };
  }, [open]);

  const close = () => { setOpen(false); setQuery(""); };
  const pick = (v: string) => { onChange(v); close(); btnRef.current?.focus(); };
  const addNew = () => { close(); if (master && masterToSlug[master]) navigate(`/master-data/${masterToSlug[master]}`); };

  const popup = open && pos && createPortal(
    <div ref={popRef}
      style={{ position: "fixed", left: pos.left, width: pos.width, ...(pos.openUp ? { bottom: window.innerHeight - pos.top } : { top: pos.top }) }}
      className="z-[1000] rounded-lg border border-[#ccd6e0] bg-white text-[#243447] shadow-lg">
      <div className="flex items-center gap-2 border-b border-[#edf1f5] px-2.5">
        <Search size={13} className="text-[#718096]" />
        <input ref={searchRef} value={query} onChange={e => setQuery(e.target.value)} placeholder="Search…" aria-label="Search options"
          onKeyDown={e => { if (e.key === "Escape") close(); if (e.key === "Enter") { e.preventDefault(); if (filtered[0]) pick(filtered[0].value); } }}
          className="w-full py-2 text-[12px] outline-none" />
      </div>
      <ul role="listbox" className="max-h-52 overflow-y-auto py-1">
        {value && <li><button type="button" onClick={() => pick("")} className="w-full px-3 py-1.5 text-left text-[12px] text-[#718096] hover:bg-[#f4f7fa]">Clear selection</button></li>}
        {filtered.length === 0 && <li className="px-3 py-2 text-[12px] text-[#718096]">{items.length ? "No matches" : "No records in master data"}</li>}
        {filtered.map(o => <li key={o.value} role="option" aria-selected={o.value === value}>
          <button type="button" onClick={() => pick(o.value)} className={`flex w-full items-center justify-between gap-2 px-3 py-1.5 text-left text-[12px] hover:bg-[#f4f7fa] ${o.value === value ? "font-semibold text-[#142b45]" : "text-[#243447]"}`}>
            <span className="truncate">{o.label}</span>{o.value === value && <Check size={13} className="shrink-0 text-[#527da4]" />}
          </button>
        </li>)}
      </ul>
      {master && <button type="button" onClick={addNew} className="flex w-full items-center gap-1.5 border-t border-[#edf1f5] px-3 py-2 text-left text-[12px] font-semibold text-[#527da4] hover:bg-blue-50">
        <Plus size={13} /> Add new <span className="font-normal text-[#718096]">· {master}</span>
      </button>}
    </div>,
    document.body,
  );

  return <>
    <button ref={btnRef} type="button" disabled={disabled} aria-label={ariaLabel} aria-haspopup="listbox" aria-expanded={open}
      onClick={() => (open ? close() : setOpen(true))} onKeyDown={e => { if (e.key === "Escape") close(); }}
      className={`flex items-center justify-between gap-2 text-left disabled:cursor-not-allowed disabled:opacity-60 ${className}`}>
      <span className={`truncate ${display ? "" : "text-[#8a97a5]"}`}>{display || placeholder}</span>
      <ChevronDown size={14} className="shrink-0 text-[#718096]" />
    </button>
    {popup}
  </>;
}
