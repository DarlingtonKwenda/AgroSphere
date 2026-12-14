export const PROCESS_STEPS = [
  {
    id: 'loading',
    title: 'Loading',
    sub: 'Crop onto a vehicle',
    records: 'Loading records',
    inLabel: 'Kg loaded',
    outLabel: '',
    unit: 'kg',
    crops: ['Baobab', 'Rosella', 'Marula', 'Peppermint'],
  },
  {
    id: 'offloading',
    title: 'Offloading',
    sub: 'Crop off the vehicle',
    records: 'Offloading records',
    inLabel: 'Kg offloaded',
    outLabel: '',
    unit: 'kg',
    crops: ['Baobab', 'Rosella', 'Marula', 'Peppermint'],
  },
  {
    id: 'cracking',
    title: 'Cracking',
    sub: 'Crack the shells',
    records: 'Cracking records',
    inLabel: 'Kg brought in',
    outLabel: 'Kg cracked',
    unit: 'kg',
    crops: ['Baobab'],
  },
  {
    id: 'oil',
    title: 'Oil extraction',
    sub: 'Press oil from the fruit',
    records: 'Oil records',
    inLabel: 'Kg pressed',
    outLabel: 'Oil collected',
    unit: 'L',
    crops: ['Marula'],
  },
  {
    id: 'cleaning',
    title: 'Cleaning',
    sub: 'Clean what will be sold',
    records: 'Cleaning records',
    inLabel: 'Kg brought in',
    outLabel: 'Kg clean',
    unit: 'kg',
    crops: ['Rosella', 'Peppermint'],
  },
  {
    id: 'export',
    title: 'Export',
    sub: 'Goods leaving the yard',
    records: 'Export records',
    inLabel: '',
    outLabel: 'Quantity',
    unit: 'kg',
    crops: ['Baobab powder', 'Rosella leaves', 'Marula oil', 'Peppermint leaves'],
  },
];

export function stepById(id) {
  return PROCESS_STEPS.find((step) => step.id === id) || PROCESS_STEPS[0];
}

export const PROCESS_LINES = [
  {
    id: 'baobab',
    crop: 'Baobab',
    made: 'Baobab powder',
    inUnit: 'kg',
    outUnit: 'kg',
    inLabel: 'Fruit brought in',
    outLabel: 'Powder made',
    steps: ['Crack the fruit', 'Mill to powder'],
    note: 'Crack the shells, then mill the pulp into powder.',
  },
  {
    id: 'rosella',
    crop: 'Rosella',
    made: 'Rosella leaves',
    inUnit: 'kg',
    outUnit: 'kg',
    inLabel: 'Leaves brought in',
    outLabel: 'Clean leaves',
    steps: ['Clean', 'Ready to sell'],
    note: 'Clean the leaves. What is left is sold as leaves.',
  },
  {
    id: 'marula',
    crop: 'Marula',
    made: 'Marula oil',
    inUnit: 'kg',
    outUnit: 'L',
    inLabel: 'Fruit brought in',
    outLabel: 'Oil collected',
    steps: ['Press for oil'],
    note: 'Press the fruit and collect the oil.',
  },
  {
    id: 'peppermint',
    crop: 'Peppermint',
    made: 'Peppermint leaves',
    inUnit: 'kg',
    outUnit: 'kg',
    inLabel: 'Leaves brought in',
    outLabel: 'Clean leaves',
    steps: ['Clean', 'Ready to sell'],
    note: 'Clean the leaves. What is left is sold as leaves.',
  },
];

export function lineForBatch(row) {
  const crop = String(row?.raw_crop || '').trim().toLowerCase();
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
