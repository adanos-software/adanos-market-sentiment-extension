// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";

import { cardFigures, type CardRecord } from "../src/card";

const RECORD: CardRecord = {
  bearishPct: 19,
  bullishPct: 26,
  buzzScore: 81.8,
  companyName: "NVIDIA",
  mentions: 3573,
  ticker: "NVDA",
  trend: "rising",
  trendHistory: [83.1, 83.5, 81, 83.8, 81.6, 80, 76.7],
};

function text(record: CardRecord): string {
  return cardFigures(record, 7).map((part) => part.textContent).join(" ");
}

describe("sentiment card", () => {
  it("shows the figures of the record", () => {
    for (const value of ["81.8", "3,573", "19%", "26%", "Today 76.7"]) expect(text(RECORD)).toContain(value);
  });

  it("draws no history when the API sends none", () => {
    const parts = cardFigures({ ...RECORD, trendHistory: [] }, 7);

    expect(parts.some((part) => part.querySelector(".adanos-ms-line"))).toBe(false);
    expect(text({ ...RECORD, trendHistory: [] })).not.toContain("Buzz per day");
  });

  it("shows a dash for a missing value", () => {
    expect(text({ ...RECORD, bearishPct: null, bullishPct: null, buzzScore: null, mentions: null })).toMatch(/-.*-/s);
  });
});

describe("popup", () => {
  beforeEach(() => {
    vi.resetModules();
    document.body.innerHTML = '<main id="app"></main>';
    const store: Record<string, unknown> = {
      "adanos.marketSentiment.settings": { apiKey: "sk_live_test", days: 7, source: "reddit", watchlist: ["NVDA"] },
    };
    vi.stubGlobal("chrome", {
      storage: { local: { get: async () => store, remove: async () => {}, set: async (items: object) => void Object.assign(store, items) } },
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: URL | string) => {
        const mentions = String(input).includes("/news/") ? 1371 : 3573;
        const tickers = new URL(String(input)).searchParams.get("tickers")!.split(",");
        return new Response(JSON.stringify({ stocks: tickers.map((ticker) => ({ buzz_score: 80, mentions, ticker })) }));
      }),
    );
  });

  const button = (label: string) => [...document.querySelectorAll("button")].find((node) => node.textContent === label)!;
  const check = async (tickers: string) => {
    await import("../src/popup");
    await vi.waitFor(() => expect(button("Check")).toBeTruthy());
    document.querySelector<HTMLInputElement>("input[type=text]")!.value = tickers;
    document.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
  };

  it("loads the figures again when the source changes", async () => {
    await check("NVDA");
    await vi.waitFor(() => expect(document.body.textContent).toContain("3,573"));

    button("News").click();

    await vi.waitFor(() => expect(document.body.textContent).toContain("1,371"));
    expect(document.body.textContent).not.toContain("3,573");
  });

  it("lists several stocks and opens the card of the row that is clicked", async () => {
    await check("NVDA, TSLA");
    await vi.waitFor(() => expect(document.querySelectorAll("button.board-row")).toHaveLength(2));
    expect(document.querySelector(".adanos-ms-card")).toBeNull();

    document.querySelectorAll<HTMLButtonElement>("button.board-row")[1].click();

    expect(document.querySelectorAll(".adanos-ms-card")).toHaveLength(1);
    expect(document.querySelectorAll("button.board-row")[1].getAttribute("aria-expanded")).toBe("true");
  });
});
