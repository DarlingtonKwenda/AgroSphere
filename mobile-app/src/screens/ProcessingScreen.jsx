import { useEffect, useState } from 'react';
import { PackageOpen, Hammer, Droplets, Sparkles, Ship, Sun, Scissors, Wheat } from 'lucide-react';
import { db } from '../db';
import { API_URL } from '../sync';
import { makeUuid } from '../utils';
import { linesFor, processingBlurb, stagesFor, stepById } from '../processLines';
import MobilePager, { pageOf } from '../components/MobilePager';

const ICONS = {
  intake: PackageOpen,
  loading: PackageOpen,
  offloading: PackageOpen,
  cracking: Hammer,
  drying: Sun,
  cleaning: Sparkles,
  seed_clean: Sparkles,
  pulp_seed: Scissors,
  fibre: Scissors,
  powder: Wheat,
  seed: Wheat,
  shells: PackageOpen,
  pressing: Droplets,
  oil: Droplets,
  oil_collect: Droplets,
  butter: Droplets,
  packing: PackageOpen,
  dispatch: Ship,
  export: Ship,
};

function today() {
  return new Date().toISOString().slice(0, 10);
}

function refCode(step) {
  const letters = {
    intake: 'IN',
    loading: 'LD',
    offloading: 'OF',
    cracking: 'CR',
    drying: 'DY',
    cleaning: 'CL',
    seed_clean: 'SC',
    pulp_seed: 'PS',
    fibre: 'FB',
    powder: 'PW',
    seed: 'SD',
    shells: 'SH',
    pressing: 'PR',
    oil: 'OL',
    oil_collect: 'OC',
    butter: 'BT',
    packing: 'PK',
    dispatch: 'DS',
    export: 'EX',
  }[step] || 'PR';
  const day = today().slice(2).replace(/-/g, '');
  const tail = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `${letters}${day}-${tail}`;
}

function amount(value, unit) {
  const qty = Number(value || 0);
  if (!qty) return '';
  return `${qty.toFixed(qty % 1 === 0 ? 0 : 1)} ${unit || 'kg'}`;
}

export default function ProcessingScreen({ agent, company = '', onSaved, openHistory = false }) {
  const lines = linesFor(company);
  const [viewMode, setViewMode] = useState(openHistory ? 'history' : 'lines');
  const [product, setProduct] = useState(lines[0]?.product || '');
  const [stepId, setStepId] = useState('');
  const [rows, setRows] = useState([]);
  const [histPage, setHistPage] = useState(1);
  const [qtyIn, setQtyIn] = useState('');
  const [qtyOut, setQtyOut] = useState('');
  const [plate, setPlate] = useState('');
  const [placeFrom, setPlaceFrom] = useState('');
  const [placeTo, setPlaceTo] = useState('');
  const [workedOn, setWorkedOn] = useState(today());
  const [notes, setNotes] = useState('');
  const [savedCard, setSavedCard] = useState(null);
  const [historyFilter, setHistoryFilter] = useState('all');

  const stages = stagesFor(company, product);
  const step = stepById(stepId, company, product);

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

  useEffect(() => {
    setProduct(linesFor(company)[0]?.product || '');
    setViewMode(openHistory ? 'history' : 'lines');
    setHistoryFilter('all');
    setSavedCard(null);
  }, [company, openHistory]);

  const resetForm = () => {
    setQtyIn('');
    setQtyOut('');
    setPlate('');
    setPlaceFrom('');
    setPlaceTo('');
    setNotes('');
    setWorkedOn(today());
    setSavedCard(null);
    setHistPage(1);
  };

  const openProduct = (name) => {
    setProduct(name);
    setViewMode('stages');
    setSavedCard(null);
  };

  const openStep = (id, mode) => {
    setStepId(id);
    resetForm();
    setHistoryFilter(mode === 'history' ? id : historyFilter);
    setViewMode(mode);
  };

  const handleSave = async (event) => {
    event.preventDefault();
    if (!step || !product) {
      alert('Choose the product and the stage.');
      return;
    }
    const incoming = Number(qtyIn || 0);
    const outgoing = Number(qtyOut || 0);
    if ((step.kind === 'in' || step.kind === 'both') && incoming <= 0) {
      alert('Enter how much was brought in.');
      return;
    }
    if (step.kind === 'out' && outgoing <= 0) {
      alert('Enter how much came out.');
      return;
    }

    const unitOut = step.unit || 'kg';
    const code = refCode(step.id);
    await db.processing_steps.add({
      client_uuid: makeUuid(),
      step: step.id,
      city: agent.city,
      company,
      crop: product,
      ref_code: code,
      loading_uuid: '',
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

    setSavedCard({ code, step, product, incoming, outgoing, unitOut });
    const detail = step.kind === 'out'
      ? `${amount(outgoing, unitOut)} of ${product}`
      : `${amount(incoming, 'kg')} of ${product}`;
    await onSaved(`${step.title} saved. ${detail}.`);
    await loadRows();
  };

  const companyRows = company ? rows.filter((row) => row.company === company) : rows;

  if (viewMode === 'lines') {
    return (
      <div>
        <h2 className="page-title">Processing</h2>
        <p style={{ fontSize: 13, color: '#4b5563', marginTop: -6, marginBottom: 12 }}>{processingBlurb(company)}</p>
        <div className="module-grid">
          {lines.map((line) => (
            <div key={line.product} className="module-block">
              <button type="button" className="module-card" onClick={() => openProduct(line.product)}>
                <div className="module-icon-box" style={{ background: '#f8ecd4', color: '#8a4e12' }}>
                  <Wheat size={18} strokeWidth={2} />
                </div>
                <div>
                  <h3>{line.product}</h3>
                  <p>{line.stages.map((item) => item.title).join(' · ')}</p>
                </div>
              </button>
            </div>
          ))}
        </div>
        <button type="button" className="text-link" style={{ marginTop: 12 }} onClick={() => { setHistoryFilter('all'); setViewMode('history'); }}>
          All processing records
        </button>
      </div>
    );
  }

  if (viewMode === 'stages') {
    return (
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <h2 className="page-title" style={{ marginBottom: 0 }}>{product}</h2>
          <button type="button" className="text-link" onClick={() => setViewMode('lines')}>All products</button>
        </div>
        <p style={{ fontSize: 13, color: '#4b5563', margin: '8px 0 12px' }}>
          Stages for {product} only.
        </p>
        <div className="module-grid">
          {stages.map((item) => {
            const Icon = ICONS[item.id] || Wheat;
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
    const productRows = product && viewMode === 'history' && historyFilter !== 'all'
      ? companyRows.filter((row) => row.crop === product)
      : companyRows;
    const list = showingAll ? companyRows : productRows.filter((row) => row.step === historyFilter);
    const pageRows = pageOf(list, histPage);
    return (
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 14 }}>
          <h2 className="page-title" style={{ marginBottom: 0 }}>{showingAll ? 'Processing records' : (step?.records || 'Stage records')}</h2>
          <button type="button" className="text-link" onClick={() => setViewMode(product && !openHistory ? 'stages' : 'lines')}>
            {product && !openHistory ? 'Stages' : 'All products'}
          </button>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {pageRows.map((row, idx) => {
            const known = stepById(row.step, row.company, row.crop);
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
          {list.length === 0 && <p style={{ color: '#6b7280', fontSize: 13 }}>Nothing recorded for this stage yet.</p>}
        </div>
        <MobilePager page={histPage} total={list.length} onChange={setHistPage} />
        {!showingAll && step && (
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
            <strong>{savedCard.product}</strong>
            {savedCard.incoming > 0 ? ` · ${amount(savedCard.incoming, 'kg')} in` : ''}
            {savedCard.outgoing > 0 ? ` · ${amount(savedCard.outgoing, savedCard.unitOut)} out` : ''}
          </p>
          <div className="success-code">{savedCard.code}</div>
          <button type="button" className="btn-primary" onClick={() => openStep(savedCard.step.id, 'form')}>Record the next one</button>
          <button type="button" className="text-link" style={{ display: 'block', marginTop: 12 }} onClick={() => setViewMode('stages')}>Stages</button>
        </div>
      </div>
    );
  }

  if (!step) {
    return <p className="code-hint">Choose a product, then a stage.</p>;
  }

  return (
    <form onSubmit={handleSave}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <h2 className="page-title" style={{ marginBottom: 0 }}>{step.title}</h2>
        <button type="button" className="text-link" onClick={() => setViewMode('stages')}>Stages</button>
      </div>
      <p style={{ fontSize: 13, color: '#4b5563', margin: '8px 0 12px' }}>{product}. {step.sub}. This stays on the phone until it syncs to the office.</p>

      {step.inLabel && (
        <div className="form-group">
          <label>{step.inLabel}</label>
          <input className="form-input" inputMode="decimal" value={qtyIn} onChange={(event) => setQtyIn(event.target.value)} placeholder="0" />
        </div>
      )}
      {step.outLabel && (
        <div className="form-group">
          <label>{step.outLabel}</label>
          <input className="form-input" inputMode="decimal" value={qtyOut} onChange={(event) => setQtyOut(event.target.value)} placeholder={step.kind === 'out' ? '0' : '0 if not finished'} />
        </div>
      )}
      {step.move && (
        <>
          <div className="form-group">
            <label>Vehicle plate</label>
            <input className="form-input" value={plate} onChange={(event) => setPlate(event.target.value)} placeholder="Optional" />
          </div>
          <div className="form-group">
            <label>From</label>
            <input className="form-input" value={placeFrom} onChange={(event) => setPlaceFrom(event.target.value)} placeholder="Where it came from" />
          </div>
          <div className="form-group">
            <label>To</label>
            <input className="form-input" value={placeTo} onChange={(event) => setPlaceTo(event.target.value)} placeholder="Where it is going" />
          </div>
        </>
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
