import { legacyProductPath } from "@/lib/collection";
import { brandName, collectionPath, peach, piecePath } from "@/lib/paridhan-catalog";
import { money } from "@/lib/locale";
import { NextRequest } from "next/server";
import crypto from "node:crypto";
import {
  getPageHtml, loadMeta, loadProducts, extractSection,
  getCartItems, cartJson, variantLookup, predictiveSearch,
} from "@/lib/pages";

export const dynamic = "force-dynamic";

const HTML = { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" };
const JSONH = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" };

function cartId(req: NextRequest): { id: string; setCookie?: string } {
  const existing = req.cookies.get("sisters_demo_bag")?.value;
  if (existing) return { id: existing };
  const id = crypto.randomUUID();
  return { id, setCookie: `sisters_demo_bag=${id}; Path=/; HttpOnly; SameSite=Lax` };
}
function jsonRes(data: any, status = 200, setCookie?: string) {
  return new Response(JSON.stringify(data), {
    status, headers: { ...JSONH, ...(setCookie ? { "set-cookie": setCookie } : {}) },
  });
}

/** Cart drawer lines section (theme fetches /?section_id=cart-lines and
 *  injects firstElementChild.innerHTML into .js-cart-lines). Line markup
 *  follows the theme's product--miniline classes + JS hooks
 *  (.js-cart-line, .js-cart-line-quantity-input#updates_<id>,
 *  .js-cart-remove-line[data-value]). */
function cartLinesSection(id: string): string {
  const cart = cartJson(id);
  const lines = cart.items.map((it: any) => `
    <div class="product product--line js-cart-line">
      <a class="product__image" href="${it.url}"><img src="${it.image || ""}" alt="${it.product_title}" loading="lazy"></a>
      <div class="product__content">
        <a class="product__title" href="${it.url}">${it.product_title}</a>
        <ul class="product__options"><li>${it.variant_title}</li></ul>
        <div class="product__actions">
          <div class="product__quantity">
            <button type="button" class="product__quantity-action" aria-label="Decrease quantity" onclick="var i=this.parentNode.querySelector('input');i.value=Math.max(0,+i.value-1);i.dispatchEvent(new Event('change',{bubbles:true}))">−</button>
            <input type="number" id="updates_${it.variant_id}" class="product__quantity-input js-cart-line-quantity-input" value="${it.quantity}" min="0" aria-label="Quantity">
            <button type="button" class="product__quantity-action" aria-label="Increase quantity" onclick="var i=this.parentNode.querySelector('input');i.value=+i.value+1;i.dispatchEvent(new Event('change',{bubbles:true}))">+</button>
          </div>
          <div class="product__remove"><button type="button" class="js-cart-remove-line" data-value="${it.variant_id}">Remove</button></div>
        </div>
        <div class="product__price"><span class="product__price-total-final">${money(it.line_price)}</span></div>
      </div>
    </div>`).join("");
  return `<div id="paridhan-section-cart-lines" class="paridhan-section">${lines}</div>`;
}

export async function GET(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  const params = req.nextUrl.searchParams;
  const { id, setCookie } = cartId(req);

  if (pathname.startsWith("/apps/")) return jsonRes({});
  if (pathname === "/cart.js") return jsonRes(cartJson(id), 200, setCookie);
  if (pathname === "/search/suggest.json" || pathname === "/search/suggest") {
    const q = params.get("q") || "";
    if (params.get("section_id")) {
      // theme expects an HTML section of product cards
      const { predictiveSection } = await import("@/lib/pages");
      return new Response(predictiveSection(q), { headers: HTML });
    }
    return jsonRes(predictiveSearch(q));
  }
  const productJs = /^\/products\/([^/]+)\.js$/.exec(pathname);
  if (productJs) {
    const p = loadProducts()[productJs[1]];
    if (!p) return jsonRes({ error: "not found" }, 404);
    return jsonRes({ ...p, variants: p.variants.map((v: any) => ({ ...v, option1: v.title })) });
  }
  if (pathname.startsWith("/checkout") || pathname.startsWith("/checkouts")) {
    return new Response(`<!doctype html><html lang="en-NP"><head><meta charset="utf-8">
      <title>Checkout | ${brandName}</title><style>body{font-family:Georgia,serif;background:#fbf7f3;color:#1a1a1a;display:grid;place-items:center;min-height:100vh;margin:0}main{text-align:center;max-width:34rem;padding:2rem}a{color:inherit}</style></head>
      <body><main><h1>${brandName}</h1><p>Checkout is disabled in this demo. No order was placed.</p>
      <p><a href="/#cart">Return to bag</a> · <a href="/">Home</a></p></main></body></html>`,
      { headers: HTML });
  }
  if (pathname.endsWith(".atom") || pathname.endsWith(".xml") && pathname !== "/sitemap.xml") {
    return new Response("", { status: 404, headers: HTML });
  }
  // Keep the old demo URL working without sending every product to it.
  if ([legacyProductPath, legacyProductPath + "/", "/products/product-1", "/products/product-1/"].includes(pathname)) {
    return new Response(null, { status: 307, headers: { location: piecePath(peach) } });
  }
  if (/^\/collections(\/|$)/.test(pathname) || pathname === "/products") {
    return new Response(null, { status: 307, headers: { location: collectionPath } });
  }
  const redirect = loadMeta().redirects?.[pathname];
  if (redirect && !params.has("section_id") && !params.has("view")) {
    return new Response(null, { status: redirect[0], headers: { location: redirect[1] + search } });
  }
  // modal views mirrored per product (?view=modal-…)
  const page = getPageHtml(pathname, search);
  const sectionId = params.get("section_id");
  if (sectionId) {
    if (sectionId === "cart-lines") return new Response(cartLinesSection(id), { headers: HTML });
    if (sectionId === "predictive-search-results") {
      const { predictiveSection } = await import("@/lib/pages");
      return new Response(predictiveSection(params.get("q") || ""), { headers: HTML });
    }
    const section = extractSection(page.html, sectionId);
    if (section) return new Response(section, { headers: HTML });
    return new Response(`<div id="paridhan-section-${sectionId}" class="paridhan-section"></div>`, { headers: HTML });
  }
  if (params.get("view") === "modal-options" && pathname.startsWith("/products/")) {
    const p = loadProducts()[pathname.split("/")[2]];
    return new Response(`<div class="modal__outer"><div class="modal__overlay js-modal-close"></div>
      <div class="modal__content"><button type="button" class="modal__close js-modal-close" aria-label="Close"></button>
      <div class="modal__body"><div class="modal__product-options" data-product-id="${p?.id ?? ""}">
      <div class="modal__product-options-add"></div></div></div></div></div>`, { headers: HTML });
  }
  // The archived documents always start with an empty bag. Notify the original
  // theme after it mounts, without putting a visitor's items in the page cache.
  let html = page.html;
  if (!setCookie && getCartItems(id).length && html.includes('drawer--cart')) {
    const cart = JSON.stringify(cartJson(id)).replaceAll("<", "\\u003c");
    const sync = `<script>window.addEventListener("DOMContentLoaded", function () {
      document.dispatchEvent(new CustomEvent("cart-utilities:update:success", {
        detail: {cart: ${cart}}
      }));
    });</script>`;
    html = html.replace("</body>", () => sync + "</body>");
  }
  return new Response(html, { status: page.status, headers: HTML });
}

async function readBody(req: NextRequest): Promise<Record<string, any>> {
  const ct = req.headers.get("content-type") || "";
  try {
    if (ct.includes("application/json")) return await req.json();
    const fd = await req.formData();
    const out: Record<string, any> = {};
    fd.forEach((v, k) => { out[k] = typeof v === "string" ? v : ""; });
    return out;
  } catch { return {}; }
}

export async function POST(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const { id, setCookie } = cartId(req);
  const body = await readBody(req); // local only: never logged, never forwarded
  const items = getCartItems(id);
  const back = () => {
    const ref = req.headers.get("referer");
    let loc = "/";
    try { if (ref) loc = new URL(ref).pathname; } catch {}
    return new Response(null, { status: 302, headers: { location: loc, ...(setCookie ? { "set-cookie": setCookie } : {}) } });
  };

  if (pathname === "/cart/add.js" || pathname === "/cart/add") {
    const adds = Array.isArray(body.items) ? body.items : [body];
    let last: any = null;
    for (const a of adds) {
      const vid = Number(a.id);
      const qty = Math.max(1, Number(a.quantity || 1));
      if (!vid || !variantLookup(vid)) continue;
      const ex = items.find(i => i.variantId === vid);
      if (ex) ex.quantity += qty; else items.push({ variantId: vid, quantity: qty });
      last = cartJson(id).items.find((i: any) => i.variant_id === vid);
    }
    if (pathname === "/cart/add") return new Response(null, { status: 302, headers: { location: "/#cart", ...(setCookie ? { "set-cookie": setCookie } : {}) } });
    if (!last) return jsonRes({ status: 422, message: "Variant not found", description: "Variant not found" }, 422, setCookie);
    return jsonRes({ ...last, items: [last] }, 200, setCookie);
  }
  if (pathname === "/cart/change.js" || pathname === "/cart/update.js" || pathname === "/cart/clear.js") {
    if (pathname === "/cart/clear.js") items.length = 0;
    else if (body.updates && typeof body.updates === "object") {
      for (const [vid, qty] of Object.entries(body.updates)) {
        const it = items.find(i => i.variantId === Number(vid));
        if (it) it.quantity = Number(qty);
      }
      for (let i = items.length - 1; i >= 0; i--) if (items[i].quantity <= 0) items.splice(i, 1);
    } else if (body.id || body.line) {
      const it = body.line ? items[Number(body.line) - 1] : items.find(i => i.variantId === Number(body.id));
      if (it) it.quantity = Number(body.quantity ?? it.quantity);
      for (let i = items.length - 1; i >= 0; i--) if (items[i].quantity <= 0) items.splice(i, 1);
    }
    return jsonRes(cartJson(id), 200, setCookie);
  }
  if (pathname === "/cart") {
    // drawer checkout submit (name=checkout) or cart form update
    if ("checkout" in body) return new Response(null, { status: 302, headers: { location: "/checkout" } });
    return back();
  }
  // localization, account, contact, newsletter, search…: local no-op
  if (pathname === "/localization" || pathname.startsWith("/account") ||
      pathname === "/contact" || pathname.startsWith("/__local") ||
      pathname.startsWith("/pages/") || pathname === "/search") {
    if ((req.headers.get("content-type") || "").includes("application/json"))
      return jsonRes({ ok: true, local: true }, 200, setCookie);
    return back();
  }
  return jsonRes({ ok: true, local: true }, 200, setCookie);
}
