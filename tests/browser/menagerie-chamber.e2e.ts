import { expect, test } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const OUT_DIR = 'docs/evidence/menagerie-phase1-20261213';

test('Drakken Menagerie Phase 1 qualification chamber & default-off isolation', async ({ browser }) => {
  mkdirSync(OUT_DIR, { recursive: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`console: ${msg.text().slice(0, 2000)}`);
  });

  // 1. Default museum path must NOT load the Menagerie chamber
  await page.goto('/?qa=1', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => Boolean(window.__museum), null, { timeout: 25_000 });
  const defaultHasMenagerie = await page.evaluate(() => Boolean(window.__museumMenagerie));
  expect(defaultHasMenagerie).toBe(false);

  // 2. Opt-in qualification chamber path
  await page.goto('/?qa=1&menagerie=chamber', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => Boolean(window.__museumMenagerie), null, { timeout: 25_000 });
  await page.waitForTimeout(800);

  const report: Record<string, unknown> = {
    startedAt: new Date().toISOString(),
    specimens: {},
  };

  for (const id of ['lyriboris', 'skymourn'] as const) {
    await page.evaluate((specId) => window.__museumMenagerie!.selectSpecimen(specId), id);
    await page.waitForTimeout(500);

    // Standardized presets (night)
    await page.evaluate(() => window.__museumMenagerie!.setLighting('night'));
    await page.evaluate(() => window.__museumMenagerie!.setEffectsEnabled(true));
    for (const preset of ['three-quarter', 'front', 'side', 'rear', 'visitor-distance', 'detail'] as const) {
      await page.evaluate((p) => window.__museumMenagerie!.setPreset(p), preset);
      await page.waitForTimeout(350);
      await page.screenshot({ path: join(OUT_DIR, `${id}-${preset}.png`) });
    }

    // Day lighting
    await page.evaluate(() => {
      window.__museumMenagerie!.setPreset('three-quarter');
      window.__museumMenagerie!.setLighting('day');
    });
    await page.waitForTimeout(350);
    await page.screenshot({ path: join(OUT_DIR, `${id}-day.png`) });

    // Effects-disabled anatomy check (night)
    await page.evaluate(() => {
      window.__museumMenagerie!.setLighting('night');
      window.__museumMenagerie!.setEffectsEnabled(false);
    });
    await page.waitForTimeout(350);
    await page.screenshot({ path: join(OUT_DIR, `${id}-effects-disabled.png`) });

    // Motion proof: 3 time-ordered frames with effects ON
    await page.evaluate(() => window.__museumMenagerie!.setEffectsEnabled(true));
    for (let f = 0; f < 3; f++) {
      await page.screenshot({ path: join(OUT_DIR, `${id}-motion-${f}.png`) });
      await page.waitForTimeout(700);
    }

    // Enrichment response & refusal
    const enrichResp = await page.evaluate((specId) => {
      const m = window.__museumMenagerie!;
      if (specId === 'lyriboris') {
        return m.triggerEnrichment({ kind: 'musical-motif', notes: [0, 2, 4, 5] });
      }
      return m.triggerEnrichment({ kind: 'thermal-dial', thermalDelta: -0.85 });
    }, id);
    await page.waitForTimeout(500);
    await page.screenshot({ path: join(OUT_DIR, `${id}-enrichment.png`) });

    // Advance past cooldown and test forced valid refusal
    await page.waitForTimeout(1400);
    const enrichRefuse = await page.evaluate((specId) => {
      const m = window.__museumMenagerie!;
      if (specId === 'lyriboris') {
        return m.triggerEnrichment({ kind: 'musical-motif', notes: [1, 4, 6], forceRefusal: true });
      }
      return m.triggerEnrichment({ kind: 'thermal-dial', thermalDelta: 0.7, forceRefusal: true });
    }, id);
    expect(enrichRefuse?.apparatusWorked).toBe(true);
    expect(enrichRefuse?.decision).toBe('refused');

    await page.evaluate(() => window.__museumMenagerie!.reset());
    await page.waitForTimeout(300);
    const diag = await page.evaluate(() => window.__museumMenagerie!.getDiagnostics());
    (report.specimens as Record<string, unknown>)[id] = {
      enrichmentResponse: enrichResp,
      enrichmentRefusal: enrichRefuse,
      diagnostics: diag,
    };
  }

  // 3. 10x specimen switch lifecycle & GPU resource stability check
  const beforeSwitch = await page.evaluate(() => window.__museumMenagerie!.getDiagnostics());
  for (let i = 0; i < 10; i++) {
    const nextId = (i % 2 === 0 ? 'lyriboris' : 'skymourn') as 'lyriboris' | 'skymourn';
    await page.evaluate((specId) => window.__museumMenagerie!.selectSpecimen(specId), nextId);
    await page.waitForTimeout(120);
  }
  await page.evaluate(() => window.__museumMenagerie!.selectSpecimen('lyriboris'));
  await page.waitForTimeout(200);
  const afterSwitch = await page.evaluate(() => window.__museumMenagerie!.getDiagnostics());

  expect(afterSwitch.geometries).toBeLessThanOrEqual(beforeSwitch.geometries + 2);
  expect(afterSwitch.textures).toBeLessThanOrEqual(beforeSwitch.textures + 2);
  expect(errors).toEqual([]);

  report.lifecycle = {
    cycles: 10,
    beforeGeometries: beforeSwitch.geometries,
    afterGeometries: afterSwitch.geometries,
    beforeTextures: beforeSwitch.textures,
    afterTextures: afterSwitch.textures,
  };
  report.errors = errors;
  writeFileSync(join(OUT_DIR, 'chamber-report.json'), JSON.stringify(report, null, 2));

  await context.close();
});
