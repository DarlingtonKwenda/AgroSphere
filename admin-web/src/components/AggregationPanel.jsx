import { useMemo, useState } from 'react';
import { CLEANING_LOSS_LIMIT, channelLabel, cleaningLossTooHigh, cleaningShares, computeAggregation, dispatchItemLabel, routeLabel, splitDestination } from '../utils/aggregation';
import ListPager, { usePagedRows } from './ListPager';

const VIEWS = [
  { id: 'position', label: 'Stock & leftovers' },
  { id: 'trips', label: 'Loading & offloading' },
  { id: 'cleaning', label: 'Cleaning' },
  { id: 'processing', label: 'Processing' },
  { id: 'dispatch', label: 'Dispatch' },
];

function kg(value) {
  return Number(value || 0).toFixed(2);
}

function matches(row, query) {
  if (!query) return true;
  return JSON.stringify(row).toLowerCase().includes(query);
}

function LeftCell({ value }) {
  const n = Number(value || 0);
  if (n < -0.009) return <td style={{ color: '#b91c1c', fontWeight: 800 }}>{kg(n)} over</td>;
  if (n > 0.009) return <td style={{ background: '#fef3c7', fontWeight: 800 }}>{kg(n)}</td>;
  return <td>{kg(0)}</td>;
}

function ShortCell({ value }) {
  const n = Number(value || 0);
  if (n > 0.009) return <td style={{ background: '#fee2e2', color: '#991b1b', fontWeight: 800 }}>{kg(n)}</td>;
  return <td>{kg(0)}</td>;
}

function coordText(lat, lng) {
  const a = Number(lat);
  const b = Number(lng);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return '—';
  return `${a.toFixed(5)}, ${b.toFixed(5)}`;
}

function offloadFor(loading, offloads) {
  const rows = offloads.filter((row) => row.loading_uuid === loading.client_uuid);
  if (rows.length === 0) return null;
  return {
    kg: rows.reduce((sum, row) => sum + Number(row.kg_offloaded || 0), 0),
    at: rows.map((row) => row.offloaded_at).filter(Boolean)[0] || '',
    notes: rows.map((row) => row.notes).filter(Boolean).join('; '),
    by: rows.map((row) => row.recorded_by).filter(Boolean)[0] || '',
    dest_lat: rows.find((row) => row.dest_lat != null)?.dest_lat,
    dest_lng: rows.find((row) => row.dest_lng != null)?.dest_lng,
  };
}

export default function AggregationPanel({ data, search = '', city = '' }) {
  const [view, setView] = useState('position');
  const query = search.trim().toLowerCase();
  const loadings = data.loadings || [];
  const offloads = data.offloads || [];
  const cleanings = data.cleanings || [];
  const extractions = data.extractions || [];
  const dispatches = data.dispatches || [];

  const position = useMemo(
    () => computeAggregation({
      purchases: data.purchases || [],
      farmers: data.farmers || [],
      loadings,
      offloads,
      cleanings,
      extractions,
      dispatches,
    }),
    [data.purchases, data.farmers, loadings, offloads, cleanings, extractions, dispatches]
  );

  const shortages = position.tripWarnings.filter((row) => row.kind === 'shortage');
  const loadingShortages = shortages.filter((row) => row.stage === 'loading');
  const offloadShortages = shortages.filter((row) => row.stage !== 'loading');
  const cleaningWarnings = position.cleaningWarnings || [];
  const redCount = loadingShortages.length + offloadShortages.length + cleaningWarnings.length;
  const trips = loadings.filter((row) => matches(row, query));
  const cleaningRows = cleanings.filter((row) => matches(row, query));
  const extractionRows = extractions.filter((row) => matches(row, query));
  const dispatchRows = dispatches.filter((row) => matches(row, query));
  const warningItems = [
    ...loadingShortages.map((row) => ({
      key: `load-${row.loading_uuid}`,
      text: `Loading shortage • ${row.route} • ${row.product} • ${row.loaded_by || 'unknown person'} • plate ${row.vehicle_plate || '—'} • loaded ${kg(row.kg_loaded)} kg, received ${kg(row.kg_offloaded)} kg, short ${kg(row.shortage_kg)} kg`,
    })),
    ...offloadShortages.map((row) => ({
      key: `off-${row.loading_uuid}`,
      text: `Offloading shortage • ${row.route} • ${row.product} • loaded by ${row.loaded_by || 'unknown'} • offloaded by ${row.offloaded_by || 'unknown'} • plate ${row.vehicle_plate || '—'} • loaded ${kg(row.kg_loaded)} kg, offloaded ${kg(row.kg_offloaded)} kg, short ${kg(row.shortage_kg)} kg`,
    })),
    ...cleaningWarnings.map((row) => ({
      key: `clean-${row.client_uuid}`,
      text: `Cleaning loss too high • ${row.hub} • ${row.product} • ${row.recorded_by || 'unknown person'} • lost ${kg(row.loss_kg)} kg (${Math.round(row.rate * 100)}% of the batch)`,
    })),
  ];
  const listKey = `${city}|${query}`;
  const warningPage = usePagedRows(warningItems, city);
  const wardHopPage = usePagedRows(position.wardRows, city);
  const finalHopPage = usePagedRows(position.hubRows || [], city);
  const finalPage = usePagedRows(position.finals, city);
  const tripPage = usePagedRows(trips, listKey);
  const cleaningPage = usePagedRows(cleaningRows, listKey);
  const extractionPage = usePagedRows(extractionRows, listKey);
  const dispatchPage = usePagedRows(dispatchRows, listKey);

  return (
    <div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 14 }}>
        {VIEWS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={view === item.id ? 'btn-sm-green' : 'refresh-btn'}
            onClick={() => setView(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>

      {redCount > 0 && (
        <div className="card" style={{ background: '#fee2e2', borderColor: '#fca5a5', color: '#991b1b' }}>
          <strong>{redCount} red warning{redCount === 1 ? '' : 's'}</strong>
          <p style={{ margin: '6px 0 8px', fontSize: 13 }}>
            A shortage on loading or offloading, or a cleaning loss above {Math.round(CLEANING_LOSS_LIMIT * 100)}%, stays red until it is corrected.
          </p>
          <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13 }}>
            {warningPage.pageRows.map((row) => (
              <li key={row.key}>{row.text}</li>
            ))}
          </ul>
          <ListPager state={warningPage} />
        </div>
      )}

      {view === 'position' && (
        <>
          <div className="card">
            <h3>Buying point to ward aggregation hub</h3>
            <p style={{ fontSize: 13, color: '#6b7280', marginBottom: 10 }}>
              Amber is produce that was bought and not loaded. Red is a shortage found at offloading.
            </p>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Ward</th><th>District</th><th>Product</th><th>Bought kg</th>
                    <th>Loaded kg</th><th>Left at buying point</th><th>In transit kg</th>
                    <th>Offloaded at ward hub</th><th>Shortage kg</th>
                  </tr>
                </thead>
                <tbody>
                  {wardHopPage.pageRows.map((row) => (
                    <tr key={`${row.city}-${row.ward}-${row.product}-a`} style={row.shortageToWardKg > 0 ? { background: '#fff1f2' } : undefined}>
                      <td><strong>{row.ward}</strong></td>
                      <td>{row.city || '—'}</td>
                      <td>{row.product}</td>
                      <td>{kg(row.boughtKg)}</td>
                      <td>{kg(row.loadedToWardKg)}</td>
                      <LeftCell value={row.leftAtCollectionKg} />
                      <td>{kg(row.inTransitToWardKg)}</td>
                      <td>{kg(row.offloadedAtWardKg)}</td>
                      <ShortCell value={row.shortageToWardKg} />
                    </tr>
                  ))}
                  {position.wardRows.length === 0 && <tr><td colSpan="9">No bought produce yet.</td></tr>}
                </tbody>
              </table>
            </div>
            <ListPager state={wardHopPage} />
          </div>

          <div className="card">
            <h3>Ward hub to final aggregation hub</h3>
            <p style={{ fontSize: 13, color: '#6b7280', marginBottom: 10 }}>
              Several wards can offload into the same ward hub. The kilograms here are that combined weight. Amber is combined stock that has not been loaded to a final hub.
            </p>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Ward hub</th><th>District</th><th>Product</th><th>Combined kg at hub</th>
                    <th>Loaded to final</th><th>Left at ward hub</th><th>In transit kg</th>
                    <th>Offloaded at final hub</th><th>Shortage kg</th>
                  </tr>
                </thead>
                <tbody>
                  {finalHopPage.pageRows.map((row) => (
                    <tr key={`${row.city}-${row.hubName}-${row.product}-b`} style={row.shortageToFinalKg > 0 ? { background: '#fff1f2' } : undefined}>
                      <td><strong>{row.hubName}</strong></td>
                      <td>{row.city || '—'}</td>
                      <td>{row.product}</td>
                      <td>{kg(row.receivedKg)}</td>
                      <td>{kg(row.loadedToFinalKg)}</td>
                      <LeftCell value={row.leftAtWardHubKg} />
                      <td>{kg(row.inTransitToFinalKg)}</td>
                      <td>{kg(row.offloadedAtFinalKg)}</td>
                      <ShortCell value={row.shortageToFinalKg} />
                    </tr>
                  ))}
                  {(position.hubRows || []).length === 0 && <tr><td colSpan="9">No ward hub has received an offload yet.</td></tr>}
                </tbody>
              </table>
            </div>
            <ListPager state={finalHopPage} />
          </div>

          <div className="card">
            <h3>Final hub: cleaning, processing, and what is still there</h3>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Final hub</th><th>Product</th><th>Received kg</th><th>Raw left kg</th>
                    <th>Stones kg</th><th>Chaff kg</th><th>Clean kg</th><th>Clean left</th>
                    <th>Oil L</th><th>Oil local</th><th>Oil external</th><th>Oil left</th>
                    <th>Seed kg</th><th>Seed local</th><th>Seed external</th><th>Seed left</th>
                    <th>Powder left</th><th>Meal left</th><th>Bales left</th><th>Bale kg left</th>
                  </tr>
                </thead>
                <tbody>
                  {finalPage.pageRows.map((row) => (
                    <tr key={`${row.city}-${row.product}`} style={row.shortageKg > 0 ? { background: '#fff1f2' } : undefined}>
                      <td><strong>{row.hubName}</strong></td>
                      <td>{row.product}</td>
                      <td>{kg(row.receivedKg)}</td>
                      <LeftCell value={row.rawLeftKg} />
                      <td>{kg(row.stonesKg)}</td>
                      <td>{kg(row.chaffKg)}</td>
                      <td>{kg(row.cleanKg)}</td>
                      <LeftCell value={row.cleanLeftKg} />
                      <td>{kg(row.oilLitres)}</td>
                      <td>{kg(row.oilLocal)}</td>
                      <td>{kg(row.oilExternal)}</td>
                      <LeftCell value={row.oilLeft} />
                      <td>{kg(row.seedKg)}</td>
                      <td>{kg(row.seedLocal)}</td>
                      <td>{kg(row.seedExternal)}</td>
                      <LeftCell value={row.seedLeft} />
                      <LeftCell value={row.powderLeft} />
                      <LeftCell value={row.mealLeft} />
                      <LeftCell value={row.baleLeft} />
                      <LeftCell value={row.baleKgLeft} />
                    </tr>
                  ))}
                  {position.finals.length === 0 && <tr><td colSpan="20">Nothing has reached a final hub yet.</td></tr>}
                </tbody>
              </table>
            </div>
            <ListPager state={finalPage} />
          </div>
        </>
      )}

      {view === 'trips' && (
        <div className="card">
          <h3>Every loading and its offload</h3>
          <div className="table-wrap">
            <table>
              <thead>
                  <tr>
                    <th>Date</th><th>Loaded by</th><th>Offloaded by</th><th>Plate</th><th>Route</th><th>Destination</th><th>Product</th><th>Ward</th>
                    <th>Loaded kg</th><th>Offloaded kg</th><th>Difference</th><th>Loaded at</th><th>Destination GPS</th><th>Status</th>
                  </tr>
              </thead>
              <tbody>
                {tripPage.pageRows.map((row) => {
                  const offload = offloadFor(row, offloads);
                  const loaded = Number(row.kg_loaded || 0);
                  const difference = offload ? loaded - offload.kg : 0;
                  const short = offload && difference > 0.009;
                  return (
                    <tr key={row.client_uuid || row.id} style={short ? { background: '#fee2e2' } : undefined}>
                      <td>{String(row.loaded_at || row.created_at || '').slice(0, 10)}</td>
                      <td>{row.recorded_by || '—'}</td>
                      <td>{offload?.by || '—'}</td>
                      <td><strong>{row.vehicle_plate}</strong></td>
                      <td>{routeLabel(row)}</td>
                      <td>{row.destination_hub || '—'}</td>
                      <td>{row.produce_name}</td>
                      <td>{row.from_ward || '—'}</td>
                      <td>{kg(loaded)}</td>
                      <td>{offload ? kg(offload.kg) : '—'}</td>
                      <ShortCell value={offload ? Math.max(0, difference) : 0} />
                      <td>{coordText(row.load_lat, row.load_lng)}</td>
                      <td>{offload ? coordText(offload.dest_lat, offload.dest_lng) : '—'}</td>
                      <td style={{ fontWeight: 800, color: short ? '#991b1b' : offload ? '#166534' : '#92400e' }}>
                        {short ? (row.to_level === 'final_hub' || row.from_level === 'ward_hub' ? 'Offload shortage' : 'Loading shortage') : offload ? 'Matched' : 'In transit'}
                      </td>
                    </tr>
                  );
                })}
                {trips.length === 0 && <tr><td colSpan="14">No loadings recorded.</td></tr>}
              </tbody>
            </table>
          </div>
          <ListPager state={tripPage} />
        </div>
      )}

      {view === 'cleaning' && (
        <div className="card">
          <h3>Cleaning losses</h3>
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>Date</th><th>Cleaned by</th><th>Hub</th><th>What was cleaned</th><th>Kilograms cleaned</th><th>Stones kg</th><th>Stones %</th><th>Chaff kg</th><th>Chaff %</th><th>Clean product</th><th>Clean product %</th></tr>
              </thead>
              <tbody>
                {cleaningPage.pageRows.map((row) => {
                  const tooHigh = cleaningLossTooHigh(row);
                  const share = cleaningShares([row]);
                  const pct = (value) => `${value.toFixed(2)}%`;
                  return (
                    <tr key={row.client_uuid || row.id} style={tooHigh ? { background: '#fee2e2' } : undefined}>
                      <td>{String(row.cleaned_at || row.created_at || '').slice(0, 10)}</td>
                      <td>{row.recorded_by || '—'}</td>
                      <td>{row.hub_name || row.city}</td>
                      <td>{row.produce_name}</td>
                      <td>{kg(row.kg_input)}</td>
                      <td>{kg(row.kg_stones)}</td>
                      <td style={tooHigh ? { color: '#991b1b', fontWeight: 800 } : undefined}>{pct(share.stonesPct)}</td>
                      <td>{kg(row.kg_chaff)}</td>
                      <td>{pct(share.chaffPct)}</td>
                      <td><strong>{kg(row.kg_clean)}</strong></td>
                      <td><strong>{pct(share.cleanPct)}</strong></td>
                    </tr>
                  );
                })}
                {cleaningRows.length === 0 && <tr><td colSpan="11">No cleaning batches yet.</td></tr>}
              </tbody>
            </table>
          </div>
          <ListPager state={cleaningPage} />
        </div>
      )}

      {view === 'processing' && (
        <div className="card">
          <h3>Processing</h3>
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>Date</th><th>Processed by</th><th>Hub</th><th>Crop</th><th>Kg in</th><th>Output</th><th>Seed or grain left kg</th></tr>
              </thead>
              <tbody>
                {extractionPage.pageRows.map((row) => {
                  const kind = row.output_item || '';
                  const extras = [
                    Number(row.cake_kg) > 0.009 ? `cake ${kg(row.cake_kg)} kg` : '',
                    Number(row.slug_kg) > 0.009 ? `slug ${kg(row.slug_kg)} kg` : '',
                    Number(row.farm_seed_kg) > 0.009 ? `farm seed ${kg(row.farm_seed_kg)} kg` : '',
                    Number(row.sort_black_kg) > 0.009 ? `black ${kg(row.sort_black_kg)} kg` : '',
                    Number(row.sort_white_kg) > 0.009 ? `white ${kg(row.sort_white_kg)} kg` : '',
                  ].filter(Boolean);
                  const output = `${kind === 'powder'
                    ? `${kg(row.oil_litres)} kg powder`
                    : kind === 'meal'
                      ? `${kg(row.oil_litres)} kg meal`
                      : kind === 'bale'
                        ? `${Number(row.bale_count || 0)} bales, ${kg(row.oil_litres)} kg`
                        : `${kg(row.oil_litres)} L`}${extras.length ? ` • ${extras.join(' • ')}` : ''}`;
                  return (
                  <tr key={row.client_uuid || row.id}>
                    <td>{String(row.processed_at || row.created_at || '').slice(0, 10)}</td>
                    <td>{row.recorded_by || '—'}</td>
                    <td>{row.hub_name || row.city}</td>
                    <td>{row.produce_name}</td>
                    <td>{kg(row.kg_input)}</td>
                    <td><strong>{output}</strong></td>
                    <td>{kind === 'bale' ? '—' : kg(row.seed_kg)}</td>
                  </tr>
                  );
                })}
                {extractionRows.length === 0 && <tr><td colSpan="7">No extraction batches yet.</td></tr>}
              </tbody>
            </table>
          </div>
          <ListPager state={extractionPage} />
        </div>
      )}

      {view === 'dispatch' && (
        <div className="card">
          <h3>Dispatch</h3>
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>Date</th><th>Dispatched by</th><th>Crop</th><th>Item</th><th>Channel</th><th>Quantity</th><th>Going to</th><th>Company</th><th>Plate</th></tr>
              </thead>
              <tbody>
                {dispatchPage.pageRows.map((row) => {
                  const gone = splitDestination(row.destination);
                  return (
                  <tr key={row.client_uuid || row.id}>
                    <td>{String(row.dispatched_at || row.created_at || '').slice(0, 10)}</td>
                    <td>{row.recorded_by || '—'}</td>
                    <td>{row.produce_name}</td>
                    <td>{dispatchItemLabel(row.item)}</td>
                    <td>{channelLabel(row.channel)}</td>
                    <td><strong>{kg(row.quantity)} {row.unit || ''}</strong></td>
                    <td>{gone.place || '—'}</td>
                    <td>{gone.party || '—'}</td>
                    <td>{row.vehicle_plate || '—'}</td>
                  </tr>
                  );
                })}
                {dispatchRows.length === 0 && <tr><td colSpan="9">No dispatches yet.</td></tr>}
              </tbody>
            </table>
          </div>
          <ListPager state={dispatchPage} />
        </div>
      )}
    </div>
  );
}
