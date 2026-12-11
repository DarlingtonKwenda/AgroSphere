import { computeAggregation } from '../utils/aggregation';
import ListPager, { usePagedRows } from './ListPager';

function calculateAge(dobStr) {
  if (!dobStr) return null;
  let day, month, year;
  if (dobStr.includes('/')) {
    const parts = dobStr.split('/');
    if (parts.length !== 3) return null;
    [day, month, year] = parts.map(Number);
  } else if (dobStr.includes('-')) {
    const parts = dobStr.split('-');
    if (parts.length !== 3) return null;
    [year, month, day] = parts.map(Number);
  } else {
    return null;
  }
  if (!year || !month || !day) return null;
  const today = new Date();
  let age = today.getFullYear() - year;
  const mDiff = today.getMonth() + 1 - month;
  if (mDiff < 0 || (mDiff === 0 && today.getDate() < day)) age--;
  return age >= 0 && age < 120 ? age : null;
}

function DonutChart({ title, segments }) {
  const total = segments.reduce((s, x) => s + x.value, 0);
  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  return (
    <div className="card" style={{ marginBottom: 0 }}>
      <h3>{title}</h3>
      <div className="donut-wrap">
        <svg width="116" height="116" viewBox="0 0 116 116">
          <circle cx="58" cy="58" r={radius} fill="none" stroke="#e5e7eb" strokeWidth="18" />
          {total > 0 &&
            segments.map((seg) => {
              const frac = seg.value / total;
              const dash = frac * circumference;
              const el = (
                <circle
                  key={seg.label}
                  cx="58"
                  cy="58"
                  r={radius}
                  fill="none"
                  stroke={seg.color}
                  strokeWidth="18"
                  strokeDasharray={`${dash} ${circumference - dash}`}
                  strokeDashoffset={-offset}
                  transform="rotate(-90 58 58)"
                />
              );
              offset += dash;
              return el;
            })}
          <text x="58" y="55" textAnchor="middle" fontSize="18" fontWeight="800" fill="#111827">{total}</text>
          <text x="58" y="70" textAnchor="middle" fontSize="10" fill="#6b7280">TOTAL</text>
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

function RankedBars({ title, note, items }) {
  const rows = [...items].sort((a, b) => b.value - a.value);
  const max = Math.max(...rows.map((row) => row.value), 0);
  const span = Math.log10(max + 1) || 1;

  return (
    <div className="card" style={{ marginBottom: 0 }}>
      <h3>{title}</h3>
      {note && <p className="rank-note">{note}</p>}
      <div className="rank-list">
        {rows.map((item) => {
          const share = item.value > 0 ? (Math.log10(item.value + 1) / span) * 100 : 0;
          return (
            <div key={item.label} className="rank-row">
              <div className="rank-label" title={item.label}>{item.label}</div>
              <div className="rank-track">
                <div className="rank-fill" style={{ width: `${share}%`, background: item.color }} />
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

function VerticalBarChart({ title, items }) {
  const maxVal = Math.max(...items.map((i) => i.value), 1);
  return (
    <div className="card" style={{ marginBottom: 16 }}>
      <h3>{title}</h3>
      <div className="vbar-chart">
        {items.map((item) => {
          const barPx = item.value === 0 ? 4 : Math.max(Math.round((item.value / maxVal) * 150), 10);
          return (
            <div key={item.label} className="vbar-col">
              <div className="vbar-val">{item.display ?? item.value}</div>
              <div className="vbar-rect" style={{ height: `${barPx}px`, background: item.color }} />
              <div className="vbar-name">{item.label}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function OverviewSection({ data, city = '' }) {
  const purchases = data.purchases || [];

  const cropTotals = {};
  const wardMap = {};
  for (const p of purchases) {
    const name = p.produce_name || 'Other';
    cropTotals[name] = (cropTotals[name] || 0) + Number(p.weight_kg || 0);

    const wName = p.ward || 'Unassigned Ward';
    if (!wardMap[wName]) wardMap[wName] = { ward: wName, city: p.resolved_city || p.city || '-', kg: 0, usd: 0, count: 0 };
    wardMap[wName].kg += Number(p.weight_kg || 0);
    wardMap[wName].usd += Number(p.total_payment || 0);
    wardMap[wName].count += 1;
  }

  const cropColors = ['#245c3c', '#d97706', '#1d63b8', '#db2777', '#047857', '#7c3aed'];
  const cropItems = Object.entries(cropTotals)
    .sort((a, b) => b[1] - a[1])
    .map(([label, kg], idx) => ({
      label,
      value: kg,
      display: formatKg(kg),
      color: cropColors[idx % cropColors.length],
    }));

  const wardRows = Object.values(wardMap).sort((a, b) => b.kg - a.kg);
  const grandKg = wardRows.reduce((s, w) => s + w.kg, 0);
  const grandUsd = wardRows.reduce((s, w) => s + w.usd, 0);
  const wardPage = usePagedRows(wardRows, city);

  return (
    <>
      <AggregationSnapshot data={data} />

      <VerticalBarChart
        title="Produce purchased by crop"
        items={cropItems}
      />

      <div className="card">
        <h3>Produce Intake by Ward (kg &amp; Tonnes)</h3>
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>Ward</th><th>City</th><th>Deliveries</th><th>Total (kg)</th><th>Total (Tonnes)</th><th>Total Payout</th></tr>
            </thead>
            <tbody>
              {wardPage.pageRows.map((w) => (
                <tr key={w.ward}>
                  <td><strong>{w.ward}</strong></td><td>{w.city}</td><td>{w.count}</td>
                  <td><strong>{w.kg.toFixed(1)} kg</strong></td>
                  <td><span className="badge badge-blue">{(w.kg / 1000).toFixed(3)} t</span></td>
                  <td>${w.usd.toFixed(2)}</td>
                </tr>
              ))}
              {wardRows.length > 0 && (
                <tr style={{ background: '#ecfdf5', fontWeight: 800 }}>
                  <td>GRAND TOTAL ({wardRows.length} Wards)</td><td>-</td><td>{purchases.length}</td>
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

function AggregationSnapshot({ data }) {
  const position = computeAggregation(data);
  const leftBuying = position.wardRows.reduce((sum, row) => sum + Math.max(0, row.leftAtCollectionKg), 0);
  const leftWards = (position.hubRows || []).reduce((sum, row) => sum + Math.max(0, row.leftAtWardHubKg), 0);
  const shortages = position.tripWarnings.filter((row) => row.kind === 'shortage');
  const cleaningWarnings = position.cleaningWarnings || [];
  const shortageKg = shortages.reduce((sum, row) => sum + Number(row.shortage_kg || 0), 0);
  const hasRed = shortages.length > 0 || cleaningWarnings.length > 0;
  const finals = position.finals || [];
  const oilLitres = finals.reduce((sum, row) => sum + Number(row.oilLitres || 0), 0);
  const cakeKg = finals.reduce((sum, row) => sum + Number(row.cakeKg || 0), 0);
  const slugKg = finals.reduce((sum, row) => sum + Number(row.slugKg || 0), 0);
  const farmSeedKg = finals.reduce((sum, row) => sum + Number(row.farmSeedKg || 0), 0);
  const blackKg = finals.reduce((sum, row) => sum + Number(row.sortBlackKg || 0), 0);
  const whiteKg = finals.reduce((sum, row) => sum + Number(row.sortWhiteKg || 0), 0);
  const hasPress = oilLitres + cakeKg + slugKg + farmSeedKg + blackKg + whiteKg > 0.009;

  return (
    <div className="card" style={hasRed ? { borderColor: '#fca5a5', background: '#fff1f2' } : undefined}>
      <h3>Aggregation leftovers</h3>
      {hasPress && (
        <p style={{ fontSize: 14, marginBottom: 8 }}>
          Oil {oilLitres.toFixed(1)} L • cake {cakeKg.toFixed(1)} kg • slug {slugKg.toFixed(1)} kg • farm seed {farmSeedKg.toFixed(1)} kg
          {(blackKg > 0.009 || whiteKg > 0.009) ? ` • black ${blackKg.toFixed(1)} kg • white ${whiteKg.toFixed(1)} kg` : ''}
        </p>
      )}
      <p style={{ fontSize: 14, marginBottom: 8, color: hasRed ? '#991b1b' : undefined }}>
        {leftBuying.toFixed(1)} kg still at buying points • {leftWards.toFixed(1)} kg still at ward hubs
        {hasRed ? ` • ${shortages.length} transit shortage${shortages.length === 1 ? '' : 's'} (${shortageKg.toFixed(1)} kg) • ${cleaningWarnings.length} high cleaning loss${cleaningWarnings.length === 1 ? '' : 'es'}` : ' • no shortages or excessive cleaning losses'}
      </p>
      {hasRed && (
        <ul style={{ margin: 0, paddingLeft: 18, color: '#991b1b', fontSize: 13 }}>
          {shortages.slice(0, 4).map((row) => (
            <li key={row.loading_uuid}>
              {row.stage === 'loading' ? 'Loading' : 'Offloading'} shortage • {row.route} • short {row.shortage_kg.toFixed(2)} kg
            </li>
          ))}
          {cleaningWarnings.slice(0, 3).map((row) => (
            <li key={row.client_uuid}>
              Cleaning loss • {row.hub} • {row.loss_kg.toFixed(2)} kg ({Math.round(row.rate * 100)}%)
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}