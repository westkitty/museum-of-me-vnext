import { createHash } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import { ZONES } from '../../src/world/layout';

// Published narration in a fresh production build. Every visit is a fresh browser context.
// Results are appended to RESULTS as they happen, so a later failure cannot erase earlier evidence.
const repoRoot = fileURLToPath(new URL('../..', import.meta.url));
const dist = join(repoRoot, 'dist');
const RESULTS = join(repoRoot, 'test-results/narration-published-results.log');
const manifest = JSON.parse(readFileSync(join(repoRoot, 'src/assets/audio/narration/narration-clips.json'), 'utf8')) as {
  clips: { id: string; file: string; sha256: string; bytes: number; caption: string }[];
};
const byId = new Map(manifest.clips.map((c) => [c.id, c]));
const sha = (b: Buffer) => createHash('sha256').update(b).digest('hex');
const narratorClip = /(?:^|\/)([a-z0-9]+-\d\d)-[A-Za-z0-9_-]+\.(m4a|ogg|wav)$/;

function record(step: string, data: unknown): void {
  mkdirSync(join(repoRoot, 'test-results'), { recursive: true });
  const line = `${new Date().toISOString()} ${step} ${JSON.stringify(data)}`;
  appendFileSync(RESULTS, `${line}\n`);
  console.log(line);
}

function filesUnder(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? filesUnder(full) : [full];
  });
}

/**
 * Test-only instrumentation: every AudioBufferSourceNode start is recorded with
 * the context state, and its output is measured through an analyser, so
 * "played" means signal actually flowed, not that a file was requested.
 */
async function instrument(page: Page): Promise<void> {
  await page.addInitScript(() => {
    type Started = { duration: number | null; state: string; t0: number; t1: number | null; peak: number };
    const w = window as typeof window & { __started?: Started[]; __startedAt?: number };
    w.__started = [];
    const native = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args: Parameters<AudioBufferSourceNode['start']>) {
      const ctx = this.context as AudioContext;
      const entry: Started = { duration: this.buffer?.duration ?? null, state: ctx.state, t0: ctx.currentTime, t1: null, peak: 0 };
      w.__started!.push(entry);
      w.__startedAt = performance.now();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 2048;
      const sink = ctx.createGain();
      sink.gain.value = 0;
      this.connect(analyser);
      analyser.connect(sink).connect(ctx.destination);
      const data = new Float32Array(analyser.fftSize);
      const timer = setInterval(() => {
        analyser.getFloatTimeDomainData(data);
        let sum = 0;
        for (const v of data) sum += v * v;
        entry.peak = Math.max(entry.peak, Math.sqrt(sum / data.length));
        entry.t1 = ctx.currentTime;
      }, 50);
      setTimeout(() => clearInterval(timer), 1500);
      return native.apply(this, args);
    };
  });
}

async function visit(page: Page): Promise<void> {
  await page.goto('/', { waitUntil: 'commit' });
  await page.waitForFunction(() => Boolean(window.__museum), null, { timeout: 90_000 });
  await page.waitForFunction(() => window.__museum!.narration.lineCount > 0, null, { timeout: 60_000 });
  expect(await page.evaluate(() => window.__museum!.narration.lineCount)).toBe(manifest.clips.length);
  await page.evaluate(() => { const app = window.__museum!; app.setQuality('low'); app.renderer.renderer.setPixelRatio(0.5); });
}

/** Desktop: O opens Settings, arrow keys raise Overall volume, Escape closes. */
async function soundOnDesktop(page: Page): Promise<void> {
  await page.keyboard.press('o');
  const volume = page.locator('#set-masterVolume');
  await expect(volume).toBeVisible();
  await volume.focus();
  for (let i = 0; i < 16; i++) await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => window.__museum!.audio.isAudioAvailable, null, { timeout: 15_000 });
}

async function walkIn(page: Page): Promise<number> {
  const before = await page.evaluate(() => ({ x: window.__museum!.player.position.x, z: window.__museum!.player.position.z }));
  await page.keyboard.down('w');
  await page.waitForFunction(() => window.__museum!.arrivalEntered, null, { timeout: 20_000 });
  await page.waitForTimeout(400);
  await page.keyboard.up('w');
  return page.evaluate((b) => Math.hypot(window.__museum!.player.position.x - b.x, window.__museum!.player.position.z - b.z), before);
}

interface Outcome { id: string; audio: string; captioned: boolean; durationSeconds: number | null; error: string | null }
// waitForFunction resolves only once the line has an outcome, so it is never null here.
const outcome = (page: Page, id: string): Promise<Outcome> => page.waitForFunction(
  (lineId) => window.__museum!.narration.history.filter((h) => h.id === lineId).at(-1) ?? null, id, { timeout: 60_000 },
).then((handle) => handle.jsonValue() as Promise<Outcome>);
const startedCount = (page: Page) => page.evaluate(() => (window as typeof window & { __started?: unknown[] }).__started?.length ?? 0);
const subtitle = (page: Page) => page.locator('.hud__subtitle').textContent();

/**
 * Wait out the arrival lines (a first visit says arr-01, arr-02 at 10 s and arr-03 at 30 s;
 * a later visit says its greeting), then the 8 s gap, so the next cue is not dropped for
 * arriving while the narrator is busy. That drop is the intended no-queue rule.
 */
async function settle(page: Page): Promise<void> {
  const n = await page.evaluate(() => window.__museum!.narrationTriggers!.director.visit.number);
  await outcome(page, n === 1 ? 'arr-03' : n === 2 ? 'arr-04' : 'arr-05');
  await page.waitForFunction(() => !window.__museum!.narration.isSpeaking, null, { timeout: 30_000 });
  await page.waitForTimeout(9000);
}

/** Proof that the line's audio started: the matching source started in a running context, the clock moved, and signal flowed. */
async function audible(page: Page, id: string, durationSeconds: number | null) {
  await page.waitForTimeout(1600);
  const started = await page.evaluate(() => (window as typeof window & { __started?: { duration: number | null; state: string; t0: number; t1: number | null; peak: number }[] }).__started ?? []);
  const match = started.filter((s) => durationSeconds !== null && s.duration !== null && Math.abs(s.duration - durationSeconds) < 0.01).at(-1) ?? null;
  const proof = match && { state: match.state, clockAdvanced: (match.t1 ?? match.t0) - match.t0, peakRms: match.peak };
  record(`AUDIBLE ${id}`, proof);
  expect(match, `${id}: no source started for this clip`).not.toBeNull();
  expect(proof!.clockAdvanced, `${id}: audio clock did not move`).toBeGreaterThan(0.3);
  expect(proof!.peakRms, `${id}: no signal`).toBeGreaterThan(0.005);
  return proof;
}

function trackClipRequests(page: Page): Map<string, { status: number; sha256: string | null }> {
  const fetched = new Map<string, { status: number; sha256: string | null }>();
  page.on('response', async (response) => {
    const m = narratorClip.exec(new URL(response.url()).pathname);
    if (!m) return;
    const body = response.status() === 200 ? await response.body().catch(() => null) : null;
    fetched.set(m[1], { status: response.status(), sha256: body ? sha(body) : null });
  });
  return fetched;
}

test.beforeAll(() => { record('RUN', { head: process.env.CANDIDATE_COMMIT ?? 'unset' }); });

test('build: exactly the published narration, nothing private', () => {
  expect(existsSync(join(dist, 'index.html')), 'run npm run build first').toBe(true);
  const files = filesUnder(dist).map((f) => relative(dist, f).replaceAll('\\', '/'));
  const shipped = new Map<string, { bytes: number; sha256: string }>();
  for (const file of files) {
    const m = narratorClip.exec(file);
    if (!m) continue;
    const bytes = readFileSync(join(dist, file));
    shipped.set(m[1], { bytes: bytes.length, sha256: sha(bytes) });
  }
  const mismatched = manifest.clips.filter((c) => shipped.get(c.id)?.sha256 !== c.sha256).map((c) => c.id);
  const extra = [...shipped.keys()].filter((id) => !byId.has(id));
  const wavs = files.filter((f) => /\.wav$/i.test(f));
  const worldLines = [...shipped.keys()].filter((id) => /^w\d\d-/.test(id));
  const textFiles = files.filter((f) => /\.(js|html|json|css|txt|webmanifest)$/.test(f));
  const preview = textFiles.filter((f) => readFileSync(join(dist, f), 'utf8').includes('narration-local'));
  const total = [...shipped.values()].reduce((n, s) => n + s.bytes, 0);
  record('BUNDLE', { clips: shipped.size, bytes: total, manifestClips: manifest.clips.length, manifestBytes: manifest.clips.reduce((n, c) => n + c.bytes, 0), checksumMismatches: mismatched, extra, wavs, worldLines, previewFiles: preview });
  expect({ mismatched, extra, wavs, worldLines, preview }).toEqual({ mismatched: [], extra: [], wavs: [], worldLines: [], preview: [] });
  expect(shipped.size).toBe(manifest.clips.length);
});

test('arrival: with sound on, walking in starts arr-01', async ({ page }) => {
  await instrument(page);
  const fetched = trackClipRequests(page);
  await visit(page);
  await soundOnDesktop(page);
  const moved = await walkIn(page);
  const arr01 = await outcome(page, 'arr-01');
  record('ARRIVAL arr-01', { outcome: arr01, moved, request: fetched.get('arr-01') ?? null });
  expect(arr01).toMatchObject({ audio: 'played', captioned: true });
  expect(fetched.get('arr-01')).toEqual({ status: 200, sha256: byId.get('arr-01')!.sha256 });
  await audible(page, 'arr-01', arr01.durationSeconds);
  expect(await subtitle(page)).toBe(byId.get('arr-01')!.caption);
});

test('Museum menu, desktop keyboard: Tab to the control, Enter starts ctl-07', async ({ page }) => {
  await instrument(page);
  await visit(page);
  await soundOnDesktop(page);
  await walkIn(page);
  await settle(page);
  const tools = page.getByRole('button', { name: 'Museum', exact: true });
  await expect(tools).toBeVisible();
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  let tabs = 0;
  while (tabs < 40 && !(await tools.evaluate((el) => el === document.activeElement))) { await page.keyboard.press('Tab'); tabs++; }
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog', { name: 'Museum', exact: true })).toBeVisible();
  const ctl07 = await outcome(page, 'ctl-07');
  record('MENU desktop-keyboard ctl-07', { outcome: ctl07, tabs });
  expect(ctl07).toMatchObject({ audio: 'played', captioned: true });
  await audible(page, 'ctl-07', ctl07.durationSeconds);
  await page.keyboard.press('Escape');
  await page.keyboard.down('w'); await page.waitForTimeout(200);
  const walking = await page.evaluate(() => window.__museum!.input.isDown('forward'));
  await page.keyboard.up('w');
  record('MENU desktop-keyboard walk-after-close', { focusOnControl: await tools.evaluate((el) => el === document.activeElement), walking });
  expect(walking).toBe(true);
});

test('Museum menu, desktop mouse: clicking the control starts ctl-07', async ({ page }) => {
  await instrument(page);
  await visit(page);
  await soundOnDesktop(page);
  await walkIn(page);
  await settle(page);
  await page.getByRole('button', { name: 'Museum', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Museum', exact: true })).toBeVisible();
  const ctl07 = await outcome(page, 'ctl-07');
  record('MENU desktop-mouse ctl-07', { outcome: ctl07 });
  expect(ctl07).toMatchObject({ audio: 'played', captioned: true });
  await audible(page, 'ctl-07', ctl07.durationSeconds);
});

test('Museum menu, EMULATED touch (not a physical device): a returning visitor with sound on hears ctl-07 on the first tap', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  try {
    const page = await context.newPage();
    await instrument(page);
    // First visit: turn sound on the touch way (Museum -> Settings). This visit's ctl-07 is spent silently.
    // A touch visitor arrives by dragging to look; Playwright cannot emulate that drag, so the welcome
    // is dismissed through the app (labelled: test hook).
    await visit(page);
    await page.evaluate(() => window.__museum!.dismissArrival());
    await page.getByRole('button', { name: 'Museum', exact: true }).tap();
    await page.getByRole('dialog', { name: 'Museum', exact: true }).getByRole('button', { name: 'Settings', exact: true }).tap();
    const volume = page.locator('#set-masterVolume');
    await expect(volume).toBeVisible();
    await volume.focus();
    for (let i = 0; i < 16; i++) await page.keyboard.press('ArrowRight');
    const firstVisit = await outcome(page, 'ctl-07');
    record('MENU emulated-touch first-visit ctl-07 (sound still off at the tap)', { outcome: firstVisit });
    // Fresh visit with the saved preference.
    await page.reload({ waitUntil: 'commit' });
    await page.waitForFunction(() => (window.__museum?.narration.lineCount ?? 0) > 0, null, { timeout: 90_000 });
    expect(await page.evaluate(() => window.__museum!.preferences.masterVolume)).toBeGreaterThan(0);
    await page.evaluate(() => window.__museum!.dismissArrival());   // test hook, as above
    await settle(page);
    await page.getByRole('button', { name: 'Museum', exact: true }).tap();
    const ctl07 = await outcome(page, 'ctl-07');
    record('MENU emulated-touch fresh-visit ctl-07', { outcome: ctl07 });
    expect(ctl07).toMatchObject({ audio: 'played', captioned: true });
    await audible(page, 'ctl-07', ctl07.durationSeconds);
  } finally {
    await context.close();
  }
});

test('passport: locked on a cold visit, P leaves it closed and silent; ctl-13 checked only through test-only panel access', async ({ page }) => {
  await instrument(page);
  await visit(page);
  await soundOnDesktop(page);
  await walkIn(page);
  await settle(page);
  const before = await startedCount(page);
  await page.keyboard.press('p');
  await page.waitForTimeout(1000);
  const afterP = {
    unlocked: await page.evaluate(() => window.__museum!.passport.unlockedUi),
    open: await page.evaluate(() => window.__museum!.ui.passport.isOpen),
    ctl13Outcomes: await page.evaluate(() => window.__museum!.narration.history.filter((h) => h.id === 'ctl-13').length),
    newSources: (await startedCount(page)) - before,
  };
  record('PASSPORT cold-visit P', afterP);
  expect(afterP).toEqual({ unlocked: false, open: false, ctl13Outcomes: 0, newSources: 0 });
  // Internal wiring only: no production visitor can open the passport today.
  await page.evaluate(() => window.__museum!.ui.passport.open());
  const ctl13 = await outcome(page, 'ctl-13');
  record('PASSPORT test-hook ctl-13 (internal wiring, not a visitor route)', { outcome: ctl13 });
  expect(ctl13).toMatchObject({ audio: 'played' });
  await audible(page, 'ctl-13', ctl13.durationSeconds);
});

test('sound off by default: arrival is caption only, nothing fetched or started, movement unaffected', async ({ page }) => {
  await instrument(page);
  const fetched = trackClipRequests(page);
  await visit(page);
  expect(await page.evaluate(() => window.__museum!.preferences.masterVolume)).toBe(0);
  const moved = await walkIn(page);
  const arr01 = await outcome(page, 'arr-01');
  await page.waitForTimeout(1000);
  const evidence = { outcome: arr01, caption: await subtitle(page), request: fetched.get('arr-01') ?? null, sourcesStarted: await startedCount(page), moved };
  record('MUTED default arr-01', evidence);
  expect(['muted', 'unavailable']).toContain(arr01.audio);
  expect(evidence.caption).toBe(byId.get('arr-01')!.caption);
  expect(evidence.request).toBeNull();
  expect(evidence.sourcesStarted).toBe(0);
  expect(moved).toBeGreaterThan(0.2);
});

test('missing clip, then muted: caption only, no playback, movement unaffected', async ({ page }) => {
  await instrument(page);
  const fetched = trackClipRequests(page);
  await page.route(/\/assets\/arr-02-[A-Za-z0-9_-]+\.m4a$/, (route) => route.fulfill({ status: 404, body: '' }));
  await visit(page);
  await soundOnDesktop(page);
  await walkIn(page);
  await settle(page);
  await page.waitForTimeout(1600);

  // Missing: the published arr-02 answers 404 (test-only route); the line is triggered through the test hook.
  const beforeMissing = await startedCount(page);
  await page.keyboard.down('w');
  await page.evaluate(() => { void window.__museum!.narration.play('arr-02'); });
  const arr02 = await outcome(page, 'arr-02');
  await page.waitForTimeout(400);
  const walkingMissing = await page.evaluate(() => window.__museum!.input.isDown('forward'));
  await page.keyboard.up('w');
  const missing = { outcome: arr02, caption: await subtitle(page), request: fetched.get('arr-02') ?? null, newSources: (await startedCount(page)) - beforeMissing, walking: walkingMissing };
  record('MISSING arr-02', missing);
  expect(arr02).toMatchObject({ audio: 'failed', captioned: true });
  expect(missing.caption).toBe(byId.get('arr-02')!.caption);
  expect(missing.newSources).toBe(0);
  expect(walkingMissing).toBe(true);

  // Muted after sound was on: Overall volume back to 0 with the keyboard.
  await page.keyboard.press('o');
  await page.locator('#set-masterVolume').focus();
  await page.keyboard.press('Home');
  await page.keyboard.press('Escape');
  const beforeMuted = await startedCount(page);
  await page.evaluate(() => { void window.__museum!.narration.play('arr-03'); });
  const arr03 = await outcome(page, 'arr-03');
  const muted = { outcome: arr03, caption: await subtitle(page), request: fetched.get('arr-03') ?? null, newSources: (await startedCount(page)) - beforeMuted };
  record('MUTED after-on arr-03', muted);
  expect(arr03).toMatchObject({ audio: 'muted', captioned: true });
  expect(muted.caption).toBe(byId.get('arr-03')!.caption);
  expect(muted.request).toBeNull();
  expect(muted.newSources).toBe(0);
});

test('movement between places: the Ancient Tree line plays from preloaded audio about a dwell after arriving, with no download on arrival', async ({ page }) => {
  await instrument(page);
  const requestedAt = new Map<string, number>();
  page.on('request', (request) => {
    const m = narratorClip.exec(new URL(request.url()).pathname);
    if (m && !requestedAt.has(m[1])) requestedAt.set(m[1], Date.now());
  });
  await visit(page);
  await soundOnDesktop(page);
  await walkIn(page);
  await settle(page);
  const preload = await page.evaluate(() => window.__museum!.narrationPreloader.status);
  // Moving the visitor to the tree is a test hook (teleport); the cue fires from the real place logic.
  const enteredAt = Date.now();
  const pageEnteredAt = await page.evaluate(() => {
    window.__museum!.player.teleport([57 + 6, -0.3, -84], Math.PI / 2);
    return performance.now();
  });
  const tre01 = await outcome(page, 'tre-01');
  const started = await page.evaluate(() => (window as typeof window & { __startedAt?: number }).__startedAt ?? null);
  record('MOVE ancient-tree tre-01', { outcome: tre01, preload, requestedBeforeArrival: (requestedAt.get('tre-01') ?? Infinity) < enteredAt, msFromEntryToStart: started === null ? null : Math.round(started - pageEnteredAt) });
  expect(tre01).toMatchObject({ audio: 'played', captioned: true });
  expect(requestedAt.get('tre-01'), 'tre-01 must be downloaded before the visitor reaches the tree').toBeLessThan(enteredAt);
  await audible(page, 'tre-01', tre01.durationSeconds);
});

test('rapid competing triggers: map and settings 150 ms apart give one line, the other is dropped, not queued', async ({ page }) => {
  await instrument(page);
  await visit(page);
  await soundOnDesktop(page);
  await walkIn(page);
  await settle(page);
  const before = await startedCount(page);
  await page.keyboard.press('m');
  await page.waitForTimeout(150);
  await page.keyboard.press('Escape');
  await page.keyboard.press('o');
  await page.waitForTimeout(12_000);                       // longer than the gap and the event lifetime
  const result = await page.evaluate(() => {
    const app = window.__museum!;
    const ids = ['arr-13', 'arr-14'];
    return {
      outcomes: app.narration.history.filter((h) => ids.includes(h.id)).map((h) => `${h.id}:${h.audio}`),
      dropped: app.narrationTriggers!.director.decisions.filter((d) => ids.includes(d.id) && d.result === 'dropped').map((d) => `${d.id}:${d.reason}`),
    };
  });
  const newSources = (await startedCount(page)) - before;
  record('COMPETING map+settings', { ...result, newSources });
  expect(result.outcomes).toHaveLength(1);
  expect(result.dropped).toHaveLength(1);
  expect(newSources).toBe(1);
  await page.keyboard.press('Escape');
});


type StartedRecord = { duration: number | null; state: string; t0: number; t1: number | null; peak: number };
const startedList = (page: Page) => page.evaluate(() => (window as typeof window & { __started?: StartedRecord[] }).__started ?? []);

test('ready before entry: a cold sound-on visit enters, the network is cut at once, and an early then a farther cue still play', async ({ page, context }) => {
  await instrument(page);
  const clipRequests: { id: string; at: number; ok: boolean }[] = [];
  page.on('requestfinished', (r) => { const m = narratorClip.exec(new URL(r.url()).pathname); if (m) clipRequests.push({ id: m[1], at: Date.now(), ok: true }); });
  page.on('requestfailed', (r) => { const m = narratorClip.exec(new URL(r.url()).pathname); if (m) clipRequests.push({ id: m[1], at: Date.now(), ok: false }); });
  const loadedAt = Date.now();
  await visit(page);
  await soundOnDesktop(page);
  // The route audio must already be there before entry: wait no longer than it takes to turn sound on and enter.
  const before = await page.evaluate(() => window.__museum!.narrationPreloader.status);
  record('READY before entry', { msSinceLoad: Date.now() - loadedAt, preload: before && { ready: before.ready, bytes: before.bytes, failed: before.failed } });
  expect(before, 'preload not finished by the time the visitor can enter').not.toBeNull();
  expect(before!.failed).toEqual([]);

  await page.keyboard.down('w');
  await page.waitForFunction(() => window.__museum!.arrivalEntered, null, { timeout: 20_000 });
  await context.setOffline(true);                                   // the network is gone right after entry
  const cutAt = Date.now();
  await page.keyboard.up('w');
  const arr01 = await outcome(page, 'arr-01');
  record('OFFLINE arr-01', { outcome: arr01 });
  expect(arr01).toMatchObject({ audio: 'played' });

  // Early cue: the plaza in front of the doors. Farther cue: the Ancient Tree. (Teleport = test hook.)
  await page.waitForTimeout(11_000);
  await page.evaluate(() => window.__museum!.player.teleport([0, 0.2, 140], Math.PI));
  const plz01 = await outcome(page, 'plz-01');
  record('OFFLINE early plz-01', { outcome: plz01 });
  await page.waitForTimeout(9_000);
  await page.evaluate(() => window.__museum!.player.teleport([57 + 6, -0.3, -84], Math.PI / 2));
  const tre01 = await outcome(page, 'tre-01');
  record('OFFLINE farther tre-01', { outcome: tre01 });
  const afterCut = clipRequests.filter((r) => r.at >= cutAt);
  const decoded = await page.evaluate(() => window.__museum!.audio.assetLoader.cachedBufferCount);
  record('OFFLINE requests-after-cut / decoded buffers', { afterCut, decoded });
  expect(plz01).toMatchObject({ audio: 'played' });
  expect(tre01).toMatchObject({ audio: 'played' });
  await audible(page, 'tre-01', tre01.durationSeconds);
  expect(afterCut).toEqual([]);                                     // nothing needed the network
  expect(decoded).toBeLessThanOrEqual(2);                           // decoded audio stays bounded
  await context.setOffline(false);
});

test('one narrator; the soundtrack keeps playing, dips only while a line is audible, and returns to the current volume', async ({ page }) => {
  await instrument(page);
  await visit(page);
  await soundOnDesktop(page);
  // Ambience up too, with the keyboard in Settings.
  await page.keyboard.press('o');
  await page.locator('#set-ambienceVolume').focus();
  for (let i = 0; i < 12; i++) await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Escape');
  const level = () => page.evaluate(() => ({ ambience: window.__museum!.audio.buses.ambience?.gain.value ?? null, pref: window.__museum!.preferences.ambienceVolume, running: window.__museum!.audio.isRunning, ducked: window.__museum!.audio.narrationDucked }));
  await walkIn(page);
  await page.waitForFunction(() => window.__museum!.narration.isSpeaking, null, { timeout: 15_000 });
  await page.waitForTimeout(900);
  const during = await level();
  // Change the ambience volume while the line plays (Settings, keyboard).
  await page.keyboard.press('o');
  await page.locator('#set-ambienceVolume').focus();
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !window.__museum!.narration.isSpeaking, null, { timeout: 30_000 });
  await page.waitForTimeout(1500);
  const after = await level();
  const started = await startedList(page);
  const overlaps = started.slice(1).filter((s, i) => started[i].duration !== null && s.t0 < started[i].t0 + started[i].duration! - 0.05).length;
  record('SOUNDTRACK', { during, after, starts: started.length, overlaps });
  expect(during.running).toBe(true);
  expect(during.ducked).toBe(true);
  expect(during.ambience!).toBeCloseTo(during.pref * 0.5, 2);
  expect(after.ducked).toBe(false);
  expect(after.ambience!).toBeCloseTo(after.pref, 2);                // back to the visitor's current volume
  expect(after.pref).not.toBeCloseTo(during.pref, 2);
  expect(after.running).toBe(true);
  expect(overlaps).toBe(0);
});

test('tab switch: nothing is said while hidden, and nothing stale after returning', async ({ page, context }) => {
  await instrument(page);
  await visit(page);
  await soundOnDesktop(page);
  await walkIn(page);
  await settle(page);
  const other = await context.newPage();
  await other.goto('about:blank');
  await other.bringToFront();
  await page.waitForTimeout(1000);
  const hidden = await page.evaluate(() => document.visibilityState);
  if (hidden !== 'hidden') {
    record('TAB switch not emulated by this browser; skipped', { visibility: hidden });
    test.skip(true, 'this browser does not report the tab as hidden');
  }
  const before = (await startedList(page)).length;
  const historyBefore = await page.evaluate(() => window.__museum!.narration.history.length);
  await page.waitForTimeout(15_000);
  const whileHidden = (await startedList(page)).length - before;
  await page.bringToFront();
  await page.waitForTimeout(12_000);
  const afterReturn = await page.evaluate((n) => window.__museum!.narration.history.slice(n).map((h) => `${h.id}:${h.audio}`), historyBefore);
  record('TAB switch', { whileHidden, linesAfterSwitch: afterReturn });
  expect(whileHidden).toBe(0);
  // Only the tab-return line may speak; nothing from before the switch plays late.
  expect(afterReturn.filter((x) => !x.startsWith('saf-05:'))).toEqual([]);
  await other.close();
});

/** Test hook (as in cinema.e2e): prepare and enter the interior, then dismiss the welcome. */
async function enterInteriorByHook(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const a = window.__museum!;
    await a.worldDirector.prepareInterior();
    for (let i = 0; i < 400 && !a.interiorWorld?.streaming.telemetry.prewarmReady; i++) await new Promise((r) => setTimeout(r, 40));
    if (!(await a.switchToInterior())) throw new Error('interior not entered');
    a.dismissArrival();
  });
}

test('south wing: entering, halfway and the end, read from the entrance toward the rotunda', async ({ page }) => {
  await instrument(page);
  await visit(page);
  await soundOnDesktop(page);
  await enterInteriorByHook(page);
  await settle(page);
  // Points along the south wing slab, by the visitor's progress from the entrance (0) to the rotunda (1).
  const slab = ZONES.find((z) => z.id === 'south')!.shapes.find((s) => s.kind === 'slab');
  if (!slab || slab.kind !== 'slab') throw new Error('south wing slab missing');
  const point = (progress: number): [number, number, number] => {
    const along = slab.alongMax - progress * (slab.alongMax - slab.alongMin);
    return [slab.dir[0] * along, slab.yMin + 0.1, slab.dir[2] * along];
  };
  const visitAt = async (progress: number, id: string) => {
    await page.evaluate((p) => window.__museum!.player.teleport(p), point(progress));
    const o = await outcome(page, id);
    record(`SOUTH ${id} at progress ${progress}`, { outcome: o, zone: await page.evaluate(() => window.__museum!.currentZone) });
    expect(o).toMatchObject({ audio: 'played' });
    await audible(page, id, o.durationSeconds);
    await page.waitForTimeout(9000);
  };
  await visitAt(0.2, 'sou-01');
  await visitAt(0.55, 'sou-05');
  await visitAt(0.93, 'sou-06');
});

test('lgt-05: looking away from the turning beam never fires it; looking toward it does (teleport = test hook)', async ({ page }) => {
  await instrument(page);
  await visit(page);
  await soundOnDesktop(page);
  await walkIn(page);
  await settle(page);
  await page.evaluate(() => window.__museum!.player.teleport([176 + 5, 11.7, 152]));
  // Hold the view directly away from the nearer beam point, following the beam as it turns.
  const aim = (toward: boolean) => page.evaluate((t) => {
    const a = window.__museum!;
    const w = window as typeof window & { __aim?: number };
    if (w.__aim) clearInterval(w.__aim);
    w.__aim = window.setInterval(() => {
      const p = a.player.position;
      const pts = a.exteriorWorld.lighthouse.beamPoints(8);
      const near = pts.map(([x, , z]) => ({ x, z, d: Math.hypot(x - p.x, z - p.z) })).sort((m, n) => m.d - n.d)[0];
      const dx = (near.x - p.x) * (t ? 1 : -1), dz = (near.z - p.z) * (t ? 1 : -1);
      a.player.yaw = Math.atan2(-dx, -dz);
    }, 50);
  }, toward);
  await aim(false);
  await page.waitForTimeout(25_000);
  const away = await page.evaluate(() => window.__museum!.narration.history.some((h) => h.id === 'lgt-05'));
  record('BEAM looking away (25 s)', { lgt05: away });
  expect(away).toBe(false);
  await aim(true);
  const lgt05 = await outcome(page, 'lgt-05');
  record('BEAM looking toward', { outcome: lgt05 });
  expect(lgt05).toMatchObject({ audio: 'played' });
  await audible(page, 'lgt-05', lgt05.durationSeconds);
  await page.evaluate(() => { const w = window as typeof window & { __aim?: number }; if (w.__aim) clearInterval(w.__aim); });
});

test('a delayed reply expires when the visitor closes the panel before the narrator is free', async ({ page }) => {
  await instrument(page);
  await visit(page);
  await soundOnDesktop(page);
  await walkIn(page);
  await page.waitForFunction(() => window.__museum!.narration.isSpeaking, null, { timeout: 15_000 });
  await page.keyboard.press('m');                    // map opened while arr-01 speaks
  await page.waitForTimeout(600);
  await page.keyboard.press('Escape');               // and closed again before it ends
  await page.waitForTimeout(15_000);
  const r = await page.evaluate(() => ({
    said: window.__museum!.narration.history.some((h) => h.id === 'arr-13'),
    dropped: window.__museum!.narrationTriggers!.director.decisions.find((d) => d.id === 'arr-13') ?? null,
  }));
  record('DELAYED reply after closing the map', r);
  expect(r.said).toBe(false);
  expect(r.dropped?.reason).toBe('no longer relevant');
});

/**
 * Walk to (x, z) with real keys only: Q/E turn (keyboard look), W walks, Shift sprints.
 * Reading the player's position and view is observation, not a hook. Throws with the
 * position reached if the visitor stalls, so a failure says where the walk got to.
 */
async function walkTo(page: Page, target: readonly [number, number], label: string, timeoutMs = 90_000): Promise<void> {
  const started = Date.now();
  let check = { x: Infinity, z: Infinity, at: Date.now() };
  let turnLeftKey = 'q';
  await page.keyboard.down('Shift');
  try {
    for (;;) {
      const s = await page.evaluate(() => {
        const a = window.__museum!;
        const d = a.camera.getWorldDirection(a.camera.position.clone());
        return { x: a.player.position.x, z: a.player.position.z, fx: d.x, fz: d.z };
      });
      const dx = target[0] - s.x, dz = target[1] - s.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 1.5) return;
      if (Date.now() - started > timeoutMs) throw new Error(`${label}: timed out at (${s.x.toFixed(1)}, ${s.z.toFixed(1)}), ${dist.toFixed(1)} m short`);
      if (Date.now() - check.at > 5000) {
        if (Math.hypot(s.x - check.x, s.z - check.z) < 0.5) throw new Error(`${label}: stalled at (${s.x.toFixed(1)}, ${s.z.toFixed(1)}), ${dist.toFixed(1)} m short`);
        check = { x: s.x, z: s.z, at: Date.now() };
      }
      const len = Math.hypot(s.fx, s.fz) || 1;
      const fx = s.fx / len, fz = s.fz / len;
      const angle = Math.atan2(fz * dx - fx * dz, fx * dx + fz * dz);
      if (Math.abs(angle) > 0.25) {
        await page.keyboard.up('w');
        const key = angle > 0 ? turnLeftKey : (turnLeftKey === 'q' ? 'e' : 'q');
        await page.keyboard.down(key);
        await page.waitForTimeout(Math.min(350, (Math.abs(angle) / ((110 * Math.PI) / 180)) * 1000));
        await page.keyboard.up(key);
        const after = await page.evaluate(() => { const a = window.__museum!; const d = a.camera.getWorldDirection(a.camera.position.clone()); return { fx: d.x, fz: d.z }; });
        const l2 = Math.hypot(after.fx, after.fz) || 1;
        const angle2 = Math.atan2((after.fz / l2) * dx - (after.fx / l2) * dz, (after.fx / l2) * dx + (after.fz / l2) * dz);
        if (Math.abs(angle2) > Math.abs(angle) + 0.05) turnLeftKey = turnLeftKey === 'q' ? 'e' : 'q';   // learned the turn direction
      } else {
        await page.keyboard.down('w');
        await page.waitForTimeout(150);
      }
    }
  } finally {
    for (const k of ['w', 'q', 'e', 'Shift']) await page.keyboard.up(k);
  }
}

test('ordinary cold visitor, no hooks: entry waits for held route audio, then offline the early and farther cues play', async ({ page, context }) => {
  test.setTimeout(420_000);
  await instrument(page);
  const clipRequests: { id: string; at: number; ok: boolean }[] = [];
  page.on('requestfinished', (r) => { const m = narratorClip.exec(new URL(r.url()).pathname); if (m) clipRequests.push({ id: m[1], at: Date.now(), ok: true }); });
  page.on('requestfailed', (r) => { const m = narratorClip.exec(new URL(r.url()).pathname); if (m) clipRequests.push({ id: m[1], at: Date.now(), ok: false }); });
  // Hold one required route clip (the arrival line) until released.
  let release!: () => void;
  const released = new Promise<void>((r) => { release = r; });
  await page.route(/\/assets\/arr-01-[A-Za-z0-9_-]+\.m4a$/, async (route) => { await released; await route.continue(); });

  await visit(page);
  await soundOnDesktop(page);
  // Try to enter (walk) while the arrival audio is still held.
  await page.keyboard.down('w'); await page.waitForTimeout(1500); await page.keyboard.up('w');
  const held = await page.evaluate(() => ({
    entered: window.__museum!.arrivalEntered,
    preparingShown: !(document.querySelector('.cinematic-arrival__preparing') as HTMLElement | null)?.hidden,
    preload: window.__museum!.narrationPreloader.status,
    lines: window.__museum!.narration.history.length,
  }));
  record('ORDINARY entry attempt while held', held);
  expect(held).toMatchObject({ entered: false, preparingShown: true, preload: null, lines: 0 });

  release();
  await page.waitForFunction(() => window.__museum!.narrationPreloader.status !== null, null, { timeout: 30_000 });
  await page.keyboard.down('w'); await page.waitForTimeout(400); await page.keyboard.up('w');
  await page.waitForFunction(() => window.__museum!.arrivalEntered, null, { timeout: 15_000 });
  await context.setOffline(true);                                  // network gone right after entry
  const cutAt = Date.now();
  const arr01 = await outcome(page, 'arr-01');
  record('ORDINARY arr-01 after release', { outcome: arr01, preload: await page.evaluate(() => window.__museum!.narrationPreloader.status) });
  expect(arr01).toMatchObject({ audio: 'played' });
  await audible(page, 'arr-01', arr01.durationSeconds);

  // Let the arrival lines finish, then walk (real keys) to the waymarkers, then along the path to the lighthouse.
  await outcome(page, 'arr-10');
  await page.waitForTimeout(9000);
  await walkTo(page, [5.6, 187.2], 'to the waymarkers');
  const plz03 = await outcome(page, 'plz-03');
  record('ORDINARY early plz-03 (walked)', { outcome: plz03 });
  expect(plz03).toMatchObject({ audio: 'played' });
  await audible(page, 'plz-03', plz03.durationSeconds);
  for (const [i, p] of ([[10, 183], [24, 170], [44, 150], [44, 142], [70, 144], [100, 139], [128, 141], [148, 152], [163, 152]] as const).entries()) {
    await walkTo(page, p, `path point ${i + 1} (${p[0]}, ${p[1]})`);
  }
  const lgt01 = await outcome(page, 'lgt-01');
  record('ORDINARY farther lgt-01 (walked)', { outcome: lgt01 });
  expect(lgt01).toMatchObject({ audio: 'played' });
  await audible(page, 'lgt-01', lgt01.durationSeconds);

  const started = await startedList(page);
  const overlaps = started.slice(1).filter((s, i) => started[i].duration !== null && s.t0 < started[i].t0 + started[i].duration! - 0.05).length;
  const afterCut = clipRequests.filter((r) => r.at >= cutAt);
  const decoded = await page.evaluate(() => window.__museum!.audio.assetLoader.cachedBufferCount);
  record('ORDINARY offline totals', { afterCut, decoded, overlaps, lines: await page.evaluate(() => window.__museum!.narration.history.map((h) => `${h.id}:${h.audio}`)) });
  expect(afterCut).toEqual([]);
  expect(decoded).toBeLessThanOrEqual(2);
  expect(overlaps).toBe(0);
  await context.setOffline(false);
});
