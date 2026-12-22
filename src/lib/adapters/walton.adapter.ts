// src/lib/adapters/walton.adapter.ts
//
// Walton is pure server-rendered HTML — no JSON-LD, no internal JSON API.
// Everything is parsed via Cheerio. URL structure:
//
//   /refrigerator                      parent category
//   /refrigerator/top-mount            leaf category (listing)
//   /refrigerator/top-mount/<slug>     product detail
//
// Pagination is ?page=N (same as Vision).

import * as cheerio from "cheerio";
import type { NetworkEntry, RawProduct, SpecPair } from "@/lib/core/types";
import { calculatePricing } from "@/lib/core/pricing";
import type { BrandAdapter } from "./types";

const WALTON_BASE_URL = "https://waltonbd.com";

const SKIP_LEAF_SLUGS = new Set([
  "contact",
  "about",
  "service-request",
  "service-request-status",
  "product-registration",
  "how-to-and-tips",
  "faq",
  "warranty",
  "career",
  "blog",
  "news",
]);

function parsePriceNumber(text: string): number | undefined {
  const digits = text.replace(/[^\d]/g, "");
  if (!digits) return undefined;
  const n = Number(digits);
  return Number.isFinite(n) && n > 0 ? n : undefined;
}

function skuFromUrl(url: string): string {
  try {
    const segs = new URL(url).pathname.split("/").filter(Boolean);
    return (segs[segs.length - 1] ?? "").toUpperCase();
  } catch {
    return "";
  }
}

function listingPathFromUrl(url: string): string {
  const u = new URL(url);
  return "/" + u.pathname.split("/").filter(Boolean).join("/");
}

function extractWaltonProduct(
  html: string,
  _network: NetworkEntry[],
  sourceUrl: string,
): RawProduct {
  const $ = cheerio.load(html);

  // ---- SKU from URL slug ----
  const sourceItemCode = skuFromUrl(sourceUrl);
  if (!sourceItemCode) throw new Error("Walton adapter: no SKU in URL");

  // ---- Title: prefer the product h4, fall back to <title> ----
  const h4Title = $("h4").first().text().trim();
  const titleTag = $("title").text().trim();
  const title = h4Title || titleTag.split("|")[0].trim();
  if (!title) throw new Error("Walton adapter: no title found");

  // ---- Price: single price on Walton (no compare/original) ----
  const priceRaw =
    $(".bb-single-price").first().text().trim() ||
    $(".price").first().text().trim() ||
    "";
  const priceNum = parsePriceNumber(priceRaw);
  const { priceText, comparePriceText, costPriceText } =
    calculatePricing(priceNum);

  // ---- Description ----
  // Sources combined if present:
  //   1. <meta name="description"> — some products have it, some don't
  //   2. #bb-desc — Walton's "Product Highlights" / "Key Product Features"
  //      block. Every product uses DIFFERENT custom classes (modern-features-*,
  //      mcwh_feature_*, etc.), so we don't match class names at all.
  //      We walk <p> and <li> descendants in document order — feature bullets
  //      are <p>, sub-bullets are <li>. Works for any layout that follows
  //      that convention, which both known products do.
  const metaDesc = $('meta[name="description"]').attr("content")?.trim() || "";

  const $bbDesc = $("#bb-desc").first();
  const highlights: string[] = [];
  if ($bbDesc.length > 0) {
    $bbDesc.find("style, script").remove();
    $bbDesc.find("p, li").each((_, el) => {
      // Skip <p> nested inside <li> — the <li> itself captures the text
      if (el.tagName.toLowerCase() === "p" && $(el).closest("li").length > 0) return;
      const t = $(el).text().trim().replace(/\s+/g, " ");
      if (t) highlights.push(t);
    });
  }

  const highlightsText =
    highlights.length > 0
      ? `Product Highlights:\n${highlights.map((h) => `- ${h}`).join("\n")}`
      : "";

  const descriptionText =
    [metaDesc, highlightsText].filter(Boolean).join("\n\n") || undefined;

  // ---- Spec table ----
  // Structure: alternating <thead><tr><th colspan="2">Group</th></tr></thead>
  // and <tbody><tr><td>Label</td><td>Value</td></tr></tbody>.
  // Group prefix prevents duplicate labels (Width/Depth/Height appear in both
  // "Dimensions and Weights" and "Packaging Details").
  const specPairs: SpecPair[] = [];
  let currentGroup = "";

  $("table")
    .first()
    .find("tr")
    .each((_, row) => {
      const $row = $(row);
      const th = $row.find("th");
      const tds = $row.find("td");
      if (th.length > 0) {
        currentGroup = th.text().trim().replace(/\s+/g, " ");
      } else if (tds.length >= 2) {
        const label = $(tds[0]).text().trim().replace(/\s+/g, " ");
        const value = $(tds[1]).text().trim().replace(/\s+/g, " ");
        if (label && value) {
          specPairs.push({
            label: currentGroup ? `${currentGroup} - ${label}` : label,
            value,
          });
        }
      }
    });

  // ---- Warranty ----
  // Scope via h2.closest("div.rounded-3xl"). Two card shapes across products:
  //   1. h3-headed:  <card> <header><h3>Residential Use</h3></header>
  //                  <div class="divide-y">...rows...</div> </card>
  //      → prefix "Warranty - Residential Use - {label}"
  //   2. h3-less:    <card> <div class="divide-y">...rows...</div> </card>
  //      → prefix "Warranty - {label}"  (room heater — no card title)
  //   3. Single-span row (e.g. "No Warranty" in blender's Commercial card)
  //      → "Warranty - {headerLabel}" = single span text
  //   4. Policy sections: h3 "Note:" / "Warranty Does Not Cover" / "Important
  //      Notice" not associated with a .divide-y → "Warranty - {h3}" = joined text
  const warrantyH2 = $("h2")
    .filter((_, el) => /warranty information/i.test($(el).text()))
    .first();
  if (warrantyH2.length) {
    const $wrapper = warrantyH2.closest("div.rounded-3xl");
    if ($wrapper.length) {
      // Iterate every .divide-y inside the warranty wrapper
      $wrapper.find(".divide-y").each((_, dy) => {
        const $dy = $(dy);
        let headerLabel = "";
        const $prev = $dy.prev();
        if ($prev.length > 0) {
          const $h3 = $prev.is("h3") ? $prev : $prev.find("h3").first();
          if ($h3.length > 0) {
            headerLabel = $h3.text().trim().replace(/[:.]+$/, "");
          }
        }
        $dy.find("> div").each((_, row) => {
          const $spans = $(row).find("> span");
          if ($spans.length >= 2) {
            const label = $spans.eq(0).text().trim().replace(/\s+/g, " ");
            const value = $spans.eq(1).text().trim().replace(/\s+/g, " ");
            if (label && value) {
              const key = headerLabel
                ? `Warranty - ${headerLabel} - ${label}`
                : `Warranty - ${label}`;
              specPairs.push({ label: key, value });
            }
          } else if ($spans.length === 1) {
            const only = $spans.eq(0).text().trim().replace(/\s+/g, " ");
            if (only && headerLabel) {
              specPairs.push({
                label: `Warranty - ${headerLabel}`,
                value: only,
              });
            }
          }
        });
      });

      // Policy sections — h3s NOT associated with a .divide-y card
      $wrapper.find("h3").each((_, h3) => {
        const $h3 = $(h3);
        const $nextOfParent = $h3.parent().next();
        if ($nextOfParent.length > 0 && $nextOfParent.is(".divide-y")) return;

        const subtitle = $h3.text().trim().replace(/[:.]+$/, "");
        if (!subtitle) return;

        let node = $h3.next();
        const parts: string[] = [];
        let safety = 0;
        while (node.length && !node.is("h2, h3") && safety < 15) {
          const t = node.text().trim().replace(/\s+/g, " ");
          if (t) parts.push(t);
          node = node.next();
          safety++;
        }
        if (parts.length > 0) {
          specPairs.push({
            label: `Warranty - ${subtitle}`,
            value: parts.join(" | ").slice(0, 800),
          });
        }
      });
    }
  }

  // ---- Images: primary-images only (additional-images live under the wrong
  // category path — Walton CDN data quirk; skip them) ----
  const imageUrls = new Set<string>();
  $("img").each((_, el) => {
    const src = $(el).attr("src") || $(el).attr("data-src") || "";
    if (!src) return;
    if (!/\/primary-images\//.test(src)) return;
    let url = src;
    try {
      url = src.startsWith("http") ? src : new URL(src, WALTON_BASE_URL).toString();
    } catch {
      return;
    }
    imageUrls.add(url);
  });

  // ---- Breadcrumb: drop empty entries and the trailing product crumb ----
  const rawBreadcrumb: string[] = [];
  $(".bb-breadcrumb-list li").each((_, el) => {
    const t = $(el).text().trim().replace(/\s+/g, " ");
    if (t) rawBreadcrumb.push(t);
  });

  const skuNorm = sourceItemCode.replace(/[^A-Z0-9]/g, "");
  const categoryBreadcrumb = rawBreadcrumb.filter((b) => {
    const bNorm = b.toUpperCase().replace(/[^A-Z0-9]/g, "");
    // Product appears as the last breadcrumb item — drop it by matching SKU
    if (bNorm.length >= 6 && skuNorm.startsWith(bNorm.slice(0, 6))) {
      return false;
    }
    return true;
  });

  // ---- Weight / dimensions pulled from specs ----
  const findSpec = (needle: string): string | undefined =>
    specPairs.find((p) => p.label.toLowerCase().includes(needle.toLowerCase()))
      ?.value;

  const weight = findSpec("Net Weight");
  const dimW = findSpec("Dimensions and Weights - Width");
  const dimD = findSpec("Dimensions and Weights - Depth");
  const dimH = findSpec("Dimensions and Weights - Height");
  const dimensions = dimW && dimD && dimH ? `${dimW} × ${dimD} × ${dimH}` : undefined;

  return {
    sourceItemCode,
    sourceUrl,
    scrapedAt: new Date().toISOString(),
    scrapedBy: "walton",
    title,
    brandText: "Walton",
    descriptionText,
    specPairs,
    imageUrls: [...imageUrls],
    priceText,
    comparePriceText,
    costPriceText,
    stockText: undefined,
    categoryBreadcrumb,
    weight,
    dimensions,
  };
}

export const waltonAdapter: BrandAdapter = {
  id: "walton",
  displayName: "Walton",
  skuPrefix: "WAL",
  baseUrl: WALTON_BASE_URL,

  getCatalogEntryUrls() {
    return [`${WALTON_BASE_URL}/refrigerator`];
  },

  extractProductUrlsFromListing(html: string, listingUrl: string): string[] {
    const $ = cheerio.load(html);
    const origin = new URL(listingUrl).origin;
    const listingPath = listingPathFromUrl(listingUrl);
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

      const path = "/" + abs.pathname.split("/").filter(Boolean).join("/");

      // Must be exactly one segment deeper than the listing.
      if (!path.startsWith(listingPath + "/")) return;
      const remainder = path.slice(listingPath.length + 1);
      if (!remainder || remainder.includes("/")) return;

      const leaf = remainder.toLowerCase();
      if (SKIP_LEAF_SLUGS.has(leaf)) return;

      const clean = new URL(abs.toString());
      clean.search = "";
      clean.hash = "";
      urls.add(clean.toString());
    });

    return [...urls];
  },

  extractNextListingPageUrl(html: string, listingUrl: string): string | null {
    const $ = cheerio.load(html);
    const currentPage =
      parseInt(new URL(listingUrl).searchParams.get("page") ?? "1", 10) || 1;
    const nextPage = currentPage + 1;

    let nextHref: string | null = null;
    $('a[href*="page="]').each((_, el) => {
      const href = $(el).attr("href");
      if (!href) return;
      try {
        const abs = new URL(href, listingUrl);
        if (parseInt(abs.searchParams.get("page") ?? "", 10) === nextPage) {
          nextHref = abs.toString();
          return false;
        }
      } catch {
        // ignore malformed href
      }
    });

    return nextHref;
  },

  extractProduct: extractWaltonProduct,

  mapCategory(breadcrumb: string[]): string[] | null {
    const cleaned = breadcrumb
      .map((b) => (b ?? "").trim())
      .filter((b) => b && b.toLowerCase() !== "home");
    return cleaned.length > 0 ? cleaned : null;
  },
};