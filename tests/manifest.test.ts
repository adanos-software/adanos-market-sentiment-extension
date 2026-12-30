import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

import { DEFAULT_SOURCE, STOCK_SOURCES } from "../src/sources";

describe("Chrome Web Store scope", () => {
  it("keeps extension permissions narrow", () => {
    const manifest = JSON.parse(readFileSync(resolve("public/manifest.json"), "utf8")) as {
      content_scripts: Array<{
        css: string[];
        exclude_matches: string[];
        js: string[];
        matches: string[];
        run_at: string;
      }> | undefined;
      host_permissions: string[];
      name: string;
      permissions: string[];
      short_name: string;
      version: string;
    };

    expect(manifest.name).toBe("Adanos Market Sentiment");
    expect(manifest.short_name).toBe("Adanos MS");
    expect(manifest.version).toBe("1.1.0");
    expect(manifest.permissions).toEqual(["storage", "contextMenus", "activeTab", "scripting"]);
    expect(manifest.host_permissions).toEqual(["https://api.adanos.org/*"]);
    expect(manifest.content_scripts).toBeUndefined();
  });

  it("injects page ticker detection only after explicit user action", () => {
    const popupScript = readFileSync(resolve("src/popup.ts"), "utf8");

    expect(popupScript).toContain('["content.css"]');
    expect(popupScript).toContain('["content.js"]');
    expect(popupScript).toContain("chrome.scripting.insertCSS");
    expect(popupScript).toContain("chrome.scripting.executeScript");
    expect(popupScript).toContain("Enable ticker detection on this page");
  });

  it("uses Reddit, X, News as the source order", () => {
    expect(DEFAULT_SOURCE).toBe("reddit");
    expect(Object.keys(STOCK_SOURCES)).toEqual(["reddit", "x", "news"]);
    expect(Object.values(STOCK_SOURCES).map((source) => source.path)).toEqual([
      "reddit/stocks/v1",
      "x/stocks/v1",
      "news/stocks/v1",
    ]);
  });

  it("ships no prediction-market source or mention, which the Chrome Web Store rejects", () => {
    const shipped = [
      ...["src", "public"].flatMap((dir) =>
        readdirSync(resolve(dir), { recursive: true, encoding: "utf8" }).map((file) => `${dir}/${file}`),
      ),
      "popup.html",
      "options.html",
      "store/build.mjs",
      "store/demo/article.html",
      "store/demo/values.json",
    ].filter((file) => /\.(ts|mjs|css|json|html)$/.test(file));

    for (const file of shipped) {
      expect(readFileSync(resolve(file), "utf8"), file).not.toMatch(/polymarket|prediction.market|gambl/i);
    }
  });

  it("builds the content script as one file without imports, as Chrome needs it", () => {
    const config = readFileSync(resolve("vite.content.config.ts"), "utf8");

    expect(config).toContain('formats: ["iife"]');
    expect(readFileSync(resolve("vite.config.ts"), "utf8")).not.toContain("content.ts");
    expect(readFileSync(resolve("package.json"), "utf8")).toContain("vite build --config vite.content.config.ts");
  });

  it("draws the icon from the Adanos mark", () => {
    expect(readFileSync(resolve("assets/icon.svg"), "utf8")).toContain('href="adanos-mark.svg"');
  });
});
