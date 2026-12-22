// src/lib/sourcing/category-mapping.ts

/**
 * Vision breadcrumb → Dorkari Jinish category mapping.
 *
 * The website's categories are seeded from
 * dorkari-jinish-bd/scripts/seed-data/seed-categories.json.
 *
 * Keys are lowercased, trimmed *leaf* breadcrumb names (last non-"Home"
 * segment). Values are target slugs on the website.
 *
 * Slugs that already exist in seed-categories.json get resolved by the
 * import service. Slugs that don't exist get auto-created because the
 * wizard defaults to `createMissingCategories: true` — and we supply
 * `category_name_en` / `category_name_bn` so they get proper names.
 */

const VISION_CATEGORY_MAP: Record<string, string> = {
  // ── Existing website categories (from seed-categories.json) ──
  "fan": "fans",
  "fans": "fans",
  "ceiling fan": "fans",
  "table fan": "fans",
  "rechargeable fan": "fans",
  "electric iron": "irons",
  "electric irons": "irons",
  "irons": "irons",
  "water purifier": "water-purifiers",
  "water purifiers": "water-purifiers",
  "kitchen appliances": "kitchen-appliances",
  "trimmer": "trimmers",
  "trimmers": "trimmers",
  "multi plug": "multi-plugs",
  "multi plugs": "multi-plugs",

  // ── Categories to be auto-created on first import ──
  "refrigerator": "refrigerators",
  "refrigerators": "refrigerators",
  "fridge": "refrigerators",
  "air conditioner": "air-conditioners",
  "air conditioners": "air-conditioners",
  "television": "televisions",
  "televisions": "televisions",
  "washing machine": "washing-machines",
  "washing machines": "washing-machines",
  "air cooler": "air-coolers",
  "air coolers": "air-coolers",
  "sound system": "sound-systems",
  "sound systems": "sound-systems",
  "chest freezer": "chest-freezers",
  "chest freezers": "chest-freezers",
  "ice cream freezer": "ice-cream-freezers",
  "ice cream freezers": "ice-cream-freezers",
  "microwave oven": "microwave-ovens",
  "microwave ovens": "microwave-ovens",
  "rice cooker": "rice-cookers",
  "rice cookers": "rice-cookers",
  "blender": "blenders",
  "blenders": "blenders",
  "juice extractor": "juice-extractors",
  "juice extractors": "juice-extractors",
  "electric kettle": "electric-kettles",
  "electric kettles": "electric-kettles",
  "induction cooker": "induction-cookers",
  "induction cookers": "induction-cookers",
  "gas stove": "gas-stoves",
  "gas stoves": "gas-stoves",

    // ── SSG eShop categories ──
  "switches & sockets": "switches-sockets",
  "switches and sockets": "switches-sockets",
  "switches-sockets": "switches-sockets",
  "accessories": "accessories",
  "cables": "cables",

  "gadgets": "gadgets",
  "home appliances": "home-appliances",
  "home-appliances": "home-appliances",
  "lightings": "lightings",
  "mobilephone": "mobilephone",
  "smart home solutions": "smart-home-solutions",
  "smart-home-solutions": "smart-home-solutions",
  "solar": "solar",
};

export interface MappedCategory {
  /** Target slug on the website. */
  slug: string;
  /** English display name (used if the category must be created). */
  nameEn: string;
  /** Bangla display name (falls back to English — Vision has no Bangla). */
  nameBn: string;
}

function slugifyLeaf(leaf: string): string {
  return leaf
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/**
 * Map a raw breadcrumb like ["Home", "Air Conditioning", "Refrigerators"]
 * to a website category. Uses the leaf segment as the lookup key.
 *
 * Unknown categories fall back to a slugified leaf so the wizard can
 * create them with the same name (admin can rename later).
 */
export function mapCategory(breadcrumb: string[]): MappedCategory {
  const cleaned = (breadcrumb ?? [])
    .map((b) => (b ?? "").trim())
    .filter((b) => b && b.toLowerCase() !== "home");

  const leaf = cleaned[cleaned.length - 1] ?? "";

  if (!leaf) {
    return {
      slug: "uncategorized",
      nameEn: "Uncategorized",
      nameBn: "Uncategorized",
    };
  }

  const normalized = leaf.toLowerCase().trim();
  const slug = VISION_CATEGORY_MAP[normalized] ?? slugifyLeaf(leaf);

  if (!slug) {
    return {
      slug: "uncategorized",
      nameEn: "Uncategorized",
      nameBn: "Uncategorized",
    };
  }

  return {
    slug,
    nameEn: leaf,
    nameBn: leaf,
  };
}