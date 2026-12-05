import { describe, expect, it } from 'vitest';
import { NarrationDirector, type NarrationMemoryState, type NarrationSnapshot } from '../src/audio/NarrationDirector';
import { NARRATION_SCRIPT, type NarrationPlace } from '../src/content/narrationScript';

/** A speaker whose lines finish when told to (or at once). */
function speaker(options: { outcome?: string; hold?: boolean } = {}) {
  const said: string[] = [];
  let speaking = false;
  let finish: (() => void) | null = null;
  return {
    said,
    has: () => true,
    get isSpeaking() { return speaking; },
    say(id: string) {
      said.push(id);
      if (!options.hold) return Promise.resolve({ audio: options.outcome ?? 'played', captioned: true });
      speaking = true;
      return new Promise<{ audio: string; captioned: boolean }>((resolve) => { finish = () => { speaking = false; resolve({ audio: options.outcome ?? 'played', captioned: true }); }; });
    },
    end() { finish?.(); finish = null; },
  };
}

function memory(initial: NarrationMemoryState | null = null) {
  let state = initial;
  return { load: () => state, save: (s: NarrationMemoryState) => { state = JSON.parse(JSON.stringify(s)); }, get state() { return state; } };
}

function snap(now: number, places: NarrationPlace[] = [], extra: Partial<NarrationSnapshot> = {}): NarrationSnapshot {
  return { now, places: new Set(places), pitch: 0, moving: false, facing: {}, rotundaCentreDistance: null, wingExhibit: null, stuckSeconds: 0, serves: 0, ...extra };
}

const flush = () => new Promise((r) => setTimeout(r, 0));

/** Drive the director tick by tick (0.25 s) through a sequence of snapshots. */
async function run(director: NarrationDirector, from: number, to: number, at: (t: number) => NarrationSnapshot) {
  for (let t = from; t <= to + 1e-9; t += 0.25) { director.update(at(t)); await flush(); }
}

describe('NarrationDirector rules', () => {
  it('first arrival says arr-01, then arr-02 ten seconds later, then arr-03 at thirty seconds', async () => {
    const sp = speaker();
    const d = new NarrationDirector(NARRATION_SCRIPT, sp, memory(), { wallClock: () => 1_000 });
    d.arrive(0);
    await run(d, 0, 40, (t) => snap(t, ['outside'], { moving: true }));
    expect(sp.said.slice(0, 4)).toEqual(['arr-01', 'arr-02', 'arr-10', 'arr-03']);   // arr-10: the keyboard orientation line
    expect(d.visit.number).toBe(1);
  });

  it('later visits greet by visit number and by time away, never with arr-01', async () => {
    const day = 86_400_000;
    for (const [state, wall, expected] of [
      [{ visits: 1, lastActiveAt: 0, seen: [], lastLeft: {} }, day, 'arr-04'],
      [{ visits: 4, lastActiveAt: 0, seen: [], lastLeft: {} }, day, 'arr-05'],
      [{ visits: 1, lastActiveAt: 0, seen: [], lastLeft: {} }, 9 * day, 'arr-06'],
    ] as const) {
      const sp = speaker();
      const d = new NarrationDirector(NARRATION_SCRIPT, sp, memory({ ...state, seen: [], lastLeft: {} }), { wallClock: () => wall });
      d.arrive(0);
      await run(d, 0, 1, (t) => snap(t, [], { moving: true }));
      expect(sp.said).toEqual([expected]);
    }
  });

  it('one narrator at a time: an action during a line is answered when it ends; one that cannot fit is dropped, not queued', async () => {
    const sp = speaker({ hold: true });
    const d = new NarrationDirector(NARRATION_SCRIPT, sp, memory(), { wallClock: () => 0 });
    d.arrive(0);
    d.update(snap(0)); await flush();
    expect(sp.said).toEqual(['arr-01']);
    d.report('open:map', 1);
    d.report('open:settings', 1.1);
    await run(d, 1, 6, (t) => snap(t));            // arr-01 still speaking: nothing else starts
    expect(sp.said).toEqual(['arr-01']);
    sp.end(); await flush();
    await run(d, 6.25, 8, (t) => snap(t));         // a 1 s breath after arr-01 ends, then the map reply
    expect(sp.said).toEqual(['arr-01', 'arr-13']);  // not held back by the 8 s gap: it answers the visitor
    await run(d, 8.25, 12, (t) => snap(t));        // arr-13 speaks past 7.1 s: the settings action is dropped
    sp.end(); await flush();
    await run(d, 12.25, 20, (t) => snap(t));
    expect(sp.said).not.toContain('arr-14');
    expect(d.decisions.filter((x) => x.reason === 'expired').map((x) => x.id)).toEqual(['arr-14']);
  });

  it('an action waits at most six seconds for a long line', async () => {
    const sp = speaker({ hold: true });
    const d = new NarrationDirector(NARRATION_SCRIPT, sp, memory(), { wallClock: () => 0 });
    d.arrive(0);
    d.update(snap(0)); await flush();
    d.report('open:journal', 1);
    await run(d, 1, 9, (t) => snap(t));            // the line is still speaking at 7 s: the action has expired
    sp.end(); await flush();
    await run(d, 9.25, 15, (t) => snap(t));
    expect(sp.said).not.toContain('ctl-14');       // the journal reply was dropped (arr-02 may follow arr-01 as scripted)
  });

  it('after a tab switch nothing from before is said late; only the tab-return line plays', async () => {
    const sp = speaker();
    const d = new NarrationDirector(NARRATION_SCRIPT, sp, memory(), { wallClock: () => 0 });
    d.arrive(0);
    await run(d, 0, 45, (t) => snap(t, [], { moving: true }));
    sp.said.length = 0;
    await run(d, 50, 51, (t) => snap(t, ['sanctuary'], { moving: true }));   // arrived, not yet past the dwell
    d.report('open:map', 51);                                                 // then the tab is hidden for a minute
    d.resumeAfterAbsence(111);
    d.report('tab-return', 111);
    await run(d, 111, 130, (t) => snap(t, ['sanctuary'], { moving: true }));
    expect(sp.said).toEqual(['saf-05']);              // no san-01 "entering", no map line
  });

  it('an event said while the narrator is free plays once per visit; nth events count', async () => {
    const sp = speaker();
    const d = new NarrationDirector(NARRATION_SCRIPT, sp, memory(), { wallClock: () => 0 });
    d.arrive(0);
    await run(d, 0, 55, (t) => snap(t, [], { moving: true })); // arrival lines (arr-01, arr-02, arr-03) done
    sp.said.length = 0;
    for (let i = 1; i <= 5; i++) { d.report('double-jump', 60 + i * 9); await run(d, 60 + i * 9, 60 + i * 9 + 1, (t) => snap(t, [], { moving: true })); }
    expect(sp.said).toEqual(['ctl-02', 'ctl-03']);
    d.report('open:map', 120); await run(d, 120, 121, (t) => snap(t, [], { moving: true }));
    d.report('open:map', 130); await run(d, 130, 131, (t) => snap(t, [], { moving: true }));
    expect(sp.said.filter((id) => id === 'arr-13')).toHaveLength(1);
  });

  it('place lines wait for the dwell, speak only soon after arriving, and not on a pass-through', async () => {
    const sp = speaker();
    const d = new NarrationDirector(NARRATION_SCRIPT, sp, memory(), { wallClock: () => 0 });
    d.arrive(0);
    await run(d, 0, 45, (t) => snap(t, [], { moving: true }));
    sp.said.length = 0;
    await run(d, 50, 51, (t) => snap(t, ['north'], { moving: true }));   // 1 s: not yet
    expect(sp.said).toEqual([]);
    await run(d, 51.25, 52, (t) => snap(t, [], { moving: true }));      // left before the dwell
    await run(d, 60, 62, (t) => snap(t, ['north'], { moving: true }));
    expect(sp.said).toEqual(['nor-01']);                                  // first proper stay: still "entering"
  });

  it('coming back after two minutes away (this visit or a later one) says the return line, not the first one', async () => {
    let wall = 0;
    const mem = memory();
    const sp = speaker();
    const d = new NarrationDirector(NARRATION_SCRIPT, sp, mem, { wallClock: () => wall });
    d.arrive(0);
    await run(d, 0, 45, (t) => snap(t, [], { moving: true }));
    await run(d, 50, 62, (t) => snap(t, ['sanctuary'], { moving: true }));   // san-01 at 51.5; the gap ends at 59.5
    await run(d, 62.25, 64, (t) => snap(t, [], { moving: true }));          // leaving: san-05
    wall = 200_000;
    await run(d, 70, 74, (t) => snap(t, ['sanctuary'], { moving: true }));
    expect(sp.said.filter((id) => id.startsWith('san-'))).toEqual(['san-01', 'san-05', 'san-04']);
    // A later visit remembers the place.
    const sp2 = speaker();
    const d2 = new NarrationDirector(NARRATION_SCRIPT, sp2, memory(mem.state), { wallClock: () => wall + 3_600_000 });
    d2.arrive(0);
    await run(d2, 0, 20, (t) => snap(t, [], { moving: true }));
    await run(d2, 30, 34, (t) => snap(t, ['sanctuary'], { moving: true }));
    expect(sp2.said).toContain('san-04');
    expect(sp2.said).not.toContain('san-01');
  });

  it('follow-up lines expire if the visitor has moved on', async () => {
    const sp = speaker();
    const d = new NarrationDirector(NARRATION_SCRIPT, sp, memory(), { wallClock: () => 0 });
    d.arrive(0);
    await run(d, 0, 45, (t) => snap(t, [], { moving: true }));
    sp.said.length = 0;
    await run(d, 50, 53, (t) => snap(t, ['lagoon-bank'], { moving: true }));
    expect(sp.said).toEqual(['lag-01']);
    await run(d, 53.25, 70, (t) => snap(t, [], { moving: true }));     // walked away before lag-02
    expect(sp.said).toEqual(['lag-01']);
  });

  it('an interrupted line is not counted as heard', async () => {
    const sp = speaker({ outcome: 'interrupted' });
    const d = new NarrationDirector(NARRATION_SCRIPT, sp, memory(), { wallClock: () => 0 });
    d.arrive(0);
    d.update(snap(0)); await flush();
    expect(d.heardThisVisit.has('arr-01')).toBe(false);
  });

  it('looking, facing, standing still, the rotunda centre, the wing exhibit and being stuck', async () => {
    const sp = speaker();
    const d = new NarrationDirector(NARRATION_SCRIPT, sp, memory(), { wallClock: () => 0 });
    d.arrive(0);
    await run(d, 0, 45, (t) => snap(t, [], { moving: true }));
    sp.said.length = 0;
    await run(d, 50, 53, (t) => snap(t, ['outside'], { pitch: 0.9, moving: true }));
    await run(d, 60, 63, (t) => snap(t, ['outside'], { moving: true, facing: { 'sky-islands': { angleDeg: 4, distance: 300 } } }));
    await run(d, 70, 75, (t) => snap(t, ['rotunda'], { moving: true }));        // rot-01
    await run(d, 80, 83, (t) => snap(t, ['rotunda'], { moving: true, rotundaCentreDistance: 0.8 }));
    await run(d, 90, 93, (t) => snap(t, ['north'], { moving: true }));
    await run(d, 100, 101, (t) => snap(t, ['north'], { moving: true, wingExhibit: 'north' }));
    await run(d, 110, 111, (t) => snap(t, ['north'], { moving: true, stuckSeconds: 11 }));
    // The first time the visitor presses against something it is ctl-06 (walked into a wall).
    expect(sp.said).toEqual(['arr-12', 'ski-01', 'rot-01', 'rot-03', 'nor-01', 'nor-02', 'ctl-06']);
  });

  it('Hot Dog Man: conversations count, and waiting without buying is its own line', async () => {
    const sp = speaker();
    const d = new NarrationDirector(NARRATION_SCRIPT, sp, memory(), { wallClock: () => 0 });
    d.arrive(0);
    await run(d, 0, 45, (t) => snap(t, [], { moving: true }));
    sp.said.length = 0;
    await run(d, 50, 85, (t) => snap(t, ['hot-dog-cart'], { moving: false }));
    expect(sp.said).toContain('hot-05');
    d.report('hot-dog-served', 90); await run(d, 90, 100, (t) => snap(t, ['hot-dog-cart'], { serves: 1 }));
    expect(sp.said.slice(-2)).toEqual(['hot-01', 'hot-02']);
  });

  it('arr-07: once, when sound is turned on within 60 s of a captions-only arr-01; never otherwise', async () => {
    for (const [arr01, at, expected] of [['muted', 20, true], ['played', 20, false], ['muted', 70, false]] as const) {
      const said: string[] = [];
      const d = new NarrationDirector(NARRATION_SCRIPT, {
        has: () => true, isSpeaking: false,
        say: (id) => { said.push(id); return Promise.resolve({ audio: id === 'arr-01' ? arr01 : 'played', captioned: true }); },
      }, memory(), { wallClock: () => 0 });
      d.arrive(0);
      await run(d, 0, at, (t) => snap(t, [], { moving: true }));
      d.report('sound-on', at);
      await run(d, at, at + 12, (t) => snap(t, [], { moving: true }));
      expect(said.includes('arr-07'), `${arr01} at ${at}s`).toBe(expected);
      expect(said.filter((id) => id === 'arr-01')).toHaveLength(1);   // the greeting is never replayed
    }
  });

  it('one orientation line after arr-02, for this visitor; cancelled if something else was said or they moved on', async () => {
    const play = async (extra: Partial<NarrationSnapshot>, interrupt: 'none' | 'line' | 'moved') => {
      const sp = speaker();
      const d = new NarrationDirector(NARRATION_SCRIPT, sp, memory(), { wallClock: () => 0 });
      d.arrive(0);
      await run(d, 0, 12, (t) => snap(t, [], { moving: true, ...extra }));          // arr-01, then arr-02 at 10 s
      if (interrupt === 'line') d.report('open:map', 12.25);                          // a more relevant line
      const places: NarrationPlace[] = interrupt === 'moved' ? ['north'] : [];
      await run(d, 12.25, 28, (t) => snap(t, places, { moving: true, ...extra }));
      return sp.said.filter((id) => ['arr-08', 'arr-09', 'arr-10'].includes(id));
    };
    expect(await play({}, 'none')).toEqual(['arr-10']);
    expect(await play({ inputMode: 'touch' }, 'none')).toEqual(['arr-09']);
    expect(await play({ inputMode: 'touch', reducedMotion: true }, 'none')).toEqual(['arr-08']);
    expect(await play({}, 'line')).toEqual([]);
    expect(await play({}, 'moved')).toEqual([]);
  });

  it('a delayed reply is dropped once its panel is closed', async () => {
    const sp = speaker({ hold: true });
    const d = new NarrationDirector(NARRATION_SCRIPT, sp, memory(), { wallClock: () => 0 });
    d.arrive(0);
    d.update(snap(0)); await flush();
    d.report('open:map', 1);
    d.retract('open:map', 3);                         // map closed while arr-01 was still speaking
    sp.end(); await flush();
    await run(d, 3, 12, (t) => snap(t));
    expect(sp.said).not.toContain('arr-13');
    expect(d.decisions.find((x) => x.id === 'arr-13')?.reason).toBe('no longer relevant');
  });

  it('the idle cue: after 90 s of real inactivity, not in menus, over films or just after a tab return; rotates, at most every 5 minutes', async () => {
    const sp = speaker();
    const d = new NarrationDirector(NARRATION_SCRIPT, sp, memory(), { wallClock: () => 0 });
    d.arrive(0);
    await run(d, 0, 60, (t) => snap(t, [], { moving: true }));
    sp.said.length = 0;
    const idle = (t: number, extra: Partial<NarrationSnapshot> = {}) => snap(t, [], { idleSeconds: 95, ...extra });
    await run(d, 61, 70, (t) => snap(t, [], { idleSeconds: 60 }));                   // not yet 90 s
    await run(d, 70, 80, (t) => idle(t, { uiOpen: true }));                           // in a menu
    await run(d, 80, 90, (t) => idle(t, { filmPlaying: true }));                      // over a film
    d.resumeAfterAbsence(90);
    await run(d, 90, 150, (t) => idle(t));                                            // too soon after the tab came back
    expect(sp.said.filter((id) => id.startsWith('idl-'))).toEqual([]);
    await run(d, 150, 200, (t) => idle(t));
    await run(d, 200, 400, (t) => idle(t));                                           // within five minutes: no second take
    await run(d, 400, 500, (t) => idle(t));
    expect(sp.said.filter((id) => id.startsWith('idl-'))).toEqual(['idl-01', 'idl-02']);
  });

  it('replay (L): never over a line; the first press says ctl-20 then the last line, later presses just the last line', async () => {
    const sp = speaker({ hold: true });
    const d = new NarrationDirector(NARRATION_SCRIPT, sp, memory(), { wallClock: () => 0 });
    d.arrive(0);
    d.update(snap(0)); await flush();                 // arr-01 speaking
    d.requestReplay(1);                               // ignored: never over another line
    expect(sp.said).toEqual(['arr-01']);
    sp.end(); await flush();
    d.update(snap(2)); await flush();
    d.requestReplay(3);
    expect(sp.said).toEqual(['arr-01', 'ctl-20']);
    sp.end(); await flush();
    await run(d, 3.25, 6, (t) => snap(t));
    expect(sp.said).toEqual(['arr-01', 'ctl-20', 'arr-01']);   // then the line again
    sp.end(); await flush();
    d.update(snap(7)); await flush();
    d.requestReplay(8);
    expect(sp.said.slice(-1)).toEqual(['arr-01']);               // later presses: just the line
    expect(sp.said.filter((id) => id === 'ctl-20')).toHaveLength(1);
  });
});

