import { useEffect, useRef, useState } from 'react';
import { db } from '../db';
import { API_URL } from '../sync';
import { makeUuid } from '../utils';
import FarmerCodeField from '../components/FarmerCodeField';
import MobilePager, { pageOf } from '../components/MobilePager';

const EARTH_R = 6371000;

function distanceMeters(a, b) {
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_R * Math.asin(Math.sqrt(h));
}

function calcAreaHectares(pts) {
  if (!Array.isArray(pts) || pts.length < 3) return 0;
  const lat0 = (pts[0].lat * Math.PI) / 180;
  const lng0 = (pts[0].lng * Math.PI) / 180;
  const xy = pts.map((p) => ({
    x: (((p.lng * Math.PI) / 180) - lng0) * Math.cos(lat0) * EARTH_R,
    y: (((p.lat * Math.PI) / 180) - lat0) * EARTH_R,
  }));
  let sum = 0;
  for (let i = 0; i < xy.length; i++) {
    const j = (i + 1) % xy.length;
    sum += xy[i].x * xy[j].y - xy[j].x * xy[i].y;
  }
  return Math.abs(sum) / 2 / 10000;
}

function calcPerimeterMeters(pts, closed) {
  if (!Array.isArray(pts) || pts.length < 2) return 0;
  let total = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    total += distanceMeters(pts[i], pts[i + 1]);
  }
  if (closed && pts.length > 2) {
    total += distanceMeters(pts[pts.length - 1], pts[0]);
  }
  return total;
}

function parseCoords(raw) {
  try {
    if (!raw) return [];
    return typeof raw === 'string' ? JSON.parse(raw) : raw;
  } catch {
    return [];
  }
}

export default function MappingScreen({ agent, farmers, onSaved, openHistory = false }) {
  const [viewMode, setViewMode] = useState(openHistory ? 'history' : 'form');
  const [historyList, setHistoryList] = useState([]);
  const [histPage, setHistPage] = useState(1);

  const [farmerCode, setFarmerCode] = useState('');
  const [points, setPoints] = useState([]);
  const [livePos, setLivePos] = useState(null);
  const [accuracy, setAccuracy] = useState(null);
  const [lastTick, setLastTick] = useState('');
  const [walking, setWalking] = useState(false);
  const [locating, setLocating] = useState(false);
  const [closed, setClosed] = useState(false);
  const [gpsWarning, setGpsWarning] = useState('');
  const [statusMsg, setStatusMsg] = useState('Stand at your starting point and tap Start Walk.');

  const watchIdRef = useRef(null);
  const maxDistFromStartRef = useRef(0);
  const demoTimerRef = useRef(null);
  const wakeLockRef = useRef(null);

  const loadHistory = async () => {
    const localRows = await db.mappings.where('city').equals(agent.city).toArray();
    let merged = [...localRows.reverse()];

    if (navigator.onLine) {
      try {
        const res = await fetch(`${API_URL}/api/dashboard?city=${encodeURIComponent(agent.city)}`);
        if (res.ok) {
          const json = await res.json();
          const remote = json.mappings || [];
          await db.meta.put({ key: `mappings_${agent.city}`, value: remote });
          for (const r of remote) {
            if (!merged.some((x) => x.client_uuid === r.client_uuid)) merged.push(r);
          }
        }
      } catch {
        // fallback
      }
    } else {
      const cached = await db.meta.get(`mappings_${agent.city}`);
      for (const r of cached?.value || []) {
        if (!merged.some((x) => x.client_uuid === r.client_uuid)) merged.push(r);
      }
    }
    setHistoryList(merged);
  };

  useEffect(() => {
    loadHistory();
    return () => stopGps();
  }, [agent.city]);

  const stopGps = () => {
    if (watchIdRef.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    if (demoTimerRef.current) {
      clearInterval(demoTimerRef.current);
      demoTimerRef.current = null;
    }
    if (wakeLockRef.current) {
      wakeLockRef.current.release().catch(() => {});
      wakeLockRef.current = null;
    }
    setWalking(false);
  };

  const processNewCoord = (coord, acc = null, isSim = false) => {
    setLivePos(coord);
    if (acc !== null) setAccuracy(Math.round(acc));
    setLastTick(new Date().toLocaleTimeString());

    if (!isSim && acc !== null && acc > 25) {
      setGpsWarning(
        `⚠️ Low GPS accuracy (±${Math.round(acc)}m — Wi-Fi/Laptop mode). Walk outdoors with a phone for real GPS, or tap Simulate Irregular Walk below.`
      );
    } else {
      setGpsWarning('');
    }

    setPoints((prev) => {
      if (prev.length === 0) {
        maxDistFromStartRef.current = 0;
        setStatusMsg('Starting point locked! Walk along the boundary — drawing live...');
        return [coord];
      }

      const start = prev[0];
      const last = prev[prev.length - 1];
      const distFromLast = distanceMeters(last, coord);
      const distFromStart = distanceMeters(start, coord);

      if (distFromStart > maxDistFromStartRef.current) {
        maxDistFromStartRef.current = distFromStart;
      }

      if (prev.length >= 4 && maxDistFromStartRef.current >= 10 && distFromStart <= 5) {
        stopGps();
        setClosed(true);
        setStatusMsg('✅ Returned to Starting Point! Shape automatically closed.');
        return prev;
      }

      if (distFromLast >= 2) {
        setStatusMsg(`Drawing live... ${prev.length + 1} pts (${Math.round(distFromStart)}m from start)`);
        return [...prev, coord];
      }

      return prev;
    });
  };

  const onGpsFix = (pos) => {
    processNewCoord(
      { lat: Number(pos.coords.latitude.toFixed(6)), lng: Number(pos.coords.longitude.toFixed(6)) },
      pos.coords.accuracy,
      false
    );
  };

  const onGpsError = (err) => {
    const denied = err && (err.code === 1 || /denied|permission/i.test(err.message || ''));
    stopGps();
    setLocating(false);
    setWalking(false);
    if (denied) {
      setStatusMsg('Location is needed to draw the farm.');
      setGpsWarning('Location was blocked. Choose Allow when the phone asks. If you already blocked it, open the phone settings, allow Location for this app, then tap Start walk again.');
      return;
    }
    setGpsWarning('The phone could not find a location. Turn Location on, step outdoors, and tap Start walk again.');
  };

  const startWalk = async () => {
    if (!navigator.geolocation) {
      alert('This phone cannot share its location.');
      return;
    }
    if (typeof window !== 'undefined' && window.isSecureContext === false) {
      setGpsWarning('This address cannot use the phone location. Install the phone app, open Farm map, and choose Allow when it asks for location.');
      return;
    }
    stopGps();
    setPoints([]);
    setLivePos(null);
    setAccuracy(null);
    setClosed(false);
    setGpsWarning('');
    maxDistFromStartRef.current = 0;
    setLocating(true);
    setStatusMsg('Allow location when the phone asks.');

    try {
      if ('wakeLock' in navigator) {
        wakeLockRef.current = await navigator.wakeLock.request('screen');
      }
    } catch {
      // The screen may still sleep. The walk can continue.
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        setWalking(true);
        setStatusMsg('Waiting for a clear location...');
        onGpsFix(pos);
        watchIdRef.current = navigator.geolocation.watchPosition(onGpsFix, onGpsError, {
          enableHighAccuracy: true,
          maximumAge: 1000,
          timeout: 20000,
        });
      },
      onGpsError,
      { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 }
    );
  };

  const closeShapeManually = () => {
    if (points.length < 3) {
      alert('Need at least 3 boundary points. If testing on a laptop indoors, tap "Simulate Irregular Walk".');
      return;
    }
    stopGps();
    setClosed(true);
    setStatusMsg('✅ Farm boundary closed!');
  };

  const simulateIrregularWalk = () => {
    stopGps();
    setPoints([]);
    setLivePos(null);
    setAccuracy(4);
    setClosed(false);
    setGpsWarning('');
    setWalking(true);
    setStatusMsg('Drawing live simulated farm boundary...');

    const baseLat = agent.city === 'Kadoma' ? -18.335 : -17.643;
    const baseLng = agent.city === 'Kadoma' ? 29.915 : 31.784;
    const irregularPath = [
      { lat: baseLat, lng: baseLng },
      { lat: baseLat + 0.0004, lng: baseLng + 0.0001 },
      { lat: baseLat + 0.0009, lng: baseLng + 0.0003 },
      { lat: baseLat + 0.0012, lng: baseLng + 0.0008 },
      { lat: baseLat + 0.0008, lng: baseLng + 0.0013 },
      { lat: baseLat + 0.0003, lng: baseLng + 0.0014 },
      { lat: baseLat - 0.0002, lng: baseLng + 0.0011 },
      { lat: baseLat - 0.0005, lng: baseLng + 0.0006 },
      { lat: baseLat - 0.0003, lng: baseLng + 0.0002 },
      { lat: baseLat, lng: baseLng },
    ];

    let idx = 0;
    demoTimerRef.current = setInterval(() => {
      const pt = irregularPath[idx];
      if (!pt) {
        stopGps();
        return;
      }
      processNewCoord({ lat: Number(pt.lat.toFixed(6)), lng: Number(pt.lng.toFixed(6)) }, 4, true);
      idx++;
      if (idx >= irregularPath.length) {
        clearInterval(demoTimerRef.current);
        demoTimerRef.current = null;
      }
    }, 350);
  };

  const areaHa = calcAreaHectares(points);
  const perimeterM = calcPerimeterMeters(points, closed);

  const handleSave = async () => {
    if (!farmerCode || points.length < 3) {
      alert('Select a Farmer and capture at least 3 boundary points (or tap Simulate Irregular Walk if indoors).');
      return;
    }
    stopGps();
    await db.mappings.add({
      client_uuid: makeUuid(),
      farmer_code: farmerCode,
      city: agent.city,
      coordinates: points,
      point_count: points.length,
      area_hectares: Number(areaHa.toFixed(2)),
      syncStatus: 'pending',
    });
    setPoints([]);
    setLivePos(null);
    setClosed(false);
    setStatusMsg('Stand at your starting point and tap Start Walk.');
    await onSaved(`Farm Mapping (${areaHa.toFixed(2)} ha) saved for ${farmerCode}!`);
    await loadHistory();
  };

  const renderMiniSvg = (coords) => {
    if (!coords || coords.length < 2) return null;
    const lats = coords.map((p) => p.lat);
    const lngs = coords.map((p) => p.lng);
    const minLat = Math.min(...lats);
    const maxLat = Math.max(...lats);
    const minLng = Math.min(...lngs);
    const maxLng = Math.max(...lngs);
    const spanLat = maxLat - minLat || 0.0001;
    const spanLng = maxLng - minLng || 0.0001;
    const ptsStr = coords
      .map((p) => {
        const x = 8 + ((p.lng - minLng) / spanLng) * 54;
        const y = 52 - ((p.lat - minLat) / spanLat) * 44;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
    return (
      <svg width="70" height="60" viewBox="0 0 70 60" style={{ background: '#16201a', borderRadius: 8, flexShrink: 0 }}>
        <polygon points={ptsStr} fill="rgba(74, 222, 128, 0.35)" stroke="#4ade80" strokeWidth="2" />
      </svg>
    );
  };

  if (viewMode === 'history') {
    const pageRows = pageOf(historyList, histPage);
    return (
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <h2 className="page-title" style={{ marginBottom: 0 }}>Map history ({historyList.length})</h2>
          <button
            type="button"
            onClick={() => setViewMode('form')}
            style={{ border: '1px solid #6e7330', background: '#f7f8f2', color: '#14110e', padding: '7px 12px', borderRadius: 0, fontSize: 12, fontWeight: 700, cursor: 'pointer' }}
          >
            + Map Farm
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {pageRows.map((m, idx) => {
            const coords = parseCoords(m.coordinates);
            const ha = Number(m.area_hectares) > 0 ? Number(m.area_hectares) : calcAreaHectares(coords);
            return (
              <div key={m.client_uuid || m.id || idx} style={{ background: 'white', borderRadius: 0, padding: 12, border: '1px solid #e5e7eb', display: 'flex', gap: 12, alignItems: 'center' }}>
                {renderMiniSvg(coords)}
                <div style={{ flex: 1 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <strong style={{ fontSize: 14 }}>{m.farmer_code}</strong>
                    <span style={{ fontSize: 11, fontWeight: 700, padding: '2px 8px', borderRadius: 0, background: m.syncStatus === 'pending' ? '#fef3c7' : '#e8ead4', color: m.syncStatus === 'pending' ? '#92400e' : '#3e4216' }}>
                      {m.syncStatus === 'pending' ? '⏳ Pending' : '✅ Synced'}
                    </span>
                  </div>
                  <div style={{ fontSize: 13, color: '#14110e', fontWeight: 700, marginTop: 3 }}>
                    {ha.toFixed(2)} hectares • {m.point_count || coords.length} pts
                  </div>
                  <div style={{ fontSize: 11, color: '#6b7280', marginTop: 2 }}>
                    {String(m.created_at || '').slice(0, 10) || 'Captured offline'}
                  </div>
                </div>
              </div>
            );
          })}
          {historyList.length === 0 && <p style={{ color: '#6b7280', fontSize: 13 }}>No farm mappings recorded yet.</p>}
        </div>

        <MobilePager page={histPage} total={historyList.length} onChange={setHistPage} />
      </div>
    );
  }

  const renderLiveShapeSvg = () => {
    const allPts = livePos && !closed ? [...points, livePos] : points;
    if (allPts.length === 0) {
      return (
        <div style={{ height: 150, background: '#16201a', borderRadius: 0, marginTop: 10, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#6b7280', fontSize: 13 }}>
          Shape will draw here live as you walk...
        </div>
      );
    }

    const lats = allPts.map((p) => p.lat);
    const lngs = allPts.map((p) => p.lng);
    const minLat = Math.min(...lats);
    const maxLat = Math.max(...lats);
    const minLng = Math.min(...lngs);
    const maxLng = Math.max(...lngs);
    const spanLat = maxLat - minLat || 0.0002;
    const spanLng = maxLng - minLng || 0.0002;

    const toSvg = (p) => {
      const x = 22 + ((p.lng - minLng) / spanLng) * 216;
      const y = 135 - ((p.lat - minLat) / spanLat) * 110;
      return { x: Number(x.toFixed(1)), y: Number(y.toFixed(1)) };
    };

    const trailSvg = points.map(toSvg);
    const trailStr = trailSvg.map((c) => `${c.x},${c.y}`).join(' ');
    const startPt = trailSvg[0];
    const currentSvg = livePos ? toSvg(livePos) : trailSvg[trailSvg.length - 1];

    return (
      <svg width="100%" height="160" viewBox="0 0 260 160" style={{ background: '#16201a', borderRadius: 0, marginTop: 10, border: '1px solid #2d4235' }}>
        {closed && trailSvg.length >= 3 ? (
          <polygon points={trailStr} fill="rgba(74, 222, 128, 0.35)" stroke="#4ade80" strokeWidth="3" />
        ) : (
          <>
            {trailSvg.length >= 2 && <polyline points={trailStr} fill="none" stroke="#60a5fa" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />}
            {trailSvg.length >= 1 && currentSvg && (
              <line x1={trailSvg[trailSvg.length - 1].x} y1={trailSvg[trailSvg.length - 1].y} x2={currentSvg.x} y2={currentSvg.y} stroke="#38bdf8" strokeWidth="2" strokeDasharray="4 4" />
            )}
          </>
        )}
        {startPt && (
          <>
            <circle cx={startPt.x} cy={startPt.y} r="9" fill="none" stroke="#facc15" strokeWidth="1.5" strokeDasharray="3 2" />
            <circle cx={startPt.x} cy={startPt.y} r="4.5" fill="#facc15" />
          </>
        )}
        {walking && currentSvg && (
          <>
            <circle cx={currentSvg.x} cy={currentSvg.y} r="8" fill="rgba(56, 189, 248, 0.35)" />
            <circle cx={currentSvg.x} cy={currentSvg.y} r="4.5" fill="#38bdf8" stroke="#ffffff" strokeWidth="1.5" />
          </>
        )}
      </svg>
    );
  };

  return (
    <div>
      <h2 className="page-title">Map a farm</h2>

      <FarmerCodeField farmers={farmers} city={agent.city} value={farmerCode} onChange={setFarmerCode} />

      <div className="gps-box" style={{ padding: '16px 14px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
          <h3 style={{ fontSize: 16, marginBottom: 0 }}>
            {walking ? '🛰️ Live Walk Tracking' : closed ? '✅ Farm Shape Closed' : 'GPS Walk Mode'}
          </h3>
          {accuracy !== null && (
            <span style={{ fontSize: 11, fontWeight: 700, padding: '3px 8px', borderRadius: 0, background: accuracy <= 15 ? '#3e4216' : '#92400e', color: '#f7f8f2' }}>
              ±{accuracy}m • {lastTick}
            </span>
          )}
        </div>

        <p style={{ fontSize: 12, color: '#b06820', marginBottom: 4 }}>{statusMsg}</p>
        {!walking && !closed && (
          <p style={{ fontSize: 12, color: '#9ca3af', marginBottom: 4 }}>
            The phone will ask to use your location. Choose Allow, then walk the farm boundary.
          </p>
        )}

        {gpsWarning && (
          <div style={{ background: '#7f1d1d', color: '#fecaca', padding: '7px 10px', borderRadius: 8, fontSize: 12, marginTop: 6, textAlign: 'left' }}>
            {gpsWarning}
          </div>
        )}

        {renderLiveShapeSvg()}

        {livePos && <div style={{ fontSize: 11, color: '#9ca3af', marginTop: 6 }}>GPS: {livePos.lat}, {livePos.lng}</div>}

        <div style={{ display: 'flex', justifyContent: 'space-around', marginTop: 10, fontSize: 13 }}>
          <div><strong>{points.length}</strong> pts</div>
          <div><strong>{perimeterM.toFixed(0)} m</strong> perimeter</div>
          <div><strong>{areaHa.toFixed(2)} ha</strong> area</div>
        </div>
      </div>

      {!walking && (
        <button type="button" className="btn-blue" onClick={startWalk} disabled={locating}>
          {locating ? 'Waiting for location…' : closed ? 'Walk the boundary again' : 'Start walk'}
        </button>
      )}
      {walking && (
        <button type="button" onClick={closeShapeManually} style={{ width: '100%', padding: 14, borderRadius: 0, border: 'none', background: '#d97706', color: 'white', fontWeight: 700, fontSize: 15, cursor: 'pointer', marginBottom: 10 }}>
          ⏹ Stop &amp; Close Shape Manually
        </button>
      )}
      <button type="button" onClick={simulateIrregularWalk} style={{ width: '100%', padding: 11, borderRadius: 0, border: '1px dashed #6e7330', background: '#e8ead4', color: '#6e7330', fontWeight: 700, fontSize: 13, cursor: 'pointer', marginBottom: 10 }}>
        🧪 Simulate Irregular Walk (Indoor Demo)
      </button>
      <button type="button" className="btn-primary" onClick={handleSave}>Save Farm Boundary ({areaHa.toFixed(2)} ha)</button>
    </div>
  );
}