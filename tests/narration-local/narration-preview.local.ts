import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';

// Real triggers in the running museum, against the private local preview.
const manifestPath = fileURLToPath(new URL('../../src/assets/audio/narration-local/narration-clips.json', import.meta.url));
const clips = JSON.parse(readFileSync(manifestPath, 'utf8')).clips as { id: string; caption: string; reviewFlag: { queue: string } | null }[];
const caption = (id: string) => clips.find((c) => c.id === id)!.caption;

test('narration preview: real triggers, captions, mute, interruption, replay and missing audio', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const audioRequests: string[] = [];
  page.on('request', (request) => { if (/narration-local\/[a-z0-9-]+\.wav$/.test(request.url())) audioRequests.push(request.url().split('/').pop()!); });
  await page.route('**/narration-local/arr-02.wav', (route) => route.fulfill({ status: 404, body: '' }));

  await page.goto('/?qa=1&narration=local', { waitUntil: 'commit' });
  await page.waitForFunction(() => Boolean(window.__museum));
  await page.waitForFunction((n) => window.__museum!.narration.lineCount === n, clips.length, { timeout: 60_000 });
  await page.evaluate(() => {
    const app = window.__museum!;
    app.setQuality('low');
    app.renderer.renderer.setPixelRatio(0.5);
    app.audio.start();
    app.audio.setVolumes(1, 0, 0, 1);
    app.start();
  });
  await page.waitForFunction(() => window.__museum!.audio.isRunning, null, { timeout: 30_000 });

  const outcome = (id: string) => page.waitForFunction(
    (lineId) => window.__museum!.narration.history.filter((h) => h.id === lineId).at(-1) ?? null, id, { timeout: 60_000 },
  ).then((handle) => handle.jsonValue());
  const subtitle = () => page.locator('.hud__subtitle').textContent();

  // 1. Arrival trigger (arr-01): entering does not wait for narration.
  const entered = await page.evaluate(() => {
    const started = performance.now();
    const ok = window.__museum!.enterArrival();
    return { ok, ms: performance.now() - started };
  });
  expect(entered.ok).toBe(true);
  expect(entered.ms).toBeLessThan(50);
  expect(await outcome('arr-01')).toMatchObject({ audio: 'played', captioned: true });
  expect(await subtitle()).toBe(caption('arr-01'));

  // 2. Control-room triggers: first visitor-menu (ctl-07) and passport (ctl-13) opening.
  await page.evaluate(() => window.__museum!.ui.visitorMenu.open());
  expect(await outcome('ctl-07')).toMatchObject({ audio: 'played', captioned: true });
  expect(await subtitle()).toBe(caption('ctl-07'));
  await page.evaluate(() => { const ui = window.__museum!.ui; ui.visitorMenu.close(); ui.passport.open(); });
  expect(await outcome('ctl-13')).toMatchObject({ audio: 'played' });
  await page.evaluate(() => { const ui = window.__museum!.ui; ui.passport.close(); ui.visitorMenu.open(); ui.visitorMenu.close(); });
  expect(await page.evaluate(() => window.__museum!.narration.history.filter((h) => h.id === 'ctl-07').length)).toBe(1); // once per visit

  // 3. Missing audio (404): caption stays, nothing throws.
  await page.evaluate(() => { void window.__museum!.narration.play('arr-02'); });
  expect(await outcome('arr-02')).toMatchObject({ audio: 'failed', captioned: true });
  expect(await subtitle()).toBe(caption('arr-02'));

  // 4. Interruption and replay.
  await page.evaluate(() => { const n = window.__museum!.narration; void n.play('arr-03'); void n.play('arr-04'); });
  expect(await outcome('arr-03')).toMatchObject({ audio: 'interrupted' });
  expect(await outcome('arr-04')).toMatchObject({ audio: 'played' });
  await page.evaluate(() => { void window.__museum!.narration.replay(); });
  await page.waitForFunction(() => window.__museum!.narration.history.filter((h) => h.id === 'arr-04').length === 2);

  // 5. Muted: caption only, no request for the clip.
  await page.evaluate(() => { window.__museum!.audio.setVolumes(0, 0, 0, 1); void window.__museum!.narration.play('arr-05'); });
  expect(await outcome('arr-05')).toMatchObject({ audio: 'muted', captioned: true });
  expect(audioRequests).not.toContain('arr-05.wav');

  // 6. A provisionally approved take that is still flagged for review plays, with its flag kept.
  const flagged = clips.find((c) => c.reviewFlag)!;
  await page.evaluate(() => window.__museum!.audio.setVolumes(1, 0, 0, 1));
  await page.evaluate((id) => { void window.__museum!.narration.play(id); }, flagged.id);
  expect(await outcome(flagged.id)).toMatchObject({ audio: 'played' });

  // The visitor can still move after all of it.
  const moved = await page.evaluate(async () => {
    const app = window.__museum!;
    const before = app.player.position.x;
    app.player.position.x += 1;
    await new Promise((r) => setTimeout(r, 300));
    return app.player.position.x - before;
  });
  expect(moved).toBeCloseTo(1, 1);
  expect(errors).toEqual([]);
  const summary = await page.evaluate(() => window.__museum!.narration.history.map((h) => `${h.id}:${h.audio}${h.durationSeconds ? `:${h.durationSeconds.toFixed(2)}s` : ''}`));
  console.log('NARRATION', JSON.stringify(summary), 'flagged', flagged.id, flagged.reviewFlag?.queue);
});
