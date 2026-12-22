// tests/adapters/vision.spec.ts

import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
import * as path from "node:path";
import { visionAdapter } from "@/lib/adapters/vision.adapter";
import { getAdapter, listAdapterIds } from "@/lib/adapters/registry";

const FIXTURE_DIR = path.join(process.cwd(), "tests/fixtures/vision");

async function loadFixture(name: string): Promise<string> {
  return readFile(path.join(FIXTURE_DIR, name), "utf-8");
}

/* -----------------------------------------------------------------
 * Registry — Vision is registered
 * ----------------------------------------------------------------- */

test("registry contains vision adapter", () => {
  expect(listAdapterIds()).toContain("vision");
  expect(getAdapter("vision")).toBe(visionAdapter);
});

/* -----------------------------------------------------------------
 * Dry Iron — short description, no spec lines
 * ----------------------------------------------------------------- */

test("extracts dry iron with JSON-LD fields and accordion specs", async () => {
  const html = await loadFixture("dry-iron-dei-011.html");
  const result = visionAdapter.extractProduct(
    html,
    [],
    "https://vision.com.bd/products/dry-iron-dei-011",
  );

  // JSON-LD fields
  expect(result.sourceItemCode).toBe("VIS-DEI-011");
  expect(result.title).toBe("Dry Iron DEI 011");
  expect(result.brandText).toBe("Vision");
  expect(result.comparePriceText).toBe("1500");
  expect(result.costPriceText).toBe("1050");
  const sellingIron = Number(result.priceText);
  expect(sellingIron).toBeGreaterThanOrEqual(1170);
  expect(sellingIron).toBeLessThanOrEqual(1275);
  expect(sellingIron % 50).toBe(0);
  expect(result.stockText).toContain("InStock");
  expect(result.scrapedBy).toBe("vision");

  // Description — marketing line only; accordion spec values stay in specPairs
  expect(result.descriptionText).toContain("VISION 1000W Dry Iron");
  expect(result.descriptionText ?? "").not.toContain(
    "Auto power off at target temperature",
  );
  expect(result.descriptionText ?? "").not.toContain("Overheat protection");

  // Accordion specs from the RSC payload (all groups, not just expanded DOM)
  const byLabel = (label: string) =>
    result.specPairs.find((p) => p.label === label)?.value;
  expect(byLabel("Features and safety - Special feature")).toBe(
    "Auto power off at target temperature",
  );
  expect(byLabel("Features and safety - Safety feature")).toContain(
    "Overheat protection",
  );
  expect(byLabel("Technical specifications - Power")).toBe("1000W");

  // Images
  expect(result.imageUrls.length).toBeGreaterThanOrEqual(1);
  expect(result.imageUrls[0]).toContain("pub-e6994d488bb74ccc8927b25da20249fa.r2.dev");

  // Breadcrumb
  expect(result.categoryBreadcrumb).toEqual(["Home", "Electric Iron"]);
});

/* -----------------------------------------------------------------
 * Fridge — long spec block with many Label:Value lines
 * ----------------------------------------------------------------- */

test("extracts fridge with full description and parsed specPairs", async () => {
  const html = await loadFixture("fridge-305l-red-peony.html");
  const result = visionAdapter.extractProduct(
    html,
    [],
    "https://vision.com.bd/products/refrigerators-vsn-gd-refrigerator-re-305l-red-peony-fl-tm-73aef10b",
  );

  // JSON-LD fields
  expect(result.sourceItemCode).toBe("VIS-REFRIGER-9BDD7F20-01");
  expect(result.title).toContain("VISION Refrigerator");
  expect(result.comparePriceText).toBe("52700");
  expect(result.costPriceText).toBe("36890");
  const sellingFridge = Number(result.priceText);
  expect(sellingFridge).toBeGreaterThanOrEqual(41106);
  expect(sellingFridge).toBeLessThanOrEqual(44795);
  expect(sellingFridge % 50).toBe(0);
  expect(result.stockText).toContain("InStock");

  // Description — full 905-char block joined
  expect(result.descriptionText).toContain("Brand: VISION");
  expect(result.descriptionText).toContain("Net capacity");
  expect(result.descriptionText).toContain("R600a Refrigerant");

  // specPairs — must contain the key structured fields
  expect(result.specPairs.length).toBeGreaterThanOrEqual(15);

  const byLabel = (label: string) =>
    result.specPairs.filter((p) => p.label === label);

  expect(byLabel("Item code")[0]?.value).toBe("739696");
  expect(byLabel("Net capacity")[0]?.value).toBe("305 L");
  expect(byLabel("Gross Volume")[0]?.value).toBe("324L");
  expect(byLabel("Defrosting")[0]?.value).toBe("Manual");
  expect(byLabel("Temperature Control")[0]?.value).toBe("Mechanical");
  expect(byLabel("Gross / Net weight")[0]?.value).toBe("72.380/65.610kgs");

  // Value with internal colon is preserved
  expect(byLabel("Electrical Rating")[0]?.value).toBe(
    "Input Power: 125-155W,160-260V,50Hz",
  );

  // Images
  expect(result.imageUrls.length).toBeGreaterThanOrEqual(1);

  // Breadcrumb
  expect(result.categoryBreadcrumb).toEqual(["Home", "Refrigerator"]);
});

/* -----------------------------------------------------------------
 * Error paths
 * ----------------------------------------------------------------- */

test("throws when JSON-LD is missing", () => {
  expect(() =>
    visionAdapter.extractProduct("<html><body></body></html>", [], "https://x.test/p"),
  ).toThrow(/no JSON-LD script found/i);
});

test("throws when JSON-LD has wrong @type", () => {
  const html = `<html><head><script type="application/ld+json">{"@type":"BreadcrumbList"}</script></head></html>`;
  expect(() =>
    visionAdapter.extractProduct(html, [], "https://x.test/p"),
  ).toThrow(/unexpected JSON-LD @type/i);
});

test("throws when JSON-LD has no sku", () => {
  const html = `<html><head><script type="application/ld+json">{"@type":"Product","name":"X"}</script></head></html>`;
  expect(() =>
    visionAdapter.extractProduct(html, [], "https://x.test/p"),
  ).toThrow(/missing sku/i);
});

/* -----------------------------------------------------------------
 * mapCategory
 * ----------------------------------------------------------------- */

test("mapCategory strips Home and preserves path", () => {
  expect(visionAdapter.mapCategory(["Home", "Electric Iron"])).toEqual([
    "Electric Iron",
  ]);
  expect(
    visionAdapter.mapCategory(["Home", "Refrigerator", "Glass Door"]),
  ).toEqual(["Refrigerator", "Glass Door"]);
});

test("mapCategory returns null when only Home", () => {
  expect(visionAdapter.mapCategory(["Home"])).toBeNull();
  expect(visionAdapter.mapCategory([])).toBeNull();
});

/* -----------------------------------------------------------------
 * Mosquito bat — Vision post-redesign Specifications accordion
 * ----------------------------------------------------------------- */

test("extracts mosquito bat specs from accordion, keeps description clean", async () => {
  const html = await loadFixture("mosquito-bat-002.html");
  const result = visionAdapter.extractProduct(
    html,
    [],
    "https://vision.com.bd/products/mosquito-bat-002",
  );

  // Core fields from JSON-LD
  expect(result.sourceItemCode).toContain("MKB002");

  expect(result.title.toLowerCase()).toContain("mosquito");
  expect(result.brandText).toBe("Vision");
  expect(result.scrapedBy).toBe("vision");

  // Accordion specs — labels prefixed with group name
  const byLabel = (label: string) =>
    result.specPairs.find((p) => p.label === label)?.value;

  expect(byLabel("Features and safety - Special feature")).toBe("LED light");
  expect(byLabel("Technical specifications - Battery")).toBe("600 mAh");
  expect(byLabel("Technical specifications - Input power")).toContain("220V");
  expect(byLabel("Technical specifications - Input power")).toContain("0.7W");
  expect(byLabel("Technical specifications - Output power")).toContain("DC");

  // Description must NOT include accordion values — those are specs now
  expect(result.descriptionText ?? "").not.toContain("600 mAh");
  expect(result.descriptionText ?? "").not.toContain("LED light");
});