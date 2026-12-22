// scripts/walton-fetch-test.ts



import { chromium } from "patchright";
import path from "node:path";

import os from "node:os";
const PROFILE_DIR = path.join(os.homedir(), ".cache", "walton-profile");
const TARGET_URL = "https://waltonbd.com/";
const CHALLENGE_TITLES = [
  "Just a moment",
  "Attention Required",
  "Checking your browser",
];

function looksLikeChallenge(title: string): boolean {
  return CHALLENGE_TITLES.some((t) => title.includes(t));
}

async function main() {
  console.log("=== Walton / Patchright validation ===");
  console.log("Profile:", PROFILE_DIR);
  console.log("Target :", TARGET_URL);
  console.log();

  if (!process.env.DISPLAY) {
    console.warn("⚠️  DISPLAY env var is empty — headed Chrome may not launch.");
    console.warn("   On WSL, check WSLg with: echo $DISPLAY");
    console.warn();
  }

  console.log("Launching Patchright Chrome (headed)...");
  let ctx;
  try {
    ctx = await chromium.launchPersistentContext(PROFILE_DIR, {
      channel: "chrome",
      headless: false,
      viewport: { width: 1366, height: 900 },
      locale: "en-US",
      timezoneId: "Asia/Dhaka",
    });
  } catch (e) {
    console.error(
      "❌ Failed to launch Chrome:",
      e instanceof Error ? e.message : String(e),
    );
    console.error();
    console.error("Common fixes:");
    console.error("  WSL: enable WSLg (Windows 11 default), then: echo $DISPLAY");
    console.error("  Linux: install Chrome, then: pnpm exec patchright install chrome");
    process.exit(1);
  }

  const page = await ctx.newPage();
  const startedAt = Date.now();

  console.log(`Navigating to ${TARGET_URL} ...`);
  try {
    await page.goto(TARGET_URL, {
      waitUntil: "domcontentloaded",
      timeout: 60_000,
    });
  } catch (e) {
    console.error("Navigation error:", e instanceof Error ? e.message : String(e));
  }

  console.log("Waiting for challenge to resolve...");
  let passed = false;
  try {
    await page.waitForFunction(
      (titles) => !titles.some((t) => document.title.includes(t)),
      CHALLENGE_TITLES,
      { timeout: 60_000 },
    );
    passed = true;
  } catch {
    passed = false;
  }

  const elapsed = ((Date.now() - startedAt) / 1000).toFixed(1);
  const title = await page.title();
  const html = await page.content();
  const cookies = await ctx.cookies(TARGET_URL);
  const clearance = cookies.find((c) => c.name === "cf_clearance");

  console.log();
  console.log("=== RESULT ===");
  console.log("Challenge passed :", passed ? "✅ YES" : "❌ NO");
  console.log("Elapsed         :", elapsed, "s");
  console.log("Final title     :", title);
  console.log("HTML length     :", html.length, "chars");
  console.log(
    "cf_clearance    :",
    clearance
      ? `✅ present, expires ${new Date(clearance.expires * 1000).toISOString()}`
      : "❌ missing",
  );

  if (!passed) {
    console.log();
    console.log(
      "If a Chrome window is open, solve the challenge manually (click the checkbox / Turnstile).",
    );
    console.log(
      "Waiting 120s — the cf_clearance cookie will save to the profile so next run skips the challenge.",
    );
    await page.waitForTimeout(120_000);
  }

  await ctx.close();
  process.exit(passed ? 0 : 1);
}

main().catch((e) => {
  console.error("FATAL:", e);
  process.exit(1);
});