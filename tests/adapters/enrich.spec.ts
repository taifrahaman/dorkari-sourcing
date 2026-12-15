// tests/adapters/enrich.spec.ts


import { test, expect } from "@playwright/test";
import {
  startVisionFixtureServer,
  type VisionFixtureServer,
} from "../fixtures/vision-fixture-server";

const MOCK_ENRICHED = {
  nameEn: "Vision 1000W Dry Iron VIS-DEI-011",
  nameBn: "ভিশন ১০০০ ওয়াট ড্রাই আয়রন VIS-DEI-011",
  descriptionEn:
    "<p>Reliable dry ironing with 1000W performance.</p><ul><li><strong>Auto power off:</strong> Turns off at target temperature.</li></ul>",
  descriptionBn:
    "<p>১০০০ ওয়াট ক্ষমতায় নির্ভরযোগ্য ড্রাই আয়রনিং।</p><ul><li><strong>অটো পাওয়ার অফ:</strong> টার্গেট তাপমাত্রায় বন্ধ হয়।</li></ul>",
  specs: [],
  weight: null,
  dimensions: null,
  boxContents: [],
};

test("extract then enrich shows Gemini-written copy", async ({ page }) => {
  let fixture: VisionFixtureServer | null = null;
  try {
    // Mock /api/enrich so tests never hit the real Gemini API.
    await page.route("**/api/enrich", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ enriched: MOCK_ENRICHED }),
      });
    });

    fixture = await startVisionFixtureServer("dry-iron-dei-011");

    await page.goto("/");
    await expect(page.getByLabel("Brand", { exact: true })).toContainText(
      "Vision Electronics",
      { timeout: 10_000 },
    );

    await page
      .getByLabel("URL", { exact: true })
      .fill(`${fixture.url}/products/dry-iron-dei-011`);

    await page.getByRole("button", { name: /^extract$/i }).click();

    const productPanel = page.getByTestId("product-panel");
    await expect(productPanel).toBeVisible({ timeout: 30_000 });
    await expect(productPanel).toContainText("VIS-DEI-011");

    const enrichBtn = page.getByRole("button", { name: /enrich with gemini/i });
    await expect(enrichBtn).toBeVisible();
    await enrichBtn.click();

    const enrichedPanel = page.getByTestId("enriched-panel");
    await expect(enrichedPanel).toBeVisible({ timeout: 10_000 });
    await expect(enrichedPanel).toContainText("Vision 1000W Dry Iron VIS-DEI-011");
    await expect(enrichedPanel).toContainText("ভিশন ১০০০ ওয়াট ড্রাই আয়রন");

    await expect(page.getByTestId("enriched-description-en")).toContainText(
      "Reliable dry ironing",
    );
    await expect(page.getByTestId("enriched-description-bn")).toContainText(
      "নির্ভরযোগ্য ড্রাই আয়রনিং",
    );
  } finally {
    if (fixture) await fixture.close();
  }
});
