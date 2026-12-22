import { test, expect } from "@playwright/test";
import { generateProductCsv } from "@/lib/core/csv";
import type { RawProduct, EnrichedProduct } from "@/lib/core/types";

test("generateProductCsv flattens data correctly", () => {
  const raw: RawProduct = {
    sourceItemCode: "VIS-DEI-011",
    sourceUrl: "",
    scrapedAt: "",
    scrapedBy: "vision",
    title: "Dry Iron DEI 011",
    brandText: "Vision",
    descriptionText: "Short desc",
    specPairs: [],
    imageUrls: ["https://img1.jpg", "https://img2.jpg"],
    priceText: "1200",
    comparePriceText: "1500",
    costPriceText: "1050",
    categoryBreadcrumb: ["Home", "Electric Iron"],
    weight: "1.2 kg",
  };

  const enriched: EnrichedProduct = {
    nameEn: "Vision 1000W Dry Iron",
    nameBn: "ভিশন ১০০০ ওয়াট ড্রাই আয়রন",
    descriptionEn: "<p>Reliable, with \"quotes\" and, commas.</p>",
    descriptionBn: "<p>নির্ভরযোগ্য।</p>",
    specs: [{ labelEn: "Power", valueEn: "1000W", labelBn: "পাওয়ার", valueBn: "১০০০ ওয়াট" }],
    weight: "1.2 kg",
    dimensions: "20x10x5 cm",
    boxContents: [{ en: "Iron", bn: "আয়রন" }],
  };

  const csv = generateProductCsv([{ raw, enriched }]);
  const lines = csv.split("\n");
  
  expect(lines[0]).toContain("sourceItemCode,nameEn,nameBn");
  expect(lines[0]).toContain("price,compareAtPrice,costPrice");
  expect(lines[1]).toContain('"VIS-DEI-011"');
  expect(lines[1]).toContain('"1200","1500","1050"');
  expect(lines[1]).toContain('"Vision 1000W Dry Iron"');
  expect(lines[1]).toContain('"ভিশন ১০০০ ওয়াট ড্রাই আয়রন"');
  // Ensure quotes and commas inside descriptions are escaped correctly
  expect(lines[1]).toContain('"<p>Reliable, with ""quotes"" and, commas.</p>"');
  expect(lines[1]).toContain('"Home > Electric Iron"');
  expect(lines[1]).toContain('"https://img1.jpg, https://img2.jpg"');
});
