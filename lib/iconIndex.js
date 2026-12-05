const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const CATALOG = path.join(ROOT, 'icons-catalog.md');
const SVG_DIR = path.join(ROOT, 'svg');

let cache = null;

/**
 * Parse the markdown catalog into a structured icon index.
 * Falls back to scanning the svg/ directory if the catalog is missing.
 */
function buildIndex() {
  if (cache) return cache;

  const icons = [];
  const categoryMap = {};

  if (fs.existsSync(CATALOG)) {
    const text = fs.readFileSync(CATALOG, 'utf8');
    const lines = text.split(/\r?\n/);
    for (const line of lines) {
      if (!line.startsWith('|')) continue;
      if (line.includes('---') || line.includes('Icon Name')) continue;
      const parts = line.split('|').map((s) => s.trim());
      // parts[0] empty, [1]=#, [2]=name, [3]=categories, [4]=tags
      const name = parts[2];
      if (!name || name === '#') continue;
      const categories = parts[3] && parts[3] !== '-'
        ? parts[3].split(',').map((c) => c.trim()).filter(Boolean)
        : [];
      const tags = parts[4] && parts[4] !== '-'
        ? parts[4].split(',').map((t) => t.trim()).filter(Boolean)
        : [];
      icons.push({ name, categories, tags });
      categories.forEach((c) => {
        categoryMap[c] = (categoryMap[c] || 0) + 1;
      });
    }
  }

  // Fallback / supplement: ensure every svg on disk exists in the index
  if (fs.existsSync(SVG_DIR)) {
    const known = new Set(icons.map((i) => i.name));
    for (const file of fs.readdirSync(SVG_DIR)) {
      if (!file.endsWith('.svg')) continue;
      const name = file.replace(/\.svg$/, '');
      if (!known.has(name)) {
        icons.push({ name, categories: [], tags: [] });
      }
    }
  }

  const categories = Object.entries(categoryMap)
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => a.name.localeCompare(b.name));

  cache = { icons, categories, total: icons.length };
  return cache;
}

function getSvg(name) {
  const safe = String(name).replace(/[^a-z0-9-]/gi, '');
  const file = path.join(SVG_DIR, `${safe}.svg`);
  if (!fs.existsSync(file)) return null;
  return fs.readFileSync(file, 'utf8');
}

function findIcon(name) {
  const { icons } = buildIndex();
  return icons.find((i) => i.name === name) || null;
}

module.exports = { buildIndex, getSvg, findIcon, SVG_DIR };
