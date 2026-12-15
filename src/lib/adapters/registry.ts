import type { BrandAdapter } from "./types";
import { visionAdapter } from "./vision.adapter";

/**
 * Registry of all brand adapters.
 *
 * To add a brand: implement BrandAdapter in <brand>.adapter.ts,
 * import it here, add to the map. Nothing else changes — the CLI,
 * API routes, and UI all read from this registry.
 */
const adapters: Record<string, BrandAdapter> = {
  vision: visionAdapter,
};

export function getAdapter(id: string): BrandAdapter | undefined {
  return adapters[id];
}

export function requireAdapter(id: string): BrandAdapter {
  const adapter = adapters[id];
  if (!adapter) {
    const known = Object.keys(adapters).join(", ") || "(none registered yet)";
    throw new Error(`Unknown brand adapter "${id}". Known adapters: ${known}`);
  }
  return adapter;
}

export function listAdapters(): BrandAdapter[] {
  return Object.values(adapters);
}

export function listAdapterIds(): string[] {
  return Object.keys(adapters);
}
