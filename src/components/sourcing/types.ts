// src/components/sourcing/types.ts

import type { EnrichedProduct, RawProduct, ScrapeResult } from "@/lib/core/types";
import type { DiscoverResult } from "@/lib/core/discover";

export interface AdapterSummary {
  id: string;
  displayName: string;
  baseUrl: string;
  skuPrefix: string;
}

export interface ExtractResponse {
  scrape?: ScrapeResult;
  product?: RawProduct | null;
  products?: RawProduct[];
  extractionError?: string;
  error?: string;
  message?: string;
}
export interface SingleResult {
  scrape: ScrapeResult | null;
  product: RawProduct | null;
  extractionError?: string;
  enriched: EnrichedProduct | null;
  enrichError?: string;
  enriching: boolean;
}

export interface BulkItem {
  url: string;
  product: RawProduct | null;
  enriched: EnrichedProduct | null;
  extractionError?: string;
  enrichError?: string;
}

export interface BulkState {
  items: BulkItem[];
  total: number;
  extracting: boolean;
  enriching: boolean;
  /** Index of the item currently being processed, or null when idle. */
  activeIndex: number | null;
  /** Short human label for the item being processed (URL or product title). */
  currentLabel: string | null;
  /** True only when user explicitly stopped a running job. */
  stopped: boolean;
}

export type { DiscoverResult, EnrichedProduct, RawProduct, ScrapeResult };
