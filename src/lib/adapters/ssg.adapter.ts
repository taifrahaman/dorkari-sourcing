// src/lib/adapters/ssg.adapter.ts
//
// SSG eShop is a Next.js Pages Router storefront. Product data lives in
// __NEXT_DATA__ (props.pageProps.product) — the page structure, skus,
// specifications, categories, and images are all there. Only the long
// description lives in an XHR: GET /api/v1/product/storefront/product-details/{slug}
// returning { longDescription: "<p>…</p>" }.
//
// SSG's product URLs are **series** pages with multiple sellable SKUs
// (variant attributes like "1 Gang 1 Way Switch"). The pipeline is
// 1 URL → N RawProducts via the optional extractProducts() hook on
// BrandAdapter. Walton/Vision don't implement it and are unaffected.
//
// URL shape:
//   /product/{slug}   → product (may yield N variants)
//   /category/{slug}  → listing
//   /sitemap.xml      → listing (all products)

import * as cheerio from "cheerio";
import type { NetworkEntry, RawProduct, SpecPair } from "@/lib/core/types";
import { calculatePricing } from "@/lib/core/pricing";
import type { BrandAdapter } from "./types";

const SSG_BASE_URL = "https://ssgeshop.com";
const SSG_CDN_BASE = "https://ssgeshop.s3.ap-south-1.amazonaws.com/ssg/";

interface SsgAttribute {
  id: number;
  key: string;
  value: string;
}

interface SsgSku {
  id: number;
  sku: string;
  customSku?: string | null;
  images?: string | null;
  price: number;
  discountedPrice: number;
  stockQuantity: number;
  stockOut: boolean;
  status: string;
  attributes: SsgAttribute[];
}

interface SsgSpecification {
  id: number;
  key: string;
  value: string;
  isTitle: boolean;
}

interface SsgCategory {
  id: number;
  name: string;
  slug: string;
}

interface SsgProduct {
  id: number;
  name: string;
  slug: string;
  sku: string;
  brand?: { id?: number; name?: string } | null;
  categories?: SsgCategory[];
  specifications?: SsgSpecification[];
  skus?: SsgSku[];
  warranty?: string | number | null;
  warrantyPolicy?: string | null;
}

function parseNextData(html: string): SsgProduct | null {
  const $ = cheerio.load(html);
  const script = $("script#__NEXT_DATA__").first();
  if (!script.length) return null;
  try {
    const data = JSON.parse(script.html() ?? "");
    return (data?.props?.pageProps?.product as SsgProduct) ?? null;
  } catch {
    return null;
  }
}

function stripDescriptionHtml(html: string): string {
  const $ = cheerio.load(html);
  $("br").replaceWith("\n");
  // The DOM version of the description uses <p> blocks; the XHR version
  // uses <br>. Append a newline to every <p> so .text() keeps paragraph
  // boundaries instead of running them into one line.
  $("p").each((_, el) => {
    $(el).append("\n");
  });
  return $.root()
    .text()
    .split(/\r?\n/)
    .map((l) => l.replace(/[ \t]+/g, " ").trim())
    .filter(Boolean)
    .join("\n");
}
function extractDescriptionFromNetwork(network: NetworkEntry[]): string | undefined {
  const entry = network.find((n) => n.url.includes("/product-details/"));
  if (!entry?.body) return undefined;
  try {
    const parsed = JSON.parse(entry.body) as { longDescription?: string };
    if (typeof parsed.longDescription === "string" && parsed.longDescription.trim()) {
      return stripDescriptionHtml(parsed.longDescription) || undefined;
    }
  } catch {
    // ignore malformed
  }
  return undefined;
}

function extractDescriptionFromDom(html: string): string | undefined {
  const $ = cheerio.load(html);
  // SSG SSR-renders the description inside a container whose id looks
  // like `product-description-id-<numericId>`; inside it is a
  // `.html-content` div. This is always present in the SSR HTML, so we
  // don't depend on the XHR being captured before the page closes.
  const container = $('[id^="product-description-id-"] .html-content').first();
  if (!container.length) return undefined;
  return stripDescriptionHtml(container.html() ?? "") || undefined;
}

function resolveImageUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  return SSG_CDN_BASE + path.replace(/^\/+/, "");
}

function extractSsgProducts(
  html: string,
  network: NetworkEntry[],
  sourceUrl: string,
): RawProduct[] {
  const product = parseNextData(html);
  if (!product) {
    throw new Error("SSG adapter: __NEXT_DATA__ product not found");
  }
  const skus = product.skus ?? [];
  if (skus.length === 0) {
    throw new Error("SSG adapter: product has no SKUs");
  }

   const descriptionText =
    extractDescriptionFromDom(html) ?? extractDescriptionFromNetwork(network);
  const brandText = product.brand?.name?.trim() || "SSG";
  const categoryBreadcrumb = (product.categories ?? [])
    .map((c) => (c.name ?? "").trim())
    .filter(Boolean);

  // Shared specs (non-empty). isTitle rows are section headers — skip them
  // rather than emit empty labelled rows.
  const baseSpecs: SpecPair[] = [];
  for (const spec of product.specifications ?? []) {
    if (spec.isTitle) continue;
    const key = (spec.key ?? "").replace(/\s+/g, " ").trim();
    const value = (spec.value ?? "").trim();
    if (key && value) baseSpecs.push({ label: key, value });
  }
  if (product.warranty) {
    baseSpecs.push({ label: "Warranty", value: String(product.warranty).trim() });
  }
  if (product.warrantyPolicy) {
    baseSpecs.push({
      label: "Warranty Policy",
      value: String(product.warrantyPolicy).trim(),
    });
  }

  const now = new Date().toISOString();
  const products: RawProduct[] = [];

  for (const sku of skus) {
    const sourceItemCode = (sku.customSku || sku.sku || "").trim();
    if (!sourceItemCode) continue;

    const attrs = sku.attributes ?? [];
    const variantSuffix = attrs
      .map((a) => a.value?.trim())
      .filter(Boolean)
      .join(" / ");
    const title = variantSuffix ? `${product.name} - ${variantSuffix}` : product.name;

    const { priceText, comparePriceText, costPriceText } = calculatePricing(sku.price);

    let stockText: string;
    if (sku.stockOut || sku.status !== "active") stockText = "Out of Stock";
    else if (sku.stockQuantity > 0) stockText = "In Stock";
    else stockText = "Out of Stock";

    const imageUrls: string[] = [];
    if (sku.images) {
      for (const img of sku.images.split(",").map((s) => s.trim()).filter(Boolean)) {
        imageUrls.push(resolveImageUrl(img));
      }
    }

    // Variant attributes become spec rows on top of the shared base specs.
    const specPairs: SpecPair[] = [...baseSpecs];
    for (const attr of attrs) {
      const key = (attr.key ?? "").trim();
      const value = (attr.value ?? "").trim();
      if (key && value) specPairs.push({ label: key, value });
    }

    let weight: string | undefined;
    let dimensions: string | undefined;
    for (const p of specPairs) {
      if (!weight && /weight/i.test(p.label)) weight = p.value;
      if (!dimensions && /dimension/i.test(p.label)) dimensions = p.value;
    }

    products.push({
      sourceItemCode,
      sourceUrl,
      scrapedAt: now,
      scrapedBy: "ssg",
      title,
      brandText,
      descriptionText,
      specPairs,
      imageUrls,
      priceText,
      comparePriceText,
      costPriceText,
      stockText,
      categoryBreadcrumb,
      weight,
      dimensions,
    });
  }

  if (products.length === 0) {
    throw new Error("SSG adapter: no SKU with a usable code");
  }

  return products;
}

export const ssgAdapter: BrandAdapter = {
  id: "ssg",
  displayName: "SSG eShop",
  skuPrefix: "SSG",
  baseUrl: SSG_BASE_URL,

  getCatalogEntryUrls() {
    return [`${SSG_BASE_URL}/sitemap.xml`];
  },

  extractProductUrlsFromListing(html: string, listingUrl: string): string[] {
    const $ = cheerio.load(html);
    const origin = new URL(listingUrl).origin;
    const urls = new Set<string>();

    const push = (candidate: string) => {
      try {
        const abs = new URL(candidate, listingUrl);
        if (abs.origin !== origin) return;
        if (!abs.pathname.startsWith("/product/")) return;
        const clean = new URL(abs.toString());
        clean.search = "";
        clean.hash = "";
        urls.add(clean.toString());
      } catch {
        // ignore malformed
      }
    };

    // 1. SSR category pages: direct anchor links to /product/…
    $('a[href*="/product/"]').each((_, el) => {
      const href = $(el).attr("href");
      if (href) push(href);
    });
    if (urls.size > 0) return [...urls];

    // 2. Category pages that are CSR but ship data in __NEXT_DATA__
    const nextData = $("script#__NEXT_DATA__").html();
    if (nextData) {
      try {
        const parsed = JSON.parse(nextData);
        const list =
          parsed?.props?.pageProps?.products ??
          parsed?.props?.pageProps?.productList ??
          [];
        if (Array.isArray(list)) {
          for (const p of list) {
            if (p && typeof p.slug === "string" && p.slug) {
              push(`${origin}/product/${p.slug}`);
            }
          }
        }
      } catch {
        // ignore
      }
    }
    if (urls.size > 0) return [...urls];

    // 3. Sitemap XML: <loc> entries
    $("loc").each((_, el) => {
      const loc = $(el).text().trim();
      if (loc) push(loc);
    });

    return [...urls];
  },

  extractNextListingPageUrl(): string | null {
    // SSG's category pages don't expose SSR-visible pagination. Discovery via
    // /sitemap.xml returns the full catalog in one shot; if a category page
    // ever ships pagination we'll add it here after seeing the DOM.
    return null;
  },

  extractProduct(html, network, sourceUrl) {
    const products = extractSsgProducts(html, network, sourceUrl);
    return products[0];
  },

  extractProducts: extractSsgProducts,

  mapCategory(breadcrumb: string[]): string[] | null {
    const cleaned = breadcrumb
      .map((b) => (b ?? "").trim())
      .filter((b) => b && b.toLowerCase() !== "home");
    return cleaned.length > 0 ? cleaned : null;
  },
};