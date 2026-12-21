import { english, localizeProduct } from "./locale";
import { storefront } from "./storefront";
import { legacyProductPath } from "./collection";
import { brandName, matchingPieces, pieceForPath, piecePath, type Piece } from "./paridhan-catalog";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const CONTENT = path.join(process.cwd(), "content");
let index: Record<string, string> | null = null;
let meta: any = null;
let products: Record<string, any> | null = null;
const htmlCache = new Map<string, string>();

export function loadIndex() {
  if (!index) { try { index = JSON.parse(fs.readFileSync(path.join(CONTENT, "index.json"), "utf8")); } catch { index = {}; } }
  return index!;
}
export function loadMeta() {
  if (!meta) { try { meta = JSON.parse(fs.readFileSync(path.join(CONTENT, "meta.json"), "utf8")); } catch { meta = { redirects: {}, statusOverrides: {} }; } }
  return meta;
}
export function loadProducts() {
  if (!products) { try {
    products = JSON.parse(fs.readFileSync(path.join(CONTENT, "products.json"), "utf8"));
    for (const product of Object.values(products!)) localizeProduct(product);
  } catch { products = {}; } }
  return products!;
}
function readPage(file: string, piece?: Piece): string {
  const key = piece ? file + ":" + piece.slug : file;
  if (!htmlCache.has(key)) {
    if (htmlCache.size > 60) htmlCache.clear();
    htmlCache.set(key, storefront(zlib.gunzipSync(fs.readFileSync(path.join(CONTENT, "pages", file))).toString(), piece));
  }
  return htmlCache.get(key)!;
}
const notFoundHtml = "<!doctype html><html lang='en-NP'><head><meta charset='utf-8'><meta name='viewport' content='width=device-width, initial-scale=1'><title>404 NOT FOUND</title></head><body style='margin:0;min-height:100vh;display:grid;place-items:center;font-family:Georgia,serif;text-align:center'><div><h1 style='font-weight:400;letter-spacing:.08em;margin:0 0 1.5rem'>404 NOT FOUND</h1><button onclick='history.length>1?history.back():location.href=\"/\"' style='font:inherit;padding:.7rem 1.6rem;margin-right:.6rem;background:#111;color:#fff;border:0;cursor:pointer;letter-spacing:.08em'>GO BACK</button><a href='/' style='display:inline-block;padding:.7rem 1.6rem;border:1px solid #111;color:#111;text-decoration:none;letter-spacing:.08em'>CLOSE</a></div></body></html>";
export function getPageHtml(pathname: string, search: string): { html: string; status: number } {
  const idx = loadIndex();
  const piece = pieceForPath(pathname);
  if (piece && idx[legacyProductPath]) return { html: readPage(idx[legacyProductPath], piece), status: 200 };
  if (pathname.startsWith("/products/")) {
    return { html: notFoundHtml, status: 404 };
  }
  const params = new URLSearchParams(pathname === "/search" ? "" : search);
  const candidates: string[] = [];
  if (params.has("page")) candidates.push(`${pathname}?page=${params.get("page")}`);
  if (params.has("view")) candidates.push(`${pathname}?view=${params.get("view")}`);

  candidates.push(pathname, pathname.replace(/\/$/, ""), pathname + "/");
  for (const key of candidates) {
    const file = idx[key];
    if (file) return { html: readPage(file), status: loadMeta().statusOverrides?.[key] ?? 200 };
  }
  return { html: notFoundHtml, status: 404 };
}
/** Extract a Shopify section (<div id="paridhan-section-X">…</div>) with balanced divs. */
export function extractSection(html: string, sectionId: string): string | null {
  const marker = `id="paridhan-section-${sectionId}"`;
  const at = html.indexOf(marker);
  if (at < 0) return null;
  const start = html.lastIndexOf("<div", at);
  if (start < 0) return null;
  let depth = 0, i = start;
  const re = /<div\b|<\/div>/g;
  re.lastIndex = start;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    depth += m[0] === "</div>" ? -1 : 1;
    if (depth === 0) { i = re.lastIndex; break; }
  }
  return html.slice(start, i);
}

// ---- local cart (in-memory, cookie-keyed; nothing leaves this machine) ----
export type CartItem = { variantId: number; quantity: number };
const carts = new Map<string, CartItem[]>();
export function getCartItems(id: string): CartItem[] {
  if (!carts.has(id)) carts.set(id, []);
  return carts.get(id)!;
}
export function variantLookup(variantId: number) {
  for (const p of Object.values(loadProducts())) {
    const v = p.variants.find((v: any) => v.id === variantId);
    if (v) return { product: p, variant: v };
  }
  return null;
}
export function cartJson(id: string) {
  const items = getCartItems(id).map(it => {
    const found = variantLookup(it.variantId);
    const price = found?.variant.price ?? 0;
    return {
      id: it.variantId, variant_id: it.variantId, quantity: it.quantity,
      product_id: found?.product.id ?? null, handle: found?.product.handle ?? "",
      title: found ? `${found.product.title} - ${found.variant.title}` : "",
      product_title: found?.product.title ?? "", variant_title: english(found?.variant.title ?? ""),
      price, final_price: price, original_price: price,
      line_price: price * it.quantity, final_line_price: price * it.quantity,
      original_line_price: price * it.quantity, total_discount: 0,
      image: found?.product.featured_image ?? null, url: found?.product.url ?? "/",
      sku: found?.variant.sku ?? "", requires_shipping: true, taxable: true,
      gift_card: false, properties: {}, discounts: [], line_level_discount_allocations: [],
    };
  });
  const total = items.reduce((s, i) => s + i.line_price, 0);
  return {
    token: id, note: null, attributes: {}, original_total_price: total,
    total_price: total, total_discount: 0,
    item_count: items.reduce((s, i) => s + i.quantity, 0), items,
    requires_shipping: items.length > 0, currency: "NPR", items_subtotal_price: total,
    cart_level_discount_applications: [], checkout_charge_amount: 0,
  };
}
export function predictiveSearch(q: string, limit = 8) {
  return { resources: { results: {
    products: matchingPieces(q).slice(0, limit).map((p) => ({
      title: p.name, handle: p.slug, url: piecePath(p),
      featured_image: { url: p.photos[0].src, alt: p.name },
      image: p.photos[0].src, vendor: brandName, type: "Occasionwear", tags: [], variants: [],
    })),
    collections: [], pages: [], articles: [],
  } } };
}

let cards: Record<string, string> | null = null;
export function loadCards() {
  if (!cards) {
    try { cards = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(CONTENT, "cards.json.gz"))).toString()); }
    catch { cards = {}; }
  }
  return cards!;
}
export function predictiveSection(q: string): string {
  const card = loadCards().product1;
  const hits = card ? matchingPieces(q).slice(0, 10) : [];
  if (!hits.length)
    return '<div id="paridhan-section-predictive-search-results" class="paridhan-section"><div class="drawer__suggestions-empty js-predictive-search-empty">No matching designs</div></div>';
  const options = hits.map((p) => storefront(card, p).replace(/<script[\s\S]*?<\/script>/g, "")).join("");
  return `<div id="paridhan-section-predictive-search-results" class="paridhan-section"><div class="drawer__suggestions-title">Suggestions</div><div class="drawer__suggestions-grid">${options}</div></div>`;
}
