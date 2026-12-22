export interface NetworkEntry {
  url: string;
  method: string;
  status: number;
  contentType?: string;
  body?: string;
  bodyError?: string;
}

export interface ScrapeOptions {
  captureNetwork?: boolean;
  timeoutMs?: number;
  waitUntil?: "load" | "domcontentloaded" | "networkidle0" | "networkidle2";
}

export interface ScrapeResult {
  finalUrl: string;
  status: number;
  html: string;
  network: NetworkEntry[];
  durationMs: number;
}

export interface SpecPair {
  label: string;
  value: string;
}

export interface RawProduct {
  sourceItemCode: string;
  sourceUrl: string;
  scrapedAt: string;
  scrapedBy: string;
  title: string;
  brandText: string;
  descriptionText?: string;
  specPairs: SpecPair[];
  imageUrls: string[];
  priceText?: string;
  comparePriceText?: string;
  costPriceText?: string;
  stockText?: string;
  categoryBreadcrumb: string[];
  rawHtml?: string;
  weight?: string;
  dimensions?: string;
}

export interface EnrichedSpec {
  labelEn: string;
  valueEn: string;
  labelBn: string;
  valueBn: string;
}

export interface EnrichedBoxContent {
  en: string;
  bn: string;
}

export interface EnrichedProduct {
  nameEn: string;
  nameBn: string;
  descriptionEn: string;
  descriptionBn: string;
  specs: EnrichedSpec[];
  weight?: string | null;
  dimensions?: string | null;
  boxContents: EnrichedBoxContent[];
}
