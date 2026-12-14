import { db } from './db';

const HQ_KEY = 'agrosphere-hq';

export function isInstalledApp() {
  try {
    if (window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()) return true;
  } catch {
    // The browser has no Capacitor bridge.
  }
  const { protocol, hostname, port } = window.location;
  return protocol === 'https:' && hostname === 'localhost' && port === '';
}

export function normalizeHqAddress(value) {
  let text = String(value || '').trim().replace(/\/$/, '');
  if (!text) return '';
  if (!/^https?:\/\//i.test(text)) text = `http://${text}`;
  return text;
}

export function getSavedHqAddress() {
  try {
    return localStorage.getItem(HQ_KEY) || '';
  } catch {
    return '';
  }
}

export function saveHqAddress(value) {
  const clean = normalizeHqAddress(value);
  try {
    if (clean) localStorage.setItem(HQ_KEY, clean);
    else localStorage.removeItem(HQ_KEY);
  } catch {
    // The address is still used for this attempt.
  }
  return clean;
}

export function getApiUrl() {
  const built = import.meta.env.VITE_API_URL;
  if (built) return String(built).replace(/\/$/, '');
  if (import.meta.env.DEV) return `http://${window.location.hostname}:5000`;
  if (isInstalledApp()) return getSavedHqAddress();
  return window.location.origin;
}

export const API_URL = {
  toString() {
    return getApiUrl();
  },
  valueOf() {
    return getApiUrl();
  },
};

export async function getPendingCount() {
  const counts = await Promise.all([
    db.farmers.where('syncStatus').equals('pending').count(),
    db.mappings.where('syncStatus').equals('pending').count(),
    db.purchases.where('syncStatus').equals('pending').count(),
    db.input_supplies.where('syncStatus').equals('pending').count(),
    db.trainings.where('syncStatus').equals('pending').count(),
    db.surveys.where('syncStatus').equals('pending').count(),
    db.processing.where('syncStatus').equals('pending').count(),
    db.processing_steps.where('syncStatus').equals('pending').count(),
    db.agg_loadings.where('syncStatus').equals('pending').count(),
    db.agg_offloads.where('syncStatus').equals('pending').count(),
    db.agg_cleanings.where('syncStatus').equals('pending').count(),
    db.agg_extractions.where('syncStatus').equals('pending').count(),
    db.agg_dispatches.where('syncStatus').equals('pending').count(),
    db.field_activities.where('syncStatus').equals('pending').count(),
    db.contracts.where('syncStatus').equals('pending').count(),
  ]);
  return counts.reduce((a, b) => a + b, 0);
}

export async function syncPendingData() {
  if (!navigator.onLine) {
    return { status: 'offline', syncedCount: 0 };
  }

  const [farmers, mappings, purchases, inputSupplies, trainings, surveys, processing, processSteps, loadings, offloads, cleanings, extractions, dispatches, fieldActivities, contracts] = await Promise.all([
    db.farmers.where('syncStatus').equals('pending').toArray(),
    db.mappings.where('syncStatus').equals('pending').toArray(),
    db.purchases.where('syncStatus').equals('pending').toArray(),
    db.input_supplies.where('syncStatus').equals('pending').toArray(),
    db.trainings.where('syncStatus').equals('pending').toArray(),
    db.surveys.where('syncStatus').equals('pending').toArray(),
    db.processing.where('syncStatus').equals('pending').toArray(),
    db.processing_steps.where('syncStatus').equals('pending').toArray(),
    db.agg_loadings.where('syncStatus').equals('pending').toArray(),
    db.agg_offloads.where('syncStatus').equals('pending').toArray(),
    db.agg_cleanings.where('syncStatus').equals('pending').toArray(),
    db.agg_extractions.where('syncStatus').equals('pending').toArray(),
    db.agg_dispatches.where('syncStatus').equals('pending').toArray(),
    db.field_activities.where('syncStatus').equals('pending').toArray(),
    db.contracts.where('syncStatus').equals('pending').toArray(),
  ]);

  const totalPending =
    farmers.length +
    mappings.length +
    purchases.length +
    inputSupplies.length +
    trainings.length +
    surveys.length +
    processing.length +
    processSteps.length +
    loadings.length +
    offloads.length +
    cleanings.length +
    extractions.length +
    dispatches.length +
    fieldActivities.length +
    contracts.length;

  if (totalPending === 0) {
    return { status: 'synced', syncedCount: 0 };
  }

  try {
    const response = await fetch(`${API_URL}/api/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        farmers,
        mappings,
        purchases,
        inputSupplies,
        trainings,
        surveys,
        processing,
        processSteps,
        loadings,
        offloads,
        cleanings,
        extractions,
        dispatches,
        fieldActivities,
        contracts,
      }),
    });

    if (!response.ok) throw new Error('Server rejected sync');
    const data = await response.json();

    if (data.success) {
      await Promise.all([
        db.farmers.where('syncStatus').equals('pending').modify({ syncStatus: 'synced' }),
        db.mappings.where('syncStatus').equals('pending').modify({ syncStatus: 'synced' }),
        db.purchases.where('syncStatus').equals('pending').modify({ syncStatus: 'synced' }),
        db.input_supplies.where('syncStatus').equals('pending').modify({ syncStatus: 'synced' }),
        db.trainings.where('syncStatus').equals('pending').modify({ syncStatus: 'synced' }),
        db.surveys.where('syncStatus').equals('pending').modify({ syncStatus: 'synced' }),
        db.processing.where('syncStatus').equals('pending').modify({ syncStatus: 'synced' }),
        db.processing_steps.where('syncStatus').equals('pending').modify({ syncStatus: 'synced' }),
        db.agg_loadings.where('syncStatus').equals('pending').modify({ syncStatus: 'synced' }),
        db.agg_offloads.where('syncStatus').equals('pending').modify({ syncStatus: 'synced' }),
        db.agg_cleanings.where('syncStatus').equals('pending').modify({ syncStatus: 'synced' }),
        db.agg_extractions.where('syncStatus').equals('pending').modify({ syncStatus: 'synced' }),
        db.agg_dispatches.where('syncStatus').equals('pending').modify({ syncStatus: 'synced' }),
        db.field_activities.where('syncStatus').equals('pending').modify({ syncStatus: 'synced' }),
        db.contracts.where('syncStatus').equals('pending').modify({ syncStatus: 'synced' }),
      ]);
      return { status: 'synced', syncedCount: totalPending };
    }
    return { status: 'error', syncedCount: 0 };
  } catch (err) {
    console.warn('Waiting for backend/connection:', err.message);
    return { status: 'error', syncedCount: 0 };
  }
}