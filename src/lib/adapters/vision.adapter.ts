// src/lib/adapters/vision.adapter.ts

import * as cheerio from "cheerio";
import type { NetworkEntry, RawProduct, SpecPair } from "@/lib/core/types";
import { calculatePricing } from "@/lib/core/pricing";
import type { BrandAdapter } from "./types";

const VISION_BASE_URL = "https://vision.com.bd";

/**
 * Vision's JSON-LD `offers.availability` is a schema.org URL such as
 * "https://schema.org/InStock" / "OutOfStock". Normalize to human-readable
 * status text for the UI.
 */
function normalizeAvailability(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const lower = raw.toLowerCase();
  if (
    lower.includes("outofstock") ||
    lower.includes("out_of_stock") ||
    lower.includes("soldout") ||
    lower.includes("sold_out")
  ) {
    return "Out of Stock";
  }
  if (lower.includes("instock") || lower.includes("in_stock")) return "In Stock";
  if (lower.includes("preorder") || lower.includes("pre_order")) return "Pre Order";
  if (lower.includes("backorder") || lower.includes("back_order")) return "Back Order";
  if (lower.includes("discontinued")) return "Discontinued";
  return undefined;
}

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

/**
 * Vision's post-redesign product page puts specs inside a "Specifications"
 * tab panel with an accordion. This DOM parser is kept as a fallback for
 * older pages; collapsed groups are normally missing from the DOM, so the
 * RSC payload parser below is the primary source.
 */
function extractVisionAccordionSpecs($: cheerio.CheerioAPI): SpecPair[] {
  const specs: SpecPair[] = [];
  const $panel = $('[role="tabpanel"][aria-label="Specifications"]').first();
  if ($panel.length === 0) return specs;

  $panel.find("button[aria-expanded]").each((_, btn) => {
    const $btn = $(btn);
    const groupName = $btn.find("span").first().text().trim().replace(/\s+/g, " ");
    if (!groupName || /^(expand|collapse)\s+all$/i.test(groupName)) return;

    const $rowsContainer = $btn.next();
    if ($rowsContainer.length === 0) return;

    $rowsContainer.find("> div.grid").each((_, row) => {
      const $row = $(row);
      const label = $row.find("> span").first().text().trim().replace(/\s+/g, " ");
      const value = $row.find("> div").first().text().trim().replace(/\s+/g, " ");
      if (label && value) {
        specs.push({ label: `${groupName} - ${label}`, value });
      }
    });
  });

  return specs;
}

/**
 * Next.js App Router streams the product object inside
 * self.__next_f.push([1,"..."]) script chunks. Collapsed accordion rows are
 * NOT server-rendered into the DOM; they only exist here. Unescape the JS
 * string literals and concatenate the chunks.
 */
function extractVisionRscText($: cheerio.CheerioAPI): string {
  const chunks: string[] = [];
  $("script").each((_, el) => {
    const content = $(el).html() ?? "";
    if (!content.includes("self.__next_f.push")) return;
    const re = /self\.__next_f\.push\(\[\s*1\s*,\s*("(?:\\[\s\S]|[^"\\])*")\s*\]\)/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(content))) {
      try {
        const chunk = JSON.parse(m[1]);
        if (typeof chunk === "string") chunks.push(chunk);
      } catch {
        // ignore malformed chunk
      }
    }
  });
  return chunks.join("");
}

function findJsonArrayEnd(text: string, start: number): number {
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (escaped) {
        escaped = false;
        continue;
      }
      if (ch === "\\") {
        escaped = true;
        continue;
      }
      if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') {
      inString = true;
      continue;
    }
    if (ch === "[") depth++;
    else if (ch === "]") {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

type RscSpecGroup = { title?: unknown; rows?: unknown };

function extractVisionSpecsFromRsc(rsc: string): SpecPair[] {
  const needle = '"specifications":';
  let best: SpecPair[] = [];
  let idx = rsc.indexOf(needle);
  while (idx !== -1) {
    let start = idx + needle.length;
    while (start < rsc.length && /\s/.test(rsc[start])) start++;
    if (rsc[start] === "[") {
      const end = findJsonArrayEnd(rsc, start);
      if (end !== -1) {
        try {
          const arr = JSON.parse(rsc.slice(start, end + 1)) as RscSpecGroup[];
          if (Array.isArray(arr)) {
            const pairs: SpecPair[] = [];
            for (const group of arr) {
              if (!group || typeof group !== "object") continue;
              const title =
                typeof group.title === "string"
                  ? group.title.trim().replace(/\s+/g, " ")
                  : "";
              const rows = Array.isArray(group.rows) ? group.rows : [];
              for (const row of rows) {
                if (!row || typeof row !== "object") continue;
                const r = row as Record<string, unknown>;
                const label =
                  typeof r.label === "string"
                    ? r.label.trim().replace(/\s+/g, " ")
                    : "";
                const value =
                  typeof r.value === "string"
                    ? r.value.trim().replace(/\s+/g, " ")
                    : "";
                if (label && value) {
                  pairs.push({
                    label: title ? `${title} - ${label}` : label,
                    value,
                  });
                }
              }
            }
            if (pairs.length > best.length) best = pairs;
          }
        } catch {
          // ignore malformed specifications array
        }
      }
    }
    idx = rsc.indexOf(needle, idx + needle.length);
  }
  return best;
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

  // Compute accordion specs FIRST — the description filter needs their
  // values. The RSC payload is authoritative because collapsed accordion
  // groups are not server-rendered into the DOM. Fall back to DOM parsing
  // for older pages without an RSC specifications array.
  const rscText = extractVisionRscText($);
  const rscSpecs = rscText ? extractVisionSpecsFromRsc(rscText) : [];
  const domSpecs = extractVisionAccordionSpecs($);
  const accordionSpecs = rscSpecs.length > 0 ? rscSpecs : domSpecs;
  const accordionValueSet = new Set(
    accordionSpecs.map((s) => s.value.replace(/\s+/g, " ").trim()),
  );

  // ---- Description ----
  // Preserve line breaks so colon-delimited catalog blocks (fridge) can be
  // parsed into specPairs. Drop lines that are exactly a short accordion
  // value ("LED light", "600 mAh", "Auto power off ...") so specs don't
  // leak into description. Keep long structured blocks (>= 80 chars) even
  // if they also appear as an accordion row value.
  const descLines = $(".whitespace-pre-line")
    .map((_, el) => $(el).text())
    .get()
    .flatMap((text) =>
      text
        .split(/\r?\n/)
        .map((line) => line.trim().replace(/[ \t]+/g, " "))
        .filter(Boolean),
    )
    .filter((line) => {
      const norm = line.replace(/\s+/g, " ").trim();
      if (!accordionValueSet.has(norm)) return true;
      return norm.length >= 80;
    });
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

  // Merge accordion specs (Specifications tab). Accordion entries win on
  // label collisions — they're structured, unlike the heuristic line-parse.
  if (accordionSpecs.length > 0) {
    const accordionLabels = new Set(accordionSpecs.map((s) => s.label));
    const lineSpecsFiltered = specPairs.filter((p) => !accordionLabels.has(p.label));
    specPairs.length = 0;
    specPairs.push(...accordionSpecs, ...lineSpecsFiltered);

    weight = undefined;
    dimensions = undefined;
    for (const pair of specPairs) {
      if (/weight/i.test(pair.label)) weight = pair.value;
      if (/dimension/i.test(pair.label)) dimensions = pair.value;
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
  const { priceText, comparePriceText, costPriceText } = calculatePricing(
    offers.price,
  );
  const stockText = normalizeAvailability(offers.availability);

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
    comparePriceText,
    costPriceText,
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