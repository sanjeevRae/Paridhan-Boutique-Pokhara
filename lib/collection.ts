import type { CheerioAPI } from "cheerio/slim";
import { money } from "./locale";

export const productPath = "/products/product1";

// Editorial previews use the boutique photo numbers and demo NPR prices from 6435420.
// The sample storefront has only one shoppable item.
const arrivals = [
  [3, "Long Check Coat", 5850],
  [61, "Fuchsia Button Neck Sweater", 2250],
  [8, "Lavender Crew Sweater", 1950],
  [16, "Sand Double Breasted Coat", 5250],
  [52, "Ruby Hooded Puffer", 3950],
  [73, "Slate Button Neck Sweater", 2250],
  [37, "Marled V-Neck Tunic", 2450],
  [11, "Graphite Double Breasted Coat", 5250],
] as const;

function previews($: CheerioAPI) {
  const section = $(".main .section--products").first();
  const slides = section.find(".products__wrapper").first();
  const template = slides.children().first();
  slides.html(
    arrivals
      .map(([number, title, price]) => {
        const slide = template.clone();
        slide.find(".product--teaser").removeClass("product--unavailable").removeAttr("data-product-id");
        slide.find(".product__sticker").text("New");
        slide.find(".product__title-text").text(title);
        slide.find(".product__material-visual-container").remove();
        slide
          .find(".product__price")
          .html('<span class="product__price-value">' + money(price * 100) + "</span>");
        slide.find("a").attr("title", title);
        const slider = slide.find(".swiper-card-product");
        slider.attr({ id: "swiper-card-product-preview-" + number, "data-id": "preview-" + number });
        slider.find(".swiper-wrapper").html(`
      <div class="swiper-slide"><img src="/collection/${number}.webp" alt="${title} — model preview" width="762" height="1016" loading="lazy"></div>
      <div class="swiper-slide"><img src="/collection/${number}-original.webp" alt="${title} — original boutique photo" width="576" height="720" loading="lazy"></div>`);
        return $.html(slide);
      })
      .join(""),
  );
}

function replaceCovers($: CheerioAPI, section: ReturnType<CheerioAPI>, prefix: string) {
  section.find(".product--teaser").each((i, el) => {
    const card = $(el);
    const title = card.find(".product__title-text").first().text().trim();
    card
      .find(".product__image")
      .html(
        `<img src="/editorial/${prefix}-${i + 1}.webp" alt="${title}" width="537" height="716" loading="lazy">`,
      );
  });
}

function editorial($: CheerioAPI) {
  // Walking Girl, cottonbro studio (Pexels license). Source credit and clip:
  // https://github.com/codebucks27/wibe-studio#readme
  if ($(".hero--top-page").length) {
    // Maintain contrast behind the white navigation against the moving sky.
    $("head").append(`<style>.hero--top-page .hero__video::after {
      content:"";position:absolute;inset:0;pointer-events:none;
      background:linear-gradient(to bottom,rgba(0,0,0,.46),transparent 150px);
    }.hero--top-page .hero__video { position:relative }</style>`);
  }
  $(".hero--top-page video").each((_, el) => {
    const video = $(el);
    const mobile = video.parent().hasClass("hero__video--mobile");
    const base = mobile ? "/editorial/hero-mobile" : "/editorial/hero";
    const poster = mobile ? base + ".jpg" : "/editorial/hero-desktop-crop.svg";
    video.attr("poster", poster);
    video.find("source").attr("src", base + ".mp4");
    video.find("img").attr({
      src: poster,
      alt: mobile ? "Paridhan red bridal ensemble beneath an arch" : "Three models in red Paridhan bridal ensembles",
    });
  });
  const images = [
    ["#block-magazine_RncchR", "gift", "Leopard shoulder bag and burgundy slingbacks"],
    ["#block-magazine_8YJwPY", "dress", "Cherry red polka dot dress"],
    ["[id$=__hero_8LJJrH] .hero", "edit", "The Edit"],
    [".main .section--three-four-columns a[href='/collections/dresses']", "dress", "Cherry red polka dot dress"],
    [".main .section--three-four-columns a[href='/collections/bags']", "bags", "Burgundy shoulder bag"],
    [".main .section--three-four-columns a[href='/collections/skirts']", "skirts", "Floral midi skirt"],
    [".main .section--three-four-columns a[href='/collections/coats-jackets']", "coats", "Belted charcoal coat"],
  ];
  for (const [selector, name, alt] of images) {
    const link = $(selector);
    const src = "/editorial/" + name + ".webp";
    link.removeAttr("title").attr("href", productPath);
    link.find("img").removeAttr("srcset data-srcset title").attr({ src, "data-src": src, alt });
  }
}

function dressGallery($: CheerioAPI) {
  const gallery = $(".product--template .product__gallery");
  const views = ["Front", "Full length", "Back", "Side", "Lace detail", "In motion"];
  for (const selector of [".js-product-slide", ".product__photos-grid-item"]) {
    gallery.find(selector).each((i, el) => {
      const slide = $(el);
      if (i >= views.length) {
        slide.remove();
        return;
      }
      const src = "/editorial/dress-" + (i + 1) + ".webp";
      const image = `<img src="${src}" alt="Liseron dress — ${views[i]}" width="762" height="1016" loading="${i < 2 ? "eager" : "lazy"}">`;
      if (slide.find("video").length) {
        slide.removeClass("swiper-slide--video product__photos-grid-item--video");
        if (selector === ".js-product-slide") {
          slide.html(
            '<div class="product__gallery-media product__gallery-media--image" data-fancybox="mobile"></div>',
          );
        } else slide.attr("data-fancybox", "desktop");
      }
      const target = slide.is("[data-fancybox]") ? slide : slide.find("[data-fancybox]").first();
      target
        .attr({ "data-src": src, "data-thumb": src, "data-fancybox": "dress-" + selector.slice(1) })
        .html(image);
    });
  }
  $(".product__caracteristiques").remove();
  $("title").first().text("Liseron Dress | 3 Sisters Fashion");
  $(".product__option--colors a, .product__sticky-bar-dropdown-color").not(".is-active").remove();
  $(".product__option--colors a").attr("title", "Black with red polka dots");
  $(".main .section--faq")
    .find(".js-accordion")
    .filter((_, x) => /Rouje/.test($(x).text()))
    .remove();
  $("meta[property='product:price:currency']").attr("content", "NPR");
  $("meta[property='product:price:amount']").attr("content", "39950");
  $("meta[property='og:image'],meta[property='og:image:secure_url']").attr("content", "/editorial/dress-1.webp");
  $("head link[rel=canonical]").attr("href", productPath);
  $('meta[property="og:url"]').attr("content", productPath);
  $('meta[property="og:description"],meta[name="description"],meta[name="twitter:description"]').attr(
    "content",
    "Liseron midi dress in black crepe with red polka dots and lace trim.",
  );
  $('meta[property="og:image:alt"]').attr("content", "Liseron Dress");
  $('meta[property="og:image:width"]').attr("content", "762");
  $('meta[property="og:image:height"]').attr("content", "1016");
  $("head link[as=image]").remove();
  $(".product__form").attr("data-handle", "product1");
}

// Keep the archived layout and Swiper hooks. Preview cards must not submit
// deleted variant IDs or restore the old links on a colour change.
export function applyCollection($: CheerioAPI) {
  $(".main [id$=__hero_6dwdbQ], .main .section--products .modal--upsells").remove();
  // The original promotion handler reads analytics JSON for every old variant.
  $(".section--products script[data-layer-select-promotion]").remove();
  $(".product--teaser").each((_, el) => {
    const card = $(el);
    card
      .find(
        ".product__actions,.product__actions-open,.product__message,.product__material-visual-container,script",
      )
      .remove();
    card.find(".product__header").append(`<div class="product__actions"><div class="product__actions-inner">
      <a href="${productPath}" class="product__actions-btn">View product</a></div></div>`);
  });
  editorial($);
  if ($("body").hasClass("template-index")) {
    previews($);
    $("meta[property='og:image'],meta[property='og:image:secure_url']").attr("content", "/editorial/hero.jpg");
    $("meta[property='og:description'],meta[name=description]").attr(
      "content",
      "Discover the new collection from 3 Sisters Fashion in New Baneshwor, Kathmandu.",
    );
    const sport = $(".main .section--products").last();
    sport.find(".section__title").text("Activewear");
    replaceCovers($, sport, "sport");
  } else if ($("body").hasClass("template-product")) {
    dressGallery($);
    replaceCovers($, $(".main .section--products").first(), "look");
  } else if (!$("html").length) {
    if ($(".product--teaser").length === 4) replaceCovers($, $.root(), "look");
    else if ($(".product--teaser").length === 1) replaceCovers($, $.root(), "dress");
  }
  $(".product--teaser a, a[href^='/products/'], a[href^='/collections/'], a[href='/collections']").attr(
    "href",
    productPath,
  );
  $("meta[property='og:site_name']").attr("content", "3 Sisters Fashion");
  $("meta[property='og:title']").attr("content", $("head title").first().text());
  $("[data-product-url]").attr("data-product-url", productPath);
  $("[title]").each((_, el) => {
    if (/rouje/i.test(el.attribs.title)) $(el).removeAttr("title");
  });
}
