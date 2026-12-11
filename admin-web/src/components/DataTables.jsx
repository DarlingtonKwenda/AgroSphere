import { useState } from 'react';
import { parseJsonSafe } from '../config';
import { api } from '../api';
import { filterByDateRange, getRecordDateStr } from '../utils/exportExcel';
import FarmShapeModal from './FarmShapeModal';
import ListPager, { usePagedRows } from './ListPager';

function DateFilterControls({ rangeMode, setRangeMode, fromDate, setFromDate, toDate, setToDate }) {
  return (
    <>
      <select className="city-select" value={rangeMode} onChange={(e) => setRangeMode(e.target.value)}>
        <option value="all">All Dates</option>
        <option value="today">Today</option>
        <option value="week">Last 7 Days (Week)</option>
        <option value="month">Last 30 Days (Month)</option>
        <option value="year">Last Year (365 Days)</option>
        <option value="custom">Custom Range...</option>
      </select>
      {rangeMode === 'custom' && (
        <>
          <input type="date" className="inline-input" style={{ flex: 'none', width: 138 }} value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
          <span style={{ fontSize: 12, color: '#6b7280' }}>to</span>
          <input type="date" className="inline-input" style={{ flex: 'none', width: 138 }} value={toDate} onChange={(e) => setToDate(e.target.value)} />
        </>
      )}
    </>
  );
}

/* ================= 1. FARMERS TABLE ================= */
export function FarmersTable({ farmers, farmerTotals, search = '', city = '' }) {
  const [rangeMode, setRangeMode] = useState('all');
  const [fromDate, setFromDate] = useState(new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10));
  const [toDate, setToDate] = useState(new Date().toISOString().slice(0, 10));
  const [genderFilter, setGenderFilter] = useState('ALL');
  const [wardFilter, setWardFilter] = useState('ALL');

  const wards = [...new Set(farmers.map((f) => f.ward).filter(Boolean))];

  const filtered = filterByDateRange(farmers, (f) => f.created_at, rangeMode, fromDate, toDate).filter((f) => {
    if (genderFilter !== 'ALL' && (f.gender || 'Male') !== genderFilter) return false;
    if (wardFilter !== 'ALL' && f.ward !== wardFilter) return false;
    return true;
  });
  const farmerPage = usePagedRows(filtered, `${city}|${search}|${rangeMode}|${fromDate}|${toDate}|${genderFilter}|${wardFilter}`);

  return (
    <div className="card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
        <h3 style={{ marginBottom: 0 }}>Registered Farmers ({filtered.length})</h3>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <DateFilterControls rangeMode={rangeMode} setRangeMode={setRangeMode} fromDate={fromDate} setFromDate={setFromDate} toDate={toDate} setToDate={setToDate} />
          <select className="city-select" value={genderFilter} onChange={(e) => setGenderFilter(e.target.value)}>
            <option value="ALL">All Genders</option><option value="Male">Male</option><option value="Female">Female</option>
          </select>
          <select className="city-select" value={wardFilter} onChange={(e) => setWardFilter(e.target.value)}>
            <option value="ALL">All Wards</option>
            {wards.map((w) => <option key={w} value={w}>{w}</option>)}
          </select>
        </div>
      </div>

      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Date</th><th>Farmer / Grower Code</th><th>Full Name</th><th>Gender</th><th>Marital</th>
              <th>National ID</th><th>Type</th><th>Certifications</th><th>Cell</th><th>Ha</th><th>City &amp; Ward</th><th>Bank Details</th><th>Total Sold</th>
            </tr>
          </thead>
          <tbody>
            {farmerPage.pageRows.map((f) => {
              const stats = farmerTotals[f.farmer_code] || { kg: 0, usd: 0 };
              return (
                <tr key={f.id}>
                  <td>{getRecordDateStr(f.created_at) || '-'}</td>
                  <td><span className="code-pill">{f.farmer_code}</span></td>
                  <td><strong>{f.first_name} {f.surname}</strong></td>
                  <td>{f.gender || 'Male'}</td>
                  <td>{f.marital_status || 'Single'}</td>
                  <td>{f.national_id}</td>
                  <td>{f.farmer_type || '-'}</td>
                  <td style={{ fontSize: 12 }}>{(() => {
                    try {
                      const names = Array.isArray(f.certifications) ? f.certifications : JSON.parse(f.certifications || '[]');
                      return Array.isArray(names) && names.length ? names.join(', ') : '-';
                    } catch {
                      return '-';
                    }
                  })()}</td>
                  <td>{f.cell_number || '-'}</td>
                  <td>{Number(f.hectares || 0).toFixed(2)} ha</td>
                  <td>{f.city || '-'} • {f.ward || '-'}</td>
                  <td>{f.has_bank_details ? `${f.bank_name || 'Bank'} (${f.account_number || 'N/A'})` : 'None'}</td>
                  <td><strong>{stats.kg.toFixed(1)} kg</strong> (${stats.usd.toFixed(2)})</td>
                </tr>
              );
            })}
            {filtered.length === 0 && <tr><td colSpan="13">No farmers match those filters.</td></tr>}
          </tbody>
        </table>
      </div>
      <ListPager state={farmerPage} />
    </div>
  );
}

/* ================= 2. BUYING, WARD TOTALS & BAG TRACEABILITY ================= */
export function BuyingTable({ purchases, bags = [], onRefresh, search = '', city = '' }) {
  const [traceQuery, setTraceQuery] = useState('');
  const [rangeMode, setRangeMode] = useState('all');
  const [fromDate, setFromDate] = useState(new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10));
  const [toDate, setToDate] = useState(new Date().toISOString().slice(0, 10));
  const [cropFilter, setCropFilter] = useState('ALL');
  const [wardFilter, setWardFilter] = useState('ALL');

  const crops = [...new Set(purchases.map((p) => p.produce_name).filter(Boolean))];
  const wards = [...new Set(purchases.map((p) => p.ward).filter(Boolean))];

  const filteredPurchases = filterByDateRange(purchases, (p) => p.purchased_at || p.created_at, rangeMode, fromDate, toDate).filter((p) => {
    if (cropFilter !== 'ALL' && p.produce_name !== cropFilter) return false;
    if (wardFilter !== 'ALL' && p.ward !== wardFilter) return false;
    return true;
  });

  const filteredBags = filterByDateRange(bags, (b) => b.created_at, rangeMode, fromDate, toDate).filter((b) => {
    if (cropFilter !== 'ALL' && b.produce_name !== cropFilter) return false;
    if (wardFilter !== 'ALL' && b.ward !== wardFilter) return false;
    return true;
  });

  const wardTotalsMap = {};
  for (const p of filteredPurchases) {
    const wardName = p.ward || 'Unassigned Ward';
    if (!wardTotalsMap[wardName]) {
      wardTotalsMap[wardName] = { ward: wardName, city: p.resolved_city || p.city || '-', deliveries: 0, kg: 0, usd: 0 };
    }
    wardTotalsMap[wardName].deliveries += 1;
    wardTotalsMap[wardName].kg += Number(p.weight_kg || 0);
    wardTotalsMap[wardName].usd += Number(p.total_payment || 0);
  }
  const wardRows = Object.values(wardTotalsMap).sort((a, b) => b.kg - a.kg);
  const grandKg = wardRows.reduce((s, w) => s + w.kg, 0);
  const grandUsd = wardRows.reduce((s, w) => s + w.usd, 0);

  const q = traceQuery.trim().toLowerCase();
  const matchedBags = q
    ? bags.filter((b) =>
        (b.bag_code || '').toLowerCase().includes(q) ||
        (b.farmer_code || '').toLowerCase().includes(q) ||
        (`${b.first_name || ''} ${b.surname || ''}`).toLowerCase().includes(q)
      )
    : [];

  const matchedPurchases = q
    ? purchases.filter((p) =>
        (p.farmer_code || '').toLowerCase().includes(q) ||
        (`${p.first_name || ''} ${p.surname || ''}`).toLowerCase().includes(q)
      )
    : [];
  const buyingKey = `${city}|${search}|${rangeMode}|${fromDate}|${toDate}|${cropFilter}|${wardFilter}`;
  const wardPage = usePagedRows(wardRows, buyingKey);
  const traceBagPage = usePagedRows(matchedBags, `${buyingKey}|${q}`);
  const tracePurchasePage = usePagedRows(matchedPurchases, `${buyingKey}|${q}`);
  const bagPage = usePagedRows(filteredBags, buyingKey);
  const purchasePage = usePagedRows(filteredPurchases, buyingKey);

  const flagBagIssue = async (bag) => {
    const reason = window.prompt(
      `Describe the issue found in Bag ${bag.bag_code} (Farmer: ${bag.first_name || bag.farmer_code}):`,
      bag.issue_note || 'High moisture / quality issue'
    );
    if (reason === null) return;
    await api('/api/admin/bags/flag', {
      method: 'PUT',
      body: JSON.stringify({
        bag_code: bag.bag_code,
        bag_status: reason.trim() ? 'Error / Rejected' : 'Bought',
        issue_note: reason.trim(),
      }),
    });
    if (onRefresh) onRefresh();
  };

  return (
    <>
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
          <h3 style={{ marginBottom: 0 }}>📊 Total Buying per Ward (kg &amp; Tonnes)</h3>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <DateFilterControls rangeMode={rangeMode} setRangeMode={setRangeMode} fromDate={fromDate} setFromDate={setFromDate} toDate={toDate} setToDate={setToDate} />
            <select className="city-select" value={cropFilter} onChange={(e) => setCropFilter(e.target.value)}>
              <option value="ALL">All Crops</option>
              {crops.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <select className="city-select" value={wardFilter} onChange={(e) => setWardFilter(e.target.value)}>
              <option value="ALL">All Wards</option>
              {wards.map((w) => <option key={w} value={w}>{w}</option>)}
            </select>
          </div>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>Ward</th><th>City</th><th>Deliveries</th><th>Total Weight (kg)</th><th>Total Tonnes</th><th>Total Paid</th></tr>
            </thead>
            <tbody>
              {wardPage.pageRows.map((w) => (
                <tr key={w.ward}>
                  <td><strong>{w.ward}</strong></td><td>{w.city}</td><td>{w.deliveries}</td>
                  <td><strong>{w.kg.toFixed(1)} kg</strong></td>
                  <td><span className="badge badge-blue">{(w.kg / 1000).toFixed(3)} t</span></td>
                  <td><strong>${w.usd.toFixed(2)}</strong></td>
                </tr>
              ))}
              {wardRows.length > 0 && (
                <tr style={{ background: '#f7f8f2', fontWeight: 800 }}>
                  <td>GRAND TOTAL ({wardRows.length} Wards)</td><td>-</td><td>{filteredPurchases.length}</td>
                  <td>{grandKg.toFixed(1)} kg</td><td>{(grandKg / 1000).toFixed(3)} tonnes</td><td>${grandUsd.toFixed(2)}</td>
                </tr>
              )}
              {wardRows.length === 0 && <tr><td colSpan="6">No purchases match those filters.</td></tr>}
            </tbody>
          </table>
        </div>
        <ListPager state={wardPage} />
      </div>

      <div className="card" style={{ borderColor: '#b06820', background: '#f8fcf9' }}>
        <h3>🔍 Trace Bag Code or Farmer</h3>
        <p style={{ fontSize: 12, color: '#4b5563', marginBottom: 10 }}>
          Search by <strong>Bag Batch Code</strong>, <strong>Farmer / Grower Code</strong>, or <strong>Farmer Name</strong>.
        </p>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          <input className="inline-input" style={{ maxWidth: 380, background: 'white' }} placeholder="Enter Bag Code, Farmer Code, or Name..." value={traceQuery} onChange={(e) => setTraceQuery(e.target.value)} />
          {traceQuery && (
            <button type="button" onClick={() => setTraceQuery('')} style={{ border: 'none', background: '#e5e7eb', padding: '8px 12px', borderRadius: 8, cursor: 'pointer', fontWeight: 600 }}>
              Clear
            </button>
          )}
        </div>

        {q && matchedBags.length === 0 && matchedPurchases.length === 0 && (
          <p style={{ marginTop: 12, fontSize: 13, color: '#991b1b', fontWeight: 600 }}>No bags or purchases found matching "{traceQuery}".</p>
        )}

        {matchedBags.length > 0 && (
          <div style={{ marginTop: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
            {traceBagPage.pageRows.map((b) => (
              <div key={b.bag_code} style={{ background: 'white', border: b.bag_status?.includes('Error') ? '2px solid #dc2626' : '2px solid #6e7330', borderRadius: 0, padding: 14 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                  <div>
                    <span className="code-pill" style={{ fontSize: 14 }}>{b.bag_code}</span>
                    <span className={`badge ${b.bag_status?.includes('Error') ? 'badge-red' : 'badge-green'}`} style={{ marginLeft: 8 }}>{b.bag_status || 'Bought'}</span>
                  </div>
                  <button type="button" onClick={() => flagBagIssue(b)} style={{ border: 'none', background: '#fee2e2', color: '#991b1b', padding: '6px 10px', borderRadius: 8, fontWeight: 700, fontSize: 12, cursor: 'pointer' }}>
                    ⚠️ Flag / Edit Bag Issue
                  </button>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 8, marginTop: 10, fontSize: 13 }}>
                  <div><strong>Farmer:</strong> {b.first_name ? `${b.first_name} ${b.surname}` : b.farmer_code} ({b.farmer_code})</div>
                  <div><strong>Ward / City:</strong> {b.ward || '-'}, {b.resolved_city || b.city || '-'}</div>
                  <div><strong>National ID:</strong> {b.national_id || '-'}</div>
                  <div><strong>Bag #{b.bag_number}:</strong> {b.produce_name} — {Number(b.weight_kg).toFixed(2)} kg</div>
                </div>
                {b.issue_note && <div style={{ marginTop: 8, background: '#fef2f2', color: '#991b1b', padding: 8, borderRadius: 8, fontSize: 12 }}><strong>Defect / Issue:</strong> {b.issue_note}</div>}
              </div>
            ))}
            <ListPager state={traceBagPage} />
          </div>
        )}

        {q && matchedBags.length === 0 && matchedPurchases.length > 0 && (
          <div style={{ marginTop: 12, background: 'white', border: '1px solid #b06820', borderRadius: 0, padding: 12, fontSize: 13 }}>
            <strong>Found {matchedPurchases.length} purchase(s) for "{traceQuery}":</strong>
            <ul style={{ marginTop: 6, paddingLeft: 18 }}>
              {tracePurchasePage.pageRows.map((p) => (
                <li key={p.id}>
                  <strong>{p.first_name ? `${p.first_name} ${p.surname}` : p.farmer_code}</strong> ({p.farmer_code}) • {p.produce_name}: <strong>{Number(p.weight_kg).toFixed(1)} kg</strong> (${Number(p.total_payment).toFixed(2)}) on {getRecordDateStr(p.purchased_at || p.created_at)}
                </li>
              ))}
            </ul>
            <ListPager state={tracePurchasePage} />
          </div>
        )}
      </div>

      <div className="card">
        <h3>Individual Bag Batch Codes ({filteredBags.length})</h3>
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>Bag Batch Code</th><th>Bought by</th><th>Farmer</th><th>Ward &amp; City</th><th>Product</th><th>Bag #</th><th>Weight</th><th>Status</th><th>Issue Note</th><th></th></tr>
            </thead>
            <tbody>
              {bagPage.pageRows.map((b) => (
                <tr key={b.id || b.bag_code}>
                  <td><span className="code-pill">{b.bag_code}</span></td>
                  <td>{b.recorded_by || '—'}</td>
                  <td><strong>{b.first_name ? `${b.first_name} ${b.surname}` : b.farmer_code}</strong><div style={{ fontSize: 11, color: '#6b7280' }}>{b.farmer_code}</div></td>
                  <td>{b.ward || '-'}, {b.resolved_city || b.city || '-'}</td>
                  <td>{b.produce_name}</td><td>#{b.bag_number}</td><td><strong>{Number(b.weight_kg).toFixed(2)} kg</strong></td>
                  <td><span className={`badge ${b.bag_status?.includes('Error') ? 'badge-red' : b.bag_status === 'Dispatched' ? 'badge-green' : 'badge-blue'}`}>{b.bag_status || 'Bought'}</span></td>
                  <td style={{ fontSize: 12, color: b.issue_note ? '#991b1b' : '#6b7280' }}>{b.issue_note || '-'}</td>
                  <td><button type="button" onClick={() => flagBagIssue(b)} style={{ border: 'none', background: '#fef3c7', color: '#92400e', padding: '5px 8px', borderRadius: 6, fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>Flag</button></td>
                </tr>
              ))}
              {filteredBags.length === 0 && <tr><td colSpan="10">No tagged bags match those filters.</td></tr>}
            </tbody>
          </table>
        </div>
        <ListPager state={bagPage} />
      </div>

      <div className="card">
        <h3>Purchase Transactions ({filteredPurchases.length})</h3>
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>Date</th><th>Bought by</th><th>Farmer Code</th><th>Farmer Name</th><th>Ward &amp; City</th><th>Product</th><th>Total Weight (kg)</th><th>Price / kg</th><th>Total Paid</th></tr>
            </thead>
            <tbody>
              {purchasePage.pageRows.map((p) => (
                <tr key={p.id}>
                  <td>{getRecordDateStr(p.purchased_at || p.created_at) || '-'}</td>
                  <td>{p.recorded_by || '—'}</td>
                  <td><span className="code-pill">{p.farmer_code}</span></td>
                  <td>{p.first_name ? `${p.first_name} ${p.surname}` : 'Field Entry'}</td>
                  <td>{p.ward || '-'}, {p.resolved_city || p.city || '-'}</td>
                  <td><strong>{p.produce_name}</strong></td>
                  <td>{Number(p.weight_kg).toFixed(2)} kg</td><td>${Number(p.price_per_kg).toFixed(2)}</td><td><strong>${Number(p.total_payment).toFixed(2)}</strong></td>
                </tr>
              ))}
              {filteredPurchases.length === 0 && <tr><td colSpan="9">No purchases match those filters.</td></tr>}
            </tbody>
          </table>
        </div>
        <ListPager state={purchasePage} />
      </div>
    </>
  );
}

/* ================= 3. FARM MAPPING TABLE ================= */
export function MappingTable({ mappings, search = '', city = '' }) {
  const [selectedMap, setSelectedMap] = useState(null);
  const [rangeMode, setRangeMode] = useState('all');
  const [fromDate, setFromDate] = useState(new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10));
  const [toDate, setToDate] = useState(new Date().toISOString().slice(0, 10));

  const filtered = filterByDateRange(mappings, (m) => m.created_at, rangeMode, fromDate, toDate);
  const mappingPage = usePagedRows(filtered, `${city}|${search}|${rangeMode}|${fromDate}|${toDate}`);

  return (
    <div className="card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
        <h3 style={{ marginBottom: 0 }}>GPS Farm Boundaries ({filtered.length})</h3>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <DateFilterControls rangeMode={rangeMode} setRangeMode={setRangeMode} fromDate={fromDate} setFromDate={setFromDate} toDate={toDate} setToDate={setToDate} />
        </div>
      </div>

      <div className="table-wrap">
        <table>
          <thead>
            <tr><th>Date</th><th>Farmer Code</th><th>Farmer Name</th><th>City</th><th>Points Captured</th><th>First Coordinate</th><th>HQ Shape View</th></tr>
          </thead>
          <tbody>
            {mappingPage.pageRows.map((m) => {
              const coords = parseJsonSafe(m.coordinates, []);
              const first = coords[0];
              return (
                <tr key={m.id}>
                  <td>{getRecordDateStr(m.created_at) || '-'}</td>
                  <td><span className="code-pill">{m.farmer_code}</span></td>
                  <td>{m.first_name ? `${m.first_name} ${m.surname}` : 'Field Entry'}</td>
                  <td>{m.resolved_city || m.city || '-'}</td>
                  <td><span className="badge badge-blue">{m.point_count} points</span></td>
                  <td>{first ? `${first.lat}, ${first.lng}` : '-'}</td>
                  <td>{coords.length > 0 ? <button type="button" className="btn-sm-green" onClick={() => setSelectedMap(m)}>🗺️ View Shape in HQ</button> : '-'}</td>
                </tr>
              );
            })}
            {filtered.length === 0 && <tr><td colSpan="7">No farm mappings match those filters.</td></tr>}
          </tbody>
        </table>
      </div>
      <ListPager state={mappingPage} />
      {selectedMap && <FarmShapeModal mapping={selectedMap} onClose={() => setSelectedMap(null)} />}
    </div>
  );
}

/* ================= 4. TRAINING TABLE ================= */
export function TrainingTable({ trainings, search = '', city = '' }) {
  const [rangeMode, setRangeMode] = useState('all');
  const [fromDate, setFromDate] = useState(new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10));
  const [toDate, setToDate] = useState(new Date().toISOString().slice(0, 10));
  const [topicFilter, setTopicFilter] = useState('ALL');

  const topics = [...new Set(trainings.map((t) => t.topic).filter(Boolean))];
  const filtered = filterByDateRange(trainings, (t) => t.training_date || t.created_at, rangeMode, fromDate, toDate)
    .filter((t) => topicFilter === 'ALL' || t.topic === topicFilter);
  const trainingPage = usePagedRows(filtered, `${city}|${search}|${rangeMode}|${fromDate}|${toDate}|${topicFilter}`);

  return (
    <div className="card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
        <h3 style={{ marginBottom: 0 }}>Farmer Training Sessions ({filtered.length})</h3>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <DateFilterControls rangeMode={rangeMode} setRangeMode={setRangeMode} fromDate={fromDate} setFromDate={setFromDate} toDate={toDate} setToDate={setToDate} />
          <select className="city-select" value={topicFilter} onChange={(e) => setTopicFilter(e.target.value)}>
            <option value="ALL">All Training Topics</option>
            {topics.map((tp) => <option key={tp} value={tp}>{tp}</option>)}
          </select>
        </div>
      </div>

      <div className="table-wrap">
        <table>
          <thead>
            <tr><th>Farmer Code</th><th>Farmer Name</th><th>City</th><th>Training Topic</th><th>Trainer</th><th>Date</th></tr>
          </thead>
          <tbody>
            {trainingPage.pageRows.map((t) => (
              <tr key={t.id}>
                <td><span className="code-pill">{t.farmer_code}</span></td>
                <td>{t.first_name ? `${t.first_name} ${t.surname}` : 'Field Entry'}</td>
                <td>{t.resolved_city || t.city || '-'}</td>
                <td><strong>{t.topic}</strong></td><td>{t.trainer_name || '-'}</td>
                <td>{t.training_date || getRecordDateStr(t.created_at) || '-'}</td>
              </tr>
            ))}
            {filtered.length === 0 && <tr><td colSpan="6">No training sessions match those filters.</td></tr>}
          </tbody>
        </table>
      </div>
      <ListPager state={trainingPage} />
    </div>
  );
}

export function FieldActivitiesTable({ activities, search = '', city = '' }) {
  const [rangeMode, setRangeMode] = useState('all');
  const [fromDate, setFromDate] = useState(new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10));
  const [toDate, setToDate] = useState(new Date().toISOString().slice(0, 10));
  const [activityFilter, setActivityFilter] = useState('ALL');

  const names = [...new Set(activities.map((row) => row.activity_name).filter(Boolean))];
  const filtered = filterByDateRange(activities, (row) => row.activity_date || row.created_at, rangeMode, fromDate, toDate)
    .filter((row) => activityFilter === 'ALL' || row.activity_name === activityFilter);
  const activityPage = usePagedRows(filtered, `${city}|${search}|${rangeMode}|${fromDate}|${toDate}|${activityFilter}`);

  return (
    <div className="card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
        <h3 style={{ marginBottom: 0 }}>Field activities ({filtered.length})</h3>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <DateFilterControls rangeMode={rangeMode} setRangeMode={setRangeMode} fromDate={fromDate} setFromDate={setFromDate} toDate={toDate} setToDate={setToDate} />
          <select className="city-select" value={activityFilter} onChange={(event) => setActivityFilter(event.target.value)}>
            <option value="ALL">All activities</option>
            {names.map((name) => <option key={name} value={name}>{name}</option>)}
          </select>
        </div>
      </div>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Date</th><th>Farmer</th><th>Ward</th><th>District</th><th>Activity</th><th>Crop</th><th>What was done</th><th>Officer</th>
            </tr>
          </thead>
          <tbody>
            {activityPage.pageRows.map((row) => (
              <tr key={row.client_uuid || row.id}>
                <td>{row.activity_date || getRecordDateStr(row.created_at) || '-'}</td>
                <td>
                  <span className="code-pill">{row.farmer_code}</span>
                  <div>{row.first_name ? `${row.first_name} ${row.surname}` : 'Field entry'}</div>
                </td>
                <td>{row.ward || '-'}</td>
                <td>{row.resolved_city || row.city || '-'}</td>
                <td><strong>{row.activity_name}</strong></td>
                <td>{row.crop_name || '-'}</td>
                <td style={{ maxWidth: 280 }}>{row.notes || '-'}</td>
                <td>{row.officer_name || '-'}</td>
              </tr>
            ))}
            {filtered.length === 0 && <tr><td colSpan="8">No field activities match those filters.</td></tr>}
          </tbody>
        </table>
      </div>
      <ListPager state={activityPage} />
    </div>
  );
}

/* ================= 5. PROCESSING & PACKAGING TABLE ================= */
export function ProcessingTable({ processing, search = '', city = '' }) {
  const [rangeMode, setRangeMode] = useState('all');
  const [fromDate, setFromDate] = useState(new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10));
  const [toDate, setToDate] = useState(new Date().toISOString().slice(0, 10));
  const [centerFilter, setCenterFilter] = useState('ALL');
  const [qualityFilter, setQualityFilter] = useState('ALL');

  const centers = [...new Set(processing.map((p) => p.processing_center || 'Central Processing Center'))];
  const filtered = filterByDateRange(processing, (p) => p.updated_at || p.created_at, rangeMode, fromDate, toDate).filter((pr) => {
    const center = pr.processing_center || 'Central Processing Center';
    if (centerFilter !== 'ALL' && center !== centerFilter) return false;
    if (qualityFilter === 'Error' && pr.bag_status !== 'Error') return false;
    if (qualityFilter === 'OK' && pr.bag_status === 'Error') return false;
    return true;
  });

  const centerStats = {};
  for (const pr of filtered) {
    const center = pr.processing_center || 'Central Processing Center';
    if (!centerStats[center]) centerStats[center] = { name: center, batches: 0, dispatched: 0, outputQty: 0, issues: 0 };
    centerStats[center].batches += 1;
    if (pr.dispatch_gmb) centerStats[center].dispatched += 1;
    if (pr.bag_status === 'Error') centerStats[center].issues += 1;
    centerStats[center].outputQty += Number(pr.package_weight_kg || 0);
  }
  const centerRows = Object.values(centerStats);
  const processingKey = `${city}|${search}|${rangeMode}|${fromDate}|${toDate}|${centerFilter}|${qualityFilter}`;
  const centerPage = usePagedRows(centerRows, processingKey);
  const batchPage = usePagedRows(filtered, processingKey);

  return (
    <>
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
          <h3 style={{ marginBottom: 0 }}>Output by Processing Center</h3>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <DateFilterControls rangeMode={rangeMode} setRangeMode={setRangeMode} fromDate={fromDate} setFromDate={setFromDate} toDate={toDate} setToDate={setToDate} />
            <select className="city-select" value={centerFilter} onChange={(e) => setCenterFilter(e.target.value)}>
              <option value="ALL">All Centers</option>
              {centers.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <select className="city-select" value={qualityFilter} onChange={(e) => setQualityFilter(e.target.value)}>
              <option value="ALL">All Quality</option><option value="OK">Good Only</option><option value="Error">⚠️ Issues Only</option>
            </select>
          </div>
        </div>

        <div className="table-wrap">
          <table>
            <thead><tr><th>Processing Center</th><th>Batches</th><th>Dispatched</th><th>Quality Issues</th><th>Total Output</th></tr></thead>
            <tbody>
              {centerPage.pageRows.map((c) => (
                <tr key={c.name}>
                  <td><strong>{c.name}</strong></td><td>{c.batches}</td><td><span className="badge badge-green">{c.dispatched}</span></td>
                  <td><span className={`badge ${c.issues > 0 ? 'badge-red' : 'badge-gray'}`}>{c.issues}</span></td>
                  <td><strong>{c.outputQty.toFixed(1)}</strong> ({(c.outputQty / 1000).toFixed(3)} t)</td>
                </tr>
              ))}
              {centerRows.length === 0 && <tr><td colSpan="5">No processing batches match those filters.</td></tr>}
            </tbody>
          </table>
        </div>
        <ListPager state={centerPage} />
      </div>

      <div className="card">
        <h3>Processing &amp; Packaging Pipeline ({filtered.length})</h3>
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>Date</th><th>Processing Center</th><th>Batch Code</th><th>Source Bag Code</th><th>Processed Product</th><th>Farmer Code</th><th>Quality</th><th>Intake</th><th>Grading</th><th>Extraction</th><th>Packaged</th><th>Output Qty</th><th>GMB</th></tr>
            </thead>
            <tbody>
              {batchPage.pageRows.map((pr) => (
                <tr key={pr.id}>
                  <td>{getRecordDateStr(pr.updated_at || pr.created_at) || '-'}</td>
                  <td><strong>{pr.processing_center || 'Central Center'}</strong></td>
                  <td><span className="code-pill">{pr.batch_code}</span></td>
                  <td>{pr.bag_code ? <span className="code-pill">{pr.bag_code}</span> : '-'}</td>
                  <td><strong>{pr.processed_product || 'Rosella Oil'}</strong></td>
                  <td>{pr.farmer_code || '-'}</td>
                  <td>
                    <span className={`badge ${pr.bag_status === 'Error' ? 'badge-red' : 'badge-green'}`}>{pr.bag_status === 'Error' ? '⚠️ Issue' : 'Good'}</span>
                    {pr.issue_note && <div style={{ fontSize: 11, color: '#991b1b', marginTop: 3 }}>{pr.issue_note}</div>}
                  </td>
                  <td>{pr.intake_weighing ? '✅' : '⏳'}</td><td>{pr.quality_grading ? '✅' : '⏳'}</td><td>{pr.milling_drying ? '✅' : '⏳'}</td><td>{pr.packaging ? '✅' : '⏳'}</td>
                  <td><strong>{Number(pr.package_weight_kg || 0).toFixed(1)} {pr.package_unit || 'kg'}</strong></td>
                  <td><span className={`badge ${pr.dispatch_gmb ? 'badge-green' : 'badge-gray'}`}>{pr.dispatch_gmb ? 'Dispatched' : 'In Progress'}</span></td>
                </tr>
              ))}
              {filtered.length === 0 && <tr><td colSpan="13">No processing batches match those filters.</td></tr>}
            </tbody>
          </table>
        </div>
        <ListPager state={batchPage} />
      </div>
    </>
  );
}

/* ================= 6. INPUT SUPPLY TABLE ================= */
export function InputSupplyTable({ inputSupplies = [], search = '', city = '' }) {
  const [rangeMode, setRangeMode] = useState('all');
  const [fromDate, setFromDate] = useState(new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10));
  const [toDate, setToDate] = useState(new Date().toISOString().slice(0, 10));
  const [inputFilter, setInputFilter] = useState('ALL');
  const [wardFilter, setWardFilter] = useState('ALL');
  const [termsFilter, setTermsFilter] = useState('ALL');

  const inputItems = [...new Set(inputSupplies.map((i) => i.input_name).filter(Boolean))];
  const wards = [...new Set(inputSupplies.map((i) => i.ward).filter(Boolean))];

  const filtered = filterByDateRange(inputSupplies, (i) => i.supplied_at || i.created_at, rangeMode, fromDate, toDate).filter((i) => {
    if (inputFilter !== 'ALL' && i.input_name !== inputFilter) return false;
    if (wardFilter !== 'ALL' && i.ward !== wardFilter) return false;
    if (termsFilter !== 'ALL' && (i.supply_type || 'Grant') !== termsFilter) return false;
    return true;
  });

  const itemSummaryMap = {};
  for (const i of filtered) {
    const key = `${i.input_name}__${i.unit || 'kg'}`;
    if (!itemSummaryMap[key]) itemSummaryMap[key] = { name: i.input_name, unit: i.unit || 'kg', totalQty: 0, totalVal: 0, count: 0 };
    itemSummaryMap[key].totalQty += Number(i.quantity || 0);
    itemSummaryMap[key].totalVal += Number(i.total_value || 0);
    itemSummaryMap[key].count += 1;
  }
  const summaryRows = Object.values(itemSummaryMap);
  const inputKey = `${city}|${search}|${rangeMode}|${fromDate}|${toDate}|${inputFilter}|${wardFilter}|${termsFilter}`;
  const summaryPage = usePagedRows(summaryRows, inputKey);
  const supplyPage = usePagedRows(filtered, inputKey);

  return (
    <>
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
          <h3 style={{ marginBottom: 0 }}>🌱 Total Inputs Distributed by Product</h3>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <DateFilterControls rangeMode={rangeMode} setRangeMode={setRangeMode} fromDate={fromDate} setFromDate={setFromDate} toDate={toDate} setToDate={setToDate} />
            <select className="city-select" value={inputFilter} onChange={(e) => setInputFilter(e.target.value)}>
              <option value="ALL">All Inputs</option>
              {inputItems.map((nm) => <option key={nm} value={nm}>{nm}</option>)}
            </select>
            <select className="city-select" value={wardFilter} onChange={(e) => setWardFilter(e.target.value)}>
              <option value="ALL">All Wards</option>
              {wards.map((w) => <option key={w} value={w}>{w}</option>)}
            </select>
            <select className="city-select" value={termsFilter} onChange={(e) => setTermsFilter(e.target.value)}>
              <option value="ALL">All Terms</option><option value="Grant">Free Grant</option><option value="Credit">Recoverable Credit</option>
            </select>
          </div>
        </div>

        <div className="table-wrap">
          <table>
            <thead><tr><th>Input Product</th><th>Distributions</th><th>Total Quantity Given</th><th>Estimated Value ($)</th></tr></thead>
            <tbody>
              {summaryPage.pageRows.map((r) => (
                <tr key={`${r.name}-${r.unit}`}>
                  <td><strong>{r.name}</strong></td><td>{r.count}</td>
                  <td><span className="badge badge-green">{r.totalQty.toFixed(2)} {r.unit}</span></td>
                  <td><strong>${r.totalVal.toFixed(2)}</strong></td>
                </tr>
              ))}
              {summaryRows.length === 0 && <tr><td colSpan="4">No inputs distributed for those filters.</td></tr>}
            </tbody>
          </table>
        </div>
        <ListPager state={summaryPage} />
      </div>

      <div className="card">
        <h3>Farmer Input Supply Log ({filtered.length})</h3>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Date</th><th>Farmer Code</th><th>Farmer Name</th><th>City &amp; Ward</th><th>Input Item</th><th>Amount Given</th><th>Value ($)</th><th>Terms</th><th>Notes</th></tr></thead>
            <tbody>
              {supplyPage.pageRows.map((i) => (
                <tr key={i.id}>
                  <td>{getRecordDateStr(i.supplied_at || i.created_at) || '-'}</td>
                  <td><span className="code-pill">{i.farmer_code}</span></td>
                  <td><strong>{i.first_name ? `${i.first_name} ${i.surname}` : 'Field Entry'}</strong></td>
                  <td>{i.resolved_city || i.city || '-'} • {i.ward || '-'}</td>
                  <td><strong>{i.input_name}</strong></td>
                  <td><strong>{Number(i.quantity).toFixed(2)} {i.unit || 'kg'}</strong></td>
                  <td>${Number(i.total_value || 0).toFixed(2)}</td>
                  <td><span className={`badge ${i.supply_type === 'Credit' ? 'badge-amber' : 'badge-green'}`}>{i.supply_type || 'Grant'}</span></td>
                  <td style={{ fontSize: 12 }}>{i.notes || '-'}</td>
                </tr>
              ))}
              {filtered.length === 0 && <tr><td colSpan="9">No input supplies recorded yet.</td></tr>}
            </tbody>
          </table>
        </div>
        <ListPager state={supplyPage} />
      </div>
    </>
  );
}

export function SurveysTable({ surveys, search = '', city = '' }) {
  const page = usePagedRows(surveys, `${city}|${search}`);
  return (
    <div className="card">
      <h3>Survey answers ({surveys.length})</h3>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th>Farmer</th>
              <th>Code</th>
              <th>Survey</th>
              <th>Pests</th>
              <th>Answers</th>
              <th>Notes</th>
            </tr>
          </thead>
          <tbody>
            {page.pageRows.map((row) => {
              const name = `${row.first_name || ''} ${row.surname || ''}`.trim() || row.farmer_code;
              const answers = parseJsonSafe(row.answers, {});
              const answerText = Object.entries(answers || {}).map(([key, value]) => `${key}: ${value}`).join(' · ') || '-';
              return (
                <tr key={row.client_uuid || row.id}>
                  <td>{getRecordDateStr(row.created_at) || '-'}</td>
                  <td><strong>{name}</strong></td>
                  <td><span className="code-pill">{row.farmer_code}</span></td>
                  <td>{row.survey_title || '-'}</td>
                  <td>{row.pest_pressure || '-'}</td>
                  <td style={{ fontSize: 12, maxWidth: 280 }}>{answerText}</td>
                  <td style={{ fontSize: 12 }}>{row.general_notes || '-'}</td>
                </tr>
              );
            })}
            {surveys.length === 0 && <tr><td colSpan="7">No survey answers have been synced yet.</td></tr>}
          </tbody>
        </table>
      </div>
      <ListPager state={page} />
    </div>
  );
}

export function ContractsTable({ contracts, search = '', city = '' }) {
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const page = usePagedRows(contracts, `${city}|${search}`);

  const download = async (row) => {
    setBusy(row.client_uuid);
    setError('');
    try {
      const res = await api(`/api/admin/contracts/${encodeURIComponent(row.client_uuid)}/pdf`);
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new Error(json.error || 'Could not download that contract.');
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `Contract_${row.farmer_code || 'farmer'}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err.message || 'Could not download that contract.');
    } finally {
      setBusy('');
    }
  };

  const viewPhoto = async (row) => {
    setBusy(`photo-${row.client_uuid}`);
    setError('');
    try {
      const res = await api(`/api/admin/contracts/${encodeURIComponent(row.client_uuid)}/photo`);
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new Error(json.error || 'That contract has no photo.');
      }
      const blob = await res.blob();
      if (photoUrl) URL.revokeObjectURL(photoUrl);
      setPhotoUrl(URL.createObjectURL(blob));
    } catch (err) {
      setError(err.message || 'That contract has no photo.');
    } finally {
      setBusy('');
    }
  };

  return (
    <div className="card">
      <h3>Signed contracts ({contracts.length})</h3>
      {error && <p style={{ color: '#8a4e12', fontWeight: 700 }}>{error}</p>}
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Signed</th>
              <th>Farmer</th>
              <th>Code</th>
              <th>National ID</th>
              <th>Place</th>
              <th>Recorded by</th>
              <th>Photo</th>
              <th>File</th>
            </tr>
          </thead>
          <tbody>
            {page.pageRows.map((row) => {
              const name = `${row.first_name || ''} ${row.surname || ''}`.trim() || row.farmer_name || 'Farmer';
              const when = String(row.signed_at || row.created_at || '').replace('T', ' ').slice(0, 16);
              return (
                <tr key={row.client_uuid || row.id}>
                  <td>{when || '-'}</td>
                  <td><strong>{name}</strong></td>
                  <td><span className="code-pill">{row.farmer_code}</span></td>
                  <td>{row.national_id || '-'}</td>
                  <td>{[row.ward, row.city].filter(Boolean).join(', ') || '-'}</td>
                  <td>{row.officer_name || '-'}</td>
                  <td>
                    {row.has_photo ? (
                      <button type="button" className="btn-sm-green" disabled={busy === `photo-${row.client_uuid}`} onClick={() => viewPhoto(row)}>
                        {busy === `photo-${row.client_uuid}` ? 'Opening…' : 'View photo'}
                      </button>
                    ) : '-'}
                  </td>
                  <td>
                    <button type="button" className="btn-sm-green" disabled={busy === row.client_uuid} onClick={() => download(row)}>
                      {busy === row.client_uuid ? 'Preparing…' : 'Download PDF'}
                    </button>
                  </td>
                </tr>
              );
            })}
            {contracts.length === 0 && <tr><td colSpan="8">No signed contracts have been synced yet.</td></tr>}
          </tbody>
        </table>
      </div>
      <ListPager state={page} />
      {photoUrl && (
        <div
          role="presentation"
          onClick={() => { URL.revokeObjectURL(photoUrl); setPhotoUrl(''); }}
          style={{ position: 'fixed', inset: 0, background: 'rgba(20,17,14,0.72)', zIndex: 80, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }}
        >
          <img src={photoUrl} alt="Farmer" style={{ maxWidth: 'min(480px, 90vw)', maxHeight: '80vh', background: '#fff', border: '2px solid #14110e' }} />
        </div>
      )}
    </div>
  );
}