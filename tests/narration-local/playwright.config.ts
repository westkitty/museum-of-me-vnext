import { defineConfig, devices } from '@playwright/test';
import { fileURLToPath } from 'node:url';

// Local-only narration preview smoke. It needs the private, git-ignored
// src/assets/audio/narration-local/ (filled by npm run import:narration), so
// it is not part of the ordinary e2e suite or CI. Run it only on a quiet host:
//   npx playwright test --config tests/narration-local/playwright.config.ts
const repoRoot = fileURLToPath(new URL('../..', import.meta.url));

export default defineConfig({
  testDir: '.',
  testMatch: '*.local.ts',
  timeout: 240_000,
  workers: 1,
  reporter: 'list',
  outputDir: '../../test-results/narration-local',
  use: { baseURL: 'http://127.0.0.1:4183', viewport: { width: 1280, height: 720 } },
  projects: [{
    name: 'chromium',
    use: {
      ...devices['Desktop Chrome'],
      launchOptions: {
        ...(process.env.MUSEUM_BROWSER_EXECUTABLE ? { executablePath: process.env.MUSEUM_BROWSER_EXECUTABLE } : {}),
        args: ['--use-gl=angle', '--use-angle=swiftshader-webgl', '--enable-webgl', '--autoplay-policy=no-user-gesture-required'],
      },
    },
  }],
  webServer: {
    command: 'npm run dev -- --host 127.0.0.1 --port 4183 --strictPort',
    cwd: repoRoot,
    url: 'http://127.0.0.1:4183',
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
