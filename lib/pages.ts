import { english, localizeProduct } from "./locale";
import { storefront } from "./storefront";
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
function readPage(file: string): string {
  if (!htmlCache.has(file)) {
    if (htmlCache.size > 60) htmlCache.clear();
    htmlCache.set(file, storefront(zlib.gunzipSync(fs.readFileSync(path.join(CONTENT, "pages", file))).toString()));
  }
  return htmlCache.get(file)!;
}
export function getPageHtml(pathname: string, search: string): { html: string; status: number } {
  const idx = loadIndex();
  const params = new URLSearchParams(pathname === "/search" ? "" : search);
  const candidates: string[] = [];
  if (params.has("page")) candidates.push(`${pathname}?page=${params.get("page")}`);
  if (params.has("view")) candidates.push(`${pathname}?view=${params.get("view")}`);

  candidates.push(pathname, pathname.replace(/\/$/, ""), pathname + "/");
  for (const key of candidates) {
    const file = idx[key];
    if (file) return { html: readPage(file), status: loadMeta().statusOverrides?.[key] ?? 200 };
  }
  const nf = idx["__404__"];
  if (nf) return { html: readPage(nf), status: 404 };
  return { html: "<!doctype html><html lang='en-NP'><body><h1>Page not found</h1></body></html>", status: 404 };
}
/** Extract a Shopify section (<div id="shopify-section-X">…</div>) with balanced divs. */
export function extractSection(html: string, sectionId: string): string | null {
  const marker = `id="shopify-section-${sectionId}"`;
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
  const needle = q.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const hits = Object.values(loadProducts()).filter((p: any) =>
    (p.title + " " + p.handle + " " + (p.type || "")).toLowerCase()
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "").includes(needle)).slice(0, limit);
  return {
    resources: {
      results: {
        products: hits.map((p: any) => ({
          id: p.id, title: p.title, handle: p.handle, url: p.url,
          price: (p.price / 100).toFixed(2), price_min: (p.price / 100).toFixed(2),
          price_max: (p.price / 100).toFixed(2), compare_at_price_min: p.compare_at_price ? (p.compare_at_price / 100).toFixed(2) : null,
          available: p.available, featured_image: { url: p.featured_image, alt: p.title },
          image: p.featured_image, vendor: "3 Sisters Fashion", type: p.type || "", tags: p.tags || [],
          variants: p.variants.map((v: any) => ({ id: v.id, title: v.title, price: (v.price / 100).toFixed(2), available: v.available })),
        })),
        collections: [], pages: [], articles: [],
      },
    },
  };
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
  const needle = q.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const allCards = loadCards();
  const hits = Object.values(loadProducts()).filter((p: any) =>
    (p.title + " " + p.handle + " " + (p.type || "")).toLowerCase()
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "").includes(needle))
    .filter((p: any) => allCards[p.handle]).slice(0, 10);
  if (!hits.length)
    return `<div id="shopify-section-predictive-search-results" class="shopify-section"><div class="drawer__suggestions-empty js-predictive-search-empty">No results for “${q.replace(/</g, "")}”</div></div>`;
  return `<div id="shopify-section-predictive-search-results" class="shopify-section"><div class="drawer__suggestions-title">Suggestions</div><div class="drawer__suggestions-grid">${hits.map((p: any) => storefront(allCards[p.handle]).replace(/<script[\s\S]*?<\/script>/g, "")
      .replace(/src="data:image[^"]*"/g, "").replace(/data-src=/g, "src=").replace(/data-srcset=/g, "srcset=")).join("")}</div></div>`;
}
