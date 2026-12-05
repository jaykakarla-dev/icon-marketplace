// Central pricing logic for icons (per-format + bundle discount).
const store = require('./store');
const defaults = require('./proDefaults');

function settings() {
    return store.read('settings.json', defaults.settings);
}
function overridesMap() {
    return (store.read('iconPrices.json', defaults.iconPrices).overrides) || {};
}
function num(v, d = 0) { const n = Number(v); return Number.isFinite(n) ? n : d; }

const FORMATS = ['svg', 'png', 'jpg', 'code'];

// Returns { free, currency, formats:{svg,png,jpg,code}, bundle, bundleFull, discountPercent }
function iconPricing(name) {
    const s = settings();
    const cfg = s.icons || {};
    const free = !!cfg.freeByDefault;
    const fmtCfg = cfg.formats || {};
    const formats = {};
    FORMATS.forEach((f) => (formats[f] = free ? 0 : num(fmtCfg[f], 0)));

    // Per-icon override sets ALL formats to a single price (simple model).
    const ov = overridesMap()[name];
    if (ov != null) FORMATS.forEach((f) => (formats[f] = num(ov, formats[f])));

    const sum = FORMATS.reduce((n, f) => n + formats[f], 0);
    const discountPercent = free ? 0 : num(cfg.bundleDiscountPercent, 0);
    const bundle = free ? 0 : +(sum * (1 - discountPercent / 100)).toFixed(2);

    return { name, free, currency: s.currency, formats, bundleFull: +sum.toFixed(2), bundle, discountPercent };
}

function priceFor(name, format) {
    const p = iconPricing(name);
    if (p.free) return 0;
    if (format === 'bundle' || format === 'zip') return p.bundle;
    return p.formats[format] != null ? p.formats[format] : 0;
}

module.exports = { iconPricing, priceFor, FORMATS };
