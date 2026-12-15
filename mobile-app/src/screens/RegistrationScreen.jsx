import { useEffect, useState } from 'react';
import { Pencil, ArrowLeft } from 'lucide-react';
import { db } from '../db';
import { makeUuid, districtLetters } from '../utils';
import MobilePager, { pageOf } from '../components/MobilePager';

const FARMER_TYPES = ['Organic', 'Inorganic', 'Both'];

function certNames(value) {
  if (Array.isArray(value)) return value;
  try {
    const parsed = JSON.parse(value || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function TypeAndCerts({ farmerType, onType, selected, onToggle, certifications }) {
  return (
    <>
      <div className="form-group">
        <label>Farmer type</label>
        <div className="pill-group">
          {FARMER_TYPES.map((type) => (
            <button type="button" key={type} className={`pill-option ${farmerType === type ? 'active' : ''}`} onClick={() => onType(type)}>
              {type}
            </button>
          ))}
        </div>
      </div>
      <div className="form-group">
        <label>Certifications trained on</label>
        {certifications.length === 0 && <p className="code-hint">No certifications have been added in the office yet.</p>}
        {certifications.map((item) => (
          <label key={item.id || item.name} className="checkbox-row">
            <input type="checkbox" checked={selected.includes(item.name)} onChange={() => onToggle(item.name)} />
            <span>{item.name}</span>
          </label>
        ))}
      </div>
    </>
  );
}

export default function RegistrationScreen({ agent, wards, farmers = [], certifications = [], onSaved, onGoHome, openHistory = false }) {
  const [viewMode, setViewMode] = useState(openHistory ? 'history' : 'form');
  const [search, setSearch] = useState('');
  const [histPage, setHistPage] = useState(1);
  const [editing, setEditing] = useState(null);

  const [codeRest, setCodeRest] = useState('');
  const [firstName, setFirstName] = useState('');
  const [surname, setSurname] = useState('');
  const [gender, setGender] = useState('Male');
  const [maritalStatus, setMaritalStatus] = useState('Single');
  const [dob, setDob] = useState('');
  const [nationalId, setNationalId] = useState('');
  const [cellNumber, setCellNumber] = useState('');
  const [ward, setWard] = useState(wards[0]?.ward || '');
  const [farmerType, setFarmerType] = useState('');
  const [chosenCerts, setChosenCerts] = useState([]);
  const [hasBank, setHasBank] = useState(false);
  const [bankName, setBankName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [saving, setSaving] = useState(false);
  const [savedFarmer, setSavedFarmer] = useState(null);
  const [storedFarmers, setStoredFarmers] = useState([]);

  useEffect(() => {
    if (openHistory) {
      setViewMode('history');
      setSavedFarmer(null);
    }
  }, [openHistory]);

  useEffect(() => {
    if (viewMode !== 'history') return undefined;
    let cancel = false;
    db.farmers.where('city').equals(agent.city).toArray().then((rows) => {
      if (!cancel) setStoredFarmers(rows);
    }).catch(() => {
      if (!cancel) setStoredFarmers([]);
    });
    return () => {
      cancel = true;
    };
  }, [viewMode, agent.city, farmers]);

  const handleSave = async (e) => {
    e.preventDefault();
    if (saving) return;

    const cleanId = nationalId.trim().toUpperCase();
    const idPattern = /^\d{2}-?\d{5,8}-?[A-Z]-?\d{2}$/;
    const prefix = districtLetters(agent.city);
    let rest = codeRest.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
    if (rest.startsWith(prefix)) rest = rest.slice(prefix.length);
    const farmerCode = `${prefix}${rest}`;

    if (!rest) {
      alert('Type the rest of the farmer code. The first two letters are the district.');
      return;
    }
    if (farmers.some((row) => String(row.farmer_code || '').toUpperCase() === farmerCode)) {
      alert('That farmer code is already used. Type a different ending.');
      return;
    }

    if (!farmerType) {
      alert('Choose the farmer type: Organic, Inorganic, or Both.');
      return;
    }
    if (!firstName || !surname || !dob || !cleanId || !ward) {
      alert('Please fill First Name, Surname, Date of Birth, National ID, and Ward.');
      return;
    }
    if (!idPattern.test(cleanId)) {
      alert('Invalid National ID format. Use format like: 63-2172505B42 or 63-989578-N-77');
      return;
    }
    if (hasBank && (!bankName || !accountNumber)) {
      alert('Please enter Bank Name and Account Number.');
      return;
    }

    setSaving(true);
    try {
      await db.farmers.add({
        client_uuid: makeUuid(),
        farmer_code: farmerCode,
        first_name: firstName,
        surname,
        gender,
        marital_status: maritalStatus,
        date_of_birth: dob,
        national_id: cleanId,
        cell_number: cellNumber.trim(),
        ward,
        city: agent.city,
        province: agent.province,
        farmer_type: farmerType,
        certifications: chosenCerts,
        has_bank_details: hasBank,
        bank_name: hasBank ? bankName : '',
        account_number: hasBank ? accountNumber : '',
        saved_at: new Date().toISOString(),
        syncStatus: 'pending',
      });

      setSavedFarmer({ farmerCode, fullName: `${firstName} ${surname}` });
      setCodeRest('');
      setFirstName('');
      setSurname('');
      setMaritalStatus('Single');
      setDob('');
      setNationalId('');
      setCellNumber('');
      setFarmerType('');
      setChosenCerts([]);
      setHasBank(false);
      setBankName('');
      setAccountNumber('');

      await onSaved(`Farmer ${farmerCode} saved!`);
    } finally {
      setSaving(false);
    }
  };

  const startEdit = (f) => {
    setEditing({
      ...f,
      first_name: f.first_name || '',
      surname: f.surname || '',
      gender: f.gender || 'Male',
      marital_status: f.marital_status || 'Single',
      date_of_birth: f.date_of_birth || '',
      national_id: f.national_id || '',
      cell_number: f.cell_number || '',
      ward: f.ward || wards[0]?.ward || '',
      farmer_type: f.farmer_type || '',
      certifications: certNames(f.certifications),
      has_bank_details: Boolean(f.has_bank_details),
      bank_name: f.bank_name || '',
      account_number: f.account_number || '',
    });
  };

  const saveEdit = async (e) => {
    e.preventDefault();
    if (!editing.first_name || !editing.surname) {
      alert('First Name and Surname are required.');
      return;
    }
    if (!editing.farmer_type) {
      alert('Choose the farmer type: Organic, Inorganic, or Both.');
      return;
    }
    setSaving(true);
    try {
      const existingLocal = await db.farmers.where('farmer_code').equals(editing.farmer_code).first();
      const payload = {
        first_name: editing.first_name,
        surname: editing.surname,
        gender: editing.gender,
        marital_status: editing.marital_status,
        date_of_birth: editing.date_of_birth,
        national_id: editing.national_id.trim().toUpperCase(),
        cell_number: editing.cell_number,
        ward: editing.ward,
        farmer_type: editing.farmer_type,
        certifications: certNames(editing.certifications),
        city: agent.city,
        province: agent.province,
        has_bank_details: editing.has_bank_details,
        bank_name: editing.has_bank_details ? editing.bank_name : '',
        account_number: editing.has_bank_details ? editing.account_number : '',
        syncStatus: 'pending',
      };

      if (existingLocal) {
        await db.farmers.update(existingLocal.id, payload);
      } else {
        await db.farmers.add({
          ...payload,
          client_uuid: editing.client_uuid || makeUuid(),
          farmer_code: editing.farmer_code,
        });
      }

      const code = editing.farmer_code;
      setEditing(null);
      await onSaved(`Updated Farmer ${code}!`);
    } finally {
      setSaving(false);
    }
  };

  if (editing) {
    return (
      <form onSubmit={saveEdit}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
          <button type="button" className="back-btn" onClick={() => setEditing(null)}>
            <ArrowLeft size={16} /> Back
          </button>
          <h2 className="page-title" style={{ marginBottom: 0 }}>Edit {editing.farmer_code}</h2>
        </div>
        <div className="form-group"><label>First Name</label><input className="form-input" value={editing.first_name} onChange={(e) => setEditing({ ...editing, first_name: e.target.value })} /></div>
        <div className="form-group"><label>Surname</label><input className="form-input" value={editing.surname} onChange={(e) => setEditing({ ...editing, surname: e.target.value })} /></div>
        <div className="form-group"><label>Cell Number</label><input className="form-input" type="tel" value={editing.cell_number} onChange={(e) => setEditing({ ...editing, cell_number: e.target.value })} /></div>
        <div className="form-group"><label>National ID</label><input className="form-input" value={editing.national_id} onChange={(e) => setEditing({ ...editing, national_id: e.target.value.toUpperCase() })} /></div>
        <div className="form-group">
          <label>Ward</label>
          <select className="form-select" value={editing.ward} onChange={(e) => setEditing({ ...editing, ward: e.target.value })}>
            {wards.map((w) => <option key={w.id} value={w.ward}>{w.ward}</option>)}
          </select>
        </div>
        <TypeAndCerts
          farmerType={editing.farmer_type}
          onType={(type) => setEditing({ ...editing, farmer_type: type })}
          selected={certNames(editing.certifications)}
          onToggle={(name) => {
            const current = certNames(editing.certifications);
            const next = current.includes(name) ? current.filter((item) => item !== name) : [...current, name];
            setEditing({ ...editing, certifications: next });
          }}
          certifications={certifications}
        />
        <label className="checkbox-row">
          <input type="checkbox" checked={editing.has_bank_details} onChange={(e) => setEditing({ ...editing, has_bank_details: e.target.checked })} />
          <span>Has Bank Details?</span>
        </label>
        {editing.has_bank_details && (
          <div style={{ background: '#f7f8f2', border: '1px solid #b06820', padding: 12, borderRadius: 0, marginBottom: 14 }}>
            <div className="form-group"><label>Bank / Mobile Money</label><input className="form-input" value={editing.bank_name} onChange={(e) => setEditing({ ...editing, bank_name: e.target.value })} /></div>
            <div className="form-group" style={{ marginBottom: 0 }}><label>Account Number</label><input className="form-input" value={editing.account_number} onChange={(e) => setEditing({ ...editing, account_number: e.target.value })} /></div>
          </div>
        )}
        <button type="submit" className="btn-primary" disabled={saving}>{saving ? 'Saving...' : 'Save Changes'}</button>
      </form>
    );
  }

  if (viewMode === 'history') {
    const byCode = new Map();
    [...farmers, ...storedFarmers].forEach((farmer) => {
      const code = String(farmer.farmer_code || '').trim();
      if (!code) return;
      const current = byCode.get(code);
      const stamp = new Date(farmer.created_at || farmer.saved_at || 0).getTime() || Number(farmer.id) || 0;
      const currentStamp = current ? (new Date(current.created_at || current.saved_at || 0).getTime() || Number(current.id) || 0) : -1;
      if (!current || stamp >= currentStamp) byCode.set(code, farmer);
    });
    const q = search.trim().toLowerCase();
    const list = [...byCode.values()].sort((a, b) => {
      const stamp = (farmer) => new Date(farmer.created_at || farmer.saved_at || 0).getTime() || Number(farmer.id) || 0;
      return stamp(b) - stamp(a);
    }).filter((f) => {
      if (!q) return true;
      return (
        (f.farmer_code || '').toLowerCase().includes(q) ||
        (`${f.first_name || ''} ${f.surname || ''}`).toLowerCase().includes(q) ||
        (f.national_id || '').toLowerCase().includes(q) ||
        (f.ward || '').toLowerCase().includes(q)
      );
    });
    const pageRows = pageOf(list, histPage);

    return (
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <h2 className="page-title" style={{ marginBottom: 0 }}>Farmers ({byCode.size})</h2>
          <button
            type="button"
            onClick={() => setViewMode('form')}
            style={{ border: '1px solid #6e7330', background: '#f7f8f2', color: '#14110e', padding: '7px 12px', borderRadius: 0, fontSize: 12, fontWeight: 700, cursor: 'pointer' }}
          >
            + New Farmer
          </button>
        </div>

        <div className="form-group">
          <input
            className="form-input"
            placeholder="Search name, code, ID, ward..."
            value={search}
            onChange={(e) => { setSearch(e.target.value); setHistPage(1); }}
          />
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {pageRows.map((f) => (
            <div key={f.farmer_code} style={{ background: 'white', borderRadius: 0, padding: 14, border: '1px solid #e5e7eb', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
              <div>
                <div style={{ fontWeight: 700, fontSize: 15 }}>{f.first_name} {f.surname}</div>
                <div style={{ fontSize: 12, color: '#14110e', fontFamily: 'monospace', fontWeight: 700 }}>
                  {f.farmer_code} • {f.farmer_type || 'Type not set'} • {f.ward || agent.city} {Number(f.hectares) > 0 ? `• ${Number(f.hectares).toFixed(2)} ha` : ''}
                </div>
                <div style={{ fontSize: 12, color: '#6b7280', marginTop: 2 }}>ID: {f.national_id} {f.cell_number ? `• ${f.cell_number}` : ''}</div>
              </div>
              <button
                type="button"
                onClick={() => startEdit(f)}
                style={{ border: '1px solid #6e7330', background: '#e8ead4', color: '#6e7330', padding: '8px 12px', borderRadius: 0, fontSize: 12, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 5 }}
              >
                <Pencil size={14} /> Edit
              </button>
            </div>
          ))}
          {list.length === 0 && <p style={{ color: '#6b7280', fontSize: 13 }}>No farmers found.</p>}
        </div>

        <MobilePager page={histPage} total={list.length} onChange={setHistPage} />
      </div>
    );
  }

  if (savedFarmer) {
    return (
      <div>
        <h2 className="page-title">Register a farmer</h2>
        <div className="success-card">
          <h3>✅ Registration Saved!</h3>
          <p style={{ color: '#374151', fontSize: 15 }}><strong>{savedFarmer.fullName}</strong> ({agent.city})</p>
          <div className="success-code">{savedFarmer.farmerCode}</div>
          <button type="button" className="btn-primary" onClick={() => { setSavedFarmer(null); setViewMode('history'); }}>Farmer list</button>
          <button type="button" className="btn-blue" style={{ marginTop: 10 }} onClick={() => setSavedFarmer(null)}>Register Another Farmer</button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSave}>
      <h2 className="page-title">Register a farmer</h2>

      <div className="form-group">
        <label>Farmer code</label>
        <div className="code-entry">
          <span className="code-prefix">{districtLetters(agent.city)}</span>
          <input
            className="form-input"
            placeholder="Type the rest"
            value={codeRest}
            maxLength={26}
            onChange={(e) => setCodeRest(e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, ''))}
          />
        </div>
        <p className="code-hint">The first two letters are the district. Type the rest of this farmer’s code.</p>
      </div>
      <div className="form-group"><label>First Name</label><input className="form-input" placeholder="Enter name" value={firstName} onChange={(e) => setFirstName(e.target.value)} /></div>
      <div className="form-group"><label>Surname</label><input className="form-input" placeholder="Enter surname" value={surname} onChange={(e) => setSurname(e.target.value)} /></div>
      <div className="form-group">
        <label>Gender</label>
        <div className="two-col">
          {['Male', 'Female'].map((g) => (
            <button type="button" key={g} className={`pill-option ${gender === g ? 'active' : ''}`} onClick={() => setGender(g)}>{g}</button>
          ))}
        </div>
      </div>
      <div className="form-group">
        <label>Marital Status</label>
        <select className="form-select" value={maritalStatus} onChange={(e) => setMaritalStatus(e.target.value)}>
          <option value="Single">Single</option><option value="Married">Married</option><option value="Widowed">Widowed</option><option value="Divorced">Divorced</option>
        </select>
      </div>
      <div className="form-group">
        <label>Date of Birth</label>
        <input className="form-input" type="date" max={new Date().toISOString().slice(0, 10)} value={dob} onChange={(e) => setDob(e.target.value)} />
      </div>
      <div className="form-group">
        <label>ID Number (e.g. 63-2172505B42 or 63-989578-N-77)</label>
        <input className="form-input" placeholder="63-989578-N-77" maxLength={16} value={nationalId} onChange={(e) => setNationalId(e.target.value.toUpperCase())} />
      </div>
      <div className="form-group">
        <label>Cell Number</label>
        <input className="form-input" type="tel" placeholder="0776501399" value={cellNumber} onChange={(e) => setCellNumber(e.target.value)} />
      </div>
      <div className="form-group">
        <label>Province &amp; City (Assigned)</label>
        <div className="two-col">
          <input className="form-input" value={agent.province} disabled /><input className="form-input" value={agent.city} disabled />
        </div>
      </div>
      <TypeAndCerts
        farmerType={farmerType}
        onType={setFarmerType}
        selected={chosenCerts}
        onToggle={(name) => setChosenCerts((current) => (current.includes(name) ? current.filter((item) => item !== name) : [...current, name]))}
        certifications={certifications}
      />
      <div className="form-group">
        <label>Ward in {agent.city}</label>
        <select className="form-select" value={ward} onChange={(e) => setWard(e.target.value)}>
          <option value="">-- Select {agent.city} Ward --</option>
          {wards.map((w) => <option key={w.id} value={w.ward}>{w.ward}</option>)}
        </select>
      </div>
      <label className="checkbox-row">
        <input type="checkbox" checked={hasBank} onChange={(e) => setHasBank(e.target.checked)} />
        <span>Has Bank Details?</span>
      </label>
      {hasBank && (
        <div style={{ background: '#f7f8f2', border: '1px solid #b06820', padding: 14, borderRadius: 0, marginBottom: 14 }}>
          <div className="form-group"><label>Bank / Mobile Money Name</label><input className="form-input" placeholder="e.g. CBZ Bank / EcoCash" value={bankName} onChange={(e) => setBankName(e.target.value)} /></div>
          <div className="form-group" style={{ marginBottom: 0 }}><label>Account / Wallet Number</label><input className="form-input" placeholder="Enter account number" value={accountNumber} onChange={(e) => setAccountNumber(e.target.value)} /></div>
        </div>
      )}
      <button type="submit" className="btn-primary" disabled={saving}>{saving ? 'Saving...' : 'Save Farmer'}</button>
    </form>
  );
}