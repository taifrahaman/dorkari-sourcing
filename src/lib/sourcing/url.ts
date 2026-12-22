// src/lib/sourcing/url.ts

export type UrlKind = "listing" | "product" | "unknown";

/**
 * Detect brand adapter id from a URL's hostname.
 * Returns null if the host doesn't match any known adapter.
 */
export function detectBrandFromUrl(raw: string): string | null {
  if (!raw) return null;
  try {
    const host = new URL(raw).hostname.toLowerCase();
    if (host === "vision.com.bd" || host.endsWith(".vision.com.bd")) return "vision";
    if (host === "waltonbd.com" || host.endsWith(".waltonbd.com")) return "walton";
    if (host === "ssgeshop.com" || host.endsWith(".ssgeshop.com")) return "ssg";
    return null;
  } catch {
    return null;
  }
}
export function classifyUrl(raw: string, brand?: string): UrlKind {
  if (!raw) return "unknown";
  try {
    const u = new URL(raw);
    const segs = u.pathname.split("/").filter(Boolean);
    const effectiveBrand = brand || detectBrandFromUrl(raw) || "vision";

    // SSG URL shape:
    //   /product/{slug}   → product (may yield N variants)
    //   /category/{slug}  → listing
    //   /category         → listing
    //   /sitemap.xml      → listing
    if (effectiveBrand === "ssg") {
      if (segs[0] === "product" && segs.length >= 2) return "product";
      if (segs[0] === "category") return "listing";
      if (segs[0] === "sitemap.xml") return "listing";
      return "unknown";
    }

    // Walton URL shape:
    //   /parent                    → parent category (ambiguous, treat as unknown)
    //   /parent/leaf               → leaf category (listing)
    //   /parent/leaf/product-slug  → product detail
    if (effectiveBrand === "walton") {
      if (segs.length === 0) return "unknown";
      if (segs.length === 1) return "unknown";
      if (segs.length === 2) return "listing";
      return "product";
    }

    // Vision (existing logic)
    if (segs[0] === "products") {
      // /products or /products?category=... or /products?page=...
      if (segs.length === 1) return "listing";
      if (u.searchParams.has("category") || u.searchParams.has("page")) {
        return "listing";
      }
      // /products/<slug>
      if (segs.length >= 2) return "product";
      return "unknown";
    }

    // Department/category nav links: /air-conditioning-refrigeration/refrigerators,
    // /home-appliances/fan, /tv-av/televisions, etc.
    if (segs.length >= 2) return "listing";
    return "unknown";
  } catch {
    return "unknown";
  }
}