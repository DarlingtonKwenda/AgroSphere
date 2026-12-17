import { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  Users,
  ShoppingCart,
  Map as MapIcon,
  GraduationCap,
  RefreshCw,
  Search,
  Download,
  Sprout,
  Upload,
  ClipboardList,
  FileSignature,
  ListChecks,
  Award,
  Shield,
  LogOut,
  MoreVertical,
  FileSpreadsheet,
  DollarSign,
  MapPin,
  Smartphone,
  Package,
  Factory,
} from 'lucide-react';
import { API_URL } from './config';
import { api } from './api';
import AdminLogin from './components/AdminLogin';
import AdminUsers, { PasswordChange } from './components/AdminUsers';
import ExcelExportBar from './components/ExcelExportBar';
import { filterByDateRange, getRecordDateStr } from './utils/exportExcel';
import { PROCESS_LINES } from './utils/processLines';
import ExcelImportPage from './components/ExcelImportPage';
import TabKpis from './components/TabKpis';
import OverviewSection from './components/Charts';
import HQSetupConsole from './components/HQSetupConsole';
import {
  FarmersTable,
  InputSupplyTable,
  BuyingTable,
  MappingTable,
  TrainingTable,
  FieldActivitiesTable,
  ClusterContracts,
  SurveysTable,
  ProcessingTable,
} from './components/DataTables';

function searchText(value, seen = new Set()) {
  if (value == null) return '';
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'object') {
    if (seen.has(value)) return '';
    seen.add(value);
    if (Array.isArray(value)) return value.map((item) => searchText(item, seen)).join(' ');
    const named = `${value.first_name || ''} ${value.surname || ''}`.trim();
    return `${named} ${Object.values(value).map((item) => searchText(item, seen)).join(' ')}`;
  }
  return String(value);
}

function recordMatchesSearch(row, query) {
  if (!query) return true;
  const text = searchText(row).toLowerCase();
  return query.split(/\s+/).filter(Boolean).every((word) => text.includes(word));
}

function workingCityOf(user) {
  if (!user) return '';
  if (user.workingCity) return user.workingCity;
  return user.role === 'super_admin' ? 'ALL' : (user.homeCity || '');
}

function ModuleUpload({ onClick }) {
  return (
    <div style={{ margin: '0 0 12px' }}>
      <button type="button" className="btn-sm-green" onClick={onClick}>Upload Excel</button>
    </div>
  );
}

const ROLE_LABEL = {
  super_admin: 'ICT super admin',
  org_admin: 'Organisational admin',
  admin: 'District admin',
};

export default function App() {
  const [auth, setAuth] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [tab, setTab] = useState('overview');
  const [importFocus, setImportFocus] = useState('farmers');
  const [cornerOpen, setCornerOpen] = useState(false);
  const [setupSection, setSetupSection] = useState('menu');

  useEffect(() => {
    if (tab === 'aggregation') setTab('overview');
  }, [tab]);
  const [search, setSearch] = useState('');
  const [selectedCity, setSelectedCity] = useState('');
  const [selectedProduct, setSelectedProduct] = useState('ALL');
  const [selectedCompany, setSelectedCompany] = useState('ALL');
  const [rangeMode, setRangeMode] = useState('all');
  const [fromDate, setFromDate] = useState(() => {
    const start = new Date();
    start.setDate(start.getDate() - 7);
    return getRecordDateStr(start);
  });
  const [toDate, setToDate] = useState(() => getRecordDateStr(new Date()));
  const [connError, setConnError] = useState('');

  const [data, setData] = useState({
    cities: [],
    analytics: {
      totalFarmers: 0,
      totalMappings: 0,
      totalPurchases: 0,
      totalBags: 0,
      totalInputs: 0,
      totalWeightKg: 0,
      totalSpentUsd: 0,
      totalTrainings: 0,
      totalBatches: 0,
    },
    farmers: [],
    mappings: [],
    purchases: [],
    bags: [],
    inputSupplies: [],
    trainings: [],
    fieldActivities: [],
    contracts: [],
    surveys: [],
    loadings: [],
    offloads: [],
    cleanings: [],
    extractions: [],
    dispatches: [],
  });

  const [config, setConfig] = useState({
    locations: [],
    wardHubs: [],
    products: [],
    processedProducts: [],
    processingCenters: [],
    inputCatalog: [],
    trainings: [],
    surveyTemplates: [],
    certifications: [],
    clusters: [],
    agents: [],
    appReleases: [],
  });

  const applyUser = (user) => {
    setAuth(user);
    setSelectedCity(workingCityOf(user));
  };

  const fetchDashboard = async (cityFilter = selectedCity) => {
    try {
      const res = await api(`/api/dashboard?city=${encodeURIComponent(cityFilter)}`);
      if (res.status === 401) {
        setAuth(null);
        return;
      }
      if (!res.ok) throw new Error('Backend error');
      const json = await res.json();
      if (json && json.analytics) {
        setData(json);
        setConnError('');
      }
    } catch {
      setConnError('Cannot reach backend server');
    }
  };

  const fetchConfig = async () => {
    try {
      const res = await api('/api/admin/config');
      if (res.status === 401) {
        setAuth(null);
        return;
      }
      if (!res.ok) return;
      const json = await res.json();
      setConfig({
        locations: json.locations || [],
        wardHubs: json.wardHubs || [],
        products: json.products || [],
        processedProducts: json.processedProducts || [],
        processingCenters: json.processingCenters || [],
        inputCatalog: json.inputCatalog || [],
        trainings: json.trainings || [],
        surveyTemplates: json.surveyTemplates || [],
        certifications: json.certifications || [],
        clusters: json.clusters || [],
        agents: json.agents || [],
        appReleases: json.appReleases || [],
      });
    } catch {
      // handled by connError
    }
  };

  useEffect(() => {
    api('/api/admin/me')
      .then(async (res) => {
        if (!res.ok) return;
        const json = await res.json();
        applyUser(json.user);
      })
      .catch(() => {})
      .finally(() => setAuthReady(true));
  }, []);

  useEffect(() => {
    if (!auth || !selectedCity) return undefined;
    fetchDashboard(selectedCity);
    fetchConfig();
    const timer = setInterval(() => fetchDashboard(selectedCity), 5000);
    return () => clearInterval(timer);
  }, [selectedCity, auth?.id]);

  const switchDistrict = async (city) => {
    const res = await api('/api/admin/session', {
      method: 'PUT',
      body: JSON.stringify({ workingCity: city }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setConnError(json.error || 'Could not switch district.');
      return;
    }
    applyUser(json.user);
  };

  const openUpload = (type) => {
    setImportFocus(type);
    setTab('import');
  };

  const signOut = async () => {
    await api('/api/admin/logout', { method: 'POST' }).catch(() => {});
    setAuth(null);
    setShowPassword(false);
    setTab('overview');
  };

  const q = search.trim().toLowerCase();
  const match = (obj) => recordMatchesSearch(obj, q);
  const cropOf = (row) => String(row?.produce_name || row?.crop_name || row?.crop || row?.raw_crop || row?.processed_product || '').trim();
  const sameProduct = (row) => selectedProduct === 'ALL' || cropOf(row).toLowerCase() === selectedProduct.toLowerCase();
  const productNames = [...new Set([
    ...(config.products || []).filter((item) => selectedCompany === 'ALL' || item.company === selectedCompany).map((item) => item.name),
    ...(selectedCompany === 'ALL' ? (data.purchases || []).map((item) => item.produce_name) : []),
    ...(selectedCompany === 'ALL' ? (data.cleanings || []).map((item) => item.produce_name) : []),
    ...(selectedCompany === 'ALL' ? PROCESS_LINES.map((line) => line.crop) : []),
  ].filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const scopedPurchases = (data.purchases || []).filter(sameProduct);
  const cropFarmers = new Set(scopedPurchases.map((item) => item.farmer_code).filter(Boolean));
  const linkedToCrop = (rows) => (selectedProduct === 'ALL'
    ? rows
    : rows.filter((row) => sameProduct(row) || (row.farmer_code && cropFarmers.has(row.farmer_code))));
  const byDate = (rows, pickDate) => filterByDateRange(rows, pickDate, rangeMode, fromDate, toDate);
  const companyOf = (farmer) => (Array.isArray(farmer?.memberships) ? farmer.memberships : []).map((item) => item.company);
  const companyFarmers = new Set(
    (data.farmers || [])
      .filter((farmer) => selectedCompany === 'ALL' || companyOf(farmer).includes(selectedCompany))
      .map((farmer) => farmer.farmer_code)
      .filter(Boolean)
  );
  const productOwners = new Map();
  (config.products || []).forEach((item) => {
    const key = String(item.name || '').trim().toLowerCase();
    if (!key || !item.company) return;
    const owners = productOwners.get(key) || new Set();
    owners.add(item.company);
    productOwners.set(key, owners);
  });
  const inCompany = (row) => {
    if (selectedCompany === 'ALL') return true;
    if (row?.company) return row.company === selectedCompany;
    const crop = cropOf(row).toLowerCase();
    const owners = crop ? productOwners.get(crop) : null;
    if (owners && owners.size) return owners.has(selectedCompany);
    if (companyOf(row).includes(selectedCompany)) return true;
    return Boolean(row?.farmer_code && companyFarmers.has(row.farmer_code));
  };
  const scoped = {
    ...data,
    farmers: (data.farmers || []).filter((farmer) => selectedCompany === 'ALL' || companyOf(farmer).includes(selectedCompany)),
    purchases: byDate(scopedPurchases, (row) => row.purchased_at || row.created_at).filter(inCompany),
    bags: byDate((data.bags || []).filter(sameProduct), (row) => row.created_at).filter(inCompany),
    inputSupplies: byDate(linkedToCrop(data.inputSupplies || []), (row) => row.supplied_at || row.created_at).filter(inCompany),
    mappings: byDate(linkedToCrop(data.mappings || []), (row) => row.created_at).filter(inCompany),
    trainings: byDate(linkedToCrop(data.trainings || []), (row) => row.training_date || row.created_at).filter(inCompany),
    fieldActivities: byDate(linkedToCrop(data.fieldActivities || []), (row) => row.activity_date || row.created_at).filter(inCompany),
    contracts: byDate(linkedToCrop(data.contracts || []), (row) => row.signed_at || row.created_at).filter(inCompany),
    surveys: byDate(linkedToCrop(data.surveys || []), (row) => row.created_at).filter(inCompany),
    processing: byDate((data.processing || []).filter(sameProduct), (row) => row.worked_on || row.created_at).filter(inCompany),
    processingSteps: byDate((data.processingSteps || []).filter(sameProduct), (row) => row.worked_on || row.created_at).filter(inCompany),
    loadings: byDate((data.loadings || []).filter(sameProduct), (row) => row.loaded_at || row.created_at).filter(inCompany),
    offloads: byDate((data.offloads || []).filter(sameProduct), (row) => row.created_at).filter(inCompany),
    cleanings: byDate((data.cleanings || []).filter(sameProduct), (row) => row.cleaned_at || row.created_at).filter(inCompany),
    extractions: byDate((data.extractions || []).filter(sameProduct), (row) => row.processed_at || row.created_at).filter(inCompany),
    dispatches: byDate((data.dispatches || []).filter(sameProduct), (row) => row.dispatched_at || row.created_at).filter(inCompany),
    cashPurchases: data.purchases || [],
  };
  scoped.analytics = {
    ...data.analytics,
    totalFarmers: scoped.farmers.length,
    totalMappings: scoped.mappings.length,
    totalPurchases: scoped.purchases.length,
    totalBags: scoped.bags.length,
    totalInputs: scoped.inputSupplies.length,
    totalWeightKg: scoped.purchases.reduce((sum, row) => sum + Number(row.weight_kg || 0), 0),
    totalSpentUsd: scoped.purchases.reduce((sum, row) => sum + Number(row.total_payment || 0), 0),
    totalTrainings: scoped.trainings.length,
  };

  const farmersFiltered = scoped.farmers.filter(match);
  const inputsFiltered = scoped.inputSupplies.filter(match);
  const purchasesFiltered = scoped.purchases.filter(match);
  const bagsFiltered = scoped.bags.filter(match);
  const mappingsFiltered = scoped.mappings.filter(match);
  const trainingsFiltered = scoped.trainings.filter(match);
  const activitiesFiltered = scoped.fieldActivities.filter(match);
  const surveysFiltered = (scoped.surveys || []).filter(match);
  const processingFiltered = (scoped.processingSteps || []).filter(match);

  const farmerTotals = {};
  for (const p of scoped.purchases) {
    if (!farmerTotals[p.farmer_code]) {
      farmerTotals[p.farmer_code] = { kg: 0, usd: 0 };
    }
    farmerTotals[p.farmer_code].kg += Number(p.weight_kg || 0);
    farmerTotals[p.farmer_code].usd += Number(p.total_payment || 0);
  }

  const latestApp = (config.appReleases || [])[0];

  const districtOptions = [...new Set(data.cities || [])].filter(Boolean).sort((a, b) => a.localeCompare(b));

  const rangeLabel = rangeMode === 'custom'
    ? `${fromDate || '…'} to ${toDate || '…'}`
    : { all: 'All dates', today: 'Today', week: 'This week', month: 'This month', year: 'This year' }[rangeMode] || 'All dates';

  const navItems = [
    ...(auth?.role === 'admin' ? [] : [{ id: 'users', label: 'Staff', icon: Shield }]),
    { id: 'overview', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'farmers', label: 'Farmer records', icon: Users },
    { id: 'inputs', label: 'Inputs given', icon: Sprout },
    { id: 'buying', label: 'Crop buying', icon: ShoppingCart },
    { id: 'mapping', label: 'Farm maps', icon: MapIcon },
    { id: 'training', label: 'Training', icon: GraduationCap },
    { id: 'activities', label: 'Field work', icon: ClipboardList },
    { id: 'contracts', label: 'Contracts', icon: FileSignature },
    { id: 'surveys', label: 'Surveys', icon: ListChecks },
    { id: 'processing', label: 'Processing', icon: Factory },
  ];

  if (!authReady) {
    return <div className="admin-login"><p>Loading…</p></div>;
  }

  if (!auth) {
    return <AdminLogin onSuccess={applyUser} />;
  }

  return (
    <div className="dash-layout">
      <aside className="sidebar">
        <div className="brand">
          <h1>Organic Africa</h1>
          <p>Main menu</p>
        </div>

        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              className={`nav-btn ${tab === item.id ? 'active' : ''}`}
              onClick={() => setTab(item.id)}
            >
              <Icon size={18} />
              {item.label}
            </button>
          );
        })}

        <div className="side-foot">
          <div className="side-who">
            <strong>{auth.fullName}</strong>
            {ROLE_LABEL[auth.role] || auth.role}
            {auth.homeCity ? ` · ${auth.homeCity}` : ''}
          </div>
          <div className="corner-menu">
            <button className="dots-btn" type="button" aria-label="Menu" onClick={() => setCornerOpen((open) => !open)}>
              <MoreVertical size={20} />
            </button>
            {cornerOpen && (
              <>
                <button className="corner-backdrop" type="button" aria-label="Close menu" onClick={() => setCornerOpen(false)} />
                <div className="corner-panel">
                  <button type="button" className="corner-item" onClick={() => { setTab('excel'); setCornerOpen(false); }}>
                    <FileSpreadsheet size={16} /> Download Excel
                  </button>
                  <button type="button" className="corner-item" onClick={() => { setImportFocus('farmers'); setTab('import'); setCornerOpen(false); }}>
                    <Upload size={16} /> Import Excel
                  </button>
                  <a className="corner-item" href={`${API_URL}/download/latest.apk`} onClick={() => setCornerOpen(false)}>
                    <Download size={16} /> Download app
                    <small>{latestApp ? `v${latestApp.version}` : 'Latest'}</small>
                  </a>
                  {[
                    ['products', 'Crop prices', DollarSign],
                    ['inputs', 'Input list', Sprout],
                    ['wards', 'Locations', MapPin],
                    ['clusters', 'Clusters', Users],
                    ['training', 'Training files', GraduationCap],
                    ['surveys', 'Surveys', ListChecks],
                    ['certifications', 'Certifications', Award],
                    ['agents', 'Field staff', Smartphone],
                    ['processed', 'Processed goods', Package],
                    ['releases', 'Phone app files', Download],
                  ].map(([id, label, Icon]) => (
                    <button
                      key={id}
                      type="button"
                      className="corner-item"
                      onClick={() => {
                        setSetupSection(id);
                        setTab('console');
                        setCornerOpen(false);
                      }}
                    >
                      <Icon size={16} /> {label}
                    </button>
                  ))}
                  <button type="button" className="corner-item" onClick={() => { setShowPassword(true); setTab('overview'); setCornerOpen(false); }}>
                    Change password
                  </button>
                  <button type="button" className="corner-item danger" onClick={signOut}>
                    <LogOut size={16} /> Log out
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </aside>

      <main className="main-panel">
        <div className="topbar">
          <div>
            <h2>Operations</h2>
            <p className="topbar-sub">
              {selectedCompany === 'ALL' ? 'All companies' : selectedCompany} · {selectedCity === 'ALL' ? 'All districts' : selectedCity} · {selectedProduct === 'ALL' ? 'All crops' : selectedProduct} · {rangeLabel}
            </p>
          </div>

          <div className="topbar-actions">
            <select
              className="city-select"
              value={selectedCity}
              onChange={(e) => switchDistrict(e.target.value)}
              aria-label="District you are working in"
            >
              {auth.role === 'super_admin' && <option value="ALL">All districts</option>}
              {districtOptions.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>

            <select
              className="city-select"
              value={selectedCompany}
              onChange={(e) => { setSelectedCompany(e.target.value); setSelectedProduct('ALL'); }}
              aria-label="Company"
            >
              <option value="ALL">All companies</option>
              <option value="Organic Africa">Organic Africa</option>
              <option value="B'Ayoba">{"B'Ayoba"}</option>
              <option value="KaZa">KaZa</option>
            </select>

            <select
              className="city-select"
              value={selectedProduct}
              onChange={(e) => setSelectedProduct(e.target.value)}
            >
              <option value="ALL">All products</option>
              {productNames.map((name) => (
                <option key={name} value={name}>{name}</option>
              ))}
            </select>

            <select
              className="city-select"
              value={rangeMode}
              onChange={(e) => setRangeMode(e.target.value)}
              aria-label="Date range"
            >
              <option value="all">All dates</option>
              <option value="today">Today</option>
              <option value="week">This week</option>
              <option value="month">This month</option>
              <option value="year">This year</option>
              <option value="custom">Custom range</option>
            </select>
            {rangeMode === 'custom' && (
              <>
                <input type="date" className="city-select" value={fromDate} onChange={(e) => setFromDate(e.target.value)} aria-label="From date" />
                <input type="date" className="city-select" value={toDate} onChange={(e) => setToDate(e.target.value)} aria-label="To date" />
              </>
            )}

            <div className="search-box">
              <Search size={16} color="#6b7280" />
              <input
                placeholder="Find a name, code, or crop"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <button
              className="refresh-btn"
              onClick={() => {
                fetchDashboard(selectedCity);
                fetchConfig();
              }}
            >
              <RefreshCw size={15} /> Refresh
            </button>
          </div>
        </div>

        {showPassword && <PasswordChange onDone={() => setShowPassword(false)} />}

        {connError && (
          <div className="card" style={{ background: '#fee2e2', borderColor: '#fca5a5', color: '#991b1b' }}>
            <strong>{connError}</strong> — Make sure <code>node server.js</code> is running.
          </div>
        )}

        {tab === 'excel' && <ExcelExportBar tab="buying" data={scoped} selectedCity={selectedCity} />}

        {tab !== 'excel' && <TabKpis tab={tab} data={scoped} />}

        {tab === 'overview' && <OverviewSection data={scoped} city={selectedCity} />}
        {tab === 'users' && (
          <AdminUsers actor={auth} cities={districtOptions} />
        )}
        {tab === 'console' && (
          <HQSetupConsole
            actorRole={auth.role}
            config={config}
            openSection={setupSection}
            onUpdated={() => {
              fetchConfig();
              fetchDashboard(selectedCity);
            }}
          />
        )}
        {tab === 'import' && (
          <ExcelImportPage
            products={config.products || []}
            inputCatalog={config.inputCatalog || []}
            initialType={importFocus}
            onImported={() => fetchDashboard(selectedCity)}
          />
        )}
        {tab === 'farmers' && (
          <>
            <ModuleUpload onClick={() => openUpload('farmers')} />
            <FarmersTable farmers={farmersFiltered} farmerTotals={farmerTotals} search={search} city={selectedCity} />
          </>
        )}
        {tab === 'inputs' && (
          <>
            <ModuleUpload onClick={() => openUpload('inputs')} />
            <InputSupplyTable inputSupplies={inputsFiltered} search={search} city={selectedCity} />
          </>
        )}
        {tab === 'buying' && (
          <>
            <ModuleUpload onClick={() => openUpload('buying')} />
            <BuyingTable
              purchases={purchasesFiltered}
              bags={bagsFiltered}
              search={search}
              city={selectedCity}
              onRefresh={() => fetchDashboard(selectedCity)}
            />
          </>
        )}
        {tab === 'mapping' && (
          <>
            <ModuleUpload onClick={() => openUpload('mappings')} />
            <MappingTable mappings={mappingsFiltered} search={search} city={selectedCity} />
          </>
        )}
        {tab === 'training' && (
          <>
            <ModuleUpload onClick={() => openUpload('trainings')} />
            <TrainingTable trainings={trainingsFiltered} search={search} city={selectedCity} />
          </>
        )}
        {tab === 'activities' && (
          <>
            <ModuleUpload onClick={() => openUpload('activities')} />
            <FieldActivitiesTable activities={activitiesFiltered} search={search} city={selectedCity} />
          </>
        )}
        {tab === 'contracts' && (
          <ClusterContracts
            clusters={config.clusters || []}
            farmers={scoped.farmers || []}
            signedContracts={data.clusterContracts || []}
            search={search}
            city={selectedCity}
            company={selectedCompany}
          />
        )}
        {tab === 'surveys' && (
          <>
            <ModuleUpload onClick={() => openUpload('surveys')} />
            <SurveysTable
              surveys={surveysFiltered}
              templates={config.surveyTemplates || []}
              search={search}
              city={selectedCity}
            />
          </>
        )}
        {tab === 'processing' && (
          <>
            <ModuleUpload onClick={() => openUpload('processing')} />
            <ProcessingTable steps={processingFiltered} search={search} city={selectedCity} company={selectedCompany} />
          </>
        )}
      </main>
    </div>
  );
}