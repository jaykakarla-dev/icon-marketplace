// Default seed data for the pro admin (settings, plans, products, forms, icon pricing).

const settings = {
  general: {
    siteName: 'Falconova Icon Marketplace',
    supportEmail: 'info@falconova.com',
    siteUrl: 'http://localhost:4200'
  },
  currency: { code: 'USD', symbol: '$' },
  icons: {
    freeByDefault: false,
    // Per-format prices for a single icon.
    formats: { svg: 0.99, png: 1.49, jpg: 1.49, code: 1.99 },
    // "Bundle" = all formats in one ZIP, sold at a discount off the sum.
    bundleDiscountPercent: 30,
    premiumCategories: [],
    // legacy fields kept for compatibility
    defaultPrice: 0.99,
    premiumPrice: 4.99
  },
  payments: {
    provider: 'manual', // manual | stripe | paypal
    stripePublicKey: '',
    stripeSecretKey: '',
    stripeWebhookSecret: '',
    paypalEmail: '',
    taxPercent: 0
  },
  seo: {
    title: 'IUI — Icons, Templates & UI Kits',
    description: 'A marketplace of pixel-perfect icons, templates and UI kits.',
    keywords: 'icons, svg, templates, ui kits, design assets',
    ogImage: ''
  },
  features: {
    enableRegistration: true,
    downloadsWithoutLogin: true,
    enableForms: true,
    enableStore: true,
    maintenanceMode: false
  }
};

const plans = [
  {
    id: 'free',
    name: 'Free',
    price: 0,
    interval: 'month',
    features: ['1,745 open-source icons', 'SVG / PNG / JPG export', 'Community support'],
    highlighted: false,
    active: true,
    createdAt: new Date().toISOString()
  },
  {
    id: 'pro',
    name: 'Pro',
    price: 12,
    interval: 'month',
    features: ['Everything in Free', 'Premium icon packs', 'All templates & UI kits', 'Priority support'],
    highlighted: true,
    active: true,
    createdAt: new Date().toISOString()
  },
  {
    id: 'team',
    name: 'Team',
    price: 49,
    interval: 'month',
    features: ['Everything in Pro', '10 seats', 'Commercial license', 'API access', 'Onboarding'],
    highlighted: false,
    active: true,
    createdAt: new Date().toISOString()
  }
];

const products = [
  {
    id: 'tmpl-saas',
    type: 'template',
    title: 'SaaS Landing',
    description: 'A conversion-focused landing page template.',
    tag: 'Marketing',
    category: 'Templates',
    price: 29,
    salePrice: 0,
    image: '',
    downloads: 0,
    status: 'active',
    createdAt: new Date().toISOString()
  },
  {
    id: 'kit-dashboard',
    type: 'ui-kit',
    title: 'Dashboard Kit',
    description: 'A complete React dashboard component system.',
    tag: 'React',
    category: 'UI Kits',
    price: 49,
    salePrice: 39,
    image: '',
    downloads: 0,
    status: 'active',
    createdAt: new Date().toISOString()
  }
];

const forms = [
  {
    id: 'contact',
    name: 'contact',
    title: 'Contact us',
    description: 'Questions about licensing or custom work? Send a message.',
    submitText: 'Send message',
    active: true,
    fields: [
      { id: 'name', type: 'text', label: 'Name', placeholder: 'Your name', required: true },
      { id: 'email', type: 'email', label: 'Email', placeholder: 'you@example.com', required: true },
      { id: 'topic', type: 'select', label: 'Topic', required: false, options: ['General', 'Licensing', 'Custom work', 'Bug report'] },
      { id: 'message', type: 'textarea', label: 'Message', placeholder: 'How can we help?', required: true }
    ],
    createdAt: new Date().toISOString()
  }
];

const iconPrices = { overrides: {} }; // { [iconName]: price }

module.exports = { settings, plans, products, forms, iconPrices };
