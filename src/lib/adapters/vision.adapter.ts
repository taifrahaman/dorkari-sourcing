// src/lib/adapters/vision.adapter.ts

import * as cheerio from "cheerio";
import type { NetworkEntry, RawProduct, SpecPair } from "@/lib/core/types";
import type { BrandAdapter } from "./types";

const VISION_BASE_URL = "https://vision.com.bd";

function parseSpecLine(line: string): SpecPair | null {
  const trimmed = line.trim();
  if (!trimmed) return null;
  const match = trimmed.match(/^([^:]{1,40}):\s*(.+)$/);
  if (!match) return null;
  const label = match[1].trim();
  const value = match[2].trim();
  if (!label || !value) return null;
  return { label, value };
}

function extractVisionProduct(
  html: string,
  _network: NetworkEntry[],
  sourceUrl: string,
): RawProduct {
  const $ = cheerio.load(html);

  // ---- JSON-LD ----
  const ldScript = $('script[type="application/ld+json"]').first().html();
  if (!ldScript) throw new Error("Vision adapter: no JSON-LD script found");

  let ld: Record<string, unknown>;
  try {
    ld = JSON.parse(ldScript);
  } catch {
    throw new Error("Vision adapter: JSON-LD parse failed");
  }

  if (ld["@type"] !== "Product") {
    throw new Error("Vision adapter: unexpected JSON-LD @type");
  }

  const sku = typeof ld.sku === "string" ? ld.sku.trim() : "";
  if (!sku) throw new Error("Vision adapter: JSON-LD missing sku");
  const title = typeof ld.name === "string" ? ld.name.trim() : "";

  const brandObj = ld.brand as { name?: string } | string | undefined;
  const brandText =
    typeof brandObj === "string"
      ? brandObj
      : brandObj?.name?.trim() ?? "Vision";

  // ---- Description ----
  const descLines = $(".whitespace-pre-line")
    .map((_, el) => $(el).text().trim())
    .get()
    .filter(Boolean);
  const joinedDesc = descLines.join("\n");
  const ldDescription =
    typeof ld.description === "string" ? ld.description.trim() : undefined;
  const descriptionText = joinedDesc || ldDescription;

  // ---- SpecPairs + weight/dimensions extraction ----
  const specPairs: SpecPair[] = [];
  let weight: string | undefined;
  let dimensions: string | undefined;

  if (descriptionText) {
    for (const line of descriptionText.split("\n")) {
      const pair = parseSpecLine(line);
      if (pair) {
        specPairs.push(pair);
        if (/weight/i.test(pair.label)) weight = pair.value;
        if (/dimension/i.test(pair.label)) dimensions = pair.value;
      }
    }
  }

  // ---- Breadcrumb ----
  const breadcrumbNav = (() => {
    let nav = $('nav[aria-label*="breadcrumb" i]').first();
    if (nav.length > 0) return nav;
    nav = $("nav.text-secondary-300").first();
    if (nav.length > 0) return nav;
    return $("nav")
      .filter(
        (_, el) =>
          $(el).find("a").first().text().trim().toLowerCase() === "home",
      )
      .first();
  })();
  const categoryBreadcrumb = breadcrumbNav
    .find("a")
    .map((_, a) => $(a).text().trim())
    .get()
    .filter(Boolean);

  // ---- Images ----
  const ldImageRaw = ld.image;
  const ldImages: string[] = Array.isArray(ldImageRaw)
    ? ldImageRaw.filter((x): x is string => typeof x === "string")
    : typeof ldImageRaw === "string"
      ? [ldImageRaw]
      : [];
  const galleryImages = $("img")
    .filter((_, el) => / image \d+$/.test($(el).attr("alt") ?? ""))
    .map((_, el) => {
      const src = $(el).attr("src") ?? "";
      const urlMatch = src.match(/[?&]url=([^&]+)/);
      return urlMatch ? decodeURIComponent(urlMatch[1]) : src;
    })
    .get()
    .filter(Boolean);
  const imageUrls = [...new Set([...ldImages, ...galleryImages])];

  // ---- Price / Stock ----
  const offers = (ld.offers ?? {}) as Record<string, unknown>;
  const priceText =
    offers.price !== undefined ? String(offers.price) : undefined;
  const stockText =
    typeof offers.availability === "string" ? offers.availability : undefined;

  return {
    sourceItemCode: sku,
    sourceUrl,
    scrapedAt: new Date().toISOString(),
    scrapedBy: "vision",
    title,
    brandText,
    descriptionText,
    specPairs,
    imageUrls,
    priceText,
    stockText,
    categoryBreadcrumb,
    weight,
    dimensions,
  };
}

export const visionAdapter: BrandAdapter = {
  id: "vision",
  displayName: "Vision Electronics",
  skuPrefix: "VIS",
  baseUrl: VISION_BASE_URL,

  getCatalogEntryUrls() {
    return [`${VISION_BASE_URL}/products`];
  },

  extractProductUrlsFromListing(html: string, listingUrl: string): string[] {
    const $ = cheerio.load(html);
    const origin = new URL(listingUrl).origin;
    const urls = new Set<string>();

    $("a[href]").each((_, el) => {
      const href = $(el).attr("href");
      if (!href) return;
      if (href.startsWith("#") || href.startsWith("javascript:")) return;

      let abs: URL;
      try {
        abs = new URL(href, listingUrl);
      } catch {
        return;
      }

      if (abs.origin !== origin) return;
      if (!abs.pathname.startsWith("/products/")) return;

      const segments = abs.pathname.split("/").filter(Boolean);
      if (segments.length < 2) return;

      // Strip query/hash so tracking params (?ref=, ?utm_source=) don't
      // create duplicate product URLs. If your SPA ever requires a query
      // param to render a product, remove the clean.search = "" line.
      const clean = new URL(abs.toString());
      clean.search = "";
      clean.hash = "";
      urls.add(clean.toString());
    });

    return [...urls];
  },

  extractNextListingPageUrl(html: string, listingUrl: string): string | null {
    const $ = cheerio.load(html);
    let nextHref: string | undefined;

    // 1. aria-label containing "next"
    $("a[aria-label]").each((_, el) => {
      const label = $(el).attr("aria-label") ?? "";
      if (!/next/i.test(label)) return;
      const href = $(el).attr("href");
      if (href) {
        nextHref = href;
        return false;
      }
    });

    // 2. rel="next"
    if (!nextHref) {
      const el = $('a[rel="next"]').first();
      if (el.length) nextHref = el.attr("href");
    }

    // 3. literal "next" text
    if (!nextHref) {
      $("a").each((_, el) => {
        const text = $(el).text().trim().toLowerCase();
        if (
          text === "next" ||
          text === "next >" ||
          text === "next →" ||
          text === "→"
        ) {
          const href = $(el).attr("href");
          if (href) {
            nextHref = href;
            return false;
          }
        }
      });
    }

    // 4. query-string pagination (?page=N) — Vision's actual pager
    if (!nextHref) {
      const currentPage =
        parseInt(
          new URL(listingUrl).searchParams.get("page") ?? "1",
          10,
        ) || 1;

      let nextPageHref: string | undefined;
      let bestPage = Infinity;
      let bestHref: string | undefined;

      $('a[href*="page="]').each((_, el) => {
        const href = $(el).attr("href");
        if (!href) return;
        try {
          const abs = new URL(href, listingUrl);
          const p = parseInt(abs.searchParams.get("page") ?? "", 10);
          if (!Number.isFinite(p) || p <= currentPage) return;
          if (p === currentPage + 1) nextPageHref = abs.toString();
          if (p < bestPage) {
            bestPage = p;
            bestHref = abs.toString();
          }
        } catch {
          // ignore malformed href
        }
      });

      nextHref = nextPageHref ?? bestHref;
    }

    if (!nextHref) return null;

    try {
      return new URL(nextHref, listingUrl).toString();
    } catch {
      return null;
    }
  },

  extractProduct: extractVisionProduct,

  normalizeCategoryUrl(input: string): string {
    let url: URL;
    try {
      url = new URL(input);
    } catch {
      return input;
    }

    // Only rewrite Vision URLs.
    if (url.origin !== new URL(VISION_BASE_URL).origin) return input;

    // Already canonical listing (/products?category=…) or the bare
    // /products page — leave alone.
    if (url.pathname === "/products") return url.toString();

    // Product detail (/products/<slug>) — must pass through untouched.
    if (url.pathname.startsWith("/products/")) return url.toString();

    // Path-style nav link: /<dept>/<category> (e.g.
    // /air-conditioning-refrigeration/refrigerators).
    // Vision's ?category= takes the leaf segment.
    const segments = url.pathname.split("/").filter(Boolean);
    if (segments.length === 0) return url.toString(); // homepage

    const leaf = segments[segments.length - 1];
    url.pathname = "/products";
    url.searchParams.set("category", leaf);
    return url.toString();
  },

  mapCategory(breadcrumb: string[]): string[] | null {
    const withoutHome = breadcrumb.filter(
      (b) => b.toLowerCase() !== "home" && b.trim().length > 0,
    );
    return withoutHome.length > 0 ? withoutHome : null;
  },
};