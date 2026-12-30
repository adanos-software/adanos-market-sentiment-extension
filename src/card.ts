// The sentiment card and its parts, shared by the popup and the overlay on web pages.
import type { SentimentRecord } from "./api";
import { STOCK_SOURCES, type StockSource } from "./sources";

export type CardRecord = Pick<
  SentimentRecord,
  "bearishPct" | "bullishPct" | "buzzScore" | "companyName" | "mentions" | "ticker" | "trend" | "trendHistory"
>;

type Child = HTMLElement | SVGElement | string;

const SVG = "http://www.w3.org/2000/svg";
const ARROWS: Record<string, string> = {
  falling: "M12 4v16M5.5 13.5 12 20l6.5-6.5",
  rising: "M12 20V4M5.5 10.5 12 4l6.5 6.5",
  stable: "M4 12h16M13.5 5.5 20 12l-6.5 6.5",
};

// Static artwork of the design system (adanos.com/kit), never built from data.
const SOURCE_ICONS: Record<StockSource, string> = {
  reddit: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><rect width="48" height="48" rx="11" fill="#ff4500"/><path fill="#fff" transform="translate(24 24.6) scale(1.6) translate(-12 -12.2)" d="M17.01 4.744c.688 0 1.25.561 1.25 1.249a1.25 1.25 0 0 1-2.498.056l-2.597-.547-.8 3.747c1.824.07 3.48.632 4.674 1.488.308-.309.73-.491 1.207-.491.968 0 1.754.786 1.754 1.754 0 .716-.435 1.333-1.01 1.614a3.111 3.111 0 0 1 .042.52c0 2.694-3.13 4.87-7.004 4.87-3.874 0-7.004-2.176-7.004-4.87 0-.183.015-.366.043-.534A1.748 1.748 0 0 1 4.028 12c0-.968.786-1.754 1.754-1.754.463 0 .898.196 1.207.49 1.207-.883 2.878-1.43 4.744-1.487l.885-4.182a.342.342 0 0 1 .14-.197.35.35 0 0 1 .238-.042l2.906.617a1.214 1.214 0 0 1 1.108-.701zM9.25 12C8.561 12 8 12.562 8 13.25c0 .687.561 1.248 1.25 1.248.687 0 1.248-.561 1.248-1.249 0-.688-.561-1.249-1.249-1.249zm5.5 0c-.687 0-1.248.561-1.248 1.25 0 .687.561 1.248 1.249 1.248.688 0 1.249-.561 1.249-1.249 0-.687-.562-1.249-1.25-1.249zm-5.466 3.99a.327.327 0 0 0-.231.094.33.33 0 0 0 0 .463c.842.842 2.484.913 2.961.913.477 0 2.105-.056 2.961-.913a.361.361 0 0 0 .029-.463.33.33 0 0 0-.464 0c-.547.533-1.684.73-2.512.73-.828 0-1.979-.196-2.512-.73a.326.326 0 0 0-.232-.095z"/></svg>`,
  x: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><rect width="48" height="48" rx="11" fill="#000"/><path fill="#fff" transform="translate(24 24) scale(1.02) translate(-12 -12)" d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>`,
  news: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><rect width="48" height="48" rx="11" fill="#12a150"/><g transform="translate(11 11) scale(1.0833)"><circle cx="5.5" cy="18.5" r="2.25" fill="#fff"/><path d="M5 13a5.5 5.5 0 0 1 5.5 5.5M5 8a10.5 10.5 0 0 1 10.5 10.5M5 3a15.5 15.5 0 0 1 15.5 15.5" fill="none" stroke="#fff" stroke-width="2.25" stroke-linecap="round"/></g></svg>`,
};

function node(tag: string, className: string, children: Child[] = []): HTMLElement {
  const element = document.createElement(tag);
  if (className) element.className = className;
  element.append(...children);
  return element;
}

export function number(value: number | null, digits = 0): string {
  if (value === null) return "-";
  return value.toLocaleString("en-US", { maximumFractionDigits: digits, minimumFractionDigits: digits });
}

export function sourceIcon(source: StockSource): SVGElement {
  const parsed = new DOMParser().parseFromString(SOURCE_ICONS[source], "image/svg+xml").documentElement;
  const svg = document.importNode(parsed, true) as unknown as SVGElement;
  svg.setAttribute("class", "adanos-ms-source-icon");
  svg.setAttribute("aria-hidden", "true");
  return svg;
}

export function sourceSwitcher(active: StockSource, onPick: (source: StockSource) => void): HTMLElement {
  const tray = node("div", "adanos-ms-source-switcher");
  tray.setAttribute("role", "group");
  tray.setAttribute("aria-label", "Sentiment source");
  for (const source of Object.keys(STOCK_SOURCES) as StockSource[]) {
    const button = node("button", `adanos-ms-source ${source === active ? "active" : ""}`.trim(), [
      sourceIcon(source),
      STOCK_SOURCES[source].label,
    ]) as HTMLButtonElement;
    button.type = "button";
    button.setAttribute("aria-pressed", String(source === active));
    button.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      onPick(source);
    });
    tray.append(button);
  }
  return tray;
}

export function trendArrow(trend: string | null): SVGElement | string {
  if (!trend || !ARROWS[trend]) return "";
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("class", `adanos-ms-arrow ${trend}`);
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", trend);
  const path = document.createElementNS(SVG, "path");
  for (const [key, value] of Object.entries({
    d: ARROWS[trend],
    fill: "none",
    stroke: "currentColor",
    "stroke-linecap": "round",
    "stroke-linejoin": "round",
    "stroke-width": "2.2",
  })) {
    path.setAttribute(key, value);
  }
  svg.append(path);
  return svg;
}

/** Bearish to the left and bullish to the right of the middle. Each side is half of the bar. */
export function moodBar(record: CardRecord): HTMLElement {
  const bar = node("span", "adanos-ms-mood", [node("i", ""), node("i", "")]);
  bar.setAttribute("role", "img");
  bar.setAttribute("aria-label", `${number(record.bearishPct)}% bearish, ${number(record.bullishPct)}% bullish`);
  [record.bearishPct, record.bullishPct].forEach((share, index) => {
    (bar.children[index] as HTMLElement).style.width = `${(share ?? 0) / 2}%`;
  });
  return bar;
}

export function cardHead(ticker: string, companyName?: string | null, source?: StockSource): HTMLElement {
  const head = node("header", "adanos-ms-head", [
    node("div", "adanos-ms-logo", [ticker.slice(0, 1)]),
    node("div", "adanos-ms-title", [
      node("strong", "", [ticker]),
      ...(companyName ? [node("span", "", [companyName])] : []),
    ]),
  ]);
  if (source) head.append(node("span", "adanos-ms-source-label", [sourceIcon(source), STOCK_SOURCES[source].label]));
  return head;
}

/** The line shows at least 20 points of the scale, so a quiet week does not look like a jump. */
function historyLine(history: number[]): SVGElement {
  const low = Math.min(...history);
  const high = Math.max(...history);
  const span = Math.max(20, high - low);
  const base = (low + high - span) / 2;
  const points = history.map((value, index) => [
    4 + (index / (history.length - 1)) * 312,
    46 - ((value - base) / span) * 40,
  ]);
  const line = points.map(([x, y], index) => `${index ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join("");
  const [endX, endY] = points[points.length - 1];

  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("class", "adanos-ms-line");
  svg.setAttribute("viewBox", "0 0 320 56");
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", `Buzz per day: ${history.map((value) => number(value, 1)).join(", ")}`);
  const draw = (tag: string, attributes: Record<string, string>): void => {
    const shape = document.createElementNS(SVG, tag);
    Object.entries(attributes).forEach(([key, value]) => shape.setAttribute(key, value));
    svg.append(shape);
  };
  draw("path", { d: `${line}V56H4Z`, fill: "#f8dda1", "fill-opacity": "0.4" });
  draw("path", { d: line, fill: "none", stroke: "#c76745", "stroke-linecap": "round", "stroke-linejoin": "round", "stroke-width": "2" });
  draw("circle", { cx: endX.toFixed(1), cy: endY.toFixed(1), fill: "#c76745", r: "4" });
  return svg;
}

function percent(value: number | null): string {
  return value === null ? "-" : `${number(value)}%`;
}

/** The figures of one stock on one source: buzz, mentions, sentiment and the buzz of the last seven days. */
export function cardFigures(record: CardRecord, days: number): HTMLElement[] {
  const fill = node("i", "");
  fill.style.width = `${Math.min(100, Math.max(0, record.buzzScore ?? 0))}%`;

  const parts = [
    node("section", "adanos-ms-buzz", [
      node("span", "adanos-ms-label", [days === 1 ? "Buzz today" : `Buzz over ${days} days`]),
      node("div", "adanos-ms-buzz-row", [
        node("strong", "adanos-ms-buzz-value", [number(record.buzzScore, 1)]),
        trendArrow(record.trend),
        node("span", "adanos-ms-label", ["out of 100"]),
      ]),
      node("div", "adanos-ms-track", [fill]),
    ]),
    node("section", "adanos-ms-facts", [
      node("div", "adanos-ms-fact", [
        node("span", "adanos-ms-label", ["Mentions"]),
        node("strong", "", [number(record.mentions)]),
      ]),
      node("div", "adanos-ms-fact", [
        node("span", "adanos-ms-label", ["Bearish vs. bullish"]),
        node("div", "adanos-ms-mood-values", [
          node("span", "adanos-ms-bear", [percent(record.bearishPct)]),
          node("span", "adanos-ms-bull", [percent(record.bullishPct)]),
        ]),
        moodBar(record),
      ]),
    ]),
  ];

  const history = record.trendHistory.slice(-7);
  if (history.length >= 2) {
    parts.push(
      node("section", "adanos-ms-days", [
        node("div", "adanos-ms-days-head", [
          node("span", "adanos-ms-label", [`Buzz per day, last ${history.length} days`]),
          node("span", "adanos-ms-label", [`Today ${number(history[history.length - 1], 1)}`]),
        ]),
        historyLine(history),
      ]),
    );
  }
  return parts;
}
