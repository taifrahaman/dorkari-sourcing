import { test, expect } from "@playwright/test";

test("GET /api/adapters returns array with vision", async ({ request }) => {
  const res = await request.get("/api/adapters");
  expect(res.status()).toBe(200);

  const body = await res.json();
  expect(Array.isArray(body.adapters)).toBe(true);

  const vision = body.adapters.find(
    (a: { id: string }) => a.id === "vision",
  );
  expect(vision).toBeDefined();
  expect(vision.displayName).toBe("Vision Electronics");
  expect(vision.baseUrl).toBe("https://vision.com.bd");
  expect(vision.skuPrefix).toBe("VIS");
});

test("GET /api/adapters returns only serializable fields", async ({
  request,
}) => {
  const res = await request.get("/api/adapters");
  const body = await res.json();

  for (const adapter of body.adapters) {
    expect(Object.keys(adapter).sort()).toEqual(
      ["baseUrl", "displayName", "id", "skuPrefix"].sort(),
    );
  }
});
