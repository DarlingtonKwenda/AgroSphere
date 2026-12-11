import { useEffect, useState } from 'react';
import { History } from 'lucide-react';
import { db } from '../db';
import { API_URL } from '../sync';
import { makeUuid } from '../utils';
import MobilePager, { pageOf } from '../components/MobilePager';

export default function TrainingScreen({ agent, farmers, trainings, onSaved }) {
  const [viewMode, setViewMode] = useState('form');
  const [historyList, setHistoryList] = useState([]);
  const [histPage, setHistPage] = useState(1);

  const [topic, setTopic] = useState(trainings[0]?.title || '');
  const [wardFilter, setWardFilter] = useState('ALL');
  const [searchText, setSearchText] = useState('');
  const [limit, setLimit] = useState(25);
  const [selectedCodes, setSelectedCodes] = useState([]);
  const [manualCode, setManualCode] = useState('');
  const [trainerName, setTrainerName] = useState(agent.full_name || agent.username || '');
  const [trainingDate, setTrainingDate] = useState(new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');

  const loadHistory = async () => {
    const localRows = await db.trainings.where('city').equals(agent.city).toArray();
    let merged = [...localRows.reverse()];

    if (navigator.onLine) {
      try {
        const res = await fetch(`${API_URL}/api/dashboard?city=${encodeURIComponent(agent.city)}`);
        if (res.ok) {
          const json = await res.json();
          const remote = json.trainings || [];
          await db.meta.put({ key: `trainings_${agent.city}`, value: remote });
          for (const r of remote) {
            if (!merged.some((x) => x.client_uuid === r.client_uuid)) merged.push(r);
          }
        }
      } catch {
        // fallback
      }
    } else {
      const cached = await db.meta.get(`trainings_${agent.city}`);
      for (const r of cached?.value || []) {
        if (!merged.some((x) => x.client_uuid === r.client_uuid)) merged.push(r);
      }
    }
    setHistoryList(merged);
  };

  useEffect(() => {
    loadHistory();
  }, [agent.city]);

  const activeTraining = trainings.find((t) => t.title === topic);
  const wardOptions = [...new Set(farmers.map((f) => f.ward).filter(Boolean))];

  const filteredFarmers = farmers.filter((f) => {
    const matchesWard = wardFilter === 'ALL' || f.ward === wardFilter;
    const q = searchText.trim().toLowerCase();
    const matchesSearch =
      !q ||
      (f.farmer_code || '').toLowerCase().includes(q) ||
      (f.first_name || '').toLowerCase().includes(q) ||
      (f.surname || '').toLowerCase().includes(q) ||
      (f.national_id || '').toLowerCase().includes(q);
    return matchesWard && matchesSearch;
  });

  const visibleFarmers = filteredFarmers.slice(0, limit);
  const hasMore = filteredFarmers.length > visibleFarmers.length;

  const toggleFarmer = (code) => {
    setSelectedCodes((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]
    );
  };

  const selectAllFiltered = () => {
    const codes = filteredFarmers.map((f) => f.farmer_code);
    setSelectedCodes((prev) => [...new Set([...prev, ...codes])]);
  };

  const clearAll = () => {
    setSelectedCodes([]);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    const allCodes = [...selectedCodes];
    if (manualCode.trim() && !allCodes.includes(manualCode.trim())) {
      allCodes.push(manualCode.trim());
    }

    if (!topic) {
      alert('Please select a Training Program.');
      return;
    }
    if (allCodes.length === 0) {
      alert('Check at least 1 farmer (or enter a Farmer Code).');
      return;
    }

    for (const code of allCodes) {
      await db.trainings.add({
        client_uuid: makeUuid(),
        farmer_code: code,
        city: agent.city,
        topic,
        trainer_name: trainerName,
        training_date: trainingDate,
        notes,
        syncStatus: 'pending',
      });
    }

    setSelectedCodes([]);
    setManualCode('');
    setNotes('');
    await onSaved(`Recorded training for ${allCodes.length} farmer(s)!`);
    await loadHistory();
  };

  const isVideo =
    activeTraining?.material_file_type?.startsWith('video/') ||
    /\.(mp4|webm|mov)$/i.test(activeTraining?.material_file_name || '');
  const isImage =
    activeTraining?.material_file_type?.startsWith('image/') ||
    /\.(jpg|jpeg|png|webp)$/i.test(activeTraining?.material_file_name || '');

  const totalCount =
    selectedCodes.length + (manualCode.trim() && !selectedCodes.includes(manualCode.trim()) ? 1 : 0);

  if (viewMode === 'history') {
    const pageRows = pageOf(historyList, histPage);
    return (
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <h2 className="page-title" style={{ marginBottom: 0 }}>Training History ({historyList.length})</h2>
          <button
            type="button"
            onClick={() => setViewMode('form')}
            style={{ border: '1px solid #245c3c', background: '#ecfdf5', color: '#14452b', padding: '7px 12px', borderRadius: 999, fontSize: 12, fontWeight: 700, cursor: 'pointer' }}
          >
            + Record Training
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {pageRows.map((t, idx) => (
            <div key={t.client_uuid || t.id || idx} style={{ background: 'white', borderRadius: 12, padding: 14, border: '1px solid #e5e7eb' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong style={{ fontSize: 14 }}>{t.topic}</strong>
                <span style={{ fontSize: 11, fontWeight: 700, padding: '3px 8px', borderRadius: 999, background: t.syncStatus === 'pending' ? '#fef3c7' : '#d1fae5', color: t.syncStatus === 'pending' ? '#92400e' : '#065f46' }}>
                  {t.syncStatus === 'pending' ? '⏳ Pending' : '✅ Synced'}
                </span>
              </div>
              <div style={{ fontSize: 13, color: '#374151', marginTop: 4 }}>
                Farmer: <strong>{t.farmer_code}</strong> • Officer: {t.trainer_name || '-'}
              </div>
              <div style={{ fontSize: 12, color: '#6b7280', marginTop: 4 }}>
                Date: {t.training_date || String(t.created_at || '').slice(0, 10)}
              </div>
            </div>
          ))}
          {historyList.length === 0 && <p style={{ color: '#6b7280', fontSize: 13 }}>No training sessions recorded yet.</p>}
        </div>

        <MobilePager page={histPage} total={historyList.length} onChange={setHistPage} />
      </div>
    );
  }

  return (
    <form onSubmit={handleSave}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
        <h2 className="page-title" style={{ marginBottom: 0 }}>Group Training</h2>
        <button
          type="button"
          onClick={() => { loadHistory(); setHistPage(1); setViewMode('history'); }}
          style={{ display: 'inline-flex', alignItems: 'center', gap: 5, border: '1px solid #1d63b8', background: '#eff6ff', color: '#1d63b8', padding: '7px 12px', borderRadius: 999, fontSize: 12, fontWeight: 700, cursor: 'pointer' }}
        >
          <History size={14} /> History ({historyList.length})
        </button>
      </div>

      <div className="form-group">
        <label>Training Program (Set by HQ)</label>
        <select className="form-select" value={topic} onChange={(e) => setTopic(e.target.value)}>
          <option value="">-- Select HQ Training --</option>
          {trainings.map((t) => <option key={t.id} value={t.title}>{t.title}</option>)}
        </select>
      </div>

      {activeTraining && (activeTraining.material_content || activeTraining.material_file_url) && (
        <div style={{ background: '#eef7f1', border: '1px solid #a7f3d0', borderRadius: 12, padding: 14, marginBottom: 16 }}>
          <p style={{ fontSize: 12, fontWeight: 700, color: '#14452b', marginBottom: 6 }}>📚 HQ TRAINING MATERIAL</p>
          {activeTraining.material_content && <p style={{ fontSize: 14, color: '#1f2937', whiteSpace: 'pre-line', marginBottom: 8 }}>{activeTraining.material_content}</p>}
          {activeTraining.material_file_url && isVideo && <video controls style={{ width: '100%', borderRadius: 10, marginTop: 6, background: '#000' }} src={`${API_URL}${activeTraining.material_file_url}`} />}
          {activeTraining.material_file_url && isImage && <img alt={activeTraining.material_file_name} style={{ width: '100%', borderRadius: 10, marginTop: 6 }} src={`${API_URL}${activeTraining.material_file_url}`} />}
          {activeTraining.material_file_url && !isVideo && !isImage && (
            <a href={`${API_URL}${activeTraining.material_file_url}`} target="_blank" rel="noreferrer" style={{ display: 'inline-block', marginTop: 6, background: '#245c3c', color: 'white', padding: '8px 12px', borderRadius: 8, fontSize: 13, fontWeight: 600, textDecoration: 'none' }}>
              📄 Open {activeTraining.material_file_name}
            </a>
          )}
        </div>
      )}

      <div className="form-group">
        <label>Filter {agent.city} Farmers by Ward</label>
        <select className="form-select" value={wardFilter} onChange={(e) => { setWardFilter(e.target.value); setLimit(25); }}>
          <option value="ALL">All Wards in {agent.city} ({farmers.length})</option>
          {wardOptions.map((w) => <option key={w} value={w}>{w}</option>)}
        </select>
      </div>

      {selectedCodes.length > 0 && (
        <div style={{ background: '#ecfdf5', border: '1px solid #a7f3d0', borderRadius: 10, padding: 10, marginBottom: 12 }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: '#065f46', marginBottom: 6 }}>SELECTED FARMERS ({selectedCodes.length})</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {selectedCodes.map((code) => {
              const f = farmers.find((x) => x.farmer_code === code);
              return (
                <span key={code} style={{ background: 'white', border: '1px solid #16a34a', color: '#14452b', padding: '3px 8px', borderRadius: 999, fontSize: 12, fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  {f ? `${f.first_name} (${code})` : code}
                  <button type="button" onClick={() => toggleFarmer(code)} style={{ border: 'none', background: 'none', color: '#dc2626', fontWeight: 800, cursor: 'pointer' }}>×</button>
                </span>
              );
            })}
          </div>
        </div>
      )}

      <div className="form-group">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
          <label style={{ marginBottom: 0 }}>Showing {visibleFarmers.length} of {filteredFarmers.length}</label>
          <div style={{ display: 'flex', gap: 6 }}>
            <button type="button" onClick={selectAllFiltered} style={{ border: 'none', background: '#d1fae5', color: '#065f46', padding: '4px 10px', borderRadius: 6, fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>Select All ({filteredFarmers.length})</button>
            <button type="button" onClick={clearAll} style={{ border: 'none', background: '#fee2e2', color: '#991b1b', padding: '4px 10px', borderRadius: 6, fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>Clear</button>
          </div>
        </div>

        <input className="form-input" style={{ marginBottom: 8 }} placeholder="Search by name, code, or National ID..." value={searchText} onChange={(e) => { setSearchText(e.target.value); setLimit(25); }} />

        <div style={{ background: 'white', border: '1px solid #e5e7eb', borderRadius: 12, maxHeight: 220, overflowY: 'auto' }}>
          {visibleFarmers.length === 0 ? (
            <p style={{ padding: 12, fontSize: 13, color: '#6b7280' }}>No matching farmers found.</p>
          ) : (
            visibleFarmers.map((f) => {
              const checked = selectedCodes.includes(f.farmer_code);
              return (
                <label key={f.farmer_code} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', borderBottom: '1px solid #f3f4f6', cursor: 'pointer', background: checked ? '#ecfdf5' : 'white' }}>
                  <input type="checkbox" checked={checked} onChange={() => toggleFarmer(f.farmer_code)} style={{ width: 18, height: 18, accentColor: '#245c3c' }} />
                  <div style={{ fontSize: 14 }}>
                    <strong>{f.first_name} {f.surname}</strong>{' '}
                    <span style={{ color: '#245c3c', fontFamily: 'monospace', fontWeight: 700 }}>({f.farmer_code})</span>
                    <div style={{ fontSize: 12, color: '#6b7280' }}>{f.ward || agent.city} • ID: {f.national_id}</div>
                  </div>
                </label>
              );
            })
          )}
          {hasMore && (
            <button type="button" onClick={() => setLimit((l) => l + 25)} style={{ width: '100%', padding: 10, background: '#f3f4f6', border: 'none', color: '#1d63b8', fontWeight: 700, fontSize: 13, cursor: 'pointer' }}>
              Load 25 More ({filteredFarmers.length - visibleFarmers.length} remaining)
            </button>
          )}
        </div>
      </div>

      <div className="form-group"><label>Or Add Extra Farmer Code Manually (Optional)</label><input className="form-input" placeholder="e.g. MA-1234" value={manualCode} onChange={(e) => setManualCode(e.target.value)} /></div>
      <div className="form-group"><label>Trainer / Field Officer</label><input className="form-input" value={trainerName} onChange={(e) => setTrainerName(e.target.value)} /></div>
      <div className="form-group"><label>Training Date</label><input className="form-input" type="date" value={trainingDate} onChange={(e) => setTrainingDate(e.target.value)} /></div>
      <div className="form-group"><label>Session Notes</label><textarea className="form-textarea" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} /></div>

      <button type="submit" className="btn-primary">Record Group Training ({totalCount} Farmer{totalCount === 1 ? '' : 's'})</button>
    </form>
  );
}