import { readFile } from "node:fs/promises";
import * as cheerio from "cheerio";

async function main() {
  for (const path of process.argv.slice(2)) {
    const html = await readFile(path, "utf-8");
    const $ = cheerio.load(html);

    const divs = $(".whitespace-pre-line");
    console.log(`\n===== ${path.split("/").pop()} =====`);
    console.log(`Found ${divs.length} .whitespace-pre-line elements`);

    divs.each((i, el) => {
      const text = $(el).text();
      const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
      console.log(`\n--- div #${i}: ${text.length} chars, ${lines.length} lines ---`);
      console.log(text.slice(0, 1200));
      if (text.length > 1200) console.log(`... (${text.length - 1200} more chars)`);
      console.log(`--- end #${i} ---`);
    });
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
