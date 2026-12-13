import { expect, test, type Page, type BrowserContext } from '@playwright/test';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { enterMuseumInterior, installWorldsVaultDriver, sceneScreenshot, standBeforeNeDoor } from './helpers/worldsvault-page';

/**
 * WorldsVault owner journey on the local machine's real GPU (see
 * playwright.worldsvault.config.ts). Measures walk/sprint times both ways,
 * frame timings, builds/releases over ten entry/exit trips with heap and DOM
 * after GC, failed-load recovery, disabled behaviour and reload safety, and
 * captures the review screenshots and a walkthrough video.
 */

// WV_OUT keeps later runs from overwriting the Phase 1 graybox evidence.
const OUT = process.env.WV_OUT ?? 'docs/evidence/worldsvault-20261213';
const SHOTS = `${OUT}/screens`;
const results: Record<string, unknown> = { startedAt: new Date().toISOString() };
/** Written after every phase, so a late failure never loses earlier measurements. */
function save(): void {
  mkdirSync(OUT, { recursive: true });
  writeFileSync(`${OUT}/journey-results.json`, JSON.stringify(results, null, 2));
}

interface WV {
  route: { length: number; seamS: number; causewayLength: number; offset: number[]; portalY: number };
  progress(): number;
  sampleAt(s: number): { x: number; y: number; z: number; dirX: number; dirZ: number };
  walk(s: number): Promise<{ seconds: number; reached: boolean }>;
}

const stats = (d: number[]) => {
  const s = [...d].sort((a, b) => a - b);
  const q = (p: number) => s[Math.min(s.length - 1, Math.floor(p * s.length))];
  const total = d.reduce((a, b) => a + b, 0);
  return { frames: d.length, fps: +(1000 * d.length / Math.max(1, total)).toFixed(1), p50: +q(0.5).toFixed(2), p95: +q(0.95).toFixed(2), p99: +q(0.99).toFixed(2), max: +s[s.length - 1].toFixed(2), over33ms: d.filter((x) => x > 33.4).length, over50ms: d.filter((x) => x > 50).length };
};

/** rAF frame intervals while `during` (an async in-page function body) runs, or for `ms`. */
async function frames(page: Page, opts: { ms?: number; during?: string }) {
  const r = await page.evaluate(async ({ ms, during }) => {
    const deltas: number[] = []; let last = 0; let stop = false;
    const tick = (t: number) => { if (last) deltas.push(t - last); last = t; if (!stop) requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
    let value: unknown = null;
    if (during) value = await (new Function('return (async () => {' + during + '})()'))();
    if (ms) await new Promise((res) => setTimeout(res, ms));
    stop = true;
    return { deltas, value };
  }, { ms: opts.ms ?? 0, during: opts.during ?? '' });
  return { frames: stats(r.deltas), value: r.value };
}

async function mem(page: Page, gc = true) {
  const cdp = await page.context().newCDPSession(page);
  if (gc) { await cdp.send('HeapProfiler.enable'); await cdp.send('HeapProfiler.collectGarbage'); await cdp.send('HeapProfiler.collectGarbage'); }
  await cdp.send('Performance.enable');
  const m = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((x) => [x.name, x.value]));
  const info = await page.evaluate(() => {
    const app = window.__museum!;
    const r = app.renderer.renderer.info;
    const wv = app.worldsVault;
    const col = app.interiorWorld?.collision;
    return { geometries: r.memory.geometries, textures: r.memory.textures, programs: r.programs?.length ?? null, calls: r.render.calls, triangles: r.render.triangles,
      interiorColliders: col?.ownSize ?? null, overlayAttached: col?.hasOverlay ?? null, vaultState: wv?.currentState ?? null,
      interiorChildren: app.interiorWorld?.root.children.length ?? null,
      interactionControls: (app.interaction as unknown as { controls: Map<unknown, unknown> }).controls.size };
  });
  await cdp.detach();
  return { jsHeapUsedMB: +(m.JSHeapUsedSize / 1048576).toFixed(2), domNodes: m.Nodes, jsEventListeners: m.JSEventListeners, ...info };
}

async function gpu(page: Page) {
  return page.evaluate(() => { const c = document.createElement('canvas').getContext('webgl2')!; const e = c.getExtension('WEBGL_debug_renderer_info');
    return { renderer: e ? c.getParameter(e.UNMASKED_RENDERER_WEBGL) : c.getParameter(c.RENDERER), vendor: e ? c.getParameter(e.UNMASKED_VENDOR_WEBGL) : null, dpr: devicePixelRatio, ua: navigator.userAgent,
      canvas: [window.__museum!.renderer.canvas.width, window.__museum!.renderer.canvas.height], pixelRatio: window.__museum!.renderer.renderer.getPixelRatio() }; });
}

const wvJs = 'const wv = window.__wv; const app = window.__museum;';

async function faceRoute(page: Page, s: number, back = false, pitch = 0) {
  await page.evaluate(({ s, back, pitch }) => {
    const wv = (window as unknown as { __wv: WV }).__wv;
    const p = wv.sampleAt(Math.min(s, wv.route.length));
    const dx = back ? -p.dirX : p.dirX; const dz = back ? -p.dirZ : p.dirZ;
    const app = window.__museum!;
    app.player.yaw = Math.atan2(-dx, -dz);
    app.player.pitch = pitch;
  }, { s, back, pitch });
}

async function shot(page: Page, name: string) {
  await page.waitForTimeout(1500);
  await sceneScreenshot(page, `${SHOTS}/${name}.png`);
  const pose = await page.evaluate(() => { const a = window.__museum!; const p = a.player.position; return { x: +p.x.toFixed(2), y: +p.y.toFixed(2), z: +p.z.toFixed(2), yaw: +a.player.yaw.toFixed(3), pitch: +a.player.pitch.toFixed(3), zone: a.currentZone, s: +((window as unknown as { __wv: WV }).__wv.progress()).toFixed(1) }; });
  (results.screenshots as Record<string, unknown>)[name] = pose;
}

async function walk(page: Page, s: number, run = false) {
  if (run) await page.keyboard.down('ShiftLeft');
  const r = await page.evaluate((s) => (window as unknown as { __wv: WV }).__wv.walk(s), s);
  if (run) await page.keyboard.up('ShiftLeft');
  await page.waitForTimeout(400);
  return r;
}

async function openSession(context: BrowserContext, query: string): Promise<Page> {
  const page = await context.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  (page as unknown as { __errors: string[] }).__errors = errors;
  await page.goto(`/?${query}`, { waitUntil: 'commit' });
  await enterMuseumInterior(page);
  return page;
}

test('WorldsVault owner journey', async ({ browser }) => {
  mkdirSync(SHOTS, { recursive: true });
  results.screenshots = {};
  save();
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const page = await openSession(context, 'qa=1&worldsvault=1');
  results.gpu = await gpu(page);
  save();
  await page.waitForTimeout(3000);
  results.interiorSteadyAtrium = { frames: (await frames(page, { ms: 10_000 })).frames, memory: await mem(page, false) };
  save();

  // Lazy build at the Rotunda.
  await standBeforeNeDoor(page);
  await installWorldsVaultDriver(page);
  results.build = await page.evaluate(() => window.__museum!.worldsVault!.telemetry());
  save();
  await page.waitForTimeout(2000);
  results.rotundaFacingDoorWithVault = { frames: (await frames(page, { ms: 10_000 })).frames, memory: await mem(page, false) };
  save();

  // Timed walk in at walking speed (full route Rotunda doorway → plinth).
  const END = await page.evaluate(() => { const r = (window as unknown as { __wv: WV }).__wv.route; return r.length + r.causewayLength + 18 - 2.4; });
  results.endS = END;
  save();
  await page.evaluate(() => { const w = (window as unknown as { __wv: WV }).__wv; const p = w.sampleAt(0); const a = window.__museum!; a.player.teleport([p.x - p.dirX * 2, 0, p.z - p.dirZ * 2]); });
  await page.waitForTimeout(500);
  const walkIn = await frames(page, { during: `${wvJs} return await wv.walk(${END});` });
  results.walkIn = { ...(walkIn.value as object), frames: walkIn.frames, telemetry: await page.evaluate(() => window.__museum!.worldsVault!.telemetry()) };
  save();

  // Cavern: idle frames with facets resting, then activated through the real interact key.
  await page.waitForTimeout(2000);
  results.cavernIdle = { frames: (await frames(page, { ms: 10_000 })).frames, memory: await mem(page, false) };
  save();
  await page.evaluate(() => {
    const a = window.__museum!; const g = a.worldsVault!; void g;
    const p = a.player.position;
    // Plinth sits at the Geode centre; face it and look down at its top.
    const wv = (window as unknown as { __wv: WV }).__wv; const r = wv.route;
    const portal = wv.sampleAt(r.length);
    const cx = portal.x + portal.dirX * 120 + r.offset[0]; const cz = portal.z + portal.dirZ * 120 + r.offset[2];
    a.player.yaw = Math.atan2(-(cx - p.x), -(cz - p.z)); a.player.pitch = -0.32;
  });
  await page.waitForTimeout(800);
  results.plinthFocus = await page.evaluate(() => window.__museum!.interaction.currentFocus);
  save();
  await page.keyboard.press('KeyF');
  await page.waitForTimeout(6000);
  results.activationAfterKey = await page.evaluate(() => window.__museum!.worldsVault!.telemetry().activation);
  save();
  results.cavernActivated = { frames: (await frames(page, { ms: 10_000 })).frames, memory: await mem(page, false) };
  save();

  // Timed walk out at walking speed.
  const walkOut = await frames(page, { during: `${wvJs} return await wv.walk(-1.5);` });
  results.walkOut = { ...(walkOut.value as object), frames: walkOut.frames, zone: await page.evaluate(() => window.__museum!.currentZone) };
  save();

  // Sprint both ways.
  await page.keyboard.down('ShiftLeft');
  const sprintIn = await frames(page, { during: `${wvJs} return await wv.walk(${END});` });
  const sprintOut = await frames(page, { during: `${wvJs} return await wv.walk(-1.5);` });
  await page.keyboard.up('ShiftLeft');
  results.sprintIn = { ...(sprintIn.value as object), frames: sprintIn.frames };
  save();
  results.sprintOut = { ...(sprintOut.value as object), frames: sprintOut.frames };
  save();
  results.afterWalks = await page.evaluate(() => window.__museum!.worldsVault!.telemetry());
  save();

  // Failed loading: release, inject a build failure, approach again.
  const failure = await page.evaluate(async () => {
    const a = window.__museum!; const wv = a.worldsVault!;
    a.player.teleport([80, 0, 0]);
    await new Promise((r) => setTimeout(r, 13_500));
    const released = wv.currentState;
    wv.failNextBuildAt = 'visual';
    const d = Math.SQRT1_2;
    a.player.teleport([d * 12, 0, -d * 12], Math.atan2(-d, d));
    await new Promise((r) => setTimeout(r, 1500));
    const failed = wv.telemetry();
    a.input.touchMoveY = -1;
    await new Promise((r) => setTimeout(r, 2500));
    a.input.touchMoveY = 0;
    const p = a.player.position;
    const blockedAlong = (p.x - p.z) * d;
    await new Promise((r) => setTimeout(r, 6000));
    return { released, failedState: failed.state, gateClosed: failed.gateClosed, overlayAttached: failed.overlayAttached, blockedAlong, zone: a.currentZone, retriedState: wv.currentState, lastFailure: failed.lastFailure };
  });
  results.failedLoad = failure;
  save();

  // Ten entry/exit trips: build at the Rotunda, sprint through the seam and back, leave (release).
  const trips: unknown[] = [];
  let memWarm: Awaited<ReturnType<typeof mem>> | null = null;
  for (let k = 0; k < 10; k++) {
    await standBeforeNeDoor(page, 12);
    const tIn = await walk(page, (await page.evaluate(() => (window as unknown as { __wv: WV }).__wv.route.seamS)) + 8, true);
    const tOut = await walk(page, -1.5, true);
    await page.evaluate(() => window.__museum!.player.teleport([80, 0, 0]));
    await page.waitForFunction(() => window.__museum!.worldsVault!.currentState === 'released', null, { timeout: 30_000, polling: 250 });
    const m = await mem(page);
    if (k === 0) memWarm = m;
    trips.push({ trip: k + 1, inSeconds: +tIn.seconds.toFixed(1), outSeconds: +tOut.seconds.toFixed(1), reached: tIn.reached && tOut.reached, ...m });
  }
  const last = trips[trips.length - 1] as Awaited<ReturnType<typeof mem>>;
  results.trips = trips;
  save();
  results.tripGrowth = { heapMB: +(last.jsHeapUsedMB - memWarm!.jsHeapUsedMB).toFixed(2), domNodes: last.domNodes - memWarm!.domNodes,
    listeners: last.jsEventListeners - memWarm!.jsEventListeners, geometries: last.geometries - memWarm!.geometries, textures: last.textures - memWarm!.textures,
    interactionControls: last.interactionControls - memWarm!.interactionControls, interiorColliders: (last.interiorColliders ?? 0) - (memWarm!.interiorColliders ?? 0) };
  results.afterTrips = await page.evaluate(() => window.__museum!.worldsVault!.telemetry());
  save();
  results.errorsMain = (page as unknown as { __errors: string[] }).__errors;
  save();
  await page.close();

  // Feature disabled (default session) and reload safety.
  const off = await openSession(context, 'qa=1');
  results.disabled = await off.evaluate(async () => {
    const a = window.__museum!; const d = Math.SQRT1_2;
    a.player.teleport([d * 12, 0, -d * 12], Math.atan2(-d, d));
    a.input.touchMoveY = -1; await new Promise((r) => setTimeout(r, 3000)); a.input.touchMoveY = 0;
    const p = a.player.position;
    return { enabled: a.worldsVaultEnabled, context: a.worldsVault === null, along: +((p.x - p.z) * d).toFixed(2), y: +p.y.toFixed(3), zone: a.currentZone };
  });
  await off.evaluate(() => { const a = window.__museum!; const d = Math.SQRT1_2; a.player.teleport([d * 6, 0, -d * 6], Math.atan2(-d, d)); a.player.pitch = 0; });
  await off.waitForTimeout(2000);
  await sceneScreenshot(off, `${SHOTS}/00-disabled-ne-face.png`);
  results.errorsDisabled = (off as unknown as { __errors: string[] }).__errors;
  save();
  await off.close();
  await context.close();

  // Screenshot pass with a walkthrough video (a fresh context; timings above are without recording).
  // Walkthrough video needs Playwright's ffmpeg; record only when it is installed.
  const ffmpeg = existsSync(`${homedir()}/Library/Caches/ms-playwright/ffmpeg-1011/ffmpeg-mac`);
  results.video = ffmpeg ? 'recorded' : 'NOT RECORDED: Playwright ffmpeg is not installed (not downloaded without approval)';
  save();
  const filmed = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1,
    ...(ffmpeg ? { recordVideo: { dir: `${OUT}/video`, size: { width: 960, height: 600 } } } : {}) });
  const sp = await openSession(filmed, 'qa=1&worldsvault=1');
  await standBeforeNeDoor(sp, 8);
  await installWorldsVaultDriver(sp);
  await faceRoute(sp, 0); await shot(sp, '01-entrance');
  await walk(sp, 24, true); await faceRoute(sp, 24, false, -0.05); await shot(sp, '02-excavation');
  await walk(sp, 200, true); await faceRoute(sp, 200); await shot(sp, '03-mid-spiral');
  await walk(sp, 335, true); await faceRoute(sp, 335); await shot(sp, '04-crystal-transition');
  await walk(sp, 405, true); await faceRoute(sp, 405); await shot(sp, '05-final-bend');
  const len = await sp.evaluate(() => (window as unknown as { __wv: WV }).__wv.route.length);
  await walk(sp, len - 6, false); await faceRoute(sp, len - 6, false, 0.05); await shot(sp, '06-reveal-threshold');
  await walk(sp, len + 2, false); await faceRoute(sp, len, false, 0.1); await shot(sp, '07-reveal-bridge');
  await walk(sp, len + 55, true); await faceRoute(sp, len, false, 0); await shot(sp, '08-bridge');
  await sp.keyboard.press('KeyM');
  await sp.waitForTimeout(1200);
  await sp.screenshot({ path: `${SHOTS}/17-map-from-causeway.png` });
  await sp.keyboard.press('Escape');
  await sp.waitForTimeout(600);
  await walk(sp, len + 99, false);
  await sp.evaluate(() => { const a = window.__museum!; a.player.pitch = -0.32; });
  await shot(sp, '09-plinth-resting');
  await sp.evaluate(() => window.__museum!.worldsVault!.setActivation(true));
  await sp.waitForTimeout(6000);
  await shot(sp, '10-plinth-activated');
  // Viewpoints for the overhead and abyss frames are placed directly (the
  // route to them was walked above): platform centre looking up, then the
  // platform rim opposite the causeway looking out and down over the parapet.
  const geo = await sp.evaluate(() => { const w = (window as unknown as { __wv: WV }).__wv; const r = w.route; const p = w.sampleAt(r.length);
    return { cx: p.x + p.dirX * 120 + r.offset[0], cz: p.z + p.dirZ * 120 + r.offset[2], y: r.portalY, dx: p.dirX, dz: p.dirZ }; });
  await sp.evaluate((g) => { const a = window.__museum!; a.player.teleport([g.cx + g.dz * 2.5, g.y, g.cz - g.dx * 2.5], Math.atan2(-g.dx, -g.dz)); a.player.pitch = 1.35; }, geo);
  await shot(sp, '11-overhead');
  await sp.evaluate((g) => { const a = window.__museum!; a.player.teleport([g.cx + g.dx * 15.8, g.y, g.cz + g.dz * 15.8], Math.atan2(-g.dx, -g.dz)); a.player.pitch = -0.95; }, geo);
  await shot(sp, '12-abyss');
  await sp.evaluate(() => { const a = window.__museum!; a.player.pitch = 0.12; });
  await shot(sp, '13-facets-activated-horizon');
  await sp.evaluate(() => window.__museum!.worldsVault!.setActivation(false));
  await sp.waitForTimeout(5000);
  await shot(sp, '14-facets-resting-horizon');
  await walk(sp, 6, true); await faceRoute(sp, 6, true, 0.02); await shot(sp, '15-return-to-rotunda');
  await walk(sp, -3, false); await shot(sp, '16-back-in-rotunda');
  results.errorsFilmed = (sp as unknown as { __errors: string[] }).__errors;
  save();
  await sp.close();
  await filmed.close();

  results.finishedAt = new Date().toISOString();
  save();
  mkdirSync(OUT, { recursive: true });
  writeFileSync(`${OUT}/journey-results.json`, JSON.stringify(results, null, 2));

  // Assertions after evidence is written, so a failure still leaves the record.
  const r = results as unknown as {
    walkIn: { reached: boolean }; walkOut: { reached: boolean; zone: string }; sprintIn: { reached: boolean }; sprintOut: { reached: boolean };
    failedLoad: { failedState: string; gateClosed: boolean; blockedAlong: number; retriedState: string };
    disabled: { enabled: boolean; along: number }; errorsMain: string[]; errorsDisabled: string[]; errorsFilmed: string[];
  };
  expect(r.walkIn.reached && r.walkOut.reached && r.sprintIn.reached && r.sprintOut.reached).toBe(true);
  expect(r.walkOut.zone).toBe('rotunda');
  expect(r.failedLoad.failedState).toBe('failed');
  expect(r.failedLoad.gateClosed).toBe(true);
  expect(r.failedLoad.blockedAlong).toBeLessThan(15.6);
  expect(r.failedLoad.retriedState).toBe('ready');
  expect(r.disabled.enabled).toBe(false);
  expect(r.disabled.along).toBeLessThan(15.6);
  expect(r.errorsMain).toEqual([]);
  expect(r.errorsDisabled).toEqual([]);
  expect(r.errorsFilmed).toEqual([]);
});
