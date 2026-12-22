// src/app/api/extract/route.ts

import { NextResponse } from "next/server";
import { z } from "zod";
import { scrapePage } from "@/lib/core/scrape";
import { getAdapter } from "@/lib/adapters/registry";

const HttpUrl = z
  .string()
  .url()
  .refine(
    (u) => u.startsWith("http://") || u.startsWith("https://"),
    { message: "URL must use http or https" },
  );

const ExtractRequestSchema = z.object({
  brand: z.string().min(1),
  url: HttpUrl,
  options: z
    .object({
      timeoutMs: z.number().int().positive().max(120_000).optional(),
    })
    .optional(),
});

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = ExtractRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid request", issues: parsed.error.issues },
      { status: 400 },
    );
  }

  const { brand, url, options } = parsed.data;

  const adapter = getAdapter(brand);
  if (!adapter) {
    return NextResponse.json(
      { error: `Unknown brand "${brand}"` },
      { status: 400 },
    );
  }

  // NOTE: URL is not validated against adapter.baseUrl. For a local dev
  // tool this is acceptable. Add the check (or an env allowlist) during
  // the hardening phase before deploying anywhere shared.
  try {
    const scrape = await scrapePage(url, {
      waitUntil: "domcontentloaded",
      captureNetwork: true,
      timeoutMs: options?.timeoutMs,
    });

    try {
      const products = adapter.extractProducts
        ? adapter.extractProducts(scrape.html, scrape.network, scrape.finalUrl)
        : [adapter.extractProduct(scrape.html, scrape.network, scrape.finalUrl)];
      return NextResponse.json({
        scrape,
        products,
        product: products[0] ?? null,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return NextResponse.json({
        scrape,
        products: [],
        product: null,
        extractionError: message,
      });
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json(
      { error: "Scrape failed", message },
      { status: 502 },
    );
  }
}
