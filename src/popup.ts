import "./styles.css";

import { compareSentiment, type SentimentRecord } from "./api";
import { PRODUCT_NAME } from "./branding";
import { cardFigures, cardHead, moodBar, number, sourceSwitcher, trendArrow } from "./card";
import { el } from "./dom";
import type { StockSource } from "./sources";
import { clearContextTicker, loadContextTicker, loadSettings, saveSettings, type Settings } from "./storage";
import { MAX_COMPARE_TICKERS, parseTickerList } from "./tickers";

type State = {
  error: string | null;
  pageScanMessage: string | null;
  loading: boolean;
  open: string | null;
  results: SentimentRecord[];
  settings: Settings;
  tickerInput: string;
};

const app = document.querySelector<HTMLElement>("#app");

function sources(state: State, render: (next: State) => void): HTMLElement {
  const tray = sourceSwitcher(state.settings.source, (source) => void pickSource(state, render, source));
  tray.classList.add("popup-sources");
  return tray;
}

let lastCheck = 0;

async function check(state: State, render: (next: State) => void, tickers: string[]): Promise<void> {
  const current = ++lastCheck;
  render({ ...state, error: null, loading: true, results: [] });
  try {
    const { apiKey, days, source } = state.settings;
    const results = await compareSentiment({ apiKey, days, source, tickers });
    const settings = { ...state.settings, watchlist: tickers };
    await saveSettings(settings);
    if (current === lastCheck) render({ ...state, error: null, loading: false, open: null, results, settings });
  } catch (error) {
    if (current !== lastCheck) return;
    render({ ...state, error: error instanceof Error ? error.message : "Unknown error", loading: false, results: [] });
  }
}

/** The figures on screen belong to the old source, so a switch loads them again. */
async function pickSource(state: State, render: (next: State) => void, source: StockSource): Promise<void> {
  const next = { ...state, settings: { ...state.settings, source } };
  await saveSettings(next.settings);
  if (state.results.length || state.loading) await check(next, render, parseTickerList(state.tickerInput));
  else render({ ...next, error: null });
}

function resultCard(record: SentimentRecord, state: State, head = true): HTMLElement {
  return el("section", { class: "adanos-ms-card" }, [
    ...(head ? [cardHead(record.ticker, record.companyName, state.settings.source)] : []),
    ...cardFigures(record, state.settings.days),
  ]);
}

/** One stock shows its card. Several stocks show one row each, and a click opens the card of a row. */
function results(state: State, render: (next: State) => void): HTMLElement {
  if (state.results.length <= 1) {
    return el("div", {}, state.results.map((record) => resultCard(record, state)));
  }

  const head = el("div", { class: "board-row head" }, [
    el("span", {}, ["Ticker"]),
    el("span", {}, ["Buzz"]),
    el("span", { class: "num" }, ["Mentions"]),
    el("span", {}, ["Sentiment"]),
  ]);
  const rows = state.results.flatMap((record) => {
    const open = state.open === record.ticker;
    const buzz = el("span", { class: "board-buzz" }, [number(record.buzzScore, 1)]);
    buzz.append(trendArrow(record.trend));
    const row = el("button", { "aria-expanded": String(open), class: "board-row", type: "button" }, [
      el("strong", {}, [record.ticker]),
      buzz,
      el("span", { class: "num" }, [number(record.mentions)]),
      moodBar(record),
    ]);
    row.addEventListener("click", () => render({ ...state, open: open ? null : record.ticker }));
    return open ? [row, el("div", { class: "board-detail" }, [resultCard(record, state, false)])] : [row];
  });
  return el("section", { class: "board" }, [head, ...rows]);
}

function footer(): HTMLElement {
  return el("footer", { class: "footer" }, [
    el("a", { href: "https://adanos.com", target: "_blank", rel: "noreferrer" }, ["adanos.com"]),
    el("a", { href: "https://api.adanos.org/docs/", target: "_blank", rel: "noreferrer" }, ["API docs"]),
  ]);
}

async function enablePageDetection(): Promise<string> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) return "Open a webpage tab before enabling ticker detection.";
  if (!tab.url || !/^https?:\/\//.test(tab.url)) return "Ticker detection can only be enabled on regular web pages.";
  if (tab.url.startsWith("https://adanos.com/") || tab.url.startsWith("https://api.adanos.org/")) {
    return "Ticker detection is disabled on Adanos pages.";
  }

  await chrome.scripting.insertCSS({ files: ["content.css"], target: { tabId: tab.id } });
  await chrome.scripting.executeScript({ files: ["content.js"], target: { tabId: tab.id } });
  return "Ticker detection enabled on this tab. Click a detected ticker to open sentiment.";
}

function pageDetectionCard(state: State, render: (next: State) => void): HTMLElement {
  const button = el("button", { class: "button secondary full-width", type: "button" }, ["Enable ticker detection on this page"]);
  button.addEventListener("click", async () => {
    try {
      render({ ...state, pageScanMessage: await enablePageDetection() });
    } catch {
      render({ ...state, pageScanMessage: "Chrome could not enable ticker detection on this page." });
    }
  });

  return el("section", { class: "box stack" }, [
    el("h2", {}, ["Tickers on this page"]),
    el("p", { class: "muted" }, ["Runs only after this click. The page is scanned in your browser and its text is never sent."]),
    button,
    state.pageScanMessage ? el("div", { class: "notice" }, [state.pageScanMessage]) : el("div", { class: "hidden" }),
  ]);
}

function render(state: State): void {
  if (!app) return;

  app.replaceChildren(
    el("div", { class: "shell" }, [
      el("header", { class: "brand" }, [
        el("img", { alt: PRODUCT_NAME, class: "brand-logo", height: "28", src: "images/adanos-logo.svg", width: "98" }),
        el("a", { href: "options.html", target: "_blank" }, ["Settings"]),
      ]),
      state.settings.apiKey
        ? el("div", { class: "hidden" })
        : el("section", { class: "box stack" }, [
            el("h2", {}, ["Add your Adanos API key"]),
            el("p", { class: "muted" }, ["Your key stays in Chrome storage and is only sent to api.adanos.org for sentiment requests."]),
            apiKeyForm(state, render),
          ]),
      sources(state, render),
      searchForm(state, render),
      state.error ? el("div", { class: "alert", role: "alert" }, [state.error]) : el("div", { class: "hidden" }),
      state.loading ? el("p", { class: "muted", role: "status" }, ["Loading Adanos sentiment..."]) : el("div", { class: "hidden" }),
      results(state, render),
      pageDetectionCard(state, render),
      footer(),
    ]),
  );
}

function apiKeyForm(state: State, render: (next: State) => void): HTMLElement {
  const input = el("input", {
    autocomplete: "off",
    class: "input",
    placeholder: "sk_live_...",
    type: "password",
    value: state.settings.apiKey,
  });
  const button = el("button", { class: "button", type: "button" }, ["Save"]);
  button.addEventListener("click", async () => {
    const settings = { ...state.settings, apiKey: input.value.trim(), onboardingComplete: true };
    await saveSettings(settings);
    render({ ...state, settings });
  });
  return el("div", { class: "form-row" }, [input, button]);
}

function searchForm(state: State, render: (next: State) => void): HTMLElement {
  const input = el("input", {
    "aria-label": "Stock tickers",
    class: "input",
    placeholder: `NVDA, TSLA, AAPL (max ${MAX_COMPARE_TICKERS})`,
    type: "text",
    value: state.tickerInput,
  });
  const button = el("button", { class: "button", type: "submit" }, [state.loading ? "Checking" : "Check"]);
  const form = el("form", { class: "form-row" }, [input, button]);

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const tickers = parseTickerList(input.value);
    const tickerInput = tickers.join(", ");

    if (!state.settings.apiKey) {
      render({ ...state, error: "Add your Adanos API key before checking sentiment.", tickerInput });
      return;
    }

    if (!tickers.length) {
      render({ ...state, error: "Enter at least one valid stock ticker.", tickerInput });
      return;
    }

    await check({ ...state, tickerInput }, render, tickers);
  });

  return form;
}

async function boot(): Promise<void> {
  const settings = await loadSettings();
  const contextTicker = await loadContextTicker();
  if (contextTicker) await clearContextTicker();

  const tickerInput = contextTicker ?? settings.watchlist.join(", ");
  const state: State = {
    error: null,
    pageScanMessage: null,
    loading: false,
    open: null,
    results: [],
    settings,
    tickerInput,
  };

  render(state);
}

void boot();
