// Clean mirrored Rouje pages into content/pages/*.html.gz + index/meta and
// a products index for the local cart/search APIs.
// - strips trackers/apps/shopifycloud scripts (GTM, Klaviyo, Judge.me loader,
//   Gorgias, Clarity, Yuma, 506, traffic-police, forms, social login, ...)
// - keeps original theme CSS/JS (vendors/theme/product/account/data-layer)
// - rewrites all rouje.com CDN + internal URLs to local paths
// - neutralizes secrets (jwt, klaviyoApi) baked into the theme config
// Usage: node scripts/build-content.mjs
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';

const ROOT = path.resolve(import.meta.dirname, '..');
const RAW = path.join(ROOT, 'audit', 'raw');
const OUT = path.join(ROOT, 'content', 'pages');
fs.mkdirSync(OUT, { recursive: true });
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'audit', 'manifest.json'), 'utf8'));

const INLINE_STRIP = /shipup|quanticfy|rakuten|flowbox|asyncLoad|exit_interstitial|trekkie|ShopifyAnalytics|klaviyo|clarity|yuma|jdgm|EG_INFO|OSL_|aw_settings|wpmLoader|beYable|captcha|portableWallets|webmcp|SignInWithShop|dynamic_checkout|monorail|googletagmanager|blockVersion|nosto|featureAssets|shopifycloud|SignInWithShop|dynamic_checkout|buyer_consent|PaymentButton/i;

function clean(html) {
  // scripts with src: keep only theme assets
  html = html.replace(/<script\b[^>]*\bsrc="([^"]+)"[^>]*>\s*<\/script>/gi, (m, src) =>
    /\/cdn\/shop\/t\/\d+\/assets\//.test(src) ? m : '');
  // inline scripts
  html = html.replace(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi, (m, attrs, body) => {
    if (/application\/(ld\+)?json/.test(attrs)) return /nosto/.test(attrs) ? '' : m;
    if (/jdgm/.test(attrs)) return '';
    if (INLINE_STRIP.test(body) || INLINE_STRIP.test(attrs)) {
      // theme config script contains klaviyoApi + jwt but is required: keep, neutralized below
      if (/cartDrawer/.test(body)) return m;
      return '';
    }
    // app inline scripts phoning external hosts
    if (/https:\/\/(?!www\.rouje\.com)/.test(body) && !/className\.replace\('no-js'/.test(body)) return '';
    return m;
  });
  // neutralize baked-in secrets / third-party keys in kept config
  html = html.replace(/jwt:\s*"[^"]*"/g, 'jwt: ""')
             .replace(/klaviyoApi\s*:\s*"[^"]*"/g, 'klaviyoApi : ""');
  // GTM noscript iframe + external iframes to trackers
  html = html.replace(/<noscript>\s*<iframe[^>]+tagging\.rouje\.com[^>]*>[\s\S]*?<\/iframe>\s*<\/noscript>/gi, '');
  html = html.replace(/<iframe[^>]+(?:googletagmanager|tagging\.rouje)[^>]*>[\s\S]*?<\/iframe>/gi, '');
  // preconnect/dns-prefetch/preload to external or shopifycloud
  html = html.replace(/<link\b[^>]*rel="(?:preconnect|dns-prefetch)"[^>]*>/gi, '');
  html = html.replace(/<link\b[^>]*href="[^"]*(?:shopifycloud|cdn\.shopify\.com\/shopifycloud)[^"]*"[^>]*>/gi, (m) =>
    /portable-wallets/.test(m) ? m : '');

  // ---- URL rewriting (plain + JSON-escaped forms) ----
  const fileLocal = f => '/cdn/shop/files/' + f.split('/').map(encodeURIComponent).join('/');
  html = html.replace(/(?:https?:)?\/\/www\.rouje\.com\/cdn\/shop\/files\/([^"')\s?]+)(?:\?[^"')\s]*)?/g,
    (m, f) => fileLocal(decodeURIComponent(f)));
  html = html.replace(/https:\\\/\\\/www\.rouje\.com\\\/cdn\\\/shop\\\/files\\\/([^"')\s?]+)(?:\?[^"')\s]*)?/g,
    (m, f) => fileLocal(decodeURIComponent(f)).replace(/\//g, '\\/'));
  html = html.replace(/(?:https?:)?\/\/www\.rouje\.com(\/cdn\/shop\/(?:t\/\d+\/assets|videos)\/[^"')\s?]+)(?:\?[^"')\s]*)?/g, '$1');
  html = html.replace(/https:\\\/\\\/www\.rouje\.com(\\\/cdn\\\/shop\\\/(?:t\\\/\d+\\\/assets|videos)\\\/[^"')\s?]+)(?:\?[^"')\s]*)?/g, '$1');
  html = html.replace(/https:\/\/cdn\.shopify\.com\/extensions\/[^"']+\/judgeme-\d+\/assets\/([^"']+\.css)/g,
    '/extensions/judgeme/$1');
  html = html.replace(/(?:https?:)?\/\/www\.rouje\.com\/cdn\/shop\/articles\/([^"')\s?]+)(?:\?[^"')\s]*)?/g,
    (m, f) => '/cdn/shop/articles/' + f.split('/').map(encodeURIComponent).join('/'));
  html = html.replace(/https:\/\/cdn\.shopify\.com\/s\/files\/[\d/]+\/files\/([^"')\s?]+)(?:\?[^"')\s]*)?/g,
    (m, f) => fileLocal(decodeURIComponent(f)));
  html = html.replace(/https:\/\/flagcdn\.com\//g, '/flagcdn/');
  html = html.replace(/(?:https?:)?\/\/www\.rouje\.com(?=[/"')\s])/g, '');
  html = html.replace(/https:\\\/\\\/www\.rouje\.com/g, '');
  // protocol-relative theme assets that had no host left
  html = html.replace(/(["'(])\/\/cdn\//g, '$1/cdn/');
  return html;
}

const index = {}, redirects = {}, statusOverrides = {};
const products = {};
const cards = {};
function extractCards(html) {
  const marker = '<div class="product product--teaser"';
  let at = 0;
  while ((at = html.indexOf(marker, at)) >= 0) {
    let depth = 0, i = at; const re = /<div\b|<\/div>/g; re.lastIndex = at; let m;
    while ((m = re.exec(html))) { depth += m[0] === '</div>' ? -1 : 1; if (!depth) { i = re.lastIndex; break; } }
    const card = html.slice(at, i);
    const hm = /href="\/products\/([^"?]+)/.exec(card);
    if (hm && !cards[hm[1]]) cards[hm[1]] = card;
    at = i;
  }
}
let built = 0, truncated = [];
for (const [route, meta] of Object.entries(manifest)) {
  if (!meta.file) continue;
  const raw = zlib.gunzipSync(fs.readFileSync(path.join(RAW, meta.file))).toString();
  if (meta.status === 200 && !raw.includes('</html>')) truncated.push(route);
  if (meta.finalPath && meta.finalPath !== route) {
    const [fp] = meta.finalPath.split('?');
    if (fp !== route.split('?')[0]) redirects[route] = [302, fp];
  }
  const key = meta.type === '404' ? '__404__' : route;
  if (index[key]) continue;
  const file = crypto.createHash('sha1').update(key).digest('hex').slice(0, 16) + '.html.gz';
  const cleaned = clean(raw);
  fs.writeFileSync(path.join(OUT, file), zlib.gzipSync(cleaned, { level: 6 }));
  index[key] = file;
  if (meta.status && meta.status !== 200 && meta.type !== '404') statusOverrides[route] = meta.status;
  built++;
  if (route.startsWith('/collections/') || route.startsWith('/search')) extractCards(cleaned);
  if (meta.type === 'product') {
    const m = /class="js-product-json"[^>]*>([\s\S]*?)<\/script>/.exec(raw);
    if (m) {
      try {
        const p = JSON.parse(m[1]);
        products[p.handle] = {
          id: p.id, title: p.title, handle: p.handle, price: p.price,
          compare_at_price: p.compare_at_price, available: p.available,
          featured_image: (p.featured_image || '').replace(/(?:https?:)?\/\/www\.rouje\.com\/cdn\/shop\/files\/([^?]+).*/, '/cdn/shop/files/$1'),
          url: '/products/' + p.handle, type: p.type, tags: p.tags,
          variants: (p.variants || []).map(v => ({ id: v.id, title: v.title, price: v.price, available: v.available, sku: v.sku })),
        };
      } catch {}
    }
  }
}
fs.writeFileSync(path.join(ROOT, 'content', 'index.json'), JSON.stringify(index));
fs.writeFileSync(path.join(ROOT, 'content', 'meta.json'), JSON.stringify({ redirects, statusOverrides }, null, 1));
fs.writeFileSync(path.join(ROOT, 'content', 'products.json'), JSON.stringify(products));
fs.writeFileSync(path.join(ROOT, 'content', 'cards.json.gz'), zlib.gzipSync(JSON.stringify(cards), { level: 6 }));
console.log('cards extracted', Object.keys(cards).length);
console.log('built', built, 'products indexed', Object.keys(products).length,
  'redirects', Object.keys(redirects).length, 'truncated', truncated.length, truncated.slice(0, 10));
