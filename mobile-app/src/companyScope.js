export const COMPANIES = ['Organic Africa', "B'Ayoba", 'KaZa'];

export function membershipsOf(farmer) {
  return Array.isArray(farmer?.memberships) ? farmer.memberships : [];
}

export function belongsTo(farmer, company) {
  if (!company) return false;
  return membershipsOf(farmer).some((item) => item.company === company);
}

export function productsFor(products, company) {
  const list = Array.isArray(products) ? products : [];
  if (!company) return [];
  return list.filter((item) => item.company === company);
}

function uniqueCatalog(rows) {
  const byName = new Map();
  for (const row of rows) {
    const name = String(row.name || '').trim();
    if (!name) continue;
    const current = byName.get(name);
    if (!current || row.certification === 'Organic') byName.set(name, row);
  }
  return [...byName.values()];
}

export function catalogFor(products, company) {
  return uniqueCatalog(productsFor(products, company));
}

export function buyingCatalogFor(products, company) {
  const collected = uniqueCatalog(
    productsFor(products, company).filter((item) => item.line_name !== 'Processing')
  );
  return collected.length ? collected : catalogFor(products, company);
}

const BAYOBA_PROCESSING = [
  'Baobab pulp and seed',
  'Baobab fibre',
  'Baobab powder',
  'Baobab seed',
  'Baobab shells',
];

export function processingCatalogFor(products, company) {
  let rows = productsFor(products, company).filter((item) => item.line_name === 'Processing');
  if (company === "B'Ayoba") rows = rows.filter((item) => item.certification === 'Organic');
  const catalog = uniqueCatalog(rows.length ? rows : productsFor(products, company));
  if (company !== "B'Ayoba") return catalog;
  const ordered = BAYOBA_PROCESSING
    .map((name) => catalog.find((item) => item.name === name))
    .filter(Boolean);
  return ordered.length ? ordered : catalog;
}

export function cropOf(row) {
  return String(row?.produce_name || row?.crop_name || row?.crop || row?.raw_crop || row?.processed_product || '').trim();
}

export function recordInCompany(row, company, products) {
  if (!company) return false;
  if (row?.company) return row.company === company;
  const crop = cropOf(row).toLowerCase();
  if (!crop) return false;
  const owners = new Set(
    (products || [])
      .filter((item) => String(item.name || '').trim().toLowerCase() === crop && item.company)
      .map((item) => item.company)
  );
  return owners.size === 1 && owners.has(company);
}
