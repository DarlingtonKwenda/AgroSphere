import Dexie from 'dexie';

export const db = new Dexie('AgroSphereOfflineDB');

db.version(3).stores({
  meta: 'key',
  farmers: '++id, client_uuid, farmer_code, city, syncStatus',
  mappings: '++id, client_uuid, farmer_code, city, syncStatus',
  purchases: '++id, client_uuid, farmer_code, city, syncStatus',
  input_supplies: '++id, client_uuid, farmer_code, city, syncStatus',
  trainings: '++id, client_uuid, farmer_code, city, syncStatus',
  surveys: '++id, client_uuid, farmer_code, city, syncStatus',
  processing: '++id, client_uuid, batch_code, city, syncStatus',
});

db.version(4).stores({
  agg_loadings: '++id, client_uuid, city, syncStatus',
  agg_offloads: '++id, client_uuid, loading_uuid, city, syncStatus',
  agg_cleanings: '++id, client_uuid, city, syncStatus',
  agg_extractions: '++id, client_uuid, city, syncStatus',
  agg_dispatches: '++id, client_uuid, city, syncStatus',
});

db.version(5).stores({
  field_activities: '++id, client_uuid, farmer_code, city, syncStatus',
});

db.version(6).stores({
  contracts: '++id, client_uuid, farmer_code, city, syncStatus',
});

db.version(7).stores({
  processing_steps: '++id, client_uuid, step, loading_uuid, city, syncStatus',
});