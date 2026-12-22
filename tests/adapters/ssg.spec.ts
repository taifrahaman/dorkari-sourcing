// tests/adapters/ssg.spec.ts

import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
import * as path from "node:path";
import { ssgAdapter } from "@/lib/adapters/ssg.adapter";
import { getAdapter, listAdapterIds } from "@/lib/adapters/registry";
import type { NetworkEntry } from "@/lib/core/types";

const FIXTURE_DIR = path.join(process.cwd(), "tests/fixtures/ssg");

async function loadHtml(): Promise<string> {
  return readFile(path.join(FIXTURE_DIR, "product-slim-series.html"), "utf-8");
}
async function loadDescriptionJson(): Promise<string> {
  return readFile(path.join(FIXTURE_DIR, "product-details.json"), "utf-8");
}

function descriptionNetwork(body: string): NetworkEntry[] {
  return [
    {
      url: "https://api.ssgeshop.com/api/v1/product/storefront/product-details/super-star-slim-series-switch-sockets",
      method: "GET",
      status: 200,
      contentType: "application/json",
      body,
    },
  ];
}

test("registry contains ssg adapter", () => {
  expect(listAdapterIds()).toContain("ssg");
  expect(getAdapter("ssg")).toBe(ssgAdapter);
});

test("extractProducts returns one RawProduct per SKU", async () => {
  const html = await loadHtml();
  const net = descriptionNetwork(await loadDescriptionJson());
  const products = ssgAdapter.extractProducts!(
    html,
    net,
    "https://ssgeshop.com/product/super-star-slim-series-switch-sockets",
  );

  // 17 SKUs in the fixture
  expect(products.length).toBe(17);

  // Every product is a distinct SKU with its own code
  const codes = new Set(products.map((p) => p.sourceItemCode));
  expect(codes.size).toBe(17);

  // Find the 1-gang variant by its attribute suffix
  const oneGang = products.find((p) =>
    p.title.toLowerCase().includes("1 gang 1 way"),
  );
  expect(oneGang).toBeDefined();
  expect(oneGang!.brandText).toBe("Super Star");
  expect(oneGang!.scrapedBy).toBe("ssg");
  expect(oneGang!.sourceItemCode).toBe("1390111301");
  expect(oneGang!.stockText).toBe("In Stock");
  expect(oneGang!.priceText).toBeTruthy();
  expect(Number(oneGang!.priceText)).toBeGreaterThan(0);

  // 4-gang variant is pricier
  const fourGang = products.find((p) =>
    p.title.toLowerCase().includes("4 gang"),
  );
  expect(fourGang).toBeDefined();
  expect(Number(fourGang!.priceText)).toBeGreaterThan(Number(oneGang!.priceText));

  // Shared metadata duplicated onto each variant
  for (const p of products) {
    expect(p.categoryBreadcrumb).toEqual(["Accessories", "Switches & Sockets"]);
    expect(p.descriptionText).toContain("International Standards");
    expect(p.descriptionText).toContain("Fire Retardant");
    expect(p.imageUrls.length).toBeGreaterThanOrEqual(1);
    expect(p.imageUrls[0]).toContain("ssgeshop.s3.ap-south-1.amazonaws.com");
  }

  // Shared specs (non-empty only)
  const sharedLabels = new Set(products[0].specPairs.map((s) => s.label));
  expect(sharedLabels.has("Series")).toBe(true);
  expect(sharedLabels.has("Brands")).toBe(true);
  // Empty spec values must not appear
  expect(products[0].specPairs.find((s) => s.label === "Gang Type")).toBeUndefined();

  // Variant-specific attributes must appear in this product's specPairs
  expect(oneGang!.specPairs.find((s) => s.label === "Gang Type")?.value).toBe(
    "1 Gang 1 Way Switch",
  );
});

test("extractProduct returns the first variant (backward compat)", async () => {
  const html = await loadHtml();
  const net = descriptionNetwork(await loadDescriptionJson());
  const p = ssgAdapter.extractProduct(
    html,
    net,
    "https://ssgeshop.com/product/super-star-slim-series-switch-sockets",
  );
  expect(p.sourceItemCode).toBe("1390111301");
});

test("throws when __NEXT_DATA__ is missing", () => {
  expect(() =>
    ssgAdapter.extractProducts?.("<html><body></body></html>", [], "https://ssgeshop.com/product/x"),
  ).toThrow(/__NEXT_DATA__/);
});

test("description still extracted when network is empty", async () => {
  const html = await loadHtml();
  const products = ssgAdapter.extractProducts!(
    html,
    [],
    "https://ssgeshop.com/product/super-star-slim-series-switch-sockets",
  );
  // No description — but extraction must not throw
  expect(products.length).toBe(17);
  expect(products[0].descriptionText).toBeUndefined();
});

test("mapCategory strips Home", () => {
  expect(ssgAdapter.mapCategory(["Home", "Accessories", "Switches & Sockets"])).toEqual([
    "Accessories",
    "Switches & Sockets",
  ]);
  expect(ssgAdapter.mapCategory(["Home"])).toBeNull();
});