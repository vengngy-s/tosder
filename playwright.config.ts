import { defineConfig, devices } from "@playwright/test";

/** Runs the exported site at /tosder, as GitHub Pages does, against the test copy of the backend. */
export default defineConfig({
  testDir: "tests/browser",
  timeout: 90_000,
  expect: { timeout: 20_000 },
  workers: 1,
  use: { baseURL: "http://localhost:3000/tosder/", screenshot: "only-on-failure" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], launchOptions: { args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] } } },
    { name: "iphone", use: { ...devices["iPhone 15"] } },
  ],
  webServer: { command: "mkdir -p .site && rm -rf .site/tosder && cp -r out .site/tosder && python3 -m http.server 3000 -d .site", url: "http://localhost:3000/tosder/", stderr: "ignore" },
});
