import { expect, test } from '@playwright/test';
import { enterMuseumInterior, installWorldsVaultDriver, standBeforeNeDoor } from './helpers/worldsvault-page';

/**
 * WorldsVault development opt-in smoke (fast; runs in the ordinary browser
 * suite). Default sessions have no WorldsVault at all and a solid NE face;
 * `?worldsvault=1` (development only) builds it lazily at the Rotunda and the
 * concealed seam carries a visitor across and back.
 */
test.setTimeout(240_000);

test('opt-out session: ?worldsvault=0 has no WorldsVault, solid NE face', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?qa=1&worldsvault=0', { waitUntil: 'commit' });
  await enterMuseumInterior(page);
  const state = await page.evaluate(async () => {
    const app = window.__museum!;
    const d = Math.SQRT1_2;
    app.player.teleport([d * 12, 0, -d * 12], Math.atan2(-d, d));
    app.input.touchMoveY = -1;
    await new Promise((r) => setTimeout(r, 2500));
    app.input.touchMoveY = 0;
    const p = app.player.position;
    return { enabled: app.worldsVaultEnabled, context: app.worldsVault === null, along: (p.x - p.z) * d, y: p.y, zone: app.currentZone };
  });
  expect(state.enabled).toBe(false);
  expect(state.context).toBe(true);
  expect(state.along).toBeLessThan(15.5);
  expect(state.y).toBeCloseTo(0, 2);
  expect(state.zone).toBe('rotunda');
  expect(errors).toEqual([]);
});

test('opt-in session: lazy build, open doorway, seam there and back', async ({ page }) => {
  // Software-rendered CI frames are slow and the build is frame-paced in the background.
  test.setTimeout(720_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?qa=1&worldsvault=1', { waitUntil: 'commit' });
  await enterMuseumInterior(page);
  await standBeforeNeDoor(page, 9, 480_000);
  await installWorldsVaultDriver(page);
  const r = await page.evaluate(async () => {
    const app = window.__museum!;
    const wv = (window as unknown as { __wv: { route: { seamS: number }; sampleAt(s: number): { x: number; y: number; z: number; dirX: number; dirZ: number }; walk(s: number): Promise<{ reached: boolean }> } }).__wv;
    // Walk through the doorway and down the entry steps.
    const entry = await wv.walk(24);
    const zoneAfterEntry = app.currentZone;
    // Jump ahead (test-only) to just before the seam, then walk across and back.
    const p = wv.sampleAt(wv.route.seamS - 4);
    app.player.teleport([p.x, p.y, p.z]);
    await new Promise((res) => setTimeout(res, 300));
    const over = await wv.walk(wv.route.seamS + 6);
    const inB = app.player.position.x > 1000;
    const back = await wv.walk(wv.route.seamS - 6);
    const t = app.worldsVault!.telemetry();
    return { entry: entry.reached, zoneAfterEntry, over: over.reached, inB, back: back.reached, xAfter: app.player.position.x, t };
  });
  expect(r.entry).toBe(true);
  expect(r.zoneAfterEntry).toBe('worldsvault');
  expect(r.over && r.inB && r.back).toBe(true);
  expect(r.xAfter).toBeLessThan(1000);
  expect(r.t.seamCrossings.forward).toBeGreaterThanOrEqual(1);
  expect(r.t.seamCrossings.back).toBeGreaterThanOrEqual(1);
  expect(r.t.recoveries).toBe(0);
  expect(errors).toEqual([]);
});
