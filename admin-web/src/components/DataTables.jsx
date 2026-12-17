import { useState } from 'react';
import { parseJsonSafe } from '../config';
import { api } from '../api';
import { getRecordDateStr } from '../utils/exportExcel';
import { PROCESS_STEPS, stepById, stepsForCompany } from '../utils/processLines';
import FarmShapeModal from './FarmShapeModal';
import ListPager, { usePagedRows } from './ListPager';

function showBirthDate(value) {
  const raw = String(value || '').trim();
  const iso = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!iso) return raw || '-';
  return `${iso[3]}/${iso[2]}/${iso[1]}`;
}

/* ================= 1. FARMERS TABLE ================= */
export function FarmersTable({ farmers, farmerTotals, search = '', city = '' }) {
  const [genderFilter, setGenderFilter] = useState('ALL');
  const [wardFilter, setWardFilter] = useState('ALL');

  const wards = [...new Set(farmers.map((f) => f.ward).filter(Boolean))];

  const filtered = farmers.filter((f) => {
    if (genderFilter !== 'ALL' && (f.gender || 'Male') !== genderFilter) return false;
    if (wardFilter !== 'ALL' && f.ward !== wardFilter) return false;
    return true;
  }).sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));
  const farmerPage = usePagedRows(filtered, `${city}|${search}|${genderFilter}|${wardFilter}`);

  return (
    <div className="card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
        <h3 style={{ marginBottom: 0 }}>Farmer records</h3>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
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
              <th>Registered</th><th>Farmer / Grower Code</th><th>Full Name</th><th>Companies</th><th>Gender</th><th>Marital</th>
              <th>Date of birth</th><th>National ID</th><th>Type</th><th>Certifications</th><th>Cell</th><th>Ha</th><th>City &amp; Ward</th><th>Bank Details</th><th>Total Sold</th>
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
                  <td style={{ fontSize: 12 }}>{(Array.isArray(f.memberships) ? f.memberships : []).map((item) => [item.company, item.ward, item.cluster_name ? `${item.cluster_name} (${item.leader_name})` : ''].filter(Boolean).join(' · ')).join('; ') || '-'}</td>
                  <td>{f.gender || 'Male'}</td>
                  <td>{f.marital_status || 'Single'}</td>
                  <td>{showBirthDate(f.date_of_birth)}</td>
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
            {filtered.length === 0 && <tr><td colSpan="14">No farmers match those filters.</td></tr>}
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
  const [cropFilter, setCropFilter] = useState('ALL');
  const [wardFilter, setWardFilter] = useState('ALL');

  const crops = [...new Set(purchases.map((p) => p.produce_name).filter(Boolean))];
  const wards = [...new Set(purchases.map((p) => p.ward).filter(Boolean))];

  const filteredPurchases = purchases.filter((p) => {
    if (cropFilter !== 'ALL' && p.produce_name !== cropFilter) return false;
    if (wardFilter !== 'ALL' && p.ward !== wardFilter) return false;
    return true;
  });

  const filteredBags = bags.filter((b) => {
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
  const words = q.split(/\s+/).filter(Boolean);
  const matchesWords = (...parts) => words.every((word) => parts.join(' ').toLowerCase().includes(word));
  const matchedBags = q
    ? bags.filter((b) => matchesWords(b.bag_code, b.farmer_code, b.first_name, b.surname))
    : [];

  const matchedPurchases = q
    ? purchases.filter((p) => matchesWords(p.farmer_code, p.first_name, p.surname))
    : [];
  const buyingKey = `${city}|${search}|${cropFilter}|${wardFilter}`;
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
                  <td>Grand total</td><td>-</td><td>{filteredPurchases.length}</td>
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
        <h3>Bag codes</h3>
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
        <h3>Purchases</h3>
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

  const filtered = mappings;
  const mappingPage = usePagedRows(filtered, `${city}|${search}`);

  return (
    <div className="card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
        <h3 style={{ marginBottom: 0 }}>Farm maps</h3>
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
  const [topicFilter, setTopicFilter] = useState('ALL');

  const topics = [...new Set(trainings.map((t) => t.topic).filter(Boolean))];
  const filtered = trainings.filter((t) => topicFilter === 'ALL' || t.topic === topicFilter);
  const trainingPage = usePagedRows(filtered, `${city}|${search}|${topicFilter}`);

  return (
    <div className="card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
        <h3 style={{ marginBottom: 0 }}>Training</h3>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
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
                <td>{`${t.first_name || ''} ${t.surname || ''}`.trim() || t.farmer_name || t.farmer_code}</td>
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
  const [activityFilter, setActivityFilter] = useState('ALL');

  const names = [...new Set(activities.map((row) => row.activity_name).filter(Boolean))];
  const filtered = activities.filter((row) => activityFilter === 'ALL' || row.activity_name === activityFilter);
  const activityPage = usePagedRows(filtered, `${city}|${search}|${activityFilter}`);

  return (
    <div className="card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
        <h3 style={{ marginBottom: 0 }}>Field work</h3>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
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

function qtyText(value, unit) {
  const qty = Number(value || 0);
  return `${qty.toFixed(qty % 1 === 0 ? 0 : 1)} ${unit}`;
}

function stepAmount(row) {
  const outStep = ['dispatch', 'export', 'oil_collect', 'butter'].includes(row.step);
  if (outStep) return qtyText(row.qty_out, row.unit_out || 'kg');
  const inn = Number(row.qty_in || 0) > 0 ? qtyText(row.qty_in, 'kg') : '';
  const out = Number(row.qty_out || 0) > 0 ? qtyText(row.qty_out, row.unit_out || 'kg') : '';
  if (inn || out) return [inn && `${inn} in`, out && `${out} out`].filter(Boolean).join(' · ');
  return qtyText(row.qty_in, 'kg');
}

/* ================= 5. PROCESSING ================= */
export function ProcessingTable({ steps = [], search = '', city = '', company = 'ALL' }) {
  const [stepFilter, setStepFilter] = useState('ALL');
  const stageCards = company && company !== 'ALL' ? stepsForCompany(company) : PROCESS_STEPS.filter((item) => steps.some((row) => row.step === item.id) || !['loading', 'offloading', 'oil', 'export'].includes(item.id));
  const filtered = steps.filter((row) => stepFilter === 'ALL' || row.step === stepFilter);
  const page = usePagedRows(filtered, `${city}|${search}|${stepFilter}|${company}`);

  return (
    <>
      <div className="line-board">
        {stageCards.map((item) => {
          const rows = steps.filter((row) => row.step === item.id);
          const outStep = ['dispatch', 'export', 'oil', 'oil_collect'].includes(item.id);
          const kg = rows.reduce((sum, row) => sum + Number(outStep ? row.qty_out : row.qty_in || 0), 0);
          return (
            <button
              key={item.id}
              type="button"
              className={`line-card ${stepFilter === item.id ? 'on' : ''}`}
              onClick={() => setStepFilter(stepFilter === item.id ? 'ALL' : item.id)}
            >
              <strong>{item.title}</strong>
              <div className="line-path">{item.sub}</div>
              <div className="line-qty">{rows.length} record{rows.length === 1 ? '' : 's'}</div>
              <div className="line-count">{qtyText(kg, item.unit)} {outStep ? 'out' : 'recorded'}</div>
            </button>
          );
        })}
      </div>

      <div className="card">
        <h3>{stepFilter === 'ALL' ? 'All stages' : stepById(stepFilter, company)?.title}</h3>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>District</th>
                <th>Step</th>
                <th>Code</th>
                <th>Crop</th>
                <th>Amount</th>
                <th>Vehicle</th>
                <th>From / to</th>
                <th>Note</th>
                <th>Recorded by</th>
              </tr>
            </thead>
            <tbody>
              {page.pageRows.map((row) => (
                <tr key={row.client_uuid || row.id}>
                  <td>{getRecordDateStr(row.worked_on || row.created_at) || '-'}</td>
                  <td>{row.city || '-'}</td>
                  <td><strong>{stepById(row.step, row.company)?.title || row.step}</strong></td>
                  <td><span className="code-pill">{row.ref_code || '-'}</span></td>
                  <td>{row.crop || '-'}</td>
                  <td>{stepAmount(row) || '-'}</td>
                  <td>{row.vehicle_plate || '-'}</td>
                  <td>{[row.place_from, row.place_to].filter(Boolean).join(' → ') || '-'}</td>
                  <td style={{ maxWidth: 220 }}>{row.notes || '-'}</td>
                  <td>{row.recorded_by || '-'}</td>
                </tr>
              ))}
              {filtered.length === 0 && <tr><td colSpan="10">Nothing recorded for this step yet.</td></tr>}
            </tbody>
          </table>
        </div>
        <ListPager state={page} />
      </div>
    </>
  );
}

/* ================= 6. INPUT SUPPLY TABLE ================= */
export function InputSupplyTable({ inputSupplies = [], search = '', city = '' }) {
  const [inputFilter, setInputFilter] = useState('ALL');
  const [wardFilter, setWardFilter] = useState('ALL');
  const [termsFilter, setTermsFilter] = useState('ALL');

  const inputItems = [...new Set(inputSupplies.map((i) => i.input_name).filter(Boolean))];
  const wards = [...new Set(inputSupplies.map((i) => i.ward).filter(Boolean))];

  const filtered = inputSupplies.filter((i) => {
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
  const inputKey = `${city}|${search}|${inputFilter}|${wardFilter}|${termsFilter}`;
  const summaryPage = usePagedRows(summaryRows, inputKey);
  const supplyPage = usePagedRows(filtered, inputKey);

  return (
    <>
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
          <h3 style={{ marginBottom: 0 }}>🌱 Total Inputs Distributed by Product</h3>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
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
        <h3>Inputs given</h3>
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

const ANSWER_COLORS = ['#6e7330', '#b06820', '#e2b15c', '#3e4216', '#8a4e12', '#a4a86a', '#c4843a', '#5c6230'];

function answerMap(row) {
  const parsed = parseJsonSafe(row.answers, {});
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
  return parsed;
}

function questionList(title, templates, rows) {
  const template = (templates || []).find((item) => item.title === title);
  const catalog = parseJsonSafe(template?.questions, []);
  const labels = [];
  const optionsByLabel = {};
  if (Array.isArray(catalog)) {
    for (const question of catalog) {
      const label = typeof question === 'string' ? question : question?.label;
      if (!label || labels.includes(label)) continue;
      labels.push(label);
      optionsByLabel[label] = Array.isArray(question?.options) ? question.options.filter(Boolean) : [];
    }
  }
  for (const row of rows) {
    for (const key of Object.keys(answerMap(row))) {
      if (key && !labels.includes(key)) labels.push(key);
    }
  }
  return labels.map((label) => ({ label, options: optionsByLabel[label] || [] }));
}

function SurveyOverview({ surveys, templates }) {
  const titles = [...new Set([
    ...(templates || []).map((item) => item.title),
    ...surveys.map((row) => row.survey_title),
  ].filter(Boolean))];
  const [title, setTitle] = useState(titles[0] || '');
  const [questionIndex, setQuestionIndex] = useState(0);
  const chosen = titles.includes(title) ? title : (titles[0] || '');
  const rows = surveys.filter((row) => !chosen || row.survey_title === chosen);
  const questions = questionList(chosen, templates, rows);
  const safeIndex = questions.length ? Math.min(questionIndex, questions.length - 1) : 0;
  const question = questions[safeIndex];
  const given = question
    ? rows.map((row) => String(answerMap(row)[question.label] || '').trim()).filter(Boolean)
    : [];
  const counts = new Map();
  for (const option of question?.options || []) counts.set(option, 0);
  for (const value of given) counts.set(value, (counts.get(value) || 0) + 1);
  const choices = [...counts.entries()].slice(0, 8);
  const answered = given.length;
  const maxCount = Math.max(...choices.map(([, count]) => count), 1);

  return (
    <div className="card chart-card" style={{ marginBottom: 16 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <h3 style={{ marginBottom: 0 }}>Answer overview</h3>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {titles.length > 1 && (
            <select className="city-select" value={chosen} onChange={(event) => { setTitle(event.target.value); setQuestionIndex(0); }} aria-label="Survey">
              {titles.map((name) => <option key={name} value={name}>{name}</option>)}
            </select>
          )}
          {questions.length > 0 && (
            <select className="city-select" value={safeIndex} onChange={(event) => setQuestionIndex(Number(event.target.value))} aria-label="Question">
              {questions.map((item, index) => <option key={item.label} value={index}>{index + 1}. {item.label}</option>)}
            </select>
          )}
        </div>
      </div>
      <p className="rank-note">
        {rows.length} answer{rows.length === 1 ? '' : 's'} received
        {question ? `. ${answered} of ${rows.length} answered this question.` : '.'}
      </p>
      {!question && <p className="rank-note">No questions yet. Upload a survey from the menu.</p>}
      {question && choices.length === 0 && <p className="rank-note">This question has no choices yet. Put the answers in the next columns of the Excel file, then upload it again.</p>}
      {choices.length > 0 && (
        <div className="vbar-chart" aria-label={question.label}>
          {choices.map(([label, count], index) => {
            const pct = answered > 0 ? Math.round((count / answered) * 100) : 0;
            const barPx = count === 0 ? 6 : Math.max(Math.round((count / maxCount) * 176), 14);
            return (
              <div key={label} className="vbar-col">
                <div className="vbar-val">{pct}%</div>
                <div className="vbar-rect" style={{ height: `${barPx}px`, background: ANSWER_COLORS[index % ANSWER_COLORS.length] }} />
                <div className="vbar-name" title={`${label}: ${count}`}>{label}</div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function SurveysTable({ surveys, templates = [], search = '', city = '' }) {
  const page = usePagedRows(surveys, `${city}|${search}`);
  return (
    <>
      <SurveyOverview surveys={surveys} templates={templates} />
      <div className="card">
      <h3>Survey answers</h3>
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
    </>
  );
}

const GROUP_LINES = [
  'This contract is between the company named below and the farmers registered in this cluster.',
  'The contract stays with the cluster leader. The leader signs for the group.',
  'A farmer joins this contract by being registered in the cluster.',
];

export function ClusterContracts({ clusters = [], farmers = [], signedContracts = [], search = '', city = 'ALL', company = 'ALL' }) {
  const q = search.trim().toLowerCase();
  const rows = clusters.filter((cluster) => {
    if (company !== 'ALL' && cluster.company !== company) return false;
    if (city !== 'ALL' && String(cluster.city || '').trim().toLowerCase() !== String(city || '').trim().toLowerCase()) return false;
    const members = farmers.filter((farmer) => (Array.isArray(farmer.memberships) ? farmer.memberships : []).some((item) => (
      item.company === cluster.company
      && (String(item.cluster_id) === String(cluster.id) || (item.cluster_name === cluster.name && String(item.ward || '').trim().toLowerCase() === String(cluster.ward || '').trim().toLowerCase()))
    )));
    if (!q) return true;
    const hay = `${cluster.company} ${cluster.city} ${cluster.ward} ${cluster.name} ${cluster.leader_name} ${members.map((farmer) => `${farmer.first_name} ${farmer.surname} ${farmer.farmer_code}`).join(' ')}`.toLowerCase();
    return q.split(/\s+/).filter(Boolean).every((word) => hay.includes(word));
  }).map((cluster) => ({
    ...cluster,
    members: farmers.filter((farmer) => (Array.isArray(farmer.memberships) ? farmer.memberships : []).some((item) => (
      item.company === cluster.company
      && (String(item.cluster_id) === String(cluster.id) || (item.cluster_name === cluster.name && String(item.ward || '').trim().toLowerCase() === String(cluster.ward || '').trim().toLowerCase()))
    ))),
  }));
  const page = usePagedRows(rows, `${city}|${company}|${search}`);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [signatureUrl, setSignatureUrl] = useState('');

  const openSignature = async (signed) => {
    setBusy(signed.client_uuid);
    setError('');
    try {
      const res = await api(`/api/admin/cluster-contracts/${encodeURIComponent(signed.client_uuid)}/signature`);
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new Error(json.error || 'Could not open that signature.');
      }
      const blob = await res.blob();
      if (signatureUrl) URL.revokeObjectURL(signatureUrl);
      setSignatureUrl(URL.createObjectURL(blob));
    } catch (err) {
      setError(err.message || 'Could not open that signature.');
    } finally {
      setBusy('');
    }
  };

  const downloadCopy = async (signed, cluster) => {
    setBusy(`pdf-${signed.client_uuid}`);
    setError('');
    try {
      const res = await api(`/api/admin/cluster-contracts/${encodeURIComponent(signed.client_uuid)}/pdf`);
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new Error(json.error || 'Could not download that contract.');
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `Cluster_contract_${cluster.name || 'cluster'}.pdf`;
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

  return (
    <div className="card">
      <h3>Cluster contracts</h3>
      <p style={{ fontSize: 13, color: '#4b5563' }}>
        Each cluster has one contract. The cluster leader signs it on the phone, and the copy appears here.
      </p>
      {error && <p style={{ color: '#8a4e12', fontWeight: 700 }}>{error}</p>}
      {page.pageRows.map((cluster) => {
        const signed = signedContracts.find((item) => String(item.cluster_id) === String(cluster.id));
        return (
          <article key={cluster.id} style={{ borderTop: '1px solid #e5e7eb', padding: '12px 0' }}>
            <strong>{cluster.name}</strong>
            <p style={{ margin: '4px 0' }}>{cluster.company} · {cluster.city} · {cluster.ward}</p>
            <p style={{ margin: '4px 0', fontWeight: 700 }}>Held by {cluster.leader_name} · {cluster.members.length} farmer{cluster.members.length === 1 ? '' : 's'}</p>
            {GROUP_LINES.map((line) => <p key={line} style={{ margin: '2px 0', fontSize: 13 }}>{line}</p>)}
            {signed ? (
              <p style={{ margin: '8px 0', fontWeight: 700 }}>
                Signed by {signed.leader_name} · {String(signed.signed_at || '').replace('T', ' ').slice(0, 16)}
              </p>
            ) : (
              <p style={{ margin: '8px 0', color: '#8a4e12' }}>Not signed yet. The cluster leader signs this on the phone.</p>
            )}
            {signed?.client_uuid && (
              <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
                <button type="button" className="btn-sm-green" disabled={busy === signed.client_uuid} onClick={() => openSignature(signed)}>
                  {busy === signed.client_uuid ? 'Opening…' : 'View signature'}
                </button>
                <button type="button" className="btn-sm-green" disabled={busy === `pdf-${signed.client_uuid}`} onClick={() => downloadCopy(signed, cluster)}>
                  {busy === `pdf-${signed.client_uuid}` ? 'Preparing…' : 'Download copy'}
                </button>
              </div>
            )}
            {cluster.members.map((farmer) => (
              <div key={farmer.farmer_code} style={{ fontSize: 13 }}>{farmer.farmer_code} · {farmer.first_name} {farmer.surname}</div>
            ))}
            {cluster.members.length === 0 && <div style={{ fontSize: 13, color: '#6b7280' }}>No farmers registered in this cluster yet.</div>}
          </article>
        );
      })}
      {rows.length === 0 && <p>No cluster contracts match this view. Add clusters under HQ, then register farmers into them.</p>}
      <ListPager state={page} />
      {signatureUrl && (
        <div
          role="presentation"
          onClick={() => { URL.revokeObjectURL(signatureUrl); setSignatureUrl(''); }}
          style={{ position: 'fixed', inset: 0, background: 'rgba(20,17,14,0.72)', zIndex: 80, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }}
        >
          <img src={signatureUrl} alt="Cluster leader signature" style={{ maxWidth: 'min(640px, 90vw)', background: '#fff', border: '2px solid #14110e' }} />
        </div>
      )}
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
      <h3>Signed contracts</h3>
      {error && <p style={{ color: '#8a4e12', fontWeight: 700 }}>{error}</p>}
      <div className="contract-list">
        {page.pageRows.map((row) => {
          const name = `${row.first_name || ''} ${row.surname || ''}`.trim() || row.farmer_name || 'Farmer';
          const when = String(row.signed_at || row.created_at || '').replace('T', ' ').slice(0, 16);
          const place = [row.ward, row.city].filter(Boolean).join(', ');
          return (
            <article key={row.client_uuid || row.id} className="contract-item">
              <div>
                <strong>{name}</strong>
                <span className="code-pill">{row.farmer_code}</span>
                <p>{[when, place, row.officer_name].filter(Boolean).join(' · ') || '-'}</p>
                {row.national_id ? <p>ID {row.national_id}</p> : null}
              </div>
              <div className="contract-actions">
                {row.has_photo ? (
                  <button type="button" className="btn-sm-green" disabled={busy === `photo-${row.client_uuid}`} onClick={() => viewPhoto(row)}>
                    {busy === `photo-${row.client_uuid}` ? 'Opening…' : 'View photo'}
                  </button>
                ) : null}
                <button type="button" className="btn-sm-green" disabled={busy === row.client_uuid} onClick={() => download(row)}>
                  {busy === row.client_uuid ? 'Preparing…' : 'Download PDF'}
                </button>
              </div>
            </article>
          );
        })}
        {contracts.length === 0 && <p>No signed contracts have been synced yet.</p>}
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