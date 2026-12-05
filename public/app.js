/* ============================================================
   IUI — Frontend application
   ============================================================ */
(function () {
  'use strict';

  const API = '';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

  // ---------- State ----------
  const state = {
    icons: [],
    page: 1,
    limit: 120,
    total: 0,
    pages: 1,
    q: '',
    category: '',
    color: '#ffffff',
    stroke: 2,
    size: 24,
    loading: false,
    current: null,
    currentSvg: '',
    token: localStorage.getItem('iui_token') || '',
    user: safeParse(localStorage.getItem('iui_user')),
    pricing: { freeByDefault: true, formats: { svg: 0, png: 0, jpg: 0, code: 0 }, bundleDiscountPercent: 0 },
    currency: { symbol: '$', code: 'USD' },
    entitlements: safeParse(localStorage.getItem('iui_entitlements')) || {}
  };

  const money = n => `${state.currency.symbol}${Number(n || 0).toFixed(2)}`;

  function safeParse(v) { try { return JSON.parse(v); } catch { return null; } }

  // ---------- Theme ----------
  const savedTheme = localStorage.getItem('iui_theme') || 'dark';
  document.documentElement.setAttribute('data-theme', savedTheme);
  $('#themeToggle').addEventListener('click', () => {
    const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    localStorage.setItem('iui_theme', next);
    // default customizer color follows theme when untouched
    if (!state.colorTouched) {
      state.color = next === 'dark' ? '#ffffff' : '#0a0a0b';
      $('#colorPick').value = state.color;
      $('#colorHex').value = state.color;
      renderGrid();
      if (state.current) renderModalPreview();
    }
  });
  if (savedTheme === 'light') { state.color = '#0a0a0b'; }

  // ---------- Toast ----------
  let toastTimer;
  function toast(msg, isErr) {
    const el = $('#toast');
    el.textContent = msg;
    el.className = 'toast show' + (isErr ? ' err' : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (el.className = 'toast'), 2600);
  }

  // ---------- API helper ----------
  async function api(path, opts = {}) {
    const headers = opts.headers || {};
    if (opts.body && !(opts.body instanceof FormData)) headers['Content-Type'] = 'application/json';
    if (state.token) headers['Authorization'] = 'Bearer ' + state.token;
    const res = await fetch(API + path, { ...opts, headers, body: opts.body && !(opts.body instanceof FormData) ? JSON.stringify(opts.body) : opts.body });
    const ct = res.headers.get('content-type') || '';
    const data = ct.includes('json') ? await res.json() : await res.text();
    if (!res.ok) throw new Error((data && data.error) || 'Request failed');
    return data;
  }

  // ---------- SVG customization ----------
  function customizeSvg(svg, size) {
    let s = svg.replace(/currentColor/g, state.color);
    s = s.replace(/stroke-width="[^"]*"/, `stroke-width="${state.stroke}"`);
    const dim = size || 40;
    s = s.replace(/width="24"/, `width="${dim}"`).replace(/height="24"/, `height="${dim}"`);
    return s;
  }

  // ---------- Content (dynamic sections, hero, footer) ----------
  async function loadContent() {
    let content;
    try { content = await api('/api/content'); } catch { return; }

    // Brand
    if (content.brand) {
      $('#brandText').textContent = content.brand.logoText || content.brand.name || 'IUI';
    }
    // Hero
    if (content.hero) {
      const h = content.hero;
      if (h.badge) $('#heroBadge').textContent = h.badge;
      if (h.title) $('#heroTitle').textContent = h.title;
      if (h.highlight) $('#heroHighlight').textContent = h.highlight;
      if (h.subtitle) $('#heroSubtitle').textContent = h.subtitle;
      if (h.primaryCta) { $('#heroPrimary').textContent = h.primaryCta.label; $('#heroPrimary').href = h.primaryCta.href; }
      if (h.secondaryCta) { $('#heroSecondary').textContent = h.secondaryCta.label; $('#heroSecondary').href = h.secondaryCta.href; }
      if (Array.isArray(h.stats)) {
        $('#heroStats').innerHTML = h.stats.map(s => `<div class="hero-stat"><b>${esc(s.value)}</b><span>${esc(s.label)}</span></div>`).join('');
      }
    }
    // Dynamic card sections
    if (Array.isArray(content.sections)) {
      $('#dynamicSections').innerHTML = content.sections.map(renderSection).join('');
    }
    // Footer
    if (content.footer) {
      if (content.footer.text) $('#footerText').textContent = content.footer.text;
      if (Array.isArray(content.footer.links)) {
        $('#footerLinks').innerHTML = content.footer.links.map(l => `<a href="${esc(l.href)}">${esc(l.label)}</a>`).join('');
      }
    }
  }

  function renderSection(sec) {
    const cards = (sec.items || []).map(item => `
      <article class="product-card">
        <div class="pc-media">
          ${item.image ? `<img src="${esc(item.image)}" alt="${esc(item.title)}" loading="lazy" />`
        : `<div class="pc-placeholder"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="m3 15 4-4 4 4 6-6 4 4"/><circle cx="8.5" cy="8.5" r="1.5"/></svg></div>`}
        </div>
        <div class="pc-body">
          ${item.tag ? `<span class="pc-tag">${esc(item.tag)}</span>` : ''}
          <h3 class="pc-title">${esc(item.title)}</h3>
          <div class="pc-foot">
            <span class="pc-price">${esc(item.price || 'Free')}</span>
            <button class="btn btn-outline" onclick="window.__iuiToast&&window.__iuiToast('Coming soon — contact us to purchase')">Get</button>
          </div>
        </div>
      </article>`).join('');
    return `
      <section class="card-section" id="${esc(sec.id)}">
        <div class="card-section-head">
          <h2 class="section-title">${esc(sec.title)}</h2>
          <p class="section-sub">${esc(sec.subtitle || '')}</p>
        </div>
        <div class="card-grid">${cards}</div>
      </section>`;
  }
  window.__iuiToast = toast;

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

  // ---------- Categories ----------
  async function loadCategories() {
    const { categories } = await api('/api/categories');
    const list = $('#catList');
    list.innerHTML = categories.map(c =>
      `<button class="cat-item" data-cat="${esc(c.name)}"><span>${esc(cap(c.name))}</span><span class="cat-count">${c.count}</span></button>`
    ).join('');
    $$('.cat-item', list).forEach(btn => btn.addEventListener('click', () => selectCategory(btn.dataset.cat, btn)));
  }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

  function selectCategory(cat, btn) {
    state.category = cat; state.page = 1; state.icons = [];
    $$('.cat-item').forEach(b => b.classList.remove('active'));
    $('.cat-all').classList.toggle('active', !cat);
    if (btn) btn.classList.add('active');
    closeSidebar();
    fetchIcons(true);
  }
  $('.cat-all').addEventListener('click', () => selectCategory('', null));

  // ---------- Icons ----------
  async function fetchIcons(reset) {
    if (state.loading) return;
    state.loading = true;
    $('#gridSpinner').classList.remove('hidden');
    try {
      const params = new URLSearchParams({ page: state.page, limit: state.limit });
      if (state.q) params.set('q', state.q);
      if (state.category) params.set('category', state.category);
      const data = await api('/api/icons?' + params.toString());
      state.total = data.total; state.pages = data.pages;
      state.icons = reset ? data.icons : state.icons.concat(data.icons);
      renderGrid();
      $('#iconCountLabel').textContent = `${data.total.toLocaleString()} icons${state.category ? ' in ' + cap(state.category) : ''}${state.q ? ' for “' + state.q + '”' : ''}`;
      $('#loadMore').classList.toggle('hidden', state.page >= state.pages);
      $('#gridEmpty').classList.toggle('hidden', state.icons.length > 0);
    } catch (e) {
      toast(e.message, true);
    } finally {
      state.loading = false;
      $('#gridSpinner').classList.add('hidden');
    }
  }

  function renderGrid() {
    const grid = $('#iconGrid');
    grid.innerHTML = state.icons.map(icon => {
      const svg = customizeSvg(rawSvgPlaceholder(icon.name), state.size);
      return `
      <div class="icon-cell protected" data-name="${esc(icon.name)}" title="${esc(icon.name)}">
        <div class="cell-svg" data-svg-name="${esc(icon.name)}">${loadingDot()}</div>
        <button class="cell-dl" data-dl="${esc(icon.name)}" title="${state.pricing.freeByDefault ? 'Download' : 'Get icon'}">
          ${state.pricing.freeByDefault
          ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="M7 10l5 5 5-5"/><path d="M12 15V3"/></svg>'
          : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="21" r="1"/><circle cx="19" cy="21" r="1"/><path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12"/></svg>'}
        </button>
        <span class="cell-price ${state.pricing.freeByDefault ? 'free' : ''}">${cellPriceLabel()}</span>
        <span class="icon-tip">${esc(icon.name)}</span>
      </div>`;
    }).join('');

    // Lazy-fetch SVG markup per cell (from /svg static dir), then customize
    $$('.cell-svg', grid).forEach(el => hydrateCell(el));

    $$('.icon-cell', grid).forEach(cell => {
      cell.addEventListener('click', (e) => {
        if (e.target.closest('.cell-dl')) return;
        openIcon(cell.dataset.name);
      });
    });
    $$('.cell-dl', grid).forEach(btn => btn.addEventListener('click', (e) => {
      e.stopPropagation();
      downloadIcon(btn.dataset.dl);
    }));
  }

  const svgCache = {};
  async function hydrateCell(el) {
    const name = el.dataset.svgName;
    try {
      let svg = svgCache[name];
      if (!svg) {
        const res = await fetch(`/svg/${name}.svg`);
        svg = await res.text();
        svgCache[name] = svg;
      }
      el.innerHTML = customizeSvg(svg, state.size);
    } catch { el.innerHTML = ''; }
  }
  function loadingDot() { return '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" opacity="0.2"><circle cx="12" cy="12" r="8"/></svg>'; }
  function rawSvgPlaceholder() { return '<svg width="24" height="24"></svg>'; }

  // Re-apply customizer to already-rendered cells (fast, no refetch)
  function restyleCells() {
    $$('.cell-svg').forEach(el => {
      const name = el.dataset.svgName;
      if (svgCache[name]) el.innerHTML = customizeSvg(svgCache[name], state.size);
    });
  }

  // ---------- Pricing helpers ----------
  function bundlePrice() {
    const f = state.pricing.formats || {};
    const sum = (+f.svg || 0) + (+f.png || 0) + (+f.jpg || 0) + (+f.code || 0);
    return +(sum * (1 - (state.pricing.bundleDiscountPercent || 0) / 100)).toFixed(2);
  }
  function cellPriceLabel() {
    if (state.pricing.freeByDefault) return 'Free';
    const f = state.pricing.formats || {};
    const min = Math.min(+f.svg || 0, +f.png || 0, +f.jpg || 0, +f.code || 0) || 0;
    return 'from ' + money(min);
  }
  function styleParams() {
    const params = new URLSearchParams();
    if (state.color && state.color !== '#ffffff' && state.color !== '#0a0a0b') params.set('color', state.color);
    if (state.stroke !== 2) params.set('stroke', state.stroke);
    return params;
  }
  function triggerDownload(name, format, token) {
    const params = styleParams();
    params.set('format', format);
    if (token) params.set('token', token);
    const a = document.createElement('a');
    a.href = `/api/icons/${name}/download?` + params.toString();
    document.body.appendChild(a); a.click(); a.remove();
  }

  // Entry point from grid/modal: free -> download, paid -> purchase modal.
  async function downloadIcon(name) {
    let pricing;
    try { pricing = await api('/api/icons/' + name + '/price'); } catch { pricing = null; }
    if (!pricing || pricing.free) {
      toast('Preparing ' + name + '…');
      triggerDownload(name, 'bundle', null);
      return;
    }
    openPurchase(name, pricing);
  }

  // ---------- Purchase / checkout ----------
  const purchase = { name: '', pricing: null, selected: new Set(), bundle: false };
  function openPurchase(name, pricing) {
    purchase.name = name; purchase.pricing = pricing; purchase.selected = new Set(); purchase.bundle = false;
    $('#buyName').textContent = name;
    fetch(`/svg/${name}.svg`).then(r => r.text()).then(svg => { $('#buyCanvas').innerHTML = customizeSvg(svg, 40); }).catch(() => { });
    const F = [
      { k: 'svg', name: 'SVG', desc: 'Scalable vector' },
      { k: 'png', name: 'PNG', desc: '512px transparent' },
      { k: 'jpg', name: 'JPG', desc: '512px white bg' },
      { k: 'code', name: 'Code', desc: 'React · Vue · HTML' }
    ];
    $('#buyFormats').innerHTML = F.map(f => `
      <label class="buy-fmt" data-fmt="${f.k}">
        <input type="checkbox" />
        <span class="fmt-check"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg></span>
        <span class="fmt-name">${f.name}<div class="fmt-desc">${f.desc}</div></span>
        <span class="fmt-price">${money(pricing.formats[f.k])}</span>
      </label>`).join('');
    $('#buyBundlePrice').textContent = money(pricing.bundle);
    $('#buyBundleSave').textContent = `save ${pricing.discountPercent}%`;
    $('#buyBundle').checked = false;
    $('#buyCustName').value = state.user?.name || '';
    $('#buyCustEmail').value = state.user?.email || '';
    bindPurchase();
    recalcBuy();
    openModal('buyModal');
  }
  function bindPurchase() {
    $$('#buyFormats .buy-fmt').forEach(el => {
      el.onclick = (e) => {
        e.preventDefault();
        if (purchase.bundle) { $('#buyBundle').checked = false; purchase.bundle = false; }
        const k = el.dataset.fmt;
        if (purchase.selected.has(k)) purchase.selected.delete(k); else purchase.selected.add(k);
        recalcBuy();
      };
    });
    $('#buyBundleRow').onclick = (e) => {
      if (e.target.tagName !== 'INPUT') { e.preventDefault(); $('#buyBundle').checked = !$('#buyBundle').checked; }
      purchase.bundle = $('#buyBundle').checked;
      if (purchase.bundle) purchase.selected.clear();
      recalcBuy();
    };
  }
  function recalcBuy() {
    $$('#buyFormats .buy-fmt').forEach(el => {
      const on = purchase.selected.has(el.dataset.fmt);
      el.classList.toggle('on', on);
      el.querySelector('input').checked = on;
    });
    let total = 0;
    if (purchase.bundle) total = purchase.pricing.bundle;
    else purchase.selected.forEach(k => total += +purchase.pricing.formats[k] || 0);
    $('#buyTotal').textContent = money(total);
    $('#buyPayLabel').textContent = total > 0 ? `Pay ${money(total)} & download` : 'Select a format';
    $('#buyPay').disabled = total <= 0;
  }
  $('#buyPay').addEventListener('click', doPurchase);
  async function doPurchase() {
    const name = purchase.name;
    const items = purchase.bundle
      ? [{ type: 'icon', name, format: 'bundle' }]
      : Array.from(purchase.selected).map(f => ({ type: 'icon', name, format: f }));
    if (!items.length) return;
    const customer = { name: $('#buyCustName').value.trim(), email: $('#buyCustEmail').value.trim() };
    $('#buyPay').disabled = true; $('#buyPayLabel').textContent = 'Processing…';
    try {
      const co = await api('/api/checkout', { method: 'POST', body: { items, customer } });
      // Live Stripe checkout when configured.
      if (state.payments && state.payments.provider === 'stripe') {
        localStorage.setItem('iui_pending', JSON.stringify({ orderId: co.order.id, kind: 'icon', name, items }));
        const sess = await api('/api/orders/' + co.order.id + '/stripe-session', { method: 'POST' });
        window.location.href = sess.url; return;
      }
      // Otherwise mock confirmation (manual provider).
      const pay = await api('/api/orders/' + co.order.id + '/pay', { method: 'POST' });
      const token = pay.downloadToken;
      items.forEach(it => { state.entitlements[`${name}:${it.format}`] = token; });
      localStorage.setItem('iui_entitlements', JSON.stringify(state.entitlements));
      closeAllModals();
      toast('Payment complete — downloading');
      if (purchase.bundle) triggerDownload(name, 'bundle', token);
      else items.forEach((it, i) => setTimeout(() => triggerDownload(name, it.format, token), i * 400));
    } catch (e) {
      toast(e.message, true);
      $('#buyPay').disabled = false; recalcBuy();
    }
  }

  // ---------- Icon modal ----------
  let modalCode = { html: '', react: '', vue: '' };
  async function openIcon(name) {
    try {
      const data = await api('/api/icons/' + name);
      state.current = data;
      state.currentSvg = data.svg;
      modalCode = data.code;
      $('#imName').textContent = name;
      $('#imCats').textContent = (data.categories || []).map(cap).join(' · ') || 'Uncategorized';
      renderModalPreview();
      setCodeTab('html');
      // price + coating
      let pricing = null;
      try { pricing = await api('/api/icons/' + name + '/price'); } catch { }
      state.currentPricing = pricing;
      applyModalPricing(name, pricing);
      openModal('iconModal');
    } catch (e) { toast(e.message, true); }
  }
  function applyModalPricing(name, pricing) {
    const badge = $('#imPriceBadge');
    if (badge) badge.remove();
    const dlBtn = $('#imDownload');
    if (!pricing || pricing.free) {
      dlBtn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="M7 10l5 5 5-5"/><path d="M12 15V3"/></svg> Download ZIP (SVG · PNG · JPG · Code)';
      unlockCode();
    } else {
      const b = document.createElement('div');
      b.className = 'im-price-badge'; b.id = 'imPriceBadge';
      b.innerHTML = `<span class="from">from</span> ${money(Math.min(pricing.formats.svg, pricing.formats.png, pricing.formats.jpg, pricing.formats.code))} · <span class="from">bundle</span> ${money(pricing.bundle)}`;
      $('#imCats').after(b);
      dlBtn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="21" r="1"/><circle cx="19" cy="21" r="1"/><path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12"/></svg> Get this icon — from ${money(Math.min(pricing.formats.svg, pricing.formats.png, pricing.formats.jpg, pricing.formats.code))}`;
      lockCode();
    }
  }
  function lockCode() {
    $('#imCode').closest('.code-block').parentElement.classList.add('code-lock');
    if (!$('#codeLockOverlay')) {
      const ov = document.createElement('div');
      ov.className = 'code-lock-overlay'; ov.id = 'codeLockOverlay';
      ov.innerHTML = '<div class="lock-badge"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg><div>Purchase to unlock code</div></div>';
      $('#imCode').closest('.code-block').parentElement.style.position = 'relative';
      $('#imCode').closest('.code-block').parentElement.appendChild(ov);
    }
    $('#imCopy').disabled = true; $('#imCopy').style.opacity = '0.5';
  }
  function unlockCode() {
    const wrap = $('#imCode').closest('.code-block')?.parentElement;
    if (wrap) wrap.classList.remove('code-lock');
    $('#codeLockOverlay')?.remove();
    $('#imCopy').disabled = false; $('#imCopy').style.opacity = '';
  }
  function renderModalPreview() {
    if (!state.currentSvg) return;
    $('#imCanvas').innerHTML = customizeSvg(state.currentSvg, 80);
  }
  function setCodeTab(tab) {
    $$('.code-tab').forEach(t => t.classList.toggle('active', t.dataset.code === tab));
    $('#imCode').textContent = modalCode[tab] || '';
    $('#imCode').dataset.active = tab;
  }
  $$('.code-tab').forEach(t => t.addEventListener('click', () => setCodeTab(t.dataset.code)));
  $('#imCopy').addEventListener('click', () => {
    navigator.clipboard.writeText($('#imCode').textContent).then(() => toast('Code copied'));
  });
  $('#imDownload').addEventListener('click', () => state.current && downloadIcon(state.current.name));

  // ---------- Customizer ----------
  const colorPick = $('#colorPick'), colorHex = $('#colorHex');
  colorPick.value = state.color; colorHex.value = state.color;
  colorPick.addEventListener('input', () => { state.color = colorPick.value; colorHex.value = colorPick.value; state.colorTouched = true; restyleCells(); renderModalPreview(); });
  colorHex.addEventListener('input', () => {
    if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(colorHex.value)) { state.color = colorHex.value; colorPick.value = colorHex.value; state.colorTouched = true; restyleCells(); renderModalPreview(); }
  });
  $('#strokeRange').addEventListener('input', (e) => { state.stroke = +e.target.value; $('#strokeVal').textContent = state.stroke + 'px'; restyleCells(); renderModalPreview(); });
  $('#sizeRange').addEventListener('input', (e) => { state.size = +e.target.value; $('#sizeVal').textContent = state.size + 'px'; restyleCells(); renderModalPreview(); });
  $('#resetCustomizer').addEventListener('click', () => {
    state.color = document.documentElement.getAttribute('data-theme') === 'dark' ? '#ffffff' : '#0a0a0b';
    state.stroke = 2; state.size = 24; state.colorTouched = false;
    colorPick.value = state.color; colorHex.value = state.color;
    $('#strokeRange').value = 2; $('#strokeVal').textContent = '2px';
    $('#sizeRange').value = 24; $('#sizeVal').textContent = '24px';
    restyleCells(); renderModalPreview();
  });

  // ---------- Search ----------
  let searchTimer;
  function onSearch(v) {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => { state.q = v.trim().toLowerCase(); state.page = 1; fetchIcons(true); }, 250);
  }
  $('#gridSearch').addEventListener('input', e => { $('#heroSearch').value = e.target.value; onSearch(e.target.value); });
  $('#heroSearch').addEventListener('input', e => { $('#gridSearch').value = e.target.value; onSearch(e.target.value); });
  document.addEventListener('keydown', e => {
    if (e.key === '/' && !/input|textarea/i.test(document.activeElement.tagName)) { e.preventDefault(); $('#heroSearch').focus(); }
    if (e.key === 'Escape') closeAllModals();
  });

  // ---------- Load more ----------
  $('#loadMore').addEventListener('click', () => { state.page++; fetchIcons(false); });

  // ---------- Modals ----------
  function openModal(id) { $('#' + id).classList.add('open'); document.body.classList.add('body-lock'); }
  function closeAllModals() { $$('.modal-backdrop').forEach(m => m.classList.remove('open')); document.body.classList.remove('body-lock'); }
  $$('.modal-backdrop').forEach(bd => {
    bd.addEventListener('click', e => { if (e.target === bd) closeAllModals(); });
  });
  $$('[data-close-modal]').forEach(b => b.addEventListener('click', closeAllModals));

  // ---------- Sidebar (mobile) ----------
  function closeSidebar() { $('#sidebar').classList.remove('open'); }
  $('#sidebarToggle').addEventListener('click', () => $('#sidebar').classList.toggle('open'));
  $('#menuToggle').addEventListener('click', () => { location.hash = '#icons'; });

  // ---------- Auth ----------
  let authMode = 'login';
  $('#loginBtn').addEventListener('click', () => openAuth('login'));
  $('#avatarBtn').addEventListener('click', openProfile);

  function openAuth(mode) {
    authMode = mode; updateAuthUI(); $('#authError').classList.add('hidden');
    openModal('authModal');
  }
  function updateAuthUI() {
    const login = authMode === 'login';
    $('#authTitle').textContent = login ? 'Welcome back' : 'Create your account';
    $('#authSub').textContent = login ? 'Sign in to your IUI account' : 'Join IUI — it only takes a moment';
    $('#nameField').style.display = login ? 'none' : 'block';
    $('#authSubmit').textContent = login ? 'Sign in' : 'Create account';
    $('#authSwitchText').textContent = login ? "Don't have an account?" : 'Already have an account?';
    $('#authSwitch').textContent = login ? 'Create one' : 'Sign in';
  }
  $('#authSwitch').addEventListener('click', () => { authMode = authMode === 'login' ? 'register' : 'login'; updateAuthUI(); $('#authError').classList.add('hidden'); });

  $('#authForm').addEventListener('submit', async e => {
    e.preventDefault();
    const email = $('#authEmail').value.trim();
    const password = $('#authPassword').value;
    const name = $('#authName').value.trim();
    const errEl = $('#authError');
    errEl.classList.add('hidden');
    try {
      let res;
      if (authMode === 'register') res = await api('/api/auth/register', { method: 'POST', body: { name, email, password } });
      else res = await api('/api/auth/login', { method: 'POST', body: { email, password } });
      setSession(res.token, res.user);
      closeAllModals();
      toast('Welcome, ' + res.user.name);
      $('#authForm').reset();
    } catch (err) {
      errEl.textContent = err.message; errEl.classList.remove('hidden');
    }
  });

  function setSession(token, user) {
    state.token = token; state.user = user;
    localStorage.setItem('iui_token', token);
    localStorage.setItem('iui_user', JSON.stringify(user));
    updateUserUI();
  }
  function clearSession() {
    state.token = ''; state.user = null;
    localStorage.removeItem('iui_token'); localStorage.removeItem('iui_user');
    updateUserUI();
  }
  function updateUserUI() {
    if (state.user) {
      $('#loginBtn').classList.add('hidden');
      $('#avatarBtn').classList.remove('hidden');
      $('#avatarInitial').textContent = (state.user.name || 'U').charAt(0).toUpperCase();
    } else {
      $('#loginBtn').classList.remove('hidden');
      $('#avatarBtn').classList.add('hidden');
    }
  }
  function openProfile() {
    if (!state.user) return;
    $('#profileAvatar').textContent = (state.user.name || 'U').charAt(0).toUpperCase();
    $('#profileName').textContent = state.user.name;
    $('#profileEmail').textContent = state.user.email;
    const isAdmin = state.user.role === 'admin';
    $('#profileRole').textContent = isAdmin ? 'Administrator' : 'Member';
    $('#profileAdminLink').classList.toggle('hidden', !isAdmin);
    openModal('profileModal');
  }
  $('#logoutBtn').addEventListener('click', () => { clearSession(); closeAllModals(); toast('Signed out'); });

  // ---------- Hero floating grid ----------
  const HERO_ICONS = ['palette', 'pen-tool', 'layers', 'component', 'feather', 'image', 'wand-sparkles', 'brush', 'shapes', 'frame', 'ruler', 'pipette', 'grid-3x3', 'sparkles', 'type', 'crop'];
  async function buildFloatGrid() {
    const grid = $('#floatGrid');
    let html = '';
    for (let i = 0; i < HERO_ICONS.length; i++) {
      const name = HERO_ICONS[i];
      const dur = (5 + (i % 5)).toFixed(1);
      const delay = ((i % 6) * 0.4).toFixed(1);
      html += `<div class="float-cell" style="--dur:${dur}s;--delay:${delay}s" data-hero="${name}"></div>`;
    }
    grid.innerHTML = html;
    $$('.float-cell', grid).forEach(async cell => {
      try {
        const res = await fetch(`/svg/${cell.dataset.hero}.svg`);
        if (res.ok) cell.innerHTML = await res.text();
      } catch { }
    });
  }

  // ---------- Pricing config ----------
  async function loadPricing() {
    try {
      const s = await api('/api/settings');
      if (s.currency) state.currency = s.currency;
      state.payments = s.payments || { provider: 'manual' };
      if (s.icons) state.pricing = {
        freeByDefault: !!s.icons.freeByDefault,
        formats: s.icons.formats || { svg: 0, png: 0, jpg: 0, code: 0 },
        bundleDiscountPercent: s.icons.bundleDiscountPercent || 0
      };
      // update hero search + refresh grid labels if already rendered
      if (state.icons.length) renderGrid();
    } catch { }
  }

  // ---------- Marketplace (sellable products with real delivery) ----------
  async function loadStore() {
    let products = [];
    try { products = (await api('/api/products')).products || []; } catch { return; }
    if (!products.length) { $('#storeSections').innerHTML = ''; return; }
    const cards = products.map(p => {
      const price = p.salePrice > 0 ? p.salePrice : p.price;
      const priceLabel = price > 0 ? money(price) : 'Free';
      const sale = p.salePrice > 0 ? `<s style="color:var(--text-faint);font-weight:500;margin-right:0.4rem">${money(p.price)}</s>` : '';
      return `
      <article class="product-card">
        <div class="pc-media protected">
          ${p.image ? `<img src="${esc(p.image)}" alt="${esc(p.title)}" loading="lazy" />`
          : `<div class="pc-placeholder"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="m3 15 4-4 4 4 6-6 4 4"/><circle cx="8.5" cy="8.5" r="1.5"/></svg></div>`}
        </div>
        <div class="pc-body">
          ${p.tag ? `<span class="pc-tag">${esc(p.tag)}</span>` : ''}
          <h3 class="pc-title">${esc(p.title)}</h3>
          <p style="color:var(--text-dim);font-size:0.9rem;min-height:2.4em">${esc(p.description || '')}</p>
          <div class="pc-foot">
            <span class="pc-price">${sale}${priceLabel}</span>
            <button class="btn btn-primary" data-buy="${esc(p.id)}">${price > 0 ? 'Buy &amp; download' : 'Download'}</button>
          </div>
        </div>
      </article>`;
    }).join('');
    $('#storeSections').innerHTML = `
      <section class="card-section" id="marketplace">
        <div class="card-section-head">
          <h2 class="section-title">Marketplace</h2>
          <p class="section-sub">Premium templates &amp; UI kits — instant delivery after payment.</p>
        </div>
        <div class="card-grid">${cards}</div>
      </section>`;
    const map = {}; products.forEach(p => map[p.id] = p);
    $$('#storeSections [data-buy]').forEach(b => b.addEventListener('click', () => purchaseProduct(map[b.dataset.buy])));
  }

  function triggerProductDownload(id, token) {
    const a = document.createElement('a');
    a.href = `/api/products/${id}/download` + (token ? '?token=' + encodeURIComponent(token) : '');
    document.body.appendChild(a); a.click(); a.remove();
  }

  async function purchaseProduct(p) {
    if (!p) return;
    if (!p.hasFile) { toast('This product will be available for download soon'); return; }
    const price = p.salePrice > 0 ? p.salePrice : p.price;
    if (!price || price <= 0) { toast('Downloading ' + p.title); triggerProductDownload(p.id, null); return; }
    const customer = { name: state.user?.name || '', email: state.user?.email || '' };
    try {
      toast('Starting checkout…');
      const co = await api('/api/checkout', { method: 'POST', body: { items: [{ type: 'product', id: p.id }], customer } });
      if (state.payments && state.payments.provider === 'stripe') {
        localStorage.setItem('iui_pending', JSON.stringify({ orderId: co.order.id, kind: 'product', productId: p.id }));
        const sess = await api('/api/orders/' + co.order.id + '/stripe-session', { method: 'POST' });
        window.location.href = sess.url; return;
      }
      const pay = await api('/api/orders/' + co.order.id + '/pay', { method: 'POST' });
      toast('Payment complete — downloading');
      triggerProductDownload(p.id, pay.downloadToken);
    } catch (e) { toast(e.message, true); }
  }

  // ---------- Payment return handling (Stripe hosted checkout) ----------
  function cleanUrl() { history.replaceState({}, '', location.pathname + location.hash); }
  function deliverPending(pending, token) {
    if (!pending) return;
    if (pending.kind === 'product') { triggerProductDownload(pending.productId, token); return; }
    const name = pending.name; const items = pending.items || [];
    if (items.some(i => i.format === 'bundle')) triggerDownload(name, 'bundle', token);
    else items.forEach((it, i) => setTimeout(() => triggerDownload(name, it.format, token), i * 400));
  }
  async function handlePaymentReturn() {
    const params = new URLSearchParams(location.search);
    if (params.get('iui_cancel')) { toast('Checkout cancelled'); cleanUrl(); return; }
    const orderId = params.get('iui_order');
    if (!orderId) return;
    const sessionId = params.get('session_id') || '';
    const pending = safeParse(localStorage.getItem('iui_pending'));
    try {
      const v = await api('/api/orders/' + orderId + '/verify?session_id=' + encodeURIComponent(sessionId));
      if (v.paid && v.downloadToken) { toast('Payment complete — downloading'); deliverPending(pending, v.downloadToken); }
      else toast('Payment not completed', true);
    } catch (e) { toast(e.message, true); }
    localStorage.removeItem('iui_pending'); cleanUrl();
  }

  // ---------- Digital coating ----------
  document.addEventListener('contextmenu', (e) => {
    if (e.target.closest('.protected') || e.target.closest('.im-canvas') || e.target.closest('.buy-canvas')) {
      e.preventDefault();
      toast('Protected asset — purchase to license');
    }
  });
  document.addEventListener('dragstart', (e) => {
    if (e.target.closest('.protected') || e.target.closest('.im-canvas')) e.preventDefault();
  });

  // ---------- Init ----------
  $('#year').textContent = new Date().getFullYear();
  updateUserUI();
  loadPricing().then(loadStore).then(handlePaymentReturn);
  loadContent();
  loadCategories();
  fetchIcons(true);
  buildFloatGrid();
})();
