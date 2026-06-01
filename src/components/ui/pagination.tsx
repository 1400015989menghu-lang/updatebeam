"use client";

import { useEffect, useState, type ReactNode } from "react";

const DEFAULT_PAGE_SIZE_OPTIONS = [10, 20, 50, 100];

function pageWindow(current: number, count: number): (number | "…")[] {
  if (count <= 7) {
    return Array.from({ length: count }, (_, i) => i + 1);
  }
  const pages: (number | "…")[] = [1];
  if (current > 4) {
    pages.push("…");
  }
  const start = Math.max(2, current - 1);
  const end = Math.min(count - 1, current + 1);
  for (let i = start; i <= end; i += 1) {
    pages.push(i);
  }
  if (current < count - 3) {
    pages.push("…");
  }
  pages.push(count);
  return pages;
}

function PagerControls({
  total,
  page,
  pageSize,
  pageCount,
  pageSizeOptions,
  onPageChange,
  onPageSizeChange,
}: {
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
  pageSizeOptions: number[];
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
}) {
  const start = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const end = Math.min(total, page * pageSize);
  const navButton =
    "inline-flex h-8 min-w-8 items-center justify-center rounded-md border border-input bg-card px-2 text-[13px] font-medium text-foreground transition hover:bg-muted disabled:cursor-not-allowed disabled:opacity-40";

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-5 py-3">
      <div className="flex items-center gap-2 text-[12.5px] text-muted-foreground">
        <label className="flex items-center gap-2">
          <span>Rows per page</span>
          <select
            value={pageSize}
            onChange={(event) => onPageSizeChange(Number(event.target.value))}
            className="h-8 rounded-md border border-input bg-card px-2 text-[13px] text-foreground focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/20"
          >
            {pageSizeOptions.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </label>
        <span className="tabular-nums">
          {start}–{end} of {total}
        </span>
      </div>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          className={navButton}
          onClick={() => onPageChange(page - 1)}
          disabled={page <= 1}
          aria-label="Previous page"
        >
          ‹
        </button>
        {pageWindow(page, pageCount).map((entry, index) =>
          entry === "…" ? (
            <span
              key={`gap-${index}`}
              className="px-1 text-[13px] text-muted-foreground"
            >
              …
            </span>
          ) : (
            <button
              key={entry}
              type="button"
              onClick={() => onPageChange(entry)}
              aria-current={entry === page ? "page" : undefined}
              className={
                entry === page
                  ? "inline-flex h-8 min-w-8 items-center justify-center rounded-md bg-primary px-2 text-[13px] font-semibold text-primary-foreground"
                  : navButton
              }
            >
              {entry}
            </button>
          ),
        )}
        <button
          type="button"
          className={navButton}
          onClick={() => onPageChange(page + 1)}
          disabled={page >= pageCount}
          aria-label="Next page"
        >
          ›
        </button>
      </div>
    </div>
  );
}

function usePagination(total: number, initialPageSize: number) {
  const [pageSize, setPageSize] = useState(initialPageSize);
  const [page, setPage] = useState(1);
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const current = Math.min(page, pageCount);

  useEffect(() => {
    if (page > pageCount) {
      setPage(pageCount);
    }
  }, [page, pageCount]);

  function changePageSize(size: number) {
    setPageSize(size);
    setPage(1);
  }

  return {
    page: current,
    pageSize,
    pageCount,
    setPage,
    changePageSize,
    start: (current - 1) * pageSize,
  };
}

/**
 * Client-side paginated table. Pass the <thead> row as `head` and the full
 * array of <tr> row elements as `rows`; the component slices the array and
 * renders a bottom pager with a configurable rows-per-page selector.
 */
export function PaginatedTable({
  head,
  rows,
  colSpan,
  emptyState = "No records yet.",
  pageSizeOptions = DEFAULT_PAGE_SIZE_OPTIONS,
  initialPageSize = 20,
  tableClassName = "w-full border-collapse text-sm",
}: {
  head: ReactNode;
  rows: ReactNode[];
  colSpan: number;
  emptyState?: ReactNode;
  pageSizeOptions?: number[];
  initialPageSize?: number;
  tableClassName?: string;
}) {
  const total = rows.length;
  const { page, pageSize, pageCount, setPage, changePageSize, start } =
    usePagination(total, initialPageSize);
  const visible = rows.slice(start, start + pageSize);

  return (
    <div>
      <div className="overflow-x-auto">
        <table className={tableClassName}>
          <thead>{head}</thead>
          <tbody>
            {total ? (
              visible
            ) : (
              <tr>
                <td
                  colSpan={colSpan}
                  className="px-4 py-14 text-center text-sm text-muted-foreground"
                >
                  {emptyState}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {total > 0 ? (
        <PagerControls
          total={total}
          page={page}
          pageSize={pageSize}
          pageCount={pageCount}
          pageSizeOptions={pageSizeOptions}
          onPageChange={setPage}
          onPageSizeChange={changePageSize}
        />
      ) : null}
    </div>
  );
}

/**
 * Client-side paginated stack of card/list items. Pass the full array of item
 * elements as `items`; the component slices and renders a bottom pager.
 */
export function PaginatedList({
  items,
  emptyState,
  pageSizeOptions = DEFAULT_PAGE_SIZE_OPTIONS,
  initialPageSize = 20,
  itemsClassName = "space-y-3",
}: {
  items: ReactNode[];
  emptyState?: ReactNode;
  pageSizeOptions?: number[];
  initialPageSize?: number;
  itemsClassName?: string;
}) {
  const total = items.length;
  const { page, pageSize, pageCount, setPage, changePageSize, start } =
    usePagination(total, initialPageSize);
  const visible = items.slice(start, start + pageSize);

  if (!total) {
    return <>{emptyState}</>;
  }

  return (
    <div className="space-y-4">
      <div className={itemsClassName}>{visible}</div>
      <div className="rounded-lg border border-border bg-card shadow-sm">
        <PagerControls
          total={total}
          page={page}
          pageSize={pageSize}
          pageCount={pageCount}
          pageSizeOptions={pageSizeOptions}
          onPageChange={setPage}
          onPageSizeChange={changePageSize}
        />
      </div>
    </div>
  );
}
