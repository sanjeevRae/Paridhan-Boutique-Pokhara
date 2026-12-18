// Mirror all public FR routes of https://www.rouje.com/ (Shopify) for a
// LOCAL PRIVATE design-study clone. Resumable: existing raw files are skipped.
// Usage: node scripts/mirror.mjs
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';

const ROOT = path.resolve(import.meta.dirname, '..');
const RAW = path.join(ROOT, 'audit', 'raw');
fs.mkdirSync(RAW, { recursive: true });
const BASE = 'https://www.rouje.com';
const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const HEADERS = { 'user-agent': UA, 'accept-language': 'fr-FR,fr;q=0.9', accept: 'text/html,application/xhtml+xml' };
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const sleep = ms => new Promise(r => setTimeout(r, ms));

export const fileFor = route => crypto.createHash('sha1').update(route).digest('hex').slice(0, 16) + '.html.gz';

async function fetchText(url, tries = 3) {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { headers: HEADERS, redirect: 'follow' });
      const buf = Buffer.from(await r.arrayBuffer());
      if (r.status === 429 || r.status >= 500) { log('retry', r.status, url); await sleep(4000 * (i + 1)); continue; }
      return { status: r.status, finalUrl: r.url, body: buf };
    } catch (e) { log('err', url, e.message); await sleep(3000 * (i + 1)); }
  }
  return null;
}

async function sitemapRoutes() {
  const idx = await fetchText(BASE + '/sitemap.xml');
  const subs = [...idx.body.toString().matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1].replace(/&amp;/g, '&'))
    // FR (root locale) only: skip /en/, /de/ ... locale-prefixed sitemaps
    .filter(u => new URL(u).pathname.split('/')[1].startsWith('sitemap_') && !u.includes('agentic'));
  const routes = new Map(); // route -> type
  for (const sub of subs) {
    const r = await fetchText(sub);
    const type = /products/.test(sub) ? 'product' : /collections/.test(sub) ? 'collection'
      : /pages/.test(sub) ? 'page' : /blogs/.test(sub) ? 'blog' : 'article';
    for (const m of r.body.toString().matchAll(/<loc>([^<]+)<\/loc>/g)) {
      const u = new URL(m[1].replace(/&amp;/g, '&'));
      routes.set(u.pathname, type);
    }
    log('sitemap', sub.split('/').pop(), 'total so far', routes.size);
  }
  return routes;
}

const EXTRAS = [
  ['/', 'home'], ['/collections/all', 'collection'], ['/collections', 'collection-list'],
  ['/cart', 'cart'], ['/search', 'search'], ['/search?q=robe', 'search'],
  ['/account/login', 'account'], ['/account/register', 'account'],
  ['/policies/privacy-policy', 'policy'], ['/policies/terms-of-service', 'policy'],
  ['/policies/refund-policy', 'policy'], ['/policies/shipping-policy', 'policy'],
  ['/cette-page-nexiste-pas-404', '404'],
];

const manifestPath = path.join(ROOT, 'audit', 'manifest.json');
const manifest = fs.existsSync(manifestPath) ? JSON.parse(fs.readFileSync(manifestPath, 'utf8')) : {};
const saveManifest = () => fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 1));

async function mirrorRoutes(routes, label) {
  const todo = [...routes.entries()].filter(([route]) => {
    const f = path.join(RAW, fileFor(route));
    return !(fs.existsSync(f) && manifest[route]?.status);
  });
  log(label, 'routes', routes.size, 'to fetch', todo.length);
  let done = 0, failed = 0, idx = 0;
  async function worker() {
    while (idx < todo.length) {
      const [route, type] = todo[idx++];
      const r = await fetchText(BASE + route);
      if (!r) { failed++; manifest[route] = { type, status: 0, error: 'fetch failed' }; continue; }
      fs.writeFileSync(path.join(RAW, fileFor(route)), zlib.gzipSync(r.body, { level: 6 }));
      const finalPath = new URL(r.finalUrl).pathname + new URL(r.finalUrl).search;
      manifest[route] = { type, status: r.status, bytes: r.body.length, file: fileFor(route),
        ...(finalPath !== route ? { finalPath } : {}) };
      done++;
      if (done % 50 === 0) { log(label, done, '/', todo.length, 'failed', failed); saveManifest(); }
      await sleep(120);
    }
  }
  await Promise.all(Array.from({ length: 6 }, worker));
  saveManifest();
  log(label, 'done', done, 'failed', failed);
}

const routes = await sitemapRoutes();
for (const [r, t] of EXTRAS) if (!routes.has(r)) routes.set(r, t);
await mirrorRoutes(routes, 'main');

// Second pass: pagination pages linked from collections/blogs/search (?page=N)
const pageRoutes = new Map();
for (const [route, meta] of Object.entries(manifest)) {
  if (!meta.file || meta.status !== 200) continue;
  const html = zlib.gunzipSync(fs.readFileSync(path.join(RAW, meta.file))).toString();
  for (const m of html.matchAll(/href="(\/(?:collections|blogs|search)[^"]*?[?&]page=(\d+)[^"]*)"/g)) {
    const u = m[1].replace(/&amp;/g, '&');
    const [p, q] = u.split('?');
    const params = new URLSearchParams(q);
    if ([...params.keys()].some(k => k !== 'page' && k !== 'q')) continue;
    const clean = p + '?page=' + params.get('page');
    if (!manifest[clean]) pageRoutes.set(clean, 'pagination');
  }
}
log('pagination routes discovered', pageRoutes.size);
await mirrorRoutes(pageRoutes, 'pagination');

// Third pass: pagination-of-pagination (page 3+ links appear on page 2 etc.)
const more = new Map();
for (const [route, meta] of Object.entries(manifest)) {
  if (!meta.file || meta.status !== 200 || meta.type !== 'pagination') continue;
  const html = zlib.gunzipSync(fs.readFileSync(path.join(RAW, meta.file))).toString();
  for (const m of html.matchAll(/href="(\/(?:collections|blogs)[^"]*?[?&]page=(\d+)[^"]*)"/g)) {
    const [p, q] = m[1].replace(/&amp;/g, '&').split('?');
    const params = new URLSearchParams(q);
    if ([...params.keys()].some(k => k !== 'page')) continue;
    const clean = p + '?page=' + params.get('page');
    if (!manifest[clean]) more.set(clean, 'pagination');
  }
}
log('pagination pass3', more.size);
if (more.size) await mirrorRoutes(more, 'pagination3');

const byType = {}, byStatus = {};
for (const m of Object.values(manifest)) {
  byType[m.type] = (byType[m.type] || 0) + 1;
  byStatus[m.status] = (byStatus[m.status] || 0) + 1;
}
log('TOTAL', Object.keys(manifest).length, byType, byStatus);
fs.writeFileSync(path.join(ROOT, 'audit', 'route-inventory.json'),
  JSON.stringify({ total: Object.keys(manifest).length, byType, byStatus }, null, 1));
