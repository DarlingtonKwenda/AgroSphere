import { useEffect, useRef, useState } from 'react';
import { db } from '../db';
import { makeUuid } from '../utils';
import { sameDistrict } from '../farmerSearch';
import MobilePager, { pageOf } from '../components/MobilePager';

const GROUP_LINES = [
  'This contract is between the company named below and the farmers registered in this cluster.',
  'The contract stays with the cluster leader. The leader signs for the group.',
  'A farmer joins this contract by being registered in the cluster.',
  'The farmers agree to supply crops through this cluster and to accept the crop price published by the office on the day of buying.',
  'The office agrees to keep this cluster list and this signed contract, and to pay for crop that is weighed and recorded.',
  'By signing, the cluster leader confirms the group has been told about this contract and agrees to it.',
];

function farmerName(row) {
  return `${row?.first_name || ''} ${row?.surname || ''}`.trim() || row?.farmer_name || row?.farmer_code || 'Farmer';
}

function membershipsOf(farmer) {
  return Array.isArray(farmer?.memberships) ? farmer.memberships : [];
}

function sameText(a, b) {
  return String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();
}

function inCluster(farmer, cluster) {
  return membershipsOf(farmer).some((item) => (
    item.company === cluster.company
    && (
      String(item.cluster_id) === String(cluster.id)
      || (item.cluster_name === cluster.name && sameText(item.ward, cluster.ward))
    )
  ));
}

function pointOf(canvas, event) {
  const rect = canvas.getBoundingClientRect();
  const point = event.touches ? event.touches[0] : event;
  return {
    x: ((point.clientX - rect.left) / rect.width) * canvas.width,
    y: ((point.clientY - rect.top) / rect.height) * canvas.height,
  };
}

export default function ContractScreen({ agent, farmers = [], clusters = [], clusterContracts = [], workingCompany = '', onSaved }) {
  const [company, setCompany] = useState(workingCompany);
  const [ward, setWard] = useState('');
  const [clusterId, setClusterId] = useState('');
  const [page, setPage] = useState(1);
  const [localSigned, setLocalSigned] = useState([]);
  const [signing, setSigning] = useState(false);
  const [hasInk, setHasInk] = useState(false);
  const [saving, setSaving] = useState(false);
  const canvasRef = useRef(null);
  const drawing = useRef(false);

  const loadLocal = async () => {
    const rows = await db.contracts.toArray();
    setLocalSigned(rows.filter((row) => row.cluster_id));
  };

  useEffect(() => {
    loadLocal();
  }, [clusterContracts]);

  const localClusters = clusters.filter((item) => sameDistrict(item.city, agent.city));
  const companies = [...new Set(localClusters.map((item) => item.company))];
  const wardNames = [...new Set(localClusters.filter((item) => !company || item.company === company).map((item) => item.ward).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  const choices = localClusters.filter((item) => (!company || item.company === company) && (!ward || item.ward === ward));
  const selected = choices.find((item) => String(item.id) === String(clusterId));
  const members = selected ? farmers.filter((farmer) => inCluster(farmer, selected)) : [];
  const pageRows = pageOf(members, page);
  const signed = selected
    ? (localSigned.find((row) => String(row.cluster_id) === String(selected.id))
      || clusterContracts.find((row) => String(row.cluster_id) === String(selected.id)))
    : null;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const context = canvas.getContext('2d');
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.strokeStyle = '#14110e';
    context.lineWidth = 2.5;
    context.lineCap = 'round';
    setHasInk(false);
  }, [clusterId, signing]);

  const startDraw = (event) => {
    event.preventDefault();
    const canvas = canvasRef.current;
    const context = canvas.getContext('2d');
    const point = pointOf(canvas, event);
    drawing.current = true;
    context.beginPath();
    context.moveTo(point.x, point.y);
  };

  const moveDraw = (event) => {
    if (!drawing.current) return;
    event.preventDefault();
    const canvas = canvasRef.current;
    const context = canvas.getContext('2d');
    const point = pointOf(canvas, event);
    context.lineTo(point.x, point.y);
    context.stroke();
    setHasInk(true);
  };

  const endDraw = () => {
    drawing.current = false;
  };

  const saveSignature = async () => {
    if (!selected || saving) return;
    if (!hasInk) {
      alert(`${selected.leader_name} needs to sign in the box.`);
      return;
    }
    setSaving(true);
    try {
      const existing = await db.contracts.filter((row) => String(row.cluster_id) === String(selected.id)).first();
      const payload = {
        client_uuid: existing?.client_uuid || makeUuid(),
        farmer_code: `cluster-${selected.id}`,
        cluster_id: selected.id,
        company: selected.company,
        cluster_name: selected.name,
        leader_name: selected.leader_name,
        city: selected.city || agent.city,
        ward: selected.ward || '',
        officer_name: agent.full_name || agent.username || '',
        signed_at: new Date().toISOString(),
        signature_jpeg: canvasRef.current.toDataURL('image/jpeg', 0.85),
        syncStatus: 'pending',
      };
      if (existing) await db.contracts.update(existing.id, payload);
      else await db.contracts.add(payload);
      setSigning(false);
      await loadLocal();
      if (onSaved) await onSaved(`Contract signed by ${selected.leader_name}.`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <h2 className="page-title">Group contract</h2>
      <p className="code-hint">
        Choose the cluster. The contract opens here for the cluster leader to read and sign. Farmers join it when they are registered in the cluster.
      </p>
      <div className="form-group">
        <label>Company</label>
        <select className="form-select" value={company} disabled={Boolean(workingCompany)} onChange={(e) => { setCompany(e.target.value); setWard(''); setClusterId(''); setPage(1); setSigning(false); }}>
          <option value="">-- Select company --</option>
          {companies.map((name) => <option key={name} value={name}>{name}</option>)}
        </select>
      </div>
      <div className="form-group">
        <label>Ward</label>
        <select className="form-select" value={ward} onChange={(e) => { setWard(e.target.value); setClusterId(''); setPage(1); setSigning(false); }}>
          <option value="">-- Select ward --</option>
          {wardNames.map((name) => <option key={name} value={name}>{name}</option>)}
        </select>
      </div>
      <div className="form-group">
        <label>Cluster</label>
        <select className="form-select" value={clusterId} onChange={(e) => { setClusterId(e.target.value); setPage(1); setSigning(false); }}>
          <option value="">-- Select cluster --</option>
          {choices.map((item) => <option key={item.id} value={item.id}>{item.ward ? `${item.ward} · ` : ''}{item.name}</option>)}
        </select>
      </div>
      {localClusters.length === 0 && <p className="code-hint">Head office has not divided wards in {agent.city} into clusters yet.</p>}
      {selected && (
        <div className="contract-sheet">
          <p><strong>{selected.company}</strong></p>
          <p>{selected.ward}, {selected.city}</p>
          <p>Cluster: {selected.name}</p>
          <p>Held by cluster leader: {selected.leader_name}</p>
          {GROUP_LINES.map((line) => <p key={line}>{line}</p>)}
          <p>{members.length} farmer{members.length === 1 ? '' : 's'} on this contract.</p>
        </div>
      )}
      {selected && signed?.signature_jpeg && !signing && (
        <div className="form-group">
          <label>Signed by {signed.leader_name || selected.leader_name}</label>
          <img className="farmer-photo" src={signed.signature_jpeg} alt="Cluster leader signature" />
          <p className="code-hint">{String(signed.signed_at || '').replace('T', ' ').slice(0, 16)}{signed.syncStatus === 'pending' ? ' · Waiting to reach the office' : ''}</p>
          <button type="button" className="btn-blue" onClick={() => setSigning(true)}>Sign again</button>
        </div>
      )}
      {selected && (!signed?.signature_jpeg || signing) && (
        <div className="form-group">
          <label>{selected.leader_name} signs here</label>
          <canvas
            ref={canvasRef}
            className="sign-pad"
            width={640}
            height={180}
            onMouseDown={startDraw}
            onMouseMove={moveDraw}
            onMouseUp={endDraw}
            onMouseLeave={endDraw}
            onTouchStart={startDraw}
            onTouchMove={moveDraw}
            onTouchEnd={endDraw}
          />
          <button type="button" className="btn-primary" disabled={saving} onClick={saveSignature}>
            {saving ? 'Saving...' : 'Save leader signature'}
          </button>
        </div>
      )}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {pageRows.map((farmer) => (
          <div key={farmer.farmer_code} style={{ background: 'white', border: '1px solid #e5e7eb', padding: 12 }}>
            <strong>{farmerName(farmer)}</strong>
            <div style={{ fontSize: 12 }}>{farmer.farmer_code} · {selected.company}</div>
          </div>
        ))}
        {selected && members.length === 0 && <p className="code-hint">No farmers are registered in this cluster yet. They join this contract when they are registered.</p>}
      </div>
      <MobilePager page={page} total={members.length} onChange={setPage} />
    </div>
  );
}
