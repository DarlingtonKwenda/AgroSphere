import { useEffect, useMemo, useState } from 'react';
import { Droplets, History, PackageCheck, Send, Sparkles, Truck } from 'lucide-react';
import { db } from '../db';
import { makeUuid } from '../utils';
import MobilePager, { pageOf } from '../components/MobilePager';
import {
  CLEANING_LOSS_LIMIT,
  FINAL_HUBS,
  UNASSIGNED_WARD,
  cleanAvailable,
  collectionAvailable,
  computeAggregation,
  destinationHub,
  districtWardHubName,
  finalRawAvailable,
  findFinal,
  findHub,
  findWard,
  isFinalHop,
  isFinalHubName,
  channelLabel,
  cleaningShares,
  dispatchItemLabel,
  isCleanedCrop,
  isSesameCrop,
  mergeByUuid,
  oilAvailable,
  openLoadings,
  processKind,
  round2,
  routeLabel,
  seedAvailable,
  splitDestination,
  tracksPressParts,
  wardHubAvailable,
} from '../aggregation';

const STEPS = [
  { id: 'load', title: 'Loading', sub: 'Buying point to a ward hub, then on to a final hub', bg: '#e0f2f1', color: '#00695c', icon: Truck },
  { id: 'offload', title: 'Offloading', sub: 'Record the weight that arrives', bg: '#e3f2fd', color: '#1565c0', icon: PackageCheck },
  { id: 'clean', title: 'Cleaning', sub: 'Sesame, castor, sunflower, sorghum, millet, sugar beans', bg: '#ecfdf5', color: '#047857', icon: Sparkles },
  { id: 'process', title: 'Processing', sub: 'Oil, cake, slug, farm seed, powder, bales, or meal', bg: '#fff3e0', color: '#8d4b00', icon: Droplets },
  { id: 'dispatch', title: 'Dispatch', sub: 'Local sales or export', bg: '#ede7f6', color: '#5e35b1', icon: Send },
];

function today() {
  return new Date().toISOString().slice(0, 10);
}

function kgText(value) {
  return `${Number(value || 0).toFixed(2)} kg`;
}

function SubmoduleBar({ title, count, onBack, onHistory }) {
  return (
    <div style={{ marginBottom: 14 }}>
      <button type="button" onClick={onBack} style={{ border: 'none', background: 'transparent', color: '#245c3c', fontWeight: 700, padding: 0, marginBottom: 8, cursor: 'pointer' }}>
        All steps
      </button>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <h2 className="page-title" style={{ margin: 0 }}>{title}</h2>
        <button
          type="button"
          onClick={onHistory}
          style={{ display: 'inline-flex', alignItems: 'center', gap: 5, border: '1px solid #1d63b8', background: '#eff6ff', color: '#1d63b8', padding: '7px 12px', borderRadius: 999, fontSize: 12, fontWeight: 700, cursor: 'pointer' }}
        >
          <History size={14} /> History ({count})
        </button>
      </div>
    </div>
  );
}

function StepHistory({ title, rows, empty, page, onPage }) {
  const pageRows = pageOf(rows, page);
  return (
    <div style={{ marginTop: 18 }}>
      {title ? <strong style={{ fontSize: 14 }}>{title} ({rows.length})</strong> : null}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 8 }}>
        {pageRows.map((row) => (
          <div key={row.key} style={{ background: 'white', borderRadius: 12, padding: 12, border: '1px solid #e5e7eb' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
              <strong style={{ fontSize: 14, flex: '1 1 auto', minWidth: 0 }}>{row.title}</strong>
              <span style={{ fontSize: 11, fontWeight: 700, padding: '3px 8px', borderRadius: 999, background: row.pending ? '#fef3c7' : '#d1fae5', color: row.pending ? '#92400e' : '#065f46', flex: '0 0 auto' }}>
                {row.pending ? 'Pending' : 'Synced'}
              </span>
            </div>
            {row.lines?.map(([label, value]) => (
              <div key={label} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, fontSize: 13, marginTop: 4 }}>
                <span style={{ color: '#6b7280' }}>{label}</span>
                <strong style={{ color: '#111827', textAlign: 'right' }}>{value}</strong>
              </div>
            ))}
            {row.detail ? <div style={{ fontSize: 13, color: '#374151', marginTop: 4 }}>{row.detail}</div> : null}
            <div style={{ fontSize: 12, color: '#6b7280', marginTop: 4 }}>
              {String(row.when).slice(0, 10)}
              {row.extra ? ` • ${row.extra}` : ''}
            </div>
          </div>
        ))}
        {rows.length === 0 && <p style={{ color: '#6b7280', fontSize: 13, margin: 0 }}>{empty}</p>}
      </div>
      <MobilePager page={page} total={rows.length} onChange={onPage} />
    </div>
  );
}

function readGps(options) {
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({
        lat: Math.round(pos.coords.latitude * 1e6) / 1e6,
        lng: Math.round(pos.coords.longitude * 1e6) / 1e6,
      }),
      () => resolve(null),
      options
    );
  });
}

function captureGps() {
  if (!navigator.geolocation) return Promise.resolve(null);
  return readGps({ enableHighAccuracy: true, timeout: 8000, maximumAge: 300000 }).then((point) => {
    if (point) return point;
    return readGps({ enableHighAccuracy: false, timeout: 8000, maximumAge: 600000 });
  });
}

function pointText(point) {
  if (!point) return 'Not captured';
  return `${Number(point.lat).toFixed(5)}, ${Number(point.lng).toFixed(5)}`;
}

function HubSelect({ value, onChange, locked = false }) {
  return (
    <div className="form-group">
      <label>Final aggregation hub</label>
      {locked ? (
        <input className="form-input" value={value} disabled />
      ) : (
        <select className="form-select" value={value} onChange={(e) => onChange(e.target.value)}>
          {FINAL_HUBS.map((name) => <option key={name} value={name}>{name}</option>)}
        </select>
      )}
    </div>
  );
}

function Fact({ label, value, tone }) {
  const color = tone === 'bad' ? '#991b1b' : tone === 'left' ? '#92400e' : '#14452b';
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, fontSize: 13, padding: '3px 0' }}>
      <span style={{ color: '#4b5563' }}>{label}</span>
      <strong style={{ color, textAlign: 'right' }}>{value}</strong>
    </div>
  );
}

export default function AggregationScreen({
  agent,
  products = [],
  farmers = [],
  purchases = [],
  wards = [],
  wardHubs = [],
  remoteLoadings = [],
  remoteOffloads = [],
  remoteCleanings = [],
  remoteExtractions = [],
  remoteDispatches = [],
  stockPurchases = [],
  onSaved,
}) {
  const atFinalHub = isFinalHubName(agent.city);
  const [step, setStep] = useState('');
  const [viewMode, setViewMode] = useState('form');
  const [local, setLocal] = useState({
    loadings: [],
    offloads: [],
    cleanings: [],
    extractions: [],
    dispatches: [],
  });
  const [product, setProduct] = useState(products[0]?.name || '');
  const [ward, setWard] = useState(wards[0]?.ward || '');
  const [wardHub, setWardHub] = useState('');
  const [hop, setHop] = useState('ward');
  const [finalHub, setFinalHub] = useState(atFinalHub ? agent.city : FINAL_HUBS[0]);
  const [loadPoint, setLoadPoint] = useState(null);
  const [destPoint, setDestPoint] = useState(null);
  const [locating, setLocating] = useState(false);
  const [plate, setPlate] = useState('');
  const [kg, setKg] = useState('');
  const [when, setWhen] = useState(today());
  const [notes, setNotes] = useState('');
  const [stones, setStones] = useState('');
  const [chaff, setChaff] = useState('');
  const [oil, setOil] = useState('');
  const [baleCount, setBaleCount] = useState('');
  const [cake, setCake] = useState('');
  const [slug, setSlug] = useState('');
  const [farmSeed, setFarmSeed] = useState('');
  const [sortBlack, setSortBlack] = useState('');
  const [sortWhite, setSortWhite] = useState('');
  const [loadingId, setLoadingId] = useState('');
  const [offKg, setOffKg] = useState('');
  const [item, setItem] = useState('oil');
  const [channel, setChannel] = useState('local');
  const [place, setPlace] = useState('');
  const [party, setParty] = useState('');
  const [histPage, setHistPage] = useState(1);
  const [savedCard, setSavedCard] = useState(null);

  const reload = async () => {
    try {
      const tables = [db.agg_loadings, db.agg_offloads, db.agg_cleanings, db.agg_extractions, db.agg_dispatches];
      const hubKey = String(agent.city || '').trim().toLowerCase();
      const rowsForPlace = async (table) => {
        if (!atFinalHub) return table.where('city').equals(agent.city).toArray();
        const rows = await table.toArray();
        return rows.filter((row) => {
          const dest = String(row.destination_hub || row.hub_name || '').trim().toLowerCase();
          return dest === hubKey || String(row.city || '').trim().toLowerCase() === hubKey;
        });
      };
      const [loadings, offloads, cleanings, extractions, dispatches] = await Promise.all(tables.map(rowsForPlace));
      setLocal({ loadings, offloads, cleanings, extractions, dispatches });
    } catch (err) {
      console.warn('Aggregation records are not ready yet:', err);
    }
  };

  useEffect(() => {
    reload();
  }, [agent.city]);

  const loadings = useMemo(() => mergeByUuid(local.loadings, remoteLoadings), [local.loadings, remoteLoadings]);
  const offloads = useMemo(() => mergeByUuid(local.offloads, remoteOffloads), [local.offloads, remoteOffloads]);
  const cleanings = useMemo(() => mergeByUuid(local.cleanings, remoteCleanings), [local.cleanings, remoteCleanings]);
  const extractions = useMemo(() => mergeByUuid(local.extractions, remoteExtractions), [local.extractions, remoteExtractions]);
  const dispatches = useMemo(() => mergeByUuid(local.dispatches, remoteDispatches), [local.dispatches, remoteDispatches]);

  const stock = useMemo(() => {
    const map = new Map();
    for (const row of stockPurchases) {
      if (row?.client_uuid) map.set(row.client_uuid, row);
    }
    for (const row of purchases) {
      if (row?.client_uuid) map.set(row.client_uuid, row);
      else map.set(`local-${row?.id || map.size}`, row);
    }
    return [...map.values()];
  }, [purchases, stockPurchases]);

  const position = useMemo(
    () => computeAggregation({ purchases: stock, farmers, loadings, offloads, cleanings, extractions, dispatches }),
    [stock, farmers, loadings, offloads, cleanings, extractions, dispatches]
  );

  const wardOptions = useMemo(() => {
    const names = new Set();
    for (const row of wards) if (row.ward) names.add(row.ward);
    for (const farmer of farmers) if (farmer.ward) names.add(farmer.ward);
    for (const row of position.wardRows) if (row.city === agent.city && row.ward) names.add(row.ward);
    return [...names];
  }, [wards, farmers, position.wardRows, agent.city]);

  const productOptions = useMemo(() => {
    const names = new Set(products.map((row) => row.name).filter(Boolean));
    for (const row of purchases) if (row.produce_name) names.add(row.produce_name);
    return [...names];
  }, [products, purchases]);

  const cleanProducts = useMemo(() => productOptions.filter(isCleanedCrop), [productOptions]);
  const processProducts = useMemo(() => productOptions.filter((name) => processKind(name)), [productOptions]);

  useEffect(() => {
    if (!product && productOptions[0]) setProduct(productOptions[0]);
  }, [product, productOptions]);

  useEffect(() => {
    if (step === 'clean' && cleanProducts.length && !cleanProducts.includes(product)) setProduct(cleanProducts[0]);
    if (step === 'process' && processProducts.length && !processProducts.includes(product)) setProduct(processProducts[0]);
  }, [step, cleanProducts, processProducts, product]);

  useEffect(() => {
    if (step !== 'dispatch') return;
    const kind = processKind(product);
    if (kind === 'oil' && !['oil', 'seed', 'cake', 'slug', 'farmseed', 'black', 'white'].includes(item)) setItem('oil');
    else if (kind === 'powder' && !['powder', 'seed'].includes(item)) setItem('powder');
    else if (kind === 'meal' && !['meal', 'seed'].includes(item)) setItem('meal');
    else if (kind === 'bale' && !['bale', 'balekg'].includes(item)) setItem('bale');
    else if (!kind && item !== 'produce') setItem('produce');
  }, [step, product, item]);

  useEffect(() => {
    if (!ward && wardOptions[0]) setWard(wardOptions[0]);
  }, [ward, wardOptions]);

  const hubOptions = useMemo(() => {
    const names = new Set();
    for (const hub of wardHubs) {
      if (hub?.name && (!hub.city || hub.city === agent.city)) names.add(hub.name);
    }
    for (const row of position.hubRows || []) {
      if (row.city === agent.city && row.hubName) names.add(row.hubName);
    }
    if (names.size === 0) names.add(districtWardHubName(agent.city));
    return [...names].sort((a, b) => a.localeCompare(b));
  }, [wardHubs, position.hubRows, agent.city]);

  useEffect(() => {
    if (!hubOptions.includes(wardHub) && hubOptions[0]) setWardHub(hubOptions[0]);
  }, [wardHub, hubOptions]);

  const wardStock = findWard(position, agent.city, ward || UNASSIGNED_WARD, product);
  const hubStock = findHub(position, agent.city, wardHub, product);
  const activeHub = atFinalHub ? agent.city : finalHub;
  const finalStock = findFinal(position, activeHub, product);

  const rememberPoint = async (setter) => {
    setLocating(true);
    const point = await captureGps();
    setLocating(false);
    if (point) setter(point);
    return point;
  };
  const atCollection = collectionAvailable(wardStock);
  const atWardHub = wardHubAvailable(hubStock);
  const rawAtFinal = finalRawAvailable(finalStock);
  const cleanAtFinal = cleanAvailable(finalStock);
  const oilLeft = oilAvailable(finalStock);
  const seedLeft = seedAvailable(finalStock);
  const stockKind = processKind(product);
  const seedIsTheStock = stockKind === 'oil' || stockKind === 'powder' || stockKind === 'meal';
  const stockOnHand = isCleanedCrop(product) ? cleanAtFinal : rawAtFinal;
  const readyToProcess = seedIsTheStock
    ? round2(Math.max(0, seedLeft, stockOnHand))
    : stockOnHand;
  const waiting = openLoadings(loadings, offloads);
  const wardWaiting = waiting.filter((row) => !isFinalHop(row));
  const finalWaiting = waiting.filter((row) => isFinalHop(row) && (!atFinalHub || destinationHub(row).toLowerCase() === String(agent.city || '').trim().toLowerCase()));
  const visibleSteps = STEPS.filter((item) => (atFinalHub ? item.id !== 'load' : item.id === 'load' || item.id === 'offload'));
  const selectedLoad = waiting.find((row) => row.client_uuid === loadingId) || null;

  const cityRows = position.wardRows.filter((row) => row.city === agent.city);
  const cityHubs = (position.hubRows || []).filter((row) => row.city === agent.city);
  const leftAtBuying = cityRows.reduce((sum, row) => sum + Math.max(0, row.leftAtCollectionKg), 0);
  const leftAtHubs = cityHubs.reduce((sum, row) => sum + Math.max(0, row.leftAtWardHubKg), 0);
  const shortageCount = position.tripWarnings.filter((row) => row.city === agent.city && row.kind === 'shortage').length;
  const who = agent.full_name || agent.username || '';

  const saveLoading = async () => {
    const amount = Number(kg);
    const available = hop === 'final' ? atWardHub : atCollection;
    const place = hop === 'final' ? wardHub : `${ward} buying point`;
    if (!product || !wardHub) {
      alert('Choose the product and the ward hub.');
      return;
    }
    if (hop !== 'final' && !ward) {
      alert('Choose the ward this load is leaving.');
      return;
    }
    if (plate.trim().length < 3) {
      alert('Enter the vehicle number plate.');
      return;
    }
    if (!(amount > 0)) {
      alert('Enter the kilograms loaded onto the vehicle.');
      return;
    }
    if (amount - available > 0.009) {
      alert(`Only ${available.toFixed(2)} kg is available at ${place}.`);
      return;
    }
    if (hop === 'final' && !finalHub) {
      alert('Choose which final aggregation hub this truck is going to.');
      return;
    }

    const point = loadPoint || await captureGps();
    const hubName = hop === 'final' ? finalHub : wardHub;
    await db.agg_loadings.add({
      client_uuid: makeUuid(),
      city: agent.city,
      produce_name: product,
      from_level: hop === 'final' ? 'ward_hub' : 'collection',
      from_ward: hop === 'final' ? '' : ward,
      to_level: hop === 'final' ? 'final_hub' : 'ward_hub',
      to_ward: wardHub,
      destination_hub: hubName,
      load_lat: point?.lat ?? null,
      load_lng: point?.lng ?? null,
      vehicle_plate: plate.trim().toUpperCase(),
      kg_loaded: round2(amount),
      loaded_at: when,
      notes: notes.trim(),
      recorded_by: who,
      syncStatus: 'pending',
    });
    setKg('');
    setPlate('');
    setNotes('');
    setLoadPoint(null);
    const left = round2(available - amount);
    setSavedCard({
      title: 'Loading saved',
      again: 'Record another loading',
      lines: [
        ['Route', routeLabel({ from_ward: hop === 'final' ? '' : ward, from_level: hop === 'final' ? 'ward_hub' : 'collection', to_level: hop === 'final' ? 'final_hub' : 'ward_hub', to_ward: wardHub, destination_hub: hubName })],
        ['Product', product],
        ['Vehicle', plate.trim().toUpperCase()],
        ['Loaded by', who],
        ['Loaded', kgText(amount)],
        ['Left behind', left > 0.009 ? kgText(left) : 'Nothing left behind'],
        ['Date', when],
        ['Loading location', point ? pointText(point) : 'GPS was not available'],
        ...(notes.trim() ? [['Notes', notes.trim()]] : []),
      ],
    });
    await reload();
    onSaved(`Loaded ${amount.toFixed(2)} kg for ${hubName}.`);
  };

  const saveOffload = async () => {
    const amount = Number(offKg);
    if (!selectedLoad) {
      alert('Choose the loading this offload belongs to.');
      return;
    }
    if (!(amount >= 0)) {
      alert('Enter the kilograms offloaded.');
      return;
    }
    if (amount - Number(selectedLoad.kg_loaded) > 0.009) {
      alert(`This vehicle only loaded ${Number(selectedLoad.kg_loaded).toFixed(2)} kg.`);
      return;
    }
    const shortage = round2(Number(selectedLoad.kg_loaded) - amount);
    const point = destPoint || await captureGps();
    const hubName = destinationHub(selectedLoad);
    await db.agg_offloads.add({
      client_uuid: makeUuid(),
      loading_uuid: selectedLoad.client_uuid,
      city: selectedLoad.city || agent.city,
      produce_name: selectedLoad.produce_name,
      offload_level: selectedLoad.to_level,
      offload_ward: selectedLoad.to_level === 'final_hub' ? '' : selectedLoad.from_ward,
      destination_hub: hubName,
      dest_lat: point?.lat ?? null,
      dest_lng: point?.lng ?? null,
      vehicle_plate: selectedLoad.vehicle_plate,
      kg_loaded: Number(selectedLoad.kg_loaded),
      kg_offloaded: round2(amount),
      offloaded_at: when,
      notes: notes.trim(),
      recorded_by: who,
      syncStatus: 'pending',
    });
    setLoadingId('');
    setOffKg('');
    setNotes('');
    setDestPoint(null);
    setSavedCard({
      title: 'Offloading saved',
      again: 'Record another offload',
      lines: [
        ['Route', routeLabel(selectedLoad)],
        ['Product', selectedLoad.produce_name],
        ['Vehicle', selectedLoad.vehicle_plate],
        ['Offloaded by', who],
        ['Loaded', kgText(selectedLoad.kg_loaded)],
        ['Offloaded', kgText(amount)],
        ['At', hubName],
        ['Shortage', shortage > 0.009 ? kgText(shortage) : 'Weights match'],
        ['Date', when],
        ['Destination location', point ? pointText(point) : 'GPS was not available'],
        ...(notes.trim() ? [['Notes', notes.trim()]] : []),
      ],
    });
    await reload();
    onSaved(`Offloaded ${amount.toFixed(2)} kg at ${hubName}.`);
  };

  const saveCleaning = async () => {
    const input = Number(kg);
    const stoneKg = Number(stones || 0);
    const chaffKg = Number(chaff || 0);
    if (!isCleanedCrop(product)) {
      alert('Only sesame, castor beans, sunflower, sorghum, pill millet, and sugar beans are cleaned.');
      return;
    }
    if (!product) {
      alert('Choose the product being cleaned.');
      return;
    }
    if (!(input > 0)) {
      alert('Enter the kilograms put into cleaning.');
      return;
    }
    if (input - rawAtFinal > 0.009) {
      alert(`Only ${rawAtFinal.toFixed(2)} kg of raw ${product} is at ${activeHub}.`);
      return;
    }
    if (stoneKg < 0 || chaffKg < 0 || stoneKg + chaffKg - input > 0.009) {
      alert('Stones and chaff cannot be more than the kilograms cleaned.');
      return;
    }
    const cleanKg = round2(input - stoneKg - chaffKg);
    const note = notes.trim();
    await db.agg_cleanings.add({
      client_uuid: makeUuid(),
      city: agent.city,
      produce_name: product,
      hub_name: activeHub,
      kg_input: round2(input),
      kg_stones: round2(stoneKg),
      kg_chaff: round2(chaffKg),
      kg_clean: cleanKg,
      cleaned_at: when,
      notes: note,
      recorded_by: who,
      syncStatus: 'pending',
    });
    setKg('');
    setStones('');
    setChaff('');
    setNotes('');
    await reload();
    setSavedCard({
      title: 'Cleaning saved',
      again: 'Record another cleaning',
      lines: [
        ['Product', product],
        ['Hub', activeHub],
        ['Put into cleaning', kgText(input)],
        ['Stones', kgText(stoneKg)],
        ['Chaff', kgText(chaffKg)],
        ['Clean crop', kgText(cleanKg)],
        ['Date', when],
        ['Cleaned by', who || '—'],
        ...(note ? [['Notes', note]] : []),
      ],
    });
    onSaved(`Cleaned ${cleanKg.toFixed(2)} kg at ${activeHub}. Cleaned by ${who}.`);
  };

  const saveProcessing = async () => {
    const kind = processKind(product);
    const input = Number(kg);
    const output = kind === 'bale' ? input : Number(oil || 0);
    const bales = Number(baleCount || 0);
    const ready = readyToProcess;
    const seedKg = kind === 'bale' ? 0 : round2(Math.max(0, ready - input));
    const pressParts = tracksPressParts(product);
    const cakeKg = pressParts ? round2(Math.max(0, Number(cake || 0))) : 0;
    const slugKg = pressParts ? round2(Math.max(0, Number(slug || 0))) : 0;
    const farmKg = pressParts ? round2(Math.max(0, Number(farmSeed || 0))) : 0;
    const blackKg = isSesameCrop(product) ? round2(Math.max(0, Number(sortBlack || 0))) : 0;
    const whiteKg = isSesameCrop(product) ? round2(Math.max(0, Number(sortWhite || 0))) : 0;
    if (!kind) {
      alert('This crop is not processed. Dispatch it as it is.');
      return;
    }
    if (!(input > 0)) {
      alert('Enter the kilograms processed.');
      return;
    }
    if (input - ready > 0.009) {
      const readyName = kind === 'meal' ? 'grain' : (kind === 'oil' || kind === 'powder' ? 'seed' : product);
      alert(`Only ${ready.toFixed(2)} kg of ${readyName} is at ${activeHub}.`);
      return;
    }
    if (output < 0 || (kind !== 'bale' && output - input > 0.009)) {
      alert('The output cannot weigh more than the kilograms processed.');
      return;
    }
    if (kind === 'bale' && (!(bales > 0) || !(output > 0))) {
      alert('Enter how many bales were made and their total weight.');
      return;
    }
    if ([cakeKg, slugKg, farmKg, blackKg, whiteKg].some((value) => Number.isNaN(value))) {
      alert('Enter the cake, slug, farm seed, and colour weights as numbers.');
      return;
    }
    if (cakeKg + slugKg + farmKg - input > 0.009) {
      alert('Cake, slug, and farm seed together cannot weigh more than the kilograms processed.');
      return;
    }
    if (blackKg + whiteKg - input > 0.009) {
      alert('Black and white together cannot weigh more than the kilograms processed.');
      return;
    }
    const note = notes.trim();
    await db.agg_extractions.add({
      client_uuid: makeUuid(),
      city: agent.city,
      produce_name: product,
      hub_name: activeHub,
      kg_input: round2(input),
      oil_litres: round2(output),
      seed_kg: round2(seedKg),
      output_item: kind,
      bale_count: kind === 'bale' ? round2(bales) : 0,
      cake_kg: cakeKg,
      slug_kg: slugKg,
      farm_seed_kg: farmKg,
      sort_black_kg: blackKg,
      sort_white_kg: whiteKg,
      processed_at: when,
      notes: note,
      recorded_by: who,
      syncStatus: 'pending',
    });
    setKg('');
    setOil('');
    setBaleCount('');
    setCake('');
    setSlug('');
    setFarmSeed('');
    setSortBlack('');
    setSortWhite('');
    setNotes('');
    await reload();
    const made = kind === 'oil'
      ? `${output.toFixed(2)} L of oil`
      : kind === 'powder'
        ? `${output.toFixed(2)} kg of powder`
        : kind === 'meal'
          ? `${output.toFixed(2)} kg of mealie meal`
          : `${bales} bales weighing ${output.toFixed(2)} kg`;
    const leftover = kind === 'meal' ? 'grain' : 'seed';
    const outputLabel = kind === 'oil' ? 'Oil extracted' : kind === 'powder' ? 'Powder produced' : kind === 'meal' ? 'Mealie meal produced' : 'Bales made';
    setSavedCard({
      title: 'Processing saved',
      again: 'Record another processing',
      lines: [
        ['Crop', product],
        ['Hub', activeHub],
        ['Kilograms processed', kgText(input)],
        [outputLabel, made],
        ...(cakeKg > 0 ? [['Cake', kgText(cakeKg)]] : []),
        ...(slugKg > 0 ? [['Slug', kgText(slugKg)]] : []),
        ...(farmKg > 0 ? [['Farm seed', kgText(farmKg)]] : []),
        ...(blackKg > 0 ? [['Sorted black', kgText(blackKg)]] : []),
        ...(whiteKg > 0 ? [['Sorted white', kgText(whiteKg)]] : []),
        ...(kind === 'bale' ? [] : [[`Still not processed`, kgText(seedKg)]]),
        ['Date', when],
        ['Processed by', who || '—'],
        ...(note ? [['Notes', note]] : []),
      ],
    });
    onSaved(`Processed ${made} at ${activeHub}. ${kind === 'bale' ? '' : `${seedKg.toFixed(2)} kg left as ${leftover}. `}Recorded by ${who}.`);
  };

  const saveDispatch = async () => {
    const quantity = Number(kg);
    const kind = processKind(product);
    const pressItems = ['oil', 'cake', 'slug', 'farmseed', 'black', 'white'];
    const leaving = kind === 'oil'
      ? (item === 'seed' ? 'seed' : pressItems.includes(item) ? item : 'oil')
      : kind === 'powder'
        ? (item === 'seed' ? 'seed' : 'powder')
        : kind === 'meal'
          ? (item === 'seed' ? 'seed' : 'meal')
          : kind === 'bale'
            ? 'bale'
            : 'produce';
    const unit = leaving === 'oil' ? 'Litres' : leaving === 'bale' && item === 'balekg' ? 'kg' : leaving === 'bale' ? 'bales' : 'kg';
    const powderLeft = round2(finalStock?.powderLeft || 0);
    const mealLeft = round2(finalStock?.mealLeft || 0);
    const balesLeft = round2(finalStock?.baleLeft || 0);
    const baleWeightLeft = round2(finalStock?.baleKgLeft || 0);
    const available = leaving === 'seed'
      ? seedLeft
      : leaving === 'oil'
        ? oilLeft
        : leaving === 'cake'
          ? round2(finalStock?.cakeLeft || 0)
          : leaving === 'slug'
            ? round2(finalStock?.slugLeft || 0)
            : leaving === 'farmseed'
              ? round2(finalStock?.farmSeedLeft || 0)
              : leaving === 'black'
                ? round2(finalStock?.sortBlackLeft || 0)
                : leaving === 'white'
                  ? round2(finalStock?.sortWhiteLeft || 0)
        : leaving === 'powder'
          ? powderLeft
          : leaving === 'meal'
            ? mealLeft
            : leaving === 'bale' && unit === 'kg'
              ? baleWeightLeft
              : leaving === 'bale'
                ? balesLeft
                : isCleanedCrop(product)
                  ? cleanAtFinal
                  : rawAtFinal;
    const whereTo = place.trim();
    const buyer = party.trim();
    if (!product) {
      alert('Choose the crop being dispatched.');
      return;
    }
    if (whereTo.length < 2) {
      alert(channel === 'external' ? 'Enter the country this order is going to.' : 'Enter the town or city in Zimbabwe.');
      return;
    }
    if (buyer.length < 2) {
      alert('Enter the company or buyer receiving this order.');
      return;
    }
    if (!(quantity > 0)) {
      alert('Enter the quantity dispatched.');
      return;
    }
    const leavingLabel = dispatchItemLabel(leaving).toLowerCase();
    if (quantity - available > 0.009) {
      alert(`Only ${available.toFixed(2)} ${unit} of ${leavingLabel} is still at ${activeHub}.`);
      return;
    }
    await db.agg_dispatches.add({
      client_uuid: makeUuid(),
      city: agent.city,
      produce_name: product,
      hub_name: activeHub,
      item: leaving,
      channel,
      quantity: round2(quantity),
      unit,
      destination: `${whereTo} — ${buyer}`,
      vehicle_plate: plate.trim().toUpperCase(),
      dispatched_at: when,
      notes: notes.trim(),
      recorded_by: who,
      syncStatus: 'pending',
    });
    setKg('');
    setPlace('');
    setParty('');
    setNotes('');
    await reload();
    const left = round2(available - quantity);
    setSavedCard({
      title: 'Dispatch saved',
      again: 'Record another dispatch',
      lines: [
        ['Channel', channelLabel(channel)],
        ['Where', whereTo],
        ['Buyer', buyer],
        ['Product', product],
        ['What is leaving', leavingLabel],
        ['Quantity', `${quantity.toFixed(2)} ${unit}`],
        ['Still at the hub', `${left.toFixed(2)} ${unit}`],
        ['Hub', activeHub],
        ['Date', when],
        ['Dispatched by', who || '—'],
      ],
    });
    onSaved(`${quantity.toFixed(2)} ${unit} sent to ${buyer} in ${whereTo}. ${left.toFixed(2)} ${unit} still at the hub.`);
  };

  const loadAmount = Number(kg);
  const loadingRows = useMemo(() => loadings.map((row) => ({
    when: row.loaded_at || '',
    key: row.client_uuid || `load-${row.id}`,
    title: row.produce_name || 'Crop',
    lines: [
      ['Amount', kgText(row.kg_loaded)],
      ['Vehicle', row.vehicle_plate || 'Not recorded'],
      ['Route', routeLabel(row)],
      ['Loaded by', row.recorded_by || 'Not recorded'],
    ],
    detail: '',
    extra: row.notes || '',
    pending: row.syncStatus === 'pending',
  })).sort((a, b) => String(b.when).localeCompare(String(a.when))), [loadings]);
  const offloadRows = useMemo(() => offloads.map((row) => {
    const short = round2(Number(row.kg_loaded) - Number(row.kg_offloaded));
    return {
      when: row.offloaded_at || '',
      key: row.client_uuid || `off-${row.id}`,
      title: row.produce_name || 'Crop',
      lines: [
        ['Amount offloaded', kgText(row.kg_offloaded)],
        ['Amount loaded', kgText(row.kg_loaded)],
        ['Shortage', short > 0.009 ? kgText(short) : 'Weights match'],
        ['Vehicle', row.vehicle_plate || 'Not recorded'],
        ['At', row.destination_hub || 'Hub'],
        ['Offloaded by', row.recorded_by || 'Not recorded'],
      ],
      detail: '',
      extra: row.notes || '',
      pending: row.syncStatus === 'pending',
    };
  }).sort((a, b) => String(b.when).localeCompare(String(a.when))), [offloads]);
  const cleaningRows = useMemo(() => cleanings.map((row) => {
    const putIn = row.kg_input != null
      ? Number(row.kg_input)
      : Number(row.kg_clean || 0) + Number(row.kg_stones || 0) + Number(row.kg_chaff || 0);
    const share = cleaningShares([row]);
    return {
      when: row.cleaned_at || '',
      key: row.client_uuid || `clean-${row.id}`,
      title: row.produce_name || 'Crop',
      lines: [
        ['What was cleaned', `${row.produce_name || 'Crop'} • ${kgText(putIn)}`],
        ['Clean product', `${kgText(row.kg_clean)} • ${share.cleanPct.toFixed(2)}%`],
        ['Stones', `${kgText(row.kg_stones)} • ${share.stonesPct.toFixed(2)}%`],
        ['Chaff', `${kgText(row.kg_chaff)} • ${share.chaffPct.toFixed(2)}%`],
        ['Cleaned by', row.recorded_by || 'Not recorded'],
        ['Hub', row.hub_name || 'Final hub'],
      ],
      detail: '',
      extra: row.notes || '',
      pending: row.syncStatus === 'pending',
    };
  }).sort((a, b) => String(b.when).localeCompare(String(a.when))), [cleanings]);
  const processingRows = useMemo(() => extractions.map((row) => {
    const kind = row.output_item || processKind(row.produce_name);
    const qty = Number(row.oil_litres || 0).toFixed(2);
    const made = kind === 'powder'
      ? `${qty} kg powder`
      : kind === 'meal'
        ? `${qty} kg mealie meal`
        : kind === 'bale'
          ? `${Number(row.bale_count || 0)} bales, ${qty} kg`
          : `${qty} L oil`;
    return {
      when: row.processed_at || '',
      key: row.client_uuid || `oil-${row.id}`,
      title: `${row.produce_name || 'Crop'} • ${made}`,
      lines: [
        ['Kilograms processed', kgText(row.kg_input)],
        ['Output', made],
        ...(Number(row.cake_kg) > 0.009 ? [['Cake', kgText(row.cake_kg)]] : []),
        ...(Number(row.slug_kg) > 0.009 ? [['Slug', kgText(row.slug_kg)]] : []),
        ...(Number(row.farm_seed_kg) > 0.009 ? [['Farm seed', kgText(row.farm_seed_kg)]] : []),
        ...(Number(row.sort_black_kg) > 0.009 ? [['Sorted black', kgText(row.sort_black_kg)]] : []),
        ...(Number(row.sort_white_kg) > 0.009 ? [['Sorted white', kgText(row.sort_white_kg)]] : []),
        ...(kind === 'bale' ? [] : [['Still not processed', kgText(row.seed_kg)]]),
        ['Processed by', row.recorded_by || 'Not recorded'],
        ['Hub', row.hub_name || 'Final hub'],
      ],
      detail: '',
      extra: row.notes || '',
      pending: row.syncStatus === 'pending',
    };
  }).sort((a, b) => String(b.when).localeCompare(String(a.when))), [extractions]);
  const dispatchRows = useMemo(() => dispatches.map((row) => {
    const gone = splitDestination(row.destination);
    const quantity = `${Number(row.quantity || 0).toFixed(2)} ${row.unit || ''}`.trim();
    return {
      when: row.dispatched_at || '',
      key: row.client_uuid || `dispatch-${row.id}`,
      title: `${row.produce_name || 'Crop'} • ${dispatchItemLabel(row.item)} • ${quantity}`,
      lines: [
        ['Company', gone.party || 'Not recorded'],
        ['Going to', gone.place || row.destination || 'Not recorded'],
        ['Dispatched by', row.recorded_by || 'Not recorded'],
        ['Channel', channelLabel(row.channel)],
        ['From', row.hub_name || 'Final hub'],
      ],
      detail: '',
      extra: [row.vehicle_plate, row.notes].filter(Boolean).join(' • '),
      pending: row.syncStatus === 'pending',
    };
  }).sort((a, b) => String(b.when).localeCompare(String(a.when))), [dispatches]);

  useEffect(() => {
    setHistPage(1);
  }, [step]);

  useEffect(() => {
    if (atFinalHub) setFinalHub(agent.city);
    if (atFinalHub && step === 'load') setStep('');
    if (!atFinalHub && step && !['load', 'offload'].includes(step)) setStep('');
  }, [atFinalHub, agent.city, step]);

  const loadAvailable = hop === 'final' ? atWardHub : atCollection;
  const loadLeft = Number.isFinite(loadAmount) ? round2(loadAvailable - loadAmount) : loadAvailable;
  const offAmount = Number(offKg);
  const offShortage = selectedLoad && Number.isFinite(offAmount) ? round2(Number(selectedLoad.kg_loaded) - offAmount) : 0;
  const cleanOut = round2(Number(kg || 0) - Number(stones || 0) - Number(chaff || 0));
  const cleanShare = cleaningShares([{ kg_input: kg, kg_stones: stones, kg_chaff: chaff, kg_clean: Math.max(0, cleanOut) }]);
  const dayClean = cleanings.filter((row) => String(row.cleaned_at || row.created_at || '').slice(0, 10) === when);
  const dayShare = cleaningShares(dayClean);

  const historyByStep = {
    load: { title: 'Loading history', rows: loadingRows, empty: 'No loadings recorded yet.' },
    offload: { title: 'Offloading history', rows: offloadRows, empty: 'No offloads recorded yet.' },
    clean: { title: 'Cleaning history', rows: cleaningRows, empty: 'No cleaning recorded yet.' },
    process: { title: 'Processing history', rows: processingRows, empty: 'No oil extraction recorded yet.' },
    dispatch: { title: 'Dispatch history', rows: dispatchRows, empty: 'No exports recorded yet.' },
  };
  const openStep = (id) => {
    setStep(id);
    setViewMode('form');
    setHistPage(1);
    setSavedCard(null);
  };
  const backToSteps = () => {
    setStep('');
    setViewMode('form');
    setSavedCard(null);
  };

  if (!step) {
    return (
      <div>
        <h2 className="page-title">Aggregation</h2>
        <p style={{ fontSize: 13, color: '#4b5563', marginTop: 0, marginBottom: 12 }}>
          {atFinalHub
            ? `${who} is signed in at ${agent.city}. Offload the trucks sent here, then clean, press, and dispatch. Your name is saved on each record.`
            : `${who} is signed in for ${agent.city}. Load and offload here. Cleaning, oil, and dispatch are done by the person signed in at the final hub.`}
        </p>
        <div style={{ background: '#ffffff', border: '1px solid #e5e7eb', borderRadius: 12, padding: 12, marginBottom: 14 }}>
          {atFinalHub ? (
            <Fact label="Trucks waiting at this hub" value={String(finalWaiting.length)} tone={finalWaiting.length > 0 ? 'left' : 'ok'} />
          ) : (
            <>
              <Fact label="Still at buying points" value={kgText(leftAtBuying)} tone={leftAtBuying > 0 ? 'left' : 'ok'} />
              <Fact label="Still at ward hubs" value={kgText(leftAtHubs)} tone={leftAtHubs > 0 ? 'left' : 'ok'} />
              <Fact label="Offload shortages" value={String(shortageCount)} tone={shortageCount > 0 ? 'bad' : 'ok'} />
            </>
          )}
        </div>
        <div className="module-grid">
          {visibleSteps.map((item) => {
            const Icon = item.icon;
            const waitingHere = atFinalHub ? finalWaiting.length : wardWaiting.length;
            const sub = item.id === 'offload' && waitingHere > 0
              ? `${waitingHere} truck${waitingHere === 1 ? '' : 's'} waiting to be offloaded`
              : item.sub;
            return (
              <button key={item.id} type="button" className="module-card" onClick={() => openStep(item.id)}>
                <div className="module-icon-box" style={{ background: item.bg, color: item.color }}>
                  <Icon size={22} />
                </div>
                <h3>{item.title}</h3>
                <p>{sub}</p>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  if (viewMode === 'history' && historyByStep[step]) {
    const history = historyByStep[step];
    return (
      <div>
        <button type="button" onClick={backToSteps} style={{ border: 'none', background: 'transparent', color: '#245c3c', fontWeight: 700, padding: 0, marginBottom: 8, cursor: 'pointer' }}>
          All steps
        </button>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 14 }}>
          <h2 className="page-title" style={{ margin: 0 }}>{history.title}</h2>
          <button
            type="button"
            onClick={() => setViewMode('form')}
            style={{ border: '1px solid #245c3c', background: '#ecfdf5', color: '#14452b', padding: '7px 12px', borderRadius: 999, fontSize: 12, fontWeight: 700, cursor: 'pointer' }}
          >
            Back to form
          </button>
        </div>
        <StepHistory title="" rows={history.rows} empty={history.empty} page={histPage} onPage={setHistPage} />
      </div>
    );
  }

  if (savedCard) {
    return (
      <div>
        <h2 className="page-title">Aggregation</h2>
        <div className="success-card">
          <h3>{savedCard.title}</h3>
          <div style={{ textAlign: 'left', margin: '8px 0 14px' }}>
            {savedCard.lines.map(([label, value]) => (
              <Fact key={label} label={label} value={value} />
            ))}
          </div>
          <button type="button" className="btn-primary" onClick={() => setSavedCard(null)}>
            {savedCard.again || (savedCard.title.startsWith('Off') ? 'Record another offload' : 'Record another loading')}
          </button>
          <button type="button" className="btn-primary" style={{ background: '#6b7280' }} onClick={backToSteps}>
            All steps
          </button>
        </div>
      </div>
    );
  }

  const currentStep = historyByStep[step];

  return (
    <div>
      <SubmoduleBar
        title={STEPS.find((item) => item.id === step)?.title || 'Aggregation'}
        count={currentStep?.rows.length || 0}
        onBack={backToSteps}
        onHistory={() => { setHistPage(1); setViewMode('history'); }}
      />

      {step === 'load' && (
        <div>
          <div className="form-group">
            <label>Which loading is this?</label>
            <button type="button" className={`pill-option ${hop === 'ward' ? 'active' : ''}`} style={{ width: '100%', marginBottom: 8, textAlign: 'left' }} onClick={() => setHop('ward')}>
              Buying point → ward hub
            </button>
            <button type="button" className={`pill-option ${hop === 'final' ? 'active' : ''}`} style={{ width: '100%', textAlign: 'left' }} onClick={() => setHop('final')}>
              Ward hub → final hub
            </button>
          </div>
          <div className="form-group">
            <label>Product</label>
            <select className="form-select" value={product} onChange={(e) => setProduct(e.target.value)}>
              {productOptions.map((name) => <option key={name} value={name}>{name}</option>)}
            </select>
          </div>
          {hop === 'ward' && (
            <div className="form-group">
              <label>Ward buying point</label>
              <select className="form-select" value={ward} onChange={(e) => setWard(e.target.value)}>
                {wardOptions.map((name) => <option key={name} value={name}>{name}</option>)}
              </select>
            </div>
          )}
          <div className="form-group">
            <label>Ward hub</label>
            <select className="form-select" value={wardHub} onChange={(e) => setWardHub(e.target.value)}>
              {hubOptions.map((name) => <option key={name} value={name}>{name}</option>)}
            </select>
            <p style={{ fontSize: 12, color: '#6b7280', margin: '6px 0 0' }}>
              {`The amount below is only ${product || 'the product you select'}. Other crops are not included.`}
            </p>
          </div>
          {hop === 'final' && <HubSelect value={finalHub} onChange={setFinalHub} />}
          <div style={{ background: '#f8faf9', border: '1px solid #d1fae5', borderRadius: 12, padding: 12, marginBottom: 12 }}>
            <Fact
              label={hop === 'final' ? `${product || 'This product'} at this ward hub` : `${product || 'This product'} at this buying point`}
              value={kgText(loadAvailable)}
            />
            {hop === 'final' && loadAvailable <= 0.009 && (
              <p style={{ fontSize: 12, color: '#92400e', marginTop: 6 }}>
                {`No ${product || 'product'} is waiting at this ward hub.`}
              </p>
            )}
            {loadAmount > 0 && (
              <Fact
                label="Left behind after this load"
                value={kgText(Math.max(0, loadLeft))}
                tone={loadLeft > 0.009 ? 'left' : 'ok'}
              />
            )}
            {loadAmount - loadAvailable > 0.009 && (
              <Fact label={`More than ${product || 'this product'} on hand`} value={kgText(loadAmount - loadAvailable)} tone="bad" />
            )}
          </div>
          <div className="form-group">
            <label>Vehicle number plate</label>
            <input className="form-input" placeholder="e.g. AEX 1234" value={plate} onChange={(e) => setPlate(e.target.value)} />
          </div>
          <div className="form-group">
            <label>Kilograms loaded</label>
            <input className="form-input" type="number" step="0.01" value={kg} onChange={(e) => setKg(e.target.value)} />
          </div>
          <div className="form-group">
            <label>Date</label>
            <input className="form-input" type="date" value={when} onChange={(e) => setWhen(e.target.value)} />
          </div>
          <div className="form-group">
            <label>Notes</label>
            <input className="form-input" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional" />
          </div>
          <div style={{ background: '#ffffff', border: '1px solid #e5e7eb', borderRadius: 12, padding: 12, marginBottom: 12 }}>
            <Fact label="Loading location" value={locating ? 'Reading GPS…' : pointText(loadPoint)} />
            <button type="button" className="btn-blue" style={{ marginTop: 8 }} onClick={() => rememberPoint(setLoadPoint)}>
              Capture loading location
            </button>
            <p style={{ fontSize: 12, color: '#6b7280', marginTop: 8 }}>
              GPS works without internet and is stored on the phone until sync. If it cannot be read, the loading still saves.
            </p>
          </div>
          <button type="button" className="btn-primary" onClick={saveLoading}>Save loading</button>
        </div>
      )}

      {step === 'offload' && (
        <div>
          {(atFinalHub ? [
            {
              title: `Offload at ${agent.city}`,
              hint: 'These trucks were loaded for this final hub.',
              rows: finalWaiting,
              empty: `No truck is waiting to be offloaded at ${agent.city}.`,
            },
          ] : [
            {
              title: 'Offload at the ward hub',
              hint: 'Trucks loaded at a buying point. Offload them at the ward hub. Every ward that uses this hub adds to the same combined weight.',
              rows: wardWaiting,
              empty: 'No buying-point load is waiting to be offloaded.',
            },
          ]).map((group) => (
            <div className="form-group" key={group.title}>
              <label>{group.title} ({group.rows.length})</label>
              <p style={{ fontSize: 12, color: '#6b7280', margin: '0 0 6px' }}>{group.hint}</p>
              {group.rows.length === 0 ? (
                <p style={{ fontSize: 13, color: '#6b7280' }}>{group.empty}</p>
              ) : (
                <select
                  className="form-select"
                  value={group.rows.some((row) => row.client_uuid === loadingId) ? loadingId : ''}
                  onChange={(e) => {
                    const next = group.rows.find((row) => row.client_uuid === e.target.value);
                    setLoadingId(e.target.value);
                    setOffKg(next ? String(next.kg_loaded) : '');
                  }}
                >
                  <option value="">-- Select a vehicle --</option>
                  {group.rows.map((row) => (
                    <option key={row.client_uuid} value={row.client_uuid}>
                      {row.vehicle_plate} • {row.produce_name} • {Number(row.kg_loaded).toFixed(2)} kg • {routeLabel(row)}
                    </option>
                  ))}
                </select>
              )}
            </div>
          ))}
          {selectedLoad && (
            <div style={{ background: offShortage > 0.009 ? '#fef2f2' : '#f8faf9', border: `1px solid ${offShortage > 0.009 ? '#fecaca' : '#d1fae5'}`, borderRadius: 12, padding: 12, marginBottom: 12 }}>
              <Fact label="Loaded" value={kgText(selectedLoad.kg_loaded)} />
              <Fact label="Offload at" value={destinationHub(selectedLoad)} />
              <Fact label="Loaded at" value={pointText(selectedLoad.load_lat != null ? { lat: selectedLoad.load_lat, lng: selectedLoad.load_lng } : null)} />
              <Fact label="Shortage" value={offAmount >= 0 && offKg !== '' ? kgText(Math.max(0, offShortage)) : '0.00 kg'} tone={offShortage > 0.009 ? 'bad' : 'ok'} />
              {offShortage > 0.009 && (
                <p style={{ fontSize: 12, color: '#991b1b', marginTop: 6 }}>HQ will show this shortage in red.</p>
              )}
            </div>
          )}
          <div className="form-group">
            <label>Kilograms offloaded</label>
            <input className="form-input" type="number" step="0.01" value={offKg} onChange={(e) => setOffKg(e.target.value)} />
          </div>
          <div className="form-group">
            <label>Date</label>
            <input className="form-input" type="date" value={when} onChange={(e) => setWhen(e.target.value)} />
          </div>
          <div className="form-group">
            <label>Notes</label>
            <input className="form-input" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Where it was offloaded, or why it is short" />
          </div>
          <div style={{ background: '#ffffff', border: '1px solid #e5e7eb', borderRadius: 12, padding: 12, marginBottom: 12 }}>
            <Fact label="Destination location" value={locating ? 'Reading GPS…' : pointText(destPoint)} />
            <button type="button" className="btn-blue" style={{ marginTop: 8 }} onClick={() => rememberPoint(setDestPoint)}>
              Capture destination location
            </button>
            <p style={{ fontSize: 12, color: '#6b7280', marginTop: 8 }}>
              Stand at the hub when you capture this. It is saved on the phone and syncs later.
            </p>
          </div>
          <button type="button" className="btn-primary" onClick={saveOffload}>Save offloading</button>
        </div>
      )}

      {step === 'clean' && (
        <div>
          <HubSelect value={agent.city} onChange={setFinalHub} locked />
          <div className="form-group">
            <label>Product at {activeHub}</label>
            <select className="form-select" value={cleanProducts.includes(product) ? product : ''} onChange={(e) => setProduct(e.target.value)}>
              {cleanProducts.map((name) => <option key={name} value={name}>{name}</option>)}
            </select>
            <p style={{ fontSize: 12, color: '#6b7280', margin: '6px 0 0' }}>Sesame, castor beans, sunflower, sorghum, pill millet, and sugar beans are cleaned. Other crops go on as they are.</p>
          </div>
          <div style={{ background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 12, padding: 12, marginBottom: 12 }}>
            <strong style={{ fontSize: 14 }}>{when === new Date().toISOString().slice(0, 10) ? "Today's cleaning" : `Cleaning on ${when}`}</strong>
            <Fact label="Clean product" value={kgText(dayShare.clean)} />
            <Fact label="Stones" value={kgText(dayShare.stones)} />
            <Fact label="Chaff" value={kgText(dayShare.chaff)} />
          </div>
          <div style={{ background: '#f8faf9', border: '1px solid #d1fae5', borderRadius: 12, padding: 12, marginBottom: 12 }}>
            <Fact label="Raw produce waiting to be cleaned" value={kgText(rawAtFinal)} />
            <Fact label="Clean output of this batch" value={kgText(Math.max(0, cleanOut))} />
            {Number(kg) > 0 && (
              <>
                <Fact label="Clean product" value={`${cleanShare.cleanPct.toFixed(2)}%`} />
                <Fact label="Stones" value={`${cleanShare.stonesPct.toFixed(2)}%`} />
                <Fact label="Chaff" value={`${cleanShare.chaffPct.toFixed(2)}%`} />
              </>
            )}
            {Number(kg) > 0 && (Number(stones || 0) + Number(chaff || 0)) / Number(kg) > CLEANING_LOSS_LIMIT && (
              <p style={{ fontSize: 12, color: '#991b1b', fontWeight: 700, marginTop: 6 }}>
                Loss is above {Math.round(CLEANING_LOSS_LIMIT * 100)}%. HQ will show a red warning.
              </p>
            )}
          </div>
          <div className="form-group">
            <label>Kilograms cleaned</label>
            <input className="form-input" type="number" step="0.01" value={kg} onChange={(e) => setKg(e.target.value)} />
          </div>
          <div className="two-col">
            <div className="form-group">
              <label>Lost as stones (kg)</label>
              <input className="form-input" type="number" step="0.01" value={stones} onChange={(e) => setStones(e.target.value)} />
            </div>
            <div className="form-group">
              <label>Lost as chaff (kg)</label>
              <input className="form-input" type="number" step="0.01" value={chaff} onChange={(e) => setChaff(e.target.value)} />
            </div>
          </div>
          <div className="form-group">
            <label>Date</label>
            <input className="form-input" type="date" value={when} onChange={(e) => setWhen(e.target.value)} />
          </div>
          <button type="button" className="btn-primary" onClick={saveCleaning}>Save cleaning</button>
        </div>
      )}

      {step === 'process' && (
        <div>
          <HubSelect value={agent.city} onChange={setFinalHub} locked />
          <div className="form-group">
            <label>Crop</label>
            <select className="form-select" value={processProducts.includes(product) ? product : ''} onChange={(e) => setProduct(e.target.value)}>
              {processProducts.map((name) => <option key={name} value={name}>{name}</option>)}
            </select>
            <p style={{ fontSize: 12, color: '#6b7280', margin: '6px 0 0' }}>
              {processKind(product) === 'oil' && 'The seed figure is what you can press or leave. Oil already made is shown apart from that.'}
              {processKind(product) === 'powder' && 'The seed figure is what you can mill or leave. Powder already made is shown apart from that.'}
              {processKind(product) === 'meal' && 'The grain figure is what you can mill or leave. Mealie meal already made is shown apart from that.'}
              {processKind(product) === 'bale' && 'Fodder is baled. Record how many bales and their weight.'}
              {' '}Castor beans and sugar beans are cleaned, then dispatched as the crop. They are not pressed into oil.
            </p>
          </div>
          <div style={{ background: '#f8faf9', border: '1px solid #d1fae5', borderRadius: 12, padding: 12, marginBottom: 12 }}>
            {seedIsTheStock && (
              <Fact label={processKind(product) === 'meal' ? 'Grain at the hub' : 'Seed at the hub'} value={kgText(readyToProcess)} />
            )}
            {processKind(product) === 'oil' && <Fact label="Oil already at the hub" value={`${oilLeft.toFixed(2)} L`} />}
            {tracksPressParts(product) && (
              <>
                <Fact label="Cake already at the hub" value={kgText(finalStock?.cakeLeft || 0)} />
                <Fact label="Slug already at the hub" value={kgText(finalStock?.slugLeft || 0)} />
                <Fact label="Farm seed already at the hub" value={kgText(finalStock?.farmSeedLeft || 0)} />
              </>
            )}
            {isSesameCrop(product) && (
              <>
                <Fact label="Sorted black already at the hub" value={kgText(finalStock?.sortBlackLeft || 0)} />
                <Fact label="Sorted white already at the hub" value={kgText(finalStock?.sortWhiteLeft || 0)} />
              </>
            )}
            {processKind(product) === 'powder' && <Fact label="Powder already at the hub" value={kgText(finalStock?.powderLeft || 0)} />}
            {processKind(product) === 'meal' && <Fact label="Mealie meal already at the hub" value={kgText(finalStock?.mealLeft || 0)} />}
            {processKind(product) === 'bale' && (
              <>
                <Fact label="Fodder ready" value={kgText(readyToProcess)} />
                <Fact label="Bales already at the hub" value={String(round2(finalStock?.baleLeft || 0))} />
                <Fact label="Bale weight already at the hub" value={kgText(finalStock?.baleKgLeft || 0)} />
              </>
            )}
          </div>
          <div className="form-group">
            <label>Kilograms processed</label>
            <input className="form-input" type="number" step="0.01" value={kg} onChange={(e) => setKg(e.target.value)} />
          </div>
          {processKind(product) === 'bale' ? (
            <div className="form-group">
              <label>Number of bales</label>
              <input className="form-input" type="number" step="1" value={baleCount} onChange={(e) => setBaleCount(e.target.value)} />
              <p style={{ fontSize: 12, color: '#6b7280', margin: '6px 0 0' }}>The kilograms above are the total weight of these bales.</p>
            </div>
          ) : (
            <div className="two-col">
              <div className="form-group">
                <label>
                  {processKind(product) === 'oil' && 'Oil extracted (litres)'}
                  {processKind(product) === 'powder' && 'Powder produced (kg)'}
                  {processKind(product) === 'meal' && 'Mealie meal produced (kg)'}
                </label>
                <input className="form-input" type="number" step="0.01" value={oil} onChange={(e) => setOil(e.target.value)} />
              </div>
              <div className="form-group">
                <label>{processKind(product) === 'meal' ? 'Left as grain (kg)' : tracksPressParts(product) ? 'Still not processed (kg)' : 'Left as seed (kg)'}</label>
                <div className="form-input" aria-readonly="true" style={{ background: '#f3f4f6', color: '#111827' }}>
                  {kg === '' ? '' : Math.max(0, readyToProcess - Number(kg || 0)).toFixed(2)}
                </div>
                <p style={{ fontSize: 12, color: '#6b7280', margin: '6px 0 0' }}>
                  {tracksPressParts(product)
                    ? 'This is the part you did not put through the press. Farm seed for next season is entered below.'
                    : `Filled in from the ${processKind(product) === 'meal' ? 'grain' : 'seed'} at the hub. It cannot be typed over.`}
                </p>
              </div>
            </div>
          )}
          {tracksPressParts(product) && (
            <>
              <div className="two-col">
                <div className="form-group">
                  <label>Cake (kg)</label>
                  <input className="form-input" type="number" step="0.01" value={cake} onChange={(e) => setCake(e.target.value)} />
                </div>
                <div className="form-group">
                  <label>Slug (kg)</label>
                  <input className="form-input" type="number" step="0.01" value={slug} onChange={(e) => setSlug(e.target.value)} />
                </div>
              </div>
              <div className="form-group">
                <label>Farm seed for next season (kg)</label>
                <input className="form-input" type="number" step="0.01" value={farmSeed} onChange={(e) => setFarmSeed(e.target.value)} />
              </div>
            </>
          )}
          {isSesameCrop(product) && (
            <div className="two-col">
              <div className="form-group">
                <label>Colour sorted black (kg)</label>
                <input className="form-input" type="number" step="0.01" value={sortBlack} onChange={(e) => setSortBlack(e.target.value)} />
              </div>
              <div className="form-group">
                <label>Colour sorted white (kg)</label>
                <input className="form-input" type="number" step="0.01" value={sortWhite} onChange={(e) => setSortWhite(e.target.value)} />
              </div>
            </div>
          )}
          <div className="form-group">
            <label>Date</label>
            <input className="form-input" type="date" value={when} onChange={(e) => setWhen(e.target.value)} />
          </div>
          <button type="button" className="btn-primary" onClick={saveProcessing}>Save processing</button>
        </div>
      )}

      {step === 'dispatch' && (
        <div>
          <HubSelect value={agent.city} onChange={setFinalHub} locked />
          <div className="form-group">
            <label>Product</label>
            <select className="form-select" value={product} onChange={(e) => setProduct(e.target.value)}>
              {productOptions.map((name) => <option key={name} value={name}>{name}</option>)}
            </select>
            <p style={{ fontSize: 12, color: '#6b7280', margin: '6px 0 0' }}>
              {processKind(product) === 'oil' && (tracksPressParts(product) ? 'Oil, cake, slug, farm seed, or leftover seed can leave.' : 'Oil or leftover seed can leave.')}
              {processKind(product) === 'powder' && 'Powder or leftover seed can leave.'}
              {processKind(product) === 'meal' && 'Mealie meal or leftover grain can leave.'}
              {processKind(product) === 'bale' && 'Bales can leave by count or by weight.'}
              {!processKind(product) && (isCleanedCrop(product) ? 'This crop leaves as the cleaned product. It is not pressed into oil.' : 'This crop leaves as it was bought.')}
            </p>
          </div>
          {processKind(product) === 'oil' && (
          <div className="form-group">
            <label>What is leaving</label>
            <div className="two-col">
              <button type="button" className={`pill-option ${item === 'oil' ? 'active' : ''}`} onClick={() => setItem('oil')}>Oil</button>
              <button type="button" className={`pill-option ${item === 'seed' ? 'active' : ''}`} onClick={() => setItem('seed')}>Seed</button>
              {tracksPressParts(product) && (
                <>
                  <button type="button" className={`pill-option ${item === 'cake' ? 'active' : ''}`} onClick={() => setItem('cake')}>Cake</button>
                  <button type="button" className={`pill-option ${item === 'slug' ? 'active' : ''}`} onClick={() => setItem('slug')}>Slug</button>
                  <button type="button" className={`pill-option ${item === 'farmseed' ? 'active' : ''}`} onClick={() => setItem('farmseed')}>Farm seed</button>
                </>
              )}
              {isSesameCrop(product) && (
                <>
                  <button type="button" className={`pill-option ${item === 'black' ? 'active' : ''}`} onClick={() => setItem('black')}>Black</button>
                  <button type="button" className={`pill-option ${item === 'white' ? 'active' : ''}`} onClick={() => setItem('white')}>White</button>
                </>
              )}
            </div>
          </div>
          )}
          {processKind(product) === 'powder' && (
          <div className="form-group">
            <label>What is leaving</label>
            <div className="two-col">
              <button type="button" className={`pill-option ${item === 'powder' ? 'active' : ''}`} onClick={() => setItem('powder')}>Powder</button>
              <button type="button" className={`pill-option ${item === 'seed' ? 'active' : ''}`} onClick={() => setItem('seed')}>Seed</button>
            </div>
          </div>
          )}
          {processKind(product) === 'meal' && (
          <div className="form-group">
            <label>What is leaving</label>
            <div className="two-col">
              <button type="button" className={`pill-option ${item === 'meal' ? 'active' : ''}`} onClick={() => setItem('meal')}>Mealie meal</button>
              <button type="button" className={`pill-option ${item === 'seed' ? 'active' : ''}`} onClick={() => setItem('seed')}>Grain left</button>
            </div>
          </div>
          )}
          {processKind(product) === 'bale' && (
          <div className="form-group">
            <label>What is leaving</label>
            <div className="two-col">
              <button type="button" className={`pill-option ${item === 'bale' ? 'active' : ''}`} onClick={() => setItem('bale')}>Bales</button>
              <button type="button" className={`pill-option ${item === 'balekg' ? 'active' : ''}`} onClick={() => setItem('balekg')}>Kilograms</button>
            </div>
          </div>
          )}
          <div className="form-group">
            <label>Channel</label>
            <div className="two-col">
              <button type="button" className={`pill-option ${channel === 'local' ? 'active' : ''}`} onClick={() => setChannel('local')}>Local sales</button>
              <button type="button" className={`pill-option ${channel === 'external' ? 'active' : ''}`} onClick={() => setChannel('external')}>Export</button>
            </div>
          </div>
          <div style={{ background: '#f8faf9', border: '1px solid #d1fae5', borderRadius: 12, padding: 12, marginBottom: 12 }}>
            {processKind(product) === 'oil' && (
              <>
                <Fact label="Oil left at hub" value={`${oilLeft.toFixed(2)} L`} tone={oilLeft > 0 ? 'left' : 'ok'} />
                <Fact label="Seed left at hub" value={kgText(seedLeft)} tone={seedLeft > 0 ? 'left' : 'ok'} />
              </>
            )}
            {processKind(product) === 'powder' && (
              <>
                <Fact label="Powder left at hub" value={kgText(finalStock?.powderLeft || 0)} />
                <Fact label="Seed left at hub" value={kgText(seedLeft)} />
              </>
            )}
            {processKind(product) === 'meal' && (
              <>
                <Fact label="Mealie meal left at hub" value={kgText(finalStock?.mealLeft || 0)} />
                <Fact label="Grain left at hub" value={kgText(seedLeft)} />
              </>
            )}
            {processKind(product) === 'bale' && (
              <>
                <Fact label="Bales left at hub" value={String(round2(finalStock?.baleLeft || 0))} />
                <Fact label="Bale weight left at hub" value={kgText(finalStock?.baleKgLeft || 0)} />
              </>
            )}
            {!processKind(product) && (
              <Fact label="Crop left at hub" value={kgText(isCleanedCrop(product) ? cleanAtFinal : rawAtFinal)} tone={(isCleanedCrop(product) ? cleanAtFinal : rawAtFinal) > 0 ? 'left' : 'ok'} />
            )}
          </div>
          <div className="form-group">
            <label>{item === 'oil' ? 'Litres dispatched' : item === 'bale' ? 'Bales dispatched' : 'Kilograms dispatched'}</label>
            <input className="form-input" type="number" step="0.01" value={kg} onChange={(e) => setKg(e.target.value)} />
          </div>
          <p style={{ fontSize: 12, color: '#6b7280', margin: '0 0 12px' }}>
            Record this order only. What is still at the hub can go to a different place next time.
          </p>
          <div className="form-group">
            <label>{channel === 'external' ? 'Country' : 'Town or city in Zimbabwe'}</label>
            <input
              className="form-input"
              placeholder={channel === 'external' ? 'e.g. South Africa' : 'e.g. Harare'}
              value={place}
              onChange={(e) => setPlace(e.target.value)}
            />
          </div>
          <div className="form-group">
            <label>{channel === 'external' ? 'Buyer or company' : 'Company or buyer'}</label>
            <input
              className="form-input"
              placeholder={channel === 'external' ? 'e.g. ABC Oils' : 'e.g. National Foods'}
              value={party}
              onChange={(e) => setParty(e.target.value)}
            />
          </div>
          <div className="form-group">
            <label>Vehicle number plate</label>
            <input className="form-input" placeholder="Optional" value={plate} onChange={(e) => setPlate(e.target.value)} />
          </div>
          <div className="form-group">
            <label>Date</label>
            <input className="form-input" type="date" value={when} onChange={(e) => setWhen(e.target.value)} />
          </div>
          <button type="button" className="btn-primary" onClick={saveDispatch}>Save dispatch</button>
        </div>
      )}
    </div>
  );
}
