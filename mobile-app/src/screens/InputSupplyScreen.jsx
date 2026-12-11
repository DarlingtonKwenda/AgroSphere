import { useEffect, useState } from 'react';
import { History } from 'lucide-react';
import { db } from '../db';
import { API_URL } from '../sync';
import { makeUuid } from '../utils';
import FarmerCodeField from '../components/FarmerCodeField';
import MobilePager, { pageOf } from '../components/MobilePager';

export default function InputSupplyScreen({ agent, farmers, inputCatalog = [], onSaved }) {
  const [viewMode, setViewMode] = useState('form');
  const [historyList, setHistoryList] = useState([]);
  const [histPage, setHistPage] = useState(1);

  const [farmerCode, setFarmerCode] = useState('');
  const [inputName, setInputName] = useState(inputCatalog[0]?.name || '');
  const [unit, setUnit] = useState('kg');
  const [quantity, setQuantity] = useState('');
  const [suppliedAt, setSuppliedAt] = useState(new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');
  const [savedCard, setSavedCard] = useState(null);

  const loadHistory = async () => {
    const localRows = await db.input_supplies.where('city').equals(agent.city).toArray();
    let merged = [...localRows.reverse()];

    if (navigator.onLine) {
      try {
        const res = await fetch(`${API_URL}/api/dashboard?city=${encodeURIComponent(agent.city)}`);
        if (res.ok) {
          const json = await res.json();
          const remote = json.inputSupplies || [];
          await db.meta.put({ key: `inputs_${agent.city}`, value: remote });
          for (const r of remote) {
            if (!merged.some((x) => x.client_uuid === r.client_uuid)) merged.push(r);
          }
        }
      } catch {
        // fallback
      }
    } else {
      const cached = await db.meta.get(`inputs_${agent.city}`);
      for (const r of cached?.value || []) {
        if (!merged.some((x) => x.client_uuid === r.client_uuid)) merged.push(r);
      }
    }
    setHistoryList(merged);
  };

  useEffect(() => {
    loadHistory();
  }, [agent.city]);

  const amountUnit = (catalogUnit) => {
    const text = String(catalogUnit || '').trim().toLowerCase().replace(/\s+/g, '');
    if (!text || text === 'kg' || text.includes('bag')) return 'kg';
    return catalogUnit;
  };

  const handleInputChange = (name) => {
    setInputName(name);
    const found = inputCatalog.find((i) => i.name === name);
    if (found) setUnit(amountUnit(found.unit));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!farmerCode || !inputName || !quantity || Number(quantity) <= 0) {
      alert('Please select Farmer, Input Item, and enter a valid Quantity.');
      return;
    }

    await db.input_supplies.add({
      client_uuid: makeUuid(),
      farmer_code: farmerCode,
      city: agent.city,
      input_name: inputName,
      quantity: Number(quantity),
      unit,
      unit_cost: 0,
      total_value: 0,
      supply_type: 'Grant',
      supplied_at: suppliedAt,
      notes,
      syncStatus: 'pending',
    });

    setSavedCard({ farmerCode, inputName, quantity, unit });
    setQuantity('');
    setNotes('');
    await onSaved(`Issued ${quantity} ${unit} of ${inputName} to ${farmerCode}!`);
    await loadHistory();
  };

  if (viewMode === 'history') {
    const pageRows = pageOf(historyList, histPage);
    return (
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <h2 className="page-title" style={{ marginBottom: 0 }}>Input History ({historyList.length})</h2>
          <button
            type="button"
            onClick={() => setViewMode('form')}
            style={{ border: '1px solid #245c3c', background: '#ecfdf5', color: '#14452b', padding: '7px 12px', borderRadius: 999, fontSize: 12, fontWeight: 700, cursor: 'pointer' }}
          >
            + Issue Input
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {pageRows.map((i, idx) => (
            <div key={i.client_uuid || i.id || idx} style={{ background: 'white', borderRadius: 12, padding: 14, border: '1px solid #e5e7eb' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong style={{ fontSize: 15 }}>{i.input_name}</strong>
                <span style={{ fontSize: 11, fontWeight: 700, padding: '3px 8px', borderRadius: 999, background: i.syncStatus === 'pending' ? '#fef3c7' : '#d1fae5', color: i.syncStatus === 'pending' ? '#92400e' : '#065f46' }}>
                  {i.syncStatus === 'pending' ? '⏳ Pending' : '✅ Synced'}
                </span>
              </div>
              <div style={{ fontSize: 13, color: '#374151', marginTop: 4 }}>
                Farmer: <strong>{i.farmer_code}</strong> • Amount: <strong>{Number(i.quantity).toFixed(1)} {i.unit}</strong>
              </div>
              <div style={{ fontSize: 12, color: '#6b7280', marginTop: 4 }}>
                Date: {String(i.supplied_at || i.created_at || '').slice(0, 10)}
              </div>
            </div>
          ))}
          {historyList.length === 0 && <p style={{ color: '#6b7280', fontSize: 13 }}>No input supplies recorded yet.</p>}
        </div>

        <MobilePager page={histPage} total={historyList.length} onChange={setHistPage} />
      </div>
    );
  }

  if (savedCard) {
    return (
      <div>
        <h2 className="page-title">Input Supply</h2>
        <div className="success-card">
          <h3>✅ Input Supply Recorded!</h3>
          <p style={{ color: '#374151', fontSize: 15 }}>
            Issued <strong>{savedCard.quantity} {savedCard.unit}</strong> of <strong>{savedCard.inputName}</strong>
          </p>
          <div className="success-code">{savedCard.farmerCode}</div>
          <button type="button" className="btn-primary" onClick={() => setSavedCard(null)}>Issue Another Input</button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSave}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
        <h2 className="page-title" style={{ marginBottom: 0 }}>Input Supply</h2>
        <button
          type="button"
          onClick={() => { loadHistory(); setHistPage(1); setViewMode('history'); }}
          style={{ display: 'inline-flex', alignItems: 'center', gap: 5, border: '1px solid #1d63b8', background: '#eff6ff', color: '#1d63b8', padding: '7px 12px', borderRadius: 999, fontSize: 12, fontWeight: 700, cursor: 'pointer' }}
        >
          <History size={14} /> History ({historyList.length})
        </button>
      </div>

      <FarmerCodeField farmers={farmers} city={agent.city} value={farmerCode} onChange={setFarmerCode} />
      <div className="form-group">
        <label>Input Item (Set by HQ)</label>
        {inputCatalog.length > 0 ? (
          <select className="form-select" value={inputName} onChange={(e) => handleInputChange(e.target.value)}>
            <option value="">-- Select Input --</option>
            {inputCatalog.map((inp) => (
              <option key={inp.id} value={inp.name}>{inp.name} ({amountUnit(inp.unit)})</option>
            ))}
          </select>
        ) : (
          <input className="form-input" placeholder="e.g. Rosella Seed" value={inputName} onChange={(e) => setInputName(e.target.value)} />
        )}
      </div>

      <div className="form-group">
        <label>{unit === 'kg' ? 'Kilograms given' : `Quantity given (${unit})`}</label>
        <input className="form-input" type="number" step="0.01" placeholder={unit === 'kg' ? 'Type the kilograms' : 'Type the amount'} value={quantity} onChange={(e) => setQuantity(e.target.value)} />
        {unit === 'kg' && <p style={{ fontSize: 12, color: '#6b7280', margin: '6px 0 0' }}>Type the kilograms you want to give. It is not counted in 50 kg bags.</p>}
      </div>

      <div className="form-group"><label>Date Given</label><input className="form-input" type="date" value={suppliedAt} onChange={(e) => setSuppliedAt(e.target.value)} /></div>
      <div className="form-group"><label>Notes (Optional)</label><textarea className="form-textarea" rows={2} placeholder="Any remarks..." value={notes} onChange={(e) => setNotes(e.target.value)} /></div>

      <button type="submit" className="btn-primary">Save Input Supply</button>
    </form>
  );
}