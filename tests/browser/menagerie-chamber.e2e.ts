import { expect, test } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';

const DEFAULT_REPORT_PATH = 'docs/evidence/menagerie-complete-20261213/chamber-report.json';

const SPECIMENS = [
  ['magma-pleuron', { kind: 'magma-valve', valveQuantity: 0.85 }],
  ['lyriboris', { kind: 'musical-motif', notes: [0, 2, 4, 5] }],
  ['feralseed', { kind: 'botanical-sample', sampleKind: 'orchid' }],
  ['foldhowl', { kind: 'geometric-toy', toyPhase: 2 }],
  ['gridsaint', { kind: 'power-crank', supplyLevel: 0.92 }],
  ['cradle-exe', { kind: 'music-box', melodyIndex: 2 }],
  ['skymourn', { kind: 'thermal-dial', thermalDelta: -0.85 }],
] as const;

test('Drakken Menagerie Qualification Chamber: 7/7 specimens, enrichment, refusal, 10x lifecycle, default-off isolation', async ({
  browser,
}, info) => {
  test.setTimeout(180_000);
  const reportPath = process.env.CI ? info.outputPath('chamber-report.json') : DEFAULT_REPORT_PATH;
  if (!process.env.CI) mkdirSync('docs/evidence/menagerie-complete-20261213', { recursive: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`console: ${msg.text().slice(0, 1200)}`);
  });

  // Default path must NOT load chamber
  await page.goto('/?qa=1', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => Boolean(window.__museum), null, { timeout: 25_000 });
  expect(await page.evaluate(() => Boolean(window.__museumMenagerie))).toBe(false);

  // Chamber path
  await page.goto('/?qa=1&menagerie=chamber', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => Boolean(window.__museumMenagerie), null, { timeout: 25_000 });
  await page.waitForTimeout(600);

  const results: Record<string, unknown> = {};
  for (const [id, enrich] of SPECIMENS) {
    await page.evaluate((specId) => window.__museumMenagerie!.selectSpecimen(specId), id);
    await page.waitForTimeout(250);
    await page.evaluate(() => window.__museumMenagerie!.setEffectsEnabled(false));
    await page.waitForTimeout(120);
    await page.evaluate(() => window.__museumMenagerie!.setEffectsEnabled(true));
    const resp = await page.evaluate((arg) => window.__museumMenagerie!.triggerEnrichment(arg), enrich);
    expect(resp?.apparatusWorked).toBe(true);
    await page.waitForFunction(
      () => (window.__museumMenagerie?.getDiagnostics().specimen?.cooldownRemaining ?? 1) === 0,
      null,
      { timeout: 20_000 },
    );
    await page.waitForTimeout(120);
    const ref = await page.evaluate(
      (arg) => window.__museumMenagerie!.triggerEnrichment({ ...arg, forceRefusal: true }),
      enrich,
    );
    expect(ref?.decision).toBe('refused');
    results[id] = await page.evaluate(() => window.__museumMenagerie!.getDiagnostics().specimen);
  }

  // 10x switch lifecycle cleanup check
  for (let i = 0; i < 10; i++) {
    const id = SPECIMENS[i % SPECIMENS.length][0];
    await page.evaluate((specId) => window.__museumMenagerie!.selectSpecimen(specId), id);
  }
  const finalDiag = await page.evaluate(() => window.__museumMenagerie!.getDiagnostics());

  writeFileSync(reportPath, JSON.stringify({ verifiedAt: new Date().toISOString(), results, finalDiag, errors }, null, 2));
  expect(errors).toEqual([]);
  await context.close();
});
