import { useEffect, useRef, useState } from 'react';
import {
  UserPlus,
  ShoppingCart,
  Map,
  GraduationCap,
  Home,
  Cloud,
  CloudOff,
  Menu,
  ArrowLeft,
  RefreshCw,
  LogOut,
  Sprout,
  ClipboardList,
  FileSignature,
  ListChecks,
  Factory,
} from 'lucide-react';
import { db } from './db';
import { getPendingCount, syncPendingData, API_URL } from './sync';

import LoginScreen from './screens/LoginScreen';
import HomeGrid from './screens/HomeGrid';
import RegistrationScreen from './screens/RegistrationScreen';
import InputSupplyScreen from './screens/InputSupplyScreen';
import BuyingScreen from './screens/BuyingScreen';
import MappingScreen from './screens/MappingScreen';
import TrainingScreen from './screens/TrainingScreen';
import FieldActivitiesScreen from './screens/FieldActivitiesScreen';
import ContractScreen from './screens/ContractScreen';
import SurveyScreen from './screens/SurveyScreen';
import ProcessingScreen from './screens/ProcessingScreen';
import { isFinalHubName } from './aggregation';
import { placeSnapshot, saveDirectory } from './offlineLogin';
import { COMPANIES, belongsTo, buyingCatalogFor, catalogFor, processingCatalogFor, recordInCompany } from './companyScope';

const APP_VERSION = '1.0.0';
const WEB_BUILD = typeof __WEB_BUILD__ === 'string' ? __WEB_BUILD__ : 'dev';

async function rememberTrainingNames() {
  const farmers = await db.farmers.toArray();
  const names = new Map();
  for (const farmer of farmers) {
    const name = `${farmer.first_name || ''} ${farmer.surname || ''}`.trim();
    if (farmer.farmer_code && name) names.set(farmer.farmer_code, name);
  }
  if (names.size === 0) return 0;
  const trainings = await db.trainings.toArray();
  let updated = 0;
  for (const row of trainings) {
    const name = names.get(row.farmer_code);
    if (!name || row.farmer_name) continue;
    await db.trainings.update(row.id, { farmer_name: name, syncStatus: 'pending' });
    updated += 1;
  }
  return updated;
}

export default function App() {
  const [session, setSession] = useState(null);
  const [workingCompany, setWorkingCompany] = useState('');
  const companyRef = useRef('');
  const [loadingSession, setLoadingSession] = useState(true);
  const [screen, setScreen] = useState('home');
  const [entryMode, setEntryMode] = useState('form');
  const [menuOpen, setMenuOpen] = useState(false);
  const [simulatedOffline, setSimulatedOffline] = useState(false);
  const [networkOnline, setNetworkOnline] = useState(navigator.onLine);
  const [pendingCount, setPendingCount] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const [toast, setToast] = useState('');
  const [farmersList, setFarmersList] = useState([]);
  const [bagsList, setBagsList] = useState([]);
  const [purchasesList, setPurchasesList] = useState([]);
  const [softwareReady, setSoftwareReady] = useState(false);

  const isOnline = networkOnline && !simulatedOffline;

  useEffect(() => {
    if (screen === 'aggregation') setScreen('home');
  }, [screen]);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3500);
  };

  useEffect(() => {
    (async () => {
      try {
        const saved = await db.meta.get('session');
        const chosen = await db.meta.get('working-company');
        const company = chosen?.value || saved?.value?.workingCompany || '';
        companyRef.current = company;
        setWorkingCompany(company);
        if (saved && saved.value) {
          setSession({ ...saved.value, workingCompany: company });
        }
      } finally {
        setLoadingSession(false);
      }
    })();
  }, []);

  const checkSoftwareUpdate = async () => {
    if (import.meta.env.DEV || !navigator.onLine || simulatedOffline) return;
    if (sessionStorage.getItem('software-update-later') === '1') return;
    try {
      const res = await fetch(`${API_URL}/api/web-build`, { cache: 'no-store' });
      if (!res.ok) return;
      const json = await res.json();
      setSoftwareReady(Boolean(json.id) && json.id !== WEB_BUILD);
    } catch {
      // Stay on the copy already open
    }
  };

  const applySoftwareUpdate = () => {
    window.location.reload();
  };

  const refreshLocalState = async (activeSession = session) => {
    if (!activeSession) return;
    const city = activeSession.agent.city;
    const online = (typeof navigator === 'undefined' || navigator.onLine) && !simulatedOffline;

    let count = 0;
    try {
      count = await getPendingCount();
    } catch {
      count = 0;
    }
    setPendingCount(count);

    let localCityFarmers = [];
    let localPurchases = [];
    try {
      localCityFarmers = await db.farmers.where('city').equals(city).toArray();
      localPurchases = await db.purchases.where('city').equals(city).toArray();
    } catch {
      localCityFarmers = [];
      localPurchases = [];
    }
    if (online) {
      try {
        const named = await rememberTrainingNames();
        if (named > 0) await syncPendingData();
      } catch {
        // A local name update must not block the office lists.
      }
    }
    let keptCompany = activeSession.workingCompany || '';
    try {
      const chosen = await db.meta.get('working-company');
      const latest = await db.meta.get('session');
      keptCompany = chosen?.value || latest?.value?.workingCompany || keptCompany;
    } catch {
      keptCompany = activeSession.workingCompany || '';
    }
    let updatedSession = { ...activeSession, workingCompany: keptCompany };
    let serverFarmers = null;

    if (online) {
      try {
        const res = await fetch(`${API_URL}/api/mobile-config?city=${encodeURIComponent(city)}`);
        if (res.ok) {
          const cfg = await res.json();
          serverFarmers = cfg.farmers || [];
          updatedSession = {
            agent: activeSession.agent,
            wards: cfg.wards || [],
            wardHubs: cfg.wardHubs || [],
            products: cfg.products || [],
            processedProducts: cfg.processedProducts || [],
            processingCenters: cfg.processingCenters || [],
            inputCatalog: cfg.inputCatalog || [],
            trainings: cfg.trainings || [],
            surveyTemplates: cfg.surveyTemplates || [],
            certifications: cfg.certifications || [],
            clusters: cfg.clusters || [],
            clusterContracts: cfg.clusterContracts || [],
            workingCompany: keptCompany,
            remoteFarmers: cfg.farmers || [],
            remoteBags: cfg.bags || [],
            remotePurchases: cfg.purchases || [],
            remoteLoadings: cfg.loadings || [],
            remoteOffloads: cfg.offloads || [],
            remoteCleanings: cfg.cleanings || [],
            remoteExtractions: cfg.extractions || [],
            remoteDispatches: cfg.dispatches || [],
            remoteStockPurchases: cfg.stockPurchases || [],
          };
          try {
            const chosen = await db.meta.get('working-company');
            if (chosen?.value) companyRef.current = chosen.value;
          } catch {
            // Keep the company already chosen on this phone.
          }
          updatedSession.workingCompany = companyRef.current;
          setSession({ ...updatedSession, workingCompany: companyRef.current });
          await db.meta.put({
            key: 'session',
            value: { ...updatedSession, workingCompany: companyRef.current },
          });
          if (cfg.directory) {
            await saveDirectory({
              ...cfg.directory,
              byPlace: { [city]: placeSnapshot(cfg) },
            }, city);
          }
        }
      } catch {
        // Offline cache fallback
      }
    }

    const remote = serverFarmers === null ? (updatedSession.remoteFarmers || []) : serverFarmers;
    const remoteCodes = new Set(remote.map((farmer) => String(farmer.farmer_code || '').trim()));
    const mergedFarmers = [...localCityFarmers];
    if (serverFarmers !== null) {
      const missing = localCityFarmers.filter((farmer) => (
        farmer.syncStatus === 'synced' && !farmer.repush && !remoteCodes.has(String(farmer.farmer_code || '').trim())
      ));
      if (missing.length) {
        await Promise.all(missing.map((farmer) => db.farmers.update(farmer.id, { syncStatus: 'pending', repush: 1 })));
        await syncPendingData();
      }
    }
    for (const remoteF of remote) {
      const already = mergedFarmers.find((f) => f.farmer_code === remoteF.farmer_code);
      if (!already) {
        mergedFarmers.push(remoteF);
      } else if ((!already.memberships || !already.memberships.length) && remoteF.memberships?.length) {
        already.memberships = remoteF.memberships;
      }
    }
    setFarmersList(mergedFarmers);

    const mergedPurchases = [...localPurchases.reverse()];
    for (const remoteP of updatedSession.remotePurchases || []) {
      if (!mergedPurchases.some((p) => p.client_uuid === remoteP.client_uuid)) {
        mergedPurchases.push(remoteP);
      }
    }
    setPurchasesList(mergedPurchases);

    const localBags = [];
    for (const p of localPurchases) {
      for (const b of p.bags_detail || []) {
        localBags.push({
          ...b,
          farmer_code: p.farmer_code,
          produce_name: p.produce_name,
        });
      }
    }
    const mergedBags = [...localBags];
    for (const remoteB of updatedSession.remoteBags || []) {
      if (!mergedBags.some((b) => b.bag_code === remoteB.bag_code)) {
        mergedBags.push(remoteB);
      }
    }
    setBagsList(mergedBags);
  };

  const runAutoSync = async (showNotice = false, forceOnlineCheck = false) => {
    const currentlyOnline = forceOnlineCheck ? navigator.onLine : isOnline;
    if (!currentlyOnline || !session) return;

    setSyncing(true);
    const result = await syncPendingData();
    setSyncing(false);
    await refreshLocalState(session);
    await checkSoftwareUpdate();
    if (showNotice && result.syncedCount > 0) {
      showToast(`Auto-synced ${result.syncedCount} offline record(s) to HQ Dashboard!`);
    }
  };

  const toggleOfflineDemo = async () => {
    const nextSimulatedOffline = !simulatedOffline;
    setSimulatedOffline(nextSimulatedOffline);
    if (nextSimulatedOffline) {
      showToast('Offline Mode ON — captures will queue locally.');
    } else {
      showToast('Back Online — syncing pending records...');
      if (navigator.onLine) {
        await runAutoSync(true, true);
      }
    }
  };

  useEffect(() => {
    if (!session) return;
    refreshLocalState(session);
    if (isOnline) {
      runAutoSync(false);
      checkSoftwareUpdate();
    }

    const handleOnline = () => {
      setNetworkOnline(true);
      if (!simulatedOffline) runAutoSync(true, true);
    };
    const handleOffline = () => {
      setNetworkOnline(false);
      showToast('Network lost. Saving locally offline.');
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    const interval = setInterval(() => {
      if (navigator.onLine && !simulatedOffline) {
        runAutoSync(true);
      }
    }, 8000);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      clearInterval(interval);
    };
  }, [session?.agent?.city, simulatedOffline]);

  const handleLoginSuccess = async (loginData) => {
    const newSession = {
      agent: loginData.agent,
      wards: loginData.config.wards || [],
      wardHubs: loginData.config.wardHubs || [],
      products: loginData.config.products || [],
      processedProducts: loginData.config.processedProducts || [],
      processingCenters: loginData.config.processingCenters || [],
      inputCatalog: loginData.config.inputCatalog || [],
      trainings: loginData.config.trainings || [],
      surveyTemplates: loginData.config.surveyTemplates || [],
      certifications: loginData.config.certifications || [],
      clusters: loginData.config.clusters || [],
      clusterContracts: loginData.config.clusterContracts || [],
      remoteFarmers: loginData.config.farmers || [],
      remoteBags: loginData.config.bags || [],
      remotePurchases: loginData.config.purchases || [],
      remoteLoadings: loginData.config.loadings || [],
      remoteOffloads: loginData.config.offloads || [],
      remoteCleanings: loginData.config.cleanings || [],
      remoteExtractions: loginData.config.extractions || [],
      remoteDispatches: loginData.config.dispatches || [],
      remoteStockPurchases: loginData.config.stockPurchases || [],
    };
    newSession.workingCompany = companyRef.current;
    await db.meta.put({ key: 'session', value: newSession });
    if (loginData.directory) {
      await saveDirectory({
        ...loginData.directory,
        byPlace: { [loginData.agent.city]: placeSnapshot(loginData.config) },
      }, loginData.agent.city);
    }
    setSession(newSession);
    setScreen('home');
    const name = loginData.agent.full_name || loginData.agent.username;
    showToast(loginData.offline
      ? `${name} is working in ${loginData.agent.city}. Saved on this phone until sync.`
      : `${name} is working in ${loginData.agent.city}`);
  };

  const handleLogout = async () => {
    await db.meta.delete('session');
    setSession(null);
    setMenuOpen(false);
  };

  if (loadingSession) {
    return <div className="phone-frame" style={{ padding: 30, color: '#14110e' }}>Loading...</div>;
  }

  if (!session) {
    return (
      <LoginScreen onSuccess={handleLoginSuccess} />
    );
  }

  const navigate = (target, mode = 'form') => {
    setScreen(target);
    setEntryMode(mode);
    setMenuOpen(false);
  };

  const chooseCompany = async (company) => {
    companyRef.current = company;
    setWorkingCompany(company);
    setSession((current) => (current ? { ...current, workingCompany: company } : current));
    await db.meta.put({ key: 'working-company', value: company });
    const saved = await db.meta.get('session');
    if (saved?.value && companyRef.current === company) {
      await db.meta.put({ key: 'session', value: { ...saved.value, workingCompany: company } });
    }
  };

  const handleAfterSave = async (msg) => {
    showToast(msg);
    await refreshLocalState(session);
    if (isOnline) {
      await runAutoSync(true);
    }
  };

  const {
    agent,
    wards,
    products,
    inputCatalog,
    trainings,
    surveyTemplates,
    certifications,
    clusters,
    clusterContracts,
  } = session;
  const atFinalHub = isFinalHubName(agent.city);
  const company = workingCompany || '';
  const companyProducts = buyingCatalogFor(products, company);
  const processingProducts = processingCatalogFor(products, company);
  const companyFarmers = company ? farmersList.filter((farmer) => belongsTo(farmer, company)) : [];
  const companyPurchases = company ? purchasesList.filter((row) => recordInCompany(row, company, products)) : [];

  return (
    <div className="phone-frame">
      {menuOpen && (
        <div className="drawer-backdrop" onClick={() => setMenuOpen(false)}>
          <div className="drawer-panel" onClick={(e) => e.stopPropagation()}>
            <h2 style={{ fontSize: 22, marginBottom: 2 }}>Organic Africa</h2>
            <p style={{ fontSize: 13, color: '#e2b15c', marginBottom: 20 }}>
              {agent.full_name || agent.username} · {agent.city} · v{APP_VERSION}
            </p>

            <button className="drawer-item" onClick={() => navigate('home')}>
              <Home size={18} /> Home
            </button>
            {!atFinalHub && (
              <>
                <button className="drawer-item" onClick={() => navigate('registration')}>
                  <UserPlus size={18} /> Register
                </button>
                <button className="drawer-item" onClick={() => navigate('inputs')}>
                  <Sprout size={18} /> Inputs
                </button>
              </>
            )}
            <button className="drawer-item" onClick={() => navigate('buying')}>
              <ShoppingCart size={18} /> Buying
            </button>
            {!atFinalHub && (
              <>
                <button className="drawer-item" onClick={() => navigate('mapping')}>
                  <Map size={18} /> Farm map
                </button>
                <button className="drawer-item" onClick={() => navigate('training')}>
                  <GraduationCap size={18} /> Training
                </button>
                <button className="drawer-item" onClick={() => navigate('activities')}>
                  <ClipboardList size={18} /> Field work
                </button>
                <button className="drawer-item" onClick={() => navigate('contracts')}>
                  <FileSignature size={18} /> Contract
                </button>
                <button className="drawer-item" onClick={() => navigate('surveys')}>
                  <ListChecks size={18} /> Survey
                </button>
                <button className="drawer-item" onClick={() => navigate('processing')}>
                  <Factory size={18} /> Processing
                </button>
              </>
            )}
            <div style={{ marginTop: 'auto', borderTop: '1px solid rgba(255,255,255,0.15)', paddingTop: 12 }}>
              <button className="drawer-item" style={{ color: '#fca5a5' }} onClick={handleLogout}>
                <LogOut size={18} /> Log out
              </button>
            </div>
          </div>
        </div>
      )}

      {screen === 'home' ? (
        <div className="home-header">
          <div className="home-header-top">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <button
                className="menu-btn"
                style={{ background: 'rgba(255,255,255,0.18)' }}
                onClick={() => setMenuOpen(true)}
                aria-label="Menu"
              >
                <Menu size={20} />
              </button>
              <h1>{company || 'Organic Africa'}</h1>
            </div>
            <button
              type="button"
              onClick={toggleOfflineDemo}
              style={{ border: 'none', cursor: 'pointer' }}
              className={`status-pill ${isOnline ? 'status-online' : 'status-offline'}`}
            >
              {isOnline ? 'Online' : 'Offline'}
            </button>
          </div>
          <p>
            <strong>{agent.full_name || agent.username}</strong>
            <br />
            {atFinalHub ? `${agent.city} • Final hub` : `${agent.city} District • ${agent.province}`}
          </p>
          <div className="pill-group" style={{ marginTop: 12 }}>
            {COMPANIES.map((name) => (
              <button
                type="button"
                key={name}
                className={`pill-option ${company === name ? 'active' : ''}`}
                onClick={() => chooseCompany(name)}
              >
                {name}
              </button>
            ))}
          </div>
          <p style={{ marginTop: 8, fontSize: 13 }}>
            {company ? `Working in ${company}. Products, buying, processing, and contracts stay in this company.` : 'Choose the company you are working for.'}
          </p>
        </div>
      ) : (
        <div className="page-topbar" style={{ justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <button className="menu-btn" onClick={() => setMenuOpen(true)} aria-label="Menu">
              <Menu size={20} />
            </button>
            <button className="back-btn" onClick={() => setScreen('home')}>
              <ArrowLeft size={16} /> Back
            </button>
          </div>
          <button
            type="button"
            onClick={toggleOfflineDemo}
            style={{ border: 'none', cursor: 'pointer' }}
            className={`status-pill ${isOnline ? 'status-online' : 'status-offline'}`}
          >
            {isOnline ? `${agent.full_name || agent.username} · ${agent.city}` : `${agent.full_name || agent.username} · offline`}
          </button>
        </div>
      )}

      <div className="content-area">
        {toast && <div className="toast">{toast}</div>}

        {screen === 'home' && softwareReady && (
          <div className="update-note">
            <div className="update-note-seal">New</div>
            <div className="update-note-copy">
              <strong>New tools are ready</strong>
              <p>Refresh this phone. Nothing is downloaded.</p>
            </div>
            <button type="button" className="update-note-go" onClick={applySoftwareUpdate}>Refresh app</button>
            <button
              type="button"
              className="update-note-later"
              onClick={() => {
                sessionStorage.setItem('software-update-later', '1');
                setSoftwareReady(false);
              }}
            >
              Later
            </button>
          </div>
        )}

        {screen === 'home' && (
          <HomeGrid
            onSelect={(key) => navigate(key, 'form')}
            onHistory={(key) => navigate(key, 'history')}
            finalHub={atFinalHub}
          />
        )}
        {screen === 'registration' && (
          <RegistrationScreen
            agent={agent}
            wards={wards}
            farmers={farmersList}
            certifications={certifications || []}
            clusters={clusters || []}
            workingCompany={company}
            onSaved={handleAfterSave}
            onGoHome={() => navigate('home')}
            openHistory={entryMode === 'history'}
          />
        )}
        {screen === 'inputs' && (
          <InputSupplyScreen
            agent={agent}
            farmers={farmersList}
            inputCatalog={inputCatalog || []}
            onSaved={handleAfterSave}
            openHistory={entryMode === 'history'}
          />
        )}
        {screen === 'buying' && !company ? (
          <p className="code-hint">Choose B&apos;Ayoba, KaZa, or Organic Africa on the home screen before buying.</p>
        ) : screen === 'buying' && (
          <BuyingScreen
            agent={agent}
            farmers={companyFarmers}
            products={companyProducts}
            purchases={companyPurchases}
            stockPurchases={(session.remoteStockPurchases || []).filter((row) => recordInCompany(row, company, products))}
            company={company}
            onSaved={handleAfterSave}
            openHistory={entryMode === 'history'}
          />
        )}
        {screen === 'mapping' && (
          <MappingScreen agent={agent} farmers={farmersList} onSaved={handleAfterSave} openHistory={entryMode === 'history'} />
        )}
        {screen === 'training' && (
          <TrainingScreen
            agent={agent}
            farmers={farmersList}
            trainings={trainings}
            onSaved={handleAfterSave}
            openHistory={entryMode === 'history'}
          />
        )}
        {screen === 'activities' && !company ? (
          <p className="code-hint">Choose the company on the home screen first.</p>
        ) : screen === 'activities' && (
          <FieldActivitiesScreen
            agent={agent}
            farmers={companyFarmers}
            products={companyProducts}
            company={company}
            onSaved={handleAfterSave}
            openHistory={entryMode === 'history'}
          />
        )}
        {screen === 'contracts' && !company ? (
          <p className="code-hint">Choose the company on the home screen to open that company&apos;s cluster contract.</p>
        ) : screen === 'contracts' && (
          <ContractScreen
            agent={agent}
            farmers={companyFarmers}
            clusters={(clusters || []).filter((item) => item.company === company)}
            clusterContracts={clusterContracts || []}
            workingCompany={company}
            onSaved={handleAfterSave}
            openHistory={entryMode === 'history'}
          />
        )}
        {screen === 'surveys' && (
          <SurveyScreen
            agent={agent}
            farmers={farmersList}
            surveyTemplates={surveyTemplates || []}
            onSaved={handleAfterSave}
            openHistory={entryMode === 'history'}
          />
        )}
        {screen === 'processing' && !company ? (
          <p className="code-hint">Choose the company on the home screen before processing.</p>
        ) : screen === 'processing' && (
          <ProcessingScreen
            agent={agent}
            company={company}
            products={processingProducts}
            rawProducts={companyProducts}
            onSaved={handleAfterSave}
            openHistory={entryMode === 'history'}
          />
        )}
      </div>

      <div className="bottom-bar">
        <button className="bottom-btn" style={{ color: '#e2b15c' }} onClick={() => setScreen('home')}>
          <Home size={20} /> Home
        </button>

        <button className="bottom-btn" onClick={() => runAutoSync(true)}>
          {syncing ? (
            <>
              <RefreshCw size={18} color="#e2b15c" /> Syncing...
            </>
          ) : isOnline ? (
            <>
              <Cloud size={20} color={pendingCount > 0 ? '#b06820' : '#6e7330'} />
              <span>{pendingCount > 0 ? `Sync (${pendingCount})` : 'All sent'}</span>
            </>
          ) : (
            <>
              <CloudOff size={20} color="#dc2626" />
              <span style={{ color: '#dc2626' }}>Offline ({pendingCount} waiting)</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}