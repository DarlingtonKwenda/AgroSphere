import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { X } from 'lucide-react';
import { parseJsonSafe } from '../config';

function calcAreaHa(pts) {
  if (pts.length < 3) return 0;
  const R = 6371000;
  const lat0 = (pts[0].lat * Math.PI) / 180;
  const lng0 = (pts[0].lng * Math.PI) / 180;
  const xy = pts.map((p) => {
    const lat = (p.lat * Math.PI) / 180;
    const lng = (p.lng * Math.PI) / 180;
    return { x: (lng - lng0) * Math.cos(lat0) * R, y: (lat - lat0) * R };
  });
  let sum = 0;
  for (let i = 0; i < xy.length; i++) {
    const j = (i + 1) % xy.length;
    sum += xy[i].x * xy[j].y - xy[j].x * xy[i].y;
  }
  return Math.abs(sum) / 2 / 10000;
}

export default function FarmShapeModal({ mapping, onClose }) {
  const mapRef = useRef(null);
  const [layerMode, setLayerMode] = useState('satellite'); // 'satellite' | 'street'
  const coords = parseJsonSafe(mapping?.coordinates, []);
  const areaHa = calcAreaHa(coords);

  useEffect(() => {
    if (!mapRef.current || coords.length === 0) return;

    const map = L.map(mapRef.current, {
      center: [coords[0].lat, coords[0].lng],
      zoom: 17,
    });

    const tileUrl =
      layerMode === 'satellite'
        ? 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'
        : 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';

    L.tileLayer(tileUrl, { maxZoom: 19 }).addTo(map);

    const latLngs = coords.map((c) => [c.lat, c.lng]);
    if (latLngs.length >= 3) {
      const polygon = L.polygon(latLngs, {
        color: '#22c55e',
        weight: 3,
        fillColor: '#4ade80',
        fillOpacity: 0.4,
      }).addTo(map);
      map.fitBounds(polygon.getBounds(), { padding: [35, 35] });
    } else {
      L.polyline(latLngs, { color: '#3b82f6', weight: 3 }).addTo(map);
    }

    L.circleMarker(latLngs[0], { radius: 7, color: '#eab308', fillColor: '#facc15', fillOpacity: 1 })
      .bindPopup('Starting Point')
      .addTo(map);

    setTimeout(() => map.invalidateSize(), 150);

    return () => map.remove();
  }, [mapping, layerMode]);

  if (!mapping) return null;

  // Instant SVG blueprint of the drawn shape
  const renderBlueprint = () => {
    if (coords.length < 2) return null;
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
        const x = 15 + ((p.lng - minLng) / spanLng) * 150;
        const y = 125 - ((p.lat - minLat) / spanLat) * 105;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');

    return (
      <svg width="180" height="140" viewBox="0 0 180 140" style={{ background: '#14261c', borderRadius: 10 }}>
        <polygon points={ptsStr} fill="rgba(74, 222, 128, 0.35)" stroke="#4ade80" strokeWidth="2.5" />
      </svg>
    );
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0,0,0,0.6)',
        zIndex: 100,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 20,
      }}
      onClick={onClose}
    >
      <div
        style={{
          background: 'white',
          borderRadius: 18,
          width: '100%',
          maxWidth: 840,
          padding: 20,
          boxShadow: '0 20px 50px rgba(0,0,0,0.3)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, flexWrap: 'wrap', gap: 10 }}>
          <div>
            <h3 style={{ marginBottom: 2 }}>
              Farm Shape: {mapping.first_name ? `${mapping.first_name} ${mapping.surname}` : mapping.farmer_code}
            </h3>
            <p style={{ fontSize: 13, color: '#4b5563' }}>
              Code: <strong>{mapping.farmer_code}</strong> • Area: <strong>{areaHa.toFixed(2)} ha</strong> • {coords.length} boundary points
            </p>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <button
              type="button"
              onClick={() => setLayerMode(layerMode === 'satellite' ? 'street' : 'satellite')}
              style={{
                border: '1px solid #d1d5db',
                background: '#f9fafb',
                borderRadius: 8,
                padding: '7px 12px',
                fontSize: 12,
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              {layerMode === 'satellite' ? '🗺️ Switch to Street Map' : '🛰️ Switch to Satellite'}
            </button>
            <button
              onClick={onClose}
              style={{ border: 'none', background: '#f3f4f6', borderRadius: 8, padding: 8, cursor: 'pointer' }}
            >
              <X size={18} />
            </button>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 190px', gap: 14, alignItems: 'start' }}>
          <div
            ref={mapRef}
            style={{ width: '100%', height: 420, borderRadius: 12, border: '1px solid #e5e7eb' }}
          />
          <div style={{ background: '#f9fafb', borderRadius: 12, padding: 10, border: '1px solid #e5e7eb' }}>
            <p style={{ fontSize: 12, fontWeight: 700, color: '#374151', marginBottom: 8 }}>SHAPE BLUEPRINT</p>
            {renderBlueprint()}
            <div style={{ marginTop: 10, fontSize: 12, color: '#4b5563' }}>
              <div><strong>Start:</strong> {coords[0]?.lat}, {coords[0]?.lng}</div>
              <div style={{ marginTop: 4 }}><strong>Area:</strong> {areaHa.toFixed(2)} hectares</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}