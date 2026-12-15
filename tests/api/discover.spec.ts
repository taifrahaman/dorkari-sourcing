import { test, expect } from "@playwright/test";
import {
  startVisionDiscoveryFixtureServer,
  type VisionDiscoveryFixtureServer,
} from "../fixtures/vision-discovery-fixture-server";

let fixture: VisionDiscoveryFixtureServer;

test.beforeAll(async () => {
  fixture = await startVisionDiscoveryFixtureServer();
});

test.afterAll(async () => {
  await fixture.close();
});

test("POST /api/discover finds all product URLs across pages", async ({
  request,
}) => {
  const res = await request.post("/api/discover", {
    data: {
      brand: "vision",
      url: `${fixture.url}/products?category=refrigerators`,
    },
  });

  expect(res.status()).toBe(200);

  const body = await res.json();
  expect(body.listingPagesVisited.length).toBe(2);
  expect(body.productUrls.sort()).toEqual(
    [
      `${fixture.url}/products/refrigerators-a`,
      `${fixture.url}/products/refrigerators-b`,
      `${fixture.url}/products/refrigerators-c`,
      `${fixture.url}/products/refrigerators-d`,
    ].sort(),
  );
});

test("POST /api/discover starting from page 2 returns only page 2 products", async ({
  request,
}) => {
  const res = await request.post("/api/discover", {
    data: {
      brand: "vision",
      url: `${fixture.url}/products?category=refrigerators&limit=20&page=2`,
    },
  });

  expect(res.status()).toBe(200);
  const body = await res.json();
  expect(body.listingPagesVisited.length).toBe(1);
  expect(body.productUrls.sort()).toEqual(
    [
      `${fixture.url}/products/refrigerators-c`,
      `${fixture.url}/products/refrigerators-d`,
    ].sort(),
  );
});

test("POST /api/discover rejects unknown brand", async ({ request }) => {
  const res = await request.post("/api/discover", {
    data: {
      brand: "nonexistent",
      url: `${fixture.url}/products?category=refrigerators`,
    },
  });
  expect(res.status()).toBe(400);
});

test("POST /api/discover rejects invalid URL", async ({ request }) => {
  const res = await request.post("/api/discover", {
    data: { brand: "vision", url: "not-a-url" },
  });
  expect(res.status()).toBe(400);
});
