import { applyCollection, productPath } from "./collection";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { load, type CheerioAPI } from "cheerio/slim";
import { english, localizeProduct, npr } from "./locale";

const brand = "3 Sisters Fashion";
const monogram = readFileSync(join(process.cwd(), "public/monogram.svg"), "utf8");
const logo = `<svg viewBox="0 0 320 130" role="img" aria-label="${brand}" fill="currentColor">
  ${monogram.replace("<svg ", '<svg x="131" y="0" width="58" height="79" ')}
  <text x="160" y="111" text-anchor="middle" font-family="Times New Roman,serif" font-size="46" letter-spacing="-1">3SISTERS</text>
  <text x="160" y="128" text-anchor="middle" font-family="Arial,sans-serif" font-size="11" letter-spacing="1.7">FASHION COLLECTION</text></svg>`;

const categories = [
  ["all", "Shop all"],
  ["dresses", "Dresses"],
  ["tops", "Tops"],
  ["knits", "Knitwear"],
  ["coats-jackets", "Coats &amp; jackets"],
  ["skirts", "Skirts"],
  ["pants", "Trousers"],
  ["denim", "Denim"],
  ["shoes", "Shoes"],
];
const links = categories.map(([slug, label]) => `<a href="/collections/${slug}">${label}</a>`);
const items = links.map((link) => "<li>" + link + "</li>").join("");

function navigation($: CheerioAPI) {
  const desktop = $(".header__menu--left .header__nav");
  desktop.children("li").not('[data-trigger="fashion"]').remove();
  desktop.find('li[data-trigger="fashion"] > a').attr({ href: "/collections/all", title: "Shop" }).text("Shop");
  const columns = desktop.find(".megaroll__masonry-cols");
  const groups = [
    ["Shop", [0, 1]],
    ["Tops & layers", [2, 3, 4]],
    ["Bottoms", [5, 6, 7]],
    ["Footwear", [8]],
  ] as const;
  columns.find(".megaroll__col--links").each((i, el) => {
    if (i >= groups.length) {
      $(el).remove();
      return;
    }
    const [label, indices] = groups[i];
    $(el).html(
      '<a href="/collections/' +
        categories[indices[0]][0] +
        '" class="megaroll__col-title">' +
        label +
        "</a>" +
        '<ul class="megaroll__col-links">' +
        indices.map((index) => "<li>" + links[index] + "</li>").join("") +
        "</ul>",
    );
  });
  desktop.find(".megaroll__col--push").attr("href", "/collections/all");

  const mobile = $(".offcanvas__navs");
  mobile.children("nav").each((_, nav) => {
    if (!$(nav).find('[data-target^="panel-fashion-"]').length) $(nav).remove();
  });
  mobile.find(".offcanvas__nav-title,.mobile-panel-slide__nav-title").text("Shop");
  mobile.find(".offcanvas__subnav").slice(1).remove();
  mobile.find(".offcanvas__subnav-title span").text("Categories");
  mobile.find(".offcanvas__subnav-content").html(items);
  // The legacy theme also treats data-target as a base64 redirect on click.
  // Reserve a separate attribute for the original mobile slide animation.
  mobile.find(".js-open-slide").each((_, el) => {
    $(el).attr("data-panel", $(el).attr("data-target")!).removeAttr("data-target");
  });
  $(".offcanvas script").each((_, el) => {
    $(el).text($(el).text().replace("getAttribute('data-target')", "getAttribute('data-panel')"));
  });
  $(".drawer--search .drawer__suggestions-links").html(
    links.map((link) => '<div class="drawer__suggestions-link">' + link + "</div>").join(""),
  );
  $(".header__markets, .markets-select--header, .desktop-localization-wrapper").remove();
  // The archived search and bag drawers have a second slot for a sister label.
  $(".drawer__title--logos .drawer__logo-lfer").remove();
  $(".header__logo,.offcanvas__header-logo,.drawer__logo-rouje").html(logo).attr("title", brand);
  $(".wishlist-header-link a").attr("href", "/pages/wishlist");
}

function contact($: CheerioAPI) {
  $("footer .footer__main, footer .footer__logo, #shopify-section-cv-reinsurance-footer").remove();
  $(".footer__socials").removeClass("footer__socials--desktop").css("gap", "1.25rem").html(`
    <a href="https://www.facebook.com/people/3-Sisters-collection/61574378885520/" aria-label="Facebook" title="Facebook" target="_blank" rel="noopener noreferrer"><span class="icon-facebook"></span></a>
    <a href="https://www.tiktok.com/@3sisterfashioncollection" aria-label="TikTok" title="TikTok" target="_blank" rel="noopener noreferrer"><span class="icon-tiktok"></span></a>`);
  $(
    ".main #shopify-section-template--17458263294272__blocks_gcRFiA, .main #shopify-section-template--17458263294272__17870411146b73ecbc",
  ).remove();
  const stores = $(".main .section-addresses");
  stores.find(".section-addresses__title").text("Our store");
  stores
    .find(".section-addresses__addresses")
    .html(
      `
    <div class="section-addresses__address">
      <div class="section-addresses__address-title">New Baneshwor, Kathmandu</div>
      <div class="section-addresses__address-content">Opposite the BICC water tank</div>
    </div>
    <div class="section-addresses__address">
      <div class="section-addresses__address-title">WhatsApp &amp; Viber</div>
      <div class="section-addresses__address-content">+977 9851352207</div>
    </div>`,
    )
    .css("max-width", "40rem");
  stores
    .find(".section-addresses__cta")
    .attr({
      href: "https://wa.me/9779851352207",
      target: "_blank",
      rel: "noopener noreferrer",
    })
    .text("Message us on WhatsApp");
}

function themeSettings(script: string) {
  return script
    .replace(
      /strings:\s*\{[\s\S]*?\n\s*settings:\s*\{/,
      `strings: {
    product: {addToCart:"Add to bag",preOrder:"Pre-order",success:"Added to bag",outOfStock:"Out of stock",
      emailAlert:"Notify me",emailAlertSuccess:"Thank you for signing up!",emailAlertError:"Please try again.",unavailable:"Unavailable"},
    newsletter:{confirmation:"Thank you for signing up.",error:"Please try again."},
    customers:{register:{success:"Account created.",error:"Please try again.",errorEmail:"Email already registered.",
      emailInvite:"Check your email.",errorInvite:"Please try again."},profile:{success:"Profile updated.",error:"Please try again."}},
    cart:{product:"product",products:"products",priceUnit:"{{ quantity }} × {{ price_unit }}",gift:"free",gifts:"free"}
  }, settings: {`,
    )
    .replace(
      /cartDelivery:\s*\{[^}]*\}/,
      `cartDelivery: {amount:${npr(25000)},message:"Spend [amount] more for free delivery",success:"Free delivery"}`,
    )
    .replace(/shopName: "[^"]+"/, 'shopName: "3 Sisters Fashion"')
    .replace('shopMarket: "fr"', 'shopMarket: "np"')
    .replace('shopMarketCountries: ["fr"]', 'shopMarketCountries: ["np"]')
    .replace(/moneyFormat: "[^"]*"/, 'moneyFormat: "Rs. {{ amount }}"')
    .replace(/(shopLocale|currentLanguage): "fr"/g, '$1: "en"')
    .replace('"currency":"EUR"', '"currency":"NPR"');
}

// Localize the archived theme at the display boundary. Leave its sections,
// stylesheets, original media URLs and all slider and gallery hooks intact.
export function storefront(html: string): string {
  const $ = load(
    html,
    { xml: { xmlMode: false, lowerCaseAttributeNames: false, lowerCaseTags: false, encodeEntities: "utf8" } },
    false,
  );
  if ($("html").length) {
    $("html").attr("lang", "en-NP");
    navigation($);
    contact($);
    const title = $("head title").first();
    const pageTitle = title
      .text()
      .split(/\s+[|•–]\s+/)[0]
      .trim();
    title.text(
      $("body").hasClass("template-index") || !pageTitle
        ? brand
        : english(pageTitle).replace(/Rouje/gi, brand) + " | " + brand,
    );
    $("link[hreflang]").remove();
    $("head").append('<link rel="icon" href="/monogram.svg">');
    $(".main > .visually-hidden")
      .filter((_, x) => $(x).text().trim() === "Rouje Paris")
      .text(brand);
  }
  // The original size picker expects a handle even for its inline layout.
  $(".product__option-select.js-fake-select").each((_, el) => {
    if (!$(el).find(".js-fake-select-handle").length)
      $(el).append('<span hidden class="js-fake-select-handle"></span>');
  });
  $("script").each((_, el) => {
    const script = $(el).text();
    if (script.includes("window.theme =")) $(el).text(themeSettings(script));
    if ($(el).hasClass("js-product-json")) {
      const p = JSON.parse(script);
      p.handle = "product1";
      p.url = productPath;
      p.images = Array.from({ length: 6 }, (_, i) => "/editorial/dress-" + (i + 1) + ".webp");
      p.featured_image = p.images[0];
      $(el).text(JSON.stringify(localizeProduct(p)).replaceAll("<", "\\u003c"));
    }
  });
  $("[data-price]").each((_, el) => {
    const cents = $(el).attr("data-price")!;
    if (/^\d+$/.test(cents)) $(el).attr("data-price", String(npr(Number(cents))));
  });
  const attributes = ["aria-label", "title", "placeholder", "data-success", "data-pristine-required-message"];
  $("*").each((_, el) => {
    if (el.type !== "tag" || ["svg", "noscript", "template"].includes(el.name)) return;
    for (const key of attributes) {
      if (el.attribs[key]) el.attribs[key] = english(el.attribs[key]);
    }
    for (const child of el.children) {
      if (child.type === "text" && /[a-zA-ZÀ-ÿ€]/.test(child.data)) child.data = english(child.data);
    }
  });
  applyCollection($);
  return $.html();
}
