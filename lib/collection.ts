import type { CheerioAPI } from "cheerio/slim";
import {
  brandName, collectionPath, enquiryLink, ivory, peach, piecePath, redGold, scarlet, veil, type Piece,
} from "./paridhan-catalog";
import { boutiqueContact } from "./paridhan-contact";

export const legacyProductPath = "/products/product1";

// Preserve the template's card count and slide order. Similar views point
// to the same design rather than treating each photo as another product.
const arrivals = [
  [3, redGold], [61, scarlet], [8, peach], [16, ivory],
  [52, veil], [73, peach], [37, peach], [11, peach],
] as const;
const occasionPieces = [ivory, redGold, scarlet, veil, peach, peach, peach, peach,
  redGold, ivory, veil, scarlet, peach, peach];
const relatedPieces = [redGold, scarlet, ivory, veil, peach];

function renameCard(card: ReturnType<CheerioAPI>, piece: Piece) {
  card.removeAttr("data-product-id");
  card.find(".product__title-text").text(piece.name);
  card.find("a").attr({ href: piecePath(piece), title: piece.name });
  card.find(".product__price").text("Enquire for price");
  card.find(".product__sticker").remove();
}

function previews($: CheerioAPI) {
  const section = $(".main .section--products").first().attr("id", "paridhan-collection");
  const slides = section.find(".products__wrapper").first();
  const template = slides.children().first();
  slides.html(
    arrivals
      .map(([number, piece]) => {
        const slide = template.clone();
        const card = slide.find(".product--teaser").removeClass("product--unavailable");
        renameCard(card, piece);
        const slider = slide.find(".swiper-card-product");
        slider.attr({ id: "swiper-card-product-preview-" + number, "data-id": "preview-" + number });
        slider.find(".swiper-wrapper").html(`
          <div class="swiper-slide"><img src="/collection/${number}.webp" alt="${piece.name}" width="762" height="1016" loading="lazy"></div>
          <div class="swiper-slide"><img src="/collection/${number}-original.webp" alt="${piece.name} — additional photo" width="576" height="720" loading="lazy"></div>`);
        return $.html(slide);
      })
      .join(""),
  );
}

function covers($: CheerioAPI, section: ReturnType<CheerioAPI>, items: readonly Piece[], prefix?: string) {
  section.find(".product--teaser").add(section.filter(".product--teaser")).each((i, el) => {
    const card = $(el);
    const piece = items[i];
    if (!piece) { card.closest(".swiper-slide").length ? card.closest(".swiper-slide").remove() : card.remove(); return; }
    renameCard(card, piece);
    const src = prefix ? "/editorial/" + prefix + "-" + (i + 1) + ".webp" : piece.photos[0].src;
    card.find(".product__image").html(
      `<img src="${src}" alt="${piece.name}" width="762" height="1016" loading="lazy">`,
    );
  });
}

function editorial($: CheerioAPI) {
  if ($(".hero--top-page").length) {
    // Keep the existing responsive wrappers, frame sizes and nav contrast.
    $("head").append(`<style>.hero--top-page .hero__video { position:relative }
      .hero--top-page .hero__still { display:block;width:100%;height:auto;aspect-ratio:1920/1080;object-fit:cover }
      .hero--top-page .hero__video--mobile .hero__still { aspect-ratio:608/1080 }
      .hero--top-page .hero__video::after {
        content:"";position:absolute;inset:0;pointer-events:none;
        background:linear-gradient(to bottom,rgba(0,0,0,.46),transparent 150px);
      }</style>`);
    $(".hero--top-page .hero__video").each((_, el) => {
      const frame = $(el);
      const mobile = frame.hasClass("hero__video--mobile");
      const src = mobile ? "/editorial/hero-mobile.jpg" : "/editorial/hero-desktop.jpg";
      const alt = mobile ? "Paridhan red bridal ensemble beneath an arch" : "Three models in red Paridhan bridal ensembles";
      frame.html(`<img class="hero__still" src="${src}" alt="${alt}" width="${mobile ? 608 : 1920}" height="1080" fetchpriority="high">`);
    });
    $("head").append(`<style>
      .paridhan-hero-wrap .hero__content{display:none!important}
      .paridhan-hero-wrap{position:relative;height:calc(100svh - 2.5rem);min-height:36rem;overflow:hidden;margin-top:-4.625rem}
      .paridhan-hero-wrap .hero--top-page{position:absolute!important;inset:0!important;height:100%!important;transform:none!important;margin:0!important}.paridhan-hero-wrap .hero__video{position:absolute!important;inset:0!important;height:100%!important;transform:none!important;margin:0!important}
      .paridhan-hero-wrap .hero__still{position:absolute!important;inset:0!important;width:100%;height:100%!important;aspect-ratio:auto!important;object-position:center 28%}
      .paridhan-hero-copy{position:absolute;left:3.5rem;bottom:4.4rem;z-index:5;color:#fff;max-width:32rem;animation:paridhanHeroIn 1s ease both}
      @keyframes paridhanHeroIn{from{opacity:0;transform:translateY(18px)}to{opacity:1;transform:none}}
      .paridhan-hero-copy::before{content:"";position:absolute;inset:-4rem -6rem -2.5rem -3.5rem;background:radial-gradient(ellipse 90% 90% at 18% 78%,rgba(20,5,8,.66),rgba(20,5,8,.30) 52%,transparent 78%);z-index:-1;pointer-events:none}
      .paridhan-hero-eyebrow{display:flex;align-items:center;gap:.8rem;font-size:.7rem;letter-spacing:.34em;text-transform:uppercase;margin:0 0 1rem;color:#f3d9a4}
      .paridhan-hero-eyebrow::before{content:"";width:2.6rem;height:1px;background:#d9a441}
      .paridhan-hero-heading{font-family:Panama,Georgia,serif;font-size:4rem;line-height:.98;font-weight:400;margin:0 0 1rem;text-transform:uppercase;text-shadow:0 3px 24px rgba(0,0,0,.45)}
      .paridhan-hero-heading em{font-style:italic;text-transform:none;color:#f3d9a4}
      .paridhan-hero-sub{font-size:1.02rem;line-height:1.6;margin:0 0 1.6rem;max-width:25rem;color:rgba(255,255,255,.92);text-shadow:0 2px 14px rgba(0,0,0,.5)}
      .paridhan-hero-actions{display:flex;gap:.8rem;flex-wrap:wrap;align-items:center}
      .paridhan-hero-btn{display:inline-flex;align-items:center;gap:.55rem;padding:.95rem 1.9rem;border-radius:999px;font-size:.74rem;letter-spacing:.2em;text-transform:uppercase;text-decoration:none;background:linear-gradient(135deg,#b91c2e,#7f1020);color:#fff;box-shadow:0 10px 28px rgba(0,0,0,.35);transition:transform .25s ease,box-shadow .25s ease}
      .paridhan-hero-btn:hover{transform:translateY(-2px);box-shadow:0 14px 34px rgba(0,0,0,.42)}
      .paridhan-hero-btn--ghost{background:rgba(255,255,255,.14);color:#fff;border:1px solid rgba(255,255,255,.65);backdrop-filter:blur(8px)}
      .paridhan-hero-progress{display:flex;align-items:center;gap:.9rem;margin-top:1.7rem;font-size:.72rem;letter-spacing:.2em;color:rgba(255,255,255,.9)}
      .paridhan-hero-progress i{display:block;height:2px;width:3.2rem;background:rgba(255,255,255,.35)}
      .paridhan-hero-progress i:first-of-type{background:#d9a441}
      .paridhan-hero-tags{display:flex;gap:.6rem;margin-top:1rem;flex-wrap:wrap}
      .paridhan-hero-tags span{padding:.45rem .9rem;border:1px solid rgba(255,255,255,.35);border-radius:999px;background:rgba(20,5,8,.35);backdrop-filter:blur(6px);font-size:.64rem;letter-spacing:.2em;text-transform:uppercase;color:rgba(255,255,255,.92)}
      .paridhan-hero-card{position:absolute;right:3rem;bottom:2.4rem;z-index:5;width:19.5rem;padding:1.3rem 1.3rem 1.1rem;border-radius:1rem;background:rgba(28,10,12,.55);border:1px solid rgba(243,217,164,.35);backdrop-filter:blur(14px);color:#fff;box-shadow:0 18px 44px rgba(0,0,0,.4);animation:paridhanHeroIn 1s .15s ease both}
      .paridhan-hero-card h2{font-family:Panama,Georgia,serif;font-weight:400;font-size:1.05rem;letter-spacing:.14em;text-transform:uppercase;text-align:center;margin:0 0 .35rem}
      .paridhan-hero-card p{text-align:center;font-size:.66rem;letter-spacing:.26em;text-transform:uppercase;color:#f3d9a4;margin:0 0 1rem}
      .paridhan-hero-thumbs{display:grid;grid-template-columns:repeat(3,1fr);gap:.7rem}
      .paridhan-hero-thumbs a{color:#fff;text-decoration:none;text-align:center;font-size:.6rem;letter-spacing:.18em;text-transform:uppercase}
      .paridhan-hero-thumbs img{width:100%;aspect-ratio:3/4;object-fit:cover;border-radius:.55rem;display:block;margin-bottom:.45rem}
      .paridhan-hero-view{display:block;text-align:center;margin-top:1rem;padding-top:.9rem;border-top:1px solid rgba(255,255,255,.22);color:#f3d9a4;text-decoration:none;font-size:.72rem;letter-spacing:.26em;text-transform:uppercase}
      @media(max-width:1100px){.paridhan-hero-copy{left:2rem;max-width:min(30rem,88vw)}
        .paridhan-hero-heading{font-size:clamp(2.2rem,7vw,3.6rem)}
        .paridhan-hero-tags span{font-size:.58rem;padding:.4rem .7rem;letter-spacing:.14em}
        .paridhan-hero-card{display:none}}
      @media(max-width:767px){.paridhan-hero-copy{left:1.25rem;right:1.25rem;bottom:4.8rem;max-width:none}
        .paridhan-hero-heading{font-size:2.35rem}.paridhan-hero-sub{font-size:.92rem;max-width:18rem}
        .paridhan-hero-btn{padding:.78rem 1.25rem}.paridhan-hero-progress{display:none}.paridhan-hero-tags{gap:.45rem}.paridhan-hero-tags span{font-size:.56rem}}
    </style>`);
    $("p").filter((_, el) => /subscribe to our newsletter|delivery across nepal|extended returns/i.test($(el).text()))
      .text("Bridal & Designer Wear in Pokhara");
    $(".hero--top-page").first().parent().addClass("paridhan-hero-wrap").append(`<div class="paridhan-hero-copy">
      <p class="paridhan-hero-eyebrow">Paridhan Boutique Pokhara</p>
      <h1 class="paridhan-hero-heading">Bridal &amp; <em>Designer</em> Wear</h1>
      <p class="paridhan-hero-sub">Saree, Lenga and Traditional Dress, made for your special day.</p>
      <div class="paridhan-hero-actions">
        <a class="paridhan-hero-btn" href="${collectionPath}">Shop Collection <span aria-hidden="true">&rarr;</span></a>
        <a class="paridhan-hero-btn paridhan-hero-btn--ghost" href="${boutiqueContact.whatsapp}" target="_blank" rel="noopener noreferrer">WhatsApp Us</a>
      </div>
      <div class="paridhan-hero-progress"><span>01 / 04</span><i></i><i></i><i></i></div>
      <div class="paridhan-hero-tags"><span>Couture Lehengas</span><span>Heritage Sarees</span><span>Bridal Trousseau</span></div>
    </div>
    <aside class="paridhan-hero-card">
      <h2>New Bridal Edit</h2>
      <p>Explore the Collection</p>
      <div class="paridhan-hero-thumbs">
        <a href="${piecePath(scarlet)}"><img src="/editorial/lenga-1.webp" alt="Red Lenga Set">Lehengas</a>
        <a href="${piecePath(ivory)}"><img src="/editorial/saree-1.webp" alt="Saree Set">Sarees</a>
        <a href="${piecePath(redGold)}"><img src="/editorial/newari-1.webp" alt="Traditional Newari Dress">Traditional</a>
      </div>
      <a class="paridhan-hero-view" href="${collectionPath}">View Edit &rarr;</a>
    </aside>`);
  }
  const images = [
    ["#block-magazine_RncchR", "saree-6", ivory],
    ["#block-magazine_8YJwPY", "saree-magazine", ivory],
    ["[id$=__hero_8LJJrH] .hero", "edit", null],
    ["a[href='/collections/dresses']", "saree-1", ivory],
    ["a[href='/collections/bags']", "lenga-1", scarlet],
    ["a[href='/collections/skirts']", "saree-1", ivory],
    ["a[href='/collections/coats-jackets']", "newari-1", redGold],
  ] as const;
  $(".hero__title").filter((_, el) => $(el).text().trim().toLowerCase() === "the edit").text("The Wedding Dress");
  $("head").append("<style>@media(max-width:767px){.hero__title{font-size:clamp(1.6rem,9vw,2.4rem)!important;line-height:1.15!important}}</style>");
  $("#block-magazine_8YJwPY").find("*").addBack().contents().filter((_, el) =>
    el.type === "text" && /dresses/i.test((el as { data?: string }).data ?? ""),
  ).each((_, el) => { (el as { data: string }).data = (el as { data: string }).data.replace(/dresses/i, "Saree Set"); });
  for (const [selector, label] of [
    ["a[href='/collections/dresses']", "Saree"],
    ["a[href='/collections/bags']", "Lenga"],
    ["a[href='/collections/skirts']", "Saree"],
    ["a[href='/collections/coats-jackets']", "Traditional Dress"],
  ] as const) {
    $(selector).find("*").addBack().contents().filter((_, el) =>
      el.type === "text" && /dresses|bags|skirts|coats/i.test((el as { data?: string }).data ?? ""),
    ).each((_, el) => {
      (el as { data: string }).data = (el as { data: string }).data
        .replace(/coats(\s*&\s*jackets)?/i, label).replace(/dresses|bags|skirts/i, label);
    });
  }
  for (const [selector, name, piece] of images) {
    const link = $(selector);
    const src = "/editorial/" + name + ".webp";
    link.attr({ href: piece ? piecePath(piece) : collectionPath, title: piece?.name ?? "Bridal collection" });
    link.find("img").removeAttr("srcset data-srcset title").attr({
      src, "data-src": src, alt: piece?.name ?? "Paridhan bridal collection",
    });
  }
}

function productDetail($: CheerioAPI, piece: Piece) {
  const gallery = $(".product--template .product__gallery");
  // Media order: photos with the video after the fifth photo, like the
  // reference gallery (2 large, 3 small, video row, 3 small).
  const media: ({ kind: "photo"; photo: (typeof piece.photos)[number] } | { kind: "video" })[] =
    piece.photos.map((photo) => ({ kind: "photo" as const, photo }));
  if (piece.video) media.splice(Math.min(5, media.length), 0, { kind: "video" });
  for (const selector of [".js-product-slide", ".product__photos-grid-item"]) {
    // Clone gallery slots when a piece has more media than the template.
    while (gallery.find(selector).length < media.length) {
      gallery.find(selector).last().after(gallery.find(selector).last().clone());
    }
    gallery.find(selector).each((i, el) => {
      const slide = $(el);
      const item = media[i];
      if (!item) { slide.remove(); return; }
      if (item.kind === "video" && piece.video) {
        slide.removeAttr("data-fancybox data-src data-thumb");
        slide.html(`<video src="${piece.video.src}" poster="${piece.video.poster}" autoplay muted loop playsinline preload="metadata" aria-label="${piece.name} video" style="width:100%;height:100%;object-fit:cover;display:block"></video>`);
        return;
      }
      const photo = (item as { photo: (typeof piece.photos)[number] }).photo;
      const image = `<img src="${photo.src}" alt="${piece.name} — ${photo.view}" width="762" height="1016" loading="${i < 2 ? "eager" : "lazy"}">`;
      if (slide.find("video").length) {
        slide.removeClass("swiper-slide--video product__photos-grid-item--video");
        if (selector === ".js-product-slide") {
          slide.html('<div class="product__gallery-media product__gallery-media--image" data-fancybox="mobile"></div>');
        } else slide.attr("data-fancybox", "desktop");
      }
      const target = slide.is("[data-fancybox]") ? slide : slide.find("[data-fancybox]").first();
      target.attr({ "data-src": photo.src, "data-thumb": photo.src, "data-fancybox": piece.slug + "-" + selector.slice(1) }).html(image);
    });
  }
  const path = piecePath(piece);
  const enquiry = enquiryLink(piece).replace(/&/g, "&amp;");
  const cta = `<a href="${enquiry}" class="btn btn--primary js-product-button paridhan-enquiry" target="_blank" rel="noopener noreferrer">Enquire on WhatsApp</a>`;
  $(".product__card--header h1.product__title").text(piece.name)
    .append($("<span>").addClass("product__title-color").text(piece.color));
  $(".product__intro").text("Designer bridalwear");
  $(".product__card-price,.product__caracteristiques,.product__payments,.product__ajustement," +
    "#pickup-availability-button,.product--pickup-availability,.reinsurance-v2").remove();
  $("script").filter((_, el) => $(el).text().includes("pickup-availability-button")).remove();
  $(".product__look").html('<a class="cta cta--secondary" href="#paridhan-related">Explore related designs</a>');
  $(".modal--shop-the-look").remove();
  $(".product__accordion-content").first().html($("<div>").append($("<p>").text(piece.description)));
  $(".product__accordion-content").slice(1).closest(".js-accordion").remove();
  $(".product__form").replaceWith(`<div class="product__form paridhan-product-info">
    <p>${piece.description}</p>${cta}</div>`);
  $(".product__sticky-bar-title").text(piece.name);
  $(".product__sticky-bar-inner").children().not(".product__sticky-bar-title").remove();
  $(".product__sticky-bar-inner").append(cta);
  $(".product--template .product__breadcrumbs").removeAttr("itemscope itemtype").attr("aria-label", "Breadcrumb").html(`
    <li><a href="/" class="paridhan-home-link">Home</a></li>
    <li><a href="${collectionPath}">Bridal Collection</a></li>`);
  $("head").append(`<style>
    .product--template .product__breadcrumbs .paridhan-home-link{color:#171717;font-size:.75rem;font-weight:600;text-decoration:underline;text-underline-offset:.18em;padding-block:.35rem}
    @media(min-width:1024px){
      .product--template .product__card{max-width:31rem;padding:2.5rem 2.75rem 3rem;margin-inline:auto}
      .product--template .product__card .product__title{font-size:2.6rem;line-height:1.15;text-align:left;max-width:none;margin:0}
      .product--template .product__intro{text-align:left;margin-top:1.1rem;font-size:.78rem;letter-spacing:.09em}
      .product--template .paridhan-product-info p{font-size:1.02rem;line-height:1.75;margin:1.1rem 0 1.6rem;color:#2b2b2b}
      .product--template .paridhan-enquiry{display:block;width:100%;text-align:center;padding:1.05rem 1.5rem;font-size:.82rem;letter-spacing:.08em}
      .product--template .product__accordions{margin-top:2.2rem}
      .product--template .product__accordion-title{padding-block:1.15rem;font-size:.82rem;letter-spacing:.08em}
      .product--template .product__accordion-content{font-size:.98rem;line-height:1.75;padding-bottom:1.4rem}
    }
  </style>`);
  $(".product--template .nosto_product,.product--template .nosto_sku,script.js-product-json").remove();
  $(".main .section--faq").remove();
  $("head title").first().text(piece.name + " | " + brandName);
  $("head link[rel=canonical]").attr("href", path);
  $("head link[as=image],meta[property^='product:'],meta[property='og:image:width'],meta[property='og:image:height']").remove();
  $("meta[property='og:url']").attr("content", path);
  $("meta[property='og:image'],meta[property='og:image:secure_url'],meta[name='twitter:image']").attr("content", piece.photos[0].src);
  $("meta[property='og:description'],meta[name='description'],meta[name='twitter:description']").attr("content", piece.description);
  $("meta[property='og:image:alt']").attr("content", piece.name);
  $("meta[name='twitter:title']").attr("content", piece.name);
  $("script[type='application/ld+json']").each((_, el) => {
    try {
      const data = JSON.parse($(el).text());
      if (data["@type"] === "Product" || data["@type"] === "BreadcrumbList" || data["@type"] === "FAQPage") $(el).remove();
    } catch { /* Preserve unrelated archived markup. */ }
  });
}

export function applyCollection($: CheerioAPI, piece?: Piece) {
  $(".main [id$=__hero_6dwdbQ], .main .section--products .modal--upsells").remove();
  $(".section--products script[data-layer-select-promotion]").remove();
  $(".product--teaser").each((_, el) => {
    const card = $(el);
    card.find(".product__actions,.product__actions-open,.product__message,.product__material-visual-container,script").remove();
    card.find(".product__header").append(`<div class="product__actions"><div class="product__actions-inner">
      <a href="${collectionPath}" class="product__actions-btn">View product</a></div></div>`);
  });
  $(".js-cycle-text p").filter((_, el) => /extended returns|retours prolongés/i.test($(el).text()))
    .text("Bridal & designer wear in Pokhara");
  editorial($);
  if ($("body").hasClass("template-index")) {
    previews($);
    $("meta[property='og:image'],meta[property='og:image:secure_url']").attr("content", "/editorial/hero.jpg");
    $("meta[property='og:description'],meta[name=description]").attr(
      "content", "Explore custom bridalwear and groomwear from Paridhan Boutique Pokhara.",
    );
    const occasion = $(".main .section--products").last();
    occasion.find(".section__title").text("Bridal Collection");
    covers($, occasion, occasionPieces);
  } else if ($("body").hasClass("template-product") && piece) {
    productDetail($, piece);
    const related = $(".main .section--products").first().attr("id", "paridhan-related");
    related.find(".section__title").text("Explore related designs");
    covers($, related, relatedPieces.filter((p) => p !== piece));
  } else if (!$("html").length && piece) {
    covers($, $.root(), [piece]);
  }
  $("a[href^='/products/'],a[href^='/collections/'],a[href='/collections']").each((_, el) => {
    const link = $(el);
    const href = link.attr("href") ?? "";
    if (href.startsWith("/products/") && !relatedPieces.some(p => piecePath(p) === href)) link.attr("href", collectionPath);
    if (href.startsWith("/collections")) link.attr("href", collectionPath);
  });
  $("meta[property='og:site_name']").attr("content", brandName);
  $("meta[property='og:title']").attr("content", $("head title").first().text());
  $("[title]").each((_, el) => {
    if (/rouje/i.test(el.attribs.title)) $(el).removeAttr("title");
  });
}
