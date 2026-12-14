import { useEffect, useRef, useState } from 'react';
import { db } from '../db';
import { makeUuid } from '../utils';
import FarmerCodeField from '../components/FarmerCodeField';
import MobilePager, { pageOf } from '../components/MobilePager';

const CONTRACT_LINES = [
  'This contract is between the farmer named below and the farm office.',
  'The farmer agrees to give a true name, national ID, phone number, and farm location.',
  'The farmer agrees to supply crops through this office and to accept the crop price published by the office on the day of buying.',
  'The farmer agrees that inputs given by the office are for the registered farm.',
  'The office agrees to keep this registration and this signed contract.',
  'The office agrees to pay the farmer for crop that is weighed and recorded, and to record inputs given to the farmer.',
  'By signing, the farmer confirms they have read this contract and agree to it.',
];

function farmerName(row) {
  return `${row?.first_name || ''} ${row?.surname || ''}`.trim() || row?.farmer_name || row?.farmer_code || 'Farmer';
}

export default function ContractScreen({ agent, farmers = [], onSaved, openHistory = false }) {
  const [viewMode, setViewMode] = useState(openHistory ? 'history' : 'form');
  const [historyList, setHistoryList] = useState([]);
  const [histPage, setHistPage] = useState(1);
  const [farmerCode, setFarmerCode] = useState('');
  const [picked, setPicked] = useState(null);
  const [hasInk, setHasInk] = useState(false);
  const [photo, setPhoto] = useState('');
  const canvasRef = useRef(null);
  const photoInputRef = useRef(null);
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const drawing = useRef(false);
  const [cameraOn, setCameraOn] = useState(false);
  const [cameraNote, setCameraNote] = useState('');

  const selected = farmers.find((row) => row.farmer_code === farmerCode)
    || (picked && picked.farmer_code === farmerCode ? picked : null);

  const loadHistory = async () => {
    const rows = await db.contracts.where('city').equals(agent.city).toArray();
    rows.sort((a, b) => String(b.signed_at || '').localeCompare(String(a.signed_at || '')));
    setHistoryList(rows);
  };

  const stopCamera = () => {
    const stream = streamRef.current;
    if (stream) {
      stream.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraOn(false);
  };

  useEffect(() => () => {
    const stream = streamRef.current;
    if (stream) stream.getTracks().forEach((track) => track.stop());
  }, []);

  useEffect(() => {
    if (viewMode !== 'form') stopCamera();
  }, [viewMode]);

  useEffect(() => {
    if (!cameraOn || !videoRef.current || !streamRef.current) return;
    videoRef.current.srcObject = streamRef.current;
  }, [cameraOn]);

  useEffect(() => {
    loadHistory();
    const canvas = canvasRef.current;
    if (!canvas) return;
    const context = canvas.getContext('2d');
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.strokeStyle = '#14110e';
    context.lineWidth = 2.5;
    context.lineCap = 'round';
  }, [viewMode, agent.city]);

  const pointFromEvent = (event) => {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const source = event.touches ? event.touches[0] : event;
    return {
      x: ((source.clientX - rect.left) / rect.width) * canvas.width,
      y: ((source.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const startDraw = (event) => {
    event.preventDefault();
    drawing.current = true;
    const context = canvasRef.current.getContext('2d');
    const point = pointFromEvent(event);
    context.beginPath();
    context.moveTo(point.x, point.y);
  };

  const moveDraw = (event) => {
    if (!drawing.current) return;
    event.preventDefault();
    const context = canvasRef.current.getContext('2d');
    const point = pointFromEvent(event);
    context.lineTo(point.x, point.y);
    context.stroke();
    setHasInk(true);
  };

  const endDraw = () => {
    drawing.current = false;
  };

  const readPhoto = (file) => new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      const max = 720;
      const scale = Math.min(1, max / Math.max(image.width, image.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      const context = canvas.getContext('2d');
      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/jpeg', 0.72));
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not read that photo.'));
    };
    image.src = url;
  });

  const onPhoto = async (event) => {
    const file = event.target.files && event.target.files[0];
    event.target.value = '';
    if (!file) return;
    try {
      stopCamera();
      setPhoto(await readPhoto(file));
      setCameraNote('');
    } catch (err) {
      alert(err.message || 'Could not read that photo.');
    }
  };

  const openCamera = async () => {
    setCameraNote('');
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraNote('This phone cannot open the camera here. Upload a photo instead.');
      return;
    }
    stopCamera();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: 'environment' } },
      });
      streamRef.current = stream;
      setCameraOn(true);
    } catch (err) {
      const blocked = err && (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError');
      setCameraNote(blocked
        ? 'Camera was blocked. Allow the camera once for this app, or upload a photo.'
        : 'The camera did not open. Upload a photo instead.');
    }
  };

  const takeCameraPhoto = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const max = 720;
    const scale = Math.min(1, max / Math.max(video.videoWidth, video.videoHeight));
    const shot = document.createElement('canvas');
    shot.width = Math.max(1, Math.round(video.videoWidth * scale));
    shot.height = Math.max(1, Math.round(video.videoHeight * scale));
    shot.getContext('2d').drawImage(video, 0, 0, shot.width, shot.height);
    setPhoto(shot.toDataURL('image/jpeg', 0.72));
    stopCamera();
  };

  const clearSign = () => {
    const canvas = canvasRef.current;
    const context = canvas.getContext('2d');
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    setHasInk(false);
  };

  const save = async (event) => {
    event.preventDefault();
    if (!selected) {
      alert('Choose the farmer who is signing.');
      return;
    }
    if (!hasInk) {
      alert('The farmer needs to sign in the box.');
      return;
    }
    if (!photo) {
      alert('Take a photo of the farmer.');
      return;
    }
    await db.contracts.add({
      client_uuid: makeUuid(),
      farmer_code: selected.farmer_code,
      farmer_name: farmerName(selected),
      national_id: selected.national_id || '',
      cell_number: selected.cell_number || '',
      province: selected.province || agent.province || '',
      city: agent.city,
      ward: selected.ward || '',
      officer_name: agent.full_name || agent.username || '',
      signed_at: new Date().toISOString(),
      signature_jpeg: canvasRef.current.toDataURL('image/jpeg', 0.85),
      photo_jpeg: photo,
      syncStatus: 'pending',
    });
    stopCamera();
    clearSign();
    setPhoto('');
    setFarmerCode('');
    setPicked(null);
    if (onSaved) await onSaved();
    await loadHistory();
    setViewMode('history');
  };

  if (viewMode === 'history') {
    const pageRows = pageOf(historyList, histPage);
    return (
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 12 }}>
          <h2 className="page-title" style={{ margin: 0 }}>Signed contracts</h2>
          <button type="button" className="btn-primary" style={{ width: 'auto', margin: 0, padding: '8px 12px' }} onClick={() => setViewMode('form')}>
            + New contract
          </button>
        </div>
        {historyList.length === 0 && <p>No contracts signed here yet.</p>}
        {pageRows.map((row) => (
          <div key={row.client_uuid} style={{ background: '#fff', border: '2px solid #14110e', padding: '10px 12px', marginBottom: 8 }}>
            {row.photo_jpeg && <img className="farmer-photo" src={row.photo_jpeg} alt="" />}
            <strong>{row.farmer_name}</strong>
            <div style={{ fontSize: 13 }}>{row.farmer_code} · {String(row.signed_at || '').slice(0, 10)}</div>
            <div style={{ fontSize: 13, color: '#3e4216' }}>{row.syncStatus === 'synced' ? 'Sent to the office' : 'Waiting to sync'}</div>
          </div>
        ))}
        <MobilePager page={histPage} total={historyList.length} onChange={setHistPage} />
      </div>
    );
  }

  return (
    <form onSubmit={save}>
      <h2 className="page-title">Farmer contract</h2>
      <FarmerCodeField
        farmers={farmers}
        city={agent.city}
        value={farmerCode}
        onChange={(code, farmer) => {
          setFarmerCode(code);
          setPicked(farmer || null);
        }}
      />
      {selected && (
        <p style={{ fontSize: 14, fontWeight: 700 }}>
          {farmerName(selected)} · {selected.farmer_code}
          {selected.national_id ? ` · ${selected.national_id}` : ''}
        </p>
      )}
      <div className="contract-sheet">
        {CONTRACT_LINES.map((line) => <p key={line}>{line}</p>)}
      </div>
      <div className="form-group">
        <label>Farmer photo</label>
        <p className="code-hint">Use the camera, or upload a photo you already have. The phone asks for the camera only the first time.</p>
        <div className="photo-actions">
          <button type="button" className="btn-primary" onClick={openCamera}>Use camera</button>
          <button type="button" className="btn-blue" onClick={() => photoInputRef.current && photoInputRef.current.click()}>Upload photo</button>
        </div>
        <input ref={photoInputRef} type="file" accept="image/*" hidden onChange={onPhoto} />
        {cameraNote && <p className="code-hint">{cameraNote}</p>}
        {cameraOn && (
          <div className="camera-box">
            <video ref={videoRef} className="camera-preview" autoPlay playsInline muted />
            <button type="button" className="btn-primary" onClick={takeCameraPhoto}>Take this photo</button>
            <button type="button" className="btn-blue" onClick={stopCamera}>Close camera</button>
          </div>
        )}
        {photo && <img className="farmer-photo" src={photo} alt="Farmer" />}
      </div>
      <div className="form-group">
        <label>Farmer signature</label>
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
        <button type="button" onClick={clearSign} style={{ marginTop: 8, border: 'none', background: 'none', color: '#6e7330', fontWeight: 700, padding: 0, cursor: 'pointer' }}>Clear signature</button>
      </div>
      <button type="submit" className="btn-primary">Save signed contract</button>
    </form>
  );
}
