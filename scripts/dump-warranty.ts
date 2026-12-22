// scripts/dump-warranty.ts

import * as cheerio from "cheerio";
import { readFileSync } from "node:fs";

const html = readFileSync(
  "data/recon/walton/product-wnj-5e8-sece-xx-inverter.html",
  "utf-8",
);
const $ = cheerio.load(html);

const h2 = $("h2").filter((_, el) => /warranty/i.test($(el).text())).first();
if (!h2.length) {
  console.log("NO warranty h2 found");
  process.exit(0);
}

console.log("=== Warranty section raw HTML (up to 8000 chars) ===");
console.log($.html(h2.parent()).slice(0, 8000));

console.log("\n=== Sub-sections parsed (h3 → following siblings) ===");
h2
  .parent()
  .find("h3")
  .each((_, h3) => {
    const subtitle = $(h3).text().trim().replace(/[:.]+$/, "");
    const parts: string[] = [];
    let node = $(h3).next();
    let safety = 0;
    while (node.length && !node.is("h3") && safety < 20) {
      const t = node.text().trim().replace(/\s+/g, " ");
      if (t) parts.push(t);
      node = node.next();
      safety++;
    }
    console.log(`\n--- ${subtitle} ---`);
    console.log(parts.join(" ").slice(0, 500));
  });