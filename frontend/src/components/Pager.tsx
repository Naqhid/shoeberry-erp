const PAGE_SIZES = [5, 10, 20, 30, 50];

export type PagerProps = {
  page: number; pageSize: number; total: number; count: number; totalPages: number;
  onPage: (p: number) => void; onPageSize: (n: number) => void;
};

// Page-size selector (default 5) and prev/next controls for server-side paginated lists.
export function Pager({ page, pageSize, total, count, totalPages, onPage, onPageSize }: PagerProps) {
  if (total <= 5 && pageSize === 5) return null; // nothing to paginate yet
  return <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
    <p className="text-[11px] text-[#718096]">Showing {count ? (page - 1) * pageSize + 1 : 0}–{(page - 1) * pageSize + count} of {total}</p>
    <div className="flex items-center gap-2">
      <label className="flex items-center gap-1.5 text-[11px] text-[#718096]">Rows
        <select value={pageSize} onChange={e => onPageSize(Number(e.target.value))} className="rounded-lg border border-[#dce4ec] px-2 py-1.5 text-[11px] outline-none">
          {PAGE_SIZES.map(n => <option key={n} value={n}>{n}</option>)}
        </select>
      </label>
      <button type="button" disabled={page <= 1} onClick={() => onPage(page - 1)} className="rounded-md border border-[#d7e1ec] px-2.5 py-1.5 text-[11px] disabled:opacity-40">Prev</button>
      <span className="text-[11px] text-[#718096]">Page {page} of {totalPages}</span>
      <button type="button" disabled={page >= totalPages} onClick={() => onPage(page + 1)} className="rounded-md border border-[#d7e1ec] px-2.5 py-1.5 text-[11px] disabled:opacity-40">Next</button>
    </div>
  </div>;
}
