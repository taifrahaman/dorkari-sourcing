// src/lib/sourcing/url.ts

export type UrlKind = "listing" | "product" | "unknown";

export function classifyUrl(raw: string): UrlKind {
  if (!raw) return "unknown";
  try {
    const u = new URL(raw);
    const segs = u.pathname.split("/").filter(Boolean);

    // /products/... is Vision's product-catalog namespace.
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
    // Any path with at least two segments is treated as a listing.
    // Single-segment pages (/cart, /signin, /store, /blogs) stay unknown.
    if (segs.length >= 2) return "listing";

    return "unknown";
  } catch {
    return "unknown";
  }
}
