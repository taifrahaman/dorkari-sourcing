import { NextResponse } from "next/server";
import { listAdapters } from "@/lib/adapters/registry";

export async function GET() {
  const adapters = listAdapters().map((a) => ({
    id: a.id,
    displayName: a.displayName,
    baseUrl: a.baseUrl,
    skuPrefix: a.skuPrefix,
  }));

  return NextResponse.json({ adapters });
}
