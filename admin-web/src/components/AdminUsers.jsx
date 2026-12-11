import { useEffect, useState } from 'react';
import { api } from '../api';

const ROLE_LABEL = {
  super_admin: 'ICT super admin',
  org_admin: 'Organisational admin',
  admin: 'District admin',
};

function roleText(role) {
  return ROLE_LABEL[role] || role;
}

export default function AdminUsers({ actor, cities }) {
  const [users, setUsers] = useState([]);
  const [events, setEvents] = useState([]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [form, setForm] = useState({
    fullName: '',
    username: '',
    email: '',
    password: '',
    role: actor.role === 'super_admin' ? 'org_admin' : 'admin',
    homeCity: actor.role === 'org_admin' ? actor.homeCity : (cities[0] || ''),
  });
  const [resetFor, setResetFor] = useState(null);
  const [resetPassword, setResetPassword] = useState('');

  const load = async () => {
    const [userRes, auditRes] = await Promise.all([
      api('/api/admin/users'),
      api('/api/admin/audit'),
    ]);
    const userJson = await userRes.json().catch(() => ({}));
    const auditJson = await auditRes.json().catch(() => ({}));
    if (!userRes.ok) {
      setError(userJson.error || 'Could not load accounts.');
      return;
    }
    setUsers(userJson.users || []);
    setEvents(auditRes.ok ? (auditJson.events || []) : []);
    setError('');
  };

  useEffect(() => {
    load().catch(() => setError('Cannot reach the AgroSphere server.'));
  }, [actor.id]);

  const showNotice = (text) => {
    setNotice(text);
    setTimeout(() => setNotice(''), 3500);
  };

  const createUser = async (event) => {
    event.preventDefault();
    setError('');
    const res = await api('/api/admin/users', {
      method: 'POST',
      body: JSON.stringify(form),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(json.error || 'Could not create that account.');
      return;
    }
    setForm({ ...form, fullName: '', username: '', email: '', password: '' });
    showNotice(`Created ${json.user.fullName}.`);
    load();
  };

  const reset = async (event) => {
    event.preventDefault();
    const res = await api(`/api/admin/users/${resetFor}/password`, {
      method: 'POST',
      body: JSON.stringify({ password: resetPassword }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(json.error || 'Could not reset that password.');
      return;
    }
    setResetFor(null);
    setResetPassword('');
    showNotice('Password updated.');
    load();
  };

  const setActive = async (user, active) => {
    const res = await api(`/api/admin/users/${user.id}/active`, {
      method: 'POST',
      body: JSON.stringify({ active }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(json.error || 'Could not update that account.');
      return;
    }
    showNotice(active ? `${user.fullName} can sign in again.` : `${user.fullName} is deactivated.`);
    load();
  };

  const manageable = (user) => {
    if (user.id === actor.id) return false;
    if (actor.role === 'super_admin') return true;
    return actor.role === 'org_admin' && user.role === 'admin' && user.homeCity.toLowerCase() === actor.homeCity.toLowerCase();
  };

  return (
    <div>
      <div className="card">
        <h3>Admin accounts</h3>
        <p style={{ fontSize: 13, color: '#4b5563', marginBottom: 12 }}>
          Each district has one organisational admin and any number of district admins.
          Home district decides who can create accounts and reset passwords.
          After sign-in, any admin can switch the district they are working in. That choice is saved with their name on each action.
        </p>
        {notice && <div className="admin-login-error" style={{ background: '#d1fae5', color: '#065f46' }}>{notice}</div>}
        {error && <div className="admin-login-error">{error}</div>}
        <form className="inline-form" onSubmit={createUser} style={{ alignItems: 'end' }}>
          <input className="inline-input" placeholder="Full name" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} />
          <input className="inline-input" placeholder="Username" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} />
          <input className="inline-input" placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          <input className="inline-input" placeholder="Password" type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
          {actor.role === 'super_admin' ? (
            <select className="city-select" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
              <option value="org_admin">Organisational admin</option>
              <option value="admin">District admin</option>
              <option value="super_admin">ICT super admin</option>
            </select>
          ) : (
            <input className="inline-input" value="District admin" readOnly />
          )}
          {form.role === 'super_admin' ? null : actor.role === 'org_admin' ? (
            <input className="inline-input" value={actor.homeCity} readOnly />
          ) : (
            <select className="city-select" value={form.homeCity} onChange={(e) => setForm({ ...form, homeCity: e.target.value })}>
              {cities.map((city) => <option key={city} value={city}>{city}</option>)}
            </select>
          )}
          <button className="btn-sm-green" type="submit">Create account</button>
        </form>
      </div>

      <div className="card">
        <h3>People</h3>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Signs in as</th>
                <th>Role</th>
                <th>Home district</th>
                <th>Working in</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {users.map((user) => (
                <tr key={user.id}>
                  <td><strong>{user.fullName}</strong>{user.active ? '' : ' (inactive)'}</td>
                  <td><span className="code-pill">{user.username}</span><div style={{ color: '#6b7280', fontSize: 12 }}>{user.email}</div></td>
                  <td>{roleText(user.role)}</td>
                  <td>{user.homeCity || 'All districts'}</td>
                  <td>{user.workingCity === 'ALL' ? 'All districts' : (user.workingCity || '—')}</td>
                  <td>
                    {manageable(user) && (
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button className="btn-sm-green" type="button" onClick={() => { setResetFor(user.id); setResetPassword(''); }}>Reset password</button>
                        <button className="btn-del" type="button" onClick={() => setActive(user, !user.active)}>{user.active ? 'Deactivate' : 'Activate'}</button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {resetFor && (
          <form className="inline-form" onSubmit={reset} style={{ marginTop: 12 }}>
            <input className="inline-input" type="password" placeholder="New password (8+ characters)" value={resetPassword} onChange={(e) => setResetPassword(e.target.value)} />
            <button className="btn-sm-green" type="submit">Save password</button>
            <button type="button" className="refresh-btn" onClick={() => setResetFor(null)}>Cancel</button>
          </form>
        )}
      </div>

      <div className="card">
        <h3>Who did what</h3>
        <p style={{ fontSize: 13, color: '#6b7280', marginBottom: 10 }}>
          {actor.role === 'super_admin'
            ? 'Latest admin actions across every district.'
            : `Latest admin actions for ${actor.homeCity}.`}
        </p>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>When</th>
                <th>Person</th>
                <th>Working in</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {events.map((event) => (
                <tr key={event.id}>
                  <td>{event.createdAt ? new Date(event.createdAt).toLocaleString() : ''}</td>
                  <td>{event.actorName}<div style={{ color: '#6b7280', fontSize: 12 }}>{event.roleLabel}</div></td>
                  <td>{event.workingCity === 'ALL' ? 'All districts' : (event.workingCity || '—')}</td>
                  <td><code>{event.action}</code></td>
                </tr>
              ))}
              {events.length === 0 && <tr><td colSpan="4">No admin actions recorded yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function PasswordChange({ onDone }) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [error, setError] = useState('');

  const submit = async (event) => {
    event.preventDefault();
    const res = await api('/api/admin/password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(json.error || 'Could not change the password.');
      return;
    }
    setCurrentPassword('');
    setNewPassword('');
    onDone();
  };

  return (
    <form className="card" onSubmit={submit} style={{ marginBottom: 16 }}>
      <h3>Change your password</h3>
      {error && <div className="admin-login-error">{error}</div>}
      <div className="inline-form">
        <input className="inline-input" type="password" placeholder="Current password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} />
        <input className="inline-input" type="password" placeholder="New password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
        <button className="btn-sm-green" type="submit">Update password</button>
      </div>
    </form>
  );
}
