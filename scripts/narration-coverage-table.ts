// Writes docs/plans/NARRATION_COVERAGE.md from src/content/narrationScript.ts:
// every script ID with its intended moment, the code that fires it, its
// reachability, and which tests assert that exact line.
//   npx vite-node scripts/narration-coverage-table.ts
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { NARRATION_SCRIPT, type NarrationEntry, type NarrationTrigger } from '../src/content/narrationScript';

const SCRIPT = 'docs/plans/NARRATOR_SCRIPT_250_20261201.md';
const OUT = 'docs/plans/NARRATION_COVERAGE.md';
const moments = new Map<string, { n: number; moment: string }>();
for (const line of readFileSync(SCRIPT, 'utf8').split('\n')) {
  const m = /^(\d+)\. `([a-z0-9-]+)` · (.+) — ".*"$/.exec(line);
  if (m) moments.set(m[2], { n: Number(m[1]), moment: m[3] });
}
const testFiles = readdirSync('tests').filter((f) => /^narration-.*\.test\.ts$/.test(f));
const testText = new Map(testFiles.map((f) => [f, readFileSync(`tests/${f}`, 'utf8')]));
const evidence = (id: string) => testFiles.filter((f) => testText.get(f)!.includes(`'${id}'`)).map((f) => f.replace('.test.ts', '')).join(', ');

const SOURCE: Record<NarrationTrigger['kind'], string> = {
  event: 'event', place: 'place (NarrationTriggers)', stay: 'stay (NarrationTriggers)', leave: 'leave (NarrationTriggers)',
  after: 'after', look: 'look (camera pitch)', face: 'face (camera direction)', centre: 'rotunda centre',
  'wing-exhibit': 'interaction focus', 'since-arrival': 'since arrival', stuck: 'stuck (input vs movement)', 'quiet-cinema': 'cinema film state',
  loop: 'loop (angle swept around the centre)', 'wing-progress': 'wing progress (direction of travel)',
  idle: 'idle (rotating; 90 s foreground inactivity, at most every 5 min)',
  'exhibit-reach': 'exhibit in interaction reach', 'replay-key': 'replay key L (first press)',
};
const EVENT_SOURCE: Record<string, string> = {
  arrival: 'App.onArrivalEntered', 'move-start': 'NarrationTriggers (input)', jump: 'UILayer (input jump)', 'double-jump': 'NarrationTriggers (PlayerController.airJumpsInUse)',
  sprint: 'NarrationTriggers (input run)', 'tab-return': 'App lifecycle (visible)', 'hot-dog-served': 'NarrationTriggers (HotDogMan.serveCount)',
  stamp: 'UILayer.syncPocketState', 'sound-on': 'UILayer.applyPreferences (volume raised from 0)', 'exhibit-read-to-end': 'DeepPanel (scrolled to the end)', 'shooting-star': 'NarrationTriggers (NightSkyLife star within 40° of view)', 'quality-auto-lowered': 'NarrationTriggers (AdaptiveResolution at its floor)', 'film-ended': 'NarrationTriggers (cinema state)', 'film-left': 'NarrationTriggers (cinema state)',
  'cinema-preshow': 'UILayer (cinema programme opened)', 'cinema-preshow-later': 'UILayer (cinema programme opened)',
};

function describe(t: NarrationTrigger): string {
  switch (t.kind) {
    case 'event': return `\`${t.event}\`${t.nth ? ` #${t.nth}` : ''}${t.visit ? ` (${t.visit} visit)` : ''}${t.place ? ` in \`${t.place}\`` : ''} — ${EVENT_SOURCE[t.event] ?? (t.event.startsWith('open:') || t.event.startsWith('exhibit') ? 'UILayer (panel opened/closed)' : 'UILayer.applyPreferences')}`;
    case 'place': return `in \`${t.place}\`${t.when === 'return' ? ', back after 2 min away' : t.nth ? `, entry #${t.nth} this visit` : t.wingsSeen ? `, after ${t.wingsSeen} wings` : ', first time'}`;
    case 'stay': return `${t.still ? 'still ' : ''}in \`${t.place}\` for ${t.seconds} s${t.noServe ? ' without buying' : ''}`;
    case 'leave': return `leaving \`${t.place}\`${t.afterServe ? ' after buying' : ''}`;
    case 'after': return `${t.seconds} s after \`${t.line}\`${t.place ? ` while in \`${t.place}\`` : ''}`;
    case 'look': return `looking ${t.pitch} in \`${t.place}\` for ${t.seconds} s`;
    case 'stuck': return `pressing to move without moving for ${t.seconds} s${t.place ? ` in \`${t.place}\`` : ''}`;
    case 'exhibit-reach': return `exhibit \`${t.exhibit}\` in reach (${t.wing} wing)`;
    case 'loop': return `${t.degrees}° round \`${t.place}\` in one stay`;
    case 'wing-progress': return `${Math.round(t.fraction * 100)}% along the \`${t.wing}\` wing`;
    case 'face': return `facing ${t.target} from \`${t.place}\` (±${t.withinDeg}°${t.minDistance ? `, ≥${t.minDistance} m away` : ''})`;
    default: return SOURCE[t.kind];
  }
}

function row(e: NarrationEntry): string {
  const m = moments.get(e.id)!;
  const cell = (s: string) => s.replace(/\|/g, '\\|');
  let code = '';
  let reach = '';
  switch (e.status) {
    case 'wired': code = describe(e.trigger); reach = 'reachable'; break;
    case 'gated': code = e.trigger ? describe(e.trigger) : '—'; reach = `gated: ${e.gate}`; break;
    case 'feature': code = '—'; reach = `feature not built: ${e.feature}`; break;
    case 'alternate': code = '—'; reach = `alternate of "${e.of}": ${e.missing}`; break;
    case 'blocked': code = '—'; reach = `blocked: ${e.missing}`; break;
  }
  // narration-sweep drives every wired line from its own trigger (play once, then not again).
  const tests = [e.status === 'wired' ? 'narration-sweep' : '', evidence(e.id)].filter(Boolean).join(', ');
  return `| ${m.n} | \`${e.id}\` | ${cell(m.moment)} | ${e.status} | ${cell(code)} | ${cell(reach)} | ${tests || '—'} |`;
}

const counts = Object.fromEntries((['wired', 'gated', 'feature', 'alternate', 'blocked'] as const).map((s) => [s, NARRATION_SCRIPT.filter((e) => e.status === s).length]));
const ordered = [...NARRATION_SCRIPT].sort((a, b) => moments.get(a.id)!.n - moments.get(b.id)!.n);
writeFileSync(OUT, `# Narration coverage

Generated by \`npx vite-node scripts/narration-coverage-table.ts\` from \`src/content/narrationScript.ts\`. Do not edit by hand.

**Counts:** ${counts.wired} wired and reachable · ${counts.gated} wired or held behind a closed gate · ${counts.feature} waiting for a feature · ${counts.alternate} alternate takes, not separate cues · ${counts.blocked} blocked. Total ${NARRATION_SCRIPT.length}.

**Rules applied to every line:**
- one narrator museum-wide;
- at least 8 s between lines;
- a 1.5 s dwell before place lines, and place lines speak only within 20 s of arriving;
- events expire after 2.5 s, and follow-ups expire too: nothing stale is queued;
- once per visit, counted only when delivered;
- "back" lines need 2 minutes away;
- silent while a film plays.

**Test evidence:** \`narration-sweep\` plays every wired line under its own condition and checks it doesn't repeat; the other tests name the line directly. The cold production walkthrough is listed separately in the checkpoint.

| # | ID | Intended moment (script) | Status | Fired by | Reachability | Tests naming it |
|---|---|---|---|---|---|---|
${ordered.map(row).join('\n')}
`);
console.log(`wrote ${OUT}`, counts);
