import { chromium } from "playwright-core";
import { writeFile, appendFile } from "node:fs/promises";
import assert from "node:assert/strict";

// Public iframe from the official automatic badge. No stored account or cookies.
const url = "https://tryhackme.com/badge/t/a229b5d40c2f2113b657b791f7525e442741b2655a835542d12e32b5fd488bd8cabd46e2791d0b5cb2382d3f117b68c5/embed?theme=dark";
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage({ locale: "en-US", colorScheme: "dark" });
  const res = await page.goto(url, {waitUntil: "domcontentloaded", timeout: 30000});
  if (!res?.ok()) throw new Error("Public badge returned HTTP " + (res?.status() || "no response"));
  assert.equal(page.url(), url);
  const card = page.locator(".card.card--dark");
  await card.waitFor({ state: "visible", timeout: 12000 });
  const text = (await card.innerText()).replace(/\s+/g, " ").trim();
  const match = text.match(/^(?:tryhackme\.com )?abhi02g (\d{1,7}) (Top \d{1,3}(?:\.\d{1,3})?%|#?[\d,]{1,12}|Unranked) (\d{1,5}) days?$/i);
  assert.ok(match, "Unexpected account or missing statistics");
  const stats = JSON.stringify({ score: +match[1], rank: match[2], streak: +match[3] });
  if (process.env.GITHUB_OUTPUT) {
    await appendFile(process.env.GITHUB_OUTPUT, "stats=" + stats + "\n");
    console.log("::notice::Verified current TryHackMe stats on the hosted runner.");
  } else {
    await writeFile("stats.json", stats + "\n");
  }
  console.log("Verified abhi02g", stats);
} catch (err) {
  if (!process.env.GITHUB_OUTPUT) throw err;
  const reason = err.message.match(/HTTP \d{3}|net::[A-Z_]+/)?.[0] || "unavailable or invalid data";
  console.log("::warning::TryHackMe did not provide a verified card (" + reason + "). Keeping the latest verified data.");
  await appendFile(process.env.GITHUB_STEP_SUMMARY, "The hosted check received " + reason + ". Using the most recent verified stats.\n");
} finally {
  await browser.close();
}
