export const MOBILE_PAGE_SIZE = 8;

export function pageOf(list, page, pageSize = MOBILE_PAGE_SIZE) {
  const totalPages = Math.max(1, Math.ceil((list?.length || 0) / pageSize));
  const safePage = Math.min(Math.max(1, page || 1), totalPages);
  const start = (safePage - 1) * pageSize;
  return list.slice(start, start + pageSize);
}

export default function MobilePager({ page, total, pageSize = MOBILE_PAGE_SIZE, onChange }) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(Math.max(1, page || 1), totalPages);
  if (total <= pageSize) return null;

  return (
    <div
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginTop: 14,
        padding: '10px 12px',
        background: 'white',
        borderRadius: 10,
        border: '1px solid #e5e7eb',
        fontSize: 13,
      }}
    >
      <button
        type="button"
        disabled={safePage <= 1}
        onClick={() => onChange(safePage - 1)}
        style={{
          padding: '6px 12px',
          borderRadius: 8,
          border: '1px solid #d1d5db',
          background: safePage <= 1 ? '#f3f4f6' : 'white',
          color: safePage <= 1 ? '#9ca3af' : '#111827',
          fontWeight: 700,
          cursor: safePage <= 1 ? 'default' : 'pointer',
        }}
      >
        ← Prev
      </button>

      <span style={{ fontWeight: 700, color: '#374151' }}>
        Page {safePage} of {totalPages}
      </span>

      <button
        type="button"
        disabled={safePage >= totalPages}
        onClick={() => onChange(safePage + 1)}
        style={{
          padding: '6px 12px',
          borderRadius: 8,
          border: '1px solid #d1d5db',
          background: safePage >= totalPages ? '#f3f4f6' : 'white',
          color: safePage >= totalPages ? '#9ca3af' : '#111827',
          fontWeight: 700,
          cursor: safePage >= totalPages ? 'default' : 'pointer',
        }}
      >
        Next →
      </button>
    </div>
  );
}