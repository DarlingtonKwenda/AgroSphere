import { useEffect, useRef, useState } from 'react';
import { Sprout, Eye, EyeOff } from 'lucide-react';
import { API_URL, getApiUrl, getSavedHqAddress, isInstalledApp, normalizeHqAddress, saveHqAddress } from '../sync';
import { matchOfflineLogin, readDirectory, saveDirectory } from '../offlineLogin';
import { FINAL_HUBS } from '../aggregation';

export default function LoginScreen({ onSuccess }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [city, setCity] = useState('');
  const [districts, setDistricts] = useState([]);
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [savedOnPhone, setSavedOnPhone] = useState(false);
  const [placeMessage, setPlaceMessage] = useState('');
  const installed = isInstalledApp();
  const [hq, setHq] = useState(() => getSavedHqAddress());
  const placesFromNetwork = useRef(false);

  const keepPlace = (row) => {
    const name = String(row?.city || '').trim().toLowerCase();
    if (name === 'msc ah') return false;
    if (row?.kind === 'final_hub') {
      return FINAL_HUBS.some((hub) => hub.toLowerCase() === name);
    }
    return true;
  };

  const hubPlaces = () => FINAL_HUBS.map((name) => ({ province: 'Final hub', city: name, kind: 'final_hub' }));

  const loadPlaces = async (address) => {
    const base = installed ? normalizeHqAddress(address) : getApiUrl();
    if (installed && !base) {
      setPlaceMessage('Enter the office computer address, for example 192.168.1.20:5000, so this phone can load the districts.');
      return;
    }
    if (installed) saveHqAddress(base);
    try {
      const res = await fetch(`${base}/api/districts`, { signal: AbortSignal.timeout(8000) });
      const rows = res.ok ? await res.json() : [];
      const places = Array.isArray(rows) ? rows.filter(keepPlace) : [];
      if (places.length) {
        placesFromNetwork.current = true;
        setDistricts(places);
        setPlaceMessage('');
        saveDirectory({ places }).catch(() => {});
        return;
      }
      setPlaceMessage('The office did not send the district list. Check that AgroSphere is running on that computer.');
    } catch {
      setPlaceMessage('This phone cannot reach the office. Use the computer’s address and keep both on the same Wi-Fi.');
    }
  };

  useEffect(() => {
    readDirectory().then((directory) => {
      if (placesFromNetwork.current) return;
      const places = (directory?.places || []).filter(keepPlace);
      if (places.length) {
        setDistricts(places);
        setSavedOnPhone(true);
        if (places.length !== (directory?.places || []).length) {
          saveDirectory({ places }).catch(() => {});
        }
      } else if (installed) {
        setDistricts(hubPlaces());
      }
    }).catch(() => {
      if (installed) setDistricts(hubPlaces());
    });
    if (!installed && !navigator.onLine) return;
    loadPlaces(installed ? getSavedHqAddress() : getApiUrl());
  }, []);

  const submitLogin = async (event) => {
    event.preventDefault();
    setError('');
    if (!username.trim() || !password || !city) {
      setError('Enter your name, PIN, and where you are working today.');
      return;
    }
    if (installed) saveHqAddress(hq);
    setLoading(true);
    const body = { username: username.trim(), password, city };
    try {
      if (navigator.onLine) {
        try {
          const res = await fetch(`${API_URL}/api/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
            signal: AbortSignal.timeout(8000),
          });
          const json = await res.json();
          if (!res.ok || !json.success) {
            setError(json.message || 'That name and PIN do not match a field login.');
            return;
          }
          await onSuccess(json);
          return;
        } catch {
          // The network dropped. Use the names saved on this phone.
        }
      }
      const directory = await readDirectory();
      const local = matchOfflineLogin(directory, body);
      if (!local.ok) {
        setError(local.message);
        return;
      }
      await onSuccess(local.loginData);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="phone-frame login-screen">
      <div className="login-sun" />
      <div className="login-rows" />

      <div className="login-brand">
        <div className="login-kicker">
          <Sprout size={14} />
          AgroSphere
        </div>
        <h1>Sign in for the field day</h1>
        <p>Sign in with your name, then choose where you are working. After this phone has connected once, sign-in works without Wi-Fi. Internet is for sync.</p>
      </div>

      <form className="login-pass" onSubmit={submitLogin}>
        <div className="login-pass-edge" aria-hidden="true" />
        {error && <div className="login-error">{error}</div>}

        <label className="login-label" htmlFor="district-account">Your name</label>
        <input
          id="district-account"
          className="login-field"
          placeholder="Cynthia Zhawu"
          value={username}
          onChange={(event) => setUsername(event.target.value)}
          autoComplete="username"
        />

        <label className="login-label" htmlFor="district-pin">Access PIN</label>
        <div className="login-pin">
          <input
            id="district-pin"
            className="login-field"
            type={showPass ? 'text' : 'password'}
            placeholder="PIN"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="current-password"
          />
          <button type="button" className="login-eye" onClick={() => setShowPass((open) => !open)} aria-label={showPass ? 'Hide PIN' : 'Show PIN'}>
            {showPass ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        </div>

        {installed && (
          <>
            <label className="login-label" htmlFor="office-address">Office computer</label>
            <input
              id="office-address"
              className="login-field"
              placeholder="192.168.1.20:5000"
              value={hq}
              onChange={(event) => setHq(event.target.value)}
              onBlur={() => {
                const next = normalizeHqAddress(hq);
                setHq(next);
                loadPlaces(next);
              }}
              autoCapitalize="none"
              autoCorrect="off"
              inputMode="url"
            />
          </>
        )}

        <label className="login-label" htmlFor="working-district">Where you are working today</label>
        <select id="working-district" className="login-field" value={city} onChange={(event) => setCity(event.target.value)}>
          <option value="">Choose a district or final hub</option>
          <optgroup label="Districts">
            {districts.filter((row) => row.kind !== 'final_hub').map((row) => (
              <option key={row.city} value={row.city}>{row.city}</option>
            ))}
          </optgroup>
          <optgroup label="Final hubs">
            {districts.filter((row) => row.kind === 'final_hub' && keepPlace(row)).map((row) => (
              <option key={row.city} value={row.city}>{row.city}</option>
            ))}
          </optgroup>
        </select>
        <p style={{ fontSize: 12, color: '#4b5563', margin: '8px 0 0' }}>
          {placeMessage || (savedOnPhone
            ? 'Names and places are saved on this phone, so you can sign in without Wi-Fi.'
            : 'The first sign-in on this phone needs the office computer. After that, Wi-Fi is only needed to sync.')}
        </p>

        <button type="submit" className="login-go" disabled={loading}>
          {loading ? 'Signing you in...' : 'Enter the field'}
        </button>
      </form>
    </div>
  );
}
