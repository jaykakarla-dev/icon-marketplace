const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const multer = require('multer');

const { buildIndex, getSvg, findIcon } = require('./lib/iconIndex');
const { streamIconZip, streamCodeZip, renderRaster, buildCode } = require('./lib/zipBuilder');
const pricing = require('./lib/pricing');
const store = require('./lib/store');
const defaultContent = require('./lib/defaultContent');
const auth = require('./lib/auth');
const proRoutes = require('./lib/proRoutes');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());

// Stripe webhook needs the raw body for signature verification — mount before JSON parser.
const stripeClient = require('./lib/stripeClient');
const db = require('./lib/db');
app.post('/api/stripe/webhook', express.raw({ type: 'application/json' }), (req, res) => {
  const stripe = stripeClient.getStripe();
  const secret = stripeClient.webhookSecret();
  if (!stripe) return res.status(400).send('Stripe not configured');
  let event;
  try {
    if (secret) {
      event = stripe.webhooks.constructEvent(req.body, req.headers['stripe-signature'], secret);
    } else {
      event = JSON.parse(req.body.toString());
    }
  } catch (err) {
    return res.status(400).send(`Webhook error: ${err.message}`);
  }
  if (event.type === 'checkout.session.completed') {
    const orderId = event.data.object.metadata && event.data.object.metadata.orderId;
    if (orderId) db.update('orders.json', orderId, { status: 'paid', paidAt: new Date().toISOString() });
  }
  res.json({ received: true });
});

app.use(express.json({ limit: '5mb' }));

// ----- Static assets -----
const PUBLIC_DIR = path.join(__dirname, 'public');
const UPLOAD_DIR = path.join(PUBLIC_DIR, 'uploads');
if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });

// Visitor monitoring (logs page views only, before static is served).
app.set('trust proxy', true);
app.use(proRoutes.tracker);

app.use(express.static(PUBLIC_DIR));
app.use('/svg', express.static(path.join(__dirname, 'svg')));

// ----- Multer for image uploads (admin) -----
const upload = multer({
  storage: multer.diskStorage({
    destination: UPLOAD_DIR,
    filename: (req, file, cb) => {
      const safe = file.originalname.replace(/[^a-z0-9.\-_]/gi, '_');
      cb(null, `${Date.now()}-${safe}`);
    }
  }),
  limits: { fileSize: 8 * 1024 * 1024 },
  fileFilter: (req, file, cb) => cb(null, /^image\//.test(file.mimetype))
});

// =====================================================================
//  PUBLIC ICON API  (open — anyone can connect)
// =====================================================================

// List icons with search, category filter and pagination.
app.get('/api/icons', (req, res) => {
  const { icons, total } = buildIndex();
  const q = (req.query.q || '').toLowerCase().trim();
  const category = (req.query.category || '').trim();
  const page = Math.max(1, parseInt(req.query.page) || 1);
  const limit = Math.min(500, Math.max(1, parseInt(req.query.limit) || 100));

  let result = icons;
  if (category) {
    result = result.filter((i) => i.categories.includes(category));
  }
  if (q) {
    result = result.filter(
      (i) =>
        i.name.includes(q) ||
        i.categories.some((c) => c.toLowerCase().includes(q)) ||
        i.tags.some((t) => t.toLowerCase().includes(q))
    );
  }

  const start = (page - 1) * limit;
  const paged = result.slice(start, start + limit);

  res.json({
    total: result.length,
    grandTotal: total,
    page,
    limit,
    pages: Math.ceil(result.length / limit),
    icons: paged
  });
});

// Categories with counts.
app.get('/api/categories', (req, res) => {
  const { categories } = buildIndex();
  res.json({ categories });
});

// Single icon metadata + code snippets.
app.get('/api/icons/:name', (req, res) => {
  const icon = findIcon(req.params.name);
  const svg = getSvg(req.params.name);
  if (!icon || !svg) return res.status(404).json({ error: 'Icon not found' });
  const code = buildCode(icon.name, svg);
  res.json({ ...icon, svg, code: { react: code.react, vue: code.vue, html: code.html } });
});

// Raw SVG (usable as an <img> src or CDN endpoint).
app.get('/api/icons/:name/svg', (req, res) => {
  let svg = getSvg(req.params.name);
  if (!svg) return res.status(404).send('Not found');
  const color = req.query.color;
  const stroke = req.query.stroke;
  const size = req.query.size;
  if (color) svg = svg.replace(/currentColor/g, color);
  if (stroke) svg = svg.replace(/stroke-width="[^"]*"/, `stroke-width="${Number(stroke) || 2}"`);
  if (size) svg = svg.replace(/width="24"/, `width="${Number(size)}"`).replace(/height="24"/, `height="${Number(size)}"`);
  res.setHeader('Content-Type', 'image/svg+xml');
  res.send(svg);
});

// Per-icon pricing (public).
app.get('/api/icons/:name/price', (req, res) => {
  if (!getSvg(req.params.name)) return res.status(404).json({ error: 'Icon not found' });
  res.json(pricing.iconPricing(req.params.name));
});

// Format-aware download. Paid formats require a valid entitlement token (?token=).
// format = svg | png | jpg | code | bundle(zip)
app.get('/api/icons/:name/download', async (req, res) => {
  try {
    const name = req.params.name;
    let svg = getSvg(name);
    if (!svg) return res.status(404).json({ error: 'Icon not found' });

    const format = (req.query.format || 'bundle').toLowerCase();
    const price = pricing.priceFor(name, format);

    // Digital coating: if the format costs money, require proof of purchase.
    if (price > 0) {
      const token = req.query.token || auth.getToken(req);
      if (!auth.checkDownload(token, name, format)) {
        return res.status(402).json({ error: 'Payment required', price, format, name });
      }
    }

    const color = req.query.color;
    const stroke = req.query.stroke;
    if (color) svg = svg.replace(/currentColor/g, color);
    if (stroke) svg = svg.replace(/stroke-width="[^"]*"/, `stroke-width="${Number(stroke) || 2}"`);

    if (format === 'svg') {
      res.setHeader('Content-Type', 'image/svg+xml');
      res.setHeader('Content-Disposition', `attachment; filename="${name}.svg"`);
      return res.send(svg);
    }
    if (format === 'png' || format === 'jpg') {
      const buf = await renderRaster(svg, format);
      res.setHeader('Content-Type', format === 'png' ? 'image/png' : 'image/jpeg');
      res.setHeader('Content-Disposition', `attachment; filename="${name}.${format}"`);
      return res.send(buf);
    }
    if (format === 'code') {
      return streamCodeZip(res, name, svg);
    }
    // default: full bundle zip (svg+png+jpg+code)
    return streamIconZip(res, name, svg);
  } catch (err) {
    console.error('Download error:', err);
    if (!res.headersSent) res.status(500).json({ error: 'Failed to build download' });
  }
});

// =====================================================================
//  AUTH  (customer accounts + admin)
// =====================================================================

app.post('/api/auth/register', (req, res) => {
  const { name, email, password } = req.body || {};
  if (!name || !email || !password) return res.status(400).json({ error: 'All fields are required' });
  if (password.length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters' });
  const result = auth.registerUser(name, email, password);
  if (result.error) return res.status(409).json(result);
  res.json(result);
});

app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body || {};
  // Allow admin to log in through the same popup.
  const adminToken = auth.adminLogin(email, password);
  if (adminToken) {
    return res.json({ token: adminToken, user: { name: 'Administrator', email, role: 'admin' } });
  }
  const result = auth.loginUser(email, password);
  if (result.error) return res.status(401).json(result);
  res.json(result);
});

app.get('/api/auth/me', auth.requireUser, (req, res) => {
  res.json({ user: req.user });
});

// =====================================================================
//  SITE CONTENT  (public read, admin write)
// =====================================================================

app.get('/api/content', (req, res) => {
  const content = store.read('content.json', defaultContent);
  res.json(content);
});

app.post('/api/admin/login', (req, res) => {
  const { email, password } = req.body || {};
  const token = auth.adminLogin(email, password);
  if (!token) return res.status(401).json({ error: 'Invalid admin credentials' });
  res.json({ token, user: { name: 'Administrator', email, role: 'admin' } });
});

app.put('/api/admin/content', auth.requireAdmin, (req, res) => {
  const content = req.body;
  if (!content || typeof content !== 'object') return res.status(400).json({ error: 'Invalid content' });
  store.write('content.json', content);
  res.json({ ok: true, content });
});

app.post('/api/admin/reset-content', auth.requireAdmin, (req, res) => {
  store.write('content.json', defaultContent);
  res.json({ ok: true, content: defaultContent });
});

app.post('/api/admin/upload', auth.requireAdmin, upload.single('image'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No image uploaded' });
  res.json({ ok: true, url: `/uploads/${req.file.filename}` });
});

app.get('/api/admin/users', auth.requireAdmin, (req, res) => {
  const users = store.read('users.json', []);
  res.json({ users: users.map((u) => ({ id: u.id, name: u.name, email: u.email, createdAt: u.createdAt })) });
});

app.get('/api/admin/stats', auth.requireAdmin, (req, res) => {
  const { total } = buildIndex();
  const users = store.read('users.json', []);
  const content = store.read('content.json', defaultContent);
  res.json({
    icons: total,
    users: users.length,
    sections: (content.sections || []).length,
    products: (content.sections || []).reduce((n, s) => n + (s.items ? s.items.length : 0), 0)
  });
});

// =====================================================================
//  PRO ADMIN + STOREFRONT (products, orders, finance, forms, plans, settings)
// =====================================================================
proRoutes.register(app);

// Health
app.get('/api/health', (req, res) => res.json({ ok: true, service: 'IUI', version: '2.0.0' }));

// SPA-ish fallbacks
app.get('/', (req, res) => res.sendFile(path.join(PUBLIC_DIR, 'index.html')));

app.listen(PORT, () => {
  const { total } = buildIndex();
  console.log(`\n  IUI marketplace running`);
  console.log(`  → http://localhost:${PORT}`);
  console.log(`  → Admin:  http://localhost:${PORT}/admin.html`);
  console.log(`  → API:    http://localhost:${PORT}/api-docs.html`);
  console.log(`  Loaded ${total} icons\n`);
});
