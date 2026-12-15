import { generateProductCsv } from "@/lib/core/csv";
import type { EnrichedProduct, RawProduct } from "@/lib/core/types";

export function downloadCsv(
  items: Array<{ raw: RawProduct; enriched: EnrichedProduct }>,
): void {
  if (items.length === 0) return;
  const csv = generateProductCsv(items);
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const link = document.createElement("a");
  const url = URL.createObjectURL(blob);
  link.href = url;
  link.download = `dorkari-sourcing-export-${new Date().toISOString().split("T")[0]}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
