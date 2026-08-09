import { describe, expect, it, vi } from "vitest";

import { compareSentiment } from "../src/api";

function response(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
}

describe("Adanos API 1.49 errors", () => {
  const apiKey = ["test", "key"].join("-");

  it("shows structured compare limits", async () => {
    await expect(
      compareSentiment({
        apiKey,
        days: 7,
        fetchImpl: vi.fn(async () =>
          response(
            {
              detail: {
                error: "too_many_tickers",
                message: "Too many tickers.",
                max_items: 10,
              },
            },
            400,
          ),
        ) as unknown as typeof fetch,
        source: "reddit",
        tickers: ["AAPL"],
      }),
    ).rejects.toThrow("Too many tickers. (maximum: 10)");
  });

  it("shows the earliest available date", async () => {
    await expect(
      compareSentiment({
        apiKey,
        days: 365,
        fetchImpl: vi.fn(async () =>
          response(
            {
              detail: {
                error: "data_unavailable",
                message: "Requested period predates public data.",
                available_since: "2025-01-01",
              },
            },
            422,
          ),
        ) as unknown as typeof fetch,
        source: "news",
        tickers: ["AAPL"],
      }),
    ).rejects.toThrow("Requested period predates public data. (available since: 2025-01-01)");
  });
});
