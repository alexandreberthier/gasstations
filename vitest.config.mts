import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: ["tests/unit/**/*.test.ts", "src/**/*.test.ts"],
    exclude: ["tests/e2e/**", "node_modules/**"],
    // setup.ts replaces global fetch with a throwing stub so tests can never hit
    // real external APIs; tests that need fetch stub it themselves.
    setupFiles: ["tests/unit/setup.ts"],
    unstubGlobals: true,
  },
});
