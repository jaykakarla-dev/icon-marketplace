const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const store = require('./store');

const SECRET = process.env.IUI_SECRET;
if (!SECRET || SECRET.length < 32) {
  throw new Error('Set IUI_SECRET to at least 32 characters before starting the server.');
}

const ADMIN_EMAIL = process.env.IUI_ADMIN_EMAIL;
const ADMIN_PASSWORD = process.env.IUI_ADMIN_PASSWORD;

function sign(payload) {
  return jwt.sign(payload, SECRET, { expiresIn: '7d' });
}

function verify(token) {
  try {
    return jwt.verify(token, SECRET);
  } catch (e) {
    return null;
  }
}

function getToken(req) {
  const h = req.headers.authorization || '';
  if (h.startsWith('Bearer ')) return h.slice(7);
  return null;
}

// Middleware: require a valid admin token.
function requireAdmin(req, res, next) {
  const payload = verify(getToken(req));
  if (!payload || payload.role !== 'admin') {
    return res.status(401).json({ error: 'Admin authentication required' });
  }
  req.user = payload;
  next();
}

// Middleware: require any valid user (admin or customer).
function requireUser(req, res, next) {
  const payload = verify(getToken(req));
  if (!payload) return res.status(401).json({ error: 'Authentication required' });
  req.user = payload;
  next();
}

// Short-lived download entitlement token. Proves a set of items was paid for.
function issueDownloadToken(items) {
  return jwt.sign({ scope: 'download', items }, SECRET, { expiresIn: '2h' });
}

// Returns true if the token entitles this icon (name, format).
function checkDownload(token, name, format) {
  const payload = verify(token);
  if (!payload || payload.scope !== 'download' || !Array.isArray(payload.items)) return false;
  return payload.items.some((it) => {
    if (it.name !== name) return false;
    // A "bundle" entitlement covers every single format too.
    return it.format === 'bundle' || it.format === format;
  });
}

// Returns true if the token entitles this product download.
function checkProductDownload(token, productId) {
  const payload = verify(token);
  if (!payload || payload.scope !== 'download' || !Array.isArray(payload.items)) return false;
  return payload.items.some((it) => it.productId === productId);
}

function adminLogin(email, password) {
  if (ADMIN_EMAIL && ADMIN_PASSWORD && ADMIN_PASSWORD.length >= 12 && email === ADMIN_EMAIL && password === ADMIN_PASSWORD) {
    return sign({ email, role: 'admin', name: 'Administrator' });
  }
  return null;
}

function registerUser(name, email, password) {
  const users = store.read('users.json', []);
  if (users.find((u) => u.email === email)) {
    return { error: 'An account with this email already exists' };
  }
  const hash = bcrypt.hashSync(password, 10);
  const user = { id: Date.now().toString(36), name, email, hash, createdAt: new Date().toISOString() };
  users.push(user);
  store.write('users.json', users);
  return { token: sign({ id: user.id, email, role: 'user', name }), user: publicUser(user) };
}

function loginUser(email, password) {
  const users = store.read('users.json', []);
  const user = users.find((u) => u.email === email);
  if (!user || !bcrypt.compareSync(password, user.hash)) {
    return { error: 'Invalid email or password' };
  }
  return { token: sign({ id: user.id, email, role: 'user', name: user.name }), user: publicUser(user) };
}

function publicUser(u) {
  return { id: u.id, name: u.name, email: u.email, createdAt: u.createdAt };
}

module.exports = {
  requireAdmin,
  requireUser,
  adminLogin,
  registerUser,
  loginUser,
  verify,
  getToken,
  issueDownloadToken,
  checkDownload,
  checkProductDownload,
  ADMIN_EMAIL
};
