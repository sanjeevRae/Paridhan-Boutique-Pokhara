import { applyCollection } from "./collection";
import { brandName, collectionPath, pieces, piecePath, type Piece } from "./paridhan-catalog";
import { load, type CheerioAPI } from "cheerio/slim";
import { english, npr } from "./locale";
import { boutiqueContact } from "./paridhan-contact";

const brand = brandName;
const logoName = "Paridhan Boutique Pokhara";
const logoPath = "/paridhan/logo.png";
// Use the boutique's original artwork and lettering in a compact horizontal lockup.
const logo = `<svg class="paridhan-logo" viewBox="0 0 288 82" role="img" aria-label="${logoName}">
  <rect x="1" y="1" width="286" height="80" rx="10" fill="#fff" stroke="#e6d9d4" stroke-width="2"></rect>
  <svg x="10" y="15" width="98" height="52" viewBox="519 154 1042 550" overflow="hidden">
    <image href="${logoPath}" width="2048" height="1229"></image>
  </svg>
  <svg x="113" y="20" width="163" height="41" viewBox="485 700 1085 270" overflow="hidden">
    <image href="${logoPath}" width="2048" height="1229"></image>
  </svg>
</svg>`;
const brandStyles = `<style>
  .header .header__logo{max-width:7.25rem}
  .offcanvas .offcanvas__header-logo,.drawer__title--logos .drawer__logo-rouje{width:8rem;max-width:100%}
  @media(min-width:768px){.header .header__logo{max-width:9rem}}
  .paridhan-social{display:inline-flex;align-items:center;gap:.4rem;font-size:.8125rem}
  .section-addresses .section-addresses__address-content{max-width:18rem;font-size:.8125rem;text-transform:none;letter-spacing:normal;line-height:1.45}
  .section-addresses__address-content a{overflow-wrap:anywhere;text-decoration:underline;text-underline-offset:.15em}
  .paridhan-contact-line{display:block;margin-top:.3rem}
  .paridhan-policy__container{max-width:44rem;margin:0 auto;padding:2rem 1.25rem 4rem}
  .paridhan-policy__title{text-align:center}
</style>`;

// Archived pages still carry the source brand and the earlier demo brand in
// visible text (logo labels, newsletter line, size notes). Rename at the
// display boundary so no page shows another shop's name.
function brandText(text: string): string {
  return text
    .replace(/Les Filles en Rouje logo/gi, "")
    .replace(/Rouje Paris logo/gi, brand + " logo")
    .replace(/3 Sisters Fashion/gi, brand)
    .replace(/Les Filles en Rouje/gi, brand)
    .replace(/Rouje Paris/gi, brand)
    .replace(/size (\d+) Rouje/gi, "size $1")
    .replace(/[\w.+-]+@rouje\.com/gi, boutiqueContact.email)
    .replace(/\bRouje\b/gi, "Paridhan");
}

const categories = [
  [collectionPath, "Shop all"],
  ...pieces.map((piece) => [piecePath(piece), piece.name]),
];
const links = categories.map(([href, label]) => `<a href="${href}">${label}</a>`);
const items = links.map((link) => "<li>" + link + "</li>").join("");

function navigation($: CheerioAPI) {
  const desktop = $(".header__menu--left .header__nav");
  desktop.children("li").not('[data-trigger="fashion"]').remove();
  desktop.find('li[data-trigger="fashion"] > a').attr({ href: "/collections/all", title: "Shop" }).text("Shop");
  const columns = desktop.find(".megaroll__masonry-cols");
  const groups = [
    ["Shop", [0]],
    ["Bridal wear", [1, 2, 3]],
    ["Sarees", [4, 5]],
  ] as const;
  columns.find(".megaroll__col--links").each((i, el) => {
    if (i >= groups.length) { $(el).remove(); return; }
    const [label, indices] = groups[i];
    $(el).html(
      '<a href="' + categories[indices[0]][0] + '" class="megaroll__col-title">' + label + '</a>' +
      '<ul class="megaroll__col-links">' + indices.map((index) => "<li>" + links[index] + "</li>").join("") + "</ul>",
    );
  });
  desktop.find(".megaroll__col--push").attr("href", "/collections/all")
    .find("img").attr({ src: "/editorial/menu-shop.webp", alt: "Red embroidered saree", width: "600", height: "900" })
    .removeAttr("srcset data-src data-widths data-ratio data-sizes").removeClass("lazyload").css("object-position", "top");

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
  $(".header__logo,.offcanvas__header-logo,.drawer__logo-rouje").html(logo).attr("title", logoName);
  $(".wishlist-header-link a").attr("href", "/pages/wishlist");
}

function contact($: CheerioAPI) {
  $("footer .footer__main, footer .footer__logo, #shopify-section-cv-reinsurance-footer").remove();
  const c = boutiqueContact;
  const external = 'target="_blank" rel="noopener noreferrer"';
  $(".footer__socials").removeClass("footer__socials--desktop").css("gap", "1.25rem").html(`
    <a class="paridhan-social" href="${c.facebook}" ${external}><span class="icon-facebook" aria-hidden="true"></span>Facebook</a>
    <a class="paridhan-social" href="${c.instagram}" ${external}><span class="icon-instagram" aria-hidden="true"></span>Instagram</a>`);
  $("a[href='https://www.instagram.com/rouje']").attr({ href: c.instagram, title: "Paridhan on Instagram" });
  $("a[href='https://www.facebook.com/roujejeannedamas']").attr({ href: c.facebook, title: "Paridhan on Facebook" });
  $("a[href='https://www.tiktok.com/@rouje']").remove();

  $(".main #shopify-section-template--17458263294272__blocks_gcRFiA, .main #shopify-section-template--17458263294272__17870411146b73ecbc").remove();
  const stores = $(".main .section-addresses");
  stores.find(".section-addresses__title").text("Visit Paridhan Boutique Pokhara");
  stores.find(".section-addresses__addresses").html(`
    <div class="section-addresses__address">
      <div class="section-addresses__address-title">Address</div>
      <div class="section-addresses__address-content">${c.area}
        <span class="paridhan-contact-line">${c.plusCode} · <a href="${c.maps.replace(/&/g, "&amp;")}" ${external}>Get directions</a></span>
      </div>
    </div>
    <div class="section-addresses__address">
      <div class="section-addresses__address-title">Contact</div>
      <div class="section-addresses__address-content">
        <span class="paridhan-contact-line">WhatsApp: <a href="${c.whatsapp}" ${external}>${c.whatsappLabel}</a></span>
        <span class="paridhan-contact-line">Call: <a href="tel:${c.phone}">${c.phoneLabel}</a></span>
        <span class="paridhan-contact-line"><a href="mailto:${c.email}">${c.email}</a></span>
      </div>
    </div>`).css("max-width", "40rem");
  stores.find(".section-addresses__cta")
    .attr({ href: c.whatsapp, target: "_blank", rel: "noopener noreferrer" })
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
    .replace(/shopName: "[^"]+"/, `shopName: "${brand}"`)
    .replace('shopMarket: "fr"', 'shopMarket: "np"')
    .replace('shopMarketCountries: ["fr"]', 'shopMarketCountries: ["np"]')
    .replace(/moneyFormat: "[^"]*"/, 'moneyFormat: "Rs. {{ amount }}"')
    .replace(/(shopLocale|currentLanguage): "fr"/g, '$1: "en"')
    .replace('"currency":"EUR"', '"currency":"NPR"');
}

// Localize the archived theme at the display boundary. Leave its sections,
// stylesheets, original media URLs and all slider and gallery hooks intact.
export function storefront(html: string, piece?: Piece): string {
  const $ = load(
    html,
    { xml: { xmlMode: false, lowerCaseAttributeNames: false, lowerCaseTags: false, encodeEntities: "utf8" } },
    false,
  );
  if ($("html").length) {
    $("html").attr("lang", "en-NP");
    navigation($);
    $("head").append(brandStyles);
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
    $("head link[rel=icon],head link[rel='shortcut icon'],head link[rel=apple-touch-icon]").remove();
    $("head").append(`<link rel="icon" href="${logoPath}">`);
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

  });
  $("[data-price]").each((_, el) => {
    const cents = $(el).attr("data-price")!;
    if (/^\d+$/.test(cents)) $(el).attr("data-price", String(npr(Number(cents))));
  });
  const attributes = ["aria-label", "title", "placeholder", "data-success", "data-pristine-required-message"];
  $("*").each((_, el) => {
    if (el.type !== "tag" || ["svg", "noscript", "template"].includes(el.name)) return;
    for (const key of attributes) {
      if (el.attribs[key]) el.attribs[key] = brandText(english(el.attribs[key]));
    }
    for (const child of el.children) {
      if (child.type === "text" && /[a-zA-ZÀ-ÿ€]/.test(child.data))
        child.data = brandText(english(child.data));
    }
  });
  $(".form__mentions")
    .filter((_, el) => $(el).text().includes("Conformément"))
    .text(
      `You may ask us to access, correct or delete your personal data by emailing ${boutiqueContact.email}.`,
    );
  // Archived policy pages are another shop's legal text (foreign addresses
  // and law). Show a short demo notice with the boutique's real contact
  // details instead of renaming that text as if it were Paridhan's policy.
  const policyBody = $(".shopify-policy__body");
  if (policyBody.length) {
    const c = boutiqueContact;
    policyBody.html(
      `<p>This is a demo storefront for ${brand}. Online orders are not taken here yet.</p>` +
        `<p>For our current policy details, please contact us at ${c.area}, ` +
        `call <a href="tel:${c.phone}">${c.phoneLabel}</a>, ` +
        `message us on <a href="${c.whatsapp}" target="_blank" rel="noopener noreferrer">WhatsApp</a>, ` +
        `or email <a href="mailto:${c.email}">${c.email}</a>.</p>`,
    );
  }
  applyCollection($, piece);
  // Rename archived platform section and policy markers to Paridhan markers.
  return $.html()
    .replaceAll("shopify-section", "paridhan-section")
    .replaceAll("shopify-policy", "paridhan-policy");
}
