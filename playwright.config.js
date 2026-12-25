import { defineConfig, devices } from "@playwright/test";

const narrow = { width: 360, height: 740 };

export default defineConfig({
  testDir: "e2e",
  forbidOnly: !!process.env.CI,
  use: { baseURL: "http://localhost:8123", locale: "en-US" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "narrow", use: { ...devices["Desktop Chrome"], viewport: narrow } },
    { name: "firefox", use: { ...devices["Desktop Firefox"], viewport: narrow } },
    { name: "webkit", use: { ...devices["Desktop Safari"], viewport: narrow } },
  ],
  webServer: { command: "node e2e/server.js", url: "http://localhost:8123", reuseExistingServer: !process.env.CI },
});
