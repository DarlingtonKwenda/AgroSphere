import { useState } from 'react';
import { api } from '../api';

export default function AdminLogin({ onSuccess }) {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await api('/api/admin/login', {
        method: 'POST',
        body: JSON.stringify({ identifier, password }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.error || 'Sign-in failed.');
        return;
      }
      onSuccess(json.user);
    } catch {
      setError('Cannot reach the office computer.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="admin-login">
      <form className="admin-login-card" onSubmit={submit}>
        <p className="admin-login-kicker">Staff login</p>
        <h1>Sign in</h1>
        <p className="admin-login-copy">
          Office staff sign in here. Field staff use the phone app.
        </p>
        {error && <div className="admin-login-error">{error}</div>}
        <label htmlFor="admin-identifier">Name or email</label>
        <input
          id="admin-identifier"
          autoComplete="username"
          value={identifier}
          onChange={(event) => setIdentifier(event.target.value)}
        />
        <label htmlFor="admin-password">Password</label>
        <input
          id="admin-password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
        <button type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
    </div>
  );
}
