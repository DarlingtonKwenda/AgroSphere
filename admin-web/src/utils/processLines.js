const LEGACY_STEPS = [
  { id: 'loading', title: 'Loading', sub: 'Crop onto a vehicle', unit: 'kg' },
  { id: 'offloading', title: 'Offloading', sub: 'Crop off the vehicle', unit: 'kg' },
  { id: 'oil', title: 'Oil extraction', sub: 'Press oil from the fruit', unit: 'L' },
  { id: 'cleaning', title: 'Cleaning', sub: 'Clean what will be sold', unit: 'kg' },
  { id: 'export', title: 'Export', sub: 'Goods leaving the yard', unit: 'kg' },
];

function stage(id, title, sub, unit = 'kg') {
  return { id, title, sub, unit };
}

const COMPANY_STAGES = {
  'Organic Africa': [
    stage('intake', 'Intake', 'Crop received'),
    stage('drying', 'Drying', 'Dry the crop'),
    stage('cleaning', 'Cleaning', 'Clean the rosella'),
    stage('seed_clean', 'Seed cleaning', 'Clean the melon seed'),
    stage('packing', 'Packing', 'Pack the crop'),
    stage('dispatch', 'Dispatch', 'Packed goods leaving'),
  ],
  "B'Ayoba": [
    stage('intake', 'Intake', 'Baobab whole fruit received'),
    stage('cracking', 'Cracking', 'Crack the baobab fruit'),
    stage('pulp_seed', 'Pulp and seed', 'Separate pulp and seed'),
    stage('fibre', 'Fibre', 'Separate the baobab fibre'),
    stage('powder', 'Powder', 'Mill the pulp into powder'),
    stage('seed', 'Seed', 'Separate the baobab seed'),
    stage('shells', 'Shells', 'Keep the baobab shells'),
    stage('dispatch', 'Dispatch', 'Packed goods leaving'),
  ],
  KaZa: [
    stage('intake', 'Intake', 'Seed or kernel received'),
    stage('pressing', 'Pressing', 'Press oil or butter'),
    stage('oil_collect', 'Oil collection', 'Collect the oil', 'L'),
    stage('butter', 'Butter collection', 'Collect the mafura butter'),
    stage('dispatch', 'Dispatch', 'Oil or butter leaving', 'L'),
  ],
};

export function stepsForCompany(company) {
  return COMPANY_STAGES[company] || [];
}

export function allStages() {
  const seen = new Map();
  for (const company of Object.keys(COMPANY_STAGES)) {
    for (const item of COMPANY_STAGES[company]) {
      if (!seen.has(item.id)) seen.set(item.id, item);
    }
  }
  for (const item of LEGACY_STEPS) {
    if (!seen.has(item.id)) seen.set(item.id, item);
  }
  return [...seen.values()];
}

export const PROCESS_STEPS = allStages();

export function stepById(id, company = '') {
  const fromCompany = stepsForCompany(company).find((step) => step.id === id);
  if (fromCompany) return fromCompany;
  return allStages().find((step) => step.id === id) || null;
}

export const PROCESS_LINES = [
  { crop: 'Rosella', made: 'Rosella' },
  { crop: 'Kalahari melon seed', made: 'Kalahari melon seed' },
  { crop: 'Baobab pulp and seed', made: 'Baobab pulp and seed' },
  { crop: 'Baobab fibre', made: 'Baobab fibre' },
  { crop: 'Baobab powder', made: 'Baobab powder' },
  { crop: 'Baobab seed', made: 'Baobab seed' },
  { crop: 'Baobab shells', made: 'Baobab shells' },
  { crop: 'Baobab oil', made: 'Baobab oil' },
  { crop: 'Mongongo oil', made: 'Mongongo oil' },
  { crop: 'Ximenia oil', made: 'Ximenia oil' },
  { crop: 'Kalahari melon seed oil', made: 'Kalahari melon seed oil' },
  { crop: 'Marula oil', made: 'Marula oil' },
  { crop: 'Mafura butter', made: 'Mafura butter' },
];

export function lineForBatch(row) {
  const crop = String(row?.raw_crop || row?.crop || '').trim().toLowerCase();
  const made = String(row?.processed_product || '').trim().toLowerCase();
  return PROCESS_LINES.find((line) => line.crop.toLowerCase() === crop || line.made.toLowerCase() === made) || null;
}

export function stepsOf(row) {
  const raw = row?.steps_done;
  if (Array.isArray(raw)) return raw.map((step) => String(step));
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed.map((step) => String(step));
    } catch {
      return raw.split('→').map((step) => step.trim()).filter(Boolean);
    }
  }
  return [];
}
