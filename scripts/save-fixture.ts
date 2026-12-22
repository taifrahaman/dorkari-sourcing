// scripts/save-fixture.ts

import { scrapePage, closeBrowser } from "../src/lib/core/scrape";
import fs from "node:fs/promises";

const url = process.argv[2];
const name = process.argv[3];
if (!url || !name) {
  console.error("Usage: pnpm exec tsx scripts/save-fixture.ts <url> <name>");
  process.exit(1);
}
const r = await scrapePage(url, { captureNetwork: false });
const p = `tests/fixtures/walton/${name}.html`;
await fs.writeFile(p, r.html);
console.log(`Saved ${r.html.length} chars → ${p}`);
await closeBrowser();