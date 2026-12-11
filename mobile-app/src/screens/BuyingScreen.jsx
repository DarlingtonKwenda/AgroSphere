import { useState } from 'react';
import { History, Printer } from 'lucide-react';
import { db } from '../db';
import { makeUuid, buildBagCode, buyingTimeFor, calendarDay, floatAccount, mergeFarmerPurchases, purchasesOnDay, timeLabel } from '../utils';
import { hubBuyingDistrict, isFinalHubName } from '../aggregation';
import FarmerCodeField from '../components/FarmerCodeField';
import MobilePager, { pageOf } from '../components/MobilePager';

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatStickerDate(iso) {
  const d = iso ? new Date(iso) : new Date();
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}.${mm}.${yyyy}`;
}

function money(value) {
  return `$${Number(value || 0).toFixed(2)}`;
}

function formatMass(kg) {
  const n = Number(kg);
  if (!Number.isFinite(n)) return '';
  const text = Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100);
  return `${text} kg`;
}

function stickerRows(labels) {
  const dateText = formatStickerDate(labels.purchasedAt);
  return (labels.bags || []).map((b) => ({
    product: String(labels.product || '').toUpperCase(),
    farmerId: labels.farmerCode || '',
    mass: formatMass(b.weight_kg),
    bagNumber: `${b.bag_number} of ${labels.bags.length}`,
    date: dateText,
    bagCode: b.bag_code,
  }));
}


function printBagStickers(labels) {
  const rows = stickerRows(labels);
  if (!rows.length) return;

  const stickerHeightMm = 50;
  const gapMm = 2;
  const pageWidthMm = 100;
  const pageHeightMm = rows.length * stickerHeightMm + Math.max(0, rows.length - 1) * gapMm;

  const stickers = rows
    .map((row) => {
      const cells = [
        ['PRODUCT', row.product],
        ['FARMER CODE', row.farmerId],
        ['MASS', row.mass],
        ['BAG NO', row.bagNumber],
        ['DATE', row.date],
      ]
        .map(
          ([label, value]) => `
            <div class="line">
              <div class="label">${escapeHtml(label)}</div>
              <div class="value">${escapeHtml(value)}</div>
            </div>`
        )
        .join('');

      return `<section class="sticker">${cells}</section>`;
    })
    .join('');

  const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Bag stickers</title>

  <style>
    @page {
      size: ${pageWidthMm}mm ${pageHeightMm}mm;
      margin: 0;
    }

    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }

    html, body {
      margin: 0;
      padding: 0;
      background: white;
      width: ${pageWidthMm}mm;
    }

    .sticker {
      width: ${pageWidthMm}mm;
      height: ${stickerHeightMm}mm;
      display: flex;
      flex-direction: column;
      border: 2.5px solid #1b7a32;
      border-radius: 4mm;
      overflow: hidden;
      background: #ffffff;
      color: #1b7a32;
      font-family: Arial, Helvetica, sans-serif;
      break-inside: avoid;
      page-break-inside: avoid;
    }

    .sticker + .sticker {
      margin-top: ${gapMm}mm;
    }

    .line {
      flex: 1;
      display: flex;
      align-items: stretch;
      border-bottom: 1px solid #1b7a32;
      min-height: 0;
    }

    .line:last-child {
      border-bottom: none;
    }

    .label {
      width: 34mm;
      background: #1b7a32;
      color: #ffffff;
      -webkit-text-fill-color: #ffffff;
      display: flex;
      align-items: center;
      padding: 0 2mm;
      font-weight: 800;
      font-size: 8pt;
    }

    .value {
      flex: 1;
      background: #ffffff;
      color: #1b7a32;
      -webkit-text-fill-color: #1b7a32;
      display: flex;
      align-items: center;
      padding: 0 2mm;
      font-weight: 800;
      font-size: 11pt;
      line-height: 1.1;
    }
  </style>
</head>

<body>
  ${stickers}
</body>
</html>`;

  const frame = document.createElement('iframe');

  frame.setAttribute('aria-hidden', 'true');
  frame.style.position = 'fixed';
  frame.style.left = '0';
  frame.style.top = '0';
  frame.style.width = `${pageWidthMm}mm`;
  frame.style.height = `${pageHeightMm}mm`;
  frame.style.border = '0';
  frame.style.opacity = '1';
  frame.style.zIndex = '-1';

  const cleanup = () => {
    if (frame.parentNode) frame.parentNode.removeChild(frame);
  };

  frame.onload = () => {
    const win = frame.contentWindow;
    if (!win) return;
    win.onafterprint = cleanup;
    setTimeout(() => {
      win.focus();
      win.print();
      setTimeout(cleanup, 60000);
    }, 400);
  };

  document.body.appendChild(frame);
  frame.srcdoc = html;
}

function BagSticker({ row }) {
  const cells = [
    ['PRODUCT', row.product],
    ['FARMER CODE', row.farmerId],
    ['MASS', row.mass],
    ['BAG NO', row.bagNumber],
    ['DATE', row.date],
  ];
  return (
    <div style={{ border: '3px solid #1b7a32', borderRadius: 12, overflow: 'hidden', background: '#ffffff', color: '#1b7a32' }}>
      {cells.map(([label, value], index) => (
        <div key={label} style={{ display: 'flex', alignItems: 'stretch', borderBottom: index === cells.length - 1 ? 'none' : '1px solid #1b7a32', minHeight: 32 }}>
          <div style={{ width: 112, flexShrink: 0, background: '#1b7a32', color: '#ffffff', WebkitTextFillColor: '#ffffff', fontWeight: 800, fontSize: 11, display: 'flex', alignItems: 'center', padding: '4px 8px' }}>
            {label}
          </div>
          <div style={{ flex: 1, background: '#ffffff', color: '#1b7a32', WebkitTextFillColor: '#1b7a32', fontWeight: 800, fontSize: 15, display: 'flex', alignItems: 'center', padding: '4px 8px' }}>
            {value}
          </div>
        </div>
      ))}
    </div>
  );
}

export default function BuyingScreen({ agent, farmers, products, purchases = [], stockPurchases = [], buyerFloats = [], onSaved }) {
  const [viewMode, setViewMode] = useState('form');
  const [histPage, setHistPage] = useState(1);
  const [farmerCode, setFarmerCode] = useState('');
  const [pickedFarmer, setPickedFarmer] = useState(null);
  const [selectedProd, setSelectedProd] = useState(products[0]?.name || '');
  const [pricePerKg, setPricePerKg] = useState(products[0]?.price_per_kg ?? '');
  const [bagWeight, setBagWeight] = useState('');
  const [bags, setBags] = useState([]);
  const [savedLabels, setSavedLabels] = useState(null);

  const selectedFarmer = farmers.find((f) => f.farmer_code === farmerCode)
    || (pickedFarmer && pickedFarmer.farmer_code === farmerCode ? pickedFarmer : null);
  const farmerNameOf = (row) => {
    const joined = `${row?.first_name || ''} ${row?.surname || ''}`.trim();
    const saved = String(row?.farmer_name || '').trim();
    if (joined) return joined;
    if (saved && saved !== row?.farmer_code) return saved;
    return '';
  };
  const namesByCode = new Map();
  for (const farmer of farmers) {
    const named = farmerNameOf(farmer);
    if (farmer.farmer_code && named) namesByCode.set(farmer.farmer_code, named);
  }
  for (const row of [...stockPurchases, ...purchases]) {
    const named = farmerNameOf(row);
    if (row.farmer_code && named) namesByCode.set(row.farmer_code, named);
  }
  const farmerDisplay = (row) => farmerNameOf(row) || namesByCode.get(row.farmer_code) || row.farmer_code || 'Farmer';
  const farmerWard = selectedFarmer?.ward || '';
  const today = calendarDay(new Date());
  const farmerHistory = mergeFarmerPurchases(purchases, stockPurchases);
  const earlierPurchases = (row) => farmerHistory
    .filter((item) => item.farmer_code === row.farmer_code && item.client_uuid !== row.client_uuid)
    .sort((a, b) => String(b.purchased_at || b.created_at || '').localeCompare(String(a.purchased_at || a.created_at || '')));
  const who = agent.full_name || agent.username || '';
  const buyingDistrict = isFinalHubName(agent.city) ? hubBuyingDistrict(agent.city) : '';
  const openFloat = (buyerFloats || []).find((float) => {
    if (float.status !== 'open') return false;
    if (float.city && float.city !== agent.city) return false;
    if (!float.issued_to) return true;
    const holder = String(float.issued_to).trim().toLowerCase();
    const name = String(who).trim().toLowerCase();
    const signIn = String(agent.username || '').trim().toLowerCase();
    return holder === name || holder === signIn;
  });
  const cash = floatAccount(openFloat, farmerHistory);
  const buyingTime = buyingTimeFor(farmerHistory, farmerCode, today);
  const purchaseOfDay = purchasesOnDay(farmerHistory, farmerCode, today) + 1;

  const bagCodeFor = (bagNumber) => buildBagCode({
    city: agent.city,
    ward: farmerWard,
    farmerCode: farmerCode || 'F000',
    bagNumber,
    purchaseOfDay,
  });

  const handleProductChange = (name) => {
    setSelectedProd(name);
    const found = products.find((p) => p.name === name);
    setPricePerKg(found ? found.price_per_kg : '');
  };

  const addBag = () => {
    const w = Number(bagWeight);
    if (!w || w <= 0) {
      alert('Enter a valid bag weight in kg.');
      return;
    }
    setBags((prev) => [...prev, w]);
    setBagWeight('');
  };

  const removeBag = (index) => {
    setBags((prev) => prev.filter((_, i) => i !== index));
  };

  const totalWeight = bags.reduce((sum, w) => sum + w, 0);
  const totalPayment = (totalWeight * Number(pricePerKg || 0)).toFixed(2);

  const historyTotalUsd = purchases.reduce((s, p) => s + Number(p.total_payment || 0), 0);
  const historyTotalKg = purchases.reduce((s, p) => s + Number(p.weight_kg || 0), 0);

  const handleSave = async (e) => {
    e.preventDefault();
    let finalBags = bags;
    if (finalBags.length === 0 && Number(bagWeight) > 0) {
      finalBags = [Number(bagWeight)];
    }

    const finalWeight = finalBags.reduce((sum, w) => sum + w, 0);
    if (!farmerCode || !selectedProd || finalWeight <= 0 || !pricePerKg) {
      alert('Select Farmer, Product, and add at least 1 weighed bag.');
      return;
    }
    if (buyingDistrict && String(selectedFarmer?.city || '').trim().toLowerCase() !== buyingDistrict.toLowerCase()) {
      alert(`Only farmers from ${buyingDistrict} can sell at ${agent.city}.`);
      return;
    }

    const purchaseUuid = makeUuid();
    const purchasedAt = new Date().toISOString();
    const bagsDetail = finalBags.map((w, idx) => {
      const bagNum = idx + 1;
      return {
        client_uuid: makeUuid(),
        bag_number: bagNum,
        bag_code: bagCodeFor(bagNum),
        weight_kg: w,
        recorded_by: who,
      };
    });

    const finalPay = Number((finalWeight * Number(pricePerKg)).toFixed(2));
    await db.purchases.add({
      client_uuid: purchaseUuid,
      lot_code: bagCodeFor(1).slice(0, -3),
      buying_time: buyingTime,
      recorded_by: who,
      farmer_code: farmerCode,
      farmer_name: selectedFarmer ? `${selectedFarmer.first_name || ''} ${selectedFarmer.surname || ''}`.trim() : farmerCode,
      city: agent.city,
      produce_name: selectedProd,
      weight_kg: Number(finalWeight.toFixed(2)),
      price_per_kg: Number(pricePerKg),
      total_payment: finalPay,
      bags_detail: bagsDetail,
      purchased_at: purchasedAt,
      syncStatus: 'pending',
    });

    setSavedLabels({
      farmerCode,
      farmerName: selectedFarmer ? `${selectedFarmer.first_name} ${selectedFarmer.surname}` : farmerCode,
      product: selectedProd,
      totalWeight: finalWeight,
      totalPay: finalPay,
      purchasedAt,
      buyingTime,
      bags: bagsDetail,
    });
    setBags([]);
    setBagWeight('');
    onSaved(`Saved ${finalBags.length} tagged bag(s) = $${finalPay.toFixed(2)}!`);
  };

  if (viewMode === 'history') {
    const pageRows = pageOf(purchases, histPage);
    return (
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <h2 className="page-title" style={{ marginBottom: 0 }}>Buying History</h2>
          <button
            type="button"
            onClick={() => setViewMode('form')}
            style={{ border: '1px solid #245c3c', background: '#ecfdf5', color: '#14452b', padding: '7px 12px', borderRadius: 999, fontSize: 12, fontWeight: 700, cursor: 'pointer' }}
          >
            + Record Purchase
          </button>
        </div>

        <div className="total-banner" style={{ marginTop: 0 }}>
          <div style={{ fontSize: 13 }}>7-Day Summary ({purchases.length} Purchases • {historyTotalKg.toFixed(1)} kg)</div>
          <div style={{ fontSize: 22, marginTop: 4 }}>Total Spent: ${historyTotalUsd.toFixed(2)}</div>
        </div>

        <p style={{ fontSize: 12, color: '#6b7280', marginBottom: 10 }}>
          Read-only record of your recent purchases (cannot be edited).
        </p>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {pageRows.map((p, idx) => (
            <div key={p.client_uuid || p.id || idx} style={{ background: 'white', borderRadius: 12, padding: 14, border: '1px solid #e5e7eb' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div style={{ fontSize: 11, color: '#6b7280' }}>Farmer</div>
                  <strong style={{ fontSize: 15 }}>{farmerDisplay(p)}</strong>
                </div>
                <span style={{ fontSize: 11, fontWeight: 700, padding: '3px 8px', borderRadius: 999, background: p.syncStatus === 'pending' ? '#fef3c7' : '#d1fae5', color: p.syncStatus === 'pending' ? '#92400e' : '#065f46' }}>
                  {p.syncStatus === 'pending' ? '⏳ Pending' : '✅ Synced'}
                </span>
              </div>
              <div style={{ fontSize: 12, color: '#6b7280', marginTop: 2 }}>{p.farmer_code}</div>
              <div style={{ fontSize: 13, color: '#374151', marginTop: 6 }}>
                Bought <strong>{p.produce_name}</strong> • <strong>{Number(p.weight_kg).toFixed(1)} kg</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 6, fontSize: 13, color: '#374151' }}>
                <span>Paid <strong style={{ color: '#14452b' }}>${Number(p.total_payment).toFixed(2)}</strong></span>
                <span>Bought by <strong>{p.recorded_by || '—'}</strong></span>
              </div>
              <div style={{ marginTop: 6, fontSize: 12, color: '#6b7280' }}>
                {String(p.purchased_at || p.created_at || '').slice(0, 10)}{p.buying_time ? ` • ${timeLabel(p.buying_time)}` : ''}
              </div>
              {(() => {
                const earlier = earlierPurchases(p);
                const earlierKg = earlier.reduce((sum, item) => sum + Number(item.weight_kg || 0), 0);
                const earlierUsd = earlier.reduce((sum, item) => sum + Number(item.total_payment || 0), 0);
                return (
                  <div style={{ marginTop: 8, background: '#f8faf9', borderRadius: 8, padding: 8 }}>
                    <strong style={{ fontSize: 12, color: '#14452b' }}>Farmer history</strong>
                    <div style={{ fontSize: 12, color: '#374151', marginTop: 2 }}>
                      {earlier.length === 0
                        ? 'No earlier purchases for this farmer.'
                        : `${earlier.length} earlier purchase${earlier.length === 1 ? '' : 's'} • ${earlierKg.toFixed(1)} kg • $${earlierUsd.toFixed(2)}`}
                    </div>
                    {earlier.slice(0, 4).map((item) => (
                      <div key={item.client_uuid || `${item.purchased_at}-${item.produce_name}`} style={{ fontSize: 12, color: '#374151', marginTop: 4 }}>
                        {String(item.purchased_at || item.created_at || '').slice(0, 10)} • {item.produce_name} • {Number(item.weight_kg || 0).toFixed(1)} kg • ${Number(item.total_payment || 0).toFixed(2)}
                      </div>
                    ))}
                  </div>
                );
              })()}
            </div>
          ))}
          {purchases.length === 0 && <p style={{ color: '#6b7280', fontSize: 13 }}>No purchases recorded in the last 7 days.</p>}
        </div>

        <MobilePager page={histPage} total={purchases.length} onChange={setHistPage} />
      </div>
    );
  }

  if (savedLabels) {
    const rows = stickerRows(savedLabels);
    const preview = rows.slice(0, 3);
    return (
      <div>
        <h2 className="page-title">Bag stickers ready</h2>
        <div className="success-card" style={{ textAlign: 'left' }}>
          <h3 style={{ textAlign: 'center' }}>Purchase saved</h3>
          <p style={{ fontSize: 14, color: '#374151', marginBottom: 10, textAlign: 'center' }}>
            <strong>{savedLabels.farmerName}</strong> ({savedLabels.farmerCode}) • {savedLabels.product} •{' '}
            <strong>{savedLabels.totalWeight.toFixed(1)} kg</strong> (${savedLabels.totalPay.toFixed(2)})
            {savedLabels.buyingTime > 1 ? ` • ${timeLabel(savedLabels.buyingTime)} buying` : ''}
          </p>
          <p style={{ fontSize: 12, fontWeight: 700, color: '#14452b', marginBottom: 8 }}>
            {rows.length} sticker{rows.length === 1 ? '' : 's'} — one for each bag
          </p>
          {rows.length > preview.length && (
            <p style={{ fontSize: 12, color: '#4b5563', marginTop: -4, marginBottom: 8 }}>
              These {preview.length} show how the sticker looks. Print sends all {rows.length}.
            </p>
          )}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 16 }}>
            {preview.map((row) => (
              <div key={row.bagCode}>
                <BagSticker row={row} />
                <div style={{ fontSize: 10, color: '#6b7280', marginTop: 3, fontFamily: 'monospace' }}>{row.bagCode}</div>
              </div>
            ))}
          </div>
          <button type="button" className="btn-primary" onClick={() => printBagStickers(savedLabels)} style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
            <Printer size={18} /> Print stickers ({rows.length})
          </button>
          <button type="button" className="btn-primary" style={{ background: '#6b7280' }} onClick={() => setSavedLabels(null)}>Record Next Purchase</button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSave}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
        <h2 className="page-title" style={{ marginBottom: 0 }}>{isFinalHubName(agent.city) ? `Buying at ${agent.city}` : 'Record Purchase'}</h2>
        <button
          type="button"
          onClick={() => { setHistPage(1); setViewMode('history'); }}
          style={{ display: 'inline-flex', alignItems: 'center', gap: 5, border: '1px solid #1d63b8', background: '#eff6ff', color: '#1d63b8', padding: '7px 12px', borderRadius: 999, fontSize: 12, fontWeight: 700, cursor: 'pointer' }}
        >
          <History size={14} /> History ({purchases.length})
        </button>
      </div>
      {isFinalHubName(agent.city) && (
        <p style={{ fontSize: 13, color: '#374151', marginTop: 0 }}>
          {buyingDistrict
            ? `Only farmers from ${buyingDistrict} can sell at ${agent.city}. The kilograms stay at this hub.`
            : `Buying at ${agent.city} is only for farmers from that hub's district.`}
        </p>
      )}

      {cash && (
        <div style={{ background: cash.overspend > 0.009 ? '#fef2f2' : '#fffbeb', border: `1px solid ${cash.overspend > 0.009 ? '#fecaca' : '#fcd34d'}`, borderRadius: 12, padding: 12, marginBottom: 12 }}>
          <div style={{ fontSize: 12, fontWeight: 800, color: '#92400e' }}>BUYING CASH FROM HQ</div>
          <div style={{ fontSize: 14, marginTop: 4 }}>
            {openFloat?.issued_to ? `${openFloat.issued_to} • ${openFloat.city || agent.city}` : 'Issued for this district'}
          </div>
          <div style={{ fontSize: 14, marginTop: 4 }}>Issued {money(cash.issued)} • Spent {money(cash.spent)}</div>
          <div style={{ fontSize: 18, fontWeight: 800, marginTop: 2, color: cash.due > 0.009 ? '#92400e' : '#166534' }}>
            Bring back {money(cash.due)}
          </div>
          {cash.overspend > 0.009 && (
            <p style={{ fontSize: 12, color: '#991b1b', fontWeight: 700, marginTop: 4 }}>
              Spending is {money(cash.overspend)} above the cash HQ issued.
            </p>
          )}
        </div>
      )}
      <FarmerCodeField
        farmers={farmers}
        city={agent.city}
        value={farmerCode}
        remoteSearch={Boolean(buyingDistrict)}
        district={buyingDistrict}
        onChange={(code, farmer) => {
          setFarmerCode(code);
          setPickedFarmer(farmer || null);
        }}
      />
      {farmerCode && (
        <p style={{ fontSize: 13, fontWeight: 700, color: buyingTime > 1 ? '#92400e' : '#065f46', marginTop: -6, marginBottom: 12 }}>
          {timeLabel(buyingTime)} buying for this farmer. Bags in this purchase start at 1.
        </p>
      )}
      <div className="form-group">
        <label>Company Product (Set by HQ)</label>
        <select className="form-select" value={selectedProd} onChange={(e) => handleProductChange(e.target.value)}>
          <option value="">-- Select Product --</option>
          {products.map((p) => (
            <option key={p.id} value={p.name}>{p.name} (${Number(p.price_per_kg).toFixed(2)} / kg)</option>
          ))}
        </select>
      </div>
      <div className="form-group"><label>HQ Official Price per kg ($)</label><input className="form-input" value={pricePerKg} disabled /></div>

      <div className="form-group">
        <label>Weigh bag {bags.length + 1} (kg)</label>
        <div style={{ display: 'flex', gap: 8 }}>
          <input
            className="form-input"
            type="number"
            step="0.01"
            placeholder="e.g. 20"
            value={bagWeight}
            onChange={(e) => setBagWeight(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                addBag();
              }
            }}
          />
          <button type="button" className="btn-blue" style={{ width: 'auto', marginBottom: 0, padding: '0 16px', whiteSpace: 'nowrap' }} onClick={addBag}>+ Add Bag</button>
        </div>
      </div>

      {bags.length > 0 && (
        <div style={{ background: '#ffffff', border: '1px solid #e5e7eb', borderRadius: 12, padding: 12, marginBottom: 12, maxHeight: 190, overflowY: 'auto' }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: '#4b5563', marginBottom: 8 }}>WEIGHED BAGS &amp; AUTO CODES ({bags.length})</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {bags.map((w, idx) => {
              const code = bagCodeFor(idx + 1);
              return (
                <div key={idx} style={{ background: '#ecfdf5', border: '1px solid #a7f3d0', color: '#14452b', padding: '6px 10px', borderRadius: 8, fontSize: 12, fontWeight: 600, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <span style={{ fontFamily: 'monospace', fontWeight: 800 }}>{code}</span>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <strong>{w} kg</strong>
                    <button type="button" onClick={() => removeBag(idx)} style={{ border: 'none', background: 'none', color: '#dc2626', fontWeight: 800, cursor: 'pointer', fontSize: 15 }}>×</button>
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="total-banner">
        <div>{bags.length} Bag(s) • {totalWeight.toFixed(2)} kg</div>
        <div style={{ fontSize: 22, marginTop: 4 }}>Total Payment: ${totalPayment}</div>
      </div>
      {cash && Number(totalPayment) > cash.due + 0.009 && (
        <p style={{ fontSize: 13, fontWeight: 800, color: '#991b1b', marginTop: -6 }}>
          This purchase is more than the {money(cash.due)} still to bring back.
        </p>
      )}

      <button type="submit" className="btn-primary">Confirm &amp; Generate Bag Codes</button>
    </form>
  );
}