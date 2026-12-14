import { defineConfig } from '@playwright/test';

/**
 * WorldsVault owner-review journey (development opt-in graybox). Not CI: it
 * walks the full route in real time in headed Google Chrome on the local GPU
 * (ANGLE Metal on macOS) at 1440x900, DPR 1, and writes screenshots, a video
 * and measurements to docs/evidence/worldsvault-20261213/.
 *
 *   npx playwright test -c playwright.worldsvault.config.ts
 *
 * The opt-in exists only in development, so this runs against `vite` (dev),
 * not a production preview; its frame timings are therefore dev-server
 * figures and are reported as such.
 */
const PORT = process.env.WV_PORT ?? '5190';
export default defineConfig({
  testDir: './tests/browser',
  testMatch: process.env.WV_MATCH ?? 'worldsvault.journey.ts',
  workers: 1,
  retries: 0,
  timeout: 90 * 60_000,
  reporter: 'list',
  outputDir: 'test-results/worldsvault',
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    channel: 'chrome',
    headless: false,
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
    launchOptions: {
      args: ['--force-device-scale-factor=1', '--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu-rasterization',
        '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows',
        // WV_UNCAPPED=1: frame-rate-unlimited timing runs, so rendering cost shows
        // above the 60 Hz vsync floor (comparison only; budgets use capped runs).
        ...(process.env.WV_UNCAPPED === '1' ? ['--disable-gpu-vsync', '--disable-frame-rate-limit'] : [])],
    },
  },
  webServer: {
    command: `npx vite --host 127.0.0.1 --port ${PORT} --strictPort`,
    url: `http://127.0.0.1:${PORT}`,
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
