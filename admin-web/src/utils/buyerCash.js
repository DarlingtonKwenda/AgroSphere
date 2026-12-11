function at(row) {
  const time = new Date(row?.purchased_at || row?.created_at || 0).getTime();
  return Number.isFinite(time) ? time : 0;
}

export function localWhen(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (part) => String(part).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function dayKey(value) {
  return localWhen(value).slice(0, 10) || 'Undated';
}

export function money(value) {
  return `$${Number(value || 0).toFixed(2)}`;
}

function samePerson(left, right) {
  const a = String(left || '').trim().toLowerCase().replace(/\s+/g, ' ');
  const b = String(right || '').trim().toLowerCase().replace(/\s+/g, ' ');
  return Boolean(a) && a === b;
}

export function purchasesOnFloat(float, purchases) {
  const start = new Date(float.issued_at).getTime();
  const end = float.returned_at ? new Date(float.returned_at).getTime() : Number.POSITIVE_INFINITY;
  return (purchases || []).filter((row) => {
    const city = row.resolved_city || row.city;
    if (float.city && city && city !== float.city) return false;
    if (float.issued_to && !samePerson(row.recorded_by, float.issued_to)) return false;
    const time = at(row);
    return time >= start && time <= end;
  });
}

export function summarizeFloat(float, purchases) {
  const rows = purchasesOnFloat(float, purchases);
  const spent = rows.reduce((sum, row) => sum + Number(row.total_payment || 0), 0);
  const issued = Number(float.amount_issued || 0);
  const balance = issued - spent;
  const closed = float.status === 'closed';
  const returned = closed ? Number(float.amount_returned || 0) : null;
  const due = Math.max(0, balance);
  const shortage = closed ? Math.max(0, due - returned) : 0;
  const overspend = Math.max(0, -balance);
  const grouped = new Map();
  for (const row of rows) {
    const day = dayKey(row.purchased_at || row.created_at);
    const ward = row.ward || 'Unassigned ward';
    const key = `${day}|${ward}`;
    if (!grouped.has(key)) grouped.set(key, { day, ward, usd: 0, count: 0 });
    const item = grouped.get(key);
    item.usd += Number(row.total_payment || 0);
    item.count += 1;
  }
  const lines = [...grouped.values()].sort((a, b) => a.day.localeCompare(b.day) || a.ward.localeCompare(b.ward));
  return { spent, issued, balance, due, returned, shortage, overspend, closed, lines };
}

export function cashPosition(floats, purchases) {
  return (floats || []).reduce((totals, float) => {
    const row = summarizeFloat(float, purchases);
    if (!row.closed) {
      totals.openCount += 1;
      totals.openDue += row.due;
    }
    totals.shortage += row.shortage;
    totals.overspend += row.overspend;
    return totals;
  }, { openCount: 0, openDue: 0, shortage: 0, overspend: 0 });
}
