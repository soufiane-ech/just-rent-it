import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests run against an already running production build backed by the LOCAL dev
 * database seeded with `npm run db:seed:dev` (fictional data). See docs/TESTING.md.
 *
 *   E2E_BASE_URL  base URL of the running app (default http://localhost:3100). APP_URL of the
 *                 server must have the same origin so e-mailed links point back to it.
 *   E2E_MAIL_DIR  dev-mail outbox written by the server when JRI_ALLOW_DEV_MAIL=true
 *                 (default ./storage/dev-mail).
 */
const baseURL = process.env.E2E_BASE_URL ?? "http://localhost:3100";

export default defineConfig({
  testDir: "tests/e2e",
  globalSetup: "./tests/e2e/global-setup.ts",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [["list"]],
  use: {
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    timezoneId: "Africa/Casablanca",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } } },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
  ],
});
