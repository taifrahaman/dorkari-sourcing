// scripts/inspect-product.ts

import * as cheerio from "cheerio";
import fs from "node:fs/promises";

async function main() {
  const path = process.argv[2] || "data/recon/walton/product-wnj-5e8-sece-xx-inverter.html";
  const html = await fs.readFile(path, "utf-8");
  const $ = cheerio.load(html);

  console.log("=== SPEC TABLE (full) ===");
  $("table").each((i, t) => {
    console.log(`--- table ${i}`);
    $(t)
      .find("tr")
      .each((_, tr) => {
        const th = $(tr).find("th");
        const tds = $(tr).find("td");
        if (th.length) console.log("GROUP:", th.text().trim());
        else if (tds.length >= 2)
          console.log(JSON.stringify([$(tds[0]).text().trim(), $(tds[1]).text().trim()]));
      });
  });

  console.log("\n=== DESCRIPTION CANDIDATES ===");
  $(
    '[class*="information" i], [class*="description" i], [class*="overview" i], [id*="description" i], .bb-bottom-info, .bb-product-details'
  ).each((i, el) => {
    const t = $(el).text().trim().replace(/\s+/g, " ");
    if (t.length > 150)
      console.log(
        `[${i}] class="${($(el).attr("class") || "").slice(0, 70)}" len=${t.length}\n    → ${t.slice(0, 250)}`
      );
  });

  console.log("\n=== WARRANTY SECTION ===");
  const wh = $("h2").filter((_, el) => /warranty/i.test($(el).text())).first();
  if (wh.length) console.log(wh.parent().html()?.slice(0, 3000));

  console.log("\n=== STOCK / AVAILABILITY ===");
  const bodyText = $("body").text();
  const matches = bodyText.match(/.{0,80}(in stock|out of stock|available|stock|sold out|instock)/gi);
  if (matches) matches.slice(0, 10).forEach((m) => console.log(m.trim().replace(/\s+/g, " ")));
  else console.log("(none found)");

  console.log("\n=== COMPARE / OLD PRICE ===");
  $(
    '[class*="old" i], [class*="regular" i], [class*="was" i], [class*="compare" i], [class*="strike" i], [class*="mrp" i]'
  ).each((i, el) => {
    const t = $(el).text().trim().replace(/\s+/g, " ");
    if (t && t.length < 80)
      console.log(`<${el.tagName} class="${($(el).attr("class") || "").slice(0, 60)}"> ${t}`);
  });

  console.log("\n=== H2/H3/H4 OUTLINE ===");
  $("h2, h3, h4").each((_, el) => console.log(`<${el.tagName}> ${$(el).text().trim().slice(0, 80)}`));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});