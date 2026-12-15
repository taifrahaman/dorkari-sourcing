import * as cheerio from "cheerio";
import { scrapePage, closeBrowser } from "../src/lib/core/scrape";

async function main() {
  const url = process.argv[2];
  if (!url) {
    console.error("Usage: tsx scripts/inspect-category.ts <category-url>");
    process.exit(1);
  }

  console.log(`Scraping ${url} ...\n`);
  const { html, finalUrl } = await scrapePage(url, {
    waitUntil: "networkidle2",
    timeoutMs: 60_000,
  });

  const $ = cheerio.load(html);

  // Product links: /products/<slug>, excluding /products?category=...
  const productLinks = new Set<string>();
  $('a[href^="/products/"]').each((_, el) => {
    const href = $(el).attr("href") ?? "";
    if (href.includes("?")) return; // skip category/filter links
    productLinks.add(new URL(href, finalUrl).toString());
  });

  console.log(`Product links found: ${productLinks.size}`);
  [...productLinks].slice(0, 12).forEach((u) => console.log(`  ${u}`));
  if (productLinks.size > 12) console.log(`  ... and ${productLinks.size - 12} more`);

  console.log("\n--- Pagination candidates ---");
  let found = 0;

  $("a, button").each((_, el) => {
    const text = $(el).text().trim().replace(/\s+/g, " ").slice(0, 40);
    const href = $(el).attr("href") ?? "";
    const aria = $(el).attr("aria-label") ?? "";
    const isPager =
      /next|prev|load more|page\s*\d/i.test(text) ||
      /next|prev/i.test(aria) ||
      /[?&]page=/.test(href);

    if (isPager) {
      found++;
      console.log(
        `  <${el.tagName}> text="${text}" href="${href.slice(0, 100)}" aria="${aria}"`,
      );
    }
  });

  if (found === 0) console.log("  (none)");

  console.log(`\nURLs with ?page= : ${$('a[href*="page="]').length}`);
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => closeBrowser());
