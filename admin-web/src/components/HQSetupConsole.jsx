import { useEffect, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  Trash2,
  Pencil,
  Check,
  X,
  ArrowLeft,
  DollarSign,
  MapPin,
  GraduationCap,
  ListChecks,
  Award,
  Smartphone,
  Package,
  Download,
  Sprout,
  Users,
} from 'lucide-react';
import { API_URL } from '../config';
import { api } from '../api';
import { parseSurveySheet } from '../utils/surveyExcel';
import ListPager, { usePagedRows } from './ListPager';

export default function HQSetupConsole({
  actorRole = 'admin',
  config,
  onUpdated,
  openSection = 'menu',
}) {
  const locations = Array.isArray(config?.locations) ? config.locations : [];
  const products = Array.isArray(config?.products) ? config.products : [];
  const processedProducts = Array.isArray(config?.processedProducts) ? config.processedProducts : [];
  const inputCatalog = Array.isArray(config?.inputCatalog) ? config.inputCatalog : [];
  const trainings = Array.isArray(config?.trainings) ? config.trainings : [];
  const surveyTemplates = Array.isArray(config?.surveyTemplates) ? config.surveyTemplates : [];
  const certifications = Array.isArray(config?.certifications) ? config.certifications : [];
  const clusters = Array.isArray(config?.clusters) ? config.clusters : [];
  const agents = Array.isArray(config?.agents) ? config.agents : [];
  const appReleases = Array.isArray(config?.appReleases) ? config.appReleases : [];
  const productPage = usePagedRows(products, 'products');
  const inputPage = usePagedRows(inputCatalog, 'inputs');
  const trainingPage = usePagedRows(trainings, 'training');
  const surveyPage = usePagedRows(surveyTemplates, 'surveys');
  const certPage = usePagedRows(certifications, 'certifications');
  const agentPage = usePagedRows(agents, 'agents');
  const processedPage = usePagedRows(processedProducts, 'processed');
  const releasePage = usePagedRows(appReleases, 'releases');

  const [section, setSection] = useState(openSection);

  useEffect(() => {
    setSection(openSection || 'menu');
  }, [openSection]);
  const [statusMsg, setStatusMsg] = useState('');

  const [newProd, setNewProd] = useState({ name: '', price_per_kg: '' });
  const [editingProdId, setEditingProdId] = useState(null);
  const [editingPrice, setEditingPrice] = useState('');

  const [locForm, setLocForm] = useState({ province: '', city: '', ward: '' });

  const [trainTitle, setTrainTitle] = useState('');
  const [trainNotes, setTrainNotes] = useState('');
  const [trainFile, setTrainFile] = useState(null);
  const [uploadingTrain, setUploadingTrain] = useState(false);

  const [certName, setCertName] = useState('');
  const [clusterForm, setClusterForm] = useState({ company: 'Organic Africa', city: '', ward: '', name: '', leader_name: '' });
  const [surveyTitle, setSurveyTitle] = useState('');
  const [surveyQuestions, setSurveyQuestions] = useState('');
  const [agentForm, setAgentForm] = useState({ full_name: '', password: '', city: '' });
  const [procProdForm, setProcProdForm] = useState({ name: '', source_crop: '', unit: 'Litres' });
  const [inputForm, setInputForm] = useState({ name: '', unit: 'kg', unit_cost: '' });

  const [relVersion, setRelVersion] = useState('');
  const [relNotes, setRelNotes] = useState('');
  const [relFile, setRelFile] = useState(null);
  const [uploadingRel, setUploadingRel] = useState(false);

  const showSuccess = (msg) => {
    setStatusMsg(msg);
    setTimeout(() => setStatusMsg(''), 3500);
  };

  const requestJson = async (path, method, body, successText) => {
    try {
      const res = await api(path, {
        method,
        body: JSON.stringify(body),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        alert(`Error: ${json.error || json.message || res.statusText}`);
        return false;
      }
      showSuccess(successText);
      onUpdated();
      return true;
    } catch {
      alert('Cannot reach backend server');
      return false;
    }
  };

  const handleAddProduct = async (e) => {
    e.preventDefault();
    if (!newProd.name || !newProd.price_per_kg) {
      alert('Enter Product Name and Buying Price ($/kg).');
      return;
    }
    const ok = await requestJson('/api/admin/products', 'POST', newProd, `Added "${newProd.name}" at $${newProd.price_per_kg}/kg!`);
    if (ok) setNewProd({ name: '', price_per_kg: '' });
  };

  const saveEditedPrice = async (prod) => {
    if (!editingPrice) {
      alert('Enter a price.');
      return;
    }
    const ok = await requestJson(
      '/api/admin/products/price',
      'PUT',
      { id: prod.id, price_per_kg: editingPrice },
      `Updated ${prod.name} price to $${Number(editingPrice).toFixed(2)}/kg!`
    );
    if (ok) {
      setEditingProdId(null);
      setEditingPrice('');
    }
  };

  const addLocation = async (e) => {
    e.preventDefault();
    if (!locForm.province || !locForm.city || !locForm.ward) {
      alert('Fill Province, City, and Ward.');
      return;
    }
    const ok = await requestJson('/api/admin/locations', 'POST', locForm, `Added ${locForm.ward} to ${locForm.city}`);
    if (ok) setLocForm({ ...locForm, ward: '' });
  };

  const addTraining = async (e) => {
    e.preventDefault();
    if (!trainTitle) {
      alert('Enter a Training Topic Title.');
      return;
    }
    setUploadingTrain(true);
    try {
      const fd = new FormData();
      fd.append('title', trainTitle);
      fd.append('material_content', trainNotes);
      if (trainFile) fd.append('file', trainFile);

      const res = await api('/api/admin/trainings', { method: 'POST', body: fd });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        alert(`Error: ${json.error || res.statusText}`);
      } else {
        showSuccess(`Saved training "${trainTitle}"!`);
        setTrainTitle('');
        setTrainNotes('');
        setTrainFile(null);
        onUpdated();
      }
    } catch {
      alert('Upload failed — check backend server.');
    } finally {
      setUploadingTrain(false);
    }
  };

  const addCertification = async (e) => {
    e.preventDefault();
    if (!certName.trim()) {
      alert('Enter the certification name.');
      return;
    }
    const ok = await requestJson('/api/admin/certifications', 'POST', { name: certName.trim() }, `Saved certification "${certName.trim()}".`);
    if (ok) setCertName('');
  };

  const addSurvey = async (e) => {
    e.preventDefault();
    const questions = surveyQuestions.split('\n').map((line) => line.trim()).filter(Boolean).map((line) => {
      const splitAt = line.indexOf(':');
      const label = splitAt === -1 ? line : line.slice(0, splitAt).trim();
      const options = splitAt === -1 ? [] : line.slice(splitAt + 1).split(',').map((item) => item.trim()).filter(Boolean);
      return { label, options };
    }).filter((item) => item.label);
    if (!surveyTitle.trim() || !questions.length) {
      alert('Enter a survey name and at least one question.');
      return;
    }
    const ok = await requestJson('/api/admin/surveys', 'POST', { title: surveyTitle.trim(), questions }, `Saved survey "${surveyTitle.trim()}".`);
    if (ok) {
      setSurveyTitle('');
      setSurveyQuestions('');
    }
  };

  const downloadSurveySample = () => {
    const rows = [
      ['Survey', 'Question', 'Choices'],
      ['Crop check', 'How is the crop?', 'Good, Average, Poor'],
      ['Crop check', 'Any pests seen?', 'Yes, No'],
    ];
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(rows), 'Survey');
    XLSX.writeFile(book, 'Survey-questions.xlsx');
  };

  const uploadSurveyFile = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const book = XLSX.read(await file.arrayBuffer(), { type: 'array' });
      const sheet = book.Sheets[book.SheetNames[0]];
      if (!sheet) {
        alert('That file has no sheet to read.');
        return;
      }
      const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '', raw: false });
      const fallback = surveyTitle.trim() || file.name.replace(/\.(xlsx|xls|csv)$/i, '').trim();
      const surveys = parseSurveySheet(rows, fallback);
      if (!surveys.length) {
        alert('No questions were found. Put each question in the first column, and the choices in the second.');
        return;
      }
      for (const survey of surveys) {
        const res = await api('/api/admin/surveys', { method: 'POST', body: JSON.stringify(survey) });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          alert(`Error: ${json.error || res.statusText}`);
          return;
        }
      }
      setSurveyTitle('');
      showSuccess(
        surveys.length === 1
          ? `Saved "${surveys[0].title}". It will show on the phone when the phone is online.`
          : `Saved ${surveys.length} surveys. They will show on the phone when the phone is online.`
      );
      onUpdated();
    } catch {
      alert('Could not read that Excel file.');
    }
  };

  const addAgent = async (e) => {
    e.preventDefault();
    if (!agentForm.full_name.trim() || !agentForm.password || !agentForm.city) {
      alert('Enter the person\'s name, a PIN, and the district this login is for.');
      return;
    }
    const ok = await requestJson('/api/admin/agents', 'POST', {
      full_name: agentForm.full_name.trim(),
      password: agentForm.password,
      city: agentForm.city,
    }, `Saved field login for ${agentForm.full_name.trim()}.`);
    if (ok) setAgentForm({ full_name: '', password: '', city: '' });
  };

  const addProcessedProduct = async (e) => {
    e.preventDefault();
    if (!procProdForm.name || !procProdForm.source_crop) {
      alert('Enter Processed Product name (e.g. Rosella Oil) and Source Crop.');
      return;
    }
    const ok = await requestJson('/api/admin/processed-products', 'POST', procProdForm, `Added "${procProdForm.name}"`);
    if (ok) setProcProdForm({ name: '', source_crop: '', unit: 'Litres' });
  };

  const addInputItem = async (e) => {
    e.preventDefault();
    if (!inputForm.name) {
      alert('Enter Input Name (e.g. Rosella Seed, Organic Compost).');
      return;
    }
    const ok = await requestJson('/api/admin/inputs', 'POST', inputForm, `Saved input "${inputForm.name}"!`);
    if (ok) setInputForm({ name: '', unit: 'kg', unit_cost: '' });
  };

  const publishRelease = async (e) => {
    e.preventDefault();
    if (!relVersion || !relFile) {
      alert('Enter Version (e.g. 1.1.0) and choose an .apk file.');
      return;
    }
    setUploadingRel(true);
    try {
      const fd = new FormData();
      fd.append('version', relVersion);
      fd.append('release_notes', relNotes);
      fd.append('apk', relFile);

      const res = await api('/api/admin/app-releases', { method: 'POST', body: fd });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        alert(`Error: ${json.error || res.statusText}`);
      } else {
        showSuccess(`Published Organic Africa v${relVersion}!`);
        setRelVersion('');
        setRelNotes('');
        setRelFile(null);
        onUpdated();
      }
    } catch {
      alert('APK upload failed.');
    } finally {
      setUploadingRel(false);
    }
  };

  const addCluster = async (event) => {
    event.preventDefault();
    const res = await api('/api/admin/clusters', {
      method: 'POST',
      body: JSON.stringify(clusterForm),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      alert(json.error || 'Could not save that cluster.');
      return;
    }
    setClusterForm({ company: clusterForm.company, city: clusterForm.city, ward: clusterForm.ward, name: '', leader_name: '' });
    showSuccess('Cluster saved.');
    onUpdated();
  };

  const delItem = async (path) => {
    const res = await api(path, { method: 'DELETE' });
    if (!res.ok) {
      const json = await res.json().catch(() => ({}));
      alert(json.error || 'That could not be removed.');
      return;
    }
    onUpdated();
  };

  const latestRelease = appReleases[0] || null;

  const menuCards = [
    { id: 'products', title: 'Crop prices', desc: 'Crops and the price per kilogram', count: products.length, icon: DollarSign, bg: '#e8ead4', color: '#3e4216' },
    { id: 'inputs', title: 'Input list', desc: 'Seed, compost, and tools that can be given out', count: inputCatalog.length, icon: Sprout, bg: '#6e7330', color: '#f5f6f0' },
    { id: 'wards', title: 'Locations', desc: 'Provinces, districts, and wards', count: locations.length, icon: MapPin, bg: '#ffffff', color: '#14110e' },
    { id: 'clusters', title: 'Clusters', desc: 'Groups inside a ward, each with a leader', count: clusters.length, icon: Users, bg: '#f8ecd4', color: '#8a4e12' },
    { id: 'training', title: 'Training files', desc: 'Notes, documents, and videos for lessons', count: trainings.length, icon: GraduationCap, bg: '#f5f6f0', color: '#6e7330' },
    { id: 'surveys', title: 'Surveys', desc: 'Questions the phone asks a farmer', count: surveyTemplates.length, icon: ListChecks, bg: '#e8ead4', color: '#3e4216' },
    { id: 'certifications', title: 'Certifications', desc: 'Training certificates a farmer can select', count: certifications.length, icon: Award, bg: '#f8ecd4', color: '#8a4e12' },
    { id: 'agents', title: 'Field staff', desc: 'Phone logins, each set to one district', count: agents.length, icon: Smartphone, bg: '#6e7330', color: '#fffaf0' },
    { id: 'processed', title: 'Processed goods', desc: 'Oils, meals, and how they are measured', count: processedProducts.length, icon: Package, bg: '#6e7330', color: '#fffaf0' },
    { id: 'releases', title: 'Phone app files', desc: 'The install file. Later updates arrive on the next sync', count: appReleases.length, icon: Download, bg: '#b06820', color: '#fffaf0' },
  ];

  return (
    <div>
      {statusMsg && (
        <div className="card" style={{ background: '#e8ead4', borderColor: '#6e7330', color: '#3e4216', padding: 12 }}>
          <strong>✅ {statusMsg}</strong>
        </div>
      )}

      {section === 'menu' && (
        <div>
          <div className="card" style={{ marginBottom: 18 }}>
            <h3 style={{ marginBottom: 4 }}>HQ Configuration Modules</h3>
            <p style={{ fontSize: 13, color: '#6b7280' }}>
              Select any setting category below to configure it on its own clean page.
            </p>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 16 }}>
            {menuCards.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSection(item.id)}
                  className="card"
                  style={{ marginBottom: 0, textAlign: 'left', cursor: 'pointer', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}
                >
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                      <div style={{ width: 46, height: 46, borderRadius: 0, background: item.bg, color: item.color, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <Icon size={22} />
                      </div>
                      <span className="badge badge-green">{item.count} items</span>
                    </div>
                    <h3 style={{ marginBottom: 6 }}>{item.title}</h3>
                    <p style={{ fontSize: 13, color: '#6b7280' }}>{item.desc}</p>
                  </div>
                  <div style={{ marginTop: 14, fontSize: 13, fontWeight: 700, color: '#6e7330' }}>Open →</div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {section !== 'menu' && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 16 }}>
          <button
            type="button"
            onClick={() => setSection('menu')}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 14px', borderRadius: 0, border: '1px solid #d1d5db', background: 'white', color: '#14110e', fontWeight: 700, fontSize: 13, cursor: 'pointer' }}
          >
            <ArrowLeft size={15} /> All HQ Settings
          </button>

          {menuCards.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setSection(m.id)}
              style={{ padding: '7px 12px', borderRadius: 0, border: section === m.id ? '1px solid #6e7330' : '1px solid #e5e7eb', background: section === m.id ? '#6e7330' : 'white', color: section === m.id ? 'white' : '#4b5563', fontWeight: 600, fontSize: 12, cursor: 'pointer' }}
            >
              {m.title}
            </button>
          ))}
        </div>
      )}

      {section === 'products' && (
        <div className="card">
          <h3>Raw Products &amp; Official Buying Prices</h3>
          <form className="inline-form" onSubmit={handleAddProduct}>
            <input className="inline-input" placeholder="Product Name (e.g. Rosella, Marula)" value={newProd.name} onChange={(e) => setNewProd({ ...newProd, name: e.target.value })} />
            <input className="inline-input" type="number" step="0.01" placeholder="Price $/kg" value={newProd.price_per_kg} onChange={(e) => setNewProd({ ...newProd, price_per_kg: e.target.value })} />
            <button className="btn-sm-green" type="submit">Add Product</button>
          </form>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Product</th><th>Price / kg</th><th style={{ width: 110 }}>Actions</th></tr></thead>
              <tbody>
                {productPage.pageRows.map((p) => {
                  const isEditing = editingProdId === p.id;
                  return (
                    <tr key={p.id}>
                      <td><strong>{p.name}</strong></td>
                      <td>
                        {isEditing ? (
                          <input className="inline-input" type="number" step="0.01" style={{ width: 100, padding: '4px 8px' }} value={editingPrice} onChange={(e) => setEditingPrice(e.target.value)} autoFocus />
                        ) : (
                          <span className="badge badge-green">${Number(p.price_per_kg).toFixed(2)}</span>
                        )}
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: 6 }}>
                          {isEditing ? (
                            <>
                              <button type="button" className="btn-del" style={{ background: '#e8ead4', color: '#3e4216' }} onClick={() => saveEditedPrice(p)}><Check size={14} /></button>
                              <button type="button" className="btn-del" style={{ background: '#e5e7eb', color: '#374151' }} onClick={() => setEditingProdId(null)}><X size={14} /></button>
                            </>
                          ) : (
                            <>
                              <button type="button" className="btn-del" style={{ background: '#e8ead4', color: '#6e7330' }} onClick={() => { setEditingProdId(p.id); setEditingPrice(String(p.price_per_kg)); }}><Pencil size={14} /></button>
                              <button type="button" className="btn-del" onClick={() => delItem(`/api/admin/products/${p.id}`)}><Trash2 size={14} /></button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <ListPager state={productPage} />
        </div>
      )}

      {section === 'inputs' && (
        <div className="card">
          <h3>Input Supply Catalog (Products Offered to Farmers)</h3>
          <form className="inline-form" onSubmit={addInputItem}>
            <input className="inline-input" placeholder="Input Name (e.g. Rosella Seed)" value={inputForm.name} onChange={(e) => setInputForm({ ...inputForm, name: e.target.value })} />
            <select className="inline-input" value={inputForm.unit} onChange={(e) => setInputForm({ ...inputForm, unit: e.target.value })}>
              <option value="kg">kg</option><option value="Litres">Litres</option><option value="Units">Units</option><option value="Seedlings">Seedlings</option><option value="Packets">Packets</option>
            </select>
            <input className="inline-input" type="number" step="0.01" placeholder="Unit Cost ($)" value={inputForm.unit_cost} onChange={(e) => setInputForm({ ...inputForm, unit_cost: e.target.value })} />
            <button className="btn-sm-green" type="submit">Add / Update Input</button>
          </form>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Input Item</th><th>Unit</th><th>Unit Cost ($)</th><th style={{ width: 70 }}></th></tr></thead>
              <tbody>
                {inputPage.pageRows.map((inp) => (
                  <tr key={inp.id}>
                    <td><strong>{inp.name}</strong></td><td><span className="badge badge-blue">{inp.unit}</span></td><td><span className="badge badge-green">${Number(inp.unit_cost || 0).toFixed(2)}</span></td>
                    <td><button className="btn-del" onClick={() => delItem(`/api/admin/inputs/${inp.id}`)}><Trash2 size={14} /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ListPager state={inputPage} />
        </div>
      )}

      {section === 'wards' && (
        <div className="card">
          <h3>Districts and wards</h3>
          <p style={{ fontSize: 13, color: '#4b5563', marginBottom: 12 }}>
            Remove a district you do not work with, or remove a single ward. Farmer records already saved are left as they are.
          </p>
          <form className="inline-form" onSubmit={addLocation}>
            <input className="inline-input" placeholder="Province" value={locForm.province} onChange={(e) => setLocForm({ ...locForm, province: e.target.value })} />
            <input className="inline-input" placeholder="District (e.g. Kadoma)" value={locForm.city} onChange={(e) => setLocForm({ ...locForm, city: e.target.value })} />
            <input className="inline-input" placeholder="Ward (e.g. Ward 3)" value={locForm.ward} onChange={(e) => setLocForm({ ...locForm, ward: e.target.value })} />
            <button className="btn-sm-green" type="submit">Add ward</button>
          </form>
          {[...new Set(locations.map((row) => row.city).filter(Boolean))].sort((a, b) => a.localeCompare(b)).map((city) => {
            const wards = locations.filter((row) => row.city === city);
            return (
              <div key={city} style={{ marginTop: 16 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                  <strong>{city}{wards[0]?.province ? ` · ${wards[0].province}` : ''}</strong>
                  <button
                    className="btn-del"
                    type="button"
                    onClick={() => {
                      if (window.confirm(`Remove ${city} and its ${wards.length} ward${wards.length === 1 ? '' : 's'} from the lists?`)) {
                        delItem(`/api/admin/locations/district/${encodeURIComponent(city)}`);
                      }
                    }}
                  >
                    Delete district
                  </button>
                </div>
                <div className="table-wrap">
                  <table>
                    <thead><tr><th>Ward</th><th style={{ width: 90 }}></th></tr></thead>
                    <tbody>
                      {wards.map((row) => (
                        <tr key={row.id}>
                          <td>{row.ward}</td>
                          <td><button className="btn-del" type="button" onClick={() => delItem(`/api/admin/locations/${row.id}`)}><Trash2 size={14} /></button></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {section === 'training' && (
        <div className="card">
          <h3>Training Topics &amp; Materials</h3>
          <form onSubmit={addTraining} style={{ marginBottom: 18 }}>
            <div className="inline-form" style={{ marginBottom: 8 }}>
              <input className="inline-input" placeholder="Topic Title" value={trainTitle} onChange={(e) => setTrainTitle(e.target.value)} />
            </div>
            <textarea className="inline-input" style={{ width: '100%', marginBottom: 8 }} rows={3} placeholder="Training lesson notes..." value={trainNotes} onChange={(e) => setTrainNotes(e.target.value)} />
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <label style={{ fontSize: 13, color: '#374151' }}>
                Upload Video / PDF / Image: <input type="file" accept="video/*,application/pdf,image/*" onChange={(e) => setTrainFile(e.target.files?.[0] || null)} />
              </label>
              <button className="btn-sm-green" type="submit" disabled={uploadingTrain}>{uploadingTrain ? 'Uploading...' : 'Add Training'}</button>
            </div>
          </form>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Topic</th><th>Notes</th><th>Attached File</th><th style={{ width: 70 }}></th></tr></thead>
              <tbody>
                {trainingPage.pageRows.map((t) => (
                  <tr key={t.id}>
                    <td><strong>{t.title}</strong></td>
                    <td style={{ fontSize: 13, maxWidth: 320 }}>{t.material_content || '-'}</td>
                    <td style={{ fontSize: 13 }}>
                      {t.material_file_url ? (
                        <a href={`${API_URL}${t.material_file_url}`} target="_blank" rel="noreferrer" style={{ color: '#6e7330', fontWeight: 600 }}>
                          {t.material_file_type?.startsWith('video/') ? '🎬 Video: ' : '📎 '}{t.material_file_name}
                        </a>
                      ) : '-'}
                    </td>
                    <td><button className="btn-del" onClick={() => delItem(`/api/admin/trainings/${t.id}`)}><Trash2 size={14} /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ListPager state={trainingPage} />
        </div>
      )}

      {section === 'surveys' && (
        <div className="card">
          <h3>Survey questions</h3>
          <p style={{ fontSize: 13, color: '#4b5563', marginBottom: 12 }}>
            Upload an Excel or CSV file, or type the questions below. Put the question in one column and the answers to choose in the next, separated by commas. The phone shows those answers as buttons the next time it is online.
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', marginBottom: 14 }}>
            <button className="btn-sm-green" type="button" onClick={downloadSurveySample} style={{ background: '#fffaf0', color: '#14110e' }}>Download sample</button>
            <label className="btn-sm-green" style={{ cursor: 'pointer' }}>
              Upload Excel
              <input type="file" accept=".xlsx,.xls,.csv" style={{ display: 'none' }} onChange={uploadSurveyFile} />
            </label>
          </div>
          <form onSubmit={addSurvey} style={{ marginBottom: 18 }}>
            <input className="inline-input" style={{ width: '100%', marginBottom: 8 }} placeholder="Survey name" value={surveyTitle} onChange={(e) => setSurveyTitle(e.target.value)} />
            <textarea className="inline-input" style={{ width: '100%', marginBottom: 8 }} rows={6} placeholder={'How is the crop?: Good, Average, Poor\nAny pests seen?'} value={surveyQuestions} onChange={(e) => setSurveyQuestions(e.target.value)} />
            <button className="btn-sm-green" type="submit">Save survey</button>
          </form>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Survey</th><th>Questions</th><th style={{ width: 70 }}></th></tr></thead>
              <tbody>
                {surveyPage.pageRows.map((row) => {
                  let questions = [];
                  try {
                    const parsed = typeof row.questions === 'string' ? JSON.parse(row.questions) : row.questions;
                    questions = Array.isArray(parsed) ? parsed : [];
                  } catch {
                    questions = [];
                  }
                  return (
                    <tr key={row.id}>
                      <td><strong>{row.title}</strong></td>
                      <td>
                        {questions.length === 0 && 'No questions'}
                        {questions.slice(0, 6).map((question, index) => {
                          const label = typeof question === 'string' ? question : question?.label;
                          const options = Array.isArray(question?.options) ? question.options.filter(Boolean) : [];
                          return (
                            <div key={`${label}-${index}`} style={{ fontSize: 13, marginBottom: 4 }}>
                              {index + 1}. {label}
                              {options.length ? ` — ${options.join(', ')}` : ''}
                            </div>
                          );
                        })}
                        {questions.length > 6 && <div style={{ fontSize: 12, color: '#6b7280' }}>+ {questions.length - 6} more</div>}
                      </td>
                      <td><button className="btn-del" type="button" onClick={() => delItem(`/api/admin/surveys/${row.id}`)}><Trash2 size={14} /></button></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <ListPager state={surveyPage} />
        </div>
      )}

      {section === 'clusters' && (
        <div className="card">
          <h3>Clusters</h3>
          <p style={{ fontSize: 13, color: '#4b5563', marginBottom: 12 }}>
            A cluster is a group of farmers inside one ward. For example, Ward 1 in Kadoma can be split into several clusters, and each cluster has its own leader. The phone only shows the clusters for the ward being registered.
          </p>
          <form className="inline-form" onSubmit={addCluster}>
            <select className="inline-input" value={clusterForm.company} onChange={(e) => setClusterForm({ ...clusterForm, company: e.target.value })}>
              <option>Organic Africa</option>
              <option>{"B'Ayoba"}</option>
              <option>KaZa</option>
            </select>
            <select className="inline-input" value={clusterForm.city} onChange={(e) => setClusterForm({ ...clusterForm, city: e.target.value, ward: '' })}>
              <option value="">District</option>
              {[...new Set(locations.map((row) => row.city).filter(Boolean))].sort((a, b) => a.localeCompare(b)).map((city) => (
                <option key={city} value={city}>{city}</option>
              ))}
            </select>
            <select className="inline-input" value={clusterForm.ward} onChange={(e) => setClusterForm({ ...clusterForm, ward: e.target.value })}>
              <option value="">Ward</option>
              {[...new Set(locations.filter((row) => row.city === clusterForm.city).map((row) => row.ward).filter(Boolean))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true })).map((ward) => (
                <option key={ward} value={ward}>{ward}</option>
              ))}
            </select>
            <input className="inline-input" placeholder="Cluster name" value={clusterForm.name} onChange={(e) => setClusterForm({ ...clusterForm, name: e.target.value })} />
            <input className="inline-input" placeholder="Cluster leader" value={clusterForm.leader_name} onChange={(e) => setClusterForm({ ...clusterForm, leader_name: e.target.value })} />
            <button className="btn-sm-green" type="submit">Save cluster</button>
          </form>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Company</th><th>District</th><th>Ward</th><th>Cluster</th><th>Leader</th><th style={{ width: 70 }}></th></tr></thead>
              <tbody>
                {clusters.map((row) => (
                  <tr key={row.id}>
                    <td>{row.company}</td>
                    <td>{row.city}</td>
                    <td>{row.ward}</td>
                    <td><strong>{row.name}</strong></td>
                    <td>{row.leader_name}</td>
                    <td><button className="btn-del" type="button" onClick={() => delItem(`/api/admin/clusters/${row.id}`)}><Trash2 size={14} /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {section === 'certifications' && (
        <div className="card">
          <h3>Certifications</h3>
          <p style={{ fontSize: 13, color: '#4b5563', marginBottom: 12 }}>
            These names appear on the phone when a farmer is registered. The officer selects the ones that farmer has been trained on.
          </p>
          <form className="inline-form" onSubmit={addCertification}>
            <input className="inline-input" placeholder="Certification name" value={certName} onChange={(e) => setCertName(e.target.value)} />
            <button className="btn-sm-green" type="submit">Add certification</button>
          </form>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Certification</th><th style={{ width: 70 }}></th></tr></thead>
              <tbody>
                {certPage.pageRows.map((row) => (
                  <tr key={row.id}>
                    <td><strong>{row.name}</strong></td>
                    <td><button className="btn-del" type="button" onClick={() => delItem(`/api/admin/certifications/${row.id}`)}><Trash2 size={14} /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ListPager state={certPage} />
        </div>
      )}

      {section === 'agents' && (
        <div className="card">
          <h3>Field logins</h3>
          <p style={{ fontSize: 13, color: '#4b5563', marginBottom: 12 }}>
            Add each person by name and PIN, and choose the district this login belongs to. They sign in with that name and PIN. The phone no longer asks them to pick a district.
          </p>
          <form className="inline-form" onSubmit={addAgent}>
            <input className="inline-input" placeholder="Person's name" value={agentForm.full_name} onChange={(e) => setAgentForm({ ...agentForm, full_name: e.target.value })} />
            <input className="inline-input" placeholder="PIN" value={agentForm.password} onChange={(e) => setAgentForm({ ...agentForm, password: e.target.value })} />
            <select className="inline-input" value={agentForm.city} onChange={(e) => setAgentForm({ ...agentForm, city: e.target.value })}>
              <option value="">District</option>
              {[...new Set(locations.map((row) => row.city).filter(Boolean))].sort((a, b) => a.localeCompare(b)).map((name) => (
                <option key={name} value={name}>{name}</option>
              ))}
            </select>
            <button className="btn-sm-green" type="submit">Save field login</button>
          </form>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Name</th><th>Signs in as</th><th>District</th><th>PIN</th><th style={{ width: 70 }}></th></tr></thead>
              <tbody>
                {agentPage.pageRows.map((a) => (
                  <tr key={a.id}>
                    <td><strong>{a.full_name || a.username}</strong></td>
                    <td><span className="code-pill">{a.username}</span></td>
                    <td>{a.city || 'Not set'}</td>
                    <td><code>{a.password}</code></td>
                    <td><button className="btn-del" onClick={() => delItem(`/api/admin/agents/${a.id}`)}><Trash2 size={14} /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ListPager state={agentPage} />
        </div>
      )}

      {section === 'processed' && (
        <div className="card">
          <h3>Processed Products (Value-Added)</h3>
          <form className="inline-form" onSubmit={addProcessedProduct}>
            <input className="inline-input" placeholder="Processed Item (e.g. Rosella Oil)" value={procProdForm.name} onChange={(e) => setProcProdForm({ ...procProdForm, name: e.target.value })} />
            <select className="inline-input" value={procProdForm.source_crop} onChange={(e) => setProcProdForm({ ...procProdForm, source_crop: e.target.value })}>
              <option value="">-- Source Crop --</option>
              {products.map((p) => <option key={p.id} value={p.name}>{p.name}</option>)}
            </select>
            <select className="inline-input" value={procProdForm.unit} onChange={(e) => setProcProdForm({ ...procProdForm, unit: e.target.value })}>
              <option value="Litres">Litres</option><option value="kg">kg</option><option value="Bottles">Bottles</option><option value="Packets">Packets</option>
            </select>
            <button className="btn-sm-green" type="submit">Add Processed Product</button>
          </form>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Processed Product</th><th>From Crop</th><th>Unit</th><th style={{ width: 70 }}></th></tr></thead>
              <tbody>
                {processedPage.pageRows.map((pp) => (
                  <tr key={pp.id}>
                    <td><strong>{pp.name}</strong></td><td>{pp.source_crop}</td><td><span className="badge badge-blue">{pp.unit}</span></td>
                    <td><button className="btn-del" onClick={() => delItem(`/api/admin/processed-products/${pp.id}`)}><Trash2 size={14} /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ListPager state={processedPage} />
        </div>
      )}

      {section === 'releases' && (
        <div className="card">
          <h3>Phone app files</h3>
          <div style={{ background: '#f7f8f2', border: '1px solid #6e7330', borderRadius: 0, padding: 16, marginBottom: 18, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
            <div>
              <div style={{ fontSize: 12, fontWeight: 700, color: '#3e4216' }}>LATEST PHONE APP</div>
              <div style={{ fontSize: 18, fontWeight: 800, color: '#14110e', marginTop: 2 }}>
                {latestRelease ? `Organic Africa v${latestRelease.version}` : 'Phone page (v1.0.0)'}
              </div>
              <div style={{ fontSize: 12, color: '#4b5563', marginTop: 2 }}>
                {latestRelease ? `${latestRelease.release_notes || 'Latest build'} • ${latestRelease.file_size_mb} MB` : 'No .apk uploaded yet — clicking Download opens the instant Phone PWA Installer (/app/).'}
              </div>
            </div>
            <a href={`${API_URL}/download/latest.apk`} className="btn-sm-green" style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 6, padding: '11px 16px' }}>
              <Download size={16} /> Download Latest {latestRelease ? `v${latestRelease.version}` : 'App'}
            </a>
          </div>
          <form onSubmit={publishRelease} style={{ marginBottom: 18 }}>
            <div className="inline-form" style={{ marginBottom: 8 }}>
              <input className="inline-input" placeholder="New Version (e.g. 1.1.0)" value={relVersion} onChange={(e) => setRelVersion(e.target.value)} />
              <input className="inline-input" style={{ flex: 2 }} placeholder="Release Notes" value={relNotes} onChange={(e) => setRelNotes(e.target.value)} />
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <label style={{ fontSize: 13, color: '#374151' }}>
                Select Android Build (<code>.apk</code>): <input type="file" accept=".apk,application/vnd.android.package-archive" onChange={(e) => setRelFile(e.target.files?.[0] || null)} />
              </label>
              <button className="btn-sm-green" type="submit" disabled={uploadingRel}>{uploadingRel ? 'Uploading APK...' : 'Publish New Release'}</button>
            </div>
          </form>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Version</th><th>File</th><th>Size</th><th>Release Notes</th><th>Download</th><th style={{ width: 70 }}></th></tr></thead>
              <tbody>
                {releasePage.pageRows.map((r) => (
                  <tr key={r.id}>
                    <td><span className="code-pill">v{r.version}</span></td><td>{r.file_name}</td><td>{r.file_size_mb} MB</td><td style={{ fontSize: 13 }}>{r.release_notes || '-'}</td>
                    <td><a href={`${API_URL}${r.file_url}`} download style={{ color: '#6e7330', fontWeight: 600, fontSize: 13 }}>Download</a></td>
                    <td><button className="btn-del" onClick={() => delItem(`/api/admin/app-releases/${r.id}`)}><Trash2 size={14} /></button></td>
                  </tr>
                ))}
                {appReleases.length === 0 && <tr><td colSpan="6">No APK builds uploaded yet.</td></tr>}
              </tbody>
            </table>
          </div>
          <ListPager state={releasePage} />
        </div>
      )}
    </div>
  );
}