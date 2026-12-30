import { cardFigures, cardHead, sourceSwitcher, type CardRecord } from "./card";
import { DEFAULT_SOURCE, STOCK_SOURCES, isStockSource, type StockSource } from "./sources";

(() => {
if (document.documentElement.dataset.adanosMarketSentimentLoaded === "true") {
  return;
}
document.documentElement.dataset.adanosMarketSentimentLoaded = "true";

const API_BASE_URL = "https://api.adanos.org";
const MAX_PAGE_TICKERS = 80;
const MAX_TICKERS_PER_TEXT_NODE = 8;
const TOOLTIP_OFFSET = 14;
const SETTINGS_KEYS = ["adanos.marketSentiment.settings", "adanos.sentimentLens.settings"];
const SKIP_SELECTOR = [
  "button",
  "code",
  "input",
  "option",
  "pre",
  "script",
  "select",
  "style",
  "textarea",
  "[contenteditable='true']",
  ".adanos-ms-ticker",
  ".adanos-ms-tooltip",
].join(",");

type Settings = {
  apiKey: string;
  days: number;
  source: StockSource;
};

type RawSentimentRecord = {
  bearish_pct?: unknown;
  bullish_pct?: unknown;
  buzz?: unknown;
  buzz_score?: unknown;
  company_name?: unknown;
  mentions?: unknown;
  symbol?: unknown;
  ticker?: unknown;
  trend?: unknown;
  trend_history?: unknown;
};

type ApiErrorDetail = {
  available_since?: unknown;
  error?: unknown;
  max_items?: unknown;
  message?: unknown;
};

type TickerMention = {
  end: number;
  start: number;
  ticker: string;
};

type TooltipState = {
  pointerX: number;
  source: StockSource;
  pointerY: number;
  ticker: string;
};

const TICKER_PATTERN = /^[A-Z][A-Z0-9.]{0,9}$/;
const TICKER_SCAN_PATTERN = /(^|[^A-Za-z0-9.])(\$?[A-Z][A-Z0-9]{0,4}(?:\.[A-Z])?)(?![A-Za-z0-9.])/g;
const EXCLUDED_SCAN_WORDS = new Set([
  "API",
  "CEO",
  "CFO",
  "COO",
  "ETF",
  "GDP",
  "IPO",
  "NYSE",
  "SEC",
  "USD",
  "USA",
  "THE",
  "AND",
  "FOR",
  "FROM",
  "WITH",
]);
const AMBIGUOUS_SCAN_TICKERS = new Set(["AI", "ARE", "CAN", "IT", "ON", "OR", "SO", "TO", "US"]);
const resultCache = new Map<string, Promise<CardRecord | null>>();
let settingsPromise: Promise<Settings> | null = null;
let tooltip: HTMLElement | null = null;
let activeState: TooltipState | null = null;
let detectedTickerCount = 0;
let scanTimer: number | null = null;

function normalizeTicker(input: string): string | null {
  const ticker = input.trim().replace(/^\$/, "").toUpperCase();
  if (!TICKER_PATTERN.test(ticker)) return null;
  return ticker;
}

function isLikelyTicker(rawValue: string, ticker: string): boolean {
  const hasDollarPrefix = rawValue.startsWith("$");
  if (EXCLUDED_SCAN_WORDS.has(ticker)) return false;
  if (!hasDollarPrefix && ticker.length === 1) return false;
  if (!hasDollarPrefix && AMBIGUOUS_SCAN_TICKERS.has(ticker)) return false;
  return true;
}

function findTickerMentions(text: string, limit = 50): TickerMention[] {
  const mentions: TickerMention[] = [];

  for (const match of text.matchAll(TICKER_SCAN_PATTERN)) {
    const prefix = match[1] ?? "";
    const rawValue = match[2] ?? "";
    const ticker = normalizeTicker(rawValue);
    if (!ticker || !isLikelyTicker(rawValue, ticker)) continue;

    const start = (match.index ?? 0) + prefix.length;
    mentions.push({
      end: start + rawValue.length,
      start,
      ticker,
    });

    if (mentions.length >= limit) break;
  }

  return mentions;
}

function toNumber(value: unknown): number | null {
  if (value === undefined || value === null || value === "") return null;
  const numberValue = Number(value);
  return Number.isFinite(numberValue) ? numberValue : null;
}

function toStringValue(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length ? trimmed : null;
}

function toNumberArray(value: unknown): number[] {
  if (!Array.isArray(value)) return [];
  return value.map((item) => toNumber(item)).filter((item): item is number => item !== null);
}

function normalizeRecord(record: RawSentimentRecord): CardRecord | null {
  const ticker = toStringValue(record.ticker) ?? toStringValue(record.symbol);
  if (!ticker) return null;

  return {
    bearishPct: toNumber(record.bearish_pct),
    bullishPct: toNumber(record.bullish_pct),
    buzzScore: toNumber(record.buzz_score ?? record.buzz),
    companyName: toStringValue(record.company_name),
    mentions: toNumber(record.mentions),
    ticker: ticker.replace(/^\$/, "").toUpperCase(),
    trend: toStringValue(record.trend),
    trendHistory: toNumberArray(record.trend_history),
  };
}

async function structuredErrorMessage(response: Response): Promise<string | null> {
  try {
    const payload = (await response.json()) as { detail?: unknown };
    if (!payload.detail || typeof payload.detail !== "object" || Array.isArray(payload.detail)) return null;
    const detail = payload.detail as ApiErrorDetail;
    const message = toStringValue(detail.message) ?? toStringValue(detail.error);
    if (!message) return null;

    const suffixes: string[] = [];
    const maxItems = toNumber(detail.max_items);
    if (maxItems !== null) suffixes.push(`maximum: ${maxItems}`);
    const availableSince = toStringValue(detail.available_since);
    if (availableSince) suffixes.push(`available since: ${availableSince}`);
    return suffixes.length ? `${message} (${suffixes.join("; ")})` : message;
  } catch {
    return null;
  }
}

function sanitizeSettings(value: unknown): Settings {
  if (!value || typeof value !== "object") {
    return { apiKey: "", days: 7, source: DEFAULT_SOURCE };
  }

  const candidate = value as Partial<Settings>;
  const days = Number(candidate.days);
  return {
    apiKey: typeof candidate.apiKey === "string" ? candidate.apiKey : "",
    days: Number.isInteger(days) && days >= 1 && days <= 365 ? days : 7,
    source: typeof candidate.source === "string" && isStockSource(candidate.source) ? candidate.source : DEFAULT_SOURCE,
  };
}

async function loadSettings(): Promise<Settings> {
  const result = await chrome.storage.local.get(SETTINGS_KEYS);
  return sanitizeSettings(result[SETTINGS_KEYS[0]] ?? result[SETTINGS_KEYS[1]]);
}

async function compareSentiment(settings: Settings, ticker: string): Promise<CardRecord[]> {
  if (!settings.apiKey.trim()) throw new Error("Add your Adanos API key to continue.");

  const endpoint = new URL(`${API_BASE_URL}/${STOCK_SOURCES[settings.source].path}/compare`);
  endpoint.searchParams.set("tickers", ticker);
  const from = new Date();
  from.setUTCDate(from.getUTCDate() - (settings.days - 1));
  endpoint.searchParams.set("from", from.toISOString().slice(0, 10));

  const response = await fetch(endpoint, {
    headers: {
      Accept: "application/json",
      "X-API-Key": settings.apiKey,
    },
  });

  if (!response.ok) {
    if (response.status === 401) throw new Error("The Adanos API key was rejected.");
    if (response.status === 429) throw new Error("Rate limit reached. Try again later.");
    const detail = await structuredErrorMessage(response);
    if (detail) throw new Error(detail);
    if (response.status === 403) throw new Error("This API key does not have access to the requested data.");
    throw new Error(`Adanos API request failed with status ${response.status}.`);
  }

  const payload = (await response.json()) as {
    data?: RawSentimentRecord[];
    results?: RawSentimentRecord[];
    stocks?: RawSentimentRecord[];
  };
  return (payload.stocks ?? payload.data ?? payload.results ?? [])
    .map((record) => normalizeRecord(record))
    .filter((record): record is CardRecord => Boolean(record));
}

function getSettings(): Promise<Settings> {
  settingsPromise ??= loadSettings();
  return settingsPromise;
}

function ensureTooltip(): HTMLElement {
  if (tooltip) return tooltip;
  tooltip = document.createElement("aside");
  tooltip.className = "adanos-ms-card adanos-ms-tooltip";
  tooltip.setAttribute("role", "status");
  document.documentElement.append(tooltip);
  return tooltip;
}

function moveTooltip(state: TooltipState): void {
  const card = ensureTooltip();
  const width = 360;
  const left = Math.min(window.scrollX + state.pointerX + TOOLTIP_OFFSET, window.scrollX + window.innerWidth - width - 12);
  const top = window.scrollY + state.pointerY + TOOLTIP_OFFSET;
  card.style.left = `${Math.max(12, left)}px`;
  card.style.top = `${Math.max(12, top)}px`;
}

function show(ticker: string, source: StockSource, companyName: string | null, body: HTMLElement[]): void {
  const card = ensureTooltip();
  card.classList.add("visible");
  card.replaceChildren(
    cardHead(ticker, companyName),
    sourceSwitcher(source, (next) => void loadSource(ticker, next)),
    ...body,
    footer(),
  );
}

function bodyText(text: string): HTMLElement {
  const body = document.createElement("p");
  body.className = "adanos-ms-body";
  body.textContent = text;
  return body;
}

function footer(): HTMLElement {
  const link = document.createElement("a");
  link.className = "adanos-ms-footer";
  link.href = "https://adanos.com";
  link.target = "_blank";
  link.rel = "noreferrer";
  link.textContent = "Powered by Adanos";
  return link;
}

function hideTooltip(): void {
  activeState = null;
  tooltip?.classList.remove("visible");
}

function hideTooltipOnOutsideClick(event: MouseEvent): void {
  const target = event.target;
  if (!(target instanceof Node)) return;
  if (tooltip?.contains(target)) return;
  if ((target as Element).closest?.(".adanos-ms-ticker")) return;
  hideTooltip();
}

function fetchTicker(settings: Settings, ticker: string): Promise<CardRecord | null> {
  const cacheKey = `${settings.source}:${settings.days}:${ticker}`;
  const cached = resultCache.get(cacheKey);
  if (cached) return cached;

  const request = compareSentiment(settings, ticker).then((results) => results[0] ?? null);

  resultCache.set(cacheKey, request);
  return request;
}

async function loadSource(ticker: string, source: StockSource): Promise<void> {
  const baseSettings = await getSettings();
  const settings = { ...baseSettings, source };

  if (activeState) activeState.source = source;

  if (!settings.apiKey) {
    show(ticker, source, null, [bodyText("Add your Adanos API key in the extension popup to see the sentiment of a ticker.")]);
    return;
  }

  show(ticker, source, null, [bodyText("Loading Adanos sentiment...")]);

  try {
    const record = await fetchTicker(settings, ticker);
    if (!activeState || activeState.ticker !== ticker || activeState.source !== source) return;
    if (!record) {
      show(ticker, source, null, [bodyText("No sentiment data found for this ticker.")]);
      return;
    }
    show(record.ticker, source, record.companyName, cardFigures(record, settings.days));
  } catch (error) {
    if (!activeState || activeState.ticker !== ticker || activeState.source !== source) return;
    show(ticker, source, null, [bodyText(error instanceof Error ? error.message : "Unable to load sentiment.")]);
  }
}

async function showTooltip(ticker: string, pointerX: number, pointerY: number): Promise<void> {
  const settings = await getSettings();
  activeState = { pointerX, pointerY, source: settings.source, ticker };
  moveTooltip(activeState);
  await loadSource(ticker, settings.source);
}

function wrapTextNode(textNode: Text, remaining: { count: number }): void {
  const text = textNode.nodeValue ?? "";
  const mentions = findTickerMentions(text, MAX_TICKERS_PER_TEXT_NODE);
  if (!mentions.length) return;

  const fragment = document.createDocumentFragment();
  let cursor = 0;

  for (const mention of mentions) {
    if (remaining.count <= 0) break;
    fragment.append(text.slice(cursor, mention.start));

    const tickerNode = document.createElement("span");
    tickerNode.className = "adanos-ms-ticker";
    tickerNode.dataset.ticker = mention.ticker;
    tickerNode.tabIndex = 0;
    tickerNode.title = `Click for ${mention.ticker} sentiment`;
    tickerNode.textContent = text.slice(mention.start, mention.end);
    tickerNode.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      void showTooltip(mention.ticker, event.clientX, event.clientY);
    });
    tickerNode.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      const rect = tickerNode.getBoundingClientRect();
      void showTooltip(mention.ticker, rect.left, rect.bottom);
    });
    fragment.append(tickerNode);

    cursor = mention.end;
    remaining.count -= 1;
    detectedTickerCount += 1;
  }

  fragment.append(text.slice(cursor));
  textNode.replaceWith(fragment);
}

function shouldSkipTextNode(textNode: Text): boolean {
  const parent = textNode.parentElement;
  if (!parent || parent.closest(SKIP_SELECTOR)) return true;
  const text = textNode.nodeValue ?? "";
  return text.trim().length < 2;
}

function scanPage(): void {
  if (!document.body || detectedTickerCount >= MAX_PAGE_TICKERS) return;

  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
    acceptNode: (node) => (shouldSkipTextNode(node as Text) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
  });
  const textNodes: Text[] = [];
  let current = walker.nextNode();
  while (current) {
    textNodes.push(current as Text);
    current = walker.nextNode();
  }

  const remaining = { count: MAX_PAGE_TICKERS - detectedTickerCount };
  for (const textNode of textNodes) {
    if (remaining.count <= 0) break;
    wrapTextNode(textNode, remaining);
  }
}

function scheduleScan(): void {
  if (scanTimer !== null) window.clearTimeout(scanTimer);
  scanTimer = window.setTimeout(() => {
    scanTimer = null;
    scanPage();
  }, 500);
}

scanPage();

if (document.body) {
  new MutationObserver((mutations) => {
    if (mutations.some((mutation) => mutation.addedNodes.length > 0)) scheduleScan();
  }).observe(document.body, { childList: true, subtree: true });
}

document.addEventListener("click", hideTooltipOnOutsideClick, true);
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") hideTooltip();
});
})();
