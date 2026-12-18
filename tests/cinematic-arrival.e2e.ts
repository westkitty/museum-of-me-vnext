import { expect, test } from '@playwright/test';

/**
 * The welcome is a title over the live island, not a gate (2026-11-20): it has
 * no "Enter the museum" button. Admission is the ticket kiosk by the doors,
 * which also starts loading the galleries. See docs/ENTRANCE_ATRIUM_2026-11-20.md.
 */

test('visitor arrives under a non-modal welcome and can walk at once', async ({ page }) => {
  await page.goto('/', { waitUntil: 'commit' });
  const intro = page.getByRole('region', { name: 'Welcome to the Museum of Me' });
  await expect(intro).toBeVisible({ timeout: 30_000 });
  await expect(intro).toContainText('take a ticket at the kiosk');
  await expect(page.getByRole('button', { name: /^Enter the museum$/ })).toHaveCount(0);
  // Pause continuous rendering for deterministic state assertions on
  // software-WebGL CI runners.
  await page.evaluate(() => window.__museum?.stop());
  const state = await page.evaluate(() => ({
    frozen: window.__museum?.player.isFrozen ?? null,
    captured: window.__museum?.input.uiCaptured,
    ticket: window.__museum?.ticket ?? null,
  }));
  expect(state).toEqual({ frozen: false, captured: false, ticket: null });
  // Nothing behind the title is made inert.
  expect(await page.evaluate(() => ['museum-canvas', 'ui-root', 'a11y-root']
    .every((id) => document.getElementById(id)?.inert === false))).toBe(true);
});

test('desktop arrival never captures mouse implicitly; mouse-look remains a separate choice', async ({ page }) => {
  // Observe the native API call without replacing its behavior. Arrival must
  // not request capture; otherwise software-WebGL CI can stall input.
  await page.addInitScript(() => {
    const stats = window as typeof window & { __pointerRequests?: number };
    stats.__pointerRequests = 0;
    const native = HTMLCanvasElement.prototype.requestPointerLock;
    HTMLCanvasElement.prototype.requestPointerLock = function () {
      stats.__pointerRequests = (stats.__pointerRequests ?? 0) + 1;
      return native.call(this);
    };
  });
  await page.goto('/', { waitUntil: 'commit' });
  const intro = page.getByRole('region', { name: 'Welcome to the Museum of Me' });
  await expect(intro.getByText('Six wings. Thirty-five exhibits.', { exact: false })).toBeVisible({ timeout: 30_000 });
  await expect(intro.getByText('Walk with WASD or arrow keys', { exact: false })).toBeVisible();
  await expect(intro.getByText('Select Resume mouse look', { exact: false })).toBeVisible();
  await page.evaluate(() => window.__museum?.stop());
  await expect(page.getByRole('button', { name: 'Resume mouse look' })).toBeVisible();
  expect(await page.evaluate(() => ({
    coarse: window.matchMedia('(pointer: coarse)').matches,
    attempts: (window as typeof window & { __pointerRequests?: number }).__pointerRequests,
    locked: Boolean(document.pointerLockElement),
    captured: window.__museum?.input.uiCaptured,
  }))).toEqual({ coarse: false, attempts: 0, locked: false, captured: false });
  await page.keyboard.down('w');
  expect(await page.evaluate(() => window.__museum?.input.isDown('forward'))).toBe(true);
  await page.keyboard.up('w');
});

test('coarse-pointer arrival exposes touch instructions without mouse-only recovery chrome', async ({ browser }) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true,
  });
  try {
    const page = await context.newPage();
    await page.goto('/', { waitUntil: 'commit' });
    const intro = page.getByRole('region', { name: 'Welcome to the Museum of Me' });
    await expect(intro).toBeVisible({ timeout: 30_000 });
    await expect(intro.locator('.cinematic-arrival__orientation--touch')).toBeVisible();
    await page.evaluate(() => window.__museum?.stop());
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await expect(page.getByRole('button', { name: 'Museum', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Resume mouse look' })).toBeHidden();
    expect(await page.evaluate(() => document.pointerLockElement)).toBeNull();
  } finally {
    await context.close();
  }
});

test('QA route bypasses the visitor title', async ({ page }) => {
  await page.goto('/?qa=1');
  await expect(page.locator('.cinematic-arrival')).toHaveCount(0);
});

test('keyboard visitor can dismiss the welcome with Escape even with the score unavailable', async ({ page }) => {
  const key = 'museum-of-me:preferences:v2';
  await page.addInitScript((storageKey) => {
    localStorage.setItem(storageKey, JSON.stringify({ version: 4, masterVolume: 0.72, musicVolume: 0.6, fullscreen: false }));
  }, key);
  await page.goto('/', { waitUntil: 'commit' });
  const intro = page.getByRole('region', { name: 'Welcome to the Museum of Me' });
  await expect(intro).toBeVisible({ timeout: 30_000 });
  await page.evaluate(() => window.__museum?.stop());
  await expect(intro.getByRole('link', { name: 'Browse the collection' })).toBeVisible();
  // Intercept after boot so Vite can load the score's URL module.
  await page.route(/museum-score[\w.-]*[.]m4a(?:[?].*)?$/, (route) => route.abort());
  expect(await page.evaluate(() => window.__museum?.soundEntryState)).toBe('waiting');
  await page.keyboard.press('Escape');
  await expect(intro).toHaveCount(0);
  expect(await page.evaluate(() => ({
    entered: window.__museum?.arrivalEntered,
    captured: window.__museum?.input.uiCaptured,
    visitVolume: window.__museum?.preferences.masterVolume,
    savedVolume: JSON.parse(localStorage.getItem('museum-of-me:preferences:v2')!).masterVolume,
  }))).toEqual({ entered: true, captured: false, visitVolume: 0.72, savedVolume: 0.72 });
});


test('a clean visitor’s first click requests fullscreen and plays the score without changing admission', async ({ page }) => {
  await page.goto('/', { waitUntil: 'commit' });
  const intro = page.getByRole('region', { name: 'Welcome to the Museum of Me' });
  await expect(intro).toBeVisible({ timeout: 30_000 });
  await page.evaluate(() => window.__museum!.stop());
  await expect(intro.getByRole('button', { name: 'Start visit' })).toBeVisible();
  expect(await page.evaluate(() => ({
    fullscreen: Boolean(document.fullscreenElement),
    sound: window.__museum!.audio.getVolumes().master,
  }))).toEqual({ fullscreen: false, sound: 0.8 });
  await intro.getByRole('button', { name: 'Start visit' }).click();
  await expect.poll(() => page.evaluate(() => document.fullscreenElement?.tagName)).toBe('HTML');
  await expect.poll(() => page.evaluate(() => {
    const app = window.__museum!;
    app.variableUpdate(1 / 60); // run the real update without a continuous CI renderer
    return app.museumScore.isPlaying;
  }), { timeout: 30_000 }).toBe(true);
  // A "playing" flag alone can pass while no samples reach the music bus.
  const audible = await page.evaluate(async () => {
    const audio = window.__museum!.audio;
    const bus = audio.buses.music;
    const context = audio.context;
    if (!bus || !context || context.state !== 'running') return false;
    const meter = context.createAnalyser();
    bus.connect(meter);
    try {
      const samples = new Float32Array(meter.fftSize);
      for (let i = 0; i < 40; i++) {
        meter.getFloatTimeDomainData(samples);
        if (samples.some((sample) => Math.abs(sample) > 0.0001)) return true;
        await new Promise((resolve) => setTimeout(resolve, 125));
      }
      return false;
    } finally {
      bus.disconnect(meter);
    }
  });
  expect(audible).toBe(true);
  await expect.poll(() => page.evaluate(() => {
    const app = window.__museum!;
    app.variableUpdate(1 / 60);
    return app.arrivalEntered;
  }), { timeout: 30_000 }).toBe(true);
  await expect(intro).toHaveCount(0);
  expect(await page.evaluate(() => ({
    ticket: window.__museum!.ticket,
    lock: Boolean(document.pointerLockElement),
  }))).toEqual({ ticket: null, lock: false });
});

test('first click preserves an explicit silent, windowed preference', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('museum-of-me:preferences:v2',
    JSON.stringify({ version: 4, masterVolume: 0, musicVolume: 0.6, fullscreen: false })));
  await page.goto('/', { waitUntil: 'commit' });
  const start = page.getByRole('button', { name: 'Start visit' });
  await expect(start).toBeVisible({ timeout: 30_000 });
  await page.evaluate(() => window.__museum!.stop());
  await start.click();
  await expect(page.locator('.cinematic-arrival')).toHaveCount(0);
  expect(await page.evaluate(() => ({
    fullscreen: Boolean(document.fullscreenElement),
    volume: window.__museum!.audio.getVolumes().master,
    running: window.__museum!.audio.isRunning,
  }))).toEqual({ fullscreen: false, volume: 0, running: false });
});
