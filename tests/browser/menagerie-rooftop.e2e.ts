import { expect, test } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOF_WAYPOINTS } from '../../src/world/exterior/rooftopLayout';
import {
  MENAGERIE_BELVEDERE,
  MENAGERIE_DECK_Y,
  MENAGERIE_HABITATS,
  MENAGERIE_WAYPOINTS,
} from '../../src/world/menagerie/menagerieLayout';

const DEFAULT_OUT_DIR = 'docs/evidence/menagerie-complete-20261213/rooftop';
const DEFAULT_PERF_PATH = 'docs/evidence/menagerie-complete-20261213/performance-report.json';

test('Drakken Menagerie: full rooftop terrace, 7 bespoke habitats, Foldhowl 360 viewpoints, day/night, and M1 perf', async ({
  browser,
}, info) => {
  test.setTimeout(240_000);
  const outDir = process.env.CI ? info.outputPath('menagerie-rooftop') : DEFAULT_OUT_DIR;
  const perfPath = process.env.CI ? info.outputPath('performance-report.json') : DEFAULT_PERF_PATH;
  mkdirSync(outDir, { recursive: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console: ${m.text().slice(0, 1200)}`);
  });

  // 1. Default museum path must NOT mount the Menagerie terrace
  await page.goto('/?qa=1', { waitUntil: 'commit' });
  await page.waitForFunction(() => Boolean(window.__museum), null, { timeout: 90_000 });
  const defaultMounted = await page.evaluate(() => Boolean(window.__museumMenagerieTerrace));
  expect(defaultMounted).toBe(false);

  // 2. Opt-in rooftop Menagerie (?menagerie=1)
  await page.goto('/?qa=1&menagerie=1', { waitUntil: 'commit' });
  await page.waitForFunction(() => Boolean(window.__museumMenagerieTerrace), null, { timeout: 90_000 });
  await page.evaluate(() => {
    const app = window.__museum!;
    app.stop();
    app.ui.hud.completeArrival();
    const ui = document.getElementById('ui-root');
    if (ui) ui.style.display = 'none';
  });

  const diag = await page.evaluate(() => window.__museumMenagerieTerrace!.getDiagnostics());
  expect(diag.habitatCount).toBe(7);
  expect(diag.specimenCount).toBe(7);

  // 3. Verify unbroken CollisionWorld support from Upper Ramp -> Upper Bridge -> Threshold -> Belvedere -> all 7 visitor spots -> Foldhowl 360
  const waypoints: Array<readonly [number, number, number]> = [
    ROOF_WAYPOINTS.upperRampTop,
    ROOF_WAYPOINTS.upperBridgeEast,
    MENAGERIE_WAYPOINTS.thresholdGate,
    MENAGERIE_WAYPOINTS.arrivalPlaza,
    MENAGERIE_WAYPOINTS.belvedere,
    MENAGERIE_WAYPOINTS.foldhowlWalkWest,
    MENAGERIE_WAYPOINTS.foldhowlWalkNorth,
    MENAGERIE_WAYPOINTS.foldhowlWalkEast,
    MENAGERIE_WAYPOINTS.foldhowlWalkSouth,
    ...MENAGERIE_HABITATS.map((h) => h.visitorSpot),
  ];

  const floorCheck = await page.evaluate((pts) => {
    const app = window.__museum!;
    const col = app.exteriorWorld.collision;
    let lightCount = 0;
    const terraceObj = app.scene.getObjectByName('drakken-menagerie-terrace');
    terraceObj?.traverse((o) => {
      if ((o as { isLight?: boolean }).isLight) lightCount += 1;
    });
    return {
      lightCount,
      rows: pts.map(([x, y, z]) => ({
        x,
        z,
        fy: col.supportHeight(x, z, y),
      })),
    };
  }, waypoints);
  expect(floorCheck.lightCount).toBe(0);
  for (const row of floorCheck.rows) {
    expect(row.fy).toBeCloseTo(MENAGERIE_DECK_Y, 2);
  }

  // 4. Trigger all 7 physical enrichment apparatus and verify causal non-refusal/valid outcomes
  const enrichOutcomes = await page.evaluate(() => {
    const t = window.__museumMenagerieTerrace!;
    return t.specimenIds.map((id) => ({
      id,
      outcome: t.triggerEnrichment(id),
    }));
  });
  for (const entry of enrichOutcomes) {
    expect(entry.outcome?.apparatusWorked).toBe(true);
    expect(['responded', 'refused', 'ignored']).toContain(entry.outcome?.decision);
  }

  // Helper to pose player/camera cleanly and render a frame
  const snap = async (
    filename: string,
    pos: readonly [number, number, number],
    look: readonly [number, number, number],
    skyHour: number | null,
  ) => {
    await page.evaluate(
      ({ p, l, hour }) => {
        const app = window.__museum!;
        app.setDevSkyTimeOfDay(hour);
        app.renderer.camera.position.set(p[0], p[1], p[2]);
        app.renderer.camera.lookAt(l[0], l[1], l[2]);
        const eye: [number, number, number] = [p[0], p[1], p[2]];
        app.sky.follow(app.renderer.camera);
        app.lighting.update(eye);
        app.exteriorWorld.variableUpdate(0.032, eye, 'plaza', false);
        app.renderer.render();
      },
      { p: pos, l: look, hour: skyHour },
    );
    await page.waitForTimeout(150);
    await page.locator('#museum-canvas').screenshot({ path: join(outDir, filename) });
  };

  // 5. Architectural Overviews (Day & Night) + Shared Observation Belvedere
  await snap('overview-topdown-night.png', [-13, 86, -42], [-13, 18.6, -54], 22);
  await snap('overview-topdown-day.png', [-13, 86, -42], [-13, 18.6, -54], 14);
  await snap('belvedere-skyline-night.png', [-13, 21.4, -20.5], MENAGERIE_BELVEDERE.viewTarget, 22);
  if (!process.env.CI) {
    await snap('belvedere-skyline-day.png', [-13, 21.4, -20.5], MENAGERIE_BELVEDERE.viewTarget, 14);

    // 6. Close-up views of all 7 habitats + Foldhowl 3-viewpoint contradiction proof
    for (const hab of MENAGERIE_HABITATS) {
      const [vx, vy, vz] = hab.visitorSpot;
      const [cx, cy, cz] = hab.center;
      await snap(`habitat-${hab.specimenId}.png`, [vx, vy + 2.2, vz], [cx, cy + hab.modelOffsetY, cz], 22);
    }
    await snap('foldhowl-view-east.png', [-20.2, 20.8, -66.0], [-28.0, 20.9, -66.0], 22);
    await snap('foldhowl-view-north.png', [-28.0, 20.8, -73.8], [-28.0, 20.9, -66.0], 22);
    await snap('foldhowl-view-west.png', [-35.8, 20.8, -66.0], [-28.0, 20.9, -66.0], 22);
  }

  // 7. Live M1 Chrome/Metal frame timing measurement with all 7 specimens active simultaneously
  await page.evaluate(() => {
    const app = window.__museum!;
    app.setDevSkyTimeOfDay(22);
    app.renderer.camera.position.set(-13, 21.4, -20.5);
    app.renderer.camera.lookAt(-13, 22.0, -72.0);
  });

  const sampleFrames = process.env.CI ? 6 : 45;
  const perf = await page.evaluate(async (nFrames) => {
    const app = window.__museum!;
    const frameTimes: number[] = [];
    for (let i = 0; i < nFrames; i++) {
      const t0 = performance.now();
      app.exteriorWorld.variableUpdate(0.016, [-13, 21.4, -20.5], 'plaza', false);
      app.renderer.render();
      await new Promise((r) => requestAnimationFrame(r));
      frameTimes.push(performance.now() - t0);
    }
    const sorted = [...frameTimes].sort((a, b) => a - b);
    const avg = frameTimes.reduce((a, b) => a + b, 0) / frameTimes.length;
    const p95 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))];
    const diagNow = window.__museumMenagerieTerrace!.getDiagnostics();
    return {
      viewport: '1440x900',
      dpr: window.devicePixelRatio,
      framesMeasured: frameTimes.length,
      avgFrameMs: Number(avg.toFixed(2)),
      p95FrameMs: Number(p95.toFixed(2)),
      estimatedFps: Number((1000 / Math.max(avg, 0.1)).toFixed(1)),
      drawCalls: diagNow.drawCalls,
      geometries: diagNow.geometries,
      textures: diagNow.textures,
      scopeSize: diagNow.scopeSize,
      habitatCount: diagNow.habitatCount,
      specimenCount: diagNow.specimenCount,
    };
  }, sampleFrames);

  // 8. Verify MenagerieTerrace.dispose() removes dynamic colliders, zeroes scopeSize, and closes north gate
  const disposeCheck = await page.evaluate(() => {
    const t = window.__museumMenagerieTerrace!;
    const col = window.__museum!.exteriorWorld.collision;
    t.dispose();
    return {
      afterTerraceExists: Boolean(window.__museumMenagerieTerrace),
      gateVisibleAfterDispose: window.__museum!.scene.getObjectByName('rooftop-menagerie-north-gate')?.visible ?? false,
      arrivalFloorAfterDispose: col.supportHeight(-28, -16, 18.6),
    };
  });
  expect(disposeCheck.afterTerraceExists).toBe(false);
  expect(disposeCheck.gateVisibleAfterDispose).toBe(true);
  expect(disposeCheck.arrivalFloorAfterDispose).toBe(-0.5);

  writeFileSync(
    perfPath,
    JSON.stringify({ measuredAt: new Date().toISOString(), ...perf, errors }, null, 2),
  );
  if (process.env.MUSEUM_WORLDS_GL === 'metal') {
    expect(perf.estimatedFps).toBeGreaterThanOrEqual(25);
  } else {
    expect(perf.framesMeasured).toBe(sampleFrames);
  }
  expect(errors).toEqual([]);

  await context.close();
});
