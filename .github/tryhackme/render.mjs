import { readFile, writeFile } from "node:fs/promises";
import assert from "node:assert/strict";

const svg = (w, h, title, body) => `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img">
<title>${title}</title>
<g font-family="Consolas, 'Liberation Mono', monospace" fill="#f5f5f5">${body}</g>
</svg>\n`;

async function badge() {
  const png = await readFile(".github/tryhackme/card.png");
  assert.ok(png.length > 10000 && png.length < 1000000);
  assert.equal(png.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
  assert.equal(png.readUInt32BE(16), 800);
  assert.equal(png.readUInt32BE(20), 344);
  const body = `<defs>
    <filter id="mono" color-interpolation-filters="sRGB">
      <feColorMatrix type="saturate" values="0"/>
      <feComponentTransfer>
        <feFuncR type="linear" slope="1.17" intercept="-.095"/>
        <feFuncG type="linear" slope="1.17" intercept="-.095"/>
        <feFuncB type="linear" slope="1.17" intercept="-.095"/>
      </feComponentTransfer>
    </filter>
  </defs>
  <image width="800" height="344" xlink:href="data:image/png;base64,${png.toString("base64")}" filter="url(#mono)"/>
  <rect x="1" y="1" width="798" height="342" rx="16" fill="none" stroke="#4a4a4a" stroke-width="2"/>`;
  await writeFile("assets/tryhackme.svg", svg(800, 344, "abhi02g on TryHackMe", body));
}

async function get(url, json = true) {
  const headers = { "User-Agent": "ABHI02G-profile" };
  if (json && process.env.GH_TOKEN && new URL(url).origin === "https://api.github.com") {
    headers.Authorization = "Bearer " + process.env.GH_TOKEN;
  }
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(25000) });
  if (!res.ok) throw new Error("GitHub returned " + res.status);
  return json ? res.json() : res.text();
}

async function stats() {
  const url = "https://api.github.com/users/ABHI02G";
  const user = await get(url);
  assert.equal(user.login, "ABHI02G");
  let stars = 0, forks = 0;
  for (let page = 1; ; page++) {
    const repos = await get(url + "/repos?type=owner&per_page=100&page=" + page);
    for (const repo of repos) {
      if (repo.fork || repo.private) continue;
      stars += repo.stargazers_count;
      forks += repo.forks_count;
    }
    if (repos.length < 100) break;
  }
  const labels = ["STARS", "FORKS", "FOLLOWERS"];
  const counts = [stars, forks, user.followers];
  const icons = [
    '<path d="M12 2l3.1 6.4 7 .95-5.06 4.95 1.2 7L12 18l-6.24 3.3 1.2-7L1.9 9.35l7-.95Z"/>',
    '<circle cx="6" cy="5" r="2.6"/><circle cx="18" cy="5" r="2.6"/><circle cx="12" cy="19" r="2.6"/><path d="M6 8v2q0 2 3 2h6q3 0 3-2V8M12 12v4"/>',
    '<circle cx="9" cy="7" r="4"/><path d="M1.5 21a7.5 7.5 0 0 1 15 0M16 3a4 4 0 0 1 0 8m2 3q4 1 4.5 7"/>'
  ];
  let x = 0;
  const row = labels.map((label, i) => {
    const val = counts[i];
    assert.ok(Number.isSafeInteger(val) && val >= 0);
    const w = 72 + label.length * 14, n = 42 + String(val).length * 14;
    const item = `<g transform="translate(${x} 1)">
      <rect width="${w+n}" height="54" fill="#080808" stroke="#717171"/>
      <rect width="${w}" height="54" fill="#f2f2f2"/>
      <g transform="translate(16 14)" fill="none" stroke="#080808" stroke-width="2" stroke-linejoin="round">${icons[i]}</g>
      <text x="52" y="35" font-size="22" font-weight="bold" letter-spacing="1" fill="#090909">${label}</text>
      <text x="${w+n/2}" y="35" text-anchor="middle" font-size="23">${val}</text>
    </g>`;
    x += w + n + 16;
    return item;
  }).join("\n");
  await writeFile("assets/metrics.svg", svg(x - 16, 56, labels.map((l,i)=>counts[i]+" "+l).join(", "), row));
}

async function activity() {
  // Aggregate the same public calendar shown on the GitHub profile, in UTC.
  const html = await get("https://github.com/users/ABHI02G/contributions", false);
  const tips = new Map([...html.matchAll(/<tool-tip [^>]*for="(contribution-day-component-[\d-]+)"[^>]*>(No|[\d,]+) contributions? on /g)]
    .map(m => [m[1], m[2] === "No" ? 0 : Number(m[2].replaceAll(",", ""))]));
  const daily = [...html.matchAll(/<td [^>]*data-date="([\d-]+)"[^>]*id="(contribution-day-component-[\d-]+)"/g)]
    .map(m => [m[1], tips.get(m[2])]).sort(([a],[b]) => a.localeCompare(b));
  assert.ok(daily.length >= 360 && daily.every(([,n]) => Number.isSafeInteger(n) && n >= 0), "Incomplete contribution calendar");
  const months = [...new Set(daily.map(([day])=>day.slice(0,7)))].slice(-12);
  assert.equal(months.length, 12);
  const values = months.map(k=>daily.reduce((sum,[day,count])=>sum + (day.startsWith(k) ? count : 0),0));
  const total = values.reduce((s,v)=>s+v,0);
  const step = Math.max(1, Math.ceil(Math.max(...values) / 4));
  const monthName = key => new Date(key + "-01T00:00:00Z").toLocaleDateString("en-US", {month:"short", timeZone:"UTC"}).toUpperCase();
  const label = k => monthName(k) + " " + k.slice(0,4);
  const points = values.map((n,i)=>[84+i*96, 285-Math.round(46*n/step)]);
  let plot = `<defs><linearGradient id="shade" x2="0" y2="1"><stop stop-color="#fff" stop-opacity=".32"/><stop offset="1" stop-color="#fff" stop-opacity=".015"/></linearGradient></defs>
  <rect width="1200" height="350" fill="#070707"/>
  <path d="M0 0v350" stroke="#eee" stroke-width="8"/>
  <text x="42" y="53" font-size="26" font-weight="bold">github / contributions</text>
  <text x="1150" y="52" font-size="21" text-anchor="end" fill="#bbb">${total}  ·  ${label(months[0])} – ${label(months.at(-1))}</text>`;
  for (let i = 0; i <= 4; i++) {
    const y = 285 - i*46;
    plot += `<path d="M84 ${y}h1056" stroke="#343434" stroke-dasharray="4 6"/><text x="61" y="${y+6}" fill="#aaa" text-anchor="end" font-size="19">${step*i}</text>`;
  }
  points.forEach(([x],i) => {
    plot += `<path d="M${x} 101v184" stroke="#242424"/><text x="${x}" y="325" text-anchor="middle" fill="#ccc" font-size="20">${monthName(months[i])}</text>`;
  });
  const line = "M" + points.map(p=>p.join(" ")).join("L");
  plot += `<path d="${line}V285H84Z" fill="url(#shade)"/><path d="${line}" fill="none" stroke="#eee" stroke-width="3" stroke-linejoin="round"/>`;
  points.forEach(([x,y],i) => {
    plot += `<circle cx="${x}" cy="${y}" r="5.8" stroke="#fff" stroke-width="2.8" fill="#070707"><title>${months[i]} · ${values[i]}</title></circle>`;
  });
  await writeFile("assets/activity.svg", svg(1200, 350, "Monthly contributions on GitHub", plot));
}

if (process.argv.includes("--card")) await badge();
if (process.argv.includes("--github")) await Promise.all([stats(), activity()]);
