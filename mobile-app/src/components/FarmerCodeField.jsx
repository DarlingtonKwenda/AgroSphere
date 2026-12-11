import { useEffect, useState } from 'react';
import MobilePager, { pageOf } from './MobilePager';
import { API_URL } from '../sync';

function farmerName(farmer) {
  return `${farmer.first_name || ''} ${farmer.surname || ''}`.trim();
}

function samePlace(a, b) {
  return String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();
}

export default function FarmerCodeField({ farmers, city, value, onChange, remoteSearch = false, district = '' }) {
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [remote, setRemote] = useState([]);
  const [chosen, setChosen] = useState(null);
  const selected = farmers.find((farmer) => farmer.farmer_code === value)
    || (chosen && chosen.farmer_code === value ? chosen : null);
  const q = query.trim().toLowerCase();
  useEffect(() => {
    if (!remoteSearch || q.length < 2) {
      setRemote([]);
      return undefined;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const params = new URLSearchParams({ q });
        if (district) params.set('city', district);
        const res = await fetch(`${API_URL}/api/farmers/search?${params.toString()}`);
        if (!res.ok) return;
        const rows = await res.json();
        if (!cancelled) setRemote(Array.isArray(rows) ? rows : []);
      } catch {
        if (!cancelled) setRemote([]);
      }
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [q, remoteSearch, district]);
  const allowed = (farmer) => !district || samePlace(farmer.city, district);
  const localMatches = q
    ? farmers.filter((farmer) => {
        if (!allowed(farmer)) return false;
        const name = farmerName(farmer).toLowerCase();
        const code = (farmer.farmer_code || '').toLowerCase();
        return name.includes(q) || code.includes(q);
      })
    : [];
  const seen = new Set(localMatches.map((farmer) => farmer.farmer_code));
  const matches = [
    ...localMatches,
    ...remote.filter((farmer) => farmer.farmer_code && !seen.has(farmer.farmer_code) && allowed(farmer)),
  ];
  const pageRows = pageOf(matches, page);

  const pick = (farmer) => {
    setChosen(farmer);
    onChange(farmer.farmer_code, farmer);
    setQuery('');
    setPage(1);
  };

  return (
    <div className="form-group">
      <label>Farmer</label>
      {selected ? (
        <div style={{ background: '#ecfdf5', border: '1px solid #a7f3d0', borderRadius: 12, padding: 12 }}>
          <div style={{ fontWeight: 800, fontSize: 15 }}>{farmerName(selected)}</div>
          <div style={{ fontSize: 12, color: '#065f46', marginTop: 2, fontFamily: 'monospace' }}>
            {selected.farmer_code} • {selected.ward || city}
          </div>
          <button
            type="button"
            onClick={() => onChange('')}
            style={{ marginTop: 8, border: 'none', background: 'transparent', color: '#1d63b8', fontWeight: 700, fontSize: 13, padding: 0, cursor: 'pointer' }}
          >
            Search for a different farmer
          </button>
        </div>
      ) : (
        <>
          <input
            className="form-input"
            placeholder="Search by name or farmer code"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
          />
          {!q && (
            <p style={{ fontSize: 12, color: '#6b7280', marginTop: 8 }}>
              Type a name or farmer code. {district ? `Only farmers from ${district}.` : `${farmers.length} farmers in ${city}.`}
            </p>
          )}
          {q && matches.length === 0 && (
            <p style={{ fontSize: 12, color: '#991b1b', marginTop: 8 }}>No farmer matches that search.</p>
          )}
          {pageRows.length > 0 && (
            <div style={{ marginTop: 8, background: 'white', border: '1px solid #e5e7eb', borderRadius: 12, overflow: 'hidden' }}>
              {pageRows.map((farmer) => (
                <button
                  key={farmer.farmer_code}
                  type="button"
                  onClick={() => pick(farmer)}
                  style={{
                    display: 'block',
                    width: '100%',
                    textAlign: 'left',
                    border: 'none',
                    borderBottom: '1px solid #f3f4f6',
                    background: 'white',
                    padding: '10px 12px',
                    cursor: 'pointer',
                  }}
                >
                  <div style={{ fontWeight: 700, fontSize: 14 }}>{farmerName(farmer)}</div>
                  <div style={{ fontSize: 12, color: '#245c3c', fontFamily: 'monospace' }}>
                    {farmer.farmer_code} • {farmer.ward || city}
                  </div>
                </button>
              ))}
            </div>
          )}
          <MobilePager page={page} total={matches.length} onChange={setPage} />
        </>
      )}
    </div>
  );
}
