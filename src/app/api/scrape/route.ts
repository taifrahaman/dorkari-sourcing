import { NextResponse } from "next/server";
import { z } from "zod";
import { scrapePage } from "@/lib/core/scrape";

const HttpUrl = z
  .string()
  .url()
  .refine(
    (u) => u.startsWith("http://") || u.startsWith("https://"),
    { message: "URL must use http or https" },
  );

const ScrapeRequestSchema = z.object({
  url: HttpUrl,
  options: z
    .object({
      captureNetwork: z.boolean().optional(),
      timeoutMs: z.number().int().positive().max(120_000).optional(),
    })
    .optional(),
});

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON body" },
      { status: 400 },
    );
  }

  const parsed = ScrapeRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid request", issues: parsed.error.issues },
      { status: 400 },
    );
  }

  try {
    const result = await scrapePage(parsed.data.url, parsed.data.options);
    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown scrape error";
    return NextResponse.json(
      { error: "Scrape failed", message },
      { status: 502 },
    );
  }
}
