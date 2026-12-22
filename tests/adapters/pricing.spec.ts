import { test, expect } from "@playwright/test";
import { calculatePricing } from "@/lib/core/pricing";

test("calculatePricing returns empty object for missing or invalid price", () => {
  expect(calculatePricing(undefined)).toEqual({});
  expect(calculatePricing(null)).toEqual({});
  expect(calculatePricing("")).toEqual({});
  expect(calculatePricing(0)).toEqual({});
  expect(calculatePricing(-100)).toEqual({});
  expect(calculatePricing("abc")).toEqual({});
});

test("calculatePricing sets compareAt, cost (-30%), and selling (15-22% off, multiple of 50/100)", () => {
  // 1500 -> 15–22% off is [1170, 1275] -> multiples of 50 are [1200, 1250]
  const low = calculatePricing(1500, () => 0);
  expect(low.comparePriceText).toBe("1500");
  expect(low.costPriceText).toBe("1050");
  expect(low.priceText).toBe("1200");

  const high = calculatePricing("1500", () => 0.99);
  expect(high.comparePriceText).toBe("1500");
  expect(high.costPriceText).toBe("1050");
  expect(high.priceText).toBe("1250");
});

test("calculatePricing falls back to multiples of 10 when no multiple of 50 is in range", () => {
  // 200 -> 15–22% off is [156, 170] -> no multiple of 50, multiples of 10 are [160, 170]
  const low = calculatePricing(200, () => 0);
  expect(low.comparePriceText).toBe("200");
  expect(low.costPriceText).toBe("140");
  expect(low.priceText).toBe("160");

  const high = calculatePricing(200, () => 0.99);
  expect(high.priceText).toBe("170");
});
