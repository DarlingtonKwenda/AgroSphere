export function makeUuid() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

const DISTRICT_CODES = {
  chiredzi: 'CR',
  mwenezi: 'MW',
  chipinge: 'CP',
  beitbridge: 'BB',
  hurungwe: 'HR',
  binga: 'BN',
  nyaminyami: 'NY',
  mbire: 'MB',
  rushinga: 'RS',
  'mt. darwin': 'MD',
  'mt darwin': 'MD',
  murewa: 'MR',
  mudzi: 'MU',
  gwanda: 'GW',
  mutoko: 'MT',
  zvimba: 'ZV',
  kadoma: 'KD',
  marondera: 'MA',
};

export function getDistrict2Code(city = '') {
  const key = String(city).trim().toLowerCase();
  if (DISTRICT_CODES[key]) return DISTRICT_CODES[key];
  return (key.replace(/[^a-z]/g, '').slice(0, 2) || 'AG').toUpperCase();
}

export function getWardNumberOnly(ward = '') {
  const m = String(ward).match(/(\d+)/);
  return m ? m[1] : '1';
}

// Grower Number (Farmer Code) Formula: A + District2 + WardNum + "-" + 0001
export function generateFarmerCode(city, ward = '1', existingFarmers = []) {
  const d2 = getDistrict2Code(city);
  const wNum = getWardNumberOnly(ward);
  const prefixBase = `${d2}${wNum}-`;

  let maxNum = 0;
  for (const f of existingFarmers) {
    const code = String(f.farmer_code || '');
    if (code.slice(1).startsWith(prefixBase)) {
      const parts = code.split('-');
      const num = parseInt(parts[1], 10);
      if (!Number.isNaN(num) && num > maxNum) maxNum = num;
    }
  }

  const n = maxNum + 1;
  const letter = String.fromCharCode(65 + Math.floor((n - 1) / 9999));
  const seq = String(((n - 1) % 9999) + 1).padStart(4, '0');
  return `${letter}${d2}${wNum}-${seq}`;
}

export function getCityShort(city = '') {
  return getDistrict2Code(city);
}

export function getWardShort(ward = '') {
  const m = String(ward).match(/(\d+)/);
  if (m) return `W${m[1].padStart(2, '0')}`;
  return (String(ward).replace(/[^a-zA-Z]/g, '').slice(0, 3) || 'W00').toUpperCase();
}

export function calendarDay(value) {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value).slice(0, 10);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function buyingTimeFor(rows, farmerCode, today = calendarDay(new Date())) {
  const days = new Set();
  for (const row of rows || []) {
    if (row.farmer_code !== farmerCode) continue;
    const day = calendarDay(row.purchased_at || row.created_at);
    if (day) days.add(day);
  }
  if (!farmerCode) return 1;
  if (days.has(today)) return days.size;
  return days.size + 1;
}

export function purchasesOnDay(rows, farmerCode, day) {
  return (rows || []).filter(
    (row) => row.farmer_code === farmerCode && calendarDay(row.purchased_at || row.created_at) === day
  ).length;
}

export function mergeFarmerPurchases(localRows = [], stockRows = []) {
  const map = new Map();
  for (const row of stockRows) {
    const key = row.client_uuid || `${row.farmer_code}|${row.purchased_at || row.created_at}|${row.produce_name}|${row.weight_kg}`;
    map.set(key, row);
  }
  for (const row of localRows) {
    const key = row.client_uuid || `${row.farmer_code}|${row.purchased_at || row.created_at}|${row.produce_name}|${row.weight_kg}`;
    map.set(key, row);
  }
  return [...map.values()];
}

function samePerson(left, right) {
  const a = String(left || '').trim().toLowerCase().replace(/\s+/g, ' ');
  const b = String(right || '').trim().toLowerCase().replace(/\s+/g, ' ');
  return Boolean(a) && a === b;
}

export function floatAccount(float, purchases) {
  if (!float || float.status === 'closed') return null;
  const start = new Date(float.issued_at).getTime();
  const end = float.returned_at ? new Date(float.returned_at).getTime() : Number.POSITIVE_INFINITY;
  const spent = (purchases || []).reduce((sum, row) => {
    const time = new Date(row.purchased_at || row.created_at || 0).getTime();
    if (!Number.isFinite(time) || time < start || time > end) return sum;
    if (float.issued_to && !samePerson(row.recorded_by, float.issued_to)) return sum;
    return sum + Number(row.total_payment || 0);
  }, 0);
  const issued = Number(float.amount_issued || 0);
  return {
    issued,
    spent,
    due: Math.max(0, issued - spent),
    overspend: Math.max(0, spent - issued),
  };
}

export function timeLabel(n) {
  const value = Number(n) || 1;
  const teen = value % 100;
  const suffix = teen >= 11 && teen <= 13 ? 'th' : { 1: 'st', 2: 'nd', 3: 'rd' }[value % 10] || 'th';
  return `${value}${suffix} time`;
}

export function buildBagCode({ city, ward, farmerCode, bagNumber, purchaseOfDay = 1 }) {
  const now = new Date();
  const yy = String(now.getFullYear()).slice(-2);
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const datePart = `${yy}${mm}${dd}`;

  const cShort = getCityShort(city);
  const wShort = getWardShort(ward);
  const fShort = (farmerCode || 'F000').replace(/[^a-zA-Z0-9]/g, '').slice(-4).toUpperCase();
  const bShort = String(bagNumber).padStart(2, '0');
  const dayLot = Number(purchaseOfDay) > 1 ? `-P${String(purchaseOfDay).padStart(2, '0')}` : '';

  return `${cShort}-${datePart}-${wShort}-${fShort}${dayLot}-${bShort}`;
}