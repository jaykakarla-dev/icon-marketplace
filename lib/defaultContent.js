// Default, fully editable site content. The admin panel writes over this in data/content.json.
module.exports = {
  brand: {
    name: 'IUI',
    tagline: 'Icons · Templates · UI Kits',
    logoText: 'IUI'
  },
  hero: {
    badge: 'Design assets for builders',
    title: 'Beautiful icons, templates & UI kits',
    highlight: 'for every language',
    subtitle:
      'A curated marketplace of pixel-perfect icons, ready-made templates and complete UI kits. Download instantly — no login required.',
    primaryCta: { label: 'Browse icons', href: '#icons' },
    secondaryCta: { label: 'View API', href: '/api-docs.html' },
    stats: [
      { value: '1,745+', label: 'Icons' },
      { value: '4', label: 'Formats' },
      { value: 'Free', label: 'To download' }
    ]
  },
  sections: [
    {
      id: 'templates',
      title: 'Website Templates',
      subtitle: 'Production-ready templates you can ship today.',
      items: [
        { title: 'SaaS Landing', tag: 'Marketing', price: 'Free', image: '' },
        { title: 'Portfolio Pro', tag: 'Personal', price: 'Free', image: '' },
        { title: 'E-commerce Starter', tag: 'Shop', price: 'Free', image: '' }
      ]
    },
    {
      id: 'ui-kits',
      title: 'UI Kits',
      subtitle: 'Complete component systems for any language.',
      items: [
        { title: 'Dashboard Kit', tag: 'React', price: 'Free', image: '' },
        { title: 'Mobile Kit', tag: 'Flutter', price: 'Free', image: '' },
        { title: 'Admin Kit', tag: 'Vue', price: 'Free', image: '' }
      ]
    }
  ],
  footer: {
    text: 'IUI — free design assets for the whole world.',
    links: [
      { label: 'API', href: '/api-docs.html' },
      { label: 'Admin', href: '/admin.html' }
    ]
  }
};
