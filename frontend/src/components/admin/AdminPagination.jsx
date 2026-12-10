import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export default function AdminPagination({ page, totalPages, onPageChange, total }) {
  if (!totalPages || totalPages <= 1) return null;

  const pages = [];
  const start = Math.max(1, page - 2);
  const end = Math.min(totalPages, page + 2);
  for (let i = start; i <= end; i++) pages.push(i);

  const btn = 'px-3.5 py-2 rounded-lg text-sm font-medium border transition-colors';

  return (
    <div className="flex flex-wrap items-center justify-center gap-2 mt-6">
      <button
        type="button"
        disabled={page <= 1}
        onClick={() => onPageChange(page - 1)}
        className={`${btn} bg-neutral-800 border-neutral-700 text-white hover:bg-neutral-700 disabled:opacity-40 flex items-center gap-1`}
      >
        <ChevronLeft className="w-4 h-4" /> Prev
      </button>
      {start > 1 && <span className="text-neutral-500 text-sm px-1">…</span>}
      {pages.map((p) => (
        <button
          key={p}
          type="button"
          onClick={() => onPageChange(p)}
          className={`${btn} ${p === page ? 'bg-primary-500 border-primary-500 text-white' : 'bg-neutral-800 border-neutral-700 text-neutral-300 hover:bg-neutral-700'}`}
        >
          {p}
        </button>
      ))}
      {end < totalPages && <span className="text-neutral-500 text-sm px-1">…</span>}
      <button
        type="button"
        disabled={page >= totalPages}
        onClick={() => onPageChange(page + 1)}
        className={`${btn} bg-neutral-800 border-neutral-700 text-white hover:bg-neutral-700 disabled:opacity-40 flex items-center gap-1`}
      >
        Next <ChevronRight className="w-4 h-4" />
      </button>
      {typeof total === 'number' && (
        <span className="text-xs text-neutral-500 ml-2">{total} item{total === 1 ? '' : 's'}</span>
      )}
    </div>
  );
}
