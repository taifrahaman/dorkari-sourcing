import { test, expect } from "@playwright/test";
import { visionAdapter } from "@/lib/adapters/vision.adapter";

const LISTING_URL = "https://vision.com.bd/products?category=refrigerators";

test("extractProductUrlsFromListing resolves and filters product links", () => {
  const html = `
    <html><body>
      <a href="/products/refrigerators-a">A</a>
      <a href="/products/refrigerators-b">B</a>
      <a href="/products/refrigerators-a">A duplicate</a>
      <a href="/products?category=refrigerators&limit=20&page=2">Page 2</a>
      <a href="https://vision.com.bd/products/refrigerators-c">C absolute</a>
      <a href="https://external.example/products/x">external</a>
      <a href="/other/path">other</a>
    </body></html>
  `;
  const urls = visionAdapter
    .extractProductUrlsFromListing(html, LISTING_URL)
    .sort();

  expect(urls).toEqual(
    [
      "https://vision.com.bd/products/refrigerators-a",
      "https://vision.com.bd/products/refrigerators-b",
      "https://vision.com.bd/products/refrigerators-c",
    ].sort(),
  );
});

test("extractNextListingPageUrl finds aria-label next", () => {
  const html = `<a href="/products?category=refrigerators&limit=20&page=2" aria-label="Next page">next icon</a>`;
  const next = visionAdapter.extractNextListingPageUrl!(html, LISTING_URL);
  expect(next).toBe(
    "https://vision.com.bd/products?category=refrigerators&limit=20&page=2",
  );
});

test("extractNextListingPageUrl falls back to text Next", () => {
  const html = `<a href="/products?category=x&page=3">Next</a>`;
  const next = visionAdapter.extractNextListingPageUrl!(html, LISTING_URL);
  expect(next).toBe(
    "https://vision.com.bd/products?category=x&page=3",
  );
});

test("extractNextListingPageUrl returns null when no next", () => {
  const html = `<a href="/products?category=x&page=1">Prev</a>`;
  expect(
    visionAdapter.extractNextListingPageUrl!(html, LISTING_URL),
  ).toBeNull();
});
