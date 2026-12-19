import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { load } from "cheerio/slim";
import { chromium } from "playwright";

const port = 3241;
const baseURL = "http://127.0.0.1:" + port;
const product = "/products/";
const pieces = [
  ["traditional-newari-dress", "Traditional Newari Dress", "/editorial/newari-1.webp", 9],
  ["scarlet-embroidered-bridal-sari", "Scarlet Embroidered Bridal Sari", "/editorial/look-2.webp", 1],
  ["purple-lilac-lehenga", "Purple & Lilac Lehenga", "/editorial/purple-1.webp", 9],
  ["ivory-groomwear-with-embroidered-shawl", "Ivory Groomwear with Embroidered Shawl", "/editorial/look-3.webp", 1],
  ["red-bridal-drape-with-gold-hem", "Red Bridal Drape with Gold Hem", "/editorial/look-4.webp", 1],
];
const byPath = new Map(pieces.map(([slug, name]) => [product + slug, name]));
const peachPath = product + pieces[2][0];
const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(port), "-H", "127.0.0.1"], { stdio: "inherit" });
let browser;

try {
  for (let i = 0; i < 100; i++) {
    assert.equal(server.exitCode, null, "Run npm run build first");
    if (await fetch(baseURL).then((r) => r.ok).catch(() => false)) break;
    await delay(150);
  }
  const home = load(await (await fetch(baseURL)).text());
  assert.equal(home("title").first().text(), "Paridhan Boutique Pokhara");
  const footerSocials = ["https://www.facebook.com/paridhan77/", "https://www.instagram.com/paridhanboutiquepokhara/"];
  assert.deepEqual(home("footer .paridhan-social").map((_, el) => home(el).attr("href")).get(), footerSocials);
  assert.deepEqual(home(".offcanvas .paridhan-social").map((_, el) => home(el).attr("href")).get(), footerSocials);
  assert.match(home(".section-addresses").text(), /Siddhartha Maarga, Pokhara 33700, Nepal/);
  assert.equal(home(".section-addresses__cta").attr("href"), "https://wa.me/9779813113099");
  for (const href of ["https://maps.app.goo.gl/LQKJudRekMGgLJWG8?g_st=ipc", "tel:+9779856072355", "mailto:paridhanboutiquestore@gmail.com"]) {
    assert.equal(home(`.section-addresses a[href="${href}"]`).length, 1);
  }
  assert.doesNotMatch(home("a[href]").map((_, el) => home(el).attr("href")).get().join(" "), /9851352207|3sisterfashioncollection|instagram\.com\/rouje|facebook\.com\/roujejeannedamas/);

  assert.equal(home(".hero--top-page video, .hero--top-page source").length, 0);
  assert.equal(home(".hero--top-page img.hero__still").length, 2);
  assert.equal(home(".main .hero").length, 2);
  assert.equal(home(".main .section--products").first().find(".product--teaser").length, 8);
  assert.equal(home('.main img[src^="/editorial/sport-"]').length, 14);
  assert.equal(home('.main img[src^="/collection/"]').length, 16);
  const seen = new Set();
  home(".main .product--teaser").each((_, el) => {
    const card = home(el);
    const url = card.find("a.product__image").attr("href");
    const expected = byPath.get(url);
    assert.ok(expected, url);
    assert.equal(card.find(".product__title-text").first().text(), expected);
    card.find("a").each((_, link) => assert.equal(home(link).attr("href"), url));
    seen.add(url);
  });
  assert.equal(seen.size, pieces.length);
  for (const [from, to] of [["/products/product1", peachPath], ["/products/product-1", peachPath], ["/collections", "/#paridhan-collection"]]) {
    const res = await fetch(baseURL + from, { redirect: "manual" });
    assert.equal(res.status, 307);
    assert.equal(res.headers.get("location"), to);
  }
  assert.equal((await fetch(baseURL + product + "unknown-design")).status, 404);
  for (const [slug, name, image, count] of pieces) {
    const path = product + slug;
    const response = await fetch(baseURL + path);
    assert.equal(response.status, 200, path);
    const $ = load(await response.text());
    assert.equal($("html").attr("lang"), "en-NP");
    assert.equal($(".header__logo svg").attr("aria-label"), "Paridhan Boutique Pokhara");
    assert.equal($("h1.product__title").contents().first().text(), name);
    assert.equal($(".product__sticky-bar-title").text(), name);
    assert.equal($("head title").text(), name + " | Paridhan Boutique Pokhara");
    assert.equal($(".product__breadcrumbs a.paridhan-home-link").first().attr("href"), "/");
    assert.equal($("link[rel=canonical]").attr("href"), path);
    assert.equal($('meta[property="og:image"]').attr("content"), image);
    assert.equal($(".product__gallery img").first().attr("src"), image);
    assert.equal($(".product__gallery img").length, 2 * count);
    assert.equal($(".product__gallery video").length, ["traditional-newari-dress", "purple-lilac-lehenga"].includes(slug) ? 2 : 0);
    assert.equal($(".product__form form,form[action='/cart/add']").length, 0);
    assert.match($(".product__form .paridhan-enquiry").attr("href"), /^https:\/\/wa\.me\/9779813113099\?text=/);
    assert.ok(decodeURIComponent($(".product__form .paridhan-enquiry").attr("href")).includes(name));
    assert.doesNotMatch($(".product__card, .product__sticky-bar").text(), /Liseron|polka dots|€|Rs\./i);
    assert.equal($("#pickup-availability-button").length, 0);
    assert.equal($(".main #paridhan-related").length, 1);
    $(".product__gallery img").each((_, el) => assert.ok(existsSync("public" + $(el).attr("src"))));
    $(".main .section--products .product__image").each((_, el) => {
      const related = $(el).attr("href");
      assert.ok(byPath.has(related));
      assert.notEqual(related, path);
    });
  }

  // No page may show the source brand or the earlier demo brand.
  for (const path of ["/", "/account/login", "/account/register", "/checkout",
    "/policies/privacy-policy", "/policies/terms-of-service",
    "/policies/shipping-policy", "/policies/refund-policy", peachPath]) {
    const page = load(await (await fetch(baseURL + path)).text());
    page("script,style").remove();
    assert.doesNotMatch(page("body").text(), /Rouje|3 Sisters|shopify/i, path);
  }
  const checkout = load(await (await fetch(baseURL + "/checkout")).text());
  assert.equal(checkout("title").text(), "Checkout | Paridhan Boutique Pokhara");
  const privacy = await (await fetch(baseURL + "/policies/privacy-policy")).text();
  assert.match(privacy, /paridhan-policy__body/);
  assert.doesNotMatch(privacy, /shopify-policy/);

  const results = await (await fetch(baseURL + "/search/suggest.json?q=ivory")).json();
  assert.equal(results.resources.results.products[0].url, product + pieces[3][0]);

  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || (existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined),
  });
  for (const width of [1440, 390]) {
    const mobile = width === 390;
    const page = await browser.newPage({ baseURL, viewport: { width, height: mobile ? 844 : 900 } });
    const clips = [];
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.stack));
    page.on("request", (r) => { if (/\/editorial\/hero(?:-mobile)?\.mp4(?:[?#]|$)/.test(r.url())) clips.push(r.url()); });
    await page.route("**/*", (r) => r.request().url().startsWith(baseURL + "/") ? r.continue() : r.abort());
    const click = (selector) => page.locator(selector).first().click();
    await page.goto("/");
    const logo = page.locator(".header__logo .paridhan-logo:visible").first();
    await logo.waitFor();
    assert.ok((await logo.boundingBox()).width >= 110);
    assert.equal(await logo.locator("image").first().getAttribute("href"), "/paridhan/logo.png");
    const contact = page.locator(".section-addresses .section-addresses__cta");
    await contact.scrollIntoViewIfNeeded();
    assert.equal(await contact.getAttribute("href"), "https://wa.me/9779813113099");
    assert.equal(await page.locator("footer a.paridhan-social", { hasText: "Instagram" }).isVisible(), true);
    await page.evaluate(() => scrollTo(0, 0));
    const still = page.locator(".hero--top-page img.hero__still:visible");
    await still.waitFor();
    await still.evaluate((img) => img.decode());
    assert.equal(await still.getAttribute("src"), mobile ? "/editorial/hero-mobile.jpg" : "/editorial/hero-desktop-crop.svg");
    assert.equal(await page.locator(".hero--top-page").evaluate((el) => el.offsetHeight), Math.round((width * 1080) / (mobile ? 608 : 1920)));
    assert.deepEqual(clips, []);
    await page.waitForSelector(".main .section--products .swiper-initialized");
    const firstPath = product + pieces[0][0];
    await click(`.main .section--products a.product__image[href="${firstPath}"]`);
    await page.waitForURL(firstPath);
    const image = page.locator(".product__gallery img:visible").first();
    await image.waitFor();
    await image.evaluate((img) => img.decode());
    assert.equal(await image.getAttribute("src"), pieces[0][2]);
    assert.equal(await page.locator(".product__form .paridhan-enquiry").isVisible(), true);
    if (mobile) {
      await page.waitForSelector(".product__gallery-content .swiper-initialized");
    } else {
      await click(".product__photos-grid-item");
      await page.waitForSelector(".fancybox__container");
      await page.keyboard.press("Escape");
    }
    await click('header [data-trigger="search"]:visible');
    await page.fill(".js-predictive-search-input", "purple");
    const suggestion = page.locator(".drawer__suggestions-grid a.product__image").first();
    await suggestion.waitFor();
    assert.equal(await suggestion.getAttribute("href"), peachPath);
    await suggestion.click();
    await page.waitForURL(peachPath);
    await page.locator(".paridhan-home-link:visible").first().click();
    await page.waitForURL(baseURL + "/");
    const scarletPath = product + pieces[1][0];
    if (mobile) {
      await click(".header__burger");
      await click(".js-open-slide");
      await click(`.mobile-panel-slide a[href="${scarletPath}"]`);
    } else {
      await page.hover(".js-megaroll-toggle > a");
      await click(`.megaroll__col-links a[href="${scarletPath}"]`);
    }
    await page.waitForURL(scarletPath);
    assert.deepEqual(errors, []);
    await page.close();
    console.log(width, "px: static hero, product links, galleries, search and menu passed");
  }
  console.log("Five individual product pages, media, enquiries and legacy redirects passed");
} finally {
  await browser?.close();
  server.kill();
}
