import { expect, test, type Page } from '@playwright/test';
import {
  aimAt, enterFromAnchor, evidenceDir, interact, persistentPassportRaw, placeInMuseum, pose, walkTo,
} from './helpers/world-journey';
import { APPROACHES, expectAtPierStart, walkToEntrance } from './helpers/natural-approach';
import { keyboardVisitor } from './helpers/visitor';

/**
 * 100-17 one-second return catcher, unseeded: an ordinary fresh visitor
 * (no ?preview, so the Passport is the real persistent one; no API seeding,
 * no placement on the way in) walks from the arrival pier to Lagoon Depths,
 * completes it with keyboard input only, and returns. A read-only in-page
 * frame probe records the first exterior frame of the natural return so the
 * first second can be inspected: world, stamp, and the Ocean Procession
 * reward must already be present on that frame. Reload must keep the stamp
 * and the lasting change; a revisit must not award it again.
 */
const DIR = evidenceDir('w01-unseeded-return');
const REEFS = {
  turtle: { departure: [-7.5, 1.7, -2.5], landing: [-62, -50], env: [-72, 5.5, -54], musician: [-68, 5.8, -60], back: [-60, 5.5, -54] },
  ray: { departure: [7.5, 1.7, -2.5], landing: [62, -48], env: [72, 13.5, -52], musician: [68, 13.8, -58], back: [60, 13.5, -52] },
  whale: { departure: [0, 1.7, -8.5], landing: [0, -100], env: [-6, -8.5, -112], musician: [0, -8.2, -118], back: [6, -8.5, -104] },
} as const;
type Reef = keyof typeof REEFS;

async function useControl(page: Page, point: readonly [number, number, number], id: string): Promise<void> {
  await aimAt(page, point, id);
  await interact(page);
}

async function waitNear(page: Page, x: number, z: number, within: number, timeoutMs = 30_000): Promise<void> {
  await expect.poll(async () => {
    const p = await pose(page);
    return Math.hypot(p.x - x, p.z - z);
  }, { timeout: timeoutMs }).toBeLessThan(within);
}

async function visitReef(page: Page, reef: Reef): Promise<void> {
  const spec = REEFS[reef];
  await walkTo(page, spec.departure[0], spec.departure[2] + 3, { tolerance: 0.7, run: true });
  await useControl(page, spec.departure, `w01-depart-${reef}`);
  await waitNear(page, spec.landing[0], spec.landing[1], 3);
  await walkTo(page, spec.env[0] + (reef === 'ray' ? -2.5 : 2.5), spec.env[2], { tolerance: 0.7 });
  await useControl(page, spec.env, `w01-env-${reef}`);
  await walkTo(page, spec.musician[0], spec.musician[2] + 3, { tolerance: 0.7 });
  await useControl(page, spec.musician, `w01-musician-${reef}`);
  await walkTo(page, spec.back[0], spec.back[2] + (reef === 'whale' ? -3 : 3), { tolerance: 0.7 });
  await useControl(page, spec.back, `w01-return-${reef}`);
  await waitNear(page, 0, 0, 6);
}

async function bootOrdinary(page: Page, errors: string[]): Promise<void> {
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/?qa=1', { waitUntil: 'commit' });
  await page.waitForFunction(() => Boolean(window.__museum), undefined, { timeout: 90_000 });
  await page.evaluate(() => {
    const app = window.__museum!;
    app.dismissArrival();
    app.ui.hud.completeArrival();
  });
}

function oceanState(page: Page): Promise<{ present: boolean; visible: boolean }> {
  return page.evaluate(() => {
    const ocean = window.__museum!.exteriorWorld.root.getObjectByName('forge-w01-ocean-procession');
    return { present: Boolean(ocean), visible: Boolean(ocean?.visible) };
  });
}

test('100-17 unseeded: fresh visitor completes W01, first return second already shows Ocean Procession, reload keeps it, revisit does not re-award', async ({ page }) => {
  test.setTimeout(600_000);
  const errors: string[] = [];
  await bootOrdinary(page, errors);
  // Real-time walking needs a real frame rate: on software GL (SwiftShader,
  // ~0.4 fps measured 2026-12-20) the fixed-step simulation runs ~25x slow
  // motion and no honest journey fits. Skip loudly there; run on Metal/GPU.
  const fps = await page.evaluate(() => new Promise<number>((resolve) => {
    let frames = 0;
    const started = performance.now();
    const tick = () => {
      frames++;
      if (performance.now() - started < 3_000) requestAnimationFrame(tick);
      else resolve(frames / 3);
    };
    requestAnimationFrame(tick);
  }));
  test.skip(fps < 5, `software-GL frame rate ${fps.toFixed(2)} fps is too low for a real-time journey; run with MUSEUM_WORLDS_GL=metal`);

  // Fresh: nothing earned, nothing seeded, no reward mounted yet.
  expect(await page.evaluate(() => window.__museum!.passport.earnedCount)).toBe(0);
  expect(await persistentPassportRaw(page)).toBeNull();
  expect(await oceanState(page)).toEqual({ present: false, visible: false });
  await expectAtPierStart(page);

  const v = keyboardVisitor(page);
  await walkToEntrance(v, 'W01');
  await enterFromAnchor(page, /Lagoon Depths/i, 'W01');

  await visitReef(page, 'turtle');
  await visitReef(page, 'ray');
  await visitReef(page, 'whale');

  await walkTo(page, 0, -0.5, { tolerance: 0.8 });
  await useControl(page, [0, 1.65, -3.5], 'w01-cathedral-altar');
  await page.waitForTimeout(3_000);
  await walkTo(page, 0, -45, { tolerance: 1, run: true, timeoutMs: 90_000 });

  // Read-only frame probe for the natural return's first second.
  await page.evaluate(() => {
    const probe = { frames: [] as Array<Record<string, unknown>>, stop: false };
    (window as unknown as { __returnProbe: typeof probe }).__returnProbe = probe;
    const tick = () => {
      const app = window.__museum!;
      const ocean = app.exteriorWorld.root.getObjectByName('forge-w01-ocean-procession');
      probe.frames.push({
        t: performance.now(),
        world: String(app.activeWorld),
        stamp: app.passport.hasStamp('W01'),
        oceanVisible: Boolean(ocean?.visible),
      });
      if (!probe.stop && probe.frames.length < 600) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });

  await useControl(page, [0, 7.75, -48], 'w01-conductor-podium');
  await expect.poll(() => page.evaluate(() => window.__museum!.activeWorld), { timeout: 30_000 }).toBe('exterior');
  await page.screenshot({ path: `${DIR}/01-first-return-second.png` });
  const probe = await page.evaluate(() => {
    const p = (window as unknown as { __returnProbe: { frames: Array<Record<string, unknown>>; stop: boolean } }).__returnProbe;
    p.stop = true;
    return p.frames;
  });
  const firstExterior = probe.find((frame) => frame.world === 'exterior');
  expect(firstExterior, 'probe saw the natural return').toBeDefined();
  // On the very first exterior frame the stamp is earned and the lasting
  // change is already visible: no black/snap frame without the reward.
  expect(firstExterior!.stamp).toBe(true);
  expect(firstExterior!.oceanVisible).toBe(true);
  const firstSecond = probe.filter((frame) => Number(frame.t) - Number(firstExterior!.t) <= 1_000);
  expect(firstSecond.length).toBeGreaterThan(0);
  expect(firstSecond.every((frame) => frame.world === 'exterior' && frame.oceanVisible === true)).toBe(true);

  const returned = await pose(page);
  expect(Math.hypot(returned.x - 53.5, returned.z - 4)).toBeLessThan(2);
  expect(await page.evaluate(() => window.__museum!.passport.earnedCount)).toBe(1);
  const rawAfterEarn = await persistentPassportRaw(page);
  expect(rawAfterEarn).not.toBeNull();
  expect(await oceanState(page)).toEqual({ present: true, visible: true });

  // Reload: the same persistent Passport restores the stamp and the change.
  await page.reload({ waitUntil: 'commit' });
  await page.waitForFunction(() => Boolean(window.__museum), undefined, { timeout: 90_000 });
  await page.evaluate(() => {
    const app = window.__museum!;
    app.dismissArrival();
    app.ui.hud.completeArrival();
  });
  expect(await page.evaluate(() => window.__museum!.passport.hasStamp('W01'))).toBe(true);
  expect(await page.evaluate(() => window.__museum!.passport.earnedCount)).toBe(1);
  expect(await persistentPassportRaw(page)).toBe(rawAfterEarn);
  expect(await oceanState(page)).toEqual({ present: true, visible: true });
  await page.screenshot({ path: `${DIR}/02-after-reload.png` });

  // Phone layout keeps the visit usable with the earned change present.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${DIR}/03-phone-after-reload.png` });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  await page.setViewportSize({ width: 1280, height: 720 });

  // Revisit (labelled diagnostic placement for the approach only) and leave
  // without completing again: no second award, record byte-identical.
  await placeInMuseum(page, [53.5, -0.5, 4], -Math.PI / 2, -0.15);
  await aimAt(page, APPROACHES.W01.aim, APPROACHES.W01.anchorId);
  await enterFromAnchor(page, APPROACHES.W01.title, 'W01');
  await page.getByRole('button', { name: 'Back to Museum' }).click();
  await expect.poll(() => page.evaluate(() => window.__museum!.activeWorld), { timeout: 30_000 }).toBe('exterior');
  expect(await page.evaluate(() => window.__museum!.passport.earnedCount)).toBe(1);
  expect(await persistentPassportRaw(page)).toBe(rawAfterEarn);
  expect(await oceanState(page)).toEqual({ present: true, visible: true });

  expect(errors).toEqual([]);
});
