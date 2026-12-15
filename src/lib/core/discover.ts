// src/lib/core/discover.ts

import { getAdapter } from "@/lib/adapters/registry";
import { scrapePage } from "./scrape";

export interface DiscoverResult {
  productUrls: string[];
  listingPagesVisited: string[];
  durationMs: number;
}

const MAX_LISTING_PAGES = 50;

export async function discoverProductUrls(
  brandId: string,
  startUrl: string,
  options: { timeoutMs?: number } = {},
): Promise<DiscoverResult> {
  const adapter = getAdapter(brandId);
  if (!adapter) {
    throw new Error(`Unknown brand adapter "${brandId}"`);
  }

  const startedAt = Date.now();
  const visited = new Set<string>();
  const pagesVisited: string[] = [];
  const productUrls = new Set<string>();

  let currentUrl: string | null = adapter.normalizeCategoryUrl
    ? adapter.normalizeCategoryUrl(startUrl)
    : startUrl;
  let safety = 0;

  while (currentUrl && !visited.has(currentUrl) && safety < MAX_LISTING_PAGES) {
    visited.add(currentUrl);
    safety++;

    const scrape = await scrapePage(currentUrl, {
      waitUntil: "networkidle2",
      timeoutMs: options.timeoutMs ?? 60_000,
      captureNetwork: false,
    });

    pagesVisited.push(scrape.finalUrl);

    const urls = adapter.extractProductUrlsFromListing(
      scrape.html,
      scrape.finalUrl,
    );
    urls.forEach((u) => productUrls.add(u));

    const next = adapter.extractNextListingPageUrl
      ? adapter.extractNextListingPageUrl(scrape.html, scrape.finalUrl)
      : null;

    currentUrl = next && !visited.has(next) ? next : null;
  }

  return {
    productUrls: [...productUrls],
    listingPagesVisited: pagesVisited,
    durationMs: Date.now() - startedAt,
  };
}
