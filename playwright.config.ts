import { defineConfig, devices } from "@playwright/test";

const PORT = 3100;
const baseURL = `http://localhost:${PORT}`;

// Software WebGL so the MapLibre map renders in headless Chromium.
const chromiumArgs = { args: ["--enable-unsafe-swiftshader"] };

// External APIs are never called from E2E tests: specs intercept /api/* in the
// browser and answer with fixture data (see tests/e2e/).
export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL,
    locale: "de-AT",
    timezoneId: "Europe/Vienna",
    trace: "on-first-retry",
  },
  projects: [
    { name: "mobile", use: { ...devices["Pixel 7"], launchOptions: chromiumArgs } },
    // WebKit = Safari's engine; many users in Austria are on iPhones.
    { name: "iphone", use: { ...devices["iPhone 15"] } },
    { name: "desktop", use: { ...devices["Desktop Chrome"], launchOptions: chromiumArgs } },
  ],
  webServer: {
    // Production build in CI, dev server locally for faster iteration.
    command: process.env.CI
      ? `pnpm build && pnpm start --port ${PORT}`
      : `pnpm dev --port ${PORT}`,
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
});
