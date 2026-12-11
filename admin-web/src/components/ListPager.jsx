import { useEffect, useState } from 'react';

export const ADMIN_PAGE_SIZE = 10;

export function usePagedRows(rows, resetKey) {
  const [page, setPage] = useState(1);

  useEffect(() => {
    setPage(1);
  }, [resetKey]);

  const total = rows.length;
  const totalPages = Math.max(1, Math.ceil(total / ADMIN_PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const start = (safePage - 1) * ADMIN_PAGE_SIZE;

  return {
    page: safePage,
    setPage,
    total,
    pageRows: rows.slice(start, start + ADMIN_PAGE_SIZE),
  };
}

export default function ListPager({ state }) {
  const totalPages = Math.max(1, Math.ceil(state.total / ADMIN_PAGE_SIZE));
  if (state.total <= ADMIN_PAGE_SIZE) return null;

  const from = (state.page - 1) * ADMIN_PAGE_SIZE + 1;
  const to = Math.min(state.total, state.page * ADMIN_PAGE_SIZE);

  return (
    <div className="list-pager">
      <span>
        {from}–{to} of {state.total}
      </span>
      <div className="list-pager-actions">
        <button type="button" disabled={state.page <= 1} onClick={() => state.setPage(state.page - 1)}>
          Previous
        </button>
        <strong>
          Page {state.page} of {totalPages}
        </strong>
        <button type="button" disabled={state.page >= totalPages} onClick={() => state.setPage(state.page + 1)}>
          Next
        </button>
      </div>
    </div>
  );
}
