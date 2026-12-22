import { test, expect } from "@playwright/test";
import {
  startVisionFixtureServer,
  type VisionFixtureServer,
} from "../fixtures/vision-fixture-server";
import {
  startFixtureServer,
  type FixtureServer,
} from "../fixtures/fixture-server";

let visionFixture: VisionFixtureServer;

test.beforeAll(async () => {
  visionFixture = await startVisionFixtureServer("dry-iron-dei-011");
});

test.afterAll(async () => {
  await visionFixture.close();
});

test("POST /api/extract scrapes + extracts Vision product", async ({
  request,
}) => {
  const res = await request.post("/api/extract", {
    data: {
      brand: "vision",
      url: `${visionFixture.url}/products/dry-iron-dei-011`,
    },
  });

  expect(res.status()).toBe(200);

  const body = await res.json();
  expect(body.extractionError).toBeUndefined();
  expect(body.product).toBeTruthy();
  expect(body.product.sourceItemCode).toBe("VIS-DEI-011");
  expect(body.product.title).toBe("Dry Iron DEI 011");
  expect(body.product.brandText).toBe("Vision");
  expect(body.product.comparePriceText).toBe("1500");
  expect(body.product.costPriceText).toBe("1050");
  const selling = Number(body.product.priceText);
  expect(selling).toBeGreaterThanOrEqual(1170);
  expect(selling).toBeLessThanOrEqual(1275);
  expect(selling % 50).toBe(0);
  expect(body.product.scrapedBy).toBe("vision");
  expect(Array.isArray(body.product.specPairs)).toBe(true);
  expect(Array.isArray(body.product.categoryBreadcrumb)).toBe(true);
});

test("POST /api/extract rejects unknown brand", async ({ request }) => {
  const res = await request.post("/api/extract", {
    data: { brand: "nonexistent", url: "https://example.com/product" },
  });

  expect(res.status()).toBe(400);
  const body = await res.json();
  expect(body.error).toMatch(/unknown brand/i);
});

test("POST /api/extract rejects invalid URL", async ({ request }) => {
  const res = await request.post("/api/extract", {
    data: { brand: "vision", url: "not-a-url" },
  });
  expect(res.status()).toBe(400);
});

test("POST /api/extract rejects missing brand", async ({ request }) => {
  const res = await request.post("/api/extract", {
    data: { url: "https://example.com/product" },
  });
  expect(res.status()).toBe(400);
});

test("POST /api/extract returns extractionError for page without JSON-LD", async ({
  request,
}) => {
  const genericFixture: FixtureServer = await startFixtureServer();
  try {
    const res = await request.post("/api/extract", {
      data: {
        brand: "vision",
        url: `${genericFixture.url}/`,
      },
    });

    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.product).toBeNull();
    expect(body.extractionError).toMatch(/no JSON-LD script found/i);
    expect(body.scrape).toBeTruthy();
  } finally {
    await genericFixture.close();
  }
});
