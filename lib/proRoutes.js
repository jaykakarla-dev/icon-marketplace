// Pro admin + storefront API. Registered onto the Express app from server.js.
const crypto = require('crypto');
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const db = require('./db');
const store = require('./store');
const auth = require('./auth');
const defaults = require('./proDefaults');
const pricing = require('./pricing');
const stripeClient = require('./stripeClient');
const { buildIndex } = require('./iconIndex');

// Private directory for paid product deliverables (never served statically).
const FILES_DIR = path.join(__dirname, '..', 'data', 'files');
function ensureFilesDir() { if (!fs.existsSync(FILES_DIR)) fs.mkdirSync(FILES_DIR, { recursive: true }); }

const productUpload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => { ensureFilesDir(); cb(null, FILES_DIR); },
    filename: (req, file, cb) => {
      const safe = file.originalname.replace(/[^a-z0-9.\-_]/gi, '_');
      cb(null, `${Date.now()}-${safe}`);
    }
  }),
  limits: { fileSize: 200 * 1024 * 1024 }
});

// Build entitlement items (icons + products) from a paid order.
function entitlementItems(order) {
  return (order.items || []).map((l) => {
    if (l.type === 'icon') return { name: l.name, format: l.format };
    if (l.type === 'product') return { productId: l.productId };
    return null;
  }).filter(Boolean);
}

const FILES = {
  products: 'products.json',
  orders: 'orders.json',
  forms: 'forms.json',
  submissions: 'submissions.json',
  plans: 'plans.json',
  subscriptions: 'subscriptions.json',
  visits: 'visits.json'
};

const MAX_VISITS = 8000;
let visitBuffer = null;

// Visitor tracking middleware (mounted before static in server.js).
function tracker(req, res, next) {
  try {
    const p = req.path;
    const isPage = req.method === 'GET' && !p.startsWith('/api/') &&
      !/\.(css|js|svg|png|jpg|jpeg|ico|json|zip|woff2?|map)$/i.test(p);
    if (isPage) {
      if (!visitBuffer) visitBuffer = db.all(FILES.visits);
      const ipHash = crypto.createHash('sha256').update(String(req.ip || req.headers['x-forwarded-for'] || '')).digest('hex').slice(0, 16);
      const uaHash = crypto.createHash('sha256').update(String(req.headers['user-agent'] || '')).digest('hex').slice(0, 12);
      visitBuffer.unshift({ ts: new Date().toISOString(), path: p === '/' ? '/' : p, ref: req.headers.referer || '', ipHash, uaHash });
      if (visitBuffer.length > MAX_VISITS) visitBuffer.length = MAX_VISITS;
      // Throttle writes so we don't hit disk on every hit.
      if (!tracker._pending) {
        tracker._pending = setTimeout(() => { db.save(FILES.visits, visitBuffer); tracker._pending = null; }, 2000);
      }
    }
  } catch (e) { /* never block a request on analytics */ }
  next();
}

function getSettings() {
  return store.read('settings.json', defaults.settings);
}
function getIconPrices() {
  return store.read('iconPrices.json', defaults.iconPrices);
}

// Ensure seed collections exist on first run.
function seed() {
  if (!store.read('settings.json', null)) store.write('settings.json', defaults.settings);
  if (!Array.isArray(store.read('plans.json', null))) store.write('plans.json', defaults.plans);
  if (!Array.isArray(store.read('products.json', null))) store.write('products.json', defaults.products);
  if (!Array.isArray(store.read('forms.json', null))) store.write('forms.json', defaults.forms);
  if (!store.read('iconPrices.json', null)) store.write('iconPrices.json', defaults.iconPrices);
}

function num(v, d = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n : d;
}

function register(app) {
  seed();
  const { requireAdmin } = auth;

  // =============================================================
  //  PUBLIC STOREFRONT
  // =============================================================

  // Public settings (only safe fields).
  app.get('/api/settings', (req, res) => {
    const s = getSettings();
    res.json({
      general: { siteName: s.general?.siteName, siteUrl: s.general?.siteUrl, supportEmail: s.general?.supportEmail },
      currency: s.currency,
      icons: { freeByDefault: s.icons?.freeByDefault, formats: s.icons?.formats, bundleDiscountPercent: s.icons?.bundleDiscountPercent },
      seo: s.seo,
      features: s.features,
      payments: { provider: s.payments?.provider, taxPercent: s.payments?.taxPercent }
    });
  });

  app.get('/api/products', (req, res) => {
    let items = db.all(FILES.products).filter((p) => p.status === 'active');
    const type = (req.query.type || '').trim();
    if (type) items = items.filter((p) => p.type === type);
    const safe = items.map(({ fileName, ...p }) => ({ ...p, hasFile: !!fileName }));
    res.json({ products: safe });
  });

  app.get('/api/plans', (req, res) => {
    res.json({ plans: db.all(FILES.plans).filter((p) => p.active) });
  });

  // (Icon price lookup lives in server.js via lib/pricing.)

  // Public form fetch (for rendering on the site).
  app.get('/api/forms/:id', (req, res) => {
    const form = db.find(FILES.forms, req.params.id) || db.all(FILES.forms).find((f) => f.name === req.params.id);
    if (!form || !form.active) return res.status(404).json({ error: 'Form not found' });
    res.json({ form });
  });

  // Public form submission.
  app.post('/api/forms/:id/submit', (req, res) => {
    const form = db.find(FILES.forms, req.params.id) || db.all(FILES.forms).find((f) => f.name === req.params.id);
    if (!form || !form.active) return res.status(404).json({ error: 'Form not found' });
    const data = req.body && typeof req.body === 'object' ? req.body : {};
    for (const f of form.fields || []) {
      if (f.required && !String(data[f.id] || '').trim()) {
        return res.status(400).json({ error: `Field "${f.label}" is required` });
      }
    }
    const sub = db.create(FILES.submissions, { formId: form.id, formName: form.name, data });
    res.json({ ok: true, id: sub.id });
  });

  // Build normalized line items from a mixed cart (products + icons).
  function buildLines(items) {
    const products = db.all(FILES.products);
    return items.map((it) => {
      if (it.type === 'icon') {
        const format = (it.format || 'bundle').toLowerCase();
        const price = pricing.priceFor(it.name, format);
        return { type: 'icon', name: it.name, format, title: `${it.name} (${format})`, price, qty: 1 };
      }
      const p = products.find((x) => x.id === it.id);
      const price = p ? num(p.salePrice > 0 ? p.salePrice : p.price) : num(it.price);
      return { type: 'product', productId: it.id, title: p ? p.title : it.title || 'Item', price, qty: num(it.qty, 1) };
    });
  }

  // Public checkout (creates a PENDING order). Returns order + a payment intent id (mock).
  app.post('/api/checkout', (req, res) => {
    const { items, customer } = req.body || {};
    if (!Array.isArray(items) || !items.length) return res.status(400).json({ error: 'No items in cart' });
    const s = getSettings();
    const line = buildLines(items);
    const subtotal = line.reduce((n, l) => n + l.price * l.qty, 0);
    const tax = +(subtotal * (num(s.payments?.taxPercent) / 100)).toFixed(2);
    const total = +(subtotal + tax).toFixed(2);
    const order = db.create(FILES.orders, {
      items: line,
      customer: { name: customer?.name || 'Guest', email: customer?.email || '' },
      subtotal: +subtotal.toFixed(2), tax, total, status: 'pending',
      provider: s.payments?.provider || 'manual'
    });
    res.json({ ok: true, order, paymentIntent: 'pi_' + order.id, provider: order.provider });
  });

  // Mock payment confirmation (used when no live gateway is configured).
  app.post('/api/orders/:id/pay', (req, res) => {
    const order = db.find(FILES.orders, req.params.id);
    if (!order) return res.status(404).json({ error: 'Order not found' });
    if (stripeClient.isEnabled()) {
      return res.status(400).json({ error: 'Stripe is enabled — use the hosted checkout.' });
    }
    db.update(FILES.orders, order.id, { status: 'paid', paidAt: new Date().toISOString() });
    const items = entitlementItems(order);
    const downloadToken = items.length ? auth.issueDownloadToken(items) : null;
    res.json({ ok: true, order: { ...order, status: 'paid' }, downloadToken });
  });

  // Create a Stripe Checkout Session for a pending order.
  app.post('/api/orders/:id/stripe-session', async (req, res) => {
    const order = db.find(FILES.orders, req.params.id);
    if (!order) return res.status(404).json({ error: 'Order not found' });
    const stripe = stripeClient.getStripe();
    if (!stripe) return res.status(400).json({ error: 'Stripe is not configured' });
    const s = getSettings();
    const cur = (s.currency && s.currency.code ? s.currency.code : 'usd').toLowerCase();
    const origin = req.headers.origin || `${req.protocol}://${req.get('host')}`;
    try {
      const session = await stripe.checkout.sessions.create({
        mode: 'payment',
        line_items: (order.items || []).map((l) => ({
          quantity: l.qty || 1,
          price_data: {
            currency: cur,
            unit_amount: Math.round(num(l.price) * 100),
            product_data: { name: l.title || 'Item' }
          }
        })),
        customer_email: order.customer && order.customer.email ? order.customer.email : undefined,
        success_url: `${origin}/?iui_order=${order.id}&session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${origin}/?iui_cancel=1`,
        metadata: { orderId: order.id }
      });
      db.update(FILES.orders, order.id, { stripeSessionId: session.id });
      res.json({ ok: true, url: session.url, sessionId: session.id });
    } catch (e) {
      res.status(500).json({ error: 'Stripe error: ' + e.message });
    }
  });

  // Verify a Stripe session after the shopper returns; issues the download token.
  app.get('/api/orders/:id/verify', async (req, res) => {
    const order = db.find(FILES.orders, req.params.id);
    if (!order) return res.status(404).json({ error: 'Order not found' });
    const stripe = stripeClient.getStripe();
    // Already paid (e.g. via webhook)?
    const issue = () => {
      const items = entitlementItems(db.find(FILES.orders, order.id));
      return items.length ? auth.issueDownloadToken(items) : null;
    };
    if (order.status === 'paid') return res.json({ ok: true, paid: true, downloadToken: issue() });
    if (!stripe) return res.status(400).json({ error: 'Stripe is not configured' });
    try {
      const sessionId = req.query.session_id || order.stripeSessionId;
      const session = await stripe.checkout.sessions.retrieve(sessionId);
      if (session && session.payment_status === 'paid') {
        db.update(FILES.orders, order.id, { status: 'paid', paidAt: new Date().toISOString() });
        return res.json({ ok: true, paid: true, downloadToken: issue() });
      }
      res.json({ ok: true, paid: false });
    } catch (e) {
      res.status(500).json({ error: 'Verification failed: ' + e.message });
    }
  });

  // Public subscribe to a SaaS plan.
  app.post('/api/subscribe', (req, res) => {
    const { email, planId, name } = req.body || {};
    if (!email || !planId) return res.status(400).json({ error: 'Email and plan are required' });
    const plan = db.find(FILES.plans, planId);
    if (!plan) return res.status(404).json({ error: 'Plan not found' });
    const sub = db.create(FILES.subscriptions, {
      email, name: name || '', planId, planName: plan.name, price: plan.price, interval: plan.interval, status: 'active'
    });
    res.json({ ok: true, subscription: sub });
  });

  // =============================================================
  //  ADMIN — SETTINGS
  // =============================================================
  app.get('/api/admin/settings', requireAdmin, (req, res) => res.json({ settings: getSettings() }));

  app.put('/api/admin/settings', requireAdmin, (req, res) => {
    const incoming = req.body && typeof req.body === 'object' ? req.body : {};
    const merged = { ...getSettings(), ...incoming };
    store.write('settings.json', merged);
    res.json({ ok: true, settings: merged });
  });

  // =============================================================
  //  ADMIN — ICON PRICING
  // =============================================================
  app.get('/api/admin/icon-prices', requireAdmin, (req, res) => {
    const s = getSettings();
    res.json({ pricing: s.icons, overrides: getIconPrices().overrides || {} });
  });

  app.put('/api/admin/icon-prices', requireAdmin, (req, res) => {
    const body = req.body || {};
    if (body.pricing && typeof body.pricing === 'object') {
      const s = getSettings();
      const p = body.pricing;
      s.icons = {
        ...s.icons,
        freeByDefault: p.freeByDefault != null ? !!p.freeByDefault : s.icons.freeByDefault,
        bundleDiscountPercent: p.bundleDiscountPercent != null ? num(p.bundleDiscountPercent) : s.icons.bundleDiscountPercent,
        formats: p.formats && typeof p.formats === 'object'
          ? { svg: num(p.formats.svg), png: num(p.formats.png), jpg: num(p.formats.jpg), code: num(p.formats.code) }
          : s.icons.formats
      };
      store.write('settings.json', s);
    }
    if (body.overrides && typeof body.overrides === 'object') {
      store.write('iconPrices.json', { overrides: body.overrides });
    }
    res.json({ ok: true });
  });

  // =============================================================
  //  ADMIN — PRODUCTS  (CRUD)
  // =============================================================
  app.get('/api/admin/products', requireAdmin, (req, res) => res.json({ products: db.all(FILES.products) }));

  app.post('/api/admin/products', requireAdmin, (req, res) => {
    const b = req.body || {};
    if (!b.title) return res.status(400).json({ error: 'Title is required' });
    const product = db.create(FILES.products, {
      type: b.type || 'template',
      title: b.title,
      description: b.description || '',
      tag: b.tag || '',
      category: b.category || 'Products',
      price: num(b.price),
      salePrice: num(b.salePrice),
      image: b.image || '',
      downloads: 0,
      status: b.status || 'active'
    });
    res.json({ ok: true, product });
  });

  app.put('/api/admin/products/:id', requireAdmin, (req, res) => {
    const b = req.body || {};
    const patch = {};
    ['type', 'title', 'description', 'tag', 'category', 'image', 'status'].forEach((k) => { if (b[k] != null) patch[k] = b[k]; });
    ['price', 'salePrice', 'downloads'].forEach((k) => { if (b[k] != null) patch[k] = num(b[k]); });
    const product = db.update(FILES.products, req.params.id, patch);
    if (!product) return res.status(404).json({ error: 'Product not found' });
    res.json({ ok: true, product });
  });

  app.delete('/api/admin/products/:id', requireAdmin, (req, res) => {
    const product = db.find(FILES.products, req.params.id);
    if (product && product.fileName) {
      try { fs.unlinkSync(path.join(FILES_DIR, product.fileName)); } catch (e) { }
    }
    const ok = db.remove(FILES.products, req.params.id);
    res.json({ ok });
  });

  // Upload a deliverable file for a product (stored privately).
  app.post('/api/admin/products/:id/file', requireAdmin, productUpload.single('file'), (req, res) => {
    if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
    const product = db.update(FILES.products, req.params.id, {
      fileName: req.file.filename, fileOriginal: req.file.originalname, fileSize: req.file.size
    });
    if (!product) return res.status(404).json({ error: 'Product not found' });
    res.json({ ok: true, product });
  });

  // Paid product download — requires a valid entitlement token.
  app.get('/api/products/:id/download', (req, res) => {
    const product = db.find(FILES.products, req.params.id);
    if (!product) return res.status(404).json({ error: 'Product not found' });
    if (!product.fileName) return res.status(404).json({ error: 'No deliverable file for this product yet' });
    const price = num(product.salePrice > 0 ? product.salePrice : product.price);
    if (price > 0) {
      const token = req.query.token || auth.getToken(req);
      if (!auth.checkProductDownload(token, product.id)) {
        return res.status(402).json({ error: 'Payment required', price });
      }
    }
    const filePath = path.join(FILES_DIR, product.fileName);
    if (!fs.existsSync(filePath)) return res.status(404).json({ error: 'File missing' });
    db.update(FILES.products, product.id, { downloads: num(product.downloads) + 1 });
    res.download(filePath, product.fileOriginal || product.fileName);
  });

  // =============================================================
  //  ADMIN — PLANS (SaaS)
  // =============================================================
  app.get('/api/admin/plans', requireAdmin, (req, res) => res.json({ plans: db.all(FILES.plans) }));

  app.post('/api/admin/plans', requireAdmin, (req, res) => {
    const b = req.body || {};
    if (!b.name) return res.status(400).json({ error: 'Name is required' });
    const plan = db.create(FILES.plans, {
      name: b.name, price: num(b.price), interval: b.interval || 'month',
      features: Array.isArray(b.features) ? b.features : [], highlighted: !!b.highlighted, active: b.active !== false
    });
    res.json({ ok: true, plan });
  });

  app.put('/api/admin/plans/:id', requireAdmin, (req, res) => {
    const b = req.body || {};
    const patch = {};
    ['name', 'interval'].forEach((k) => { if (b[k] != null) patch[k] = b[k]; });
    if (b.price != null) patch.price = num(b.price);
    if (Array.isArray(b.features)) patch.features = b.features;
    if (b.highlighted != null) patch.highlighted = !!b.highlighted;
    if (b.active != null) patch.active = !!b.active;
    const plan = db.update(FILES.plans, req.params.id, patch);
    if (!plan) return res.status(404).json({ error: 'Plan not found' });
    res.json({ ok: true, plan });
  });

  app.delete('/api/admin/plans/:id', requireAdmin, (req, res) => res.json({ ok: db.remove(FILES.plans, req.params.id) }));

  // =============================================================
  //  ADMIN — FORMS (form creator) + submissions
  // =============================================================
  app.get('/api/admin/forms', requireAdmin, (req, res) => res.json({ forms: db.all(FILES.forms) }));

  app.post('/api/admin/forms', requireAdmin, (req, res) => {
    const b = req.body || {};
    if (!b.title) return res.status(400).json({ error: 'Title is required' });
    const form = db.create(FILES.forms, {
      name: (b.name || b.title).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, ''),
      title: b.title, description: b.description || '', submitText: b.submitText || 'Submit',
      active: b.active !== false, fields: Array.isArray(b.fields) ? b.fields : []
    });
    res.json({ ok: true, form });
  });

  app.put('/api/admin/forms/:id', requireAdmin, (req, res) => {
    const b = req.body || {};
    const patch = {};
    ['name', 'title', 'description', 'submitText'].forEach((k) => { if (b[k] != null) patch[k] = b[k]; });
    if (b.active != null) patch.active = !!b.active;
    if (Array.isArray(b.fields)) patch.fields = b.fields;
    const form = db.update(FILES.forms, req.params.id, patch);
    if (!form) return res.status(404).json({ error: 'Form not found' });
    res.json({ ok: true, form });
  });

  app.delete('/api/admin/forms/:id', requireAdmin, (req, res) => res.json({ ok: db.remove(FILES.forms, req.params.id) }));

  app.get('/api/admin/forms/:id/submissions', requireAdmin, (req, res) => {
    const subs = db.all(FILES.submissions).filter((s) => s.formId === req.params.id);
    res.json({ submissions: subs });
  });

  app.delete('/api/admin/submissions/:id', requireAdmin, (req, res) => res.json({ ok: db.remove(FILES.submissions, req.params.id) }));

  // =============================================================
  //  ADMIN — ORDERS / SALES
  // =============================================================
  app.get('/api/admin/orders', requireAdmin, (req, res) => {
    let orders = db.all(FILES.orders);
    const status = (req.query.status || '').trim();
    if (status) orders = orders.filter((o) => o.status === status);
    res.json({ orders });
  });

  app.post('/api/admin/orders', requireAdmin, (req, res) => {
    const b = req.body || {};
    const items = Array.isArray(b.items) ? b.items.map((i) => ({ title: i.title || 'Item', price: num(i.price), qty: num(i.qty, 1) })) : [];
    const subtotal = items.reduce((n, l) => n + l.price * l.qty, 0);
    const order = db.create(FILES.orders, {
      items, customer: { name: b.customerName || 'Manual', email: b.customerEmail || '' },
      subtotal: +subtotal.toFixed(2), tax: 0, total: +subtotal.toFixed(2), status: b.status || 'paid'
    });
    res.json({ ok: true, order });
  });

  app.put('/api/admin/orders/:id', requireAdmin, (req, res) => {
    const order = db.update(FILES.orders, req.params.id, { status: (req.body || {}).status });
    if (!order) return res.status(404).json({ error: 'Order not found' });
    res.json({ ok: true, order });
  });

  app.delete('/api/admin/orders/:id', requireAdmin, (req, res) => res.json({ ok: db.remove(FILES.orders, req.params.id) }));

  // =============================================================
  //  ADMIN — FINANCE (aggregations)
  // =============================================================
  app.get('/api/admin/finance', requireAdmin, (req, res) => {
    const orders = db.all(FILES.orders);
    const paid = orders.filter((o) => o.status === 'paid');
    const pending = orders.filter((o) => o.status === 'pending');
    const refunded = orders.filter((o) => o.status === 'refunded');
    const totalRevenue = paid.reduce((n, o) => n + num(o.total), 0);
    const pendingRevenue = pending.reduce((n, o) => n + num(o.total), 0);
    const refundedAmount = refunded.reduce((n, o) => n + num(o.total), 0);

    // Last 6 months revenue.
    const months = [];
    const now = new Date();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = d.toLocaleString('en', { month: 'short' });
      const revenue = paid
        .filter((o) => (o.createdAt || '').slice(0, 7) === key)
        .reduce((n, o) => n + num(o.total), 0);
      months.push({ key, label, revenue: +revenue.toFixed(2) });
    }

    // Top products by revenue.
    const map = {};
    paid.forEach((o) => (o.items || []).forEach((l) => {
      const k = l.title || l.productId || 'Item';
      map[k] = (map[k] || 0) + num(l.price) * num(l.qty, 1);
    }));
    const topProducts = Object.entries(map).map(([title, revenue]) => ({ title, revenue: +revenue.toFixed(2) }))
      .sort((a, b) => b.revenue - a.revenue).slice(0, 5);

    const s = getSettings();
    res.json({
      currency: s.currency,
      totalRevenue: +totalRevenue.toFixed(2),
      pendingRevenue: +pendingRevenue.toFixed(2),
      refundedAmount: +refundedAmount.toFixed(2),
      orderCount: orders.length,
      paidCount: paid.length,
      pendingCount: pending.length,
      avgOrder: paid.length ? +(totalRevenue / paid.length).toFixed(2) : 0,
      months,
      topProducts
    });
  });

  // =============================================================
  //  ADMIN — SUBSCRIPTIONS
  // =============================================================
  app.get('/api/admin/subscriptions', requireAdmin, (req, res) => {
    res.json({ subscriptions: db.all(FILES.subscriptions) });
  });
  app.put('/api/admin/subscriptions/:id', requireAdmin, (req, res) => {
    const sub = db.update(FILES.subscriptions, req.params.id, { status: (req.body || {}).status });
    if (!sub) return res.status(404).json({ error: 'Subscription not found' });
    res.json({ ok: true, subscription: sub });
  });
  app.delete('/api/admin/subscriptions/:id', requireAdmin, (req, res) => res.json({ ok: db.remove(FILES.subscriptions, req.params.id) }));

  // =============================================================
  //  ADMIN — ANALYTICS (visitor monitoring)
  // =============================================================
  app.get('/api/admin/analytics', requireAdmin, (req, res) => {
    const visits = visitBuffer || db.all(FILES.visits);
    const now = new Date();
    const todayKey = now.toISOString().slice(0, 10);
    const uniq = new Set(visits.map((v) => v.ipHash));

    // Last 7 days.
    const days = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      days.push({ key, label: d.toLocaleDateString('en', { weekday: 'short' }), count: visits.filter((v) => (v.ts || '').slice(0, 10) === key).length });
    }
    // Top pages.
    const pageMap = {};
    visits.forEach((v) => (pageMap[v.path] = (pageMap[v.path] || 0) + 1));
    const topPages = Object.entries(pageMap).map(([path, count]) => ({ path, count })).sort((a, b) => b.count - a.count).slice(0, 8);

    res.json({
      totalVisits: visits.length,
      uniqueVisitors: uniq.size,
      today: visits.filter((v) => (v.ts || '').slice(0, 10) === todayKey).length,
      days, topPages,
      recent: visits.slice(0, 15)
    });
  });

  // =============================================================
  //  ADMIN — DASHBOARD SUMMARY
  // =============================================================
  app.get('/api/admin/overview', requireAdmin, (req, res) => {
    const { total } = buildIndex();
    const orders = db.all(FILES.orders);
    const paid = orders.filter((o) => o.status === 'paid');
    const users = store.read('users.json', []);
    const subs = db.all(FILES.subscriptions);
    const visits = visitBuffer || db.all(FILES.visits);
    const mrr = subs.filter((s) => s.status === 'active').reduce((n, s) => {
      const p = num(s.price);
      return n + (s.interval === 'year' ? p / 12 : s.interval === 'once' ? 0 : p);
    }, 0);
    res.json({
      icons: total,
      products: db.all(FILES.products).length,
      plans: db.all(FILES.plans).length,
      forms: db.all(FILES.forms).length,
      submissions: db.all(FILES.submissions).length,
      users: users.length,
      orders: orders.length,
      paidOrders: paid.length,
      revenue: +paid.reduce((n, o) => n + num(o.total), 0).toFixed(2),
      subscriptions: subs.length,
      activeSubscriptions: subs.filter((s) => s.status === 'active').length,
      mrr: +mrr.toFixed(2),
      visits: visits.length,
      currency: getSettings().currency
    });
  });
}

module.exports = { register, tracker };
