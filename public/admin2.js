/* ============================================================
   IUI Admin — views module (products, pricing, plans, forms,
   users, content, settings, api). Extends admin.js.
   ============================================================ */
(function () {
  'use strict';
  const A = window.__IUI_ADMIN__;
  if (!A) return;
  const { $, $$, state, api, esc, money, fdate, toast, svg, go, topbarBtn, openModal, closeModal, RENDER } = A;

  async function uploadFile(file) {
    const fd = new FormData(); fd.append('image', file);
    const res = await api('/api/admin/upload', { method: 'POST', body: fd });
    return res.url;
  }

  // =====================================================================
  //  PRODUCTS
  // =====================================================================
  const PTYPES = ['template', 'ui-kit', 'icon-pack', 'bundle'];
  RENDER.products = async function () {
    topbarBtn('Add product', 'plus', () => productModal());
    try {
      const { products } = await api('/api/admin/products');
      const rows = products.map(p => `
        <tr>
          <td>${p.image ? `<img class="thumb-sm" src="${esc(p.image)}" />` : `<div class="thumb-ph">${svg('box', 16)}</div>`}</td>
          <td>${esc(p.title)}<div class="inline-note">${esc(p.type)}${p.tag ? ' · ' + esc(p.tag) : ''}</div></td>
          <td>${p.salePrice > 0 ? `<s style="color:var(--text-faint)">${money(p.price)}</s> <b>${money(p.salePrice)}</b>` : money(p.price)}</td>
          <td>${p.downloads || 0}</td>
          <td><span class="badge ${p.status}">${p.status}</span></td>
          <td><div class="row-actions">
            <button class="mini-btn" data-edit="${p.id}" title="Edit">${svg('edit', 15)}</button>
            <button class="mini-btn danger" data-del="${p.id}" title="Delete">${svg('trash', 15)}</button>
          </div></td>
        </tr>`).join('');
      $('#adminContent').innerHTML = `<div class="panel">
        <p class="panel-desc">Templates, UI kits, icon packs and bundles you sell. These appear on the storefront and in checkout.</p>
        ${products.length ? `<table class="data-table"><thead><tr><th>Image</th><th>Product</th><th>Price</th><th>Downloads</th><th>Status</th><th></th></tr></thead><tbody>${rows}</tbody></table>`
          : `<div class="empty-state">${svg('box', 46)}<p>No products yet. Add your first one.</p></div>`}
      </div>`;
      const map = {}; products.forEach(p => map[p.id] = p);
      $$('[data-edit]').forEach(b => b.onclick = () => productModal(map[b.dataset.edit]));
      $$('[data-del]').forEach(b => b.onclick = async () => {
        if (!confirm('Delete this product?')) return;
        try { await api('/api/admin/products/' + b.dataset.del, { method: 'DELETE' }); toast('Deleted'); go('products'); } catch (e) { toast(e.message, true); }
      });
    } catch (e) { $('#adminContent').innerHTML = `<div class="empty-state">${esc(e.message)}</div>`; }
  };

  function productModal(p) {
    p = p || {};
    openModal(p.id ? 'Edit product' : 'New product', `
      <div class="prod-thumb" style="margin-bottom:1rem;height:150px" id="p_thumbwrap">
        ${p.image ? `<img src="${esc(p.image)}" />` : ''}
        <label class="up-label">${p.image ? 'Change image' : '+ Upload image'}<input type="file" accept="image/*" id="p_file"></label>
      </div>
      <div class="form-grid">
        <label class="field full"><span>Title</span><input id="p_title" value="${esc(p.title)}" /></label>
        <label class="field"><span>Type</span><select id="p_type">${PTYPES.map(t => `<option ${p.type === t ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
        <label class="field"><span>Tag / framework</span><input id="p_tag" value="${esc(p.tag)}" placeholder="e.g. React" /></label>
        <label class="field"><span>Price</span><input id="p_price" type="number" step="0.01" value="${p.price != null ? p.price : ''}" /></label>
        <label class="field"><span>Sale price (0 = none)</span><input id="p_sale" type="number" step="0.01" value="${p.salePrice != null ? p.salePrice : 0}" /></label>
        <label class="field"><span>Category</span><input id="p_cat" value="${esc(p.category)}" placeholder="Templates" /></label>
        <label class="field"><span>Status</span><select id="p_status"><option value="active" ${p.status !== 'draft' ? 'selected' : ''}>Active</option><option value="draft" ${p.status === 'draft' ? 'selected' : ''}>Draft</option></select></label>
        <label class="field full"><span>Description</span><textarea id="p_desc" rows="3">${esc(p.description)}</textarea></label>
        <input type="hidden" id="p_image" value="${esc(p.image)}" />
      </div>
      ${p.id ? `<div class="fb-field" style="margin-bottom:1rem">
        <div class="inline-note" style="margin-bottom:0.5rem">Deliverable file (the .zip the buyer downloads after payment)</div>
        <div id="p_filestatus" style="font-size:0.88rem;margin-bottom:0.5rem">${p.fileOriginal ? '✓ ' + esc(p.fileOriginal) : 'No file uploaded yet'}</div>
        <label class="up-label" style="position:relative;display:inline-block;padding:0.5rem 0.9rem;border:1px dashed var(--border-2);border-radius:8px;cursor:pointer">Upload deliverable<input type="file" id="p_deliverable" style="display:none"></label>
      </div>` : '<p class="inline-note" style="margin-bottom:1rem">Save the product first, then re-open it to attach a downloadable file.</p>'}
      <button class="btn btn-primary btn-block" id="p_save">${p.id ? 'Save changes' : 'Create product'}</button>`, () => {
      $('#p_file').onchange = async e => {
        const file = e.target.files[0]; if (!file) return;
        try {
          toast('Uploading…'); const url = await uploadFile(file); $('#p_image').value = url;
          const w = $('#p_thumbwrap'); w.querySelector('img')?.remove(); const img = document.createElement('img'); img.src = url; w.prepend(img);
          toast('Uploaded');
        } catch (err) { toast(err.message, true); }
      };
      if ($('#p_deliverable')) $('#p_deliverable').onchange = async e => {
        const file = e.target.files[0]; if (!file) return;
        try {
          toast('Uploading file…');
          const fd = new FormData(); fd.append('file', file);
          const r = await api('/api/admin/products/' + p.id + '/file', { method: 'POST', body: fd });
          $('#p_filestatus').textContent = '✓ ' + (r.product.fileOriginal || 'uploaded');
          toast('Deliverable attached');
        } catch (err) { toast(err.message, true); }
      };
      $('#p_save').onclick = async () => {
        const body = {
          title: $('#p_title').value, type: $('#p_type').value, tag: $('#p_tag').value,
          price: $('#p_price').value, salePrice: $('#p_sale').value, category: $('#p_cat').value,
          status: $('#p_status').value, description: $('#p_desc').value, image: $('#p_image').value
        };
        try {
          if (p.id) await api('/api/admin/products/' + p.id, { method: 'PUT', body });
          else await api('/api/admin/products', { method: 'POST', body });
          closeModal(); toast('Saved'); go('products');
        } catch (e) { toast(e.message, true); }
      };
    });
  }

  // =====================================================================
  //  ICON PRICING
  // =====================================================================
  RENDER.iconpricing = async function () {
    try {
      const data = await api('/api/admin/icon-prices');
      const p = data.pricing || {}; const f = p.formats || {};
      const sum = (+f.svg || 0) + (+f.png || 0) + (+f.jpg || 0) + (+f.code || 0);
      const disc = p.bundleDiscountPercent || 0;
      const bundle = (sum * (1 - disc / 100)).toFixed(2);
      $('#adminContent').innerHTML = `
        <div class="panel">
          <h3>Per-format icon pricing</h3>
          <p class="panel-desc">Set a price for each format across all ${(1745).toLocaleString()} icons. The bundle (all formats) is sold at a discount.</p>
          <label class="switch" style="margin-bottom:1.2rem"><input type="checkbox" id="ip_free" ${p.freeByDefault ? 'checked' : ''}><span class="track"></span><span class="switch-label">Make all icons free (disable paywall)</span></label>
          <div class="form-grid">
            <label class="field"><span>SVG price</span><input id="ip_svg" type="number" step="0.01" value="${f.svg != null ? f.svg : 0}" /></label>
            <label class="field"><span>PNG price</span><input id="ip_png" type="number" step="0.01" value="${f.png != null ? f.png : 0}" /></label>
            <label class="field"><span>JPG price</span><input id="ip_jpg" type="number" step="0.01" value="${f.jpg != null ? f.jpg : 0}" /></label>
            <label class="field"><span>Code price</span><input id="ip_code" type="number" step="0.01" value="${f.code != null ? f.code : 0}" /></label>
            <label class="field"><span>Bundle discount %</span><input id="ip_disc" type="number" step="1" value="${disc}" /></label>
            <label class="field"><span>Bundle price (auto)</span><input id="ip_bundleview" value="${money(bundle)}" disabled /></label>
          </div>
          <p class="inline-note">Sum of formats: ${money(sum)} → bundle after ${disc}% off: <b>${money(bundle)}</b></p>
          <button class="btn btn-primary" id="ip_save" style="margin-top:1rem">Save pricing</button>
        </div>
        <div class="panel">
          <h3>Per-icon price overrides</h3>
          <p class="panel-desc">Search an icon and set a specific price. Overrides win over the global setting.</p>
          <div class="view-toolbar">
            <div class="search-box"><input id="ip_search" placeholder="Search icon name…" autocomplete="off" /></div>
          </div>
          <div id="ip_results"></div>
          <h4 class="sub-head">Current overrides</h4>
          <div id="ip_overrides"></div>
        </div>`;
      let overrides = { ...(data.overrides || {}) };
      const renderOverrides = () => {
        const keys = Object.keys(overrides);
        $('#ip_overrides').innerHTML = keys.length
          ? `<table class="data-table"><tbody>${keys.map(k => `<tr><td>${esc(k)}</td><td style="font-weight:700">${money(overrides[k])}</td><td style="text-align:right"><button class="mini-btn danger" data-rm="${esc(k)}">${svg('trash', 15)}</button></td></tr>`).join('')}</tbody></table>`
          : `<p class="inline-note">No overrides set.</p>`;
        $$('#ip_overrides [data-rm]').forEach(b => b.onclick = () => { delete overrides[b.dataset.rm]; renderOverrides(); saveOverrides(); });
      };
      const saveOverrides = async () => { try { await api('/api/admin/icon-prices', { method: 'PUT', body: { overrides } }); } catch (e) { toast(e.message, true); } };
      renderOverrides();

      const updateBundleView = () => {
        const s = (+$('#ip_svg').value || 0) + (+$('#ip_png').value || 0) + (+$('#ip_jpg').value || 0) + (+$('#ip_code').value || 0);
        const d = +$('#ip_disc').value || 0;
        $('#ip_bundleview').value = money(s * (1 - d / 100));
      };
      ['ip_svg', 'ip_png', 'ip_jpg', 'ip_code', 'ip_disc'].forEach(id => { $('#' + id).oninput = updateBundleView; });
      $('#ip_save').onclick = async () => {
        try {
          await api('/api/admin/icon-prices', {
            method: 'PUT', body: {
              pricing: {
                freeByDefault: $('#ip_free').checked,
                bundleDiscountPercent: $('#ip_disc').value,
                formats: { svg: $('#ip_svg').value, png: $('#ip_png').value, jpg: $('#ip_jpg').value, code: $('#ip_code').value }
              }
            }
          });
          toast('Pricing saved & live');
        } catch (e) { toast(e.message, true); }
      };

      let t;
      $('#ip_search').oninput = e => {
        clearTimeout(t);
        const q = e.target.value.trim();
        t = setTimeout(async () => {
          if (!q) { $('#ip_results').innerHTML = ''; return; }
          const r = await api('/api/icons?limit=8&q=' + encodeURIComponent(q));
          $('#ip_results').innerHTML = `<table class="data-table"><tbody>${r.icons.map(ic => `
            <tr><td style="width:40px"><img class="thumb-sm" style="width:28px;height:28px;padding:3px;background:var(--bg-2)" src="/svg/${esc(ic.name)}.svg" /></td>
            <td>${esc(ic.name)}</td>
            <td style="width:120px"><input type="number" step="0.01" placeholder="price" value="${overrides[ic.name] != null ? overrides[ic.name] : ''}" data-price="${esc(ic.name)}" style="width:100%;background:var(--bg-2);border:1px solid var(--border-2);border-radius:8px;padding:0.4rem 0.6rem;color:var(--text);font-family:var(--font)" /></td>
            <td style="width:70px;text-align:right"><button class="mini-btn" data-set="${esc(ic.name)}">${svg('check', 15)}</button></td></tr>`).join('')}</tbody></table>`;
          $$('#ip_results [data-set]').forEach(b => b.onclick = () => {
            const inp = $(`#ip_results [data-price="${b.dataset.set}"]`);
            const v = parseFloat(inp.value);
            if (isNaN(v)) { delete overrides[b.dataset.set]; } else { overrides[b.dataset.set] = v; }
            renderOverrides(); saveOverrides(); toast('Override saved');
          });
        }, 250);
      };
    } catch (e) { $('#adminContent').innerHTML = `<div class="empty-state">${esc(e.message)}</div>`; }
  };

  // =====================================================================
  //  SAAS PLANS
  // =====================================================================
  RENDER.plans = async function () {
    topbarBtn('Add plan', 'plus', () => planModal());
    try {
      const { plans } = await api('/api/admin/plans');
      $('#adminContent').innerHTML = `<div class="card-grid" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:1.2rem">
        ${plans.map(pl => `<div class="panel" style="margin:0;${pl.highlighted ? 'border-color:var(--red)' : ''}">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.6rem">
            <h3 style="margin:0">${esc(pl.name)}</h3>
            <span class="badge ${pl.active ? 'active' : 'inactive'}">${pl.active ? 'active' : 'off'}</span>
          </div>
          <div style="font-size:1.8rem;font-weight:800">${money(pl.price)}<span style="font-size:0.85rem;color:var(--text-faint);font-weight:500">/${esc(pl.interval)}</span></div>
          <ul style="list-style:none;margin:1rem 0;padding:0;display:flex;flex-direction:column;gap:0.4rem">
            ${(pl.features || []).map(f => `<li style="display:flex;gap:0.5rem;font-size:0.88rem;color:var(--text-dim)">${svg('check', 16)}<span>${esc(f)}</span></li>`).join('')}
          </ul>
          <div class="row-actions" style="justify-content:flex-start">
            <button class="mini-btn" data-edit="${pl.id}">${svg('edit', 15)}</button>
            <button class="mini-btn danger" data-del="${pl.id}">${svg('trash', 15)}</button>
          </div>
        </div>`).join('')}
      </div>`;
      const map = {}; plans.forEach(p => map[p.id] = p);
      $$('[data-edit]').forEach(b => b.onclick = () => planModal(map[b.dataset.edit]));
      $$('[data-del]').forEach(b => b.onclick = async () => { if (!confirm('Delete plan?')) return; try { await api('/api/admin/plans/' + b.dataset.del, { method: 'DELETE' }); toast('Deleted'); go('plans'); } catch (e) { toast(e.message, true); } });
    } catch (e) { $('#adminContent').innerHTML = `<div class="empty-state">${esc(e.message)}</div>`; }
  };

  function planModal(pl) {
    pl = pl || {}; let features = [...(pl.features || [])];
    openModal(pl.id ? 'Edit plan' : 'New plan', `
      <div class="form-grid">
        <label class="field"><span>Name</span><input id="pl_name" value="${esc(pl.name)}" /></label>
        <label class="field"><span>Price</span><input id="pl_price" type="number" step="0.01" value="${pl.price != null ? pl.price : ''}" /></label>
        <label class="field"><span>Interval</span><select id="pl_interval"><option ${pl.interval === 'month' ? 'selected' : ''}>month</option><option ${pl.interval === 'year' ? 'selected' : ''}>year</option><option ${pl.interval === 'once' ? 'selected' : ''}>once</option></select></label>
        <label class="field"><span>&nbsp;</span><label class="switch"><input type="checkbox" id="pl_hi" ${pl.highlighted ? 'checked' : ''}><span class="track"></span><span class="switch-label">Highlighted</span></label></label>
      </div>
      <label class="field full"><span>Features</span></label>
      <div class="view-toolbar" style="margin-bottom:0.5rem"><div class="search-box"><input id="pl_feat" placeholder="Add a feature and press Enter" /></div></div>
      <div class="chips" id="pl_chips"></div>
      <label class="switch" style="margin:0.8rem 0"><input type="checkbox" id="pl_active" ${pl.active !== false ? 'checked' : ''}><span class="track"></span><span class="switch-label">Active (shown on site)</span></label>
      <button class="btn btn-primary btn-block" id="pl_save">${pl.id ? 'Save plan' : 'Create plan'}</button>`, () => {
      const renderChips = () => {
        $('#pl_chips').innerHTML = features.map((f, i) => `<span class="chip">${esc(f)}<button data-i="${i}">${svg('trash', 12)}</button></span>`).join('');
        $$('#pl_chips [data-i]').forEach(b => b.onclick = () => { features.splice(+b.dataset.i, 1); renderChips(); });
      };
      renderChips();
      $('#pl_feat').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); const v = e.target.value.trim(); if (v) { features.push(v); e.target.value = ''; renderChips(); } } };
      $('#pl_save').onclick = async () => {
        const body = { name: $('#pl_name').value, price: $('#pl_price').value, interval: $('#pl_interval').value, highlighted: $('#pl_hi').checked, active: $('#pl_active').checked, features };
        try { if (pl.id) await api('/api/admin/plans/' + pl.id, { method: 'PUT', body }); else await api('/api/admin/plans', { method: 'POST', body }); closeModal(); toast('Saved'); go('plans'); } catch (e) { toast(e.message, true); }
      };
    });
  }

  // =====================================================================
  //  FORM CREATOR
  // =====================================================================
  const FIELD_TYPES = ['text', 'email', 'number', 'textarea', 'select', 'checkbox', 'tel', 'date'];
  RENDER.forms = async function () {
    topbarBtn('New form', 'plus', () => formModal());
    try {
      const { forms } = await api('/api/admin/forms');
      $('#adminContent').innerHTML = `<div class="panel">
        <p class="panel-desc">Build forms and embed them on the site with <code class="code-inline">data-iui-form="name"</code>. Submissions are collected here.</p>
        ${forms.length ? `<table class="data-table"><thead><tr><th>Form</th><th>Fields</th><th>Embed name</th><th>Status</th><th></th></tr></thead><tbody>
          ${forms.map(f => `<tr>
            <td>${esc(f.title)}<div class="inline-note">${esc(f.description || '')}</div></td>
            <td>${(f.fields || []).length}</td>
            <td><code class="code-inline">${esc(f.name)}</code></td>
            <td><span class="badge ${f.active ? 'active' : 'inactive'}">${f.active ? 'active' : 'off'}</span></td>
            <td><div class="row-actions">
              <button class="mini-btn" data-subs="${f.id}" title="Submissions">${svg('check', 15)}</button>
              <button class="mini-btn" data-edit="${f.id}" title="Edit">${svg('edit', 15)}</button>
              <button class="mini-btn danger" data-del="${f.id}" title="Delete">${svg('trash', 15)}</button>
            </div></td></tr>`).join('')}
        </tbody></table>` : `<div class="empty-state">${svg('form', 46)}<p>No forms yet. Create your first form.</p></div>`}
      </div>`;
      const map = {}; forms.forEach(f => map[f.id] = f);
      $$('[data-edit]').forEach(b => b.onclick = () => formModal(map[b.dataset.edit]));
      $$('[data-subs]').forEach(b => b.onclick = () => submissionsModal(map[b.dataset.subs]));
      $$('[data-del]').forEach(b => b.onclick = async () => { if (!confirm('Delete form?')) return; try { await api('/api/admin/forms/' + b.dataset.del, { method: 'DELETE' }); toast('Deleted'); go('forms'); } catch (e) { toast(e.message, true); } });
    } catch (e) { $('#adminContent').innerHTML = `<div class="empty-state">${esc(e.message)}</div>`; }
  };

  function formModal(f) {
    f = f || {}; let fields = JSON.parse(JSON.stringify(f.fields || []));
    openModal(f.id ? 'Edit form' : 'New form', `
      <div class="form-grid">
        <label class="field full"><span>Title</span><input id="f_title" value="${esc(f.title)}" /></label>
        <label class="field full"><span>Description</span><input id="f_desc" value="${esc(f.description)}" /></label>
        <label class="field"><span>Submit button text</span><input id="f_submit" value="${esc(f.submitText || 'Submit')}" /></label>
        <label class="field"><span>&nbsp;</span><label class="switch"><input type="checkbox" id="f_active" ${f.active !== false ? 'checked' : ''}><span class="track"></span><span class="switch-label">Active</span></label></label>
      </div>
      <label class="field full"><span>Fields</span></label>
      <div class="field-type-list">${FIELD_TYPES.map(t => `<button data-add="${t}">+ ${t}</button>`).join('')}</div>
      <div id="f_fields"></div>
      <button class="btn btn-primary btn-block" id="f_save" style="margin-top:1rem">${f.id ? 'Save form' : 'Create form'}</button>`, () => {
      const render = () => {
        $('#f_fields').innerHTML = fields.map((fl, i) => `
          <div class="fb-field" data-i="${i}">
            <div class="fb-field-top">
              <select data-k="type">${FIELD_TYPES.map(t => `<option ${fl.type === t ? 'selected' : ''}>${t}</option>`).join('')}</select>
              <input data-k="label" placeholder="Label" value="${esc(fl.label)}" />
              <button class="mini-btn danger" data-rm="${i}">${svg('trash', 15)}</button>
            </div>
            <div class="fb-field-top">
              <input data-k="placeholder" placeholder="Placeholder" value="${esc(fl.placeholder)}" />
              <label class="switch"><input type="checkbox" data-k="required" ${fl.required ? 'checked' : ''}><span class="track"></span><span class="switch-label">Required</span></label>
            </div>
            ${fl.type === 'select' ? `<div class="fb-opts"><input data-k="options" placeholder="Comma-separated options" value="${esc((fl.options || []).join(', '))}" /></div>` : ''}
          </div>`).join('');
        $$('#f_fields .fb-field').forEach(el => {
          const i = +el.dataset.i;
          $$('[data-k]', el).forEach(inp => {
            const k = inp.dataset.k;
            inp.onchange = () => {
              if (k === 'required') fields[i].required = inp.checked;
              else if (k === 'options') fields[i].options = inp.value.split(',').map(s => s.trim()).filter(Boolean);
              else fields[i][k] = inp.value;
              if (k === 'type') render();
            };
          });
          $('[data-rm]', el).onclick = () => { fields.splice(i, 1); render(); };
        });
      };
      render();
      $$('[data-add]').forEach(b => b.onclick = () => { fields.push({ id: 'f' + Date.now().toString(36), type: b.dataset.add, label: '', placeholder: '', required: false, options: b.dataset.add === 'select' ? ['Option 1', 'Option 2'] : undefined }); render(); });
      $('#f_save').onclick = async () => {
        fields.forEach(fl => { if (!fl.id) fl.id = 'f' + Math.random().toString(36).slice(2, 7); });
        const body = { title: $('#f_title').value, description: $('#f_desc').value, submitText: $('#f_submit').value, active: $('#f_active').checked, fields };
        try { if (f.id) await api('/api/admin/forms/' + f.id, { method: 'PUT', body }); else await api('/api/admin/forms', { method: 'POST', body }); closeModal(); toast('Saved'); go('forms'); } catch (e) { toast(e.message, true); }
      };
    });
  }

  async function submissionsModal(f) {
    openModal('Submissions — ' + f.title, '<div class="empty-state">Loading…</div>', async () => {
      try {
        const { submissions } = await api('/api/admin/forms/' + f.id + '/submissions');
        if (!submissions.length) { $('#modalBody').innerHTML = `<div class="empty-state">${svg('form', 46)}<p>No submissions yet.</p></div>`; return; }
        $('#modalBody').innerHTML = submissions.map(s => `
          <div class="fb-field">
            <div class="inline-note">${fdate(s.createdAt)}</div>
            ${Object.entries(s.data || {}).map(([k, v]) => `<div style="font-size:0.9rem"><b>${esc(k)}:</b> ${esc(v)}</div>`).join('')}
            <div style="text-align:right;margin-top:0.4rem"><button class="mini-btn danger" data-rm="${s.id}">${svg('trash', 15)}</button></div>
          </div>`).join('');
        $$('#modalBody [data-rm]').forEach(b => b.onclick = async () => { try { await api('/api/admin/submissions/' + b.dataset.rm, { method: 'DELETE' }); toast('Deleted'); submissionsModal(f); } catch (e) { toast(e.message, true); } });
      } catch (e) { $('#modalBody').innerHTML = `<div class="empty-state">${esc(e.message)}</div>`; }
    });
  }

  // =====================================================================
  //  USERS
  // =====================================================================
  RENDER.users = async function () {
    try {
      const { users } = await api('/api/admin/users');
      $('#adminContent').innerHTML = `<div class="panel">
        ${users.length ? `<table class="data-table"><thead><tr><th>Name</th><th>Email</th><th>Joined</th></tr></thead><tbody>
          ${users.map(u => `<tr><td>${esc(u.name)}</td><td>${esc(u.email)}</td><td>${fdate(u.createdAt)}</td></tr>`).join('')}
        </tbody></table>` : `<div class="empty-state">${svg('users', 46)}<p>No registered users yet.</p></div>`}
      </div>`;
    } catch (e) { $('#adminContent').innerHTML = `<div class="empty-state">${esc(e.message)}</div>`; }
  };

  // =====================================================================
  //  CONTENT EDITORS — hero / sections / branding
  // =====================================================================
  async function withContent(fn) {
    const c = await api('/api/content');
    fn(c);
  }
  async function saveContent(c) {
    await api('/api/admin/content', { method: 'PUT', body: c });
    toast('Saved & live');
  }

  RENDER.hero = async function () {
    const save = topbarBtn('Save changes', 'check', () => { });
    try {
      const c = await api('/api/content'); const h = c.hero || {};
      $('#adminContent').innerHTML = `<div class="panel"><h3>Hero Section</h3>
        <div class="form-grid">
          <label class="field"><span>Badge</span><input id="h_badge" value="${esc(h.badge)}" /></label>
          <label class="field"><span>Title</span><input id="h_title" value="${esc(h.title)}" /></label>
          <label class="field"><span>Highlight (red text)</span><input id="h_hi" value="${esc(h.highlight)}" /></label>
          <label class="field full"><span>Subtitle</span><textarea id="h_sub" rows="3">${esc(h.subtitle)}</textarea></label>
          <label class="field"><span>Primary button label</span><input id="h_pl" value="${esc(h.primaryCta?.label)}" /></label>
          <label class="field"><span>Primary button link</span><input id="h_ph" value="${esc(h.primaryCta?.href)}" /></label>
          <label class="field"><span>Secondary button label</span><input id="h_sl" value="${esc(h.secondaryCta?.label)}" /></label>
          <label class="field"><span>Secondary button link</span><input id="h_sh" value="${esc(h.secondaryCta?.href)}" /></label>
        </div>
        <h4 class="sub-head">Stats</h4><div id="h_stats" class="repeater"></div>
        <button class="btn btn-outline sm" id="h_addstat">+ Add stat</button>
      </div>`;
      const del = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + A.IP.trash + '</svg>';
      const statRow = s => `<div class="rep-row"><input data-k="value" placeholder="Value" value="${esc(s.value)}" /><input data-k="label" placeholder="Label" value="${esc(s.label)}" /><button class="rep-del" data-del>${del}</button></div>`;
      $('#h_stats').innerHTML = (h.stats || []).map(statRow).join('');
      const bind = () => $$('#h_stats [data-del]').forEach(b => b.onclick = () => b.closest('.rep-row').remove());
      bind();
      $('#h_addstat').onclick = () => { $('#h_stats').insertAdjacentHTML('beforeend', statRow({})); bind(); };
      save.onclick = async () => {
        c.hero = {
          ...c.hero, badge: $('#h_badge').value, title: $('#h_title').value, highlight: $('#h_hi').value, subtitle: $('#h_sub').value,
          primaryCta: { label: $('#h_pl').value, href: $('#h_ph').value }, secondaryCta: { label: $('#h_sl').value, href: $('#h_sh').value },
          stats: $$('#h_stats .rep-row').map(r => ({ value: $('[data-k=value]', r).value, label: $('[data-k=label]', r).value })).filter(s => s.value || s.label)
        };
        try { await saveContent(c); } catch (e) { toast(e.message, true); }
      };
    } catch (e) { $('#adminContent').innerHTML = `<div class="empty-state">${esc(e.message)}</div>`; }
  };

  RENDER.sections = async function () {
    const save = topbarBtn('Save changes', 'check', () => { });
    const add = document.createElement('button'); add.className = 'btn btn-outline'; add.innerHTML = '+ Section'; $('#topbarActions').prepend(add);
    try {
      const c = await api('/api/content');
      const del = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + A.IP.trash + '</svg>';
      const prod = p => `<div class="prod-card" data-pi>
        <div class="prod-thumb">${p.image ? `<img src="${esc(p.image)}" />` : ''}<label class="up-label">${p.image ? 'Change' : '+ Image'}<input type="file" accept="image/*" data-up></label></div>
        <input data-pk="title" placeholder="Title" value="${esc(p.title)}" />
        <input data-pk="tag" placeholder="Tag" value="${esc(p.tag)}" />
        <input data-pk="price" placeholder="Price" value="${esc(p.price)}" />
        <input data-pk="image" type="hidden" value="${esc(p.image)}" />
        <div class="prod-foot"><button class="rep-del" data-delp>${del}</button></div></div>`;
      const secCard = s => `<div class="sec-card" data-sc>
        <div class="sec-card-head"><input data-sk="id" placeholder="anchor-id" value="${esc(s.id)}" /><input data-sk="title" placeholder="Title" value="${esc(s.title)}" /><button class="rep-del" data-dels>${del}</button></div>
        <input data-sk="subtitle" placeholder="Subtitle" value="${esc(s.subtitle)}" style="width:100%;margin-bottom:1rem;background:var(--bg-2);border:1px solid var(--border-2);border-radius:8px;padding:0.6rem 0.8rem;color:var(--text);font-family:var(--font)" />
        <div class="prod-list">${(s.items || []).map(prod).join('')}</div>
        <button class="btn btn-outline sm" data-addp style="margin-top:1rem">+ Product</button></div>`;
      $('#adminContent').innerHTML = `<div class="panel"><div id="secs">${(c.sections || []).map(secCard).join('')}</div></div>`;
      const bindUploads = () => $$('[data-up]').forEach(inp => inp.onchange = async () => {
        const file = inp.files[0]; if (!file) return;
        try {
          toast('Uploading…'); const url = await uploadFile(file); const card = inp.closest('.prod-card'); $('[data-pk=image]', card).value = url;
          const w = $('.prod-thumb', card); w.querySelector('img')?.remove(); const img = document.createElement('img'); img.src = url; w.prepend(img); toast('Uploaded');
        } catch (e) { toast(e.message, true); }
      });
      const bind = () => {
        $$('[data-dels]').forEach(b => b.onclick = () => b.closest('.sec-card').remove());
        $$('[data-delp]').forEach(b => b.onclick = () => b.closest('.prod-card').remove());
        $$('[data-addp]').forEach(b => b.onclick = () => { b.previousElementSibling.insertAdjacentHTML('beforeend', prod({})); bind(); bindUploads(); });
        bindUploads();
      };
      bind();
      add.onclick = () => { $('#secs').insertAdjacentHTML('beforeend', secCard({ id: 'section-' + Date.now().toString(36), title: 'New Section', items: [] })); bind(); };
      save.onclick = async () => {
        c.sections = $$('#secs .sec-card').map(card => {
          const s = {}; $$('[data-sk]', card).forEach(i => s[i.dataset.sk] = i.value.trim());
          s.items = $$('.prod-card', card).map(pc => { const p = {}; $$('[data-pk]', pc).forEach(i => p[i.dataset.pk] = i.value.trim()); return p; }).filter(p => p.title);
          return s;
        }).filter(s => s.title);
        try { await saveContent(c); } catch (e) { toast(e.message, true); }
      };
    } catch (e) { $('#adminContent').innerHTML = `<div class="empty-state">${esc(e.message)}</div>`; }
  };

  RENDER.branding = async function () {
    const save = topbarBtn('Save changes', 'check', () => { });
    try {
      const c = await api('/api/content'); const b = c.brand || {}; const ft = c.footer || {};
      $('#adminContent').innerHTML = `
        <div class="panel"><h3>Branding</h3>
          <div class="form-grid">
            <label class="field"><span>Brand name</span><input id="b_name" value="${esc(b.name)}" /></label>
            <label class="field"><span>Logo text</span><input id="b_logo" value="${esc(b.logoText)}" /></label>
            <label class="field full"><span>Tagline</span><input id="b_tag" value="${esc(b.tagline)}" /></label>
          </div>
        </div>
        <div class="panel"><h3>Footer</h3>
          <label class="field full"><span>Footer text</span><input id="b_ftext" value="${esc(ft.text)}" /></label>
          <h4 class="sub-head">Footer links</h4><div id="b_links" class="repeater"></div>
          <button class="btn btn-outline sm" id="b_addlink">+ Add link</button>
        </div>`;
      const del = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + A.IP.trash + '</svg>';
      const row = l => `<div class="rep-row"><input data-k="label" placeholder="Label" value="${esc(l.label)}" /><input data-k="href" placeholder="URL" value="${esc(l.href)}" /><button class="rep-del" data-del>${del}</button></div>`;
      $('#b_links').innerHTML = (ft.links || []).map(row).join('');
      const bind = () => $$('#b_links [data-del]').forEach(x => x.onclick = () => x.closest('.rep-row').remove());
      bind();
      $('#b_addlink').onclick = () => { $('#b_links').insertAdjacentHTML('beforeend', row({})); bind(); };
      save.onclick = async () => {
        c.brand = { ...c.brand, name: $('#b_name').value, logoText: $('#b_logo').value, tagline: $('#b_tag').value };
        c.footer = { ...c.footer, text: $('#b_ftext').value, links: $$('#b_links .rep-row').map(r => ({ label: $('[data-k=label]', r).value, href: $('[data-k=href]', r).value })).filter(l => l.label) };
        try { await saveContent(c); } catch (e) { toast(e.message, true); }
      };
    } catch (e) { $('#adminContent').innerHTML = `<div class="empty-state">${esc(e.message)}</div>`; }
  };

  // =====================================================================
  //  SETTINGS
  // =====================================================================
  RENDER.settings = async function () {
    const save = topbarBtn('Save settings', 'check', () => { });
    try {
      const { settings: s } = await api('/api/admin/settings');
      const g = s.general || {}, cur = s.currency || {}, pay = s.payments || {}, seo = s.seo || {}, ft = s.features || {};
      $('#adminContent').innerHTML = `
        <div class="panel"><h3>General</h3>
          <div class="form-grid">
            <label class="field"><span>Site name</span><input id="s_site" value="${esc(g.siteName)}" /></label>
            <label class="field"><span>Support email</span><input id="s_email" value="${esc(g.supportEmail)}" /></label>
            <label class="field full"><span>Site URL</span><input id="s_url" value="${esc(g.siteUrl)}" /></label>
          </div>
        </div>
        <div class="panel"><h3>Currency & tax</h3>
          <div class="form-grid">
            <label class="field"><span>Currency code</span><input id="s_curcode" value="${esc(cur.code)}" /></label>
            <label class="field"><span>Currency symbol</span><input id="s_cursym" value="${esc(cur.symbol)}" /></label>
            <label class="field"><span>Tax percent</span><input id="s_tax" type="number" step="0.01" value="${pay.taxPercent != null ? pay.taxPercent : 0}" /></label>
          </div>
        </div>
        <div class="panel"><h3>Payments</h3>
          <div class="form-grid">
            <label class="field"><span>Provider</span><select id="s_prov"><option ${pay.provider === 'manual' ? 'selected' : ''}>manual</option><option ${pay.provider === 'stripe' ? 'selected' : ''}>stripe</option><option ${pay.provider === 'paypal' ? 'selected' : ''}>paypal</option></select></label>
            <label class="field"><span>PayPal email</span><input id="s_pp" value="${esc(pay.paypalEmail)}" /></label>
            <label class="field"><span>Stripe public key</span><input id="s_spk" value="${esc(pay.stripePublicKey)}" /></label>
            <label class="field"><span>Stripe secret key</span><input id="s_ssk" type="password" value="${esc(pay.stripeSecretKey)}" /></label>
            <label class="field full"><span>Stripe webhook secret (whsec_…)</span><input id="s_swh" type="password" value="${esc(pay.stripeWebhookSecret)}" /></label>
          </div>
          <p class="inline-note">Set provider to <b>stripe</b> and add your secret key to enable live hosted checkout. Point a Stripe webhook at <code class="code-inline">/api/stripe/webhook</code> for <code class="code-inline">checkout.session.completed</code>.</p>
        </div>
        <div class="panel"><h3>SEO defaults</h3>
          <div class="form-grid">
            <label class="field full"><span>Meta title</span><input id="s_seotitle" value="${esc(seo.title)}" /></label>
            <label class="field full"><span>Meta description</span><textarea id="s_seodesc" rows="2">${esc(seo.description)}</textarea></label>
            <label class="field full"><span>Keywords</span><input id="s_seokw" value="${esc(seo.keywords)}" /></label>
          </div>
        </div>
        <div class="panel"><h3>Feature toggles</h3>
          <div style="display:flex;flex-direction:column;gap:0.9rem">
            <label class="switch"><input type="checkbox" id="s_reg" ${ft.enableRegistration ? 'checked' : ''}><span class="track"></span><span class="switch-label">Allow customer registration</span></label>
            <label class="switch"><input type="checkbox" id="s_dl" ${ft.downloadsWithoutLogin ? 'checked' : ''}><span class="track"></span><span class="switch-label">Downloads without login</span></label>
            <label class="switch"><input type="checkbox" id="s_forms" ${ft.enableForms ? 'checked' : ''}><span class="track"></span><span class="switch-label">Enable forms</span></label>
            <label class="switch"><input type="checkbox" id="s_store" ${ft.enableStore ? 'checked' : ''}><span class="track"></span><span class="switch-label">Enable store / checkout</span></label>
            <label class="switch"><input type="checkbox" id="s_maint" ${ft.maintenanceMode ? 'checked' : ''}><span class="track"></span><span class="switch-label">Maintenance mode</span></label>
          </div>
        </div>`;
      save.onclick = async () => {
        const body = {
          general: { siteName: $('#s_site').value, supportEmail: $('#s_email').value, siteUrl: $('#s_url').value },
          currency: { code: $('#s_curcode').value, symbol: $('#s_cursym').value },
          payments: { provider: $('#s_prov').value, paypalEmail: $('#s_pp').value, stripePublicKey: $('#s_spk').value, stripeSecretKey: $('#s_ssk').value, stripeWebhookSecret: $('#s_swh').value, taxPercent: parseFloat($('#s_tax').value) || 0 },
          seo: { title: $('#s_seotitle').value, description: $('#s_seodesc').value, keywords: $('#s_seokw').value, ogImage: seo.ogImage || '' },
          features: { enableRegistration: $('#s_reg').checked, downloadsWithoutLogin: $('#s_dl').checked, enableForms: $('#s_forms').checked, enableStore: $('#s_store').checked, maintenanceMode: $('#s_maint').checked }
        };
        try { const r = await api('/api/admin/settings', { method: 'PUT', body }); state.currency = r.settings.currency || state.currency; toast('Settings saved'); } catch (e) { toast(e.message, true); }
      };
    } catch (e) { $('#adminContent').innerHTML = `<div class="empty-state">${esc(e.message)}</div>`; }
  };

  // =====================================================================
  //  VISITOR ANALYTICS
  // =====================================================================
  RENDER.analytics = async function () {
    try {
      const a = await api('/api/admin/analytics');
      const max = Math.max(1, ...a.days.map(d => d.count));
      $('#adminContent').innerHTML = `
        <div class="kpi-grid">
          <div class="kpi accent"><div class="kpi-ico">${svg('trend')}</div><b>${a.totalVisits.toLocaleString()}</b><span>Total page views</span></div>
          <div class="kpi"><div class="kpi-ico">${svg('users')}</div><b>${a.uniqueVisitors.toLocaleString()}</b><span>Unique visitors</span></div>
          <div class="kpi"><div class="kpi-ico">${svg('chart')}</div><b>${a.today.toLocaleString()}</b><span>Views today</span></div>
        </div>
        <div class="two-col">
          <div class="panel">
            <h3>Traffic — last 7 days</h3>
            <div class="chart">${a.days.map(d => `<div class="chart-col"><div class="chart-bar" data-val="${d.count}" style="height:${(d.count / max) * 100}%"></div><span class="chart-label">${d.label}</span></div>`).join('')}</div>
          </div>
          <div class="panel">
            <h3>Top pages</h3>
            ${a.topPages.length ? `<table class="data-table"><tbody>${a.topPages.map(p => `<tr><td><code class="code-inline">${esc(p.path)}</code></td><td style="text-align:right;font-weight:700">${p.count}</td></tr>`).join('')}</tbody></table>` : `<div class="empty-state">${svg('trend', 46)}<p>No traffic yet.</p></div>`}
          </div>
        </div>
        <div class="panel">
          <h3>Recent visits</h3>
          ${a.recent.length ? `<table class="data-table"><thead><tr><th>Time</th><th>Page</th><th>Visitor</th></tr></thead><tbody>${a.recent.map(v => `<tr><td>${new Date(v.ts).toLocaleString()}</td><td><code class="code-inline">${esc(v.path)}</code></td><td class="inline-note">${esc(v.ipHash)}</td></tr>`).join('')}</tbody></table>` : `<div class="empty-state">No visits recorded.</div>`}
        </div>`;
    } catch (e) { $('#adminContent').innerHTML = `<div class="empty-state">${esc(e.message)}</div>`; }
  };

  // =====================================================================
  //  SUBSCRIPTIONS
  // =====================================================================
  RENDER.subscriptions = async function () {
    try {
      const { subscriptions } = await api('/api/admin/subscriptions');
      const rows = subscriptions.map(s => `
        <tr>
          <td>${esc(s.name || '—')}<div class="inline-note">${esc(s.email)}</div></td>
          <td>${esc(s.planName)}</td>
          <td>${money(s.price)}/${esc(s.interval)}</td>
          <td><span class="badge ${s.status === 'active' ? 'active' : s.status === 'cancelled' ? 'refunded' : 'pending'}">${esc(s.status)}</span></td>
          <td>${fdate(s.createdAt)}</td>
          <td><div class="row-actions">
            <button class="mini-btn" data-cycle="${s.id}" data-status="${s.status}" title="Toggle status">${svg('check', 15)}</button>
            <button class="mini-btn danger" data-del="${s.id}">${svg('trash', 15)}</button>
          </div></td>
        </tr>`).join('');
      $('#adminContent').innerHTML = `<div class="panel">
        <p class="panel-desc">Customer subscriptions to your SaaS plans. MRR is shown on the dashboard.</p>
        ${subscriptions.length ? `<table class="data-table"><thead><tr><th>Customer</th><th>Plan</th><th>Price</th><th>Status</th><th>Since</th><th></th></tr></thead><tbody>${rows}</tbody></table>`
          : `<div class="empty-state">${svg('money', 46)}<p>No subscriptions yet.</p></div>`}
      </div>`;
      $$('[data-cycle]').forEach(b => b.onclick = async () => {
        const next = { active: 'cancelled', cancelled: 'active', pending: 'active' }[b.dataset.status] || 'active';
        try { await api('/api/admin/subscriptions/' + b.dataset.cycle, { method: 'PUT', body: { status: next } }); toast('Updated'); go('subscriptions'); } catch (e) { toast(e.message, true); }
      });
      $$('[data-del]').forEach(b => b.onclick = async () => { if (!confirm('Delete subscription?')) return; try { await api('/api/admin/subscriptions/' + b.dataset.del, { method: 'DELETE' }); toast('Deleted'); go('subscriptions'); } catch (e) { toast(e.message, true); } });
    } catch (e) { $('#adminContent').innerHTML = `<div class="empty-state">${esc(e.message)}</div>`; }
  };

  // =====================================================================
  //  API ACCESS
  // =====================================================================
  RENDER.api = async function () {
    const rows = [
      ['GET', '/api/icons?q=&category=&page=&limit=', 'List / search icons'],
      ['GET', '/api/categories', 'Categories with counts'],
      ['GET', '/api/icons/:name', 'Icon metadata + code'],
      ['GET', '/api/icons/:name/svg', 'Raw SVG (color, stroke, size)'],
      ['GET', '/api/icons/:name/download', 'ZIP pack (svg/png/jpg/code)'],
      ['GET', '/api/icons/:name/price', 'Icon price'],
      ['GET', '/api/products', 'Storefront products'],
      ['GET', '/api/plans', 'SaaS plans'],
      ['GET', '/api/forms/:id', 'Public form definition'],
      ['POST', '/api/forms/:id/submit', 'Submit a form'],
      ['POST', '/api/checkout', 'Create a pending order'],
      ['POST', '/api/orders/:id/stripe-session', 'Start Stripe hosted checkout'],
      ['GET', '/api/orders/:id/verify', 'Verify payment, issue download token'],
      ['POST', '/api/stripe/webhook', 'Stripe payment webhook'],
      ['GET', '/api/products/:id/download', 'Paid product delivery (token)'],
      ['POST', '/api/subscribe', 'Subscribe to a plan'],
      ['GET', '/api/settings', 'Public site settings']
    ];
    $('#adminContent').innerHTML = `<div class="panel">
      <h3>Public API</h3>
      <p class="panel-desc">Open endpoints — anyone can connect, no key required.</p>
      <div class="api-list">${rows.map(r => `<div class="api-row"><code>${r[0]} ${esc(r[1])}</code><span>${r[2]}</span></div>`).join('')}</div>
      <a href="/api-docs.html" target="_blank" class="btn btn-outline" style="margin-top:1rem">Open full docs</a>
    </div>`;
  };

})();
