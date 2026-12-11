const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const pool = require('./db');

// This is a test comment

const COOKIE = 'ac_admin';
const TOKEN_HOURS = 12;
const ROLES = ['super_admin', 'org_admin', 'admin'];
const FINAL_HUBS = ['Mbire AH', 'Save AH', 'Rutenga AH', 'Rushinga AH', 'Hurungwe AH'];

const loginAttempts = new Map();

function secret() {
  const value = process.env.JWT_SECRET;
  if (!value) {
    throw new Error('Set JWT_SECRET in backend/.env before starting the API.');
  }
  return value;
}

function readCookie(req, name) {
  const raw = req.headers.cookie || '';
  for (const part of raw.split(';')) {
    const [key, ...rest] = part.trim().split('=');
    if (key === name) return decodeURIComponent(rest.join('='));
  }
  return '';
}

function setAuthCookie(res, userId) {
  const token = jwt.sign({ sub: userId }, secret(), { expiresIn: `${TOKEN_HOURS}h` });
  res.cookie(COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: false,
    maxAge: TOKEN_HOURS * 60 * 60 * 1000,
    path: '/',
  });
}

function clearAuthCookie(res) {
  res.clearCookie(COOKIE, { path: '/' });
}

function publicUser(row) {
  return {
    id: row.id,
    username: row.username,
    email: row.email,
    fullName: row.full_name,
    role: row.role,
    homeCity: row.home_city || '',
    workingCity: row.working_city || (row.role === 'super_admin' ? 'ALL' : ''),
    active: !!row.active,
  };
}

function sameCity(left, right) {
  return String(left || '').trim().toLowerCase() === String(right || '').trim().toLowerCase();
}

function roleLabel(role) {
  if (role === 'super_admin') return 'ICT super admin';
  if (role === 'org_admin') return 'Organisational admin';
  return 'District admin';
}

async function listDistricts() {
  const [rows] = await pool.query(
    'SELECT DISTINCT city FROM locations WHERE city IS NOT NULL AND city <> "" ORDER BY city'
  );
  const names = rows.map((row) => row.city);
  for (const hub of FINAL_HUBS) {
    if (!names.some((name) => sameCity(name, hub))) names.push(hub);
  }
  return names;
}

function canonicalCity(name, districts) {
  const found = districts.find((city) => sameCity(city, name));
  return found || '';
}

async function userFromRequest(req) {
  const token = readCookie(req, COOKIE);
  if (!token) return null;
  let payload;
  try {
    payload = jwt.verify(token, secret());
  } catch {
    return null;
  }
  const [rows] = await pool.query('SELECT * FROM admin_users WHERE id = ? AND active = 1', [payload.sub]);
  return rows[0] ? publicUser(rows[0]) : null;
}

function tooManyAttempts(ip) {
  const row = loginAttempts.get(ip);
  if (!row) return false;
  if (Date.now() > row.until) {
    loginAttempts.delete(ip);
    return false;
  }
  return row.count >= 8;
}

function noteFailure(ip) {
  const row = loginAttempts.get(ip) || { count: 0, until: Date.now() + 15 * 60 * 1000 };
  row.count += 1;
  if (row.count === 1) row.until = Date.now() + 15 * 60 * 1000;
  loginAttempts.set(ip, row);
}

function auditDetail(req) {
  const body = req.body;
  if (!body || typeof body !== 'object') return null;
  const copy = Array.isArray(body) ? { items: body.length } : { ...body };
  if (Array.isArray(copy.rows)) copy.rows = `${copy.rows.length} rows`;
  for (const key of Object.keys(copy)) {
    if (/password/i.test(key)) copy[key] = '[redacted]';
  }
  const text = JSON.stringify(copy);
  return text.length > 400 ? `${text.slice(0, 400)}…` : text;
}

function requestPath(req) {
  return String(req.originalUrl || req.url || '').split('?')[0];
}

async function writeAudit(req, action) {
  if (!req.admin) return;
  await pool.query(
    `INSERT INTO admin_audit
      (actor_id, actor_name, actor_role, home_city, working_city, action, method, path, detail)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      req.admin.id,
      req.admin.fullName,
      req.admin.role,
      req.admin.homeCity || null,
      req.admin.workingCity || null,
      action,
      req.method,
      requestPath(req),
      auditDetail(req),
    ]
  );
}

function canManage(actor, target) {
  if (!actor || !target || actor.id === target.id) return false;
  if (actor.role === 'super_admin') return true;
  return actor.role === 'org_admin'
    && target.role === 'admin'
    && sameCity(actor.homeCity, target.home_city || target.homeCity);
}

function denyUnlessSuper(req, res) {
  if (req.admin?.role === 'super_admin') return false;
  res.status(403).json({ error: 'Only an ICT super admin can add or remove provinces, districts, and wards.' });
  return true;
}

async function initAdminTables() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS admin_users (
      id INT AUTO_INCREMENT PRIMARY KEY,
      username VARCHAR(80) NOT NULL UNIQUE,
      email VARCHAR(160) NOT NULL UNIQUE,
      password_hash VARCHAR(255) NOT NULL,
      full_name VARCHAR(120) NOT NULL,
      role VARCHAR(20) NOT NULL,
      home_city VARCHAR(100) NULL,
      working_city VARCHAR(100) NULL,
      active TINYINT(1) NOT NULL DEFAULT 1,
      created_by INT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    )
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS admin_audit (
      id INT AUTO_INCREMENT PRIMARY KEY,
      actor_id INT NULL,
      actor_name VARCHAR(120) NOT NULL,
      actor_role VARCHAR(20) NOT NULL,
      home_city VARCHAR(100) NULL,
      working_city VARCHAR(100) NULL,
      action VARCHAR(80) NOT NULL,
      method VARCHAR(10) NULL,
      path VARCHAR(255) NULL,
      detail TEXT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_audit_created (created_at),
      INDEX idx_audit_actor (actor_id)
    )
  `);

  const [[{ superCount }]] = await pool.query(
    "SELECT COUNT(*) AS superCount FROM admin_users WHERE role = 'super_admin'"
  );
  if (superCount > 0) return;

  const username = String(process.env.SUPER_ADMIN_USERNAME || 'ict').trim().toLowerCase();
  const email = String(process.env.SUPER_ADMIN_EMAIL || 'ict@agrosphere.local').trim().toLowerCase();
  const password = String(process.env.SUPER_ADMIN_PASSWORD || '');
  if (!password) {
    console.warn('No ICT super admin yet. Set SUPER_ADMIN_USERNAME, SUPER_ADMIN_EMAIL, and SUPER_ADMIN_PASSWORD in backend/.env, then restart.');
    return;
  }
  const passwordHash = await bcrypt.hash(password, 10);
  await pool.query(
    `INSERT INTO admin_users (username, email, password_hash, full_name, role, home_city, working_city)
     VALUES (?, ?, ?, 'ICT Super Admin', 'super_admin', NULL, 'ALL')`,
    [username, email, passwordHash]
  );
  console.log(`ICT super admin ready. Sign in as ${username} or ${email}.`);
}

function mountAdminAuth(app) {
  app.use(async (req, res, next) => {
    const path = requestPath(req);
    const isAdmin = path === '/api/admin' || path.startsWith('/api/admin/');
    const isDashboard = path === '/api/dashboard' || path.startsWith('/api/dashboard/');
    if (!isAdmin && !isDashboard) return next();
    if (req.method === 'POST' && (path === '/api/admin/login' || path === '/api/admin/logout')) return next();
    try {
      const user = await userFromRequest(req);
      if (!user) return res.status(401).json({ error: 'Sign in required.' });
      req.admin = user;
      next();
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.use((req, res, next) => {
    const path = requestPath(req);
    if (!path.startsWith('/api/admin/')) return next();
    if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return next();
    res.on('finish', () => {
      if (!req.admin || res.statusCode < 200 || res.statusCode >= 300) return;
      writeAudit(req, `${req.method} ${path}`).catch((err) => {
        console.error('Audit write failed:', err.message);
      });
    });
    next();
  });

  app.post('/api/admin/login', async (req, res) => {
    const ip = req.ip || req.socket?.remoteAddress || 'unknown';
    if (tooManyAttempts(ip)) {
      return res.status(429).json({ error: 'Too many sign-in attempts. Wait 15 minutes and try again.' });
    }
    const identifier = String(req.body.identifier || req.body.username || req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');
    if (!identifier || !password) {
      return res.status(400).json({ error: 'Enter your email or username, and your password.' });
    }
    try {
      const [rows] = await pool.query(
        'SELECT * FROM admin_users WHERE username = ? OR email = ? LIMIT 1',
        [identifier, identifier]
      );
      const row = rows[0];
      const match = row ? await bcrypt.compare(password, row.password_hash) : false;
      if (!row || !match || !row.active) {
        noteFailure(ip);
        return res.status(401).json({ error: 'Those details do not match an admin account.' });
      }
      loginAttempts.delete(ip);
      let workingCity = row.working_city || '';
      if (row.role === 'super_admin') {
        if (!workingCity) workingCity = 'ALL';
      } else if (!workingCity || workingCity === 'ALL') {
        workingCity = row.home_city || '';
      }
      if (workingCity !== row.working_city) {
        await pool.query('UPDATE admin_users SET working_city = ? WHERE id = ?', [workingCity, row.id]);
        row.working_city = workingCity;
      }
      const user = publicUser(row);
      req.admin = user;
      setAuthCookie(res, row.id);
      res.json({ user });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/admin/logout', (req, res) => {
    clearAuthCookie(res);
    res.json({ success: true });
  });

  app.get('/api/admin/me', (req, res) => {
    res.json({ user: req.admin, roleLabel: roleLabel(req.admin.role) });
  });

  app.put('/api/admin/session', async (req, res) => {
    const requested = String(req.body.workingCity || '').trim();
    try {
      let workingCity = '';
      if (req.admin.role === 'super_admin' && (!requested || requested === 'ALL')) {
        workingCity = 'ALL';
      } else {
        const districts = await listDistricts();
        workingCity = canonicalCity(requested, districts);
        if (!workingCity) {
          return res.status(400).json({ error: 'Choose a district that exists in the system.' });
        }
      }
      await pool.query('UPDATE admin_users SET working_city = ? WHERE id = ?', [workingCity, req.admin.id]);
      req.admin = { ...req.admin, workingCity };
      res.json({ user: req.admin });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/admin/password', async (req, res) => {
    const currentPassword = String(req.body.currentPassword || '');
    const newPassword = String(req.body.newPassword || '');
    if (newPassword.length < 8) {
      return res.status(400).json({ error: 'Use a password of at least 8 characters.' });
    }
    try {
      const [rows] = await pool.query('SELECT password_hash FROM admin_users WHERE id = ?', [req.admin.id]);
      const match = rows[0] && await bcrypt.compare(currentPassword, rows[0].password_hash);
      if (!match) return res.status(400).json({ error: 'The current password is wrong.' });
      const passwordHash = await bcrypt.hash(newPassword, 10);
      await pool.query('UPDATE admin_users SET password_hash = ? WHERE id = ?', [passwordHash, req.admin.id]);
      res.json({ success: true });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.get('/api/admin/users', async (req, res) => {
    if (req.admin.role === 'admin') {
      return res.status(403).json({ error: 'District admins cannot manage other accounts.' });
    }
    try {
      const [rows] = req.admin.role === 'super_admin'
        ? await pool.query("SELECT * FROM admin_users ORDER BY FIELD(role, 'super_admin', 'org_admin', 'admin'), full_name")
        : await pool.query(
          "SELECT * FROM admin_users WHERE LOWER(home_city) = LOWER(?) OR id = ? ORDER BY FIELD(role, 'org_admin', 'admin'), full_name",
          [req.admin.homeCity, req.admin.id]
        );
      res.json({ users: rows.map(publicUser) });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/admin/users', async (req, res) => {
    const fullName = String(req.body.fullName || '').trim().replace(/\s+/g, ' ');
    const username = String(req.body.username || '').trim().toLowerCase();
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');
    const role = String(req.body.role || '').trim();
    let homeCity = String(req.body.homeCity || '').trim();

    if (!fullName || !username || !email || !ROLES.includes(role)) {
      return res.status(400).json({ error: 'Enter a name, username, email, and role.' });
    }
    if (!/^[a-z0-9._-]{3,80}$/.test(username)) {
      return res.status(400).json({ error: 'Username must be 3–80 characters: letters, numbers, dots, underscores, or hyphens.' });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'Enter a valid email address.' });
    }
    if (password.length < 8) {
      return res.status(400).json({ error: 'Use a password of at least 8 characters.' });
    }

    if (req.admin.role === 'admin') {
      return res.status(403).json({ error: 'District admins cannot create accounts.' });
    }
    if (req.admin.role === 'org_admin') {
      if (role !== 'admin') {
        return res.status(403).json({ error: 'An organisational admin can only create district admins for their own district.' });
      }
      homeCity = req.admin.homeCity;
    }
    if (role !== 'super_admin' && !homeCity) {
      return res.status(400).json({ error: 'Choose the home district for this account.' });
    }
    if (role === 'super_admin') homeCity = '';

    try {
      if (homeCity) {
        const districts = await listDistricts();
        const canonical = canonicalCity(homeCity, districts);
        if (!canonical) return res.status(400).json({ error: 'That home district is not in the system yet.' });
        homeCity = canonical;
      }
      if (role === 'org_admin') {
        const [existing] = await pool.query(
          "SELECT id FROM admin_users WHERE role = 'org_admin' AND active = 1 AND LOWER(home_city) = LOWER(?) LIMIT 1",
          [homeCity]
        );
        if (existing.length) {
          return res.status(400).json({ error: `${homeCity} already has an organisational admin.` });
        }
      }
      const passwordHash = await bcrypt.hash(password, 10);
      const [result] = await pool.query(
        `INSERT INTO admin_users (username, email, password_hash, full_name, role, home_city, working_city, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          username,
          email,
          passwordHash,
          fullName,
          role,
          homeCity || null,
          role === 'super_admin' ? 'ALL' : homeCity,
          req.admin.id,
        ]
      );
      const [rows] = await pool.query('SELECT * FROM admin_users WHERE id = ?', [result.insertId]);
      res.json({ user: publicUser(rows[0]) });
    } catch (err) {
      if (err.code === 'ER_DUP_ENTRY') {
        return res.status(400).json({ error: 'That username or email is already in use.' });
      }
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/admin/users/:id/password', async (req, res) => {
    const newPassword = String(req.body.password || '');
    if (newPassword.length < 8) {
      return res.status(400).json({ error: 'Use a password of at least 8 characters.' });
    }
    try {
      const [rows] = await pool.query('SELECT * FROM admin_users WHERE id = ?', [req.params.id]);
      const target = rows[0];
      if (!target) return res.status(404).json({ error: 'That account was not found.' });
      if (!canManage(req.admin, target)) {
        return res.status(403).json({ error: 'You can only reset passwords for accounts below you in your district.' });
      }
      const passwordHash = await bcrypt.hash(newPassword, 10);
      await pool.query('UPDATE admin_users SET password_hash = ? WHERE id = ?', [passwordHash, target.id]);
      res.json({ success: true });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/admin/users/:id/active', async (req, res) => {
    const active = req.body.active ? 1 : 0;
    try {
      const [rows] = await pool.query('SELECT * FROM admin_users WHERE id = ?', [req.params.id]);
      const target = rows[0];
      if (!target) return res.status(404).json({ error: 'That account was not found.' });
      if (!canManage(req.admin, target)) {
        return res.status(403).json({ error: 'You can only change accounts below you in your district.' });
      }
      if (!active && target.role === 'super_admin') {
        const [[{ left }]] = await pool.query(
          "SELECT COUNT(*) AS left FROM admin_users WHERE role = 'super_admin' AND active = 1 AND id <> ?",
          [target.id]
        );
        if (!left) return res.status(400).json({ error: 'Keep at least one active ICT super admin.' });
      }
      await pool.query('UPDATE admin_users SET active = ? WHERE id = ?', [active, target.id]);
      res.json({ success: true });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.get('/api/admin/audit', async (req, res) => {
    if (req.admin.role === 'admin') {
      return res.status(403).json({ error: 'District admins cannot open the account activity list.' });
    }
    try {
      const [rows] = req.admin.role === 'super_admin'
        ? await pool.query('SELECT * FROM admin_audit ORDER BY id DESC LIMIT 80')
        : await pool.query(
          `SELECT * FROM admin_audit
           WHERE LOWER(home_city) = LOWER(?) OR LOWER(working_city) = LOWER(?)
           ORDER BY id DESC LIMIT 80`,
          [req.admin.homeCity, req.admin.homeCity]
        );
      res.json({
        events: rows.map((row) => ({
          id: row.id,
          actorName: row.actor_name,
          actorRole: row.actor_role,
          roleLabel: roleLabel(row.actor_role),
          homeCity: row.home_city || '',
          workingCity: row.working_city || '',
          action: row.action,
          detail: row.detail || '',
          createdAt: row.created_at,
        })),
      });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });
}

module.exports = { initAdminTables, mountAdminAuth, denyUnlessSuper, roleLabel };
