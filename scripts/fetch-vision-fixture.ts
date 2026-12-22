// scripts/fetch-vision-fixture.ts
import { scrapePage, closeBrowser } from "../src/lib/core/scrape";
import fs from "node:fs/promises";

async function main() {
  const url = process.argv[2];
  const out = process.argv[3];
  if (!url || !out) {
    console.error("Usage: tsx scripts/fetch-vision-fixture.ts <url> <outfile>");
    process.exit(1);
  }
  console.log("Fetching", url);
  const r = await scrapePage(url, { captureNetwork: false });
  await fs.writeFile(out, r.html);
  console.log(`Saved ${r.html.length} chars → ${out}`);
  await closeBrowser();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});