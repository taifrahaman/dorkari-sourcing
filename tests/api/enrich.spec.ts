import { test, expect } from "@playwright/test";

test("POST /api/enrich rejects missing product", async ({ request }) => {
  const res = await request.post("/api/enrich", { data: {} });
  expect(res.status()).toBe(400);
  const body = await res.json();
  expect(body.error).toMatch(/invalid request/i);
});

test("POST /api/enrich rejects product missing required fields", async ({ request }) => {
  const res = await request.post("/api/enrich", { data: { product: { title: "Only title" } } });
  expect(res.status()).toBe(400);
});

test("POST /api/enrich rejects invalid JSON body", async ({ request }) => {
  const res = await request.post("/api/enrich", {
    headers: { "content-type": "application/json" },
    data: "not-json",
  });
  expect(res.status()).toBe(400);
});
