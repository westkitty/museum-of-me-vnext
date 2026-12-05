import { describe, expect, it } from 'vitest';
import { NarrationDirector, type NarrationMemoryState, type NarrationSnapshot } from '../src/audio/NarrationDirector';
import { NARRATION_BY_ID, NARRATION_SCRIPT, type NarrationEntry, type NarrationPlace, type NarrationTrigger } from '../src/content/narrationScript';

// Every wired line, driven by a minimal scenario built from its own trigger:
// it must play under its condition, and play once per visit even if the scenario repeats.
const WINGS: NarrationPlace[] = ['north', 'south', 'east', 'west', 'media', 'infra'];
const DAY = 86_400_000;

interface World { t: number; wall: number; said: string[]; d: NarrationDirector; extra: Partial<NarrationSnapshot> }

function world(visits = 0, mem: Partial<NarrationMemoryState> = {}, how: (id: string) => string = () => 'played'): World {
  const said: string[] = [];
  let state: NarrationMemoryState | null = visits || mem.seen ? { visits, lastActiveAt: 0, seen: [], lastLeft: {}, ...mem } : null;
  const w: World = { t: 0, wall: visits ? DAY : 0, said, d: null as unknown as NarrationDirector, extra: {} };
  w.d = new NarrationDirector(NARRATION_SCRIPT, {
    has: () => true,
    isSpeaking: false,
    say: (id) => { said.push(id); return Promise.resolve({ audio: how(id), captioned: true }); },
  }, { load: () => state, save: (s) => { state = s; } }, { wallClock: () => w.wall });
  return w;
}

const base = (now: number, places: NarrationPlace[] = [], extra: Partial<NarrationSnapshot> = {}): NarrationSnapshot =>
  ({ now, places: new Set(places), pitch: 0, moving: true, facing: {}, rotundaCentreDistance: null, wingExhibit: null, stuckSeconds: 0, serves: 0, ...extra });

async function hold(w: World, seconds: number, places: NarrationPlace[] = [], extra: Partial<NarrationSnapshot> = {}) {
  const end = w.t + seconds;
  while (w.t < end) { w.t += 0.25; w.wall += 250; w.d.update(base(w.t, places, { ...w.extra, ...extra })); await Promise.resolve(); }
}

/** Play out the trigger's condition once. */
async function scenario(w: World, t: NarrationTrigger): Promise<void> {
  switch (t.kind) {
    case 'event':
      for (let i = 0; i < (t.nth ?? 1); i++) { w.d.report(t.event, w.t); await hold(w, 18, t.place ? [t.place] : []); } // repeats spaced past a follow-up
      return;
    case 'place':
      if (t.wingsSeen) for (const wing of WINGS.slice(0, t.wingsSeen)) { await hold(w, 2, [wing]); await hold(w, 1); }
      for (let i = 1; i < (t.nth ?? 1); i++) { await hold(w, 2, [t.place]); await hold(w, 1); }
      return hold(w, 19, [t.place]);
    case 'stay': {
      const extra = { moving: !t.still, serves: 0 };
      return hold(w, t.seconds + 9, t.place === 'anywhere' ? [] : [t.place], extra);
    }
    case 'leave':
      // Stay long enough for the place's own entry line and the gap after it.
      await hold(w, 12, [t.place], { serves: 0 });
      if (t.afterServe) await hold(w, 1, [t.place], { serves: 1 });
      return hold(w, 2, [], { serves: t.afterServe ? 1 : 0 });
    case 'after': {
      const before = NARRATION_BY_ID.get(t.line)!;
      await scenario(w, (before as Extract<NarrationEntry, { status: 'wired' }>).trigger);
      const who = t.orientation === 'reduced-motion' ? { reducedMotion: true } : t.orientation === 'touch' ? { inputMode: 'touch' as const } : {};
      return hold(w, t.orientation ? t.seconds + 4 : 9, t.place ? [t.place] : [], who);
    }
    // Long enough for a place's scripted follow-ups (e.g. lag-02, lag-03) to speak first.
    case 'look': return hold(w, t.seconds + 25, [t.place], { pitch: t.pitch === 'up' ? 0.9 : -0.9 });
    case 'face': return hold(w, (t.seconds ?? 1.5) + 30, [t.place], { facing: { [t.target]: { angleDeg: 0, distance: (t.minDistance ?? 0) + 10 } }, reducedMotion: t.reducedMotion ?? false });
    case 'centre': return hold(w, 10, ['rotunda'], { rotundaCentreDistance: 0.5 });
    case 'wing-exhibit': return hold(w, 10, [t.wing], { wingExhibit: t.wing });
    case 'since-arrival': return hold(w, 40);
    // Long enough for ctl-06 (the general bump) and the place's own entry line and follow-ups (lag-01..lag-03) to speak first.
    case 'stuck': return hold(w, 45, t.place ? [t.place] : [], { stuckSeconds: t.seconds + 1 });
    case 'loop': return hold(w, 19, [t.place], { loops: { [t.place]: t.degrees + 5 } });
    case 'wing-progress': return hold(w, 19, [t.wing], { wingProgress: t.fraction + 0.05 });
    case 'quiet-cinema': return hold(w, t.seconds + 9, ['cinema'], { filmPlaying: false });
    case 'idle': return hold(w, t.every + 2, [], { idleSeconds: t.seconds + 5, moving: false });
    case 'exhibit-reach': return hold(w, 30, [t.wing], { focusExhibit: t.exhibit });
    case 'replay-key': w.d.requestReplay(w.t); return hold(w, 9);
  }
}

/** Memory a line needs: returning visitors and places already seen long ago. */
function setupFor(t: NarrationTrigger): [number, Partial<NarrationMemoryState>] {
  if (t.kind === 'event' && t.visit === 'second') return [1, {}];
  if (t.kind === 'event' && t.visit === 'third-plus') return [3, {}];
  if (t.kind === 'event' && t.visit === 'away-7-days') return [1, { lastActiveAt: -9 * DAY }];
  if (t.kind === 'place' && t.when === 'return') return [1, { seen: [t.place], lastLeft: { [t.place]: -DAY } }];
  return [0, {}];
}

const wired = NARRATION_SCRIPT.filter((e): e is Extract<NarrationEntry, { status: 'wired' }> => e.status === 'wired');

describe('every wired line plays under its own condition, once per visit', () => {
  for (const entry of wired) {
    it(`${entry.id}: ${entry.trigger.kind}`, async () => {
      const [visits, mem] = setupFor(entry.trigger);
      const t = entry.trigger;
      // arr-07 answers sound being turned on after a captions-only arr-01.
      const w = world(visits, mem, (id) => (t.kind === 'event' && id === t.afterCaptionOnly ? 'muted' : 'played'));
      // The visitor is who they are throughout: reduced motion, or touch, for the orientation lines.
      if (t.kind === 'after' && t.orientation === 'reduced-motion') w.extra = { reducedMotion: true };
      if (t.kind === 'after' && t.orientation === 'touch') w.extra = { inputMode: 'touch' };
      w.d.arrive(0);
      const early = t.kind === 'since-arrival' || (t.kind === 'after' && t.line.startsWith('arr-')) || (t.kind === 'event' && t.withinArrival !== undefined);
      if (!early) await hold(w, 60);
      if (early && t.kind === 'event') await hold(w, 3);
      // The idle takes rotate: earlier takes come first, five minutes apart.
      if (t.kind === 'idle') for (const prior of wired.filter((e) => e.trigger.kind === 'idle' && e.id < entry.id)) await scenario(w, prior.trigger);
      await scenario(w, entry.trigger);
      expect(w.said, `${entry.id} did not play`).toContain(entry.id);
      await scenario(w, entry.trigger);                       // the same moment again
      expect(w.said.filter((id) => id === entry.id), `${entry.id} repeated`).toHaveLength(1);
    });
  }
});
