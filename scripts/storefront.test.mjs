import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { setTimeout as delay } from "node:timers/promises";
import { load } from "cheerio/slim";
import { chromium } from "playwright";

const port = 3241;
const baseURL = "http://127.0.0.1:" + port;
const index = JSON.parse(readFileSync("content/index.json"));
const product = "/products/product1";
const server = spawn(
  process.execPath,
  ["node_modules/next/dist/bin/next", "start", "-p", String(port), "-H", "127.0.0.1"],
  { stdio: "inherit" },
);
let browser;

function original(path) {
  return gunzipSync(readFileSync("content/pages/" + index[path])).toString();
}

try {
  for (let i = 0; i < 100; i++) {
    assert.equal(server.exitCode, null, "Run npm run build first");
    if (
      await fetch(baseURL)
        .then((r) => r.ok)
        .catch(() => false)
    )
      break;
    await delay(150);
  }
  const home = load(await (await fetch(baseURL)).text());
  const categories = home(".megaroll__col-links a")
    .toArray()
    .map((el) => home(el).attr("href"));
  assert.equal(categories.length, 9);
  assert.ok(categories.every((url) => url === product));
  assert.equal(home(".header__menu--left .header__nav > li").length, 1);
  assert.equal(home(".header__menu--left .header__nav > li > a").text(), "Shop");
  assert.equal(home("title").first().text(), "3 Sisters Fashion");
  assert.equal(home(".hero--top-page video source").length, 2);
  assert.equal(home(".main .hero").length, 2);
  assert.equal(home(".main .section--products").first().find(".product--teaser").length, 8);
  assert.equal(home('.main img[src^="/editorial/sport-"]').length, 14);
  assert.equal(home('.main img[src^="/collection/"]').length, 16);
  assert.match(home(".section-addresses").text(), /New Baneshwor/);
  assert.match(home(".section-addresses").text(), /9851352207/);
  assert.deepEqual(Object.keys(JSON.parse(readFileSync("content/products.json"))), ["product1"]);
  for (const path of [
    "/products/p1",
    "/collections",
    "/collections/all?page=2",
    "/collections/dresses",
    "/products/ferdinand-coat-uni-kaki",
    "/products/liseron-robe-midi-manches-courtes-pois-noir",
  ]) {
    const res = await fetch(baseURL + path, { redirect: "manual" });
    assert.equal(res.status, 307, path);
    assert.equal(res.headers.get("location"), product);
  }
  for (const path of ["/", product, "/account/login", "/pages/wishlist", "/search"]) {
    const response = await fetch(baseURL + path);
    assert.equal(response.status, 200, path);
    const $ = load(await response.text());
    assert.equal($("html").attr("lang"), "en-NP", path);
    assert.equal($(".header__markets, .markets-select--header").length, 0);
    assert.doesNotMatch($("header, .offcanvas").text(), /NP\s*\|\s*RS/i);
    for (const drawer of [".drawer--search", ".drawer--cart"]) {
      if (path === "/search" && drawer === ".drawer--search") continue;
      const logos = $(drawer).find(".drawer__title--logos > div > svg");
      assert.equal(logos.length, 1, path + " " + drawer);
      assert.equal(logos.attr("aria-label"), "Paridhan Boutique Pokhara");
    }
    assert.equal($("footer .footer__logo,footer .footer__main").length, 0);
    assert.deepEqual(
      $("footer a")
        .map((_, el) => $(el).attr("href"))
        .get(),
      [
        "https://www.facebook.com/people/3-Sisters-collection/61574378885520/",
        "https://www.tiktok.com/@3sisterfashioncollection",
      ],
    );
    $("a[href^='/products/'],a[href^='/collections/'],.product--teaser a").each((_, e) =>
      assert.equal($(e).attr("href"), product),
    );
    $(".main img,.main source").each((_, el) => {
      const src = $(el).attr("src");
      if (src?.startsWith("/editorial/") || src?.startsWith("/collection/"))
        assert.ok(existsSync("public" + src), src);
    });
    assert.doesNotMatch($(".product__price-value").text(), /€/);
    if (path === product) {
      assert.equal($(".product__caracteristiques").length, 0);
      assert.equal($(".main .product__gallery img[src^='/editorial/dress-']").length, 12);
      assert.equal($(".main img[src^='/editorial/look-']").length, 4);
      assert.equal($(".main .section--three-four-columns img[src^='/editorial/']").length, 3);
    }
  }
  console.log("Single product, redirects, editorial media, contact and footer passed");
  const errors = [];
  browser = await chromium.launch({
    executablePath:
      process.env.CHROMIUM_PATH || (existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined),
  });
  for (const width of [1440, 390]) {
    const mobile = width === 390;
    const page = await browser.newPage({ baseURL, viewport: { width, height: mobile ? 844 : 900 } });
    await page.route("**/*", (r) =>
      r
        .request()
        .url()
        .startsWith(baseURL + "/")
        ? r.continue()
        : r.abort(),
    );
    page.on("pageerror", (e) => errors.push(e.message));
    page.setDefaultTimeout(16000);
    const click = (selector) => page.locator(selector).first().click();
    await page.goto("/");
    await page.waitForFunction(() =>
      Array.from(document.querySelectorAll(".hero video")).some((v) => v.offsetWidth && v.currentTime > 0),
    );
    assert.equal(
      await page.locator(".hero--top-page").evaluate((el) => Math.round(el.offsetHeight)),
      mobile ? Math.round((width * 1080) / 608) : Math.round((width * 1080) / 1920),
    );
    await page.waitForSelector(".main .section--products .swiper-initialized");
    if (mobile) {
      await click(".header__burger");
      await click(".js-open-slide");
      await click('.mobile-panel-slide a[href="/products/product1"]');
    } else {
      await page.hover(".js-megaroll-toggle > a");
      await click('.megaroll__col-links a[href="/products/product1"]');
    }
    await page.waitForURL(product);
    await click('header [data-trigger="search"]:visible');
    await page.fill(".js-predictive-search-input", "dress");
    await page.waitForSelector(".drawer__suggestions-grid .product--teaser");
    await click(".drawer__suggestions-grid a.product__image");
    await page.waitForURL(product);
    await page.goto("/");
    await click(".main .section--products .product__image");
    await page.waitForURL(product);
    const originalProduct = JSON.parse(load(original(product))("script.js-product-json").text());
    const expected = originalProduct.price * 170;
    const price = page.locator(".product__card--header .js-product-price-final");
    assert.equal(Number(await price.getAttribute("data-price")), expected);
    if (!mobile) {
      await click(".product__photos-grid-item");
      await page.waitForSelector(".fancybox__container");
      await page.keyboard.press("Escape");
    } else {
      await page.waitForSelector(".product__gallery-content .swiper-initialized");
    }
    await click('.js-fake-select-option[data-value="36"]');
    const added = page.waitForResponse((r) => r.url().endsWith("/cart/add.js"));
    await click(".product__form .js-product-button");
    assert.ok((await added).ok());
    const cart = await (await page.request.get("/cart.js")).json();
    assert.equal(cart.currency, "NPR");
    assert.equal(cart.items[0].url, product);
    assert.match(cart.items[0].variant_title, /36$/);
    assert.equal(cart.total_price, expected);
    assert.equal(cart.item_count, 1);
    await page.goto("/#cart");
    await page.waitForSelector(".drawer--cart.is-visible .js-cart-line");
    assert.match(await page.locator(".drawer--cart .js-cart-total-price").innerText(), /Rs\./i);
    await page.close();
    console.log(width, "px video, slider, menu, search, product and bag passed");
  }
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  server.kill();
}
