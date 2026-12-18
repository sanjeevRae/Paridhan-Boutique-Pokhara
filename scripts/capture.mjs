// Screenshot original vs clone at 1440 + 390 and exercise interactions.
// Usage: node scripts/capture.mjs original|clone [baseUrl]
// Original: Chromium cannot use the VM proxy directly, so requests are
// fulfilled via Node fetch (same route as goodroads-clone). Read-only:
// no add-to-cart / form submits against the live store.
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";

const mode = process.argv[2] || "clone";
const base = process.argv[3] || (mode === "original" ? "https://www.rouje.com" : "http://127.0.0.1:3240");
const root = path.resolve(import.meta.dirname, "..");
const out = path.join(root, "reference", mode);
fs.mkdirSync(out, { recursive: true });
fs.mkdirSync(path.join(root, "reference", "recordings"), { recursive: true });

export const ROUTES = [
  ["home", "/"],
  ["collection-dresses", "/collections/dresses"],
  ["product-alexine", "/products/alexine-robe-midi-manches-longues-mesh-pois-rose"],
  ["page-jeanne-damas", "/pages/jeanne-damas"],
  ["blog-beauty-tips", "/blogs/beauty-tips"],
];
const viewports = [["1440", 1440, 900, false], ["390", 390, 844, true]];
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

let browser;
if (mode === "original" && process.env.https_proxy) {
  const pu = new URL(process.env.https_proxy);
  browser = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required"],
    proxy: { server: `${pu.protocol}//${pu.host}`, username: decodeURIComponent(pu.username),
      password: decodeURIComponent(pu.password), bypass: "localhost,127.0.0.1" } });
} else {
  browser = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required"] });
}
const cache = new Map();
async function routeHandler(route) {
  const req = route.request(); const url = req.url();
  if (url.startsWith("data:") || url.startsWith("blob:")) return route.continue().catch(() => {});
  if (/googletagmanager|clarity\.ms|klaviyo|gorgias|yuma|506\.io|9gtb|baback|beyable|nosto|monorail|tagging\.rouje|axeptio|doubleclick|facebook\.net/.test(url))
    return route.fulfill({ status: 204, body: "" }).catch(() => {});
  const headers = { "user-agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/131 Safari/537.36",
    accept: req.headers()["accept"] || "*/*", "accept-language": "fr-FR", referer: "https://www.rouje.com/" };
  try {
    const range = req.headers()["range"];
    if (req.method() === "GET" && range) {
      const m = /bytes=(\d+)-(\d*)/.exec(range);
      let fwd = range;
      if (m) { const s = +m[1]; fwd = `bytes=${s}-${Math.min(m[2] ? +m[2] : s + 2097151, s + 2097151)}`; }
      const r = await fetch(url, { headers: { ...headers, range: fwd }, redirect: "follow", signal: AbortSignal.timeout(25000) });
      const buf = Buffer.from(await r.arrayBuffer());
      const h = {}; r.headers.forEach((v, k) => { if (!["content-encoding", "content-length", "transfer-encoding", "connection"].includes(k)) h[k] = v; });
      return route.fulfill({ status: r.status, headers: h, body: buf }).catch(() => {});
    }
    if (req.method() === "GET" && cache.has(url)) return route.fulfill(cache.get(url)).catch(() => {});
    const r = await fetch(url, { method: req.method(), headers: { ...headers, "content-type": req.headers()["content-type"] || "" },
      body: req.method() === "GET" ? undefined : req.postDataBuffer() || undefined, redirect: "follow", signal: AbortSignal.timeout(req.resourceType() === "document" ? 70000 : 25000) });
    const buf = Buffer.from(await r.arrayBuffer());
    const h = {}; r.headers.forEach((v, k) => { if (!["content-encoding", "content-length", "transfer-encoding", "connection"].includes(k)) h[k] = v; });
    const res = { status: r.status, headers: h, body: buf };
    if (req.method() === "GET" && r.status === 200 && buf.length < 3_000_000) cache.set(url, res);
    return route.fulfill(res).catch(() => {});
  } catch { return route.abort().catch(() => {}); }
}


async function shot(page, file, fullPage = false) {
  try {
    const cdp = await page.context().newCDPSession(page);
    let clip;
    if (fullPage) {
      const m = await cdp.send("Page.getLayoutMetrics");
      const cs = m.cssContentSize || m.contentSize;
      clip = { x: 0, y: 0, width: cs.width, height: Math.min(cs.height, 16000), scale: 1 };
    }
    const { data } = await cdp.send("Page.captureScreenshot",
      { format: "png", captureBeyondViewport: fullPage, ...(clip ? { clip } : {}) });
    fs.writeFileSync(file, Buffer.from(data, "base64"));
    await cdp.detach().catch(() => {});
  } catch (e) { log("shot err", file.split("/").pop(), e.message.slice(0, 80)); }
}

async function dismissCookies(page) {
  // Axeptio banner on the live site only; accept to reveal the page beneath.
  for (const sel of ["#axeptio_btn_acceptAll", "button:has-text('Tout accepter')", "button:has-text('Accepter')"]) {
    const btn = page.locator(sel).first();
    if (await btn.count().catch(() => 0)) {
      await btn.click({ timeout: 3000 }).then(() => log("cookie banner dismissed via", sel)).catch(() => {});
      await page.waitForTimeout(800);
      return true;
    }
  }
  return false;
}
async function scrollTour(page, vh, shots, prefix) {
  const docH = await page.evaluate(() => document.documentElement.scrollHeight);
  const steps = Math.min(24, Math.max(1, Math.ceil(docH / vh)));
  for (let i = 1; i <= steps; i++) {
    await page.evaluate(y => window.scrollTo(0, y), i * vh * 0.9);
    await page.waitForTimeout(550);
    if (shots) await shot(page, path.join(out, `${prefix}-scroll-${String(i).padStart(2, "0")}.png`));
  }
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(900);
  return page.evaluate(() => document.documentElement.scrollHeight);
}

const report = { mode, base, capturedAt: new Date().toISOString(), pages: [], interactions: {} };
for (const [vname, w, h, isMobile] of viewports) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile, hasTouch: isMobile,
    locale: "fr-FR", deviceScaleFactor: 1,
    ...(isMobile ? { userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1" } : {}) });
  if (mode === "original") await ctx.route("**/*", routeHandler);
  const page = await ctx.newPage();
  const errors = [], external = [];
  page.on("pageerror", e => errors.push("pageerror: " + String(e).slice(0, 200)));
  page.on("console", m => { if (m.type() === "error") errors.push(m.text().slice(0, 200)); });
  page.on("response", r => { if (r.status() >= 400) errors.push("HTTP" + r.status() + " " + r.url().slice(0, 130)); });
  page.on("request", r => { const u = r.url(); if (!u.startsWith(base) && !u.startsWith("data:") && !u.startsWith("blob:")) external.push(u.slice(0, 110)); });
  for (const [name, route] of ROUTES.filter(([n]) => !process.env.ONLY || process.env.ONLY.split(",").includes(n))) {
    errors.length = 0; external.length = 0;
    let resp = await page.goto(base + route, { waitUntil: "domcontentloaded", timeout: 60000 }).catch(e => { log("goto err", name, e.message.slice(0, 90)); return null; });
    if (!resp || (await page.evaluate(() => document.documentElement.scrollHeight).catch(() => 0)) < 1200) {
      log("goto retry", name);
      resp = await page.goto(base + route, { waitUntil: "domcontentloaded", timeout: 60000 }).catch(() => null);
    }
    await page.waitForTimeout(3200);
    const banner = await dismissCookies(page);
    const initialDocH = await page.evaluate(() => document.documentElement.scrollHeight);
    await shot(page, path.join(out, `${name}-${vname}-hero.png`));
    const docH = await scrollTour(page, h, name === "home", `${name}-${vname}`);
    await shot(page, path.join(out, `${name}-${vname}-full.png`), true);
    const metrics = await page.evaluate(() => ({
      title: document.title, docH: document.documentElement.scrollHeight,
      scrollW: document.documentElement.scrollWidth, innerW: window.innerWidth,
      brokenImgs: [...document.images].filter(i => i.complete && i.naturalWidth === 0 && i.src && !i.src.startsWith("data:")).map(i => i.src.slice(0, 110)).slice(0, 8),
      headerH: document.querySelector("header")?.getBoundingClientRect().height || null,
      swiperCount: document.querySelectorAll(".swiper.swiper-initialized").length,
      swiperTotal: document.querySelectorAll(".swiper").length,
    }));
    report.pages.push({ name, route, viewport: vname, status: resp?.status(), cookieBanner: banner,
      ...metrics, initialDocH, docHAfterScroll: docH, errors: [...errors].slice(0, 8),
      externalRequests: [...new Set(external)].slice(0, 20), externalCount: external.length });
    log(mode, name, vname, resp?.status(), "docH", metrics.docH, "overflowX", metrics.scrollW - metrics.innerW,
      "broken", metrics.brokenImgs.length, "swiper", metrics.swiperCount + "/" + metrics.swiperTotal, "errors", errors.length);
  }
  await ctx.close();
}

// ---- interactions (desktop home + product; clone also add-to-cart) ----
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: "fr-FR",
    recordVideo: { dir: path.join(root, "reference", "recordings"), size: { width: 1440, height: 900 } } });
  if (mode === "original") await ctx.route("**/*", routeHandler);
  const page = await ctx.newPage();
  const I = report.interactions;
  await page.goto(base + "/", { waitUntil: "domcontentloaded", timeout: 60000 }).catch(() => {});
  await page.waitForTimeout(3000);
  await dismissCookies(page);
  // megaroll hover
  const mega = page.locator("li.js-megaroll-toggle").first();
  if (await mega.count()) { await mega.hover().catch(() => {}); await page.waitForTimeout(1200);
    await shot(page, path.join(out, "home-1440-megaroll.png"));
    I.megarollVisible = await page.evaluate(() => !!document.querySelector("ul.megaroll.is-visible"));
    await page.mouse.move(720, 700); await page.waitForTimeout(700); }
  // search drawer + predictive
  const searchBtn = page.locator(".js-drawer-open[data-trigger='search']:visible").first();
  if (await searchBtn.count()) { await searchBtn.click().catch(() => {}); await page.waitForTimeout(1300);
    await shot(page, path.join(out, "home-1440-search-open.png"));
    I.searchOpen = await page.evaluate(() => !!document.querySelector(".drawer--search.is-visible"));
    const input = page.locator("input.js-predictive-search-input").first();
    if (await input.count()) { await input.fill("robe").catch(() => {}); await page.waitForTimeout(2600);
      await shot(page, path.join(out, "home-1440-search-robe.png"));
      I.predictiveCards = await page.evaluate(() => document.querySelectorAll(".js-predictive-search-results .product--teaser").length); }
    await page.keyboard.press("Escape"); await page.waitForTimeout(900); }
  // cart drawer
  const cartBtn = page.locator(".js-drawer-open[data-trigger='cart']").first();
  if (await cartBtn.count()) { await cartBtn.click().catch(() => {}); await page.waitForTimeout(1300);
    await shot(page, path.join(out, "home-1440-cart-open.png"));
    I.cartOpen = await page.evaluate(() => !!document.querySelector(".drawer--cart.is-visible"));
    await page.keyboard.press("Escape"); await page.waitForTimeout(900); }
  // product: size select + (clone only) add to cart
  await page.goto(base + (mode === "clone" ? "/products/gabin-dress-floral-garden-rouge" : "/products/alexine-robe-midi-manches-longues-mesh-pois-rose"), { waitUntil: "domcontentloaded", timeout: 60000 }).catch(() => {});
  await page.waitForTimeout(3000);
  await dismissCookies(page);
  await shot(page, path.join(out, "product-1440-top.png"));
  const sizeOpt = page.locator(".fake-select__option:not(.is-unavailable), li[data-id].fake-select__option").first();
  I.sizeOptions = await page.locator(".fake-select__option").count().catch(() => 0);
  if (await sizeOpt.count()) { await sizeOpt.click().catch(() => {}); await page.waitForTimeout(800); }
  if (mode === "clone") {
    const atc = page.locator("form.js-product-form button[name='add'], form.js-product-form .js-product-add, form.js-product-form button[type='submit']").first();
    I.atcFound = await atc.count();
    if (await atc.count()) { await atc.click().catch(() => {}); await page.waitForTimeout(3200);
      await shot(page, path.join(out, "product-1440-after-add.png"));
      I.cartCounter = await page.evaluate(() => document.querySelector(".js-cart-counter")?.textContent?.trim());
      I.cartLines = await page.evaluate(() => document.querySelectorAll(".js-cart-lines .js-cart-line").length);
      I.cartDrawerVisible = await page.evaluate(() => !!document.querySelector(".drawer--cart.is-visible")); }
  }
  // collection infinite scroll (clone + original read-only GET is fine)
  await page.goto(base + "/collections/dresses", { waitUntil: "domcontentloaded", timeout: 60000 }).catch(() => {});
  await page.waitForTimeout(3000);
  await dismissCookies(page);
  I.collectionCardsBefore = await page.evaluate(() => document.querySelectorAll(".collection .product--teaser").length);
  for (let i = 0; i < 14; i++) { await page.evaluate(() => window.scrollBy(0, innerHeight * 0.9)); await page.waitForTimeout(700); }
  await page.waitForTimeout(2500);
  I.collectionCardsAfterScroll = await page.evaluate(() => document.querySelectorAll(".collection .product--teaser").length);
  await shot(page, path.join(out, "collection-1440-bottom.png"));
  await ctx.close();
}
// mobile menu
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: "fr-FR",
    userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1" });
  if (mode === "original") await ctx.route("**/*", routeHandler);
  const page = await ctx.newPage();
  await page.goto(base + "/", { waitUntil: "domcontentloaded", timeout: 60000 }).catch(() => {});
  await page.waitForTimeout(3000);
  await dismissCookies(page);
  const burger = page.locator(".js-offcanvas-toggle").first();
  if (await burger.count()) { await burger.click().catch(() => {}); await page.waitForTimeout(1400);
    await shot(page, path.join(out, "home-390-menu-open.png"));
    report.interactions.mobileMenuOpen = await page.evaluate(() =>
      !!document.querySelector(".offcanvas.is-visible, #shopify-section-offcanvas.is-visible")); }
  await ctx.close();
}
await browser.close();
fs.writeFileSync(path.join(out, "capture-data.json"), JSON.stringify(report, null, 1));
log(mode, "capture done", JSON.stringify(report.interactions));
