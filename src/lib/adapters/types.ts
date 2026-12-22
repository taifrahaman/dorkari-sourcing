// src/lib/adapters/types.ts

import type { NetworkEntry, RawProduct } from "@/lib/core/types";

/**
 * BrandAdapter — the contract every brand scraper implements.
 *
 * To add a new brand (Jamuna, Walton, ...), write one file implementing
 * this interface, add it to registry.ts, and the whole pipeline (CLI,
 * UI, enrichment, CSV export) works with no further changes.
 *
 * See vision.adapter.ts for a reference implementation (Phase 4).
 */
export interface BrandAdapter {
  /** Stable machine id — lowercase, no spaces. E.g. "vision". */
  readonly id: string;
  /** Human-readable name shown in UI. E.g. "Vision Electronics". */
  readonly displayName: string;
  /** SKU prefix — distinguishes Vision SKUs from other brands. E.g. "VIS". */
  readonly skuPrefix: string;
  /** Brand's site root. E.g. "https://vision.com.bd". */
  readonly baseUrl: string;

  /* -----------------------------------------------------------------
   * Discovery — find product URLs to scrape
   * ----------------------------------------------------------------- */

  /**
   * Seed URLs the pipeline should start crawling from.
   * Typically category or listing pages on the brand's site.
   * Can be sync (hardcoded list) or async (fetches homepage first).
   */
  getCatalogEntryUrls(): Promise<string[]> | string[];

  /**
   * From a single listing page's HTML, return all product detail URLs.
   * Called once per listing page, then again after pagination.
   */
  extractProductUrlsFromListing(html: string, listingUrl: string): string[];

  /**
   * From a listing page's HTML, return the URL of the next page, or null.
   * Optional — brands without pagination can omit this.
   */
  extractNextListingPageUrl?(html: string, listingUrl: string): string | null;

  /* -----------------------------------------------------------------
   * Extraction — HTML → RawProduct
   * ----------------------------------------------------------------- */

  /**
   * Parse a product detail page's HTML into a RawProduct.
   * Should not throw on missing fields — leave them undefined/empty.
   * Throwing here aborts the scrape for that product and logs the error.
   */
  extractProduct(
    html: string,
    network: NetworkEntry[],
    sourceUrl: string,
  ): RawProduct;

  /**
   * Optional multi-product extraction for brands whose product URLs yield
   * multiple sellable SKUs (e.g. SSG series pages with variants).
   * If present, the pipeline uses this instead of extractProduct.
   */
  extractProducts?(
    html: string,
    network: NetworkEntry[],
    sourceUrl: string,
  ): RawProduct[];

  /* -----------------------------------------------------------------
   * Taxonomy mapping
   * ----------------------------------------------------------------- */

  /**
   * Map a source category breadcrumb to Dorkari Jinish's category path.
   * Return null if unmapped — pipeline skips the product and logs it.
   *
   * Phase 4 ships a config file (JSON) that drives this, so most
   * mapping is data-driven rather than code.
   */
  mapCategory(breadcrumb: string[]): string[] | null;

  /* -----------------------------------------------------------------
   * Optional hooks
   * ----------------------------------------------------------------- */

  /**
   * Brand-specific cleanup applied before enrichment.
   * Optional — most brands don't need this.
   */
  transformRaw?(raw: RawProduct): RawProduct;

  /**
   * Optional: normalize a user-pasted category/listing URL into the
   * canonical shape the listing scraper expects (e.g. Vision's path-style
   * nav links → /products?category=<leaf>). Called once on the discovery
   * start URL before any scraping.
   *
   * Must be idempotent and must pass through already-canonical URLs,
   * homepage URLs, and product-detail URLs untouched.
   */
  normalizeCategoryUrl?(url: string): string;
}