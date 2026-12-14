import { useState } from 'react';
import { Sprout, Eye, EyeOff } from 'lucide-react';
import { API_URL, getSavedHqAddress, isInstalledApp, normalizeHqAddress, saveHqAddress } from '../sync';
import { matchOfflineLogin, readDirectory } from '../offlineLogin';

export default function LoginScreen({ onSuccess }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const installed = isInstalledApp();
  const [hq, setHq] = useState(() => getSavedHqAddress());

  const submitLogin = async (event) => {
    event.preventDefault();
    setError('');
    if (!username.trim() || !password) {
      setError('Enter your name and PIN.');
      return;
    }
    if (installed) saveHqAddress(hq);
    setLoading(true);
    const body = { username: username.trim(), password };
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
          Organic Africa
        </div>
        <h1>Sign in</h1>
        <p>Enter your name and PIN. The office sets which district this login is for. After this phone has connected once, you can sign in without a signal.</p>
      </div>

      <form className="login-pass" onSubmit={submitLogin}>
        <div className="login-pass-edge" aria-hidden="true" />
        {error && <div className="login-error">{error}</div>}

        <label className="login-label" htmlFor="district-account">Your name</label>
        <input
          id="district-account"
          className="login-field"
          placeholder="Your name"
          value={username}
          onChange={(event) => setUsername(event.target.value)}
          autoComplete="username"
        />

        <label className="login-label" htmlFor="district-pin">PIN</label>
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
              onBlur={() => setHq(normalizeHqAddress(hq))}
              autoCapitalize="none"
              autoCorrect="off"
              inputMode="url"
            />
          </>
        )}

        <button type="submit" className="login-go" disabled={loading}>
          {loading ? 'Signing in...' : 'Sign in'}
        </button>
      </form>
    </div>
  );
}
