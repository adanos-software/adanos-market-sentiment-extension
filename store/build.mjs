// Draws the icons and the Chrome Web Store pictures: pnpm build && pnpm store:images
// The popup and the overlay in the pictures are the built extension itself (dist/), fed with store/demo/values.json.
import { readFileSync, mkdirSync } from "node:fs";
import { extname } from "node:path";
import { chromium } from "playwright-core";

const ROOT = new URL("../", import.meta.url);
const file = (path) => new URL(path, ROOT);
const read = (path) => readFileSync(file(path));
const uri = (body, type) => `data:${type};base64,${Buffer.from(body).toString("base64")}`;
const VALUES = JSON.parse(read("store/demo/values.json"));
const TYPES = { ".css": "text/css", ".html": "text/html", ".js": "text/javascript", ".png": "image/png", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
mkdirSync(file("store/images/"), { recursive: true });

const browser = await chromium.launch({ channel: "chrome" });

// ---------- icons ----------
const mark = uri(read("assets/adanos-mark.svg"), "image/svg+xml");
const icon = read("assets/icon.svg").toString().replace("adanos-mark.svg", mark);
// In the toolbar the mark fills more of the tile, or its layers blur.
const iconSmall = icon.replace('x="20" y="20.7" width="88" height="86.6"', 'x="9" y="9.8" width="110" height="108.4"');
{
  const page = await browser.newPage();
  for (const size of [16, 32, 48, 128]) {
    // Chrome asks for 16 px of clear space around the 128 px icon.
    const art = size === 128 ? 96 : size;
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(`<body style="margin:0;display:grid;place-items:center;height:${size}px"><img src="${uri(size === 16 ? iconSmall : icon, "image/svg+xml")}" width="${art}" height="${art}" style="display:block">`);
    await page.screenshot({ path: file(`public/icons/icon-${size}.png`).pathname, omitBackground: true });
  }
  await page.close();
}

// ---------- the extension itself ----------
const context = await browser.newContext({ deviceScaleFactor: 3, viewport: { width: 390, height: 900 }, reducedMotion: "reduce" });
await context.route("**/*", (route) => {
  const url = new URL(route.request().url());
  if (url.host === "extension.example") {
    const body = read(`dist${url.pathname}`);
    return route.fulfill({ body, contentType: TYPES[extname(url.pathname)] });
  }
  if (url.host === "news.example") return route.fulfill({ body: read("store/demo/article.html"), contentType: "text/html" });
  if (url.host === "api.adanos.org") {
    const source = url.pathname.split("/")[1];
    const stocks = url.searchParams.get("tickers").split(",").map((ticker) => {
      const { name, [source]: v } = VALUES[ticker];
      return { ticker, company_name: name, buzz_score: v.buzz, trend: v.trend, mentions: v.activity, bullish_pct: v.bullish, bearish_pct: v.bearish, trend_history: v.days };
    });
    return route.fulfill({ json: { stocks }, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" } });
  }
  return route.abort();
});
await context.addInitScript(() => {
  const data = { "adanos.marketSentiment.settings": { apiKey: "demo", days: 7, onboardingComplete: true, source: "reddit", watchlist: ["NVDA"] } };
  window.chrome = { storage: { local: { get: async () => data, set: async (items) => void Object.assign(data, items), remove: async () => {} } } };
});

const popup = async (tickers, source) => {
  const page = await context.newPage();
  await page.goto("https://extension.example/popup.html");
  await page.getByRole("button", { name: source, exact: true }).click();
  await page.getByLabel("Stock tickers").fill(tickers);
  await page.getByRole("button", { name: "Check", exact: true }).click();
  await page.locator(".adanos-ms-card, .board").first().waitFor();
  await page.evaluate(() => document.activeElement?.blur());
  await page.evaluate(() => document.fonts.ready);
  const box = await page.locator(".shell").boundingBox();
  const shot = await page.screenshot({ clip: { x: 0, y: 0, width: 390, height: box.height } });
  await page.close();
  return { src: uri(shot, "image/png"), width: 390, height: box.height };
};

const article = await context.newPage();
await article.setViewportSize({ width: 760, height: 640 });
await article.goto("https://news.example/");
await article.addStyleTag({ content: `@font-face{font-family:Inter;src:url(${uri(read("public/fonts/inter-latin.woff2"), "font/woff2")});font-weight:400 600}${read("dist/content.css")}` });
await article.addScriptTag({ content: read("dist/content.js").toString() });
const pageShot = { src: uri(await article.screenshot(), "image/png"), width: 760, height: 640 };
await article.locator(".adanos-ms-ticker", { hasText: "NVDA" }).click();
const cards = {};
for (const source of ["Reddit", "X / FinTwit", "News"]) {
  const card = article.locator(".adanos-ms-tooltip");
  await card.getByRole("button", { name: source, exact: true }).click();
  await article.locator(".adanos-ms-buzz-value").waitFor();
  await article.evaluate(async () => { document.activeElement?.blur(); await document.fonts.ready; });
  await card.evaluate((node) => Object.assign(node.style, { left: "0", top: "0", borderRadius: "0", boxShadow: "none" }));
  const box = await card.boundingBox();
  cards[source] = { src: uri(await card.screenshot(), "image/png"), width: box.width, height: box.height };
}
const one = await popup("NVDA", "Reddit");
const many = await popup("NVDA, GOOGL, AAPL, TSLA, MU", "Reddit");
await context.close();

// ---------- the pictures ----------
const logo = uri(read("public/images/adanos-logo.svg"), "image/svg+xml");
const logoWhite = uri(read("assets/adanos-logo-white.svg"), "image/svg+xml");
const CSS = `
@font-face{font-family:Inter;src:url(${uri(read("public/fonts/inter-latin.woff2"), "font/woff2")});font-weight:400 600}
*{margin:0;box-sizing:border-box}
body{font-family:Inter;color:#1a1a1a;-webkit-font-smoothing:antialiased;overflow:hidden}
.scene{position:relative;overflow:hidden;background:
 linear-gradient(rgb(0 0 0/.04) 1px,transparent 1px) 0 -1px/80px 80px,
 linear-gradient(90deg,rgb(0 0 0/.04) 1px,transparent 1px) -1px 0/80px 80px,
 linear-gradient(#f8f7f3,#f8f7f3 55%,#f0efec)}
.scene.plain{background:linear-gradient(#fbfaf7,#f3f1ea)}
.scene.dark{color:#f8f7f3;background:
 linear-gradient(rgb(255 255 255/.035) 1px,transparent 1px) 0 -1px/80px 80px,
 linear-gradient(90deg,rgb(255 255 255/.035) 1px,transparent 1px) -1px 0/80px 80px,
 radial-gradient(90% 90% at 50% 0,#3b444a,#1f2427)}
.at{position:absolute}
h1{font-weight:500;line-height:1.04;letter-spacing:-.045em}
p{color:#454e54;font-size:24px;line-height:1.42;letter-spacing:-.01em}
.dark p{color:#c7c7c7}
.logo{display:block}
.ui{position:absolute;overflow:hidden;border:1px solid #d8d2c8;border-radius:20px;background:#fff;box-shadow:0 34px 80px rgb(45 52 56/.24),0 6px 18px rgb(45 52 56/.1)}
.ui img{display:block;width:100%}
.window{position:absolute;overflow:hidden;border:1px solid #d8d2c8;border-radius:16px;background:#fff;box-shadow:0 24px 60px rgb(45 52 56/.16)}
.bar{display:flex;align-items:center;gap:8px;height:52px;padding:0 18px;background:#f0efec;border-bottom:1px solid #e6e1d7}
.bar i{width:12px;height:12px;border-radius:50%;background:#d8d2c8}
.bar span{flex:1;margin:0 14px 0 10px;padding:7px 16px;border-radius:99px;background:#fff;color:#454e54;font-size:15px}
.bar img{width:26px;height:26px}
.fact{border-top:1px solid rgb(255 255 255/.22);padding-top:22px}
.fact h2{font-size:28px;font-weight:500;letter-spacing:-.025em;line-height:1.2;margin-bottom:10px}
.fact p{font-size:20px}
`;
const ui = (shot, { left, top, width, radius = 20 }) =>
  `<div class="ui" style="left:${left}px;top:${top}px;width:${width}px;border-radius:${radius}px"><img src="${shot.src}"></div>`;
const lines = (text) => text.replaceAll("/", "<br>");

// The crowd of the App Store header: rows of dots from bearish to bullish, in the colours of the sentiment scale.
const crowd = (w, h, top, lift, k) => `<canvas class="at" width="${w * 2}" height="${h * 2}" style="inset:0;width:${w}px;height:${h}px"></canvas><script>{
const g = document.querySelector("canvas").getContext("2d"), W = ${w * 2}, H = ${h * 2}, T = ${top * 2}, L = ${lift * 2}, K = ${k}, S = [[190,62,56],[214,206,192],[52,122,58]];
let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const mix = (u) => { const v = Math.max(-1, Math.min(1, u)), t = Math.min(1, Math.abs(v) * 1.25), e = v < 0 ? S[0] : S[2]; return S[1].map((c, i) => Math.round(c + (e[i] - c) * t)); };
const N = Math.round((H - T) * 7.5 / (78 * K));
for (let r = N; r >= -16; r--) { const z = 1 + Math.max(r, 0) / N * 7.5, near = Math.max(-r, 0), y0 = T + (H - T) / z + near * 78 * K, step = 92 * K / z;
  for (let i = -Math.ceil(W / 2 / step) - 2; i * step < W / 2 + step * 2; i++) { const x = W / 2 + (i + (r & 1) / 2) * step, u = (x - W / 2) / (W / 2);
    const y = y0 - L * Math.abs(u) ** 2.3 * (u > 0 ? 1 : .74) - 14 * K / z * Math.sin(i * .35 + r * .6);
    g.fillStyle = "rgba(" + mix(u * 1.05 + (rnd() - .5) * .62) + "," + (.3 + .7 / z ** .6) + ")"; g.beginPath(); g.arc(x + (rnd() - .5) * step * .16, y, 31 * K / z * (.84 + .3 * rnd()), 0, 7); g.fill(); } }
}</script>`;

const SCENES = {
  "01-crowd": [1280, 800, "plain", `${crowd(1280, 800, 606, 200, 0.62)}
    <img class="logo at" src="${logo}" style="left:72px;top:72px;height:48px">
    <h1 class="at" style="left:72px;top:164px;font-size:78px">${lines("What retail/investors think/of your stocks")}</h1>
    ${ui(cards.Reddit, { left: 736, top: 72, width: 468 })}`],
  "02-any-page": [1280, 800, "", `
    <h1 class="at" style="left:72px;top:250px;font-size:70px">${lines("Click a ticker/on any page")}</h1>
    <p class="at" style="left:72px;top:424px;width:400px">Right-click a ticker or let the extension mark the tickers on the page you read.</p>
    <div class="window" style="left:560px;top:24px;width:800px;height:800px"><div class="bar"><i></i><i></i><i></i><span>market-notes.example</span></div><img src="${pageShot.src}" style="display:block;width:800px"></div>
    ${ui(cards.Reddit, { left: 870, top: 318, width: 366 })}`],
  "03-three-sources": [1280, 800, "", `
    <h1 class="at" style="left:0;right:0;top:60px;font-size:66px;text-align:center">One stock, three sources</h1>
    <p class="at" style="left:0;right:0;top:146px;text-align:center">Switch between Reddit, X and News. Each has its own Buzz Score.</p>
    ${Object.values(cards).map((card, i) => ui(card, { left: 60 + i * 396, top: i === 1 ? 222 : 250, width: 368 })).join("")}`],
  "04-compare": [1280, 800, "", `
    <h1 class="at" style="left:72px;top:250px;font-size:70px">${lines("Compare up to/10 stocks/at once")}</h1>
    <p class="at" style="left:72px;top:496px;width:430px">Buzz, mentions and sentiment for your watchlist in one popup.</p>
    ${ui(many, { left: 690, top: 64, width: 500 })}`],
  "05-privacy": [1280, 800, "dark", `
    <img class="logo at" src="${logoWhite}" style="left:72px;top:72px;height:48px">
    <h1 class="at" style="left:72px;top:212px;font-size:78px">${lines("Page text stays/in your browser")}</h1>
    <img class="at" src="${mark}" style="right:120px;top:132px;width:290px">
    <div class="at" style="left:72px;right:72px;top:510px;display:grid;grid-template-columns:repeat(3,1fr);gap:44px">
      <div class="fact"><h2>You start it</h2><p>A page is scanned for tickers only after your click.</p></div>
      <div class="fact"><h2>Only the lookup is sent</h2><p>Your API key, the ticker, the source and the period go to the Adanos API.</p></div>
      <div class="fact"><h2>Nothing extra</h2><p>No ads, no analytics and no access to your browsing history.</p></div>
    </div>`],
  "tile-small": [440, 280, "plain", `${crowd(440, 280, 186, 92, 0.3)}
    <img class="logo at" src="${logo}" style="left:0;right:0;margin:auto;top:34px;height:34px">
    <h1 class="at" style="left:0;right:0;top:88px;font-size:36px;text-align:center">${lines("What the crowd thinks/of your stocks")}</h1>`],
  "tile-marquee": [1400, 560, "plain", `${crowd(1400, 560, 390, 220, 0.62)}
    <img class="logo at" src="${logo}" style="left:0;right:0;margin:auto;top:76px;height:54px">
    <h1 class="at" style="left:0;right:0;top:166px;font-size:80px;text-align:center">${lines("What the crowd thinks/of your stocks")}</h1>`],
};

await Promise.all(Object.entries(SCENES).map(async ([name, [width, height, tone, body]]) => {
  const page = await browser.newPage({ viewport: { width, height } });
  await page.setContent(`<!doctype html><style>${CSS}</style><div class="scene ${tone}" style="width:${width}px;height:${height}px">${body}</div>`, { waitUntil: "load" });
  await page.evaluate(async () => { await document.fonts.ready; await Promise.all([...document.images].map((image) => image.decode())); });
  await page.screenshot({ path: file(`store/images/${name}.png`).pathname });
  await page.close();
}));
console.log(`popup heights: one stock ${one.height}, five stocks ${many.height}`);
await browser.close();
