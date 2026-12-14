#!/usr/bin/env node
/* Local preview server — behaves like Firebase Hosting with firebase.json
   (cleanUrls, /dir/ → dir/index.html, 404.html). No dependencies.
   npm run serve            → http://localhost:8080
   PORT=5000 npm run serve  → another port */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.PORT) || 8080;
const HOST = process.env.HOST || '127.0.0.1';
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.xml': 'application/xml; charset=utf-8', '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
  '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json'
};
const BLOCKED = /^\/(node_modules|scripts|supabase|design-reference|\.github|\.git)(\/|$)|\/\.|\.md$|^\/package(-lock)?\.json$|^\/firebase\.json$/;

function file(p) { try { return fs.statSync(p).isFile() ? p : null; } catch { return null; } }
function send(res, status, p, extra = {}) {
  res.writeHead(status, { 'Content-Type': TYPES[path.extname(p).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-cache', ...extra });
  fs.createReadStream(p).pipe(res);
}

http.createServer((req, res) => {
  let url;
  try { url = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400).end(); return; }
  const target = path.normalize(path.join(ROOT, url));
  if (!target.startsWith(ROOT) || BLOCKED.test(url)) return send(res, 404, path.join(ROOT, '404.html'));

  // cleanUrls: /page.html → /page
  if (url.endsWith('.html') && url !== '/404.html') {
    const clean = url === '/index.html' ? '/' : url.replace(/(\/index)?\.html$/, '') || '/';
    const q = req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '';
    res.writeHead(301, { Location: clean + q }).end();
    return;
  }
  let hit = file(target);
  if (!hit && fs.existsSync(target) && fs.statSync(target).isDirectory()) {
    if (!url.endsWith('/')) { res.writeHead(301, { Location: url + '/' }).end(); return; }
    hit = file(path.join(target, 'index.html'));
  }
  if (!hit) hit = file(target + '.html');
  if (hit) return send(res, 200, hit);
  const nf = file(path.join(ROOT, '404.html'));
  if (nf) return send(res, 404, nf);
  res.writeHead(404).end('Not found');
}).listen(PORT, HOST, () => console.log(`SBT store → http://${HOST === '127.0.0.1' ? 'localhost' : HOST}:${PORT}/`));
