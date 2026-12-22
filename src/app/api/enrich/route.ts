import { NextResponse } from "next/server";
import { z } from "zod";
import { enrichProduct, EnrichConfigError } from "@/lib/core/enrich";

const SpecPairSchema = z.object({
  label: z.string(),
  value: z.string(),
});

const RawProductSchema = z.object({
  sourceItemCode: z.string().min(1),
  sourceUrl: z.string(),
  scrapedAt: z.string(),
  scrapedBy: z.string(),
  title: z.string().min(1),
  brandText: z.string(),
  descriptionText: z.string().optional(),
  specPairs: z.array(SpecPairSchema),
  imageUrls: z.array(z.string()),
  priceText: z.string().optional(),
  comparePriceText: z.string().optional(),
  costPriceText: z.string().optional(),
  stockText: z.string().optional(),
  categoryBreadcrumb: z.array(z.string()),
  rawHtml: z.string().optional(),
  weight: z.string().optional(),
  dimensions: z.string().optional(),
});

const EnrichRequestSchema = z.object({
  product: RawProductSchema,
});

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = EnrichRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid request", issues: parsed.error.issues },
      { status: 400 },
    );
  }

  try {
    const enriched = await enrichProduct(parsed.data.product);
    return NextResponse.json({ enriched });
  } catch (err) {
    if (err instanceof EnrichConfigError) {
      return NextResponse.json(
        { error: "Enrichment not configured", message: err.message },
        { status: 500 },
      );
    }
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json(
      { error: "Enrichment failed", message },
      { status: 502 },
    );
  }
}
