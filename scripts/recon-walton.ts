// scripts/recon-walton.ts

/**
 * Step 2 — Walton recon via Patchright (headed, persistent profile).
 *
 * Usage: pnpm exec tsx scripts/recon-walton.ts <url> [<slug>]
 *
 * Saves to data/recon/walton/<slug>.{html,network.json,report.txt}
 * Prints the report to stdout for paste-back.
 *
 * Unlike scripts/recon.ts (Puppeteer-based, Vision), this uses Patchright
 * so it passes Cloudflare's Managed Challenge. Everything else — JSON-LD
 * dump, network capture, selector candidates, link extraction — mirrors
 * the Vision recon pattern so we can compare structures side by side.
 */

import { chromium } from "patchright";
import * as cheerio from "cheerio";
import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";

const OUT = "data/recon/walton";
const CHALLENGE_TITLES = ["Just a moment", "Attention Required", "Checking your browser"];

interface NetEntry {
  url: string;
  method: string;
  status: number;
  contentType?: string;
  body?: string;
  bodyError?: string;
}

async function main() {
  const url = process.argv[2];
  if (!url) {
    console.error("Usage: pnpm exec tsx scripts/recon-walton.ts <url> [slug]");
    process.exit(1);
  }
  const slug =
    process.argv[3] ||
    new URL(url).pathname.replace(/\//g, "-").replace(/^-+|-+$/g, "").slice(0, 60) ||
    "index";

  await fs.mkdir(OUT, { recursive: true });

  console.log(`Fetching ${url} via Patchright (headed)...`);
  const ctx = await chromium.launchPersistentContext(
    path.join(os.homedir(), ".cache", "walton-profile"),
    {
      channel: "chrome",
      headless: false,
      viewport: { width: 1366, height: 900 },
      locale: "en-US",
      timezoneId: "Asia/Dhaka",
    },
  );

  const page = await ctx.newPage();
  const net: NetEntry[] = [];

  page.on("response", async (r) => {
    const req = r.request();
    const ct = r.headers()["content-type"] || "";
    const isJson = ct.includes("application/json");
    const isXhr = ["xhr", "fetch"].includes(req.resourceType());
    if (!isJson && !isXhr) return;
    const e: NetEntry = {
      url: r.url(),
      method: req.method(),
      status: r.status(),
      contentType: ct,
    };
    try {
      e.body = await r.text();
    } catch (err) {
      e.bodyError = err instanceof Error ? err.message : String(err);
    }
    net.push(e);
  });

  await page
    .goto(url, { waitUntil: "domcontentloaded", timeout: 60_000 })
    .catch(() => {});
  await page
    .waitForFunction(
      (ts: string[]) => !ts.some((t) => document.title.includes(t)),
      CHALLENGE_TITLES,
      { timeout: 60_000 },
    )
    .catch(() => {});
  await page.waitForTimeout(2000 + Math.random() * 1500);

  const html = await page.content();
  const finalUrl = page.url();
  await page.close();
  await ctx.close();

  await fs.writeFile(`${OUT}/${slug}.html`, html);
  await fs.writeFile(`${OUT}/${slug}.network.json`, JSON.stringify(net, null, 2));

  // ---- Build report ----
  const $ = cheerio.load(html);
  const lines: string[] = [];
  const p = (s: string) => lines.push(s);

  p(`SLUG      : ${slug}`);
  p(`URL       : ${url}`);
  p(`Final     : ${finalUrl}`);
  p(`HTML size : ${html.length}`);
  p(`Title     : ${$("title").text().trim().slice(0, 120)}`);
  p(`Meta desc : ${($('meta[name="description"]').attr("content") || "").slice(0, 200)}`);
  p("");

  // JSON-LD
  const ldCount = $('script[type="application/ld+json"]').length;
  p(`--- JSON-LD (${ldCount} scripts) ---`);
  $('script[type="application/ld+json"]')
    .slice(0, 5)
    .each((i, el) => {
      p(`[ld #${i}]`);
      p(`  ${($(el).html() || "").replace(/\s+/g, " ").slice(0, 800)}`);
    });
  p("");

  // Network
  p(`--- NETWORK (${net.length} JSON/XHR calls, top 30) ---`);
  net.slice(0, 30).forEach((n) => {
    const size = n.body ? `${n.body.length}b` : n.bodyError || "no-body";
    p(
      `  ${n.method} ${n.status} ${(n.contentType || "").split(";")[0]} ${size}  ${n.url.slice(0, 140)}`,
    );
  });
  p("");

  // Top classes
  p("--- TOP 25 CLASSES ---");
  const counts = new Map<string, number>();
  $("[class]").each((_, el) => {
    for (const c of ($(el).attr("class") || "").split(/\s+/)) {
      if (c) counts.set(c, (counts.get(c) || 0) + 1);
    }
  });
  [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 25)
    .forEach(([c, n]) => p(`  ${String(n).padStart(4)}  ${c}`));
  p("");

  // Price / SKU / Stock
  p("--- PRICE / SKU / STOCK ---");
  const pick = (label: string, patterns: string[]) => {
    for (const pat of patterns) {
      const found = $(`[class*="${pat}" i]`).slice(0, 4);
      if (found.length > 0) {
        p(`[${label}]`);
        found.each((_, el) => {
          const t = $(el).text().trim().replace(/\s+/g, " ").slice(0, 100);
          if (t) p(`  <${el.tagName} class="${($(el).attr("class") || "").slice(0, 60)}"> ${t}`);
        });
      }
    }
  };
  pick("price", ["price", "amount", "taka"]);
  pick("sku/code/model", ["sku", "code", "model"]);
  pick("stock", ["stock", "avail"]);
  p("");

  // Description / Spec
  p("--- DESCRIPTION / SPEC ---");
  $(
    '[class*="desc" i], [class*="detail" i], [class*="spec" i], [class*="feature" i]',
  ).each((_, el) => {
    const t = $(el).text().trim().replace(/\s+/g, " ");
    if (t.length > 100 && t.length < 5000) {
      p(
        `  <${el.tagName} class="${($(el).attr("class") || "").slice(0, 60)}"> (${t.length}ch) ${t.slice(0, 150)}`,
      );
    }
  });
  p("");

  // Breadcrumb
  p("--- BREADCRUMB ---");
  $(
    '[class*="breadcrumb" i], nav[aria-label*="breadcrumb" i], [itemtype*="Breadcrumb" i]',
  ).each((_, el) => {
    p(`  <${el.tagName} class="${($(el).attr("class") || "").slice(0, 60)}">`);
    $(el)
      .find("a")
      .each((_, a) => {
        p(`    → ${$(a).text().trim().slice(0, 60)} (${$(a).attr("href")})`);
      });
  });
  p("");

  // Images
  p(`--- IMAGES (${$("img").length} total, first 15 non-icon) ---`);
  let imgCount = 0;
  $("img").each((_, el) => {
    if (imgCount >= 15) return false;
    const src = $(el).attr("src") || $(el).attr("data-src") || "";
    const alt = ($(el).attr("alt") || "").slice(0, 60);
    if (!src || /logo|icon|avatar|flag|banner|payment|\.svg/i.test(src)) return;
    p(`  src="${src.slice(0, 140)}" alt="${alt}"`);
    imgCount++;
  });
  p("");

  // Product links
  p("--- PRODUCT-LIKE LINKS (>=2 segments, first 20) ---");
  const products = new Set<string>();
  $("a[href]").each((_, el) => {
    const href = $(el).attr("href");
    if (!href || href.startsWith("#") || href.startsWith("javascript:")) return;
    try {
      const abs = new URL(href, finalUrl);
      if (abs.origin !== new URL(finalUrl).origin) return;
      const segs = abs.pathname.split("/").filter(Boolean);
      if (segs.length >= 2) products.add(abs.toString());
    } catch {}
  });
  [...products].slice(0, 20).forEach((u) => p(`  ${u}`));
  p(`total: ${products.size}`);
  p("");

  // Category links
  p("--- CATEGORY-LIKE LINKS (1-2 segments, first 25) ---");
  const cats = new Set<string>();
  $("a[href]").each((_, el) => {
    const href = $(el).attr("href");
    if (!href || href.startsWith("#") || href.startsWith("javascript:")) return;
    try {
      const abs = new URL(href, finalUrl);
      if (abs.origin !== new URL(finalUrl).origin) return;
      const segs = abs.pathname.split("/").filter(Boolean);
      if (segs.length >= 1 && segs.length <= 2) cats.add(abs.toString());
    } catch {}
  });
  [...cats].slice(0, 25).forEach((u) => p(`  ${u}`));
  p(`total: ${cats.size}`);

  const report = lines.join("\n");
  await fs.writeFile(`${OUT}/${slug}.report.txt`, report);

  console.log("\n=== REPORT ===\n");
  console.log(report.slice(0, 25000));
  console.log(`\n✔ Saved: ${OUT}/${slug}.html`);
  console.log(`✔ Saved: ${OUT}/${slug}.network.json`);
  console.log(`✔ Saved: ${OUT}/${slug}.report.txt`);
}

main().catch((e) => {
  console.error("FATAL:", e);
  process.exit(1);
});