import { test, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { enterMuseumInterior, installWorldsVaultDriver, sceneScreenshot, standBeforeNeDoor } from './helpers/worldsvault-page';

/**
 * WorldsVault matched visual capture (development opt-in). Places the visitor
 * at fixed poses (same position, yaw, pitch, FOV, viewport, DPR and quality
 * tier every run), lets illumination settle, then captures the scene and a
 * short frame-timing sample at each pose. Run it before and after a visual
 * change to get matched before/after evidence:
 *
 *   WV_MATCH=worldsvault.visual.ts WV_OUT=docs/evidence/<dir>/before \
 *     npx playwright test -c playwright.worldsvault.config.ts
 *
 * Optional: WV_TIERS=low,medium,high (default medium), WV_SHOTS=0 (timings
 * only, e.g. with WV_UNCAPPED=1 for frame-rate-unlimited GPU cost),
 * WV_EXTRA=1 (close-up crystal material views, after the uplift).
 */

const OUT = process.env.WV_OUT ?? 'test-results/worldsvault-visual';
const TIERS = (process.env.WV_TIERS ?? 'medium').split(',') as ('low' | 'medium' | 'high')[];
const SHOTS = process.env.WV_SHOTS !== '0';
const EXTRA = process.env.WV_EXTRA === '1';
const POSE_FILTER = process.env.WV_POSES ? new Set(process.env.WV_POSES.split(',')) : null;
const SAMPLE_MS = Number(process.env.WV_SAMPLE_MS ?? 3000);
/** WV_CANDIDATES=A,B,C,profile: material comparison at the close-up poses (same geometry, camera and light). */
const CANDIDATES = process.env.WV_CANDIDATES ? process.env.WV_CANDIDATES.split(',') : null;
/**
 * WV_SEQUENCE=frames:intervalMs (e.g. 36:100): timestamped frame sequences at
 * the motion poses, proving that light actually travels (stills cannot).
 * Assemble with ffmpeg afterwards (see the evidence README).
 */
const SEQUENCE = process.env.WV_SEQUENCE ? process.env.WV_SEQUENCE.split(':').map(Number) : null;
const SEQUENCE_POSES = (process.env.WV_SEQUENCE_POSES ?? '03-deep-crystalline-descent,04a-final-bend,05-first-geode-reveal,06-causeway-approach,20-closeup-tunnel-crystals,21-closeup-cavern-colony,23-closeup-plinth-crystal,24-closeup-keel,10c-abyss-from-rim').split(',');

interface Pose {
  readonly id: string;
  /** Frame-A route position (s) or explicit world position. */
  readonly at: readonly [number, number, number];
  readonly yaw: number;
  readonly pitch: number;
  readonly activate?: boolean;
  readonly extra?: boolean;
}

// Poses 02–14 are the graybox journey's own recorded screenshot poses
// (docs/evidence/worldsvault-20261213/journey-results.json), so the "before"
// set is directly comparable with the original review screenshots.
const POSES: readonly Pose[] = [
  { id: '01-initial-excavation', at: [27.13, -6.44, -27.13], yaw: -0.785, pitch: -0.05 },
  { id: '02-intermediate-descent', at: [46.08, -24.04, 83.57], yaw: 2.229, pitch: 0 },
  { id: '03-deep-crystalline-descent', at: [-80.47, -37.55, 82.05], yaw: 0.953, pitch: 0 },
  { id: '04a-final-bend', at: [-72.58, -42.46, 34.17], yaw: -1.555, pitch: 0 },
  { id: '04b-concealed-threshold', at: [2574.98, -42.46, 38.24], yaw: -0.785, pitch: 0.05 },
  { id: '05-first-geode-reveal', at: [2580.65, -42.46, 32.58], yaw: -0.785, pitch: 0.1 },
  { id: '06-causeway-approach', at: [2619.41, -42.46, -6.18], yaw: -0.785, pitch: 0 },
  { id: '06b-bridge-midpoint', at: [2615.0, -42.46, -1.75], yaw: -0.785, pitch: -0.18, extra: true },
  { id: '07-central-platform', at: [2655.5, -42.46, -45.5], yaw: 0.9, pitch: 0.05 },
  { id: '07b-platform-lookback', at: [2658.0, -42.46, -44.7], yaw: 2.356, pitch: -0.14, extra: true },
  { id: '08-plinth', at: [2649.24, -42.46, -36], yaw: -0.785, pitch: -0.32 },
  { id: '09-ceiling', at: [2662.83, -42.46, -53.13], yaw: -0.785, pitch: 1.35 },
  { id: '10a-abyss-down', at: [2675.77, -42.46, -62.54], yaw: -0.785, pitch: -0.95 },
  { id: '10b-abyss-oblique', at: [2675.77, -42.46, -62.54], yaw: -0.785, pitch: -0.55 },
  // After-only: the inherited 10a/10b poses stand inside the platform rim; this one looks past the parapet into the depth.
  // The parapets geometrically block views steeper than ~40°; these are the honest abyss views.
  { id: '10c-abyss-from-rim', at: [2664.6 + 17.4 * 0.7071, -42.46, -51.36 - 17.4 * 0.7071], yaw: -0.785, pitch: -0.42, extra: true },
  { id: '10d-abyss-over-causeway', at: [2615.1 + 3.55 * 0.7071, -42.46, -1.87 + 3.55 * 0.7071], yaw: -2.356, pitch: -0.3, extra: true },
  { id: '25-portal-crown', at: [2579.75 + 12 * 0.7071, -42.46, 33.49 - 12 * 0.7071], yaw: 2.356, pitch: 0.12, extra: true },
  { id: '11-facets-resting', at: [2675.77, -42.46, -62.54], yaw: -0.785, pitch: 0.12 },
  { id: '12-facets-activated', at: [2675.77, -42.46, -62.54], yaw: -0.785, pitch: 0.12, activate: true },
  // Close-up material views (only meaningful after the crystalline uplift).
  { id: '20-closeup-tunnel-crystals', at: [-80.47, -37.55, 82.05], yaw: 0.953 + 0.75, pitch: -0.05, extra: true },
  { id: '21-closeup-cavern-colony', at: [2600.5, -42.46, 12.7], yaw: -0.785 + 1.0, pitch: -0.25, extra: true },
  { id: '23-closeup-plinth-crystal', at: [2664.6 - 1.75 * 0.7071, -42.46, -51.36 + 1.75 * 0.7071], yaw: -0.785, pitch: -0.62, extra: true },
  { id: '24-closeup-keel', at: [2640.0, -42.46, -26.8], yaw: -0.785, pitch: -0.38, extra: true },
  { id: '22-closeup-facet-margin', at: [2675.77, -42.46, -62.54], yaw: -0.785 - 0.9, pitch: 0.3, extra: true },
];

const stats = (d: number[]) => {
  const s = [...d].sort((a, b) => a - b);
  const q = (p: number) => s[Math.min(s.length - 1, Math.floor(p * s.length))] ?? 0;
  const total = d.reduce((a, b) => a + b, 0);
  return { frames: d.length, fps: +(1000 * d.length / Math.max(1, total)).toFixed(1), p50: +q(0.5).toFixed(2), p95: +q(0.95).toFixed(2), p99: +q(0.99).toFixed(2), max: +(s[s.length - 1] ?? 0).toFixed(2) };
};

async function sample(page: Page, ms: number) {
  const r = await page.evaluate(async (ms) => {
    const deltas: number[] = []; let last = 0; let stop = false;
    const tick = (t: number) => { if (last) deltas.push(t - last); last = t; if (!stop) requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
    await new Promise((res) => setTimeout(res, ms));
    stop = true;
    const info = window.__museum!.renderer.renderer.info;
    return { deltas, calls: info.render.calls, triangles: info.render.triangles, geometries: info.memory.geometries, textures: info.memory.textures, programs: info.programs?.length ?? null };
  }, ms);
  return { ...stats(r.deltas.slice(5)), calls: r.calls, triangles: r.triangles, geometries: r.geometries, textures: r.textures, programs: r.programs };
}

async function place(page: Page, pose: Pose) {
  await page.evaluate((pose) => {
    const app = window.__museum!;
    app.player.teleport(pose.at as [number, number, number], pose.yaw);
    app.player.yaw = pose.yaw;
    app.player.pitch = pose.pitch;
    app.worldsVault?.setActivation(Boolean(pose.activate));
  }, pose);
}

test('WorldsVault matched visual capture', async ({ browser }) => {
  mkdirSync(OUT, { recursive: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  // Shader compile/link failures are console errors, not page errors: record them too.
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text().slice(0, 4000)}`); });
  await page.goto('/?qa=1&worldsvault=1', { waitUntil: 'commit' });
  await enterMuseumInterior(page);
  await installWorldsVaultDriver(page);
  // WV_REDUCED=1: the visitor's reduced-motion preference (steady, static currents; no sparks).
  if (process.env.WV_REDUCED === '1') await page.evaluate(() => { (window.__museum!.preferences as { reducedMotion: boolean }).reducedMotion = true; });
  const results: Record<string, unknown> = {
    startedAt: new Date().toISOString(),
    uncapped: process.env.WV_UNCAPPED === '1',
    gpu: await page.evaluate(() => {
      const c = document.createElement('canvas').getContext('webgl2')!;
      const e = c.getExtension('WEBGL_debug_renderer_info');
      return { renderer: e ? c.getParameter(e.UNMASKED_RENDERER_WEBGL) : c.getParameter(c.RENDERER), dpr: devicePixelRatio, ua: navigator.userAgent,
        canvas: [window.__museum!.renderer.canvas.width, window.__museum!.renderer.canvas.height], fov: window.__museum!.renderer.camera.fov };
    }),
    tiers: {},
  };
  const save = () => writeFileSync(`${OUT}/visual-results.json`, JSON.stringify(results, null, 2));
  for (const tier of TIERS) {
    await page.evaluate((tier) => window.__museum!.setQuality(tier), tier);
    await standBeforeNeDoor(page);
    // Adaptive resolution must not differ between runs: pin it.
    await page.evaluate(() => window.__museum!.renderer.setResolutionScale(1));
    const tierResults: Record<string, unknown> = {};
    (results.tiers as Record<string, unknown>)[tier] = tierResults;
    if (SEQUENCE) {
      const [count, interval] = SEQUENCE;
      for (const pose of POSES.filter((p) => SEQUENCE_POSES.includes(p.id))) {
        await place(page, pose);
        await page.waitForTimeout(4500);
        await place(page, pose);
        await page.waitForTimeout(300);
        const times: number[] = [];
        for (let f = 0; f < count; f++) {
          const t = await page.evaluate(() => performance.now());
          times.push(+(t / 1000).toFixed(3));
          await sceneScreenshot(page, `${OUT}/seq-${tier}-${pose.id}-${String(f).padStart(3, '0')}.png`);
          const elapsed = (await page.evaluate(() => performance.now())) - t;
          if (elapsed < interval) await page.waitForTimeout(interval - elapsed);
        }
        tierResults[`sequence:${pose.id}`] = { times, vaultTime: await page.evaluate(() => window.__museum!.worldsVault?.telemetry().look) };
        save();
      }
      continue;
    }
    if (CANDIDATES) {
      for (const pose of POSES.filter((p) => p.id.startsWith('2') || p.id.startsWith('10d'))) {
        for (const cand of CANDIDATES) {
          await page.evaluate((c) => window.__museum!.worldsVault?.setOpticsCandidate(c as 'A' | 'B' | 'C' | 'profile'), cand);
          await place(page, pose);
          await page.waitForTimeout(4500);
          await place(page, pose);
          await page.waitForTimeout(400);
          if (SHOTS) await sceneScreenshot(page, `${OUT}/${tier}-${pose.id}-cand${cand}.png`);
          const frames = await sample(page, SAMPLE_MS);
          tierResults[`${pose.id}:${cand}`] = { frames };
          save();
        }
      }
      await page.evaluate(() => window.__museum!.worldsVault?.setOpticsCandidate('profile'));
      continue;
    }
    for (const pose of POSES) {
      if (POSE_FILTER && !POSE_FILTER.has(pose.id)) continue;
      if (!POSE_FILTER && pose.extra && !EXTRA) continue;
      await place(page, pose);
      // Illumination (τ 0.7 s) and activation (τ 1.1 s) settle; then hold the pose.
      await page.waitForTimeout(pose.activate ? 8000 : 4500);
      await place(page, pose);
      await page.waitForTimeout(400);
      if (SHOTS) await sceneScreenshot(page, `${OUT}/${tier}-${pose.id}.png`);
      const frames = await sample(page, SAMPLE_MS);
      const state = await page.evaluate(() => { const a = window.__museum!; const p = a.player.position; const t = a.worldsVault?.telemetry();
        return { x: +p.x.toFixed(2), y: +p.y.toFixed(2), z: +p.z.toFixed(2), yaw: +a.player.yaw.toFixed(3), pitch: +a.player.pitch.toFixed(3), zone: a.currentZone,
          activation: t?.activation, illumination: t?.illumination, vaultState: t?.state, triangles: t?.triangles }; });
      tierResults[pose.id] = { pose: state, frames };
      save();
    }
  }
  results.pageErrors = errors;
  save();
  await context.close();
});
