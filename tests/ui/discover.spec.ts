import { test, expect } from "@playwright/test";
import {
  startVisionDiscoveryFixtureServer,
  type VisionDiscoveryFixtureServer,
} from "../fixtures/vision-discovery-fixture-server";

test("category URL discovers products and can extract all", async ({ page }) => {
  let fixture: VisionDiscoveryFixtureServer | null = null;
  try {
    fixture = await startVisionDiscoveryFixtureServer();

    await page.goto("/");

    await expect(page.getByLabel("Brand", { exact: true })).toContainText(
      "Vision Electronics",
      { timeout: 10_000 },
    );

    await page
      .getByLabel("URL", { exact: true })
      .fill(`${fixture.url}/products?category=refrigerators`);

    await page.getByRole("button", { name: /^extract$/i }).click();

    // Wait for the discovery panel and confirm it found 4 products
    const discoveryPanel = page.getByTestId("discovery-panel");
    await expect(discoveryPanel).toBeVisible({ timeout: 60_000 });
    await expect(
      discoveryPanel.getByRole("button", { name: /extract all 4 products/i }),
    ).toBeVisible();

    // Click "Extract all"
    await discoveryPanel.getByRole("button", { name: /extract all/i }).click();

    // Wait for the bulk panel and for extract progress to reach 4/4
    const bulkPanel = page.getByTestId("bulk-results");
    await expect(bulkPanel).toBeVisible({ timeout: 30_000 });
    await expect(bulkPanel).toContainText("4/4", { timeout: 120_000 });
  } finally {
    if (fixture) await fixture.close();
  }
});
