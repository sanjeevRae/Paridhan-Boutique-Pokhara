// Download every asset referenced by the mirrored pages into public/,
// preserving original /cdn/shop/... paths so rewritten HTML resolves locally.
// Images: one local file per unique Shopify file, fetched at the largest
// width the pages reference (clamped 1000..2000) — srcset variants all point
// at it. Resumable. Usage: node scripts/download-assets.mjs
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const ROOT = path.resolve(import.meta.dirname, '..');
const RAW = path.join(ROOT, 'audit', 'raw');
const PUB = path.join(ROOT, 'public');
const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'audit', 'manifest.json'), 'utf8'));
const jobs = new Map(); // localRelPath -> {url, kind}
const imageMaxWidth = new Map(); // filename -> max width referenced

function addJob(rel, url, kind) { if (!jobs.has(rel)) jobs.set(rel, { url, kind }); }

for (const meta of Object.values(manifest)) {
  if (!meta.file || meta.status !== 200) continue;
  const html = zlib.gunzipSync(fs.readFileSync(path.join(RAW, meta.file))).toString()
    .replace(/\\\//g, '/').replace(/&amp;/g, '&');
  // theme assets
  for (const m of html.matchAll(/(?:https?:)?\/\/www\.rouje\.com(\/cdn\/shop\/t\/\d+\/assets\/[^"')\s?]+)/g))
    addJob(decodeURIComponent(m[1].slice(1)), 'https://www.rouje.com' + m[1], 'theme');
  // shop files (images/pdf/...)
  for (const m of html.matchAll(/(?:https?:)?\/\/www\.rouje\.com\/cdn\/shop\/files\/([^"')\s?]+)(?:\?([^"')\s]*))?/g)) {
    const file = decodeURIComponent(m[1]);
    const w = /(?:^|&)width=(\d+)/.exec(m[2] || '');
    if (w) imageMaxWidth.set(file, Math.max(imageMaxWidth.get(file) || 0, +w[1]));
    else if (!imageMaxWidth.has(file)) imageMaxWidth.set(file, 0);
  }
  for (const m of html.matchAll(/(?:https?:)?\/\/www\.rouje\.com\/cdn\/shop\/articles\/([^"')\s?]+)(?:\?([^"')\s]*))?/g)) {
    const file = decodeURIComponent(m[1]);
    const w = /(?:^|&)width=(\d+)/.exec(m[2] || '');
    const target = Math.min(Math.max(w ? +w[1] : 0, 1000), 2000);
    addJob('cdn/shop/articles/' + file,
      'https://www.rouje.com/cdn/shop/articles/' + file.split('/').map(encodeURIComponent).join('/') + `?width=${target}`, 'image');
  }
  for (const m of html.matchAll(/https:\/\/cdn\.shopify\.com\/s\/files\/[\d/]+\/files\/([^"')\s?]+)/g)) {
    const file = decodeURIComponent(m[1]);
    if (!imageMaxWidth.has(file)) imageMaxWidth.set(file, 1200);
  }
  // videos
  for (const m of html.matchAll(/(?:https?:)?\/\/www\.rouje\.com(\/cdn\/shop\/videos\/[^"')\s?]+\.mp4)/g))
    addJob(decodeURIComponent(m[1].slice(1)), 'https://www.rouje.com' + m[1], 'video');
  // flags
  for (const m of html.matchAll(/https:\/\/flagcdn\.com\/([^"')\s]+)/g))
    addJob('flagcdn/' + m[1], 'https://flagcdn.com/' + m[1], 'flag');
  // judgeme css (visual stars) + portable wallets css
  for (const m of html.matchAll(/https:\/\/cdn\.shopify\.com\/extensions\/[^"']+\/judgeme-\d+\/assets\/([^"']+\.css)/g))
    addJob('extensions/judgeme/' + m[1], m[0], 'css-ext');
  for (const m of html.matchAll(/https:\/\/www\.rouje\.com(\/cdn\/shopifycloud\/portable-wallets\/[^"']+\.css)/g))
    addJob(m[1].slice(1), 'https://www.rouje.com' + m[1], 'css-ext');
}
for (const [file, maxW] of imageMaxWidth) {
  const ext = path.extname(file).toLowerCase();
  const target = Math.min(Math.max(maxW, 1000), 2000);
  const url = 'https://www.rouje.com/cdn/shop/files/' + file.split('/').map(encodeURIComponent).join('/') +
    (['.jpg', '.jpeg', '.png', '.webp'].includes(ext) ? `?width=${target}` : '');
  addJob('cdn/shop/files/' + file, url, 'image');
}
log('jobs', jobs.size, 'images', imageMaxWidth.size);

async function download(rel, { url, kind }) {
  const dest = path.join(PUB, rel);
  if (fs.existsSync(dest) && fs.statSync(dest).size > 0) return 'skip';
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(url, { headers: { 'user-agent': UA, referer: 'https://www.rouje.com/' } });
      if (r.status === 429 || r.status >= 500) { await new Promise(s => setTimeout(s, 3000 * (i + 1))); continue; }
      if (!r.ok) return 'http' + r.status;
      fs.writeFileSync(dest, Buffer.from(await r.arrayBuffer()));
      return 'ok';
    } catch (e) { await new Promise(s => setTimeout(s, 2000 * (i + 1))); }
  }
  return 'fail';
}

async function runJobs(jobMap, label) {
  const entries = [...jobMap.entries()];
  let i = 0, ok = 0, skip = 0; const fails = [];
  async function worker() {
    while (i < entries.length) {
      const [rel, job] = entries[i++];
      const res = await download(rel, job);
      if (res === 'ok') ok++; else if (res === 'skip') skip++; else fails.push([rel, res, job.url]);
      if ((ok + skip + fails.length) % 250 === 0) log(label, ok + skip + fails.length, '/', entries.length, 'ok', ok, 'skip', skip, 'fail', fails.length);
    }
  }
  await Promise.all(Array.from({ length: 24 }, worker));
  log(label, 'done ok', ok, 'skip', skip, 'fail', fails.length);
  return fails;
}

const ordered = new Map([...jobs.entries()].sort((a, b) =>
  (a[1].kind === 'video' ? 1 : 0) - (b[1].kind === 'video' ? 1 : 0)));
const fails = await runJobs(ordered, 'assets');

// Second pass: url() references inside downloaded CSS (fonts, bg images)
const cssJobs = new Map();
for (const [rel] of jobs) {
  if (!rel.endsWith('.css')) continue;
  const f = path.join(PUB, rel);
  if (!fs.existsSync(f)) continue;
  const css = fs.readFileSync(f, 'utf8');
  for (const m of css.matchAll(/url\((?!data:)['"]?([^'")]+)['"]?\)/g)) {
    let u = m[1].trim();
    if (u.startsWith('//')) u = 'https:' + u;
    let abs;
    try { abs = new URL(u, 'https://www.rouje.com/' + rel.split('/').map(encodeURIComponent).join('/')); } catch { continue; }
    if (abs.hostname === 'www.rouje.com' && abs.pathname.startsWith('/cdn/'))
      cssJobs.set(decodeURIComponent(abs.pathname.slice(1)), { url: abs.href, kind: 'css-ref' });
    else if (abs.hostname === 'cdn.shopify.com')
      cssJobs.set('cdn-shopify/' + decodeURIComponent(abs.pathname.slice(1)), { url: abs.href, kind: 'css-ref' });
    else log('css external ref (kept remote in css, noted):', abs.href.slice(0, 120));
  }
}
log('css-ref jobs', cssJobs.size);
const fails2 = await runJobs(cssJobs, 'css-refs');

// Inventory
const inv = { total: 0, bytes: 0, byKind: {}, fails: [...fails, ...fails2].slice(0, 200), failCount: fails.length + fails2.length };
for (const [rel, job] of [...jobs, ...cssJobs]) {
  const f = path.join(PUB, rel);
  if (!fs.existsSync(f)) continue;
  const size = fs.statSync(f).size;
  inv.total++; inv.bytes += size;
  inv.byKind[job.kind] = inv.byKind[job.kind] || { count: 0, bytes: 0 };
  inv.byKind[job.kind].count++; inv.byKind[job.kind].bytes += size;
}
fs.writeFileSync(path.join(ROOT, 'audit', 'assets-inventory.json'), JSON.stringify(inv, null, 1));
log('inventory', inv.total, 'files', (inv.bytes / 1e6).toFixed(1) + 'MB', inv.byKind, 'fails', inv.failCount);
