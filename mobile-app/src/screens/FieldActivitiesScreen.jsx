import { useEffect, useState } from 'react';
import { db } from '../db';
import { API_URL } from '../sync';
import { makeUuid } from '../utils';
import { recordInCompany } from '../companyScope';
import FarmerCodeField from '../components/FarmerCodeField';
import MobilePager, { pageOf } from '../components/MobilePager';

const ACTIVITIES = [
  'Land preparation',
  'Planting',
  'Weeding',
  'Fertilizing',
  'Spraying',
  'Irrigation',
  'Scouting',
  'Harvesting',
  'Other',
];

function farmerName(farmers, code) {
  const farmer = (farmers || []).find((row) => row.farmer_code === code);
  if (!farmer) return code;
  return `${farmer.first_name || ''} ${farmer.surname || ''}`.trim() || code;
}

export default function FieldActivitiesScreen({ agent, farmers, products = [], company = '', onSaved, openHistory = false }) {
  const [viewMode, setViewMode] = useState(openHistory ? 'history' : 'form');
  const [historyList, setHistoryList] = useState([]);
  const [histPage, setHistPage] = useState(1);
  const [farmerCode, setFarmerCode] = useState('');
  const [activityName, setActivityName] = useState(ACTIVITIES[0]);
  const [cropName, setCropName] = useState('');
  const [activityDate, setActivityDate] = useState(new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');
  const [savedCard, setSavedCard] = useState(null);

  const loadHistory = async () => {
    const localRows = await db.field_activities.where('city').equals(agent.city).toArray();
    let merged = [...localRows.reverse()];

    if (navigator.onLine) {
      try {
        const res = await fetch(`${API_URL}/api/dashboard?city=${encodeURIComponent(agent.city)}`);
        if (res.ok) {
          const json = await res.json();
          const remote = json.fieldActivities || [];
          await db.meta.put({ key: `activities_${agent.city}`, value: remote });
          for (const row of remote) {
            if (!merged.some((item) => item.client_uuid === row.client_uuid)) merged.push(row);
          }
        }
      } catch {
        // keep the local list
      }
    } else {
      const cached = await db.meta.get(`activities_${agent.city}`);
      for (const row of cached?.value || []) {
        if (!merged.some((item) => item.client_uuid === row.client_uuid)) merged.push(row);
      }
    }
    setHistoryList(merged);
  };

  useEffect(() => {
    loadHistory();
  }, [agent.city]);

  const handleSave = async (event) => {
    event.preventDefault();
    if (!farmerCode || !activityName) {
      alert('Choose the farmer and the activity done on the field.');
      return;
    }

    await db.field_activities.add({
      client_uuid: makeUuid(),
      farmer_code: farmerCode,
      city: agent.city,
      company,
      activity_name: activityName,
      crop_name: cropName,
      activity_date: activityDate,
      notes,
      officer_name: agent.full_name || agent.username || '',
      syncStatus: 'pending',
    });

    setSavedCard({ farmerCode, activityName, cropName, activityDate });
    setNotes('');
    await onSaved(`Recorded ${activityName} for ${farmerCode}.`);
    await loadHistory();
  };

  if (viewMode === 'history') {
    const shown = company ? historyList.filter((row) => recordInCompany(row, company, products)) : historyList;
    const pageRows = pageOf(shown, histPage);
    return (
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <h2 className="page-title" style={{ marginBottom: 0 }}>Field work history ({shown.length})</h2>
          <button
            type="button"
            onClick={() => setViewMode('form')}
            style={{ border: '1px solid #6e7330', background: '#f7f8f2', color: '#14110e', padding: '7px 12px', borderRadius: 0, fontSize: 12, fontWeight: 700, cursor: 'pointer' }}
          >
            + Record activity
          </button>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {pageRows.map((row, idx) => (
            <div key={row.client_uuid || row.id || idx} style={{ background: 'white', borderRadius: 0, padding: 14, border: '1px solid #e5e7eb' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong style={{ fontSize: 15 }}>{row.activity_name}</strong>
                <span style={{ fontSize: 11, fontWeight: 700, padding: '3px 8px', borderRadius: 0, background: row.syncStatus === 'pending' ? '#fef3c7' : '#e8ead4', color: row.syncStatus === 'pending' ? '#92400e' : '#3e4216' }}>
                  {row.syncStatus === 'pending' ? 'Pending' : 'Synced'}
                </span>
              </div>
              <div style={{ fontSize: 13, color: '#374151', marginTop: 4 }}>
                {farmerName(farmers, row.farmer_code)} • <strong>{row.farmer_code}</strong>
                {row.crop_name ? ` • ${row.crop_name}` : ''}
              </div>
              <div style={{ fontSize: 12, color: '#6b7280', marginTop: 4 }}>
                {String(row.activity_date || row.created_at || '').slice(0, 10)}
                {row.notes ? ` • ${row.notes}` : ''}
              </div>
            </div>
          ))}
          {historyList.length === 0 && <p style={{ color: '#6b7280', fontSize: 13 }}>No field activities recorded yet.</p>}
        </div>
        <MobilePager page={histPage} total={shown.length} onChange={setHistPage} />
      </div>
    );
  }

  if (savedCard) {
    return (
      <div>
        <h2 className="page-title">Field work</h2>
        <div className="success-card">
          <h3>Activity recorded</h3>
          <p style={{ color: '#374151', fontSize: 15 }}>
            <strong>{savedCard.activityName}</strong>
            {savedCard.cropName ? ` • ${savedCard.cropName}` : ''} on {savedCard.activityDate}
          </p>
          <div className="success-code">{savedCard.farmerCode}</div>
          <button type="button" className="btn-primary" onClick={() => setSavedCard(null)}>Record another activity</button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSave}>
      <h2 className="page-title">Field work</h2>
      <p style={{ fontSize: 13, color: '#4b5563', marginTop: -6, marginBottom: 12 }}>
        Record the work done with a {company} farmer. Crops listed here are {company} products.
      </p>
      <FarmerCodeField farmers={farmers} city={agent.city} value={farmerCode} onChange={setFarmerCode} />
      <div className="form-group">
        <label>Activity on the field</label>
        <select className="form-select" value={activityName} onChange={(event) => setActivityName(event.target.value)}>
          {ACTIVITIES.map((name) => <option key={name} value={name}>{name}</option>)}
        </select>
      </div>
      <div className="form-group">
        <label>Crop</label>
        <select className="form-select" value={cropName} onChange={(event) => setCropName(event.target.value)}>
          <option value="">Not specified</option>
          {(products || []).map((product) => (
            <option key={product.id || product.name} value={product.name}>{product.name}</option>
          ))}
        </select>
      </div>
      <div className="form-group">
        <label>Date</label>
        <input className="form-input" type="date" value={activityDate} onChange={(event) => setActivityDate(event.target.value)} />
      </div>
      <div className="form-group">
        <label>What was done</label>
        <textarea className="form-textarea" rows={3} placeholder="For example: weeded 2 hectares of chilli, or sprayed the north plot." value={notes} onChange={(event) => setNotes(event.target.value)} />
      </div>
      <button type="submit" className="btn-primary">Save field activity</button>
    </form>
  );
}
