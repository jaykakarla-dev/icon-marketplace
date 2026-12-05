// Lazy Stripe wrapper. Only initializes when the admin has set a secret key.
const store = require('./store');
const defaults = require('./proDefaults');

let cached = { key: null, client: null };

function settings() {
    return store.read('settings.json', defaults.settings);
}

// Returns a configured Stripe client, or null if not set up.
function getStripe() {
    const s = settings();
    const key = s.payments && s.payments.provider === 'stripe' ? (s.payments.stripeSecretKey || '') : '';
    if (!key) return null;
    if (cached.key === key && cached.client) return cached.client;
    try {
        const Stripe = require('stripe');
        cached = { key, client: Stripe(key) };
        return cached.client;
    } catch (e) {
        return null;
    }
}

function isEnabled() {
    return !!getStripe();
}

function webhookSecret() {
    const s = settings();
    return (s.payments && s.payments.stripeWebhookSecret) || '';
}

module.exports = { getStripe, isEnabled, webhookSecret };
