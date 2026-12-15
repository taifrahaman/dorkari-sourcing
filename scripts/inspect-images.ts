import { readFile } from "node:fs/promises";
import * as cheerio from "cheerio";

async function main() {
  const path = process.argv[2];
  if (!path) {
    console.error("Usage: tsx scripts/inspect-images.ts <html-file>");
    process.exit(1);
  }
  const html = await readFile(path, "utf-8");
  const $ = cheerio.load(html);

  console.log(`=== File: ${path} ===\n`);
  console.log("=== ALL <img> with meaningful alt (not icon/logo) ===");
  $("img").each((i, el) => {
    const alt = $(el).attr("alt") ?? "";
    const src = $(el).attr("src") ?? "";
    const dataSrc = $(el).attr("data-src") ?? "";
    // Skip nav icons and logos
    if (!alt || /logodark|navicon|footer/i.test(src)) return;
    console.log(`[${i}] alt="${alt}"`);
    console.log(`     src="${(src || dataSrc).slice(0, 200)}"`);
  });
}

main().catch((e) => { console.error(e); process.exit(1); });
