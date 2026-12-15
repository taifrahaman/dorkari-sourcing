import { test, expect } from "@playwright/test";
import {
  startFixtureServer,
  type FixtureServer,
} from "../fixtures/fixture-server";

let fixture: FixtureServer;

test.beforeAll(async () => {
  fixture = await startFixtureServer();
});

test.afterAll(async () => {
  await fixture.close();
});

test("POST /api/scrape returns HTML and captures JSON XHR", async ({
  request,
}) => {
  const res = await request.post("/api/scrape", {
    data: { url: `${fixture.url}/` },
  });

  expect(res.status()).toBe(200);

  const body = await res.json();
  expect(body.status).toBe(200);
  expect(body.finalUrl).toBe(`${fixture.url}/`);
  expect(body.html).toContain("Test Product");
  expect(body.html).toContain("$99.99");

  // Network capture — the JSON fetch must be in the response
  const jsonCall = body.network.find((n: { url: string }) =>
    n.url.endsWith("/api/product"),
  );
  expect(jsonCall).toBeDefined();
  expect(jsonCall.contentType).toContain("application/json");
  expect(JSON.parse(jsonCall.body).name).toBe("Test Product");
});

test("POST /api/scrape rejects missing url", async ({ request }) => {
  const res = await request.post("/api/scrape", { data: {} });
  expect(res.status()).toBe(400);
});

test("POST /api/scrape rejects non-url string", async ({ request }) => {
  const res = await request.post("/api/scrape", {
    data: { url: "not-a-url" },
  });
  expect(res.status()).toBe(400);
});

test("POST /api/scrape rejects non-http scheme", async ({ request }) => {
  const res = await request.post("/api/scrape", {
    data: { url: "ftp://example.com/file" },
  });
  expect(res.status()).toBe(400);
});
