const { join } = require('node:path');
const sharp = require('sharp');

/** Convert a kebab-case icon name to PascalCase (for component code). */
function toPascal(name) {
  return name
    .split('-')
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
    .join('');
}

/** Build code snippets (React, Vue, HTML, usage) for an icon. */
function buildCode(name, svg) {
  const comp = toPascal(name);
  const reactSvg = svg
    .replace(/stroke-width/g, 'strokeWidth')
    .replace(/stroke-linecap/g, 'strokeLinecap')
    .replace(/stroke-linejoin/g, 'strokeLinejoin')
    .replace(/<svg\s/, '<svg {...props} ');

  const react = `import React from "react";

export const ${comp} = (props) => (
${reactSvg.trim().split('\n').map((l) => '  ' + l).join('\n')}
);

export default ${comp};
`;

  const vue = `<template>
${svg.trim().split('\n').map((l) => '  ' + l).join('\n')}
</template>

<script setup>
// <${name} /> — IUI icon component
</script>
`;

  const html = `<!-- IUI icon: ${name} -->
${svg.trim()}
`;

  const usage = `IUI Icon: ${name}
==============================

This pack contains:
  - ${name}.svg   Scalable vector (recommended for web/apps)
  - ${name}.png   512x512 raster (transparent background)
  - ${name}.jpg   512x512 raster (white background)
  - code/         React, Vue and HTML snippets

Web (CDN):
  <img src="https://YOUR-DOMAIN/api/icons/${name}/svg" width="24" height="24" alt="${name}" />

React:
  import { ${comp} } from "./code/${name}.jsx";
  <${comp} color="#e11d48" size={24} />

Icon licensing information is included in LUCIDE-LICENSE.txt.
Maintained by Jay Kakarla — https://falconova.com
`;

  return { react, vue, html, usage, comp };
}

/**
 * Stream a downloadable ZIP for an icon to the HTTP response.
 * Includes svg, png, jpg and code snippets.
 */
async function streamIconZip(res, name, svg) {
  const clean = svg.replace(/currentColor/g, '#111111');

  // Render raster versions
  const pngBuffer = await sharp(Buffer.from(clean), { density: 384 })
    .resize(512, 512, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toBuffer();

  const jpgBuffer = await sharp(Buffer.from(clean), { density: 384 })
    .resize(512, 512, { fit: 'contain', background: { r: 255, g: 255, b: 255 } })
    .flatten({ background: { r: 255, g: 255, b: 255 } })
    .jpeg({ quality: 92 })
    .toBuffer();

  const code = buildCode(name, svg);

  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', `attachment; filename="${name}-iui-pack.zip"`);

  const { ZipArchive } = await import('archiver');
  const archive = new ZipArchive({ zlib: { level: 9 } });
  archive.on('error', (error) => res.destroy(error));
  archive.pipe(res);
  archive.file(join(__dirname, '..', 'LUCIDE-LICENSE'), { name: 'LUCIDE-LICENSE.txt' });

  archive.append(svg, { name: `${name}.svg` });
  archive.append(pngBuffer, { name: `${name}.png` });
  archive.append(jpgBuffer, { name: `${name}.jpg` });
  archive.append(code.react, { name: `code/${name}.jsx` });
  archive.append(code.vue, { name: `code/${name}.vue` });
  archive.append(code.html, { name: `code/${name}.html` });
  archive.append(code.usage, { name: `README.txt` });

  await archive.finalize();
}

/** Render an SVG string to a PNG (transparent) or JPG (white bg) buffer. */
async function renderRaster(svg, format, size = 512) {
  const clean = svg.replace(/currentColor/g, '#111111');
  const base = sharp(Buffer.from(clean), { density: 384 }).resize(size, size, {
    fit: 'contain',
    background: format === 'jpg' ? { r: 255, g: 255, b: 255 } : { r: 0, g: 0, b: 0, alpha: 0 }
  });
  if (format === 'jpg') {
    return base.flatten({ background: { r: 255, g: 255, b: 255 } }).jpeg({ quality: 92 }).toBuffer();
  }
  return base.png().toBuffer();
}

/** Build a ZIP containing only the code snippets for an icon. */
async function streamCodeZip(res, name, svg) {
  const code = buildCode(name, svg);
  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', `attachment; filename="${name}-code.zip"`);
  const { ZipArchive } = await import('archiver');
  const archive = new ZipArchive({ zlib: { level: 9 } });
  archive.on('error', (error) => res.destroy(error));
  archive.pipe(res);
  archive.file(join(__dirname, '..', 'LUCIDE-LICENSE'), { name: 'LUCIDE-LICENSE.txt' });
  archive.append(code.react, { name: `${name}.jsx` });
  archive.append(code.vue, { name: `${name}.vue` });
  archive.append(code.html, { name: `${name}.html` });
  await archive.finalize();
}

module.exports = { streamIconZip, streamCodeZip, renderRaster, buildCode, toPascal };
