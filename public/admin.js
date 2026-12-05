/* ============================================================
   IUI Admin Control Center
   ============================================================ */
(function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const state = {
    token: localStorage.getItem('iui_admin_token') || '',
    settings: null,
    currency: { symbol: '$', code: 'USD' },
    view: 'dashboard'
  };

  // ---- Icons (inline SVG paths) ----
  const IP = {
    grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/>',
    chart: '<path d="M3 3v18h18"/><path d="m7 14 3-3 3 3 5-6"/>',
    cart: '<circle cx="8" cy="21" r="1"/><circle cx="19" cy="21" r="1"/><path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12"/>',
    box: '<path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>',
    tag: '<path d="M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z"/><circle cx="7.5" cy="7.5" r=".5" fill="currentColor"/>',
    layers: '<path d="M12 2 2 7l10 5 10-5-10-5Z"/><path d="m2 17 10 5 10-5"/><path d="m2 12 10 5 10-5"/>',
    form: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M7 8h10M7 12h10M7 16h6"/>',
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/>',
    image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.09-3.09a2 2 0 0 0-2.82 0L6 21"/>',
    rows: '<rect x="3" y="3" width="18" height="7" rx="1"/><rect x="3" y="14" width="18" height="7" rx="1"/>',
    brush: '<path d="m9.06 11.9 8.07-8.06a2.85 2.85 0 1 1 4.03 4.03l-8.06 8.08"/><path d="M7.07 14.94c-1.66 0-3 1.35-3 3.02 0 1.33-2.5 1.52-2 2.02 1.08 1.1 2.49 2.02 4 2.02 2.2 0 4-1.8 4-4.04a3.01 3.01 0 0 0-3-3.02z"/>',
    cog: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
    code: '<polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/>',
    money: '<line x1="12" y1="2" x2="12" y2="22"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>',
    trend: '<polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/><polyline points="16 7 22 7 22 13"/>',
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
    trash: '<path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="M7 10l5 5 5-5"/><path d="M12 15V3"/>'
  };
  const svg = (k, w = 20) => `<svg viewBox="0 0 24 24" width="${w}" height="${w}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${IP[k] || ''}</svg>`;

  // ---- utils ----
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = n => `${state.currency.symbol}${Number(n || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const fdate = d => d ? new Date(d).toLocaleDateString() : '—';

  let toastTimer;
  function toast(msg, isErr) {
    const el = $('#toast'); el.textContent = msg; el.className = 'toast show' + (isErr ? ' err' : '');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => (el.className = 'toast'), 2600);
  }

  async function api(path, opts = {}) {
    const headers = opts.headers || {};
    if (opts.body && !(opts.body instanceof FormData)) headers['Content-Type'] = 'application/json';
    if (state.token) headers['Authorization'] = 'Bearer ' + state.token;
    const res = await fetch(path, { ...opts, headers, body: opts.body && !(opts.body instanceof FormData) ? JSON.stringify(opts.body) : opts.body });
    const data = (res.headers.get('content-type') || '').includes('json') ? await res.json() : await res.text();
    if (!res.ok) throw new Error((data && data.error) || 'Request failed');
    return data;
  }

  // ---- Theme ----
  document.documentElement.setAttribute('data-theme', localStorage.getItem('iui_theme') || 'dark');
  $('#adminTheme').addEventListener('click', () => {
    const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next); localStorage.setItem('iui_theme', next);
  });

  // ---- Login ----
  $('#adminLoginForm').addEventListener('submit', async e => {
    e.preventDefault();
    const email = $('#adminEmail').value.trim();
    const password = $('#adminPassword').value;
    const errEl = $('#adminError'); errEl.classList.add('hidden');
    try {
      const res = await api('/api/admin/login', { method: 'POST', body: { email, password } });
      state.token = res.token; localStorage.setItem('iui_admin_token', res.token);
      enterApp();
    } catch (err) { errEl.textContent = err.message; errEl.classList.remove('hidden'); }
  });
  $('#adminLogout').addEventListener('click', () => {
    state.token = ''; localStorage.removeItem('iui_admin_token');
    $('#adminApp').classList.add('hidden'); $('#adminLogin').style.display = 'grid';
  });

  async function enterApp() {
    $('#adminLogin').style.display = 'none';
    $('#adminApp').classList.remove('hidden');
    // decorate nav icons
    $$('.admin-nav-item').forEach(b => {
      if (!b.dataset.decorated) { b.insertAdjacentHTML('afterbegin', svg(b.dataset.ico, 18)); b.dataset.decorated = '1'; }
      b.addEventListener('click', () => go(b.dataset.view));
    });
    try { const s = await api('/api/settings'); state.currency = s.currency || state.currency; } catch { }
    go('dashboard');
  }
  $('#adminMenuToggle').addEventListener('click', () => $('#adminSidebar').classList.toggle('open'));

  // ---- Router ----
  const TITLES = { dashboard: 'Dashboard', finance: 'Finance', sales: 'Sales & Orders', analytics: 'Visitor Analytics', products: 'Products', iconpricing: 'Icon Pricing', plans: 'SaaS Plans', subscriptions: 'Subscriptions', forms: 'Form Creator', users: 'Users', hero: 'Hero Section', sections: 'Sections', branding: 'Branding & Footer', settings: 'Settings', api: 'API Access' };
  const RENDER = {};
  function go(view) {
    state.view = view;
    $$('.admin-nav-item').forEach(b => b.classList.toggle('active', b.dataset.view === view));
    $('#viewTitle').textContent = TITLES[view] || view;
    $('#topbarActions').innerHTML = '';
    $('#adminSidebar').classList.remove('open');
    $('#adminContent').innerHTML = '<div class="empty-state">Loading…</div>';
    (RENDER[view] || (() => { $('#adminContent').innerHTML = '<div class="empty-state">Not found</div>'; }))();
  }

  function topbarBtn(label, ico, onClick) {
    const b = document.createElement('button');
    b.className = 'btn btn-primary';
    b.innerHTML = svg(ico, 18) + label;
    b.onclick = onClick;
    $('#topbarActions').appendChild(b);
    return b;
  }

  // ---- Generic modal ----
  function openModal(title, bodyHtml, onMount) {
    $('#modalTitle').textContent = title;
    $('#modalBody').innerHTML = bodyHtml;
    $('#adminModal').classList.add('open');
    document.body.classList.add('body-lock');
    if (onMount) onMount($('#modalBody'));
  }
  function closeModal() { $('#adminModal').classList.remove('open'); document.body.classList.remove('body-lock'); }
  $$('#adminModal [data-close-modal]').forEach(b => b.addEventListener('click', closeModal));
  $('#adminModal').addEventListener('click', e => { if (e.target.id === 'adminModal') closeModal(); });

  // =====================================================================
  //  DASHBOARD
  // =====================================================================
  RENDER.dashboard = async function () {
    try {
      const o = await api('/api/admin/overview');
      state.currency = o.currency || state.currency;
      const kpis = [
        { b: money(o.revenue), s: `Revenue · ${o.paidOrders || 0} paid`, ico: 'money', accent: true },
        { b: money(o.mrr || 0), s: `MRR · ${o.activeSubscriptions || 0} active subs`, ico: 'trend', accent: true },
        { b: (o.visits || 0).toLocaleString(), s: 'Page views', ico: 'trend' },
        { b: o.orders, s: 'Orders', ico: 'cart' },
        { b: o.products, s: 'Products', ico: 'box' },
        { b: o.icons.toLocaleString(), s: 'Icons', ico: 'grid' },
        { b: o.users, s: 'Users', ico: 'users' },
        { b: o.submissions, s: 'Form submissions', ico: 'check' }
      ];
      $('#adminContent').innerHTML = `
        <div class="kpi-grid">
          ${kpis.map(k => `<div class="kpi ${k.accent ? 'accent' : ''}"><div class="kpi-ico">${svg(k.ico)}</div><b>${k.b}</b><span>${k.s}</span></div>`).join('')}
        </div>
        <div class="panel">
          <h3>Quick actions</h3>
          <div class="quick-actions">
            <button class="btn btn-outline" data-goto="products">Add a product</button>
            <button class="btn btn-outline" data-goto="forms">Create a form</button>
            <button class="btn btn-outline" data-goto="sales">Record a sale</button>
            <button class="btn btn-outline" data-goto="iconpricing">Set icon prices</button>
            <button class="btn btn-outline" data-goto="settings">Open settings</button>
          </div>
        </div>`;
      $$('[data-goto]').forEach(b => b.onclick = () => go(b.dataset.goto));
    } catch (e) { $('#adminContent').innerHTML = `<div class="empty-state">${esc(e.message)}</div>`; }
  };

  // =====================================================================
  //  FINANCE
  // =====================================================================
  RENDER.finance = async function () {
    try {
      const f = await api('/api/admin/finance');
      state.currency = f.currency || state.currency;
      const max = Math.max(1, ...f.months.map(m => m.revenue));
      $('#adminContent').innerHTML = `
        <div class="kpi-grid">
          <div class="kpi accent"><div class="kpi-ico">${svg('money')}</div><b>${money(f.totalRevenue)}</b><span>Total revenue (paid)</span></div>
          <div class="kpi"><div class="kpi-ico">${svg('trend')}</div><b>${money(f.avgOrder)}</b><span>Avg. order value</span></div>
          <div class="kpi"><div class="kpi-ico">${svg('cart')}</div><b>${f.paidCount}</b><span>Paid orders</span></div>
          <div class="kpi"><div class="kpi-ico">${svg('chart')}</div><b>${money(f.pendingRevenue)}</b><span>Pending (${f.pendingCount})</span></div>
        </div>
        <div class="two-col">
          <div class="panel">
            <h3>Revenue — last 6 months</h3>
            <div class="chart">
              ${f.months.map(m => `<div class="chart-col"><div class="chart-bar" data-val="${money(m.revenue)}" style="height:${(m.revenue / max) * 100}%"></div><span class="chart-label">${m.label}</span></div>`).join('')}
            </div>
          </div>
          <div class="panel">
            <h3>Top products</h3>
            ${f.topProducts.length ? `<table class="data-table"><tbody>${f.topProducts.map(t => `<tr><td>${esc(t.title)}</td><td style="text-align:right;font-weight:700">${money(t.revenue)}</td></tr>`).join('')}</tbody></table>` : `<div class="empty-state">${svg('chart', 46)}<p>No sales yet.</p></div>`}
            <p class="inline-note">Refunded to date: ${money(f.refundedAmount)}</p>
          </div>
        </div>`;
    } catch (e) { $('#adminContent').innerHTML = `<div class="empty-state">${esc(e.message)}</div>`; }
  };

  // =====================================================================
  //  SALES / ORDERS
  // =====================================================================
  let orderFilter = '';
  RENDER.sales = async function () {
    topbarBtn('Record sale', 'plus', openOrderModal);
    try {
      const { orders } = await api('/api/admin/orders' + (orderFilter ? '?status=' + orderFilter : ''));
      const rows = orders.map(o => `
        <tr>
          <td><code class="code-inline">#${o.id.slice(-6)}</code></td>
          <td>${esc(o.customer?.name || 'Guest')}<div class="inline-note">${esc(o.customer?.email || '')}</div></td>
          <td>${(o.items || []).length} item(s)</td>
          <td style="font-weight:700">${money(o.total)}</td>
          <td><span class="badge ${o.status}">${o.status}</span></td>
          <td>${fdate(o.createdAt)}</td>
          <td><div class="row-actions">
            <button class="mini-btn" data-cycle="${o.id}" data-status="${o.status}" title="Change status">${svg('check', 15)}</button>
            <button class="mini-btn danger" data-del="${o.id}" title="Delete">${svg('trash', 15)}</button>
          </div></td>
        </tr>`).join('');
      $('#adminContent').innerHTML = `
        <div class="view-toolbar">
          <div class="seg" id="orderSeg">
            ${['', 'paid', 'pending', 'refunded'].map(s => `<button data-f="${s}" class="${orderFilter === s ? 'active' : ''}">${s || 'All'}</button>`).join('')}
          </div>
        </div>
        <div class="panel">
          ${orders.length ? `<table class="data-table"><thead><tr><th>Order</th><th>Customer</th><th>Items</th><th>Total</th><th>Status</th><th>Date</th><th></th></tr></thead><tbody>${rows}</tbody></table>`
          : `<div class="empty-state">${svg('cart', 46)}<p>No orders yet. Sales from the storefront appear here.</p></div>`}
        </div>`;
      $$('#orderSeg button').forEach(b => b.onclick = () => { orderFilter = b.dataset.f; go('sales'); });
      $$('[data-cycle]').forEach(b => b.onclick = async () => {
        const next = { pending: 'paid', paid: 'refunded', refunded: 'pending' }[b.dataset.status] || 'paid';
        try { await api('/api/admin/orders/' + b.dataset.cycle, { method: 'PUT', body: { status: next } }); toast('Marked ' + next); go('sales'); } catch (e) { toast(e.message, true); }
      });
      $$('[data-del]').forEach(b => b.onclick = async () => {
        if (!confirm('Delete this order?')) return;
        try { await api('/api/admin/orders/' + b.dataset.del, { method: 'DELETE' }); toast('Order deleted'); go('sales'); } catch (e) { toast(e.message, true); }
      });
    } catch (e) { $('#adminContent').innerHTML = `<div class="empty-state">${esc(e.message)}</div>`; }
  };

  function openOrderModal() {
    openModal('Record a sale', `
      <div class="form-grid">
        <label class="field"><span>Customer name</span><input id="o_name" placeholder="Customer" /></label>
        <label class="field"><span>Customer email</span><input id="o_email" placeholder="email@example.com" /></label>
        <label class="field"><span>Item title</span><input id="o_title" placeholder="Product name" /></label>
        <label class="field"><span>Price</span><input id="o_price" type="number" step="0.01" placeholder="0.00" /></label>
        <label class="field"><span>Status</span><select id="o_status"><option value="paid">Paid</option><option value="pending">Pending</option></select></label>
      </div>
      <button class="btn btn-primary btn-block" id="o_save">Save order</button>`, () => {
      $('#o_save').onclick = async () => {
        try {
          await api('/api/admin/orders', {
            method: 'POST', body: {
              customerName: $('#o_name').value, customerEmail: $('#o_email').value,
              items: [{ title: $('#o_title').value || 'Item', price: $('#o_price').value, qty: 1 }],
              status: $('#o_status').value
            }
          });
          closeModal(); toast('Sale recorded'); go('sales');
        } catch (e) { toast(e.message, true); }
      };
    });
  }

  // expose internals for the second module chunk
  window.__IUI_ADMIN__ = { $, $$, state, api, esc, money, fdate, toast, svg, IP, go, topbarBtn, openModal, closeModal, RENDER, TITLES };

  // ---- Boot ----
  if (state.token) enterApp().catch(() => { $('#adminApp').classList.add('hidden'); $('#adminLogin').style.display = 'grid'; });
})();
