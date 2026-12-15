import { db } from './db';
import { isFinalHubName } from './aggregation';

const DIRECTORY_KEY = 'offline-directory';

export async function readDirectory() {
  const row = await db.meta.get(DIRECTORY_KEY);
  return row?.value || null;
}

export function placeSnapshot(config = {}) {
  return {
    wards: config.wards || [],
    wardHubs: config.wardHubs || [],
    farmers: config.farmers || [],
    bags: config.bags || [],
    purchases: config.purchases || [],
    loadings: config.loadings || [],
    offloads: config.offloads || [],
    cleanings: config.cleanings || [],
    extractions: config.extractions || [],
    dispatches: config.dispatches || [],
    stockPurchases: config.stockPurchases || [],
  };
}

export async function saveDirectory(incoming, city) {
  if (!incoming && !city) return;
  const prev = await readDirectory();
  const byPlace = { ...(prev?.byPlace || {}) };
  if (city && incoming?.byPlace?.[city]) byPlace[city] = incoming.byPlace[city];
  const next = {
    agents: incoming?.agents?.length ? incoming.agents : (prev?.agents || []),
    places: incoming?.places?.length ? incoming.places : (prev?.places || []),
    locations: incoming?.locations?.length ? incoming.locations : (prev?.locations || []),
    wardHubs: incoming?.wardHubs?.length ? incoming.wardHubs : (prev?.wardHubs || []),
    products: incoming?.products?.length ? incoming.products : (prev?.products || []),
    processedProducts: incoming?.processedProducts?.length ? incoming.processedProducts : (prev?.processedProducts || []),
    processingCenters: incoming?.processingCenters?.length ? incoming.processingCenters : (prev?.processingCenters || []),
    inputCatalog: incoming?.inputCatalog?.length ? incoming.inputCatalog : (prev?.inputCatalog || []),
    trainings: incoming?.trainings?.length ? incoming.trainings : (prev?.trainings || []),
    surveyTemplates: incoming?.surveyTemplates?.length ? incoming.surveyTemplates : (prev?.surveyTemplates || []),
    certifications: incoming?.certifications?.length ? incoming.certifications : (prev?.certifications || []),
    clusters: incoming?.clusters?.length ? incoming.clusters : (prev?.clusters || []),
    byPlace,
    savedAt: new Date().toISOString(),
  };
  await db.meta.put({ key: DIRECTORY_KEY, value: next });
  return next;
}

export function matchOfflineLogin(directory, { username, password }) {
  if (!directory?.agents?.length) {
    return {
      ok: false,
      message: 'This phone has not connected yet. Sign in once with internet so the names and places are saved. After that, sign-in works without Wi-Fi.',
    };
  }
  const signIn = String(username || '').trim().toLowerCase().replace(/\s+/g, ' ');
  const pin = String(password || '');
  const agent = directory.agents.find((row) => row.username === signIn && String(row.password) === pin);
  if (!agent) {
    return { ok: false, message: 'That name and PIN do not match a field login saved on this phone.' };
  }
  const cityName = String(agent.city || '').trim();
  if (!cityName) {
    return { ok: false, message: 'This login has no district yet. Ask the office to set the district, then sign in once with a signal.' };
  }
  const asked = cityName.toLowerCase();
  const place = (directory.places || []).find((row) => String(row.city || '').trim().toLowerCase() === asked)
    || { city: cityName, province: agent.province || '', kind: isFinalHubName(cityName) ? 'final_hub' : 'district' };
  const hub = place.kind === 'final_hub' || isFinalHubName(place.city);
  const snap = directory.byPlace?.[place.city] || {};
  const wards = snap.wards?.length
    ? snap.wards
    : (directory.locations || []).filter((row) => row.city === place.city);
  const wardHubs = snap.wardHubs?.length
    ? snap.wardHubs
    : (directory.wardHubs || []).filter((row) => row.city === place.city);
  return {
    ok: true,
    loginData: {
      offline: true,
      agent: {
        id: agent.id,
        username: agent.username,
        full_name: agent.full_name,
        city: place.city,
        province: hub ? 'Final hub' : (place.province || ''),
      },
      config: {
        wards,
        wardHubs,
        products: directory.products || [],
        processedProducts: directory.processedProducts || [],
        processingCenters: directory.processingCenters || [],
        inputCatalog: directory.inputCatalog || [],
        trainings: directory.trainings || [],
        surveyTemplates: directory.surveyTemplates || [],
        certifications: directory.certifications || [],
        clusters: directory.clusters || [],
        farmers: snap.farmers || [],
        bags: snap.bags || [],
        purchases: snap.purchases || [],
        stockPurchases: snap.stockPurchases || [],
        loadings: snap.loadings || [],
        offloads: snap.offloads || [],
        cleanings: snap.cleanings || [],
        extractions: snap.extractions || [],
        dispatches: snap.dispatches || [],
      },
    },
  };
}
