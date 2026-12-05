import { defineConfig, devices } from '@playwright/test';
import { fileURLToPath } from 'node:url';

// Local-only smoke of the PUBLISHED narration in a fresh production build
// (not the ?narration=local preview). Build first, on a quiet host only:
//   npm run build && npx playwright test --config tests/narration-published/playwright.config.ts
// No autoplay override: sound must come from real input, as for a visitor.
const repoRoot = fileURLToPath(new URL('../..', import.meta.url));

export default defineConfig({
  testDir: '.',
  testMatch: '*.local.ts',
  timeout: 240_000,
  workers: 1,
  reporter: 'list',
  outputDir: '../../test-results/narration-published',
  use: { baseURL: 'http://127.0.0.1:4184', viewport: { width: 1280, height: 720 } },
  projects: [{
    name: 'chromium',
    use: {
      ...devices['Desktop Chrome'],
      launchOptions: {
        ...(process.env.MUSEUM_BROWSER_EXECUTABLE ? { executablePath: process.env.MUSEUM_BROWSER_EXECUTABLE } : {}),
        args: ['--use-gl=angle', '--use-angle=swiftshader-webgl', '--enable-webgl'],
      },
    },
  }],
  webServer: {
    command: 'npx vite preview --host 127.0.0.1 --port 4184 --strictPort',
    cwd: repoRoot,
    url: 'http://127.0.0.1:4184',
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
