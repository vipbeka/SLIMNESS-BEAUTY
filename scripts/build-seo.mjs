#!/usr/bin/env node
/* =====================================================================
   تقنيات الرشاقة والجمال — SEO build (npm run build:seo, Node 18+)
   ---------------------------------------------------------------------
   Data source
     • Supabase (REST, anon key) when js/site-config.js or the env vars
       SUPABASE_URL / SUPABASE_ANON_KEY provide a url + anon key;
     • otherwise the demo catalog the storefront uses (js/data-v6.js),
       evaluated in a node:vm sandbox.

   Output (static, crawlable, works without JS)
     /p/<slug>/index.html   one page per visible product
     /c/<slug>/index.html   one page per category
     index.html             <!-- SEO:HEAD -->, <!-- SEO:PRODUCTS -->, <!-- SEO:FAQ --> blocks
     sitemap.xml, robots.txt, 404.html
     ?v=<hash> on every local css/js reference in the root *.html files
       (lets firebase.json cache css/js for a year safely)

   Idempotent: running it twice gives the same files; pages of removed
   products/categories are deleted.
   ===================================================================== */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const GENERATOR = 'sbt-build-seo';
const BUILD_TIME = new Date().toISOString();
const log = (...a) => console.log('[build:seo]', ...a);
const warn = (...a) => console.warn('\x1b[33m[build:seo] ⚠\x1b[0m', ...a);
const todos = [];

// ---------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
function writeIfChanged(rel, content) {
  const file = path.join(ROOT, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  if (fs.existsSync(file) && fs.readFileSync(file, 'utf8') === content) return false;
  fs.writeFileSync(file, content);
  return true;
}
const esc = (s) => String(s == null ? '' : s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const escXml = esc;
// JSON-LD inside <script>: never let a value close the tag
const ldJson = (obj) => '<script type="application/ld+json">' +
  JSON.stringify(obj, null, 0).replace(/</g, '\\u003c') + '</script>';

/** Same algorithm as js/admin.js → slugify (Arabic letters allowed). */
export function slugify(s) {
  return String(s || '').normalize('NFKC').toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/-{2,}/g, '-').replace(/^-+|-+$/g, '')
    .slice(0, 80).replace(/-+$/g, '');
}
function uniqueSlugs(items, label) {
  const seen = new Map();
  for (const it of items) {
    let base = slugify(it.slug) || slugify(it.id) || it.id;
    let slug = base, n = 2;
    while (seen.has(slug)) slug = `${base}-${n++}`;
    if (slug !== base) warn(`${label} "${it.name}" → duplicate slug "${base}", using "${slug}"`);
    seen.set(slug, it);
    it._slug = slug;
  }
}
function trimText(s, max = 155) {
  const t = String(s || '').replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max - 1);
  const sp = cut.lastIndexOf(' ');
  return (sp > max * 0.6 ? cut.slice(0, sp) : cut).replace(/[،,.:;\-–—\s]+$/, '') + '…';
}
const effectivePrice = (p) => {
  const price = Number(p.price) || 0, d = Number(p.discount_percent) || 0;
  return d > 0 && d < 100 ? Math.round(price * (1 - d / 100)) : price;
};
function effectiveStock(p) {        // mirrors js/app.js → effectiveStock(p) (no colour chosen)
  if (p.made_to_order) return Infinity;
  if (Array.isArray(p.variants) && p.variants.length && p.variants.every(v => v.stock != null)) {
    return p.variants.reduce((s, v) => s + (Number(v.stock) || 0), 0);
  }
  return Number(p.stock) || 0;
}
function mainProductImage(p) {      // mirrors js/app.js → mainProductImage
  if (Array.isArray(p.variants) && p.variants.length) {
    const idx = Math.min(Math.max(0, Number(p.main_variant_index) || 0), p.variants.length - 1);
    if (p.variants[idx] && p.variants[idx].image_url) return p.variants[idx].image_url;
    const f = p.variants.find(v => v.image_url);
    if (f) return f.image_url;
  }
  return p.image_url || '';
}
function productImages(p) {
  const list = [mainProductImage(p)];
  (p.variants || []).forEach(v => v && v.image_url && list.push(v.image_url));
  (p.extra_images || []).forEach(im => im && (im.url || typeof im === 'string') && list.push(im.url || im));
  return [...new Set(list.filter(Boolean))].slice(0, 8);
}
const isRemote = (u) => /^(https?:)?\/\//i.test(u) || /^data:/i.test(u);
const localPath = (u) => '/' + String(u).replace(/^\.?\//, '');      // root-relative URL for pages
const fmtMoney = (n, currency) => Number(n || 0).toLocaleString('ar-EG') + ' ' + currency;

// Image size (for width/height attributes). Local files only; remote → square default.
const dimCache = new Map();
function imageSize(u) {
  if (!u || isRemote(u)) return { w: 800, h: 800 };
  if (dimCache.has(u)) return dimCache.get(u);
  let out = { w: 800, h: 800 };
  try {
    const file = path.join(ROOT, String(u).replace(/^\//, '').split(/[?#]/)[0]);
    const b = fs.readFileSync(file);
    if (b.slice(1, 4).toString() === 'PNG') out = { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
    else if (b[0] === 0xff && b[1] === 0xd8) {                      // JPEG: find SOFn
      let i = 2;
      while (i < b.length) {
        if (b[i] !== 0xff) { i++; continue; }
        const m = b[i + 1], len = b.readUInt16BE(i + 2);
        if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) { out = { h: b.readUInt16BE(i + 5), w: b.readUInt16BE(i + 7) }; break; }
        i += 2 + len;
      }
    } else if (b.slice(0, 4).toString() === 'RIFF' && b.slice(8, 12).toString() === 'WEBP') {
      const t = b.slice(12, 16).toString();
      if (t === 'VP8X') out = { w: 1 + b.readUIntLE(24, 3), h: 1 + b.readUIntLE(27, 3) };
      else if (t === 'VP8 ') out = { w: b.readUInt16LE(26) & 0x3fff, h: b.readUInt16LE(28) & 0x3fff };
      else if (t === 'VP8L') { const n = b.readUInt32LE(21); out = { w: (n & 0x3fff) + 1, h: ((n >> 14) & 0x3fff) + 1 }; }
    } else {
      const s = b.toString('utf8', 0, 2000);
      if (/<svg/i.test(s)) {
        const vb = s.match(/viewBox="\s*[\d.-]+[\s,]+[\d.-]+[\s,]+([\d.]+)[\s,]+([\d.]+)/i);
        const w = s.match(/<svg[^>]*\swidth="([\d.]+)/i), h = s.match(/<svg[^>]*\sheight="([\d.]+)/i);
        if (w && h) out = { w: Math.round(+w[1]), h: Math.round(+h[1]) };
        else if (vb) out = { w: Math.round(+vb[1]), h: Math.round(+vb[2]) };
      }
    }
  } catch (e) { /* keep default */ }
  dimCache.set(u, out);
  return out;
}

// ---------------------------------------------------------------------
// 1) config
// ---------------------------------------------------------------------
function runInSandbox(rel) {
  const ctx = { window: {}, console: { log() {}, warn() {}, error() {}, info() {} } };
  ctx.window.window = ctx.window;
  vm.createContext(ctx);
  vm.runInContext(read(rel), ctx, { filename: rel, timeout: 2000 });
  return ctx.window;
}
const SITE = runInSandbox('js/site-config.js').SBT_SITE_CONFIG;
if (!SITE) throw new Error('js/site-config.js did not define window.SBT_SITE_CONFIG');
const SEO = SITE.seo || {};
const BRAND = SITE.brand || {};
const STORE = BRAND.name_ar || 'تقنيات الرشاقة والجمال';
const CURRENCY = 'ج.م';
const WA = String(BRAND.whatsapp || '').replace(/\D/g, '');

let BASE = String(process.env.SITE_URL || SEO.siteUrl || '').trim().replace(/\/+$/, '');
if (!BASE) {
  BASE = 'https://example.com';
  warn('seo.siteUrl is EMPTY in js/site-config.js → using https://example.com for canonical/sitemap/schema URLs.');
  warn('Fill seo.siteUrl (or set SITE_URL) before going live, then run the build again.');
  todos.push('js/site-config.js → seo.siteUrl (domain)');
}
const abs = (p) => isRemote(p) ? (p.startsWith('//') ? 'https:' + p : p) : BASE + localPath(p);
const encSeg = (slug) => encodeURIComponent(slug);
const productPath = (p) => `/p/${encSeg(p._slug)}/`;
const categoryPath = (c) => `/c/${encSeg(c._slug)}/`;

// ---------------------------------------------------------------------
// 2) catalog
// ---------------------------------------------------------------------
async function loadFromSupabase(url, key) {
  const get = async (q) => {
    const r = await fetch(`${url}/rest/v1/${q}`, { headers: { apikey: key, Authorization: `Bearer ${key}`, Accept: 'application/json' } });
    if (!r.ok) throw new Error(`${q.split('?')[0]}: HTTP ${r.status} ${await r.text()}`);
    return r.json();
  };
  const tryGet = async (withSlug, noSlug) => { try { return await get(withSlug); } catch (e) {
    if (/slug/i.test(e.message)) { warn('slug column missing in the database (Supabase migration sbt_schema). Falling back to data->>slug.'); return get(noSlug); }
    throw e;
  } };
  const prodRows = await tryGet('products?select=id,slug,data,created_at,updated_at', 'products?select=id,data,created_at,updated_at');
  const catRows = await tryGet('categories?select=id,slug,data,order_index&order=order_index.asc', 'categories?select=id,data,order_index&order=order_index.asc');
  const products = prodRows.map(r => Object.assign({}, r.data || {}, {
    id: r.id, slug: r.slug || (r.data || {}).slug || '',
    created_at: (r.data || {}).created_at || r.created_at,
    updated_at: r.updated_at || (r.data || {}).updated_at
  }));
  const categories = catRows.map(r => Object.assign({}, r.data || {}, { id: r.id, slug: r.slug || (r.data || {}).slug || '' }));
  // the warranty page text the admin saved (لوحة التحكم ← صفحة الضمان والصيانة); optional
  let warranty = null;
  try {
    const rows = await get('settings?id=eq.main&select=data');
    warranty = (rows[0] && rows[0].data && rows[0].data.warranty) || null;
  } catch (e) { warn('settings.warranty not readable (' + e.message.slice(0, 80) + ') — using js/site-config.js'); }
  return { products, categories, warranty, source: 'supabase' };
}
function loadDemo() {
  const w = runInSandbox('js/data-v6.js');
  const clone = (x) => JSON.parse(JSON.stringify(x || []));
  return { products: clone(w.DEFAULT_PRODUCTS), categories: clone(w.DEFAULT_CATEGORIES), source: 'demo catalog (js/data-v6.js)' };
}

const sbUrl = String(process.env.SUPABASE_URL || (SITE.supabase || {}).url || '').trim().replace(/\/+$/, '');
const sbKey = String(process.env.SUPABASE_ANON_KEY || (SITE.supabase || {}).anonKey || '').trim();
const catalog = (sbUrl && sbKey) ? await loadFromSupabase(sbUrl, sbKey) : loadDemo();

// only published/visible products; the in-stock flag is kept for the page + schema
const products = catalog.products.filter(p => p && p.id && p.name && p.active !== false);
const categories = catalog.categories.filter(c => c && c.id && c.name);
uniqueSlugs(categories, 'category');
uniqueSlugs(products, 'product');
const catById = new Map(categories.map(c => [c.id, c]));
for (const p of products) p._cat = catById.get(p.category_id) || null;
log(`source: ${catalog.source} — ${products.length} products, ${categories.length} categories`);

// ---------------------------------------------------------------------
// 3) shared page chrome (navbar + footer copied from index.html)
// ---------------------------------------------------------------------
let INDEX = read('index.html');
function cut(html, startRe, endStr) {
  const m = html.match(startRe);
  if (!m) throw new Error('index.html: could not find ' + startRe);
  const end = html.indexOf(endStr, m.index);
  return html.slice(m.index, end + endStr.length);
}
// links/images in the copied chrome must work from /p/<slug>/ → make them root-relative
function rootRelative(html) {
  return html
    .replace(/(href|src|srcset)="index\.html#?"/g, '$1="/"')
    .replace(/(href)="index\.html#([^"]+)"/g, '$1="/#$2"')
    .replace(/(href|src|srcset)="(?!https?:|\/|#|mailto:|tel:|data:)([^"]+)"/g, '$1="/$2"');
}
const NAVBAR = rootRelative(cut(INDEX, /<nav class="navbar"/, '</nav>'));
const FOOTER = rootRelative(cut(INDEX, /<footer class="footer"/, '</footer>'));

// ---------------------------------------------------------------------
// 4) asset versions (?v=<content hash>) — safe long-term caching
// ---------------------------------------------------------------------
const verCache = new Map();
function assetVersion(rel) {
  if (!verCache.has(rel)) {
    try { verCache.set(rel, crypto.createHash('sha1').update(fs.readFileSync(path.join(ROOT, rel))).digest('hex').slice(0, 10)); }
    catch { verCache.set(rel, null); }
  }
  return verCache.get(rel);
}
function stampAssets(html) {
  return html.replace(/((?:href|src)=")(\/?)((?:css|js)\/[^"?#]+\.(?:css|js))(?:\?v=[^"]*)?"/g, (m, a, slash, rel) => {
    const v = assetVersion(rel);
    return v ? `${a}${slash}${rel}?v=${v}"` : m;
  });
}

// ---------------------------------------------------------------------
// 5) templates
// ---------------------------------------------------------------------
const FA = 'https://cdn.jsdelivr.net/npm/@fortawesome/fontawesome-free@6.5.1/css/all.min.css';
function headCommon({ title, description, canonical, ogType = 'website', image, imageAlt, imageW, imageH, extraMeta = '', jsonLd = [], robots = 'index, follow, max-image-preview:large' }) {
  const img = abs(image || SEO.ogImage || 'assets/og-image.jpg');
  return `
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="generator" content="${GENERATOR}">
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}">
  <meta name="robots" content="${robots}">
  ${canonical ? `<link rel="canonical" href="${esc(canonical)}">
  <link rel="alternate" hreflang="ar-EG" href="${esc(canonical)}">
  <link rel="alternate" hreflang="x-default" href="${esc(canonical)}">` : ''}
  <meta property="og:site_name" content="${esc(STORE)}">
  <meta property="og:locale" content="${esc(SEO.locale || 'ar_EG')}">
  <meta property="og:type" content="${ogType}">
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(description)}">
  ${canonical ? `<meta property="og:url" content="${esc(canonical)}">` : ''}
  <meta property="og:image" content="${esc(img)}">
  ${imageW ? `<meta property="og:image:width" content="${imageW}">\n  <meta property="og:image:height" content="${imageH}">` : ''}
  <meta property="og:image:alt" content="${esc(imageAlt || title)}">
  ${extraMeta}
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${esc(title)}">
  <meta name="twitter:description" content="${esc(description)}">
  <meta name="twitter:image" content="${esc(img)}">
  <meta name="twitter:image:alt" content="${esc(imageAlt || title)}">
  <meta name="theme-color" content="#071226">
  <meta name="color-scheme" content="light">
  <link rel="icon" type="image/png" href="/assets/favicon.png" sizes="512x512">
  <link rel="apple-touch-icon" href="/assets/icon-192.png">
  <link rel="preload" href="/assets/fonts/Cairo-arabic.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="preconnect" href="https://cdn.jsdelivr.net" crossorigin>
  <link rel="preload" href="${FA}" as="style" onload="this.onload=null;this.rel='stylesheet'">
  <noscript><link rel="stylesheet" href="${FA}"></noscript>
  <link rel="stylesheet" href="/css/fonts.css">
  <link rel="stylesheet" href="/css/main.css">
  <link rel="stylesheet" href="/css/enhancements.css">
  <link rel="stylesheet" href="/css/brand-sbt.css">
  <link rel="stylesheet" href="/css/seo-pages.css">
  ${jsonLd.map(ldJson).join('\n  ')}`;
}
function pageShell({ head, body, pageData, scripts = [] }) {
  return stampAssets(`<!DOCTYPE html>
<!-- Generated by scripts/build-seo.mjs — do not edit; run \`npm run build:seo\` -->
<html lang="ar" dir="rtl">
<head>${head}
</head>
<body class="seo-page-body">
<a class="skip-link" href="#main">تخطي للمحتوى</a>
${NAVBAR}
${body}
${FOOTER}
${pageData ? `<script type="application/json" id="sbtPageData">${JSON.stringify(pageData).replace(/</g, '\\u003c')}</script>` : ''}
<script defer src="/js/site-config.js"></script>
<script defer src="/js/nav.js"></script>
<script defer src="/js/product-page.js"></script>${scripts.map(src => `\n<script defer src="${src}"></script>`).join('')}
</body>
</html>
`);
}
const breadcrumbHtml = (items) => `
  <nav class="breadcrumb" aria-label="مسار التنقل">
    <ol>${items.map((it, i) => i === items.length - 1
      ? `<li aria-current="page">${esc(it.name)}</li>`
      : `<li><a href="${esc(it.href)}">${esc(it.name)}</a></li>`).join('')}</ol>
  </nav>`;
const breadcrumbLd = (items) => ({
  '@context': 'https://schema.org', '@type': 'BreadcrumbList',
  itemListElement: items.map((it, i) => ({ '@type': 'ListItem', position: i + 1, name: it.name, item: BASE + it.href }))
});
function availabilityOf(p) {
  if (p.made_to_order) return { schema: 'https://schema.org/PreOrder', text: 'بالحجز — بيتجهز مخصوص ليك', cls: 'mto' };
  return effectiveStock(p) > 0
    ? { schema: 'https://schema.org/InStock', text: 'متوفر في المخزون', cls: 'in' }
    : { schema: 'https://schema.org/OutOfStock', text: 'غير متوفر حالياً', cls: 'out' };
}
// product card (same classes as the live grid in js/app.js)
function cardHtml(p, { headingTag = 'h3', eager = false } = {}) {
  const img = mainProductImage(p), { w, h } = imageSize(img);
  const eff = effectivePrice(p), price = Number(p.price) || 0;
  const av = availabilityOf(p);
  return `
      <article class="product-card${av.cls === 'out' ? ' sold-out' : ''}">
        <a class="seo-card-link" href="${esc(productPath(p))}">
          <div class="product-image-wrap">
            ${img ? `<img src="${esc(isRemote(img) ? img : localPath(img))}" alt="${esc(p.name + (p._cat ? ' — ' + p._cat.name : ''))}" width="${w}" height="${h}" ${eager ? 'decoding="async"' : 'loading="lazy" decoding="async"'}>` : ''}
            ${Number(p.discount_percent) > 0 ? `<div class="product-badges"><span class="product-badge discount">-${Number(p.discount_percent)}%</span></div>` : ''}
          </div>
          <div class="product-body">
            ${p._cat ? `<div class="product-cat">${esc(p._cat.name)}</div>` : ''}
            <${headingTag} class="product-name">${esc(p.name)}</${headingTag}>
            <div class="product-price-row">
              <span class="product-price">${esc(fmtMoney(eff, CURRENCY))}</span>
              ${eff < price ? `<span class="product-price-old">${esc(fmtMoney(price, CURRENCY))}</span>` : ''}
            </div>
          </div>
        </a>
      </article>`;
}
const waLink = (text) => WA ? `https://wa.me/${WA}?text=${encodeURIComponent(text)}` : '#';

// ---------------------------------------------------------------------
// 6) product pages
// ---------------------------------------------------------------------
const returnDays = 7;   // js/store-v7.js → DEFAULT_SETTINGS.shop.return_window_days
function productPage(p) {
  const url = BASE + productPath(p);
  const cat = p._cat;
  const eff = effectivePrice(p), price = Number(p.price) || 0;
  const av = availabilityOf(p);
  const imgs = productImages(p);
  const main = imgs[0] || '';
  const mainDim = imageSize(main);
  const descText = String(p.description || '').trim();
  const description = trimText(descText || `${p.name} من ${STORE} — توصيل لكل محافظات مصر.`);
  const crumbs = [{ name: 'الرئيسية', href: '/' }];
  if (cat) crumbs.push({ name: cat.name, href: categoryPath(cat) });
  crumbs.push({ name: p.name, href: productPath(p) });

  // specs: the product's own fields only (never invented)
  const specs = [];
  if (Array.isArray(p.specs)) p.specs.forEach(s => s && (s.label || s.name) && specs.push([s.label || s.name, s.value]));
  else if (p.specs && typeof p.specs === 'object') Object.entries(p.specs).forEach(([k, v]) => specs.push([k, v]));
  if (cat) specs.push(['القسم', cat.name]);
  specs.push(['كود المنتج', p.sku || p.id]);
  if (p.weight) specs.push(['الوزن', p.weight]);
  if (p.pieces) specs.push(['عدد القطع', p.pieces]);
  // the device's own warranty, else the general duration from the warranty page (never invented)
  const warrantyText = String(p.warranty || '').trim() || WARRANTY.duration;
  if (warrantyText) specs.push(['الضمان', warrantyText]);
  const includes = descText.split('\n').find(l => /^\s*يشمل\s*[:：]/.test(l));
  if (includes) specs.push(['محتويات العلبة', includes.replace(/^\s*يشمل\s*[:：]\s*/, '')]);
  specs.push(['التوفر', av.text]);

  const related = products.filter(x => x !== p && x.category_id && x.category_id === p.category_id).slice(0, 4);
  const hasVariants = Array.isArray(p.variants) && p.variants.length > 0;
  const waText = `السلام عليكم، عايز أطلب:\n${p.name}\nالسعر: ${fmtMoney(eff, CURRENCY)}\n${url}`;

  const productLd = {
    '@context': 'https://schema.org', '@type': 'Product', '@id': url + '#product',
    name: p.name,
    image: imgs.map(abs),
    description: trimText(descText || p.name, 5000),
    sku: String(p.sku || p.id),
    productID: String(p.id),
    brand: { '@type': 'Brand', name: STORE },
    ...(cat ? { category: cat.name } : {}),
    url,
    offers: {
      '@type': 'Offer',
      url,
      priceCurrency: 'EGP',
      price: String(eff),
      availability: av.schema,
      itemCondition: 'https://schema.org/NewCondition',
      seller: { '@type': 'Organization', name: STORE, url: BASE + '/' },
      hasMerchantReturnPolicy: {
        '@type': 'MerchantReturnPolicy',
        applicableCountry: 'EG',
        returnPolicyCategory: 'https://schema.org/MerchantReturnFiniteReturnWindow',
        merchantReturnDays: returnDays
      }
    }
  };

  const body = `
<main id="main" class="seo-page container">
  ${breadcrumbHtml(crumbs)}
  <article class="pp" data-product-id="${esc(p.id)}">
    <div class="pp-gallery">
      <figure class="pp-main">
        ${main ? `<img id="ppMainImg" src="${esc(isRemote(main) ? main : localPath(main))}" alt="${esc(p.name + (cat ? ' — ' + cat.name : ''))}" width="${mainDim.w}" height="${mainDim.h}" fetchpriority="high" decoding="async">` : ''}
      </figure>
      ${imgs.length > 1 ? `<div class="pp-thumbs">${imgs.map((u, i) => {
        const d = imageSize(u);
        return `<button type="button" class="pp-thumb${i === 0 ? ' is-active' : ''}" data-src="${esc(isRemote(u) ? u : localPath(u))}" aria-label="عرض الصورة ${i + 1}"><img src="${esc(isRemote(u) ? u : localPath(u))}" alt="${esc(p.name)} — صورة ${i + 1}" width="${d.w}" height="${d.h}" loading="lazy" decoding="async"></button>`;
      }).join('')}</div>` : ''}
    </div>

    <div class="pp-info">
      ${cat ? `<a class="pp-cat" href="${esc(categoryPath(cat))}">${esc(cat.name)}</a>` : ''}
      <h1 class="pp-title">${esc(p.name)}</h1>
      <div class="pp-price-row">
        <span class="pp-price" data-live="price">${esc(fmtMoney(eff, CURRENCY))}</span>
        <del class="pp-old" data-live="old"${eff < price ? '' : ' hidden'}>${esc(fmtMoney(price, CURRENCY))}</del>
        <span class="pp-off" data-live="off"${Number(p.discount_percent) > 0 ? '' : ' hidden'}>خصم ${Number(p.discount_percent) || 0}%</span>
      </div>
      <p class="pp-stock is-${av.cls}" data-live="stock">${esc(av.text)}</p>

      ${hasVariants ? `
      <div class="pp-variants" role="radiogroup" aria-label="اختار اللون">
        <span class="pp-label">اللون:</span>
        ${p.variants.map((v, i) => `<label class="pp-variant"><input type="radio" name="ppVariant" value="${esc(v.name)}"${i === (Number(p.main_variant_index) || 0) ? ' checked' : ''}><span class="pp-swatch" style="background:${esc(v.color_hex || '#ccc')}"></span>${esc(v.name)}</label>`).join('')}
      </div>` : ''}

      <div class="pp-buy">
        <div class="pp-qty" aria-label="الكمية">
          <button type="button" class="pp-qty-btn" data-qty="1" aria-label="زوّد الكمية">+</button>
          <input type="number" id="ppQty" value="1" min="1" max="99" inputmode="numeric" aria-label="الكمية">
          <button type="button" class="pp-qty-btn" data-qty="-1" aria-label="قلّل الكمية">−</button>
        </div>
        <button type="button" class="btn btn-primary pp-add" id="ppAddToCart"${av.cls === 'out' ? ' disabled' : ''}>
          <i class="fas fa-cart-plus" aria-hidden="true"></i> ${av.cls === 'out' ? 'غير متوفر' : (p.made_to_order ? 'احجز وأضف للسلة' : 'أضف للسلة')}
        </button>
        <a class="btn pp-wa" href="${esc(waLink(waText))}" target="_blank" rel="noopener">
          <i class="fab fa-whatsapp" aria-hidden="true"></i> اطلب على واتساب
        </a>
      </div>
      <p class="pp-cart-note" id="ppCartNote" role="status" aria-live="polite" hidden></p>
      <noscript><p class="pp-cart-note">لإضافة الجهاز للسلة فعّل JavaScript، أو اطلبه مباشرة على واتساب.</p></noscript>

      <ul class="pp-perks">
        <li><i class="fas fa-truck-fast" aria-hidden="true"></i> توصيل لكل محافظات مصر</li>
        <li><i class="fas fa-money-bill-wave" aria-hidden="true"></i> دفع عند الاستلام متاح</li>
        <li><i class="fas fa-rotate-left" aria-hidden="true"></i> استرجاع خلال ${returnDays} أيام من الاستلام</li>
        <li><i class="fas fa-headset" aria-hidden="true"></i> استشارة مجانية قبل الشراء</li>
      </ul>
    </div>
  </article>

  <section class="pp-section" aria-labelledby="ppDescTitle">
    <h2 id="ppDescTitle">وصف الجهاز</h2>
    <div class="pp-desc">${descText ? descText.split(/\n+/).map(l => `<p>${esc(l)}</p>`).join('') : `<p>${esc(p.name)}</p>`}</div>
  </section>

  <section class="pp-section" aria-labelledby="ppSpecsTitle">
    <h2 id="ppSpecsTitle">المواصفات</h2>
    <table class="pp-specs"><tbody>
      ${specs.map(([k, v]) => `<tr><th scope="row">${esc(k)}</th><td${k === 'التوفر' ? ' data-live="stock-cell"' : ''}>${esc(v)}</td></tr>`).join('\n      ')}
    </tbody></table>
    <p class="pp-warranty-link"><a href="/warranty">الضمان بيغطي إيه وإزاي تطلب صيانة</a></p>
  </section>

  ${related.length ? `
  <section class="pp-section" aria-labelledby="ppRelatedTitle">
    <h2 id="ppRelatedTitle">أجهزة تانية من ${esc(cat ? cat.name : 'نفس القسم')}</h2>
    <div class="products-grid seo-grid">${related.map(r => cardHtml(r)).join('')}
    </div>
  </section>` : ''}
</main>`;

  const pageData = {
    type: 'product',
    product: {
      id: p.id, name: p.name, price, discount_percent: Number(p.discount_percent) || 0,
      stock: p.stock == null ? null : Number(p.stock), made_to_order: !!p.made_to_order,
      variants: hasVariants ? p.variants.map(v => ({ name: v.name, stock: v.stock == null ? null : Number(v.stock), image_url: v.image_url || '' })) : [],
      main_variant_index: Number(p.main_variant_index) || 0,
      image: main
    },
    currency: CURRENCY
  };
  // social networks don't accept SVG previews → fall back to the store's OG image
  const ogImg = main && !/\.svg(\?|$)/i.test(main) ? main : null;
  const head = headCommon({
    title: `${p.name} | ${STORE}`, description, canonical: url, ogType: 'product',
    image: ogImg || SEO.ogImage, imageAlt: ogImg ? p.name : (SEO.ogImageAlt || STORE),
    imageW: ogImg && !isRemote(ogImg) ? mainDim.w : (ogImg ? null : imageSize(SEO.ogImage).w),
    imageH: ogImg ? mainDim.h : imageSize(SEO.ogImage).h,
    extraMeta: `<meta property="product:price:amount" content="${eff}">\n  <meta property="product:price:currency" content="EGP">`,
    jsonLd: [productLd, breadcrumbLd(crumbs)]
  });
  return pageShell({ head, body, pageData });
}

// ---------------------------------------------------------------------
// 7) category pages
// ---------------------------------------------------------------------
function categoryIntro(c) {
  if (c.intro && String(c.intro).trim()) return String(c.intro).trim();
  todos.push(`category "${c.name}" → intro text (shown on /c/${c._slug}/) — add «intro» in the admin/category data`);
  return `تصفح ${c.name} من ${STORE}: مواصفات وأسعار كل جهاز، مع توصيل لكل محافظات مصر واستشارة مجانية قبل الشراء.`;
}
function categoryPage(c) {
  const url = BASE + categoryPath(c);
  const list = products.filter(p => p.category_id === c.id);
  const intro = categoryIntro(c);
  const crumbs = [{ name: 'الرئيسية', href: '/' }, { name: c.name, href: categoryPath(c) }];
  const itemList = {
    '@context': 'https://schema.org', '@type': 'ItemList', name: c.name, url,
    numberOfItems: list.length,
    itemListElement: list.map((p, i) => ({ '@type': 'ListItem', position: i + 1, url: BASE + productPath(p), name: p.name }))
  };
  const others = categories.filter(x => x !== c);
  const body = `
<main id="main" class="seo-page container">
  ${breadcrumbHtml(crumbs)}
  <header class="cp-head">
    <h1 class="cp-title">${esc(c.name)}</h1>
    <p class="cp-intro">${esc(intro)}</p>
    <p class="cp-count">${list.length ? `${list.length.toLocaleString('ar-EG')} جهاز في القسم ده` : 'الأجهزة هتنزل في القسم ده قريب.'}</p>
  </header>
  ${list.length ? `<div class="products-grid seo-grid">${list.map((p, i) => cardHtml(p, { headingTag: 'h2', eager: i < 2 })).join('')}
  </div>` : `<p class="cp-empty"><a class="btn btn-primary" href="/#shopSection">شوف كل الأجهزة</a></p>`}
  ${others.length ? `
  <nav class="cp-others" aria-label="أقسام تانية">
    <h2>أقسام تانية</h2>
    <div class="cat-chips">${others.map(o => `<a class="cat-chip" href="${esc(categoryPath(o))}">${esc(o.name)}</a>`).join('')}</div>
  </nav>` : ''}
</main>`;
  const head = headCommon({
    title: `${c.name} | ${STORE}`,
    description: trimText(intro),
    canonical: url,
    robots: list.length ? 'index, follow, max-image-preview:large' : 'noindex, follow',
    image: [c.image, list[0] && mainProductImage(list[0])].find(u => u && !/\.svg(\?|$)/i.test(u)) || SEO.ogImage,
    imageAlt: c.name,
    jsonLd: [itemList, breadcrumbLd(crumbs)]
  });
  return { html: pageShell({ head, body, pageData: { type: 'category' } }), indexable: list.length > 0 };
}

// ---------------------------------------------------------------------
// 8) homepage blocks
// ---------------------------------------------------------------------
function homeHead() {
  const url = BASE + '/';
  const title = SEO.defaultTitle || STORE;
  const description = SEO.defaultDescription || '';
  const og = SEO.ogImage || 'assets/og-image.jpg';
  const ogDim = imageSize(og);
  const socials = Object.values(BRAND.socials || {}).filter(Boolean);
  const sameAs = [...new Set([...socials, ...((SEO.organization || {}).sameAs || [])].filter(Boolean))];
  if (!sameAs.length) todos.push('js/site-config.js → brand.socials / seo.organization.sameAs (official social profile links)');
  const address = (SEO.organization || {}).address;
  if (!address) todos.push('js/site-config.js → seo.organization.address (shop/office address, if any)');
  const phone = WA ? '+' + WA : undefined;
  const org = {
    '@type': ['Organization', 'OnlineStore'], '@id': url + '#organization',
    name: STORE, alternateName: BRAND.name_en || BRAND.short_name || undefined, url,
    logo: { '@type': 'ImageObject', url: abs(BRAND.logo || 'assets/logo.png') },
    image: abs(og),
    description,
    telephone: phone,
    ...(BRAND.email ? { email: BRAND.email } : {}),
    contactPoint: [{
      '@type': 'ContactPoint', contactType: 'customer service', telephone: phone,
      ...(WA ? { url: `https://wa.me/${WA}` } : {}),
      areaServed: 'EG', availableLanguage: ['ar']
    }],
    areaServed: { '@type': 'Country', name: 'Egypt' },
    ...(address ? { address: Object.assign({ '@type': 'PostalAddress' }, address) } : {}),
    ...(sameAs.length ? { sameAs } : {})
  };
  const site = { '@type': 'WebSite', '@id': url + '#website', name: STORE, url, inLanguage: 'ar-EG', publisher: { '@id': url + '#organization' } };
  const faq = {
    '@context': 'https://schema.org', '@type': 'FAQPage',
    mainEntity: (SEO.faq || []).map(f => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } }))
  };
  return `
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}">
  <link rel="canonical" href="${esc(url)}">
  <link rel="alternate" hreflang="ar-EG" href="${esc(url)}">
  <link rel="alternate" hreflang="x-default" href="${esc(url)}">
  <meta property="og:site_name" content="${esc(STORE)}">
  <meta property="og:locale" content="${esc(SEO.locale || 'ar_EG')}">
  <meta property="og:type" content="website">
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(description)}">
  <meta property="og:url" content="${esc(url)}">
  <meta property="og:image" content="${esc(abs(og))}">
  <meta property="og:image:type" content="image/jpeg">
  <meta property="og:image:width" content="${ogDim.w}">
  <meta property="og:image:height" content="${ogDim.h}">
  <meta property="og:image:alt" content="${esc(SEO.ogImageAlt || STORE)}">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${esc(title)}">
  <meta name="twitter:description" content="${esc(description)}">
  <meta name="twitter:image" content="${esc(abs(og))}">
  <meta name="twitter:image:alt" content="${esc(SEO.ogImageAlt || STORE)}">
  ${ldJson({ '@context': 'https://schema.org', '@graph': [org, site] })}
  ${(SEO.faq || []).length ? ldJson(faq) : ''}
  `;
}
function homeProducts() {
  return `
    <div id="seoCatalog" class="seo-catalog">
      ${categories.length ? `<nav class="cat-chips seo-cat-links" aria-label="أقسام المتجر">${categories.map(c => `<a class="cat-chip" href="${esc(categoryPath(c))}">${esc(c.name)}</a>`).join('')}</nav>` : ''}
      <div class="products-grid">${products.map(p => cardHtml(p)).join('')}
      </div>
      <p class="seo-catalog-note">${products.length.toLocaleString('ar-EG')} جهاز — اضغط على أي جهاز لتفاصيله وسعره.</p>
    </div>
    `;
}
function homeFaq() {
  const faq = SEO.faq || [];
  if (!faq.length) return '\n';
  return `
<section class="section sbt-faq" id="faqSection" aria-labelledby="faqTitle">
  <div class="container">
    <div class="section-head reveal">
      <span class="eyebrow">أسئلة شائعة</span>
      <h2 id="faqTitle">إجابات <span class="grad">أسئلتك</span></h2>
      <p>كل اللي محتاج تعرفه عن التوصيل والدفع والضمان والاسترجاع قبل ما تطلب.</p>
    </div>
    <div class="sbt-faq-list">
      ${faq.map((f, i) => `<details class="sbt-faq-item"${i === 0 ? ' open' : ''}>
        <summary><h3 class="sbt-faq-q">${esc(f.q)}</h3></summary>
        <div class="sbt-faq-a"><p>${esc(f.a)}</p></div>
      </details>`).join('\n      ')}
    </div>
  </div>
</section>
`;
}
function replaceBlock(html, name, content) {
  const re = new RegExp(`(<!-- SEO:${name}:START[\\s\\S]*?-->)[\\s\\S]*?(\\s*<!-- SEO:${name}:END -->)`);
  if (!re.test(html)) throw new Error(`index.html: markers SEO:${name}:START / END not found`);
  return html.replace(re, (m, a, b) => a + content.replace(/\s+$/, '') + b);
}

// ---------------------------------------------------------------------
// 8b) /warranty — الضمان والصيانة (text: settings.warranty → js/site-config.js)
// ---------------------------------------------------------------------
const WARRANTY_DURATION_FALLBACK = 'مدة الضمان مكتوبة في صفحة كل جهاز وعلى الفاتورة.';
function warrantyContent(saved) {
  const d = SITE.warranty || {};
  const s = saved && typeof saved === 'object' ? saved : {};
  const arr = (v, fb) => Array.isArray(v) ? v.map(x => String(x == null ? '' : x).trim()).filter(Boolean) : fb;
  const str = (v, fb) => typeof v === 'string' ? v.trim() : fb;
  return {
    duration: str(s.duration, String(d.duration || '').trim()),
    covered: arr(s.covered, arr(d.covered, [])),
    not_covered: arr(s.not_covered, arr(d.not_covered, [])),
    steps: arr(s.steps, arr(d.steps, [])),
    note: str(s.note, String(d.note || '').trim()),
    updated_at: typeof s.updated_at === 'string' ? s.updated_at : ''
  };
}
const WARRANTY = warrantyContent(catalog.warranty);
function pageWarranty() {
  const w = WARRANTY;
  const crumbs = [{ name: 'الرئيسية', href: '/' }, { name: 'الضمان والصيانة', href: '/warranty' }];
  const head = headCommon({
    title: `الضمان والصيانة | ${STORE}`,
    description: trimText(`ضمان أجهزة ${STORE}${w.duration ? ': ' + w.duration : ''}. اعرف الضمان بيغطي إيه ومش بيغطي إيه، واطلب صيانة أونلاين أو على واتساب.`),
    canonical: BASE + '/warranty',
    jsonLd: [breadcrumbLd(crumbs)]
  });
  const li = (items) => items.map(t => `<li>${esc(t)}</li>`).join('');
  const body = `
<main id="main" class="seo-page container wr-page">
  ${breadcrumbHtml(crumbs)}
  <header class="wr-hero">
    <span class="eyebrow">خدمة ما بعد البيع</span>
    <h1 class="wr-title">الضمان والصيانة</h1>
    <p class="wr-lead">كل جهاز من ${esc(STORE)} عليه ضمان. هنا هتعرف مدته، والضمان بيغطي إيه ومش بيغطي إيه، وإزاي تطلب صيانة لو حصلت مشكلة.</p>
    <div class="wr-duration">
      <i class="fas fa-shield-halved" aria-hidden="true"></i>
      <div><span>مدة الضمان</span><strong id="wrDuration">${esc(w.duration || WARRANTY_DURATION_FALLBACK)}</strong></div>
    </div>
  </header>
  <div class="wr-grid">
    <section class="wr-card wr-yes" id="wrCoveredCard" aria-labelledby="wrYesTitle"${w.covered.length ? '' : ' hidden'}>
      <h2 id="wrYesTitle"><i class="fas fa-circle-check" aria-hidden="true"></i> الضمان بيغطي</h2>
      <ul id="wrCovered">${li(w.covered)}</ul>
    </section>
    <section class="wr-card wr-no" id="wrNotCoveredCard" aria-labelledby="wrNoTitle"${w.not_covered.length ? '' : ' hidden'}>
      <h2 id="wrNoTitle"><i class="fas fa-circle-xmark" aria-hidden="true"></i> الضمان مش بيغطي</h2>
      <ul id="wrNotCovered">${li(w.not_covered)}</ul>
    </section>
  </div>
  <section class="wr-steps-sec" id="wrStepsCard" aria-labelledby="wrStepsTitle"${w.steps.length ? '' : ' hidden'}>
    <h2 id="wrStepsTitle">إزاي تطلب صيانة؟</h2>
    <ol class="wr-steps" id="wrSteps">${li(w.steps)}</ol>
  </section>
  <p class="wr-note" id="wrNote"${w.note ? '' : ' hidden'}><i class="fas fa-circle-info" aria-hidden="true"></i> <span>${esc(w.note)}</span></p>

  <section class="wr-form-sec" id="maintenance" aria-labelledby="wrFormTitle">
    <h2 id="wrFormTitle">اطلب صيانة</h2>
    <p class="wr-form-intro">املا البيانات دي، وفريقنا هيكلمك على رقمك.</p>
    <form id="wrForm" class="wr-form" novalidate>
      <div class="wr-row">
        <label class="wr-field"><span>الاسم <b aria-hidden="true">*</b></span>
          <input id="wrName" name="name" class="form-input" autocomplete="name" minlength="2" maxlength="120" required></label>
        <label class="wr-field"><span>رقم الموبايل <b aria-hidden="true">*</b></span>
          <input id="wrPhone" name="phone" class="form-input" type="tel" inputmode="tel" autocomplete="tel" maxlength="16" placeholder="01XXXXXXXXX" dir="ltr" required></label>
      </div>
      <div class="wr-row">
        <label class="wr-field"><span>رقم الطلب <small>(لو معاك)</small></span>
          <input id="wrOrder" name="order_number" class="form-input" maxlength="40" dir="ltr" autocomplete="off"></label>
        <label class="wr-field"><span>الجهاز</span>
          <input id="wrDevice" name="device" class="form-input" maxlength="200" list="wrDevices" autocomplete="off" placeholder="اسم الجهاز"></label>
      </div>
      <datalist id="wrDevices">${products.map(p => `<option value="${esc(p.name)}"></option>`).join('')}</datalist>
      <label class="wr-field"><span>المشكلة <b aria-hidden="true">*</b></span>
        <textarea id="wrProblem" name="problem" class="form-textarea" rows="5" minlength="5" maxlength="2000" required placeholder="اشرح اللي بيحصل: بدأ إمتى، وبيحصل إمتى بالظبط"></textarea></label>
      <div class="wr-hp" aria-hidden="true"><label>سيب الخانة دي فاضية <input type="text" name="website" id="wrWebsite" tabindex="-1" autocomplete="off"></label></div>
      <p class="wr-privacy"><i class="fas fa-lock" aria-hidden="true"></i> بنستخدم بياناتك بس علشان نتابع معاك طلب الصيانة.</p>
      <div class="wr-actions">
        <button type="submit" class="btn btn-primary" id="wrSubmit"><i class="fas fa-paper-plane" aria-hidden="true"></i> ابعت طلب الصيانة</button>
        <a class="btn pp-wa" id="wrWa" href="${esc(waLink('السلام عليكم، محتاج صيانة لجهاز'))}" target="_blank" rel="noopener"><i class="fab fa-whatsapp" aria-hidden="true"></i> أو كلّمنا واتساب</a>
      </div>
      <div class="wr-status" id="wrStatus" role="status" aria-live="polite" hidden></div>
    </form>
  </section>
</main>`;
  return pageShell({ head, body, pageData: { type: 'warranty', durationFallback: WARRANTY_DURATION_FALLBACK }, scripts: ['/js/warranty.js'] });
}

// ---------------------------------------------------------------------
// 9) 404, sitemap, robots
// ---------------------------------------------------------------------
function page404() {
  const head = headCommon({
    title: `الصفحة مش موجودة | ${STORE}`,
    description: 'الصفحة اللي بتدور عليها مش موجودة أو اتنقلت.',
    canonical: null, robots: 'noindex, follow'
  });
  const body = `
<main id="main" class="seo-page container nf">
  <p class="nf-code" aria-hidden="true">404</p>
  <h1 class="nf-title">الصفحة دي مش موجودة</h1>
  <p class="nf-text">ممكن يكون الرابط اتغيّر أو الجهاز اتشال من المتجر. جرّب ترجع للرئيسية أو تختار قسم من دول:</p>
  <div class="nf-actions">
    <a class="btn btn-primary" href="/">الرئيسية</a>
    <a class="btn btn-secondary" href="/#shopSection">كل الأجهزة</a>
    <a class="btn pp-wa" href="${esc(waLink('السلام عليكم، محتاج مساعدة في اختيار جهاز'))}" target="_blank" rel="noopener"><i class="fab fa-whatsapp" aria-hidden="true"></i> كلمنا واتساب</a>
  </div>
  ${categories.length ? `<div class="cat-chips nf-cats">${categories.map(c => `<a class="cat-chip" href="${esc(categoryPath(c))}">${esc(c.name)}</a>`).join('')}</div>` : ''}
</main>`;
  return pageShell({ head, body, pageData: { type: '404' } });
}
const isoDate = (d) => { const t = Date.parse(d || ''); return isNaN(t) ? BUILD_TIME : new Date(t).toISOString(); };
function sitemap(indexableCats) {
  const maxDate = (list) => list.reduce((m, p) => { const d = isoDate(p.updated_at || p.created_at); return d > m ? d : m; }, '');
  const urls = [];
  // stable dates (newest catalog change) keep the build idempotent
  urls.push({ loc: BASE + '/', lastmod: maxDate(products) || BUILD_TIME });
  for (const c of indexableCats) urls.push({ loc: BASE + categoryPath(c), lastmod: maxDate(products.filter(p => p.category_id === c.id)) || BUILD_TIME });
  for (const p of products) {
    urls.push({ loc: BASE + productPath(p), lastmod: isoDate(p.updated_at || p.created_at), images: productImages(p).map(abs) });
  }
  urls.push({ loc: BASE + '/warranty', lastmod: WARRANTY.updated_at && !isNaN(Date.parse(WARRANTY.updated_at)) ? new Date(WARRANTY.updated_at).toISOString() : '' });
  return `<?xml version="1.0" encoding="UTF-8"?>
<!-- Generated by scripts/build-seo.mjs — do not edit -->
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
${urls.map(u => `  <url>
    <loc>${escXml(u.loc)}</loc>${u.lastmod ? `
    <lastmod>${u.lastmod}</lastmod>` : ''}${(u.images || []).map(i => `
    <image:image><image:loc>${escXml(i)}</image:loc></image:image>`).join('')}
  </url>`).join('\n')}
</urlset>
`;
}
function robots() {
  return `# تقنيات الرشاقة والجمال — generated by scripts/build-seo.mjs
User-agent: *
Allow: /
Disallow: /admin.html
Disallow: /admin
Disallow: /admin-login.html
Disallow: /admin-login
Disallow: /diagnose.html
Disallow: /diagnose
Disallow: /customer-confirm.html
Disallow: /customer-confirm
Disallow: /track.html
Disallow: /track

Sitemap: ${BASE}/sitemap.xml
`;
}

// ---------------------------------------------------------------------
// 10) write everything
// ---------------------------------------------------------------------
const written = { products: 0, categories: 0, changed: 0 };
const keep = { p: new Set(), c: new Set() };

for (const p of products) {
  keep.p.add(p._slug);
  if (writeIfChanged(`p/${p._slug}/index.html`, productPage(p))) written.changed++;
  written.products++;
}
const indexableCats = [];
for (const c of categories) {
  keep.c.add(c._slug);
  const { html, indexable } = categoryPage(c);
  if (indexable) indexableCats.push(c);
  if (writeIfChanged(`c/${c._slug}/index.html`, html)) written.changed++;
  written.categories++;
}
// remove pages of products/categories that no longer exist (only folders we generated)
let removed = 0;
for (const dir of ['p', 'c']) {
  const base = path.join(ROOT, dir);
  if (!fs.existsSync(base)) continue;
  for (const name of fs.readdirSync(base)) {
    if (keep[dir].has(name)) continue;
    const f = path.join(base, name, 'index.html');
    const ours = fs.existsSync(f) && fs.readFileSync(f, 'utf8').includes(`content="${GENERATOR}"`);
    if (ours) { fs.rmSync(path.join(base, name), { recursive: true, force: true }); removed++; log(`removed stale page /${dir}/${name}/`); }
  }
}

INDEX = replaceBlock(INDEX, 'HEAD', homeHead());
INDEX = replaceBlock(INDEX, 'PRODUCTS', homeProducts());
INDEX = replaceBlock(INDEX, 'FAQ', homeFaq());
INDEX = INDEX.replace(/(<h1 class="sbt-hero-h1"[^>]*>)[\s\S]*?(<\/h1>)/, `$1${esc(SEO.homeH1 || 'أجهزة تنحيف وتجميل وعلاج طبيعي للعيادات والبيت في مصر')}$2`);
if (writeIfChanged('index.html', stampAssets(INDEX))) written.changed++;
if (writeIfChanged('404.html', page404())) written.changed++;
if (writeIfChanged('warranty.html', pageWarranty())) written.changed++;
if (writeIfChanged('sitemap.xml', sitemap(indexableCats))) written.changed++;
if (writeIfChanged('robots.txt', robots())) written.changed++;

// version stamps for the other root pages (admin, track, …)
for (const f of fs.readdirSync(ROOT).filter(f => f.endsWith('.html') && !['index.html', '404.html', 'warranty.html'].includes(f))) {
  if (writeIfChanged(f, stampAssets(read(f)))) written.changed++;
}

log(`pages: ${written.products} products, ${written.categories} categories (+ home, 404) — ${written.changed} file(s) changed, ${removed} stale removed`);
log(`sitemap: ${2 + indexableCats.length + products.length} URLs — base ${BASE}`);
if (todos.length) {
  warn('client TODOs:');
  [...new Set(todos)].forEach(t => console.warn('   • ' + t));
}
