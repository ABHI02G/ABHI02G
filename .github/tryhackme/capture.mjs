import assert from "node:assert/strict";
import { readFile, writeFile, appendFile } from "node:fs/promises";
import { chromium } from "playwright-core";

// Official public "Automatic updates" embed. No TryHackMe login or cookies.
const badgeUrl = "https://tryhackme.com/badge/t/a229b5d40c2f2113b657b791f7525e442741b2655a835542d12e32b5fd488bd8cabd46e2791d0b5cb2382d3f117b68c5/embed?theme=dark";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({
    viewport: { width: 400, height: 172 },
    deviceScaleFactor: 2,
    reducedMotion: "reduce",
    colorScheme: "dark",
    locale: "en-US",
  });
  const response = await page.goto(badgeUrl, { waitUntil: "domcontentloaded" });
  console.log("TryHackMe badge response:", response?.status());
  const card = page.locator(".card.card--dark");
  await card.waitFor({ state: "visible", timeout: 30_000 });
  assert.equal(new URL(page.url()).origin, "https://tryhackme.com");
  await page.evaluate(() => document.fonts.ready);
  await card.locator("img").first().evaluate(img => img.decode());
  const text = (await card.innerText()).replace(/\s+/g, " ").trim();
  assert.match(text, /\babhi02g\b/i, "Unexpected account");
  assert.match(text, /\b\d+\s+Top\s*[\d.]+%\s+[\d,]+\s+days?\b/i, "Missing badge stats");
  const box = await card.boundingBox();
  assert.equal(box.width, 400);
  assert.equal(box.height, 172);
  const png = await card.screenshot({ type: "png", omitBackground: true, animations: "disabled" });
  assert.ok(png.length > 10_000 && png.length < 1_000_000, "Unexpected badge size");
  assert.equal(png.readUInt32BE(16), 800);
  assert.equal(png.readUInt32BE(20), 344);
  const previous = await readFile("assets/tryhackme.png").catch(err => {
    if (err.code === "ENOENT") return Buffer.alloc(0);
    throw err;
  });
  const changed = !previous.equals(png);
  if (changed) await writeFile("tryhackme.png", png);
  if (process.env.GITHUB_OUTPUT) {
    await appendFile(process.env.GITHUB_OUTPUT, "changed=" + changed + "\n");
  }
  console.log(changed ? "Validated new TryHackMe badge." : "Badge already current.");
} finally {
  await browser.close();
}
