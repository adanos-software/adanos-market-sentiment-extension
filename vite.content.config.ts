import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

// Chrome runs a content script as a classic script, so it must be one file without imports.
export default defineConfig({
  build: {
    copyPublicDir: false,
    emptyOutDir: false,
    lib: {
      entry: fileURLToPath(new URL("src/content.ts", import.meta.url)),
      fileName: () => "content.js",
      formats: ["iife"],
      name: "adanosMarketSentiment",
    },
  },
});
