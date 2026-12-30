import { defineConfig } from "@playwright/test";

import { ORIGIN as origin, PORT } from "./tests/e2e/helpers/accounts.ts";

const executablePath = process.env["PLAYWRIGHT_CHROMIUM_EXECUTABLE"];

export default defineConfig({
  forbidOnly: Boolean(process.env.CI),
  fullyParallel: false,
  globalSetup: "./tests/e2e/global-setup.ts",
  reporter: [["list"], ["html", { open: "never" }]],
  retries: process.env.CI ? 1 : 0,
  testDir: "./tests/e2e",
  use: {
    userAgent:
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36",
    baseURL: origin,
    extraHTTPHeaders: { origin },
    trace: "on-first-retry",
    ...(executablePath ? { launchOptions: { executablePath } } : {}),
  },
  webServer: {
    command: "bun --preload ./tests/e2e/helpers/offline-preview.ts ./build/index.js",
    env: {
      HOST: "127.0.0.1",
      PORT,
      ORIGIN: origin,
      BETTER_AUTH_SECRET: "vibekit-e2e-secret-0123456789abcdef",
      DATABASE_PATH: "e2e-data/e2e.db",
      UPLOAD_DIR: "e2e-data/uploads",
      CHUNK_TEMP_DIR: "e2e-data/chunks",
      PASSWORD_BREACH_CHECK: "off",
      GOOGLE_CLIENT_ID: "e2e-google-client-id",
      GOOGLE_CLIENT_SECRET: "e2e-google-client-secret",
      GITHUB_CLIENT_ID: "e2e-github-client-id",
      GITHUB_CLIENT_SECRET: "e2e-github-client-secret",
      PUBLIC_FIREBASE_CONFIG: JSON.stringify({ apiKey: "e2e", appId: "e2e", projectId: "e2e" }),
    },
    reuseExistingServer: false,
    timeout: 60_000,
    url: origin,
  },
  workers: 1,
});
