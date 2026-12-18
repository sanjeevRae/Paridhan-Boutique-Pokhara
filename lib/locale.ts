import dictionary from "./english.json";

// Prices in the archive are EUR cents. Use one fixed demo conversion for the
// rendered page, product options, search results and the existing local bag.
const rupeesPerEuro = 170;
export const npr = (cents: number) => Math.round(cents * rupeesPerEuro);
const amount = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
export const money = (paisa: number) => "Rs. " + amount.format(paisa / 100);
const words = new Map<string, string>(Object.entries(dictionary));

const clothing: Record<string, string> = {
  Robe: "Dress",
  Pull: "Sweater",
  Veste: "Jacket",
  Manteau: "Coat",
  Top: "Top",
  Bottines: "Ankle Boots",
  Bottes: "Boots",
  Pantalon: "Trousers",
  Jean: "Jeans",
  Chemise: "Shirt",
  Body: "Bodysuit",
  Sac: "Bag",
  Jupe: "Skirt",
  Ceinture: "Belt",
  Escarpins: "Pumps",
  Culotte: "Briefs",
  Haut: "Top",
  "Soutien-gorge": "Bra",
  Cardigan: "Cardigan",
  Blouse: "Blouse",
  Chaussettes: "Socks",
  Débardeur: "Tank Top",
  Barrette: "Hair Clip",
  Chouchou: "Scrunchie",
  Bougie: "Candle",
  Portefeuille: "Wallet",
  "Porte-clés": "Keyring",
  "T-shirt": "T-shirt",
  Ballerines: "Ballet Flats",
  Foulard: "Scarf",
  "Boucles d’oreilles": "Earrings",
  Cagoule: "Balaclava",
  Parka: "Parka",
  Chapeau: "Hat",
  Pince: "Hair Clip",
  Bracelet: "Bracelet",
  Collier: "Necklace",
  Tanga: "Thong",
  "TIRAGE PHOTO": "Photo Print",
  Sandales: "Sandals",
  Panier: "Basket Bag",
  Nuisette: "Slip Dress",
  "Porte-cartes": "Cardholder",
  Mocassins: "Loafers",
  Gilet: "Vest",
  Broche: "Brooch",
  Pinceau: "Brush",
  Legging: "Leggings",
  "Sweat-shirt": "Sweatshirt",
  Brassière: "Bralette",
  Bague: "Ring",
  Capuche: "Hood",
  Bonnet: "Beanie",
  "Tour de cou": "Neck Warmer",
  Col: "Collar",
  Bandeau: "Headband",
  Étui: "Case",
};
const namedStyle = new RegExp("^(" + Object.keys(clothing).join("|") + ") ([A-ZÀ-Ý0-9 '-]{2,})$");

export function english(text: string): string {
  const key = text.trim().replace(/\s+/g, " ");
  if (!key) return text;
  if (/^.+ \/ (\d+|[XSML]+|TU)$/.test(key)) return key.split(" / ").map(english).join(" / ");
  if (/^Voir les [0-9]+ produits$/.test(key))
    return key.replace("Voir les", "View").replace("produits", "products");
  if (/^sur [0-9]+ articles$/.test(key)) return key.replace("sur", "of").replace("articles", "items");
  const style = key.match(namedStyle);
  let result = style ? style[2] + " " + clothing[style[1]] : (words.get(key) ?? key);
  if (key.includes("€")) {
    result = key
      .replace(/(\d+(?:[ .,]\d{3})*(?:,\d{1,2})?)\s*€/g, (_, value: string) =>
        money(npr(Math.round(Number(value.replace(/[ .]/g, "").replace(",", ".")) * 100))),
      )
      .replace(/^Dès /i, "From ")
      .replace(/^ou /i, "or ");
  }
  if (result === key) return text;
  return text.replace(text.trim(), () => result);
}

export function localizeProduct(p: any) {
  for (const item of [p, ...p.variants]) {
    for (const field of [
      "price",
      "price_min",
      "price_max",
      "compare_at_price",
      "compare_at_price_min",
      "compare_at_price_max",
    ]) {
      if (typeof item[field] === "number") item[field] = npr(item[field]);
    }
  }
  p.title = english(p.title);
  if (p.type) p.type = english(p.type);
  // Keep option values, handles, image URLs and IDs identical to the original
  // form inputs. The theme uses those raw values to resolve a selected size.
  return p;
}
