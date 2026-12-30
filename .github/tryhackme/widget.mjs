import { chromium } from "playwright-core";
import { createServer } from "node:http";
import { once } from "node:events";
import { writeFile } from "node:fs/promises";
import assert from "node:assert/strict";

// Render the public auto-updating widget as provided by TryHackMe.
// No account session, stored profile, credentials or browser extensions.
const src = "https://tryhackme.com/badge/t/a229b5d40c2f2113b657b791f7525e442741b2655a835542d12e32b5fd488bd8cabd46e2791d0b5cb2382d3f117b68c5?theme=dark";
const server = createServer((req, res) => {
  if (req.url !== "/") return res.writeHead(404).end();
  res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
  res.end('<!doctype html><body><script src="' + src + '"></script></body>');
});
server.listen(0, "127.0.0.1");
await once(server, "listening");
let browser;
try {
  browser = await chromium.launch({ channel: "chrome", headless: true });
  const page = await browser.newPage({ locale: "en-US", colorScheme: "dark" });
  const statuses = [];
  page.on("response", res => {
    if (res.url().startsWith("https://tryhackme.com/badge/")) statuses.push(res.status());
  });
  await page.goto("http://127.0.0.1:" + server.address().port + "/", { waitUntil: "domcontentloaded" });
  const card = page.frameLocator('iframe[src^="https://tryhackme.com/badge/"]').locator(".card.card--dark");
  try {
    await card.waitFor({state: "visible", timeout: 18000});
  } catch {
    const response = statuses.join(", ") || "no response";
    throw new Error("Public widget unavailable. HTTP " + response);
  }
  const text = (await card.innerText()).replace(/\s+/g, " ").trim();
  const match = text.match(/^(?:tryhackme\.com )?abhi02g (\d{1,7}) (Top [\d.]{1,6}%|#?[\d,]{1,12}|Unranked) (\d{1,5}) days?$/i);
  assert.ok(match, "Unexpected public card or missing statistics");
  const stats = { score: +match[1], rank: match[2], streak: +match[3] };
  await writeFile("stats.json", JSON.stringify(stats) + "\n");
  console.log("Validated abhi02g", stats);
} finally {
  await browser?.close();
  server.close();
}
