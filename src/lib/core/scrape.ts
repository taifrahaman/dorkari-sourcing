// src/lib/core/scrape.ts

/**
 * Puppeteer wrapper — headless Chromium page fetch with network capture.
 *
 * One shared browser instance across calls (launching Chromium takes ~1s,
 * reusing it is fast). Dies when the parent Node process exits, or via
 * closeBrowser() for CLI scripts.
 */

import puppeteer, { type Browser } from "puppeteer";
import type { ScrapeOptions, ScrapeResult, NetworkEntry } from "./types";
import { scrapeWaltonPage, closeWaltonBrowser } from "./transports/walton";

const DEFAULT_TIMEOUT_MS = 30_000;
const MAX_CAPTURED_BODY_BYTES = 500_000;

let browserPromise: Promise<Browser> | null = null;

function getBrowser(): Promise<Browser> {
  if (!browserPromise) {
    browserPromise = puppeteer.launch({ headless: true }).catch((err) => {
      browserPromise = null;
      throw err;
    });
  }
  return browserPromise;
}

export async function closeBrowser(): Promise<void> {
  await closeWaltonBrowser();
  if (!browserPromise) return;
  try {
    const browser = await browserPromise;
    await browser.close();
  } catch {
    // already closed, or never launched — ignore
  }
  browserPromise = null;
}

function isWaltonUrl(url: string): boolean {
  try {
    const host = new URL(url).hostname;
    return host === "waltonbd.com" || host.endsWith(".waltonbd.com");
  } catch {
    return false;
  }
}

export async function scrapePage(
  url: string,
  opts: ScrapeOptions = {},
): Promise<ScrapeResult> {
  if (isWaltonUrl(url)) {
    return scrapeWaltonPage(url, opts);
  }

  const {
    captureNetwork = true,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    waitUntil = "networkidle2",
  } = opts;
  const startedAt = Date.now();
  const browser = await getBrowser();
  const page = await browser.newPage();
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

    const response = await page.goto(url, { waitUntil, timeout: timeoutMs });
    const status = response?.status() ?? 0;
    const finalUrl = page.url();

    // SSG's product description block is rendered into the DOM only after
    // the page's XHRs finish. `domcontentloaded` returns before that, so
    // grab the HTML before the description exists. Wait for the block
    // (best-effort — never fail the scrape if it doesn't appear).
    if (/ssgeshop\.com/i.test(url)) {
      try {
        await page.waitForSelector(
          '[id^="product-description-id-"] .html-content',
          { timeout: Math.min(timeoutMs, 8_000) },
        );
      } catch {
        // description never rendered — fall through, adapter falls back to XHR
      }
    }

    const html = await page.content();

    return {
      finalUrl,
      status,
      html,
      network,
      durationMs: Date.now() - startedAt,
    };
  } finally {
    await page.close();
  }
}
