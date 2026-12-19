// Smoke tests for the facility pricer. They serve the repository folder locally and never reach the database.
const { defineConfig } = require("@playwright/test");
module.exports = defineConfig({
  testDir: ".",
  testMatch: /.*\.spec\.js$/,
  timeout: 60000,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  // the browser runs with a UTF-8 locale so Arabic download file names are kept as they are
  use: { baseURL: "http://127.0.0.1:8765", serviceWorkers: "block", locale: "ar", launchOptions: { env: { ...process.env, LANG: "C.UTF-8", LC_ALL: "C.UTF-8" } } },
  webServer: { command: "python3 -m http.server 8765 --bind 127.0.0.1 --directory ..", url: "http://127.0.0.1:8765/index.html", reuseExistingServer: !process.env.CI, timeout: 30000 }
});
