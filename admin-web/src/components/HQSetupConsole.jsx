import { useState } from 'react';
import {
  Trash2,
  Pencil,
  Check,
  X,
  ArrowLeft,
  DollarSign,
  MapPin,
  GraduationCap,
  Smartphone,
  Package,
  Factory,
  Download,
  Sprout,
  Wallet,
} from 'lucide-react';
import { API_URL } from '../config';
import { api } from '../api';
import { FINAL_HUBS } from '../utils/aggregation';
import ListPager, { usePagedRows } from './ListPager';
import BuyerCashPanel from './BuyerCashPanel';

export default function HQSetupConsole({
  actorRole = 'admin',
  config,
  onUpdated,
  floats = [],
  purchases = [],
  cities = [],
  city = 'ALL',
}) {
  const locations = Array.isArray(config?.locations) ? config.locations : [];
  const wardHubs = Array.isArray(config?.wardHubs) ? config.wardHubs : [];
  const products = Array.isArray(config?.products) ? config.products : [];
  const processedProducts = Array.isArray(config?.processedProducts) ? config.processedProducts : [];
  const inputCatalog = Array.isArray(config?.inputCatalog) ? config.inputCatalog : [];
  const trainings = Array.isArray(config?.trainings) ? config.trainings : [];
  const agents = Array.isArray(config?.agents) ? config.agents : [];
  const appReleases = Array.isArray(config?.appReleases) ? config.appReleases : [];
  const productPage = usePagedRows(products, 'products');
  const inputPage = usePagedRows(inputCatalog, 'inputs');
  const locationPage = usePagedRows(locations, 'wards');
  const wardHubPage = usePagedRows(wardHubs, 'ward-hubs');
  const trainingPage = usePagedRows(trainings, 'training');
  const agentPage = usePagedRows(agents, 'agents');
  const processedPage = usePagedRows(processedProducts, 'processed');
  const releasePage = usePagedRows(appReleases, 'releases');

  const [section, setSection] = useState('menu');
  const [statusMsg, setStatusMsg] = useState('');

  const [newProd, setNewProd] = useState({ name: '', price_per_kg: '' });
  const [editingProdId, setEditingProdId] = useState(null);
  const [editingPrice, setEditingPrice] = useState('');

  const [locForm, setLocForm] = useState({ province: '', city: '', ward: '' });
  const [hubForm, setHubForm] = useState({ city: '', name: '' });

  const [trainTitle, setTrainTitle] = useState('');
  const [trainNotes, setTrainNotes] = useState('');
  const [trainFile, setTrainFile] = useState(null);
  const [uploadingTrain, setUploadingTrain] = useState(false);

  const [agentForm, setAgentForm] = useState({ full_name: '', password: '' });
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

  const addAgent = async (e) => {
    e.preventDefault();
    if (!agentForm.full_name.trim() || !agentForm.password) {
      alert('Enter the person\'s name and a PIN.');
      return;
    }
    const ok = await requestJson('/api/admin/agents', 'POST', { full_name: agentForm.full_name.trim(), password: agentForm.password }, `Saved field login for ${agentForm.full_name.trim()}.`);
    if (ok) setAgentForm({ full_name: '', password: '' });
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
        showSuccess(`Published AgroSphere v${relVersion}!`);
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

  const delItem = async (path) => {
    await api(path, { method: 'DELETE' });
    onUpdated();
  };

  const uniqueCities = Object.values(
    locations.reduce((acc, l) => {
      if (l.city && !acc[l.city]) acc[l.city] = l;
      return acc;
    }, {})
  );

  const latestRelease = appReleases[0] || null;

  const menuCards = [
    { id: 'cash', title: 'Buyer Cash', desc: 'Cash given to a person for the district they are going to', count: floats.length, icon: Wallet, bg: '#fef3c7', color: '#b45309' },
    { id: 'products', title: 'Raw Products & Prices', desc: 'Set official crops & $/kg buying rates', count: products.length, icon: DollarSign, bg: '#ecfdf5', color: '#14452b' },
    { id: 'inputs', title: 'Input Supply Catalog', desc: 'Set seeds, compost & tools offered', count: inputCatalog.length, icon: Sprout, bg: '#d1fae5', color: '#047857' },
    { id: 'wards', title: 'Provinces, Cities & Wards', desc: 'Manage geographical hierarchy', count: locations.length, icon: MapPin, bg: '#eff6ff', color: '#1d4ed8' },
    { id: 'training', title: 'Training & Materials', desc: 'Upload videos, PDFs & lesson notes', count: trainings.length, icon: GraduationCap, bg: '#f5f3ff', color: '#6d28d9' },
    { id: 'agents', title: 'Field Logins', desc: 'Each person signs in by name, then picks a district or final hub', count: agents.length, icon: Smartphone, bg: '#fffbeb', color: '#b45309' },
    { id: 'processed', title: 'Processed Products', desc: 'Define oils, powders & output units', count: processedProducts.length, icon: Package, bg: '#f0fdfa', color: '#0f766e' },
    { id: 'centers', title: 'Aggregation Hubs', desc: 'Ward hubs plus the company final hubs', count: wardHubs.length + FINAL_HUBS.length, icon: Factory, bg: '#f3f4f6', color: '#374151' },
    { id: 'releases', title: 'Mobile App Releases (APK)', desc: 'First-install file. Phones refresh software without a new download', count: appReleases.length, icon: Download, bg: '#dbeafe', color: '#1e40af' },
  ];

  return (
    <div>
      {statusMsg && (
        <div className="card" style={{ background: '#d1fae5', borderColor: '#16a34a', color: '#065f46', padding: 12 }}>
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
            {menuCards.filter((item) => item.id !== 'wards' || actorRole === 'super_admin').map((item) => {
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
                      <div style={{ width: 46, height: 46, borderRadius: 12, background: item.bg, color: item.color, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <Icon size={22} />
                      </div>
                      <span className="badge badge-green">{item.count} items</span>
                    </div>
                    <h3 style={{ marginBottom: 6 }}>{item.title}</h3>
                    <p style={{ fontSize: 13, color: '#6b7280' }}>{item.desc}</p>
                  </div>
                  <div style={{ marginTop: 14, fontSize: 13, fontWeight: 700, color: '#245c3c' }}>{item.id === 'cash' ? 'Open cash book →' : 'Open Settings →'}</div>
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
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 14px', borderRadius: 10, border: '1px solid #d1d5db', background: 'white', color: '#14452b', fontWeight: 700, fontSize: 13, cursor: 'pointer' }}
          >
            <ArrowLeft size={15} /> All HQ Settings
          </button>

          {menuCards.filter((item) => item.id !== 'wards' || actorRole === 'super_admin').map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setSection(m.id)}
              style={{ padding: '7px 12px', borderRadius: 999, border: section === m.id ? '1px solid #245c3c' : '1px solid #e5e7eb', background: section === m.id ? '#245c3c' : 'white', color: section === m.id ? 'white' : '#4b5563', fontWeight: 600, fontSize: 12, cursor: 'pointer' }}
            >
              {m.title}
            </button>
          ))}
        </div>
      )}

      {section === 'cash' && (
        <BuyerCashPanel
          floats={floats}
          purchases={purchases}
          cities={cities}
          agents={agents}
          city={city}
          onChanged={onUpdated}
        />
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
                              <button type="button" className="btn-del" style={{ background: '#d1fae5', color: '#065f46' }} onClick={() => saveEditedPrice(p)}><Check size={14} /></button>
                              <button type="button" className="btn-del" style={{ background: '#e5e7eb', color: '#374151' }} onClick={() => setEditingProdId(null)}><X size={14} /></button>
                            </>
                          ) : (
                            <>
                              <button type="button" className="btn-del" style={{ background: '#dbeafe', color: '#1d4ed8' }} onClick={() => { setEditingProdId(p.id); setEditingPrice(String(p.price_per_kg)); }}><Pencil size={14} /></button>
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

      {section === 'wards' && actorRole === 'super_admin' && (
        <div className="card">
          <h3>Provinces, Cities &amp; Wards</h3>
          <form className="inline-form" onSubmit={addLocation}>
            <input className="inline-input" placeholder="Province" value={locForm.province} onChange={(e) => setLocForm({ ...locForm, province: e.target.value })} />
            <input className="inline-input" placeholder="City (e.g. Kadoma)" value={locForm.city} onChange={(e) => setLocForm({ ...locForm, city: e.target.value })} />
            <input className="inline-input" placeholder="Ward (e.g. Ward 3)" value={locForm.ward} onChange={(e) => setLocForm({ ...locForm, ward: e.target.value })} />
            <button className="btn-sm-green" type="submit">Add Ward</button>
          </form>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Province</th><th>City</th><th>Ward</th><th style={{ width: 70 }}></th></tr></thead>
              <tbody>
                {locationPage.pageRows.map((l) => (
                  <tr key={l.id}>
                    <td>{l.province}</td><td><strong>{l.city}</strong></td><td>{l.ward}</td>
                    <td><button className="btn-del" onClick={() => delItem(`/api/admin/locations/${l.id}`)}><Trash2 size={14} /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ListPager state={locationPage} />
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
                        <a href={`${API_URL}${t.material_file_url}`} target="_blank" rel="noreferrer" style={{ color: '#1565c0', fontWeight: 600 }}>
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

      {section === 'agents' && (
        <div className="card">
          <h3>Field logins</h3>
          <p style={{ fontSize: 13, color: '#4b5563', marginBottom: 12 }}>
            Add each person by name and PIN. They sign in as themselves, then choose a district or a final hub for that day. Buying, loading, offloading, cleaning, oil extraction, and dispatch are saved under that name.
          </p>
          <form className="inline-form" onSubmit={addAgent}>
            <input className="inline-input" placeholder="Person's name" value={agentForm.full_name} onChange={(e) => setAgentForm({ ...agentForm, full_name: e.target.value })} />
            <input className="inline-input" placeholder="PIN" value={agentForm.password} onChange={(e) => setAgentForm({ ...agentForm, password: e.target.value })} />
            <button className="btn-sm-green" type="submit">Save field login</button>
          </form>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Name</th><th>Signs in as</th><th>PIN</th><th style={{ width: 70 }}></th></tr></thead>
              <tbody>
                {agentPage.pageRows.map((a) => (
                  <tr key={a.id}>
                    <td><strong>{a.full_name || a.username}</strong></td>
                    <td><span className="code-pill">{a.username}</span></td>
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

      {section === 'centers' && (
        <div className="card">
          <h3>Aggregation hubs</h3>
          <p style={{ fontSize: 13, color: '#4b5563', marginBottom: 12 }}>
            A district can have one ward hub or several. Wards in that district can all offload into the same ward hub, and the hub keeps one combined weight. That combined weight is what is loaded to a final hub. The final hubs are fixed for the company.
          </p>
          <form className="inline-form" onSubmit={async (e) => {
            e.preventDefault();
            if (!hubForm.city || !hubForm.name.trim()) {
              alert('Choose the district and name the ward hub.');
              return;
            }
            const ok = await requestJson('/api/admin/ward-hubs', 'POST', { city: hubForm.city, name: hubForm.name.trim() }, `Added ${hubForm.name.trim()}.`);
            if (ok) setHubForm({ city: '', name: '' });
          }}>
            <select className="inline-input" value={hubForm.city} onChange={(e) => setHubForm({ ...hubForm, city: e.target.value })}>
              <option value="">-- District --</option>
              {uniqueCities.map((row) => <option key={row.city} value={row.city}>{row.city}</option>)}
            </select>
            <input className="inline-input" placeholder="Ward hub name" value={hubForm.name} onChange={(e) => setHubForm({ ...hubForm, name: e.target.value })} />
            <button className="btn-sm-green" type="submit">Add ward hub</button>
          </form>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Hub</th><th>Level</th><th>District</th><th style={{ width: 70 }}></th></tr></thead>
              <tbody>
                {wardHubPage.pageRows.map((hub) => (
                  <tr key={`ward-hub-${hub.id}`}>
                    <td><strong>{hub.name}</strong></td>
                    <td>Ward</td>
                    <td>{hub.city}</td>
                    <td><button className="btn-del" onClick={() => delItem(`/api/admin/ward-hubs/${hub.id}`)}><Trash2 size={14} /></button></td>
                  </tr>
                ))}
                {wardHubs.length === 0 && <tr><td colSpan="4">No ward hub yet. Add one for the district.</td></tr>}
              </tbody>
            </table>
          </div>
          <ListPager state={wardHubPage} />
          <div className="table-wrap" style={{ marginTop: 16 }}>
            <table>
              <thead><tr><th>Hub</th><th>Level</th><th>District</th></tr></thead>
              <tbody>
                {FINAL_HUBS.map((name) => (
                  <tr key={name}>
                    <td><strong>{name}</strong></td>
                    <td>Final</td>
                    <td>Company hub</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {section === 'releases' && (
        <div className="card">
          <h3>Mobile App Releases &amp; APK Distribution</h3>
          <div style={{ background: '#ecfdf5', border: '1px solid #16a34a', borderRadius: 12, padding: 16, marginBottom: 18, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
            <div>
              <div style={{ fontSize: 12, fontWeight: 700, color: '#065f46' }}>LATEST AVAILABLE MOBILE APP</div>
              <div style={{ fontSize: 18, fontWeight: 800, color: '#14452b', marginTop: 2 }}>
                {latestRelease ? `AgroSphere v${latestRelease.version} (.apk)` : 'AgroSphere PWA (v1.0.0)'}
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
                    <td><a href={`${API_URL}${r.file_url}`} download style={{ color: '#1565c0', fontWeight: 600, fontSize: 13 }}>Download</a></td>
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