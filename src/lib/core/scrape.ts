/**
 * Puppeteer wrapper — headless Chromium page fetch with network capture.
 *
 * One shared browser instance across calls (launching Chromium takes ~1s,
 * reusing it is fast). Dies when the parent Node process exits, or via
 * closeBrowser() for CLI scripts.
 */

import puppeteer, { type Browser } from "puppeteer";
import type { ScrapeOptions, ScrapeResult, NetworkEntry } from "./types";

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
  if (!browserPromise) return;
  try {
    const browser = await browserPromise;
    await browser.close();
  } catch {
    // already closed, or never launched — ignore
  }
  browserPromise = null;
}

export async function scrapePage(
  url: string,
  opts: ScrapeOptions = {},
): Promise<ScrapeResult> {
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
