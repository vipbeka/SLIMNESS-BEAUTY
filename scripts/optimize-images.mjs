#!/usr/bin/env node
/* =====================================================================
   SLIMNESS & BEAUTY TECHNOLOGIES — image optimisation (npm run build:images)
   ---------------------------------------------------------------------
   1) assets/*.png|jpg → assets/*.webp (originals stay as <picture> fallback)
   2) assets/og-image.jpg (1200x630): logo + hero photo on the brand navy

   Uses WebAssembly builds (wasm-vips, @resvg/resvg-wasm), so it runs the same
   on Windows, macOS, Linux, CI and Android/Termux (no native sharp needed).
   Idempotent: a .webp is only rebuilt when its source is newer.
   Flags: --force (rebuild everything)
   ===================================================================== */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ASSETS = path.join(ROOT, 'assets');
const FORCE = process.argv.includes('--force');

// Raster images used on the storefront that get a WebP twin.
// `width` makes a resized copy (logos are shown at 34–58px, so 128px covers 2x screens).
const WEBP_SOURCES = [
  { file: 'hero-client.png', quality: 82 },
  { file: 'logo.png', quality: 90 },
  { file: 'logo-transparent.png', quality: 90 },
  { file: 'logo.png', quality: 90, width: 128, out: 'logo-128.webp' },
  { file: 'logo.png', quality: 90, width: 128, out: 'logo-128.png' },
  { file: 'logo-transparent.png', quality: 90, width: 128, out: 'logo-transparent-128.webp' },
  { file: 'logo-transparent.png', quality: 90, width: 128, out: 'logo-transparent-128.png' }
];

const Vips = (await import('wasm-vips')).default;
const vips = await Vips({ dynamicLibraries: [] });

function newer(src, out) {
  if (FORCE || !fs.existsSync(out)) return true;
  return fs.statSync(src).mtimeMs > fs.statSync(out).mtimeMs;
}

// ---------- 1) WebP ----------
for (const { file, quality, width, out: outName } of WEBP_SOURCES) {
  const src = path.join(ASSETS, file);
  if (!fs.existsSync(src)) { console.warn('  skip (missing):', file); continue; }
  const out = outName ? path.join(ASSETS, outName) : src.replace(/\.(png|jpe?g)$/i, '.webp');
  if (!newer(src, out)) { console.log('  up to date:', path.basename(out)); continue; }
  const im = width ? vips.Image.thumbnail(src, width) : vips.Image.newFromFile(src);
  const buf = /\.png$/i.test(out)
    ? im.writeToBuffer('.png', { compression: 9, palette: true })
    : im.writeToBuffer('.webp', { Q: quality, effort: 6, smart_subsample: true });
  fs.writeFileSync(out, buf);
  im.delete();
  console.log(`  webp: ${path.basename(out)}  ${fs.statSync(src).size} → ${buf.length} bytes`);
}

// ---------- 2) Open Graph image ----------
const ogOut = path.join(ASSETS, 'og-image.jpg');
const ogInputs = ['hero-client.png', 'logo-transparent.png'].map(f => path.join(ASSETS, f));
if (FORCE || !fs.existsSync(ogOut) || ogInputs.some(f => newer(f, ogOut))) {
  const { Resvg, initWasm } = await import('@resvg/resvg-wasm');
  await initWasm(fs.readFileSync(require.resolve('@resvg/resvg-wasm/index_bg.wasm')));

  const dataUri = f => 'data:image/png;base64,' + fs.readFileSync(path.join(ASSETS, f)).toString('base64');
  const W = 1200, H = 630;
  const photoH = 600, photoW = Math.round(388 * photoH / 674);   // keep the photo's ratio
  const svg = `
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#12284F"/><stop offset="0.55" stop-color="#0B1A36"/><stop offset="1" stop-color="#071226"/>
    </linearGradient>
    <radialGradient id="glow" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0" stop-color="#0F9BA8" stop-opacity="0.55"/><stop offset="1" stop-color="#0F9BA8" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="${W}" height="${H}" fill="url(#bg)"/>
  <circle cx="250" cy="360" r="330" fill="url(#glow)"/>
  <circle cx="1120" cy="40" r="180" fill="url(#glow)" opacity="0.6"/>
  <circle cx="250" cy="360" r="250" fill="none" stroke="#3FB8C2" stroke-opacity="0.25" stroke-width="2"/>
  <image x="${250 - photoW / 2}" y="${H - photoH}" width="${photoW}" height="${photoH}" xlink:href="${dataUri('hero-client.png')}"/>
  <rect x="${W - 64 - 112}" y="70" width="112" height="112" rx="26" fill="#FFFFFF"/>
  <image x="${W - 64 - 100}" y="80" width="88" height="92" xlink:href="${dataUri('logo-transparent.png')}"/>
  <text x="${W - 64}" y="268" text-anchor="end" font-family="Cairo" font-weight="900" font-size="46" fill="#FFFFFF">SLIMNESS &amp; BEAUTY</text>
  <text x="${W - 64}" y="322" text-anchor="end" font-family="Cairo" font-weight="900" font-size="46" fill="#FFFFFF">TECHNOLOGIES</text>
  <rect x="${W - 64 - 90}" y="350" width="90" height="6" rx="3" fill="#0F9BA8"/>
  <text x="${W - 64}" y="420" text-anchor="end" font-family="Cairo" font-weight="700" font-size="40" fill="#CDEBEE">أجهزة تنحيف وتجميل وعلاج طبيعي</text>
  <text x="${W - 64}" y="476" text-anchor="end" font-family="Cairo" font-weight="700" font-size="28" fill="#9FD3D9">للعيادات والبيت · توصيل لكل محافظات مصر</text>
  <rect x="${W - 64 - 380}" y="516" width="380" height="58" rx="29" fill="#0F9BA8"/>
  <text x="${W - 64 - 190}" y="554" text-anchor="middle" font-family="Cairo" font-weight="900" font-size="23" fill="#071226">استشارة مجانية على واتساب</text>
</svg>`;
  const fontBuffers = ['Cairo-Black.ttf', 'Cairo-Bold.ttf'].map(f => fs.readFileSync(path.join(ROOT, 'scripts/fonts', f)));
  const png = new Resvg(svg, { font: { fontBuffers, loadSystemFonts: false, defaultFontFamily: 'Cairo' }, fitTo: { mode: 'width', value: W } }).render().asPng();
  const im = vips.Image.newFromBuffer(png);
  const flat = im.hasAlpha() ? im.flatten({ background: [7, 18, 38] }) : im;
  fs.writeFileSync(ogOut, flat.writeToBuffer('.jpg', { Q: 86, optimize_coding: true, interlace: true, strip: true }));
  console.log(`  og-image.jpg  ${W}x${H}  ${fs.statSync(ogOut).size} bytes`);
} else {
  console.log('  up to date: og-image.jpg');
}

vips.shutdown && vips.shutdown();
