import { boutiqueContact } from "./paridhan-contact";

export const brandName = "Paridhan Boutique Pokhara";

export type Piece = {
  slug: string;
  name: string;
  color: string;
  description: string;
  photos: readonly { src: string; view: string }[];
  video?: { src: string; poster: string };
};

const photo = (filename: string, view: string) => ({ src: "/editorial/" + filename + ".webp", view });

export const peach: Piece = {
  slug: "purple-lilac-lehenga",
  name: "Purple & Lilac Lehenga",
  color: "Purple and lilac",
  description: "A purple and lilac lehenga with floral embroidery and sequin detailing, a sweetheart-neckline blouse and a sheer lilac dupatta with pearl tassel edging.",
  photos: [
    photo("purple-1", "Front view"), photo("purple-2", "Side view"),
    photo("purple-3", "Back view"), photo("purple-4", "Full-length portrait"),
    photo("purple-5", "Blouse detail"), photo("purple-6", "Seated portrait"),
    photo("purple-7", "Embroidery detail"), photo("purple-8", "Courtyard portrait"), photo("purple-9", "Flat lay"),
  ],
  video: { src: "/editorial/purple-video.mp4", poster: "/editorial/purple-video-poster.jpg" },
};
export const redGold: Piece = {
  slug: "traditional-newari-dress",
  name: "Traditional Newari Dress",
  color: "Black and red",
  description: "A traditional Newari dress in black with woven pattern, red waistband and red hem, styled with a red bead necklace and gold bangles.",
  photos: [
    photo("newari-1", "Front view"), photo("newari-2", "Back view in motion"),
    photo("newari-3", "Bodice and necklace detail"), photo("newari-4", "Full-length portrait"),
    photo("newari-5", "Side view"), photo("newari-6", "Walking view"),
    photo("newari-7", "Waistband detail"), photo("newari-8", "Back view"),
    photo("newari-9", "Dress front"),
  ],
  video: { src: "/editorial/newari-video.mp4", poster: "/editorial/newari-video-poster.jpg" },
};
export const scarlet: Piece = {
  slug: "red-lenga-set",
  name: "Red Lenga Set",
  color: "Deep red",
  description: "A deep red lenga set covered in shimmering sequin work, with a sweetheart-neckline blouse, sheer embellished sleeves and an open back with dori tassels. The flared skirt pairs with a sheer dupatta finished with a pearl-edged border and hanging latkans. Made for weddings, receptions and festive celebrations. Enquire on WhatsApp for price, colour options and custom stitching.",
  photos: [
    photo("lenga-1", "Front view"), photo("lenga-2", "Open back view"),
    photo("lenga-3", "Seated portrait"), photo("lenga-4", "Blouse detail"),
    photo("lenga-5", "Full-length portrait"), photo("lenga-6", "Dupatta detail"),
    photo("lenga-7", "Twirl view"), photo("lenga-8", "Sequin detail"), photo("lenga-9", "Flat lay"),
  ],
  video: { src: "/editorial/lenga-video.mp4", poster: "/editorial/lenga-video-poster.jpg" },
};
export const ivory: Piece = {
  slug: "saree-set",
  name: "Saree Set",
  color: "Bridal red and gold",
  description: "A bridal red saree set with rich gold floral embroidery, sequin detailing and an ornate embroidered border. The full-sleeve blouse has a deep open back with tie-up dori and tassels, paired with a sheer embroidered drape. A timeless choice for weddings and festive celebrations. Enquire on WhatsApp for price, colour options and custom stitching.",
  photos: [
    photo("saree-1", "Front view"), photo("saree-2", "Blouse and necklace detail"),
    photo("saree-3", "Back view"), photo("saree-4", "Embroidery detail"),
    photo("saree-5", "Open back detail"), photo("saree-6", "Full-length portrait"),
    photo("saree-7", "Drape in motion"), photo("saree-8", "Side portrait"),
    photo("saree-9", "Flat lay"),
  ],
  video: { src: "/editorial/saree-video.mp4", poster: "/editorial/saree-video-poster.jpg" },
};
export const veil: Piece = {
  slug: "royal-blue-saree",
  name: "Royal Blue Saree",
  color: "Royal blue",
  description: "A royal blue saree with a flowing sheer drape and delicate sequin vine embroidery across the pallu. The satin blouse has sheer full sleeves, a sweetheart neckline and an open back with lace-up dori and tassels. Elegant for receptions, parties and festive evenings. Enquire on WhatsApp for price, colour options and custom stitching.",
  photos: [
    photo("blue-1", "Front view"), photo("blue-2", "Blouse and embroidery detail"),
    photo("blue-3", "Open back view"), photo("blue-4", "Seated portrait"),
    photo("blue-5", "Back drape view"), photo("blue-6", "Walking view"),
    photo("blue-7", "Drape in motion"), photo("blue-8", "Seated on bench"),
    photo("blue-9", "Flat lay"),
  ],
  video: { src: "/editorial/blue-video.mp4", poster: "/editorial/blue-video-poster.jpg" },
};

export const pieces = [redGold, scarlet, peach, ivory, veil] as const;
export const piecePath = (piece: Piece) => "/products/" + piece.slug;
export const pieceForPath = (path: string) => pieces.find((piece) => piecePath(piece) === path.replace(/\/$/, ""));
export const collectionPath = "/#paridhan-collection";
export const enquiryLink = (piece: Piece) =>
  boutiqueContact.whatsapp + "?text=" + encodeURIComponent("Hi Paridhan Boutique Pokhara, I'd like to enquire about the " + piece.name + ".");
export const matchingPieces = (query: string) => {
  const words = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  return pieces.filter((p) => words.every((word) => (p.name + " " + p.description + " " + p.color).toLowerCase().includes(word)));
};
