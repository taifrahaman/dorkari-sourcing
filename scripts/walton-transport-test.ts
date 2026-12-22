// scripts/walton-transport-test.ts
import { scrapePage, closeBrowser } from "../src/lib/core/scrape";

async function main() {
  console.log("Testing scrapePage() with Walton URL routing...");
  const r = await scrapePage("https://waltonbd.com/refrigerator/top-mount", {
    captureNetwork: false,
  });
  console.log("status:", r.status);
  console.log("html length:", r.html.length);
  console.log("finalUrl:", r.finalUrl);
  console.log("durationMs:", r.durationMs);
  console.log(
    "has product link:",
    /refrigerator\/top-mount\/wnj-5e8-sece-xx-inverter/.test(r.html),
  );
  await closeBrowser();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});