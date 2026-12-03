import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Only the "@/" alias from tsconfig.json, so tests in a DOM environment (e.g. the
// `// @vitest-environment happy-dom` hook tests) can resolve the app's imports.
// Everything else stays at Vitest's defaults.
export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL(".", import.meta.url)) },
  },
});
