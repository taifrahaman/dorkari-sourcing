// tests/adapters/url.spec.ts

import { test, expect } from "@playwright/test";
import { classifyUrl, detectBrandFromUrl } from "@/lib/sourcing/url";

test("detectBrandFromUrl picks vision vs walton from hostname", () => {
  expect(detectBrandFromUrl("https://vision.com.bd/products/foo")).toBe("vision");
  expect(detectBrandFromUrl("https://waltonbd.com/refrigerator/top-mount/foo")).toBe("walton");
  expect(detectBrandFromUrl("https://example.com/foo")).toBeNull();
  expect(detectBrandFromUrl("")).toBeNull();
  expect(detectBrandFromUrl("not a url")).toBeNull();
});

test("classifyUrl — Vision", () => {
  expect(classifyUrl("https://vision.com.bd/products", "vision")).toBe("listing");
  expect(classifyUrl("https://vision.com.bd/products?category=refrigerators", "vision")).toBe("listing");
  expect(classifyUrl("https://vision.com.bd/products/dry-iron-dei-011", "vision")).toBe("product");
  expect(classifyUrl("https://vision.com.bd/air-conditioning-refrigeration/refrigerators", "vision")).toBe("listing");
});

test("classifyUrl — Walton", () => {
  expect(classifyUrl("https://waltonbd.com/refrigerator/top-mount", "walton")).toBe("listing");
  expect(
    classifyUrl("https://waltonbd.com/refrigerator/top-mount/wnj-5e8-sece-xx-inverter", "walton"),
  ).toBe("product");
  expect(classifyUrl("https://waltonbd.com/refrigerator", "walton")).toBe("unknown");
  expect(classifyUrl("https://waltonbd.com/", "walton")).toBe("unknown");
});

test("classifyUrl — Walton product WITHOUT brand hint still classifies correctly via hostname", () => {
  // Regression test for the bug: no brand passed, must still detect from hostname
  expect(
    classifyUrl("https://waltonbd.com/refrigerator/top-mount/wnj-5e8-sece-xx-inverter"),
  ).toBe("product");
});