const LEGACY_STEPS = [
  { id: 'loading', title: 'Loading', sub: 'Crop onto a vehicle', records: 'Loading records', kind: 'in', inLabel: 'Kg loaded', unit: 'kg', move: true },
  { id: 'offloading', title: 'Offloading', sub: 'Crop off the vehicle', records: 'Offloading records', kind: 'in', inLabel: 'Kg offloaded', unit: 'kg', move: true },
  { id: 'oil', title: 'Oil extraction', sub: 'Press oil from the fruit', records: 'Oil records', kind: 'both', inLabel: 'Kg pressed', outLabel: 'Oil collected', unit: 'L' },
  { id: 'cleaning', title: 'Cleaning', sub: 'Clean what will be sold', records: 'Cleaning records', kind: 'both', inLabel: 'Kg brought in', outLabel: 'Kg clean', unit: 'kg' },
  { id: 'export', title: 'Export', sub: 'Goods leaving the yard', records: 'Export records', kind: 'out', outLabel: 'Quantity', unit: 'kg', move: true },
];

function stage(id, title, sub, kind, extra = {}) {
  return {
    id,
    title,
    sub,
    records: `${title} records`,
    kind,
    unit: extra.unit || 'kg',
    inLabel: extra.inLabel || '',
    outLabel: extra.outLabel || '',
    move: Boolean(extra.move),
  };
}

const dispatchKg = stage('dispatch', 'Dispatch', 'Packed goods leaving', 'out', { outLabel: 'Kg leaving', move: true });
const dispatchOil = stage('dispatch', 'Dispatch', 'Oil leaving', 'out', { outLabel: 'Litres leaving', unit: 'L', move: true });

const COMPANY_LINES = {
  'Organic Africa': [
    {
      product: 'Rosella',
      stages: [
        stage('intake', 'Intake', 'Rosella received', 'in', { inLabel: 'Kg received', move: true }),
        stage('drying', 'Drying', 'Dry the rosella', 'both', { inLabel: 'Kg brought in', outLabel: 'Kg dried' }),
        stage('cleaning', 'Cleaning', 'Clean and sort the rosella', 'both', { inLabel: 'Kg brought in', outLabel: 'Kg clean' }),
        stage('packing', 'Packing', 'Pack the rosella', 'both', { inLabel: 'Kg brought in', outLabel: 'Kg packed' }),
        dispatchKg,
      ],
    },
    {
      product: 'Kalahari melon seed',
      stages: [
        stage('intake', 'Intake', 'Kalahari melon seed received', 'in', { inLabel: 'Kg received', move: true }),
        stage('seed_clean', 'Seed cleaning', 'Clean the melon seed', 'both', { inLabel: 'Kg brought in', outLabel: 'Kg clean seed' }),
        stage('drying', 'Drying', 'Dry the melon seed', 'both', { inLabel: 'Kg brought in', outLabel: 'Kg dried' }),
        stage('packing', 'Packing', 'Pack the melon seed', 'both', { inLabel: 'Kg brought in', outLabel: 'Kg packed' }),
        dispatchKg,
      ],
    },
  ],
  "B'Ayoba": [
    {
      product: 'Baobab pulp and seed',
      stages: [
        stage('intake', 'Intake', 'Baobab whole fruit received', 'in', { inLabel: 'Kg whole fruit', move: true }),
        stage('cracking', 'Cracking', 'Crack the baobab fruit', 'both', { inLabel: 'Kg whole fruit', outLabel: 'Kg cracked' }),
        stage('pulp_seed', 'Pulp and seed', 'Separate pulp and seed', 'both', { inLabel: 'Kg cracked fruit', outLabel: 'Kg pulp and seed' }),
        dispatchKg,
      ],
    },
    {
      product: 'Baobab fibre',
      stages: [
        stage('intake', 'Intake', 'Baobab whole fruit received', 'in', { inLabel: 'Kg whole fruit', move: true }),
        stage('cracking', 'Cracking', 'Crack the baobab fruit', 'both', { inLabel: 'Kg whole fruit', outLabel: 'Kg cracked' }),
        stage('fibre', 'Fibre', 'Separate the baobab fibre', 'both', { inLabel: 'Kg cracked fruit', outLabel: 'Kg fibre' }),
        dispatchKg,
      ],
    },
    {
      product: 'Baobab powder',
      stages: [
        stage('intake', 'Intake', 'Baobab whole fruit received', 'in', { inLabel: 'Kg whole fruit', move: true }),
        stage('cracking', 'Cracking', 'Crack the baobab fruit', 'both', { inLabel: 'Kg whole fruit', outLabel: 'Kg cracked' }),
        stage('powder', 'Powder', 'Mill the pulp into powder', 'both', { inLabel: 'Kg pulp', outLabel: 'Kg powder' }),
        dispatchKg,
      ],
    },
    {
      product: 'Baobab seed',
      stages: [
        stage('intake', 'Intake', 'Baobab whole fruit received', 'in', { inLabel: 'Kg whole fruit', move: true }),
        stage('cracking', 'Cracking', 'Crack the baobab fruit', 'both', { inLabel: 'Kg whole fruit', outLabel: 'Kg cracked' }),
        stage('seed', 'Seed', 'Separate the baobab seed', 'both', { inLabel: 'Kg cracked fruit', outLabel: 'Kg seed' }),
        dispatchKg,
      ],
    },
    {
      product: 'Baobab shells',
      stages: [
        stage('intake', 'Intake', 'Baobab whole fruit received', 'in', { inLabel: 'Kg whole fruit', move: true }),
        stage('cracking', 'Cracking', 'Crack the baobab fruit', 'both', { inLabel: 'Kg whole fruit', outLabel: 'Kg cracked' }),
        stage('shells', 'Shells', 'Keep the baobab shells', 'both', { inLabel: 'Kg cracked fruit', outLabel: 'Kg shells' }),
        dispatchKg,
      ],
    },
  ],
  KaZa: [
    ...['Baobab oil', 'Mongongo oil', 'Ximenia oil', 'Kalahari melon seed oil', 'Marula oil'].map((product) => ({
      product,
      stages: [
        stage('intake', 'Intake', `${product.replace(/ oil$/i, '')} seed or kernel received`, 'in', { inLabel: 'Kg received', move: true }),
        stage('pressing', 'Pressing', `Press for ${product.toLowerCase()}`, 'both', { inLabel: 'Kg pressed', outLabel: 'Litres collected', unit: 'L' }),
        stage('oil_collect', 'Oil collection', `Collect and hold the ${product.toLowerCase()}`, 'out', { outLabel: 'Litres collected', unit: 'L' }),
        dispatchOil,
      ],
    })),
    {
      product: 'Mafura butter',
      stages: [
        stage('intake', 'Intake', 'Mafura received', 'in', { inLabel: 'Kg received', move: true }),
        stage('pressing', 'Pressing', 'Press the mafura', 'both', { inLabel: 'Kg pressed', outLabel: 'Kg butter' }),
        stage('butter', 'Butter collection', 'Collect the mafura butter', 'out', { outLabel: 'Kg butter' }),
        dispatchKg,
      ],
    },
  ],
};

export function linesFor(company) {
  return COMPANY_LINES[company] || [];
}

export function lineFor(company, product) {
  return linesFor(company).find((line) => line.product === product) || null;
}

export function stagesFor(company, product) {
  return lineFor(company, product)?.stages || [];
}

export function stepsForCompany(company) {
  const seen = new Map();
  for (const line of linesFor(company)) {
    for (const item of line.stages) {
      if (!seen.has(item.id)) seen.set(item.id, item);
    }
  }
  return [...seen.values()];
}

export function allStages() {
  const seen = new Map();
  for (const company of Object.keys(COMPANY_LINES)) {
    for (const item of stepsForCompany(company)) {
      if (!seen.has(item.id)) seen.set(item.id, item);
    }
  }
  for (const item of LEGACY_STEPS) {
    if (!seen.has(item.id)) seen.set(item.id, item);
  }
  return [...seen.values()];
}

export const PROCESS_STEPS = allStages();

export function stepById(id, company = '', product = '') {
  const fromLine = stagesFor(company, product).find((step) => step.id === id);
  if (fromLine) return fromLine;
  const fromCompany = stepsForCompany(company).find((step) => step.id === id);
  if (fromCompany) return fromCompany;
  return allStages().find((step) => step.id === id) || null;
}

export const PROCESS_LINES = Object.values(COMPANY_LINES).flat().map((line) => ({
  crop: line.product,
  made: line.product,
}));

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

export function processingBlurb(company) {
  if (company === 'Organic Africa') return 'Rosella and Kalahari melon seed each have their own stages.';
  if (company === "B'Ayoba") return "Baobab whole fruit is processed into pulp and seed, fibre, powder, seed, and shells. Each product has its own stages. This processing is for Rushinga, Mt Darwin, and Mudzi.";
  if (company === 'KaZa') return 'Each oil, and mafura butter, has its own stages.';
  return 'Choose the company on the home screen before processing.';
}
