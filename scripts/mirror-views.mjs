// Mirror product/article modal views (?view=modal-email-alert,
// modal-shop-the-look, lver-modal) for pages that trigger them.
// Resumable, updates audit/manifest.json. Usage: node scripts/mirror-views.mjs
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
const fileFor = route => crypto.createHash('sha1').update(route).digest('hex').slice(0, 16) + '.html.gz';
const manifestPath = path.join(ROOT, 'audit', 'manifest.json');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

const wanted = new Map();
for (const [route, meta] of Object.entries(manifest)) {
  if (!meta.file || meta.status !== 200) continue;
  if (meta.type !== 'product' && meta.type !== 'article') continue;
  const html = zlib.gunzipSync(fs.readFileSync(path.join(RAW, meta.file))).toString();
  for (const [view, trigger] of [['modal-email-alert','email_alert'], ['modal-shop-the-look','shop_the_look'], ['lver-modal','lver']]) {
    if (html.includes(`data-trigger="${trigger}"`) || html.includes(view)) {
      const key = `${route}?view=${view}`;
      if (!manifest[key]) wanted.set(key, 'view');
    }
  }
}
log('view routes to fetch', wanted.size);
let idx = 0, done = 0, failed = 0;
const entries = [...wanted.entries()];
async function worker() {
  while (idx < entries.length) {
    const [route, type] = entries[idx++];
    for (let i = 0; i < 3; i++) {
      try {
        const r = await fetch(BASE + route, { headers: HEADERS, redirect: 'follow' });
        const buf = Buffer.from(await r.arrayBuffer());
        if (r.status === 429 || r.status >= 500) { await new Promise(s => setTimeout(s, 3000 * (i + 1))); continue; }
        fs.writeFileSync(path.join(RAW, fileFor(route)), zlib.gzipSync(buf, { level: 6 }));
        manifest[route] = { type, status: r.status, bytes: buf.length, file: fileFor(route) };
        done++; break;
      } catch { if (i === 2) failed++; await new Promise(s => setTimeout(s, 2000)); }
    }
    if (done % 100 === 0 && done) { log(done, '/', entries.length, 'failed', failed);
      fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 1)); }
    await new Promise(s => setTimeout(s, 100));
  }
}
await Promise.all(Array.from({ length: 6 }, worker));
fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 1));
log('views done', done, 'failed', failed, 'manifest total', Object.keys(manifest).length);
