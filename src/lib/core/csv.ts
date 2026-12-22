import type { RawProduct, EnrichedProduct } from "./types";

export function escapeCsv(val: string | number | undefined | null): string {
  if (val === undefined || val === null) return '""';
  const str = String(val);
  // Escape double quotes by doubling them, then wrap in quotes
  return `"${str.replace(/"/g, '""')}"`;
}

export function generateProductCsv(
  items: Array<{ raw: RawProduct; enriched: EnrichedProduct }>
): string {
  const headers = [
    "sourceItemCode",
    "nameEn",
    "nameBn",
    "descriptionEn",
    "descriptionBn",
    "price",
    "compareAtPrice",
    "costPrice",
    "brandText",
    "categoryBreadcrumb",
    "weight",
    "dimensions",
    "boxContents",
    "specs",
    "imageUrls",
  ];

  const rows = items.map((item) => {
    const { raw, enriched } = item;

    // Pipe categories together
    const category = raw.categoryBreadcrumb.join(" > ");

    // JSON stringify specs
    const specsJson = enriched.specs.length > 0 
      ? JSON.stringify(enriched.specs) 
      : "";

    // JSON stringify box contents
    const boxJson = enriched.boxContents.length > 0
      ? JSON.stringify(enriched.boxContents)
      : "";

    // Comma-separated images
    const images = raw.imageUrls.join(", ");

    return [
      escapeCsv(raw.sourceItemCode),
      escapeCsv(enriched.nameEn),
      escapeCsv(enriched.nameBn),
      escapeCsv(enriched.descriptionEn),
      escapeCsv(enriched.descriptionBn),
      escapeCsv(raw.priceText),
      escapeCsv(raw.comparePriceText),
      escapeCsv(raw.costPriceText),
      escapeCsv(raw.brandText),
      escapeCsv(category),
      escapeCsv(enriched.weight),
      escapeCsv(enriched.dimensions),
      escapeCsv(boxJson),
      escapeCsv(specsJson),
      escapeCsv(images),
    ].join(",");
  });

  return [headers.join(","), ...rows].join("\n");
}
