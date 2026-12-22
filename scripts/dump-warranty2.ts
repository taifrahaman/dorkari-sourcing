// scripts/dump-warranty2.ts

import * as cheerio from "cheerio";
import { readFileSync } from "node:fs";

const html = readFileSync(
  "data/recon/walton/product-wnj-5e8-sece-xx-inverter.html",
  "utf-8",
);
const $ = cheerio.load(html);

// Every h3 in the document, with context
console.log("=== ALL h3s ===");
$("h3").each((i, el) => {
  const text = $(el).text().trim().replace(/\s+/g, " ").slice(0, 80);
  console.log(`[${i}] "${text}"  parent=<${$(el).parent().prop("tagName")}>`);
});

console.log("\n=== Context around 'Residential Use' ===");
const res = $("h3")
  .filter((_, el) => /residential use/i.test($(el).text()))
  .first();
if (res.length) {
  // Walk up to the nearest container that has meaningful size
  let ancestor: any = res;
  for (let i = 0; i < 6; i++) {
    ancestor = ancestor.parent();
    if (!ancestor.length) break;
    const text = ancestor.text().trim().replace(/\s+/g, " ");
    const tag = ancestor.prop("tagName");
    const cls = (ancestor.attr("class") || "").slice(0, 60);
    console.log(`  L${i + 1}: <${tag} class="${cls}"> (${text.length}ch)`);
    if (text.length > 300) {
      console.log(`       text: ${text.slice(0, 200)}...`);
      console.log(`       html: ${$.html(ancestor).slice(0, 2500)}`);
      break;
    }
  }
}

console.log("\n=== Any element containing 'Warranty Does Not Cover' ===");
$("*")
  .filter((_, el) => {
    const t = $(el).text();
    return /warranty does not cover/i.test(t) && $(el).children().length < 20;
  })
  .slice(0, 2)
  .each((_, el) => {
    console.log(
      `<${$(el).prop("tagName")} class="${($(el).attr("class") || "").slice(0, 60)}">`,
    );
    console.log($.html(el).slice(0, 2000));
  });