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
  ContractsTable,
  SurveysTable,
  ProcessingTable,
} from './components/DataTables';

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

  const q = search.toLowerCase();
  const match = (obj) => JSON.stringify(obj).toLowerCase().includes(q);
  const cropOf = (row) => String(row?.produce_name || row?.crop_name || row?.crop || row?.raw_crop || row?.processed_product || '').trim();
  const sameProduct = (row) => selectedProduct === 'ALL' || cropOf(row).toLowerCase() === selectedProduct.toLowerCase();
  const productNames = [...new Set([
    ...(config.products || []).map((item) => item.name),
    ...(data.purchases || []).map((item) => item.produce_name),
    ...(data.cleanings || []).map((item) => item.produce_name),
    ...PROCESS_LINES.map((line) => line.crop),
  ].filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const scopedPurchases = (data.purchases || []).filter(sameProduct);
  const cropFarmers = new Set(scopedPurchases.map((item) => item.farmer_code).filter(Boolean));
  const linkedToCrop = (rows) => (selectedProduct === 'ALL'
    ? rows
    : rows.filter((row) => sameProduct(row) || (row.farmer_code && cropFarmers.has(row.farmer_code))));
  const byDate = (rows, pickDate) => filterByDateRange(rows, pickDate, rangeMode, fromDate, toDate);
  const scoped = {
    ...data,
    farmers: byDate(data.farmers || [], (row) => row.created_at),
    purchases: byDate(scopedPurchases, (row) => row.purchased_at || row.created_at),
    bags: byDate((data.bags || []).filter(sameProduct), (row) => row.created_at),
    inputSupplies: byDate(linkedToCrop(data.inputSupplies || []), (row) => row.supplied_at || row.created_at),
    mappings: byDate(linkedToCrop(data.mappings || []), (row) => row.created_at),
    trainings: byDate(linkedToCrop(data.trainings || []), (row) => row.training_date || row.created_at),
    fieldActivities: byDate(linkedToCrop(data.fieldActivities || []), (row) => row.activity_date || row.created_at),
    contracts: byDate(linkedToCrop(data.contracts || []), (row) => row.signed_at || row.created_at),
    surveys: byDate(linkedToCrop(data.surveys || []), (row) => row.created_at),
    processing: byDate((data.processing || []).filter(sameProduct), (row) => row.worked_on || row.created_at),
    processingSteps: byDate((data.processingSteps || []).filter(sameProduct), (row) => row.worked_on || row.created_at),
    loadings: byDate((data.loadings || []).filter(sameProduct), (row) => row.loaded_at || row.created_at),
    offloads: byDate((data.offloads || []).filter(sameProduct), (row) => row.created_at),
    cleanings: byDate((data.cleanings || []).filter(sameProduct), (row) => row.cleaned_at || row.created_at),
    extractions: byDate((data.extractions || []).filter(sameProduct), (row) => row.processed_at || row.created_at),
    dispatches: byDate((data.dispatches || []).filter(sameProduct), (row) => row.dispatched_at || row.created_at),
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
  const contractsFiltered = (scoped.contracts || []).filter(match);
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
              {selectedCity === 'ALL' ? 'All districts' : selectedCity} · {selectedProduct === 'ALL' ? 'All crops' : selectedProduct} · {rangeLabel}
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
          <>
            <ModuleUpload onClick={() => openUpload('contracts')} />
            <ContractsTable contracts={contractsFiltered} search={search} city={selectedCity} />
          </>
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
            <ProcessingTable steps={processingFiltered} search={search} city={selectedCity} />
          </>
        )}
      </main>
    </div>
  );
}