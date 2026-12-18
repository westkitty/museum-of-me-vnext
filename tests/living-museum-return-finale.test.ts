import { describe, expect, it } from 'vitest';
import { MuseumReturnFinale, completedFinaleTitle, isFinaleQuietPlace } from '../src/world/pocket/MuseumReturnFinale';
import { Passport } from '../src/state/Passport';
import { STAMPED_WORLD_IDS } from '../src/world/pocket/types';

function tenStamps() {
  const passport = new Passport(null);
  for (const id of STAMPED_WORLD_IDS) passport.recordExit(id, true);
  return passport;
}

describe('Museum return finale', () => {
  it('takes ten stamps plus the separately tracked lighthouse, not an eleventh stamp', () => {
    const passport = tenStamps();
    const finale = new MuseumReturnFinale(passport);
    expect(completedFinaleTitle(passport)).toBeNull();
    expect(finale.beginAfterReturn(passport.recordExit('L01', false), false)).toBeNull();
    expect(finale.beginAfterReturn(passport.recordExit('L01', true), false)?.phase).toBe('cue');
    expect(completedFinaleTitle(passport)).toBe('The Eleventh Wonder');
    expect(passport.earnedCount).toBe(10);
  });

  it('presents canonical distinct cues and one climax; finishes without looping', () => {
    const passport = tenStamps();
    const finale = new MuseumReturnFinale(passport);
    const start = finale.beginAfterReturn(passport.recordExit('L01', true), false);
    expect(start?.label).toBe('Ocean Procession');
    const labels = new Set([start?.label]);
    let previous: string | undefined;
    let climaxes = 0;
    for (let i = 0; i < 400; i++) {
      const next = finale.advance(0.1, false);
      if (!next) continue;
      if (next.phase === 'climax' && previous !== 'climax') climaxes++;
      if (next.phase === 'cue') labels.add(next.label);
      previous = next.phase;
    }
    expect(labels).toHaveLength(11);
    expect(climaxes).toBe(1);
    expect(finale.advance(1, false)).toBeNull();
    expect(finale.beginAfterReturn(passport.recordExit('W01', true), false)).toBeNull();
  });

  it('recognizes the bounded Dexter Sanctuary and Worldsvault quiet areas', () => {
    expect(isFinaleQuietPlace(-34, 1.5, -24)).toBe(true);
    expect(isFinaleQuietPlace(0, -8, -42)).toBe(true);
    expect(isFinaleQuietPlace(0, 5, 150)).toBe(false);
  });

  it('keeps quiet or reduced-motion visits static on return, even if preference changes midshow', () => {
    for (const quietAtStart of [true, false]) {
      const passport = tenStamps();
      const finale = new MuseumReturnFinale(passport);
      const first = finale.beginAfterReturn(passport.recordExit('L01', true), quietAtStart);
      const quiet = quietAtStart ? first : finale.advance(0.1, true);
      expect(quiet).toEqual({ phase: 'quiet', label: 'The Eleventh Wonder' });
      expect(finale.advance(0.1, false)).toEqual(quiet);
      expect(finale.advance(6, false)).toBeNull();
    }
  });

  it('cancels after a genuine reset and permits a newly earned finale in the same visit', () => {
    const passport = tenStamps();
    const finale = new MuseumReturnFinale(passport);
    const off = passport.subscribe(() => finale.syncPassport());
    try {
      expect(finale.beginAfterReturn(passport.recordExit('L01', true), false)?.phase).toBe('cue');
      const complete = passport.exportPayload();
      expect(passport.reconcileExternal(JSON.stringify({
        ...complete, visitedWorlds: { ...complete.visitedWorlds, W01: 1 },
      }))).toBe(true);
      expect(finale.advance(0.2, false)?.phase).toBe('cue');
      passport.clear();
      expect(finale.active).toBe(false);
      expect(finale.advance(0.2, false)).toBeNull();
      for (const id of STAMPED_WORLD_IDS) passport.recordExit(id, true);
      expect(finale.beginAfterReturn(passport.recordExit('L01', true), false)?.phase).toBe('cue');
    } finally {
      off();
    }
  });

  it('does not auto-replay restored completion or swaps into a second pocket while showing', () => {
    const passport = tenStamps();
    passport.recordExit('L01', true);
    const finale = new MuseumReturnFinale(passport);
    expect(completedFinaleTitle(passport)).toBe('The Eleventh Wonder');
    expect(finale.advance(8, false)).toBeNull();
    expect(finale.beginAfterReturn(passport.recordExit('W10', true), false)).toBeNull();
    const other = tenStamps();
    const playing = new MuseumReturnFinale(other);
    expect(playing.beginAfterReturn(other.recordExit('L01', true), false)).not.toBeNull();
    playing.cancel();
    expect(playing.advance(0.1, false)).toBeNull();
  });
});
