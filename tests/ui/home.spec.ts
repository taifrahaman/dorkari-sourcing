import { test, expect } from "@playwright/test";
import {
  startVisionFixtureServer,
  type VisionFixtureServer,
} from "../fixtures/vision-fixture-server";

/* -----------------------------------------------------------------
 * Smoke — page renders with the right controls
 * ----------------------------------------------------------------- */

test("home page renders brand dropdown, URL input, extract button", async ({
  page,
}) => {
  await page.goto("/");

  await expect(
    page.getByRole("heading", { name: /dorkari sourcing/i }),
  ).toBeVisible();

  const brandSelect = page.getByLabel("Brand", { exact: true });
  await expect(brandSelect).toBeVisible();
  await expect(brandSelect).toContainText("Vision Electronics", {
    timeout: 10_000,
  });

  await expect(page.getByLabel("URL", { exact: true })).toBeVisible();

  const extractBtn = page.getByRole("button", { name: /extract/i });
  await expect(extractBtn).toBeVisible();
  // No URL → button disabled
  await expect(extractBtn).toBeDisabled();
});

/* -----------------------------------------------------------------
 * End-to-end — paste fixture URL → click Extract → see RawProduct
 * ----------------------------------------------------------------- */

test("end-to-end: extract dry iron from fixture server", async ({ page }) => {
  let fixture: VisionFixtureServer | null = null;
  try {
    fixture = await startVisionFixtureServer("dry-iron-dei-011");

    await page.goto("/");

    // Wait for adapters to load
    await expect(page.getByLabel("Brand", { exact: true })).toContainText(
      "Vision Electronics",
      { timeout: 10_000 },
    );

    await page
      .getByLabel("URL", { exact: true })
      .fill(`${fixture.url}/products/dry-iron-dei-011`);

    const extractBtn = page.getByRole("button", { name: /extract/i });
    await expect(extractBtn).toBeEnabled();
    await extractBtn.click();

    // Product panel appears with the expected SKU and title
    const panel = page.getByTestId("product-panel");
    await expect(panel).toBeVisible({ timeout: 30_000 });
    await expect(panel).toContainText("VIS-DEI-011");
    await expect(panel).toContainText("Dry Iron DEI 011");
    await expect(panel).toContainText("Vision");
  } finally {
    if (fixture) await fixture.close();
  }
});
