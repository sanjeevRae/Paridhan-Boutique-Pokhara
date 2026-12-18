// Mirror internal routes linked from mirrored pages but absent from the
// sitemap (archived products, extra collections…), plus their pagination.
// Resumable. Usage: node scripts/mirror-linked.mjs
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';

const ROOT = path.resolve(import.meta.dirname, '..');
const RAW = path.join(ROOT, 'audit', 'raw');
const BASE = 'https://www.rouje.com';
const HEADERS = { 'user-agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/131 Safari/537.36',
  'accept-language': 'fr-FR,fr;q=0.9' };
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const fileFor = r => crypto.createHash('sha1').update(r).digest('hex').slice(0, 16) + '.html.gz';
const manifestPath = path.join(ROOT, 'audit', 'manifest.json');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
const typeOf = r => r.startsWith('/products/') ? 'product' : r.startsWith('/collections/') ? 'collection'
  : r.startsWith('/pages/') ? 'page' : r.includes('?page=') ? 'pagination' : 'article';

async function fetchRoutes(routes, label) {
  let idx = 0, done = 0, failed = 0;
  async function worker() {
    while (idx < routes.length) {
      const route = routes[idx++];
      for (let i = 0; i < 3; i++) {
        try {
          const r = await fetch(BASE + route, { headers: HEADERS, redirect: 'follow' });
          const buf = Buffer.from(await r.arrayBuffer());
          if (r.status === 429 || r.status >= 500) { await new Promise(s => setTimeout(s, 3000 * (i + 1))); continue; }
          fs.writeFileSync(path.join(RAW, fileFor(route)), zlib.gzipSync(buf, { level: 6 }));
          const finalPath = new URL(r.url).pathname;
          manifest[route] = { type: typeOf(route), status: r.status, bytes: buf.length, file: fileFor(route),
            ...(finalPath !== route.split('?')[0] ? { finalPath } : {}) };
          done++; break;
        } catch { if (i === 2) failed++; await new Promise(s => setTimeout(s, 2000)); }
      }
      if (done % 50 === 0 && done) { log(label, done, '/', routes.length);
        fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 1)); }
      await new Promise(s => setTimeout(s, 100));
    }
  }
  await Promise.all(Array.from({ length: 6 }, worker));
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 1));
  log(label, 'done', done, 'failed', failed);
}

for (let pass = 1; pass <= 3; pass++) {
  const missing = new Set();
  for (const meta of Object.values(manifest)) {
    if (!meta.file || meta.status !== 200) continue;
    const html = zlib.gunzipSync(fs.readFileSync(path.join(RAW, meta.file))).toString();
    for (const m of html.matchAll(/href="(\/(?:collections|products|pages|blogs)\/[^"?#]+)(?:\?([^"#]*))?"/g)) {
      const p = m[1];
      if (p.endsWith('.atom')) continue;
      if (!manifest[p]) missing.add(p);
      const page = /(?:^|&)page=(\d+)/.exec(m[2] || '');
      if (page && !manifest[`${p}?page=${page[1]}`]) missing.add(`${p}?page=${page[1]}`);
    }
  }
  log('pass', pass, 'missing linked routes', missing.size);
  if (!missing.size) break;
  await fetchRoutes([...missing], 'linked' + pass);
}
log('manifest total', Object.keys(manifest).length);
