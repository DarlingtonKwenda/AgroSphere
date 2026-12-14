import ListPager, { usePagedRows } from './ListPager';

function calculateAge(dobStr) {
  const raw = String(dobStr || '').trim();
  if (!raw) return null;
  let day;
  let month;
  let year;
  if (/^\d{4}$/.test(raw)) {
    year = Number(raw);
    month = 1;
    day = 1;
  } else {
    const parts = raw.split(/[/\-.]/).map((part) => part.trim()).filter(Boolean);
    if (parts.length !== 3) return null;
    const nums = parts.map(Number);
    if (nums.some((num) => Number.isNaN(num))) return null;
    if (String(parts[0]).length === 4 || nums[0] > 31) {
      [year, month, day] = nums;
    } else {
      [day, month, year] = nums;
      if (month > 12 && day <= 12) [day, month] = [month, day];
    }
    if (year < 100) {
      const current = new Date().getFullYear() % 100;
      year = year <= current ? 2000 + year : 1900 + year;
    }
  }
  if (!year || !month || !day) return null;
  const today = new Date();
  let age = today.getFullYear() - year;
  const mDiff = today.getMonth() + 1 - month;
  if (mDiff < 0 || (mDiff === 0 && today.getDate() < day)) age--;
  return age >= 0 && age < 120 ? age : null;
}

const CHART_COLORS = ['#6e7330', '#b06820', '#e2b15c', '#3e4216', '#8a4e12', '#a4a86a', '#c4843a', '#5c6230'];

function chartPaint(color) {
  const tops = {
    '#6e7330': '#a4a86a',
    '#b06820': '#e2b15c',
    '#e2b15c': '#f6e4bc',
    '#3e4216': '#6e7330',
    '#8a4e12': '#e2b15c',
    '#a4a86a': '#e8ead4',
    '#c4843a': '#f3d7a4',
    '#5c6230': '#c4c78a',
    '#c5c8a4': '#e8ead4',
  };
  const top = tops[color] || '#e2b15c';
  return `linear-gradient(180deg, ${top} 0%, ${color} 100%)`;
}

function DonutChart({ title, segments, rule = '' }) {
  const total = segments.reduce((s, x) => s + x.value, 0);
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  return (
    <div className={`card chart-card ${rule}`} style={{ marginBottom: 0 }}>
      <h3>{title}</h3>
      <div className="donut-wrap">
        <svg width="148" height="148" viewBox="0 0 148 148">
          <circle cx="74" cy="74" r={radius} fill="none" stroke="#e8ead4" strokeWidth="22" />
          {total > 0 &&
            segments.map((seg) => {
              const frac = seg.value / total;
              const dash = Math.max(frac * circumference - 2, 0);
              const el = (
                <circle
                  key={seg.label}
                  cx="74"
                  cy="74"
                  r={radius}
                  fill="none"
                  stroke={seg.color}
                  strokeWidth="22"
                  strokeDasharray={`${dash} ${circumference - dash}`}
                  strokeDashoffset={-offset}
                  transform="rotate(-90 74 74)"
                />
              );
              offset += frac * circumference;
              return el;
            })}
          <text x="74" y="70" textAnchor="middle" fontSize="26" fontWeight="700" fill="#14110e" fontFamily="Palatino Linotype, Palatino, Georgia, serif">{total}</text>
          <text x="74" y="88" textAnchor="middle" fontSize="11" fill="#8a4e12" letterSpacing="1.5">TOTAL</text>
        </svg>

        <div className="donut-legend">
          {segments.map((seg) => {
            const pct = total > 0 ? Math.round((seg.value / total) * 100) : 0;
            return (
              <div key={seg.label} className="legend-item">
                <span className="legend-left">
                  <span className="legend-dot" style={{ background: seg.color }} />
                  {seg.label}
                </span>
                <span>{seg.value} ({pct}%)</span>
                <div className="legend-bar"><span style={{ width: `${pct}%`, background: seg.color }} /></div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function formatKg(kg) {
  const weight = Number(kg) || 0;
  if (weight >= 1000000) return `${(weight / 1000000).toLocaleString(undefined, { maximumFractionDigits: 2 })}m kg`;
  if (weight >= 1000) return `${Math.round(weight).toLocaleString()} kg`;
  return `${Math.round(weight)} kg`;
}

function formatUsd(value) {
  return `$${Number(value || 0).toLocaleString(undefined, { maximumFractionDigits: 0 })}`;
}

function RankedBars({ title, note, items, rule = '' }) {
  const rows = [...items].sort((a, b) => b.value - a.value);
  const max = Math.max(...rows.map((row) => row.value), 0);

  return (
    <div className={`card chart-card ${rule}`} style={{ marginBottom: 0 }}>
      <h3>{title}</h3>
      {note && <p className="rank-note">{note}</p>}
      <div className="rank-list">
        {rows.map((item) => {
          const share = max > 0 && item.value > 0 ? Math.max((item.value / max) * 100, 8) : 0;
          return (
            <div key={item.label} className="rank-row">
              <div className="rank-label" title={item.label}>{item.label}</div>
              <div className="rank-track">
                <div className="rank-fill" style={{ width: `${share}%`, background: chartPaint(item.color) }} />
              </div>
              <div className="rank-value">{item.display ?? item.value}</div>
            </div>
          );
        })}
        {rows.length === 0 && <p className="rank-note">Nothing recorded yet.</p>}
      </div>
    </div>
  );
}

function VerticalBarChart({ title, items, note, rule = '' }) {
  const maxVal = Math.max(...items.map((i) => i.value), 1);
  return (
    <div className={`card chart-card ${rule}`}>
      <h3>{title}</h3>
      {note && <p className="rank-note">{note}</p>}
      {items.length === 0 ? (
        <p className="rank-note">Nothing recorded yet.</p>
      ) : (
        <div className="vbar-chart">
          {items.map((item) => {
            const barPx = item.value === 0 ? 6 : Math.max(Math.round((item.value / maxVal) * 176), 14);
            return (
              <div key={item.label} className="vbar-col">
                <div className="vbar-val">{item.display ?? item.value}</div>
                <div className="vbar-rect" style={{ height: `${barPx}px`, background: chartPaint(item.color) }} />
                <div className="vbar-name">{item.label}</div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function OverviewSection({ data, city = '' }) {
  const purchases = data.purchases || [];

  const showDistrict = !city || city === 'ALL';
  const placeKey = (row) => {
    const district = String(row.resolved_city || row.city || '').trim() || 'No district';
    const ward = String(row.ward || '').trim() || 'No ward';
    return `${district}||${ward}`;
  };
  const cropTotals = {};
  const wardMap = {};
  for (const p of purchases) {
    const name = p.produce_name || 'Other';
    cropTotals[name] = (cropTotals[name] || 0) + Number(p.weight_kg || 0);

    const key = placeKey(p);
    if (!wardMap[key]) {
      const [district, ward] = key.split('||');
      wardMap[key] = { ward, city: district, kg: 0, usd: 0, count: 0 };
    }
    wardMap[key].kg += Number(p.weight_kg || 0);
    wardMap[key].usd += Number(p.total_payment || 0);
    wardMap[key].count += 1;
  }

  const cropItems = Object.entries(cropTotals)
    .sort((a, b) => b[1] - a[1])
    .map(([label, kg], idx) => ({
      label,
      value: kg,
      display: formatKg(kg),
      color: CHART_COLORS[idx % CHART_COLORS.length],
    }));

  const farmers = data.farmers || [];
  const typeColors = { Organic: '#6e7330', Inorganic: '#b06820', Both: '#e2b15c', 'Not set': '#c5c8a4' };
  const typeCounts = { Organic: 0, Inorganic: 0, Both: 0, 'Not set': 0 };
  const genderCounts = { Female: 0, Male: 0 };
  const ageBands = [
    { label: '0-18 years', value: 0, color: '#e2b15c' },
    { label: '18-35 years', value: 0, color: '#6e7330' },
    { label: '35-65 years', value: 0, color: '#b06820' },
    { label: '65+ years', value: 0, color: '#3e4216' },
  ];
  let ageUnknown = 0;
  const wardFarmers = {};
  const certCounts = {};
  for (const farmer of farmers) {
    const type = typeColors[farmer.farmer_type] ? farmer.farmer_type : 'Not set';
    typeCounts[type] += 1;
    genderCounts[farmer.gender === 'Female' ? 'Female' : 'Male'] += 1;
    const age = calculateAge(String(farmer.date_of_birth || ''));
    if (age === null) ageUnknown += 1;
    else if (age <= 18) ageBands[0].value += 1;
    else if (age <= 35) ageBands[1].value += 1;
    else if (age <= 65) ageBands[2].value += 1;
    else ageBands[3].value += 1;
    const key = placeKey(farmer);
    wardFarmers[key] = (wardFarmers[key] || 0) + 1;
    let names = [];
    if (Array.isArray(farmer.certifications)) names = farmer.certifications;
    else {
      try {
        const parsed = JSON.parse(farmer.certifications || '[]');
        names = Array.isArray(parsed) ? parsed : [];
      } catch {
        names = [];
      }
    }
    for (const name of names) {
      if (!name) continue;
      certCounts[name] = (certCounts[name] || 0) + 1;
    }
  }
  const typeSegments = Object.entries(typeCounts).map(([label, value]) => ({ label, value, color: typeColors[label] }));
  const genderSegments = [
    { label: 'Female', value: genderCounts.Female, color: '#b06820' },
    { label: 'Male', value: genderCounts.Male, color: '#6e7330' },
  ];
  const wardFarmerItems = Object.entries(wardFarmers)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([key, value], idx) => {
      const [district, ward] = key.split('||');
      return {
        label: showDistrict ? `${district} · ${ward}` : ward,
        value,
        display: String(value),
        color: CHART_COLORS[idx % CHART_COLORS.length],
      };
    });
  const certItems = Object.entries(certCounts)
    .sort((a, b) => b[1] - a[1])
    .map(([label, value], idx) => ({
      label,
      value,
      display: String(value),
      color: CHART_COLORS[(idx + 1) % CHART_COLORS.length],
    }));

  const wardRows = Object.values(wardMap).sort((a, b) => b.kg - a.kg);
  const grandKg = wardRows.reduce((s, w) => s + w.kg, 0);
  const grandUsd = wardRows.reduce((s, w) => s + w.usd, 0);
  const wardPage = usePagedRows(wardRows, city);

  return (
    <>
      <div className="charts-grid">
        <DonutChart title="Farmer type" segments={typeSegments} />
        <DonutChart title="Gender" segments={genderSegments} rule="gold-rule" />
      </div>

      <VerticalBarChart
        title="Age"
        items={ageBands}
        note={ageUnknown ? `${ageUnknown} farmers have no date of birth` : 'From date of birth'}
      />

      <div className="charts-grid">
        <RankedBars
          title="Farmers by ward"
          items={wardFarmerItems}
          note={showDistrict
            ? 'Each line is one ward in one district. Ward 1 in Murewa is separate from Ward 1 elsewhere.'
            : 'Registered farmers in each ward'}
        />
        <VerticalBarChart title="Crop bought" items={cropItems} note="Weight recorded at buying" rule="gold-rule" />
      </div>

      <RankedBars title="Certifications" note="Farmers marked with each certificate" items={certItems} rule="bright-rule" />

      <div className="card chart-card">
        <h3>Intake by ward</h3>
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>Ward</th><th>City</th><th>Deliveries</th><th>Total (kg)</th><th>Total (Tonnes)</th><th>Total Payout</th></tr>
            </thead>
            <tbody>
              {wardPage.pageRows.map((w) => (
                <tr key={`${w.city}-${w.ward}`}>
                  <td><strong>{w.ward}</strong></td><td>{w.city}</td><td>{w.count}</td>
                  <td><strong>{w.kg.toFixed(1)} kg</strong></td>
                  <td><span className="badge badge-blue">{(w.kg / 1000).toFixed(3)} t</span></td>
                  <td>${w.usd.toFixed(2)}</td>
                </tr>
              ))}
              {wardRows.length > 0 && (
                <tr style={{ background: '#f7f8f2', fontWeight: 800 }}>
                  <td>Grand total</td><td>-</td><td>{purchases.length}</td>
                  <td>{grandKg.toFixed(1)} kg</td><td>{(grandKg / 1000).toFixed(3)} tonnes</td><td>${grandUsd.toFixed(2)}</td>
                </tr>
              )}
              {wardRows.length === 0 && <tr><td colSpan="6">No ward intake data yet.</td></tr>}
            </tbody>
          </table>
        </div>
        <ListPager state={wardPage} />
      </div>
    </>
  );
}