import { test, expect } from "@playwright/test";

test("GET /api/health returns ok", async ({ request }) => {
  const res = await request.get("/api/health");

  expect(res.status()).toBe(200);

  const body = await res.json();
  expect(body.ok).toBe(true);
  expect(body.service).toBe("dorkari-sourcing");
  expect(body.timestamp).toBeDefined();
});
