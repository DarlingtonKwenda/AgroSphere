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
      setError('Cannot reach the AgroSphere server.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="admin-login">
      <form className="admin-login-card" onSubmit={submit}>
        <p className="admin-login-kicker">AgroSphere headquarters</p>
        <h1>Admin sign in</h1>
        <p className="admin-login-copy">
          ICT, organisational admins, and district admins sign in here. Field officers use the phone app.
        </p>
        {error && <div className="admin-login-error">{error}</div>}
        <label htmlFor="admin-identifier">Email or username</label>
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
