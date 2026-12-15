import { NextResponse } from "next/server";
import { z } from "zod";
import { discoverProductUrls } from "@/lib/core/discover";
import { getAdapter } from "@/lib/adapters/registry";

const HttpUrl = z
  .string()
  .url()
  .refine(
    (u) => u.startsWith("http://") || u.startsWith("https://"),
    { message: "URL must use http or https" },
  );

const DiscoverRequestSchema = z.object({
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

  const parsed = DiscoverRequestSchema.safeParse(body);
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

  try {
    const result = await discoverProductUrls(brand, url, {
      timeoutMs: options?.timeoutMs,
    });
    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json(
      { error: "Discover failed", message },
      { status: 502 },
    );
  }
}
