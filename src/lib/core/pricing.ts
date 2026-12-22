export interface CalculatedPricing {
  /** Selling price (15–22% off compare-at price, aligned to 50/100 or 10). */
  priceText?: string;
  /** Original scraped price used as the compare-at price. */
  comparePriceText?: string;
  /** Cost price (scraped price - 30%). */
  costPriceText?: string;
}

function multiplesInRange(min: number, max: number, step: number): number[] {
  const start = Math.ceil(min / step) * step;
  const end = Math.floor(max / step) * step;
  if (start > end) return [];

  const values: number[] = [];
  for (let v = start; v <= end; v += step) {
    values.push(v);
  }
  return values;
}

/**
 * Parse a scraped price value and calculate:
 * - comparePriceText: the scraped price
 * - costPriceText: scraped price - 30% (rounded to nearest integer)
 * - priceText (selling price): a random round value 15–22% less than compare-at price.
 *   Prefers multiples of 50 (which includes 100s); if none fall in range,
 *   falls back to multiples of 10 (ending in 0), and finally nearest integer.
 */
export function calculatePricing(
  rawPrice: unknown,
  random: () => number = Math.random,
): CalculatedPricing {
  if (rawPrice === undefined || rawPrice === null || rawPrice === "") {
    return {};
  }

  const parsed =
    typeof rawPrice === "number"
      ? rawPrice
      : Number(String(rawPrice).replace(/[^0-9.]/g, ""));

  if (!Number.isFinite(parsed) || parsed <= 0) {
    return {};
  }

  const comparePrice = Math.round(parsed);
  const costPrice = Math.round(parsed * 0.7);

  const minSelling = comparePrice * 0.78; // 22% off
  const maxSelling = comparePrice * 0.85; // 15% off

  // Prefer multiples of 50 (covers both 50 and 100); fall back to multiples of 10
  let candidates = multiplesInRange(minSelling, maxSelling, 50);
  if (candidates.length === 0) {
    candidates = multiplesInRange(minSelling, maxSelling, 10);
  }

  let sellingPrice: number;
  if (candidates.length > 0) {
    const idx = Math.floor(random() * candidates.length);
    sellingPrice = candidates[Math.min(idx, candidates.length - 1)];
  } else {
    const discountPct = 0.15 + random() * 0.07;
    sellingPrice = Math.round(comparePrice * (1 - discountPct));
  }

  return {
    priceText: String(sellingPrice),
    comparePriceText: String(comparePrice),
    costPriceText: String(costPrice),
  };
}
