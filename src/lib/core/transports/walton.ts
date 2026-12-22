// src/lib/core/transports/walton.ts
//
// Patchright transport for waltonbd.com.
//
// Cloudflare Managed Challenge is required on the entire zone (including
// robots.txt and sitemap.xml), so the only reliable way in is a real headed
// Chrome with a persistent profile that keeps cf_clearance warm.
//
// Contract: returns the same ScrapeResult shape as src/lib/core/scrape.ts so
// the rest of the pipeline (discover.ts, /api/extract, /api/scrape) never
// knows or cares that Walton goes through a different transport.
//
// Notes:
// - headless: false is required — Cloudflare flags headless in this tier.
// - PROFILE_DIR holds the cf_clearance cookie (1-year expiry from our test).
// - waitUntil is forced to "domcontentloaded": Walton is SSR, no hydration
//   wait needed, and Playwright doesn't accept Puppeteer's "networkidle0"/"2".

import type { BrowserContext } from "patchright";
import path from "node:path";
import os from "node:os";
import type { ScrapeOptions, ScrapeResult, NetworkEntry } from "../types";

const PROFILE_DIR = path.join(os.homedir(), ".cache", "walton-profile");
const CHALLENGE_TITLES = [
  "Just a moment",
  "Attention Required",
  "Checking your browser",
];
const MAX_CAPTURED_BODY_BYTES = 500_000;
const DEFAULT_TIMEOUT_MS = 60_000;
const CHALLENGE_WAIT_MS = 60_000;

let ctxPromise: Promise<BrowserContext> | null = null;

function getCtx(): Promise<BrowserContext> {
  if (!ctxPromise) {
    ctxPromise = (async () => {
      const { chromium } = await import("patchright");
      return chromium.launchPersistentContext(PROFILE_DIR, {
        channel: "chrome",
        headless: false,
        viewport: { width: 1366, height: 900 },
        locale: "en-US",
        timezoneId: "Asia/Dhaka",
      });
    })().catch((err) => {
      ctxPromise = null;
      throw err;
    });
  }
  return ctxPromise;
}

/** Close the persistent Walton browser. Called by scrape.ts#closeBrowser(). */
export async function closeWaltonBrowser(): Promise<void> {
  if (!ctxPromise) return;
  try {
    const ctx = await ctxPromise;
    await ctx.close();
  } catch {
    // already closed
  }
  ctxPromise = null;
}

export async function scrapeWaltonPage(
  url: string,
  opts: ScrapeOptions = {},
): Promise<ScrapeResult> {
  const { captureNetwork = true, timeoutMs = DEFAULT_TIMEOUT_MS } = opts;

  const startedAt = Date.now();
  const ctx = await getCtx();
  const page = await ctx.newPage();
  const network: NetworkEntry[] = [];

  try {
    if (captureNetwork) {
      page.on("response", async (response) => {
        const request = response.request();
        const type = request.resourceType();
        const contentType = response.headers()["content-type"] ?? "";
        const isJson = contentType.includes("application/json");
        const isXhrLike = type === "xhr" || type === "fetch";

        if (!isJson && !isXhrLike) return;

        const entry: NetworkEntry = {
          url: response.url(),
          method: request.method(),
          status: response.status(),
          contentType,
        };

        try {
          const contentLength = Number(
            response.headers()["content-length"] ?? "0",
          );
          if (contentLength > MAX_CAPTURED_BODY_BYTES) {
            entry.bodyError = `body too large (${contentLength} bytes)`;
          } else {
            entry.body = await response.text();
          }
        } catch (err) {
          entry.bodyError =
            err instanceof Error ? err.message : "unknown body error";
        }

        network.push(entry);
      });
    }

       let response = await page.goto(url, {
      waitUntil: "domcontentloaded",
      timeout: Math.max(timeoutMs, DEFAULT_TIMEOUT_MS),
    });
    // Wait out the Managed Challenge if it fired. Cheap when cf_clearance
    // is warm — the wait condition resolves immediately.
    await page
      .waitForFunction(
        (titles: string[]) => !titles.some((t) => document.title.includes(t)),
        CHALLENGE_TITLES,
        { timeout: CHALLENGE_WAIT_MS },
      )
      .catch(() => {
        // If still challenged, we return whatever HTML we got; the adapter
        // will fail its field extraction and surface a clear error.
      });

    // The initial response was a challenge (403/503). The in-page JS has now
    // resolved it and cf_clearance is set. Reload to get the real content
    // and the correct status — cheap, since the cookie is now warm.
    if (response && (response.status() === 403 || response.status() === 503)) {
      response = await page.reload({
        waitUntil: "domcontentloaded",
        timeout: Math.max(timeoutMs, DEFAULT_TIMEOUT_MS),
      });
    }

    // Wait for JS-rendered content — Walton's product page tab UI
    // (Description/Specification/Gallery/Warranty) and the "Product
    // Highlights" block inside the Description tab render client-side after
    // domcontentloaded. Capturing HTML immediately misses them.
    await page
      .waitForLoadState("networkidle", { timeout: 5000 })
      .catch(() => {});
    await page.waitForTimeout(1000);

    const status = response?.status() ?? 0;
    const finalUrl = page.url();
    const html = await page.content();

    return {
      finalUrl,
      status,
      html,
      network,
      durationMs: Date.now() - startedAt,
    };
  } finally {
    await page.close().catch(() => {});
  }
}