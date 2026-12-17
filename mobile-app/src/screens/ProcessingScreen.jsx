import { useEffect, useState } from 'react';
import { Truck, PackageOpen, Hammer, Droplets, Sparkles, Ship } from 'lucide-react';
import { db } from '../db';
import { API_URL } from '../sync';
import { makeUuid } from '../utils';
import { PROCESS_STEPS, stepById } from '../processLines';
import MobilePager, { pageOf } from '../components/MobilePager';

const ICONS = {
  loading: Truck,
  offloading: PackageOpen,
  cracking: Hammer,
  oil: Droplets,
  cleaning: Sparkles,
  export: Ship,
};

function today() {
  return new Date().toISOString().slice(0, 10);
}

function refCode(step) {
  const letters = { loading: 'LD', offloading: 'OF', cracking: 'CR', oil: 'OL', cleaning: 'CL', export: 'EX' }[step] || 'PR';
  const day = today().slice(2).replace(/-/g, '');
  const tail = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `${letters}${day}-${tail}`;
}

function amount(value, unit) {
  const qty = Number(value || 0);
  if (!qty) return '';
  return `${qty.toFixed(qty % 1 === 0 ? 0 : 1)} ${unit || 'kg'}`;
}

export default function ProcessingScreen({ agent, company = '', products = [], rawProducts = [], onSaved, openHistory = false }) {
  const [viewMode, setViewMode] = useState(openHistory ? 'history' : 'hub');
  const [stepId, setStepId] = useState('loading');
  const [rows, setRows] = useState([]);
  const [histPage, setHistPage] = useState(1);
  const [crop, setCrop] = useState(PROCESS_STEPS[0].crops[0]);
  const [qtyIn, setQtyIn] = useState('');
  const [qtyOut, setQtyOut] = useState('');
  const [plate, setPlate] = useState('');
  const [placeFrom, setPlaceFrom] = useState('');
  const [placeTo, setPlaceTo] = useState('');
  const [loadingUuid, setLoadingUuid] = useState('');
  const [workedOn, setWorkedOn] = useState(today());
  const [notes, setNotes] = useState('');
  const [savedCard, setSavedCard] = useState(null);
  const [historyFilter, setHistoryFilter] = useState(openHistory ? 'all' : 'loading');

  const step = stepById(stepId);
  const processedCrops = products.map((item) => item.name).filter(Boolean);
  const incomingCrops = (rawProducts.length ? rawProducts : products).map((item) => item.name).filter(Boolean);
  const cropsFor = (id) => (
    (id === 'cleaning' || id === 'export') && processedCrops.length ? processedCrops : (incomingCrops.length ? incomingCrops : processedCrops)
  );
  const companyCrops = cropsFor(stepId);
  const loads = rows.filter((row) => row.step === 'loading' && (!company || row.company === company));

  const loadRows = async () => {
    const localRows = await db.processing_steps.where('city').equals(agent.city).reverse().toArray();
    const merged = [...localRows];
    const takeRemote = (remote) => {
      for (const row of remote || []) {
        if (!merged.some((item) => item.client_uuid && item.client_uuid === row.client_uuid)) merged.push(row);
      }
    };
    if (navigator.onLine) {
      try {
        const res = await fetch(`${API_URL}/api/dashboard?city=${encodeURIComponent(agent.city)}`);
        if (res.ok) {
          const json = await res.json();
          await db.meta.put({ key: `processing_steps_${agent.city}`, value: json.processingSteps || [] });
          takeRemote(json.processingSteps);
        }
      } catch {
        // keep the local list
      }
    } else {
      const cached = await db.meta.get(`processing_steps_${agent.city}`);
      takeRemote(cached?.value);
    }
    setRows(merged);
  };

  useEffect(() => {
    loadRows();
  }, [agent.city]);

  const openStep = (id, mode) => {
    const next = stepById(id);
    setStepId(id);
    setCrop(cropsFor(id)[0] || '');
    setQtyIn('');
    setQtyOut('');
    setPlate('');
    setPlaceFrom('');
    setPlaceTo('');
    setLoadingUuid('');
    setNotes('');
    setWorkedOn(today());
    setSavedCard(null);
    setHistPage(1);
    setHistoryFilter(mode === 'history' ? id : historyFilter);
    setViewMode(mode);
  };

  const chooseLoad = (uuid) => {
    setLoadingUuid(uuid);
    const load = loads.find((row) => row.client_uuid === uuid);
    if (!load) return;
    setCrop(load.crop || crop);
    setPlate(load.vehicle_plate || '');
    setPlaceTo(load.place_to || '');
    if (!qtyIn) setQtyIn(String(load.qty_in || ''));
  };

  const handleSave = async (event) => {
    event.preventDefault();
    const incoming = Number(qtyIn || 0);
    const outgoing = Number(qtyOut || 0);
    if (step.id === 'loading' && incoming <= 0) {
      alert('Enter how many kilograms were loaded.');
      return;
    }
    if (step.id === 'offloading' && incoming <= 0) {
      alert('Enter how many kilograms were offloaded.');
      return;
    }
    if ((step.id === 'cracking' || step.id === 'cleaning' || step.id === 'oil') && incoming <= 0) {
      alert('Enter how much was brought in.');
      return;
    }
    if (step.id === 'export' && outgoing <= 0) {
      alert('Enter how much is leaving.');
      return;
    }
    if (!crop) {
      alert('Choose the crop.');
      return;
    }

    const unitOut = step.id === 'oil' || /oil/i.test(crop) ? 'L' : 'kg';
    const code = refCode(step.id);
    await db.processing_steps.add({
      client_uuid: makeUuid(),
      step: step.id,
      city: agent.city,
      company,
      crop,
      ref_code: code,
      loading_uuid: step.id === 'offloading' ? loadingUuid : '',
      qty_in: incoming,
      unit_in: 'kg',
      qty_out: outgoing,
      unit_out: unitOut,
      vehicle_plate: plate.trim().toUpperCase(),
      place_from: placeFrom,
      place_to: placeTo,
      worked_on: workedOn,
      notes,
      recorded_by: agent.full_name || agent.username || '',
      syncStatus: 'pending',
    });

    setSavedCard({ code, step, crop, incoming, outgoing, unitOut });
    const detail = step.id === 'export'
      ? `${amount(outgoing, unitOut)} of ${crop}`
      : step.id === 'oil'
        ? `${amount(incoming, 'kg')} in, ${amount(outgoing, 'L') || 'no oil yet'}`
        : `${amount(incoming, 'kg')} of ${crop}`;
    await onSaved(`${step.title} saved. ${detail}.`);
    await loadRows();
  };

  if (viewMode === 'hub') {
    return (
      <div>
        <h2 className="page-title">Processing</h2>
        <p style={{ fontSize: 13, color: '#4b5563', marginTop: -6, marginBottom: 12 }}>
          {company === "B'Ayoba"
            ? "B'Ayoba processes Baobab whole fruit into organic pulp and seed, fibre, powder, seed, and shells. That processing is for Rushinga, Mt Darwin, and Mudzi."
            : `Processing for ${company}. Only ${company} products are listed.`}
        </p>
        <div className="module-grid">
          {PROCESS_STEPS.map((item) => {
            const Icon = ICONS[item.id];
            return (
              <div key={item.id} className="module-block">
                <button type="button" className="module-card" onClick={() => openStep(item.id, 'form')}>
                  <div className="module-icon-box" style={{ background: '#f8ecd4', color: '#8a4e12' }}>
                    <Icon size={18} strokeWidth={2} />
                  </div>
                  <div>
                    <h3>{item.title}</h3>
                    <p>{item.sub}</p>
                  </div>
                </button>
                <button type="button" className="module-file" onClick={() => openStep(item.id, 'history')}>
                  {item.records}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (viewMode === 'history' && !savedCard) {
    const showingAll = historyFilter === 'all';
    const companyRows = company ? rows.filter((row) => row.company === company) : rows;
    const list = showingAll ? companyRows : companyRows.filter((row) => row.step === historyFilter);
    const pageRows = pageOf(list, histPage);
    return (
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 14 }}>
          <h2 className="page-title" style={{ marginBottom: 0 }}>{showingAll ? 'Processing records' : step.records}</h2>
          <button type="button" className="text-link" onClick={() => setViewMode('hub')}>All steps</button>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {pageRows.map((row, idx) => {
            const known = stepById(row.step);
            const left = amount(row.qty_in, row.unit_in || 'kg');
            const right = amount(row.qty_out, row.unit_out || known?.unit || 'kg');
            return (
              <div key={row.client_uuid || idx} style={{ background: 'white', padding: 14, border: '1px solid #e5e7eb' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                  <strong>{known?.title || row.step}</strong>
                  <span style={{ fontSize: 11, fontWeight: 700, padding: '3px 8px', background: row.syncStatus === 'pending' ? '#fef3c7' : '#e8ead4', color: row.syncStatus === 'pending' ? '#92400e' : '#3e4216' }}>
                    {row.syncStatus === 'pending' ? 'Pending' : 'Synced'}
                  </span>
                </div>
                <div style={{ fontSize: 14, marginTop: 4 }}>{row.crop}</div>
                <div style={{ fontSize: 13, color: '#374151', marginTop: 4 }}>
                  {[left && `${left} in`, right && `${right} out`].filter(Boolean).join(' · ') || 'Recorded'}
                  {row.vehicle_plate ? ` · ${row.vehicle_plate}` : ''}
                </div>
                <div style={{ fontSize: 12, color: '#6b7280', marginTop: 4 }}>
                  {row.ref_code} · {String(row.worked_on || row.created_at || '').slice(0, 10)}
                  {row.place_from || row.place_to ? ` · ${[row.place_from, row.place_to].filter(Boolean).join(' → ')}` : ''}
                  {row.notes ? ` · ${row.notes}` : ''}
                </div>
              </div>
            );
          })}
          {list.length === 0 && <p style={{ color: '#6b7280', fontSize: 13 }}>Nothing recorded for this step yet.</p>}
        </div>
        <MobilePager page={histPage} total={list.length} onChange={setHistPage} />
        {!showingAll && (
          <button type="button" className="btn-primary" style={{ marginTop: 12 }} onClick={() => openStep(stepId, 'form')}>
            Record {step.title.toLowerCase()}
          </button>
        )}
      </div>
    );
  }

  if (savedCard) {
    return (
      <div>
        <h2 className="page-title">{savedCard.step.title}</h2>
        <div className="success-card">
          <h3>Saved</h3>
          <p style={{ color: '#374151', fontSize: 15 }}>
            <strong>{savedCard.crop}</strong>
            {savedCard.incoming > 0 ? ` · ${amount(savedCard.incoming, 'kg')} in` : ''}
            {savedCard.outgoing > 0 ? ` · ${amount(savedCard.outgoing, savedCard.unitOut)} out` : ''}
          </p>
          <div className="success-code">{savedCard.code}</div>
          <button type="button" className="btn-primary" onClick={() => openStep(savedCard.step.id, 'form')}>Record the next one</button>
          <button type="button" className="text-link" style={{ display: 'block', marginTop: 12 }} onClick={() => setViewMode('hub')}>All steps</button>
        </div>
      </div>
    );
  }

  const exportUnit = /oil/i.test(crop) ? 'L' : 'kg';

  return (
    <form onSubmit={handleSave}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <h2 className="page-title" style={{ marginBottom: 0 }}>{step.title}</h2>
        <button type="button" className="text-link" onClick={() => setViewMode('hub')}>All steps</button>
      </div>
      <p style={{ fontSize: 13, color: '#4b5563', margin: '8px 0 12px' }}>{step.sub}. This stays on the phone until it syncs to the office.</p>

      <div className="form-group">
        <label>{step.id === 'export' ? 'What is leaving' : 'Crop'}</label>
        <select className="form-select" value={crop} onChange={(event) => setCrop(event.target.value)}>
          {companyCrops.map((name) => <option key={name} value={name}>{name}</option>)}
        </select>
      </div>

      {step.id === 'offloading' && (
        <div className="form-group">
          <label>Which load</label>
          <select className="form-select" value={loadingUuid} onChange={(event) => chooseLoad(event.target.value)}>
            <option value="">Not linked to a load</option>
            {loads.map((load) => (
              <option key={load.client_uuid} value={load.client_uuid}>
                {load.ref_code} · {load.crop} · {amount(load.qty_in, 'kg')} · {load.vehicle_plate || 'no plate'}
              </option>
            ))}
          </select>
        </div>
      )}

      {step.inLabel && (
        <div className="form-group">
          <label>{step.inLabel} (kg)</label>
          <input className="form-input" inputMode="decimal" value={qtyIn} onChange={(event) => setQtyIn(event.target.value)} placeholder="0" />
        </div>
      )}
      {step.outLabel && (
        <div className="form-group">
          <label>{step.outLabel} ({step.id === 'export' ? exportUnit : step.unit})</label>
          <input className="form-input" inputMode="decimal" value={qtyOut} onChange={(event) => setQtyOut(event.target.value)} placeholder="0 if not finished" />
        </div>
      )}
      {(step.id === 'loading' || step.id === 'offloading' || step.id === 'export') && (
        <div className="form-group">
          <label>Vehicle plate</label>
          <input className="form-input" value={plate} onChange={(event) => setPlate(event.target.value)} placeholder="Optional" />
        </div>
      )}
      {step.id === 'loading' && (
        <>
          <div className="form-group">
            <label>Loaded at</label>
            <input className="form-input" value={placeFrom} onChange={(event) => setPlaceFrom(event.target.value)} placeholder="Yard or buying point" />
          </div>
          <div className="form-group">
            <label>Going to</label>
            <input className="form-input" value={placeTo} onChange={(event) => setPlaceTo(event.target.value)} placeholder="Processing yard" />
          </div>
        </>
      )}
      {step.id === 'export' && (
        <div className="form-group">
          <label>Where it is going</label>
          <input className="form-input" value={placeTo} onChange={(event) => setPlaceTo(event.target.value)} placeholder="Buyer or destination" />
        </div>
      )}
      <div className="form-group">
        <label>Date</label>
        <input className="form-input" type="date" value={workedOn} onChange={(event) => setWorkedOn(event.target.value)} />
      </div>
      <div className="form-group">
        <label>Note</label>
        <textarea className="form-textarea" rows={2} value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Optional" />
      </div>
      <button type="submit" className="btn-primary">Save {step.title.toLowerCase()}</button>
    </form>
  );
}
