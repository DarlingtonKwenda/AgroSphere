export const UNASSIGNED_WARD = 'Unassigned Ward';

function num(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

export function round2(value) {
  return Math.round((num(value) + Number.EPSILON) * 100) / 100;
}

export const FINAL_HUBS = ['Mbire AH', 'Save AH', 'Rutenga AH', 'Rushinga AH', 'Hurungwe AH'];

export const HUB_BUYING_DISTRICT = {
  'Rutenga AH': 'Chiredzi',
  'Rushinga AH': 'Rushinga',
  'Hurungwe AH': 'Hurungwe',
};

export function hubBuyingDistrict(name) {
  const key = String(name || '').trim().toLowerCase();
  const found = Object.entries(HUB_BUYING_DISTRICT).find(([hub]) => hub.toLowerCase() === key);
  return found ? found[1] : '';
}

export function isFinalHubName(name) {
  const key = String(name || '').trim().toLowerCase();
  return FINAL_HUBS.some((hub) => hub.toLowerCase() === key);
}

export const CLEANING_LOSS_LIMIT = 0.02;

export function cleaningLossRate(row) {
  const input = num(row?.kg_input);
  if (input <= 0) return 0;
  return (num(row.kg_stones) + num(row.kg_chaff)) / input;
}

export function cleaningLossTooHigh(row) {
  return cleaningLossRate(row) > CLEANING_LOSS_LIMIT;
}

export function cleaningShares(rows = []) {
  let input = 0;
  let stones = 0;
  let chaff = 0;
  let clean = 0;
  for (const row of rows) {
    const stoneKg = num(row?.kg_stones);
    const chaffKg = num(row?.kg_chaff);
    const entered = num(row?.kg_input);
    const cleanKg = row?.kg_clean == null ? Math.max(0, entered - stoneKg - chaffKg) : num(row.kg_clean);
    const batch = entered > 0 ? entered : stoneKg + chaffKg + cleanKg;
    input += batch;
    stones += stoneKg;
    chaff += chaffKg;
    clean += cleanKg;
  }
  const pct = (part) => (input > 0 ? Math.round((part / input) * 10000) / 100 : 0);
  return {
    input: round2(input),
    stones: round2(stones),
    chaff: round2(chaff),
    clean: round2(clean),
    stonesPct: pct(stones),
    chaffPct: pct(chaff),
    cleanPct: pct(clean),
  };
}

export function wardHubName(ward) {
  return `${ward || UNASSIGNED_WARD} Aggregation Hub`;
}

export function districtWardHubName(city) {
  return `${city || 'District'} Ward Hub`;
}

export function finalHubName(city) {
  return `${city || 'District'} Final Aggregation Hub`;
}

export function destinationHub(loading) {
  const named = String(loading?.destination_hub || '').trim();
  if (named) return named;
  if (isFinalHop(loading)) return finalHubName(loading?.city);
  return wardHubName(loading?.from_ward);
}

export function wardHubOf(loading) {
  if (isFinalHop(loading)) {
    const source = String(loading?.to_ward || '').trim();
    if (source) return source;
    return wardHubName(loading?.from_ward);
  }
  return destinationHub(loading);
}

export function routeLabel(loading) {
  const ward = loading?.from_ward || UNASSIGNED_WARD;
  if (isFinalHop(loading)) return `${wardHubOf(loading)} → ${destinationHub(loading)}`;
  return `${ward} buying point → ${destinationHub(loading)}`;
}

export function isFinalHop(loading) {
  return loading?.to_level === 'final_hub' || loading?.from_level === 'ward_hub';
}

function cropKey(name) {
  return String(name || '').toLowerCase().replace(/[^a-z]/g, '');
}

export function isSesameCrop(name) {
  return cropKey(name).includes('sesam');
}

export function isSunflowerCrop(name) {
  return cropKey(name).includes('sunflower');
}

export function tracksPressParts(name) {
  return isSesameCrop(name) || isSunflowerCrop(name);
}

export function isCleanedCrop(name) {
  const key = cropKey(name);
  return key.includes('sesam') || key.includes('castor') || key.includes('sunflower')
    || key.includes('sorghum') || key.includes('pillmillet') || (key.includes('millet') && key.includes('pill'))
    || key.includes('sugarbean') || (key.includes('sugar') && key.includes('bean'));
}

export function isOilCrop(name) {
  const key = cropKey(name);
  return key.includes('sesam') || key.includes('sunflower');
}

export function isPowderCrop(name) {
  const key = cropKey(name);
  return key.includes('chilli') || key.includes('chili') || key.includes('paprika');
}

export function isBaleCrop(name) {
  return cropKey(name).includes('fodder');
}

export function isMealCrop(name) {
  const key = cropKey(name);
  return key.includes('pillmillet') || (key.includes('millet') && key.includes('pill'));
}

export function processKind(name) {
  if (isOilCrop(name)) return 'oil';
  if (isPowderCrop(name)) return 'powder';
  if (isBaleCrop(name)) return 'bale';
  if (isMealCrop(name)) return 'meal';
  return '';
}

export function seedLeftFromProcess(processedKg, outputKg) {
  return round2(Math.max(0, num(processedKg) - num(outputKg)));
}

export function channelLabel(channel) {
  return channel === 'external' ? 'Export' : 'Local sales';
}

function emptyWard(city, ward, product) {
  return {
    city: city || '',
    ward: ward || UNASSIGNED_WARD,
    product: product || 'Unknown',
    boughtKg: 0,
    loadedToWardKg: 0,
    offloadedAtWardKg: 0,
    inTransitToWardKg: 0,
    shortageToWardKg: 0,
    loadedToFinalKg: 0,
    offloadedAtFinalKg: 0,
    inTransitToFinalKg: 0,
    shortageToFinalKg: 0,
  };
}

function emptyHub(city, hubName, product) {
  return {
    city: city || '',
    hubName: hubName || 'Ward hub',
    product: product || 'Unknown',
    receivedKg: 0,
    loadedToFinalKg: 0,
    offloadedAtFinalKg: 0,
    inTransitToFinalKg: 0,
    shortageToFinalKg: 0,
  };
}

function emptyFinal(hubName, product) {
  return {
    hubName: hubName || 'Final hub',
    city: '',
    product: product || 'Unknown',
    receivedKg: 0,
    inTransitKg: 0,
    shortageKg: 0,
    cleanedInputKg: 0,
    stonesKg: 0,
    chaffKg: 0,
    cleanKg: 0,
    processedKg: 0,
    oilLitres: 0,
    seedKg: 0,
    oilLocal: 0,
    oilExternal: 0,
    seedLocal: 0,
    seedExternal: 0,
    produceLocal: 0,
    produceExternal: 0,
    powderKg: 0,
    powderLocal: 0,
    powderExternal: 0,
    mealKg: 0,
    mealLocal: 0,
    mealExternal: 0,
    baleCount: 0,
    baleKg: 0,
    baleLocal: 0,
    baleKgLocal: 0,
    baleExternal: 0,
    baleKgExternal: 0,
    cakeKg: 0,
    cakeOut: 0,
    slugKg: 0,
    slugOut: 0,
    farmSeedKg: 0,
    farmSeedOut: 0,
    sortBlackKg: 0,
    sortBlackOut: 0,
    sortWhiteKg: 0,
    sortWhiteOut: 0,
  };
}

export function mergeByUuid(localRows = [], remoteRows = []) {
  const map = new Map();
  for (const row of remoteRows) {
    if (row?.client_uuid) map.set(row.client_uuid, row);
  }
  for (const row of localRows) {
    if (row?.client_uuid) map.set(row.client_uuid, row);
  }
  return [...map.values()];
}

export function computeAggregation({
  purchases = [],
  farmers = [],
  loadings = [],
  offloads = [],
  cleanings = [],
  extractions = [],
  dispatches = [],
} = {}) {
  const farmerWard = new Map();
  for (const farmer of farmers) {
    if (farmer?.farmer_code) farmerWard.set(farmer.farmer_code, farmer.ward || UNASSIGNED_WARD);
  }

  const wardMap = new Map();
  const wardRow = (city, ward, product) => {
    const key = `${city || ''}||${ward || UNASSIGNED_WARD}||${product || 'Unknown'}`;
    if (!wardMap.has(key)) wardMap.set(key, emptyWard(city, ward, product));
    return wardMap.get(key);
  };

  const hubMap = new Map();
  const hubRow = (city, hubName, product) => {
    const key = `${city || ''}||${hubName || 'Ward hub'}||${product || 'Unknown'}`;
    if (!hubMap.has(key)) hubMap.set(key, emptyHub(city, hubName, product));
    return hubMap.get(key);
  };

  const hubPurchases = [];
  for (const purchase of purchases) {
    const city = purchase.resolved_city || purchase.city || '';
    const product = purchase.produce_name || 'Unknown';
    if (isFinalHubName(city)) {
      hubPurchases.push({ city, product, kg: num(purchase.weight_kg) });
      continue;
    }
    const ward = purchase.ward || farmerWard.get(purchase.farmer_code) || UNASSIGNED_WARD;
    wardRow(city, ward, product).boughtKg += num(purchase.weight_kg);
  }

  const offloadByLoading = new Map();
  for (const offload of offloads) {
    if (!offload?.loading_uuid) continue;
    const prev = offloadByLoading.get(offload.loading_uuid) || { kg: 0, count: 0, by: '' };
    prev.kg += num(offload.kg_offloaded);
    prev.count += 1;
    if (!prev.by && offload.recorded_by) prev.by = String(offload.recorded_by).trim();
    offloadByLoading.set(offload.loading_uuid, prev);
  }

  const tripWarnings = [];

  for (const loading of loadings) {
    const city = loading.city || '';
    const ward = loading.from_ward || UNASSIGNED_WARD;
    const product = loading.produce_name || 'Unknown';
    const loaded = num(loading.kg_loaded);
    const row = wardRow(city, ward, product);
    const offload = offloadByLoading.get(loading.client_uuid);
    const closed = Boolean(offload && offload.count > 0);
    const offloaded = closed ? offload.kg : 0;
    const gap = round2(loaded - offloaded);
    const finalHop = isFinalHop(loading);

    if (finalHop) {
      const bucket = hubRow(city, wardHubOf(loading), product);
      bucket.loadedToFinalKg += loaded;
      if (!closed) bucket.inTransitToFinalKg += loaded;
      else {
        bucket.offloadedAtFinalKg += offloaded;
        if (gap > 0.009) bucket.shortageToFinalKg += gap;
      }
    } else {
      row.loadedToWardKg += loaded;
      if (!closed) row.inTransitToWardKg += loaded;
      else {
        row.offloadedAtWardKg += offloaded;
        hubRow(city, destinationHub(loading), product).receivedKg += offloaded;
        if (gap > 0.009) row.shortageToWardKg += gap;
      }
    }

    if (closed && Math.abs(gap) > 0.009) {
      tripWarnings.push({
        loading_uuid: loading.client_uuid,
        city,
        ward,
        product,
        vehicle_plate: loading.vehicle_plate || '',
        kg_loaded: round2(loaded),
        kg_offloaded: round2(offloaded),
        shortage_kg: round2(Math.abs(gap)),
        kind: gap > 0 ? 'shortage' : 'overage',
        stage: finalHop ? 'offloading' : 'loading',
        route: routeLabel(loading),
        loaded_by: String(loading.recorded_by || '').trim(),
        offloaded_by: String(offload?.by || '').trim(),
        loaded_at: loading.loaded_at || loading.created_at || '',
      });
    }
  }

  const wardRows = [...wardMap.values()]
    .map((row) => ({
      city: row.city,
      ward: row.ward,
      product: row.product,
      boughtKg: round2(row.boughtKg),
      loadedToWardKg: round2(row.loadedToWardKg),
      offloadedAtWardKg: round2(row.offloadedAtWardKg),
      inTransitToWardKg: round2(row.inTransitToWardKg),
      shortageToWardKg: round2(row.shortageToWardKg),
      loadedToFinalKg: round2(row.loadedToFinalKg),
      offloadedAtFinalKg: round2(row.offloadedAtFinalKg),
      inTransitToFinalKg: round2(row.inTransitToFinalKg),
      shortageToFinalKg: round2(row.shortageToFinalKg),
      leftAtCollectionKg: round2(row.boughtKg - row.loadedToWardKg),
      leftAtWardHubKg: 0,
    }))
    .sort((a, b) => a.city.localeCompare(b.city) || a.ward.localeCompare(b.ward) || a.product.localeCompare(b.product));

  const hubRows = [...hubMap.values()]
    .map((row) => ({
      city: row.city,
      hubName: row.hubName,
      product: row.product,
      receivedKg: round2(row.receivedKg),
      loadedToFinalKg: round2(row.loadedToFinalKg),
      offloadedAtFinalKg: round2(row.offloadedAtFinalKg),
      inTransitToFinalKg: round2(row.inTransitToFinalKg),
      shortageToFinalKg: round2(row.shortageToFinalKg),
      leftAtWardHubKg: round2(row.receivedKg - row.loadedToFinalKg),
    }))
    .sort((a, b) => a.city.localeCompare(b.city) || a.hubName.localeCompare(b.hubName) || a.product.localeCompare(b.product));

  const finalMap = new Map();
  const finalRow = (hubName, product) => {
    const key = `${hubName || 'Final hub'}||${product || 'Unknown'}`;
    if (!finalMap.has(key)) finalMap.set(key, emptyFinal(hubName, product));
    return finalMap.get(key);
  };

  for (const purchase of hubPurchases) {
    finalRow(purchase.city, purchase.product).receivedKg += purchase.kg;
  }

  for (const loading of loadings) {
    if (!isFinalHop(loading)) continue;
    const bucket = finalRow(destinationHub(loading), loading.produce_name || 'Unknown');
    const loaded = num(loading.kg_loaded);
    const offload = offloadByLoading.get(loading.client_uuid);
    const closed = Boolean(offload && offload.count > 0);
    const offloaded = closed ? offload.kg : 0;
    if (!closed) bucket.inTransitKg += loaded;
    else {
      bucket.receivedKg += offloaded;
      const gap = loaded - offloaded;
      if (gap > 0.009) bucket.shortageKg += gap;
    }
  }

  const cleaningWarnings = [];
  for (const cleaning of cleanings) {
    const bucket = finalRow(cleaning.hub_name || finalHubName(cleaning.city), cleaning.produce_name || 'Unknown');
    const input = num(cleaning.kg_input);
    const stones = num(cleaning.kg_stones);
    const chaff = num(cleaning.kg_chaff);
    bucket.cleanedInputKg += input;
    bucket.stonesKg += stones;
    bucket.chaffKg += chaff;
    bucket.cleanKg += cleaning.kg_clean == null ? input - stones - chaff : num(cleaning.kg_clean);
    if (cleaningLossTooHigh(cleaning)) {
      const loss = stones + chaff;
      cleaningWarnings.push({
        client_uuid: cleaning.client_uuid || cleaning.id,
        hub: cleaning.hub_name || finalHubName(cleaning.city),
        product: cleaning.produce_name || 'Unknown',
        loss_kg: round2(loss),
        rate: cleaningLossRate(cleaning),
        recorded_by: String(cleaning.recorded_by || '').trim(),
        cleaned_at: cleaning.cleaned_at || cleaning.created_at || '',
      });
    }
  }

  for (const extraction of extractions) {
    const bucket = finalRow(extraction.hub_name || finalHubName(extraction.city), extraction.produce_name || 'Unknown');
    const kind = extraction.output_item || processKind(extraction.produce_name) || 'oil';
    const inputKg = num(extraction.kg_input);
    const outputKg = num(extraction.oil_litres);
    const seedOut = num(extraction.seed_kg);
    bucket.processedKg += inputKg;
    if (outputKg > 0.009 && seedOut <= inputKg - outputKg + 0.05) bucket.seedKg += seedOut;
    bucket.cakeKg += num(extraction.cake_kg);
    bucket.slugKg += num(extraction.slug_kg);
    bucket.farmSeedKg += num(extraction.farm_seed_kg);
    bucket.sortBlackKg += num(extraction.sort_black_kg);
    bucket.sortWhiteKg += num(extraction.sort_white_kg);
    if (kind === 'powder') bucket.powderKg += num(extraction.oil_litres);
    else if (kind === 'meal') bucket.mealKg += num(extraction.oil_litres);
    else if (kind === 'bale') {
      bucket.baleCount += num(extraction.bale_count);
      bucket.baleKg += num(extraction.oil_litres);
    } else bucket.oilLitres += num(extraction.oil_litres);
  }

  for (const dispatch of dispatches) {
    const bucket = finalRow(dispatch.hub_name || finalHubName(dispatch.city), dispatch.produce_name || 'Unknown');
    const quantity = num(dispatch.quantity);
    const external = dispatch.channel === 'external';
    if (dispatch.item === 'seed') {
      if (external) bucket.seedExternal += quantity;
      else bucket.seedLocal += quantity;
    } else if (dispatch.item === 'produce') {
      if (external) bucket.produceExternal += quantity;
      else bucket.produceLocal += quantity;
    } else if (dispatch.item === 'powder') {
      if (external) bucket.powderExternal += quantity;
      else bucket.powderLocal += quantity;
    } else if (dispatch.item === 'meal') {
      if (external) bucket.mealExternal += quantity;
      else bucket.mealLocal += quantity;
    } else if (dispatch.item === 'bale') {
      if (String(dispatch.unit || '').toLowerCase() === 'kg') {
        if (external) bucket.baleKgExternal += quantity;
        else bucket.baleKgLocal += quantity;
      } else if (external) bucket.baleExternal += quantity;
      else bucket.baleLocal += quantity;
    } else if (dispatch.item === 'cake') bucket.cakeOut += quantity;
    else if (dispatch.item === 'slug') bucket.slugOut += quantity;
    else if (dispatch.item === 'farmseed') bucket.farmSeedOut += quantity;
    else if (dispatch.item === 'black') bucket.sortBlackOut += quantity;
    else if (dispatch.item === 'white') bucket.sortWhiteOut += quantity;
    else if (external) bucket.oilExternal += quantity;
    else bucket.oilLocal += quantity;
  }

  const finals = [...finalMap.values()]
    .map((row) => {
      const cleaned = isCleanedCrop(row.product);
      const kind = processKind(row.product);
      const leftoverIsSeed = (kind === 'oil' || kind === 'powder' || kind === 'meal') && row.processedKg > 0.009;
      const produceOut = row.produceLocal + row.produceExternal;
      const seedOut = row.seedLocal + row.seedExternal;
      const unprocessed = cleaned
        ? row.cleanKg - row.processedKg - produceOut
        : row.receivedKg - row.processedKg - produceOut;
      const seedFromRemainder = leftoverIsSeed ? Math.max(0, seedOut - row.seedKg) : 0;
      const stockLeft = unprocessed - seedFromRemainder;
      const seedLeft = leftoverIsSeed ? unprocessed + row.seedKg - seedOut : row.seedKg - seedOut;
      return {
      city: row.city,
      product: row.product,
      hubName: row.hubName,
      receivedKg: round2(row.receivedKg),
      inTransitKg: round2(row.inTransitKg),
      shortageKg: round2(row.shortageKg),
      cleanedInputKg: round2(row.cleanedInputKg),
      stonesKg: round2(row.stonesKg),
      chaffKg: round2(row.chaffKg),
      cleanKg: round2(row.cleanKg),
      processedKg: round2(row.processedKg),
      oilLitres: round2(row.oilLitres),
      seedKg: round2(row.seedKg),
      oilLocal: round2(row.oilLocal),
      oilExternal: round2(row.oilExternal),
      seedLocal: round2(row.seedLocal),
      seedExternal: round2(row.seedExternal),
      produceLocal: round2(row.produceLocal),
      produceExternal: round2(row.produceExternal),
      powderKg: round2(row.powderKg),
      powderLocal: round2(row.powderLocal),
      powderExternal: round2(row.powderExternal),
      mealKg: round2(row.mealKg),
      mealLocal: round2(row.mealLocal),
      mealExternal: round2(row.mealExternal),
      baleCount: round2(row.baleCount),
      baleKg: round2(row.baleKg),
      baleLocal: round2(row.baleLocal),
      baleKgLocal: round2(row.baleKgLocal),
      baleExternal: round2(row.baleExternal),
      baleKgExternal: round2(row.baleKgExternal),
      rawLeftKg: round2(cleaned ? row.receivedKg - row.cleanedInputKg : stockLeft),
      cleanLeftKg: round2(cleaned ? stockLeft : 0),
      oilLeft: round2(row.oilLitres - row.oilLocal - row.oilExternal),
      seedLeft: round2(seedLeft),
      powderLeft: round2(row.powderKg - row.powderLocal - row.powderExternal),
      mealLeft: round2(row.mealKg - row.mealLocal - row.mealExternal),
      baleLeft: round2(row.baleCount - row.baleLocal - row.baleExternal),
      baleKgLeft: round2(row.baleKg - row.baleKgLocal - row.baleKgExternal),
      cakeKg: round2(row.cakeKg),
      cakeLeft: round2(row.cakeKg - row.cakeOut),
      slugKg: round2(row.slugKg),
      slugLeft: round2(row.slugKg - row.slugOut),
      farmSeedKg: round2(row.farmSeedKg),
      farmSeedLeft: round2(row.farmSeedKg - row.farmSeedOut),
      sortBlackKg: round2(row.sortBlackKg),
      sortBlackLeft: round2(row.sortBlackKg - row.sortBlackOut),
      sortWhiteKg: round2(row.sortWhiteKg),
      sortWhiteLeft: round2(row.sortWhiteKg - row.sortWhiteOut),
      };
    })
    .sort((a, b) => a.hubName.localeCompare(b.hubName) || a.product.localeCompare(b.product));

  return { wardRows, hubRows, finals, tripWarnings, cleaningWarnings };
}

export function findWard(position, city, ward, product) {
  return (
    position.wardRows.find((row) => row.city === city && row.ward === (ward || UNASSIGNED_WARD) && row.product === product) ||
    null
  );
}

export function findHub(position, city, hubName, product) {
  return (
    (position.hubRows || []).find((row) => row.city === city && row.hubName === hubName && row.product === product) ||
    null
  );
}

export function findFinal(position, hubName, product) {
  return position.finals.find((row) => row.hubName === hubName && row.product === product) || null;
}

export function collectionAvailable(row) {
  return row ? round2(row.boughtKg - row.loadedToWardKg) : 0;
}

export function wardHubAvailable(row) {
  if (!row) return 0;
  const received = row.receivedKg != null ? row.receivedKg : row.offloadedAtWardKg;
  return round2(num(received) - num(row.loadedToFinalKg));
}

export function finalRawAvailable(row) {
  if (!row) return 0;
  return round2(row.rawLeftKg != null ? row.rawLeftKg : row.receivedKg - row.cleanedInputKg);
}

export function cleanAvailable(row) {
  if (!row) return 0;
  return round2(row.cleanLeftKg != null ? row.cleanLeftKg : row.cleanKg - row.processedKg - num(row.produceLocal) - num(row.produceExternal));
}

export function dispatchItemLabel(item) {
  if (item === 'seed') return 'Seed';
  if (item === 'produce') return 'Crop';
  if (item === 'powder') return 'Powder';
  if (item === 'meal') return 'Mealie meal';
  if (item === 'bale') return 'Bales';
  if (item === 'cake') return 'Cake';
  if (item === 'slug') return 'Slug';
  if (item === 'farmseed') return 'Farm seed';
  if (item === 'black') return 'Black sesame';
  if (item === 'white') return 'White sesame';
  return 'Oil';
}

export function splitDestination(value) {
  const text = String(value || '').trim();
  const mark = ' — ';
  const at = text.indexOf(mark);
  if (at === -1) return { place: text, party: '' };
  return { place: text.slice(0, at).trim(), party: text.slice(at + mark.length).trim() };
}

export function oilAvailable(row) {
  return row ? round2(row.oilLitres - row.oilLocal - row.oilExternal) : 0;
}

export function seedAvailable(row) {
  if (!row) return 0;
  if (row.seedLeft != null) return round2(row.seedLeft);
  return round2(row.seedKg - row.seedLocal - row.seedExternal);
}

export function openLoadings(loadings = [], offloads = []) {
  const closed = new Set(offloads.map((row) => row.loading_uuid).filter(Boolean));
  return loadings.filter((row) => row.client_uuid && !closed.has(row.client_uuid));
}
