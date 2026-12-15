/**
 * Vision recon — one-shot DOM inspector.
 *
 * Usage:
 *   pnpm exec tsx scripts/recon.ts "https://vision.com.bd/products/..."
 *
 * Writes:
 *   data/recon/<slug>.html          — full HTML (reused as test fixture later)
 *   data/recon/<slug>.network.json  — captured XHR/fetch responses
 *   data/recon/<slug>.report.txt    — compact human-readable report
 *
 * Prints the report to stdout for paste-back.
 */

import { writeFile, mkdir } from "node:fs/promises";
import * as cheerio from "cheerio";
import { scrapePage, closeBrowser } from "../src/lib/core/scrape";

const MAX_REPORT_CHARS = 25_000;

function tagName(el: unknown): string {
  return ((el as { tagName?: string }).tagName ?? "?").toLowerCase();
}

function classesOf($: cheerio.CheerioAPI, el: unknown): string {
  const cls = $(el as never).attr("class") ?? "";
  return cls
    .split(/\s+/)
    .filter(Boolean)
    .map((c) => `.${c}`)
    .join("");
}

async function main() {
  const url = process.argv[2];
  if (!url) {
    console.error("Usage: pnpm exec tsx scripts/recon.ts <url>");
    process.exit(1);
  }

  const slug =
    new URL(url).pathname.replace(/\//g, "-").replace(/^-+|-+$/g, "").slice(0, 60) ||
    "index";

  console.log(`Scraping ${url} ...`);
  const result = await scrapePage(url);

  await mkdir("data/recon", { recursive: true });
  await writeFile(`data/recon/${slug}.html`, result.html);
  await writeFile(
    `data/recon/${slug}.network.json`,
    JSON.stringify(result.network, null, 2),
  );

  const $ = cheerio.load(result.html);
  const lines: string[] = [];
  const p = (s: string) => lines.push(s);

  // ---------- Page info ----------
  p(`=== PAGE INFO ===`);
  p(`URL:         ${url}`);
  p(`Final URL:   ${result.finalUrl}`);
  p(`Status:      ${result.status}`);
  p(`HTML size:   ${result.html.length} bytes`);
  p(`Duration:    ${result.durationMs} ms`);
  p(`Title:       ${$("title").text().trim()}`);
  p(
    `Meta desc:   ${
      $('meta[name="description"]').attr("content")?.slice(0, 200) ?? "(none)"
    }`,
  );

  // ---------- JSON-LD ----------
  p(`\n=== JSON-LD (schema.org structured data) ===`);
  const ldCount = $('script[type="application/ld+json"]').length;
  p(`Found: ${ldCount}`);
  $('script[type="application/ld+json"]').each((i, el) => {
    const text = ($(el).html() || "").slice(0, 800);
    p(`[ld #${i}]\n${text}`);
  });

  // ---------- Network ----------
  p(`\n=== NETWORK (${result.network.length} entries) ===`);
  for (const n of result.network) {
    const size = n.body
      ? `${n.body.length}b`
      : n.bodyError ?? "no-body";
    const ct = (n.contentType ?? "").split(";")[0];
    p(`  ${n.method} ${n.status} [${ct}] ${size}  ${n.url.slice(0, 120)}`);
  }

  // ---------- Top classes ----------
  p(`\n=== TOP 30 CLASSES (by frequency) ===`);
  const counts = new Map<string, number>();
  $("[class]").each((_, el) => {
    const cls = $(el).attr("class") ?? "";
    for (const c of cls.split(/\s+/)) {
      if (c) counts.set(c, (counts.get(c) ?? 0) + 1);
    }
  });
  [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 30)
    .forEach(([c, n]) => p(`  ${String(n).padStart(4)}  ${c}`));

  // ---------- Headings ----------
  p(`\n=== HEADINGS (h1-h3) ===`);
  $("h1, h2, h3").each((_, el) => {
    const t = tagName(el);
    const text = $(el).text().trim().replace(/\s+/g, " ").slice(0, 80);
    p(`  <${t}${classesOf($, el)}>  ${text}`);
  });

  // ---------- Structured elements ----------
  p(`\n=== STRUCTURED ELEMENTS ===`);
  p(
    `dl: ${$("dl").length} | table: ${$("table").length} | [itemprop]: ${$(
      "[itemprop]",
    ).length}`,
  );

  if ($("dl").length > 0) {
    p(`\n--- <dl> samples (up to 3) ---`);
    $("dl")
      .slice(0, 3)
      .each((i, dl) => {
        p(`[dl #${i}]`);
        $(dl)
          .find("dt")
          .each((_, dt) => {
            const k = $(dt).text().trim().slice(0, 40);
            const v = $(dt).next("dd").text().trim().slice(0, 60);
            if (k) p(`  ${k} : ${v}`);
          });
      });
  }

  if ($("table").length > 0) {
    p(`\n--- <table> samples (up to 3, first 25 rows) ---`);
    $("table")
      .slice(0, 3)
      .each((i, t) => {
        p(`[table #${i}]`);
        $(t)
          .find("tr")
          .slice(0, 25)
          .each((_, tr) => {
            const cells = $(tr)
              .find("th, td")
              .map((_, c) =>
                $(c).text().trim().replace(/\s+/g, " ").slice(0, 40),
              )
              .get();
            if (cells.length) p(`  ${cells.join(" | ")}`);
          });
      });
  }

  // ---------- Price / SKU / Stock candidates ----------
  const pick = (label: string, sel: string) => {
    p(`\n--- ${label} ---`);
    $(sel)
      .slice(0, 5)
      .each((_, el) => {
        const t = $(el).text().trim().replace(/\s+/g, " ").slice(0, 80);
        if (t) p(`  <${tagName(el)}${classesOf($, el)}>  →  ${t}`);
      });
  };
  p(`\n=== PRICE / SKU / STOCK candidates ===`);
  pick('[class*="price" i]', '[class*="price" i]');
  pick('[class*="sku" i], [class*="code" i]', '[class*="sku" i], [class*="code" i]');
  pick('[class*="stock" i], [class*="avail" i]', '[class*="stock" i], [class*="avail" i]');
  pick('[itemprop="price"]', '[itemprop="price"]');

  // ---------- Description candidates ----------
  p(`\n=== DESCRIPTION / DETAIL candidates ===`);
  $('[class*="desc" i], [class*="detail" i], [id*="desc" i]').each((_, el) => {
    const t = $(el).text().trim().replace(/\s+/g, " ");
    if (t.length > 40 && t.length < 2000) {
      p(
        `  <${tagName(el)}${classesOf($, el)}> (${t.length} chars)  ${t.slice(
          0,
          140,
        )}...`,
      );
    }
  });

  // ---------- Breadcrumb ----------
  p(`\n=== BREADCRUMB candidates ===`);
  $(
    '[class*="breadcrumb" i], nav[aria-label*="breadcrumb" i], [itemtype*="Breadcrumb" i]',
  ).each((_, el) => {
    p(`  <${tagName(el)}${classesOf($, el)}>`);
    $(el)
      .find("a")
      .each((_, a) => {
        p(`    → ${$(a).text().trim()} (${$(a).attr("href")})`);
      });
  });

  // ---------- Images ----------
  p(`\n=== IMAGES (${$("img").length} total, first 15) ===`);
  $("img")
    .slice(0, 15)
    .each((_, el) => {
      const src = $(el).attr("src") || $(el).attr("data-src") || "";
      const alt = ($(el).attr("alt") ?? "").slice(0, 40);
      p(`  ${src.slice(0, 110)}  [alt="${alt}"]`);
    });

  // ---------- Output ----------
  const report = lines.join("\n");
  const truncated = report.length > MAX_REPORT_CHARS;
  const finalReport = truncated
    ? report.slice(0, MAX_REPORT_CHARS) + "\n... (report truncated for console)"
    : report;

  await writeFile(`data/recon/${slug}.report.txt`, report);

  console.log("\n" + finalReport);
  console.log(`\n✔ Saved:`);
  console.log(`    data/recon/${slug}.html`);
  console.log(`    data/recon/${slug}.network.json`);
  console.log(`    data/recon/${slug}.report.txt (${report.length} chars)`);
}

main()
  .catch((err) => {
    console.error("FATAL:", err);
    process.exitCode = 1;
  })
  .finally(() => closeBrowser());
