import { useEffect, useState } from 'react';
import { db } from '../db';
import { makeUuid, buildBagCode, buyingTimeFor, calendarDay, mergeFarmerPurchases, purchasesOnDay, timeLabel } from '../utils';
import { hubBuyingDistrict, isFinalHubName } from '../aggregation';
import FarmerCodeField from '../components/FarmerCodeField';
import MobilePager, { pageOf } from '../components/MobilePager';

export default function BuyingScreen({ agent, farmers, products, purchases = [], stockPurchases = [], company = '', onSaved, openHistory = false }) {
  const [viewMode, setViewMode] = useState(openHistory ? 'history' : 'form');
  const [histPage, setHistPage] = useState(1);
  const [farmerCode, setFarmerCode] = useState('');
  const [pickedFarmer, setPickedFarmer] = useState(null);
  const [selectedProd, setSelectedProd] = useState(products[0]?.name || '');
  const [pricePerKg, setPricePerKg] = useState(products[0]?.price_per_kg ?? '');
  const [bagWeight, setBagWeight] = useState('');
  const [bags, setBags] = useState([]);
  const [savedLabels, setSavedLabels] = useState(null);

  useEffect(() => {
    const first = products[0];
    setSelectedProd(first?.name || '');
    setPricePerKg(first?.price_per_kg ?? '');
  }, [products, company]);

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
    if (!company) {
      alert('Choose the company on the home screen before buying.');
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
      company,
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
    onSaved(`Purchase saved. $${finalPay.toFixed(2)}.`);
  };

  if (viewMode === 'history') {
    const pageRows = pageOf(purchases, histPage);
    return (
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <h2 className="page-title" style={{ marginBottom: 0 }}>Buying history</h2>
          <button
            type="button"
            onClick={() => setViewMode('form')}
            style={{ border: '1px solid #6e7330', background: '#f7f8f2', color: '#14110e', padding: '7px 12px', borderRadius: 0, fontSize: 12, fontWeight: 700, cursor: 'pointer' }}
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
            <div key={p.client_uuid || p.id || idx} style={{ background: 'white', borderRadius: 0, padding: 14, border: '1px solid #e5e7eb' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div style={{ fontSize: 11, color: '#6b7280' }}>Farmer</div>
                  <strong style={{ fontSize: 15 }}>{farmerDisplay(p)}</strong>
                </div>
                <span style={{ fontSize: 11, fontWeight: 700, padding: '3px 8px', borderRadius: 0, background: p.syncStatus === 'pending' ? '#fef3c7' : '#e8ead4', color: p.syncStatus === 'pending' ? '#92400e' : '#3e4216' }}>
                  {p.syncStatus === 'pending' ? '⏳ Pending' : '✅ Synced'}
                </span>
              </div>
              <div style={{ fontSize: 12, color: '#6b7280', marginTop: 2 }}>{p.farmer_code}</div>
              <div style={{ fontSize: 13, color: '#374151', marginTop: 6 }}>
                Bought <strong>{p.produce_name}</strong> • <strong>{Number(p.weight_kg).toFixed(1)} kg</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 6, fontSize: 13, color: '#374151' }}>
                <span>Paid <strong style={{ color: '#14110e' }}>${Number(p.total_payment).toFixed(2)}</strong></span>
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
                  <div style={{ marginTop: 8, background: '#f7f8f2', borderRadius: 8, padding: 8 }}>
                    <strong style={{ fontSize: 12, color: '#14110e' }}>Farmer history</strong>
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
    return (
      <div>
        <h2 className="page-title">Record a purchase</h2>
        <div className="success-card">
          <h3>Purchase saved</h3>
          <p style={{ color: '#374151', fontSize: 15 }}>
            <strong>{savedLabels.farmerName}</strong> ({savedLabels.farmerCode})
          </p>
          <p style={{ color: '#374151', fontSize: 15 }}>
            {savedLabels.product} • <strong>{savedLabels.totalWeight.toFixed(1)} kg</strong> • ${savedLabels.totalPay.toFixed(2)}
          </p>
          <button type="button" className="btn-primary" onClick={() => setSavedLabels(null)}>Record next purchase</button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSave}>
      <h2 className="page-title">{isFinalHubName(agent.city) ? `Buying at ${agent.city}` : 'Record a purchase'}</h2>
      <p className="code-hint">Buying for {company}. Only farmers registered with {company} are listed, and only {company} products.</p>
      {isFinalHubName(agent.city) && (
        <p style={{ fontSize: 13, color: '#374151', marginTop: 0 }}>
          {buyingDistrict
            ? `Only farmers from ${buyingDistrict} can sell at ${agent.city}. The kilograms stay at this hub.`
            : `Buying at ${agent.city} is only for farmers from that hub's district.`}
        </p>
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
        <p style={{ fontSize: 13, fontWeight: 700, color: buyingTime > 1 ? '#92400e' : '#3e4216', marginTop: -6, marginBottom: 12 }}>
          {timeLabel(buyingTime)} buying for this farmer. Bags in this purchase start at 1.
        </p>
      )}
      <div className="form-group">
        <label>{company} product</label>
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
        <div style={{ background: '#ffffff', border: '1px solid #e5e7eb', borderRadius: 0, padding: 12, marginBottom: 12, maxHeight: 190, overflowY: 'auto' }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: '#4b5563', marginBottom: 8 }}>WEIGHED BAGS &amp; AUTO CODES ({bags.length})</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {bags.map((w, idx) => {
              const code = bagCodeFor(idx + 1);
              return (
                <div key={idx} style={{ background: '#f7f8f2', border: '1px solid #b06820', color: '#14110e', padding: '6px 10px', borderRadius: 8, fontSize: 12, fontWeight: 600, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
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

      <button type="submit" className="btn-primary">Save purchase</button>
    </form>
  );
}