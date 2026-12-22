// tests/adapters/walton.spec.ts

import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
import * as path from "node:path";
import { waltonAdapter } from "@/lib/adapters/walton.adapter";
import { getAdapter, listAdapterIds } from "@/lib/adapters/registry";

const FIXTURE_DIR = path.join(process.cwd(), "tests/fixtures/walton");

async function loadFixture(name: string): Promise<string> {
  return readFile(path.join(FIXTURE_DIR, name), "utf-8");
}

/* ---- Registry ---- */

test("registry contains walton adapter", () => {
  expect(listAdapterIds()).toContain("walton");
  expect(getAdapter("walton")).toBe(waltonAdapter);
});

/* ---- Product extraction ---- */

test("extracts product with spec table, price, images", async () => {
  const html = await loadFixture("wnj-5e8-sece-xx-inverter.html");
  const result = waltonAdapter.extractProduct(
    html,
    [],
    "https://waltonbd.com/refrigerator/top-mount/wnj-5e8-sece-xx-inverter",
  );

  // SKU from URL slug (uppercased)
  expect(result.sourceItemCode).toBe("WNJ-5E8-SECE-XX-INVERTER");
  expect(result.title).toContain("WNJ-5E8-SECE-XX");
  expect(result.brandText).toBe("Walton");
  expect(result.scrapedBy).toBe("walton");
  expect(result.stockText).toBeUndefined();

  // Price — ৳77,990 MSRP
  expect(result.comparePriceText).toBe("77990");
  expect(result.costPriceText).toBe("54593"); // 70% of 77990
  const sellNum = Number(result.priceText);
  expect(sellNum).toBeGreaterThanOrEqual(60850); // 78% ceil to 50
  expect(sellNum).toBeLessThanOrEqual(66250);    // 85% floor to 50
  expect(sellNum % 50).toBe(0);

  // Specs — 35 from the table + 4 warranty
  expect(result.specPairs.length).toBeGreaterThanOrEqual(35);

  const byLabel = (label: string) =>
    result.specPairs.find((p) => p.label === label)?.value;

  expect(byLabel("Cooling Features - Type")).toBe("No-Frost");
  expect(byLabel("Capacity - Gross Volume")).toBe("555 Ltr.");
  expect(byLabel("Capacity - Net Volume")).toBe("483 Ltr.");
  expect(byLabel("Capacity - Net Weight")).toBe("86 ± 2 Kg");
  expect(byLabel("Performance Parameters - Compressor Technology")).toBe(
    "BLDC Inverter",
  );
  expect(byLabel("Dimensions and Weights - Width")).toBe("735 mm");
  expect(byLabel("Dimensions and Weights - Depth")).toBe("837 mm");
  expect(byLabel("Dimensions and Weights - Height")).toBe("1880 mm");
  expect(byLabel("Packaging Details - Width")).toBe("800 mm");

  // Warranty — structured cards + policy sections
  const warrantyPairs = result.specPairs.filter((p) =>
    p.label.startsWith("Warranty - "),
  );
  expect(warrantyPairs.length).toBeGreaterThanOrEqual(9);

  expect(byLabel("Warranty - Residential Use - Replacement Guarantee")).toBe(
    "1 Year (Conditions Apply)",
  );
  expect(byLabel("Warranty - Residential Use - Main Parts (Compressor)")).toBe(
    "12 Years",
  );
  expect(byLabel("Warranty - Residential Use - Door")).toBe("3 Years *");
  expect(byLabel("Warranty - Residential Use - Spare Parts")).toBe("4 Years *");
  expect(byLabel("Warranty - Residential Use - After Sales Service")).toBe(
    "5 Years *",
  );
  expect(byLabel("Warranty - Commercial Use - Main Parts (Compressor)")).toBe(
    "4 Years",
  );

  // Policy-level entries (Warranty Does Not Cover / Important Notice)
  const policyPairs = warrantyPairs.filter((p) =>
    /does not cover|important notice/i.test(p.label),
  );
  expect(policyPairs.length).toBeGreaterThanOrEqual(1);

  // Images — only primary-images(never additional-images, which have wrong path)
  expect(result.imageUrls.length).toBeGreaterThanOrEqual(1);
  expect(result.imageUrls.every((u) => u.includes("/primary-images/"))).toBe(true);
  expect(result.imageUrls.every((u) => !u.includes("/additional-images/"))).toBe(true);

  // Weight / dimensions derived from spec pairs
  expect(result.weight).toBe("86 ± 2 Kg");
  expect(result.dimensions).toBe("735 mm × 837 mm × 1880 mm");

  // Breadcrumb — includes Home (mapCategory filters it); no product entry
  expect(result.categoryBreadcrumb).toContain("Home");
  expect(result.categoryBreadcrumb).toContain("Refrigerator");
  expect(result.categoryBreadcrumb).toContain("Top Mount");
  expect(result.categoryBreadcrumb.every((b) => !/WNJ-5E8/i.test(b))).toBe(true);
});

/* ---- Listing URL extraction ---- */

test("extractProductUrlsFromListing returns only leaf products", async () => {
  const html = await loadFixture("category-refrigerator-top-mount.html");
  const urls = waltonAdapter
    .extractProductUrlsFromListing(
      html,
      "https://waltonbd.com/refrigerator/top-mount",
    )
    .sort();

  expect(urls.length).toBeGreaterThanOrEqual(5);
  expect(urls).toContain(
    "https://waltonbd.com/refrigerator/top-mount/wnj-5e8-sece-xx-inverter",
  );
  // Nav noise excluded
  expect(urls.every((u) => !u.includes("/contact"))).toBe(true);
  expect(urls.every((u) => !u.includes("/about"))).toBe(true);
  // Only one segment deeper than listing
  expect(
    urls.every((u) => {
      const p = new URL(u).pathname;
      return /^\/refrigerator\/top-mount\/[^/]+$/.test(p);
    }),
  ).toBe(true);
});

test("extractNextListingPageUrl finds next page", async () => {
  const html = await loadFixture("category-refrigerator-top-mount.html");
  const next = waltonAdapter.extractNextListingPageUrl?.(
    html,
    "https://waltonbd.com/refrigerator/top-mount",
  );
  expect(next).toBe("https://waltonbd.com/refrigerator/top-mount?page=2");
});

test("extractNextListingPageUrl returns null on last page", () => {
  const html = `<a href="?page=2">2</a><a href="?page=3">3</a>`;
  expect(
    waltonAdapter.extractNextListingPageUrl?.(
      html,
      "https://waltonbd.com/refrigerator/top-mount?page=3",
    ),
  ).toBeNull();
});

/* ---- mapCategory ---- */

test("mapCategory strips Home and preserves path", () => {
  expect(
    waltonAdapter.mapCategory(["Home", "Refrigerator", "Top Mount"]),
  ).toEqual(["Refrigerator", "Top Mount"]);
  expect(waltonAdapter.mapCategory(["Home", "Refrigerator"])).toEqual([
    "Refrigerator",
  ]);
});

test("mapCategory returns null when only Home", () => {
  expect(waltonAdapter.mapCategory(["Home"])).toBeNull();
  expect(waltonAdapter.mapCategory([])).toBeNull();
});

/* ---- Error paths ---- */

test("throws when no SKU in URL", () => {
  expect(() =>
    waltonAdapter.extractProduct(
      "<html></html>",
      [],
      "https://waltonbd.com/",
    ),
  ).toThrow(/no SKU/i);
});

test("throws when no title found", () => {
  expect(() =>
    waltonAdapter.extractProduct(
      "<html><body></body></html>",
      [],
      "https://waltonbd.com/refrigerator/top-mount/foo",
    ),
  ).toThrow(/no title/i);
});


/* ---- Blender (product-first URL, Product Highlights description) ---- */

test("extracts blender with Product Highlights as description", async () => {
  const html = await loadFixture("product-blender.html");
  const result = waltonAdapter.extractProduct(
    html,
    [],
    "https://waltonbd.com/wbl-15p250/home-appliances",
  );

  // Title from <title> tag (WALTON Blender WBL-15P250)
  expect(result.title).toContain("WBL-15P250");
  expect(result.brandText).toBe("Walton");

  // Price — ৳3,090 MSRP
  expect(result.comparePriceText).toBe("3090");
  expect(result.costPriceText).toBe("2163"); // 70% of 3090

  // Spec table groups
  const byLabel = (label: string) =>
    result.specPairs.find((p) => p.label === label)?.value;
  expect(byLabel("General Specifications - Function")).toBe("Multi-functional Blender");
  expect(byLabel("General Specifications - Power")).toBe("500 Watt");
  expect(byLabel("General Specifications - RPM")).toBe("20000 RPM");
  expect(byLabel("Dimensions and Weights - Net Weight")).toBe("1.7 Kg");
  expect(byLabel("Special Features - Safety Feature")).toBe(
    "Automatic Thermal Protection System",
  );

  // Warranty from extra tab
  expect(byLabel("Warranty - Residential Use - Main Parts (Compressor)")).toBe("1 Years");
  expect(byLabel("Warranty - Residential Use - Spare Parts")).toBe("12 Months");

  // Description — Product Highlights from the description tab
  expect(result.descriptionText).toBeTruthy();
  expect(result.descriptionText).toContain("Product Highlights");
  expect(result.descriptionText).toContain("Multi-functional Blender");
  expect(result.descriptionText).toContain("1.5 Liter BPA free strong jar");
  expect(result.descriptionText).toContain("Overheat protection");
});