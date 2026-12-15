// scripts/inspect-fixture.ts

import { readFile } from "node:fs/promises";
import * as cheerio from "cheerio";

async function main() {
  const path = process.argv[2];
  if (!path) {
    console.error("Usage: tsx scripts/inspect-fixture.ts <html-file>");
    process.exit(1);
  }

  const html = await readFile(path, "utf-8");
  const $ = cheerio.load(html);
  const title = $("h1").first().text().trim();

  console.log(`=== TITLE (h1): "${title}" ===\n`);

  console.log("=== ALL <p> with text > 60 chars ===");
  $("p").each((_, el) => {
    const t = $(el).text().trim().replace(/\s+/g, " ");
    if (t.length > 60) {
      console.log(`[${t.length}ch] class="${$(el).attr("class") ?? ""}"`);
      console.log(`   ${t.slice(0, 300)}`);
    }
  });

  console.log("\n=== ALL <li> with text 30-500 chars ===");
  $("li").each((_, el) => {
    const t = $(el).text().trim().replace(/\s+/g, " ");
    if (t.length >= 30 && t.length <= 500) {
      console.log(`[${t.length}ch] ${t.slice(0, 200)}`);
    }
  });

  console.log("\n=== ELEMENTS containing spec keywords (Watt/Voltage/Material/Weight/etc.) ===");
  const kw = /Watt|Voltage|Weight|Material|Dimension|Capacity|Power|Frequency|Warranty|Color|Colour/i;
  $("*").each((_, el) => {
    const $el = $(el);
    const ownText = $el.children().length === 0 ? $el.text().trim() : "";
    if (kw.test(ownText) && ownText.length > 5 && ownText.length < 300) {
            console.log(`<${(el as { name?: string }).name ?? "?"}> ${ownText.slice(0, 250)}`);
    }
  });

  console.log(`\n=== ALL IMAGES with alt containing "${title}" ===`);
  $("img").each((_, el) => {
    const alt = $(el).attr("alt") ?? "";
    if (alt.toLowerCase().includes(title.toLowerCase())) {
      const src = $(el).attr("src") ?? "";
      console.log(`  alt="${alt}"`);
      console.log(`    src="${src.slice(0, 180)}"`);
    }
  });

  console.log("\n=== SECTIONS / ARTICLES (structure outline) ===");
  $("section, article").each((_, el) => {
    const cls = ($(el).attr("class") ?? "").slice(0, 100);
    const heading = $(el).find("h2, h3").first().text().trim().slice(0, 50);
    const len = $(el).text().length;
    console.log(`<${el.tagName} class="${cls}"> "${heading}" (${len} chars)`);
  });

  console.log("\n=== H1 parent chain (3 levels up) ===");
  let node = $("h1").first().parent();
  for (let i = 0; i < 3; i++) {
    if (!node.length) break;
    const cls = (node.attr("class") ?? "").slice(0, 80);
    const text = node.text().trim().replace(/\s+/g, " ").slice(0, 100);
    console.log(`  L${i + 1}: <${node[0].tagName}.${cls}>`);
    console.log(`        text: ${text}`);
    node = node.parent();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
