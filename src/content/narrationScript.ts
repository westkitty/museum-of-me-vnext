// Narrator script: when each of the 250 approved lines plays.
//
// Source of truth for IDs and captions: docs/plans/NARRATOR_SCRIPT_250_20261201.md.
// Every script ID has exactly one entry here. An entry is one of:
//   wired     — bound to a trigger the museum already produces;
//   gated     — bound, but its trigger sits behind a gate that is closed today
//               (a dormant pocket world, or the passport unlock);
//   feature   — the feature it describes does not exist yet;
//   alternate — not a separate cue (one of several takes for one moment);
//   blocked   — the moment is reachable, but something specific is missing
//               (a signal, a region, or an owner decision), named in `missing`.
// tests/narration-coverage.test.ts holds every ID to one of these.

import type { WingId } from './types';

/** Places the narrator knows about. Interior zones plus explicit island regions. */
export type NarrationPlace =
  | 'rotunda' | 'balcony' | 'sanctuary' | 'cinema' | WingId
  | 'plaza' | 'outside'
  | 'lighthouse' | 'lighthouse-climb' | 'lighthouse-half' | 'lighthouse-gallery'
  | 'observatory' | 'observatory-inside'
  | 'lagoon-bank' | 'ancient-tree' | 'rootbound-hollow' | 'rootbound-inside'
  | 'rooftop-cafe' | 'cafe-tables' | 'cafe-edge' | 'hot-dog-cart' | 'waymarkers'
  | 'among-fireflies' | 'lagoon-fireflies' | 'lighthouse-lens'
  | 'shore' | 'water-edge';

/** One-shot events the museum reports to the narrator. */
export type NarrationEvent =
  | 'arrival' | 'move-start' | 'jump' | 'double-jump' | 'sprint'
  | 'open:map' | 'open:settings' | 'open:guide' | 'open:visitor-menu' | 'open:command' | 'open:journal' | 'open:passport'
  | 'exhibit-open' | 'exhibit-close' | 'stamp'
  | 'pref:captions-off' | 'pref:music-off' | 'pref:quality-low' | 'pref:quality-high'
  | 'tab-return' | 'hot-dog-served'
  | 'cinema-preshow' | 'cinema-preshow-later' | 'film-ended' | 'film-left'
  | 'exhibit-read-to-end' | 'quality-auto-lowered' | 'shooting-star' | 'sound-on';

export type NarrationTrigger =
  /** A reported event; `nth` = the nth time this visit (default 1). */
  | { readonly kind: 'event'; readonly event: NarrationEvent; readonly nth?: number; readonly firstVisitOnly?: boolean; readonly visit?: VisitRule; readonly place?: NarrationPlace;
      /** Only within this many seconds of arrival. */ readonly withinArrival?: number;
      /** Only if this line was delivered as a caption without audio. */ readonly afterCaptionOnly?: string }
  /** Being in a place for the dwell time. `when: 'return'` = back after at least 2 min away (this or a later visit). `nth` = nth entry this visit. */
  | { readonly kind: 'place'; readonly place: NarrationPlace; readonly when?: 'first' | 'return'; readonly nth?: number; readonly wingsSeen?: number }
  /** Continuously in a place (or anywhere after arrival) for `seconds`; `still` = with no movement input. */
  | { readonly kind: 'stay'; readonly place: NarrationPlace | 'anywhere'; readonly seconds: number; readonly still?: boolean; readonly noServe?: boolean }
  /** Leaving a place the visitor stayed in. */
  | { readonly kind: 'leave'; readonly place: NarrationPlace; readonly afterServe?: boolean }
  /** `seconds` after another line was delivered, if still in `place` (when given). */
  | { readonly kind: 'after'; readonly line: string; readonly seconds: number; readonly place?: NarrationPlace;
      /** An orientation line: plays for this visitor only (reduced motion first, else their input mode), and is cancelled
       *  if another line was said since `line` or the visitor has moved to another place. */
      readonly orientation?: 'reduced-motion' | 'touch' | 'keyboard' }
  /** Camera pitch (radians) held for `seconds` in a place. */
  | { readonly kind: 'look'; readonly place: NarrationPlace; readonly pitch: 'up' | 'down'; readonly seconds: number }
  /** Facing a fixed point (within `withinDeg`) for the dwell time, from a place or beyond a distance. */
  | { readonly kind: 'face'; readonly target: FacingTarget; readonly place: NarrationPlace; readonly withinDeg: number; readonly minDistance?: number; readonly maxDistance?: number; readonly seconds?: number; readonly reducedMotion?: boolean; readonly moving?: boolean }
  /** Standing within `radius` of a place's centre point. */
  | { readonly kind: 'centre'; readonly place: 'rotunda'; readonly radius: number }
  /** The first exhibit reached (in interaction reach) in a wing. */
  | { readonly kind: 'wing-exhibit'; readonly wing: WingId }
  /** Seconds since arrival on the visitor's first visit. */
  | { readonly kind: 'since-arrival'; readonly seconds: number }
  /** Pressing to move for `seconds` without getting anywhere (in `place`, when given). */
  | { readonly kind: 'stuck'; readonly seconds: number; readonly place?: NarrationPlace }
  /** Walking round a place: `degrees` swept around its centre during one stay. */
  | { readonly kind: 'loop'; readonly place: 'balcony' | 'ancient-tree'; readonly degrees: number }
  /** How far along a wing in the visitor's direction of travel (0 = where they come in). */
  | { readonly kind: 'wing-progress'; readonly wing: WingId; readonly fraction: number }
  /** A named exhibit in interaction reach, in its wing. */
  | { readonly kind: 'exhibit-reach'; readonly exhibit: string; readonly wing: WingId }
  /** The first press of the replay key (L); said only by the director's replay handling. */
  | { readonly kind: 'replay-key' }
  /** One rotating idle cue: after `seconds` of real foreground inactivity, at most once every `every` seconds. */
  | { readonly kind: 'idle'; readonly seconds: number; readonly every: number }
  /** In the cinema with no film playing for `seconds`. */
  | { readonly kind: 'quiet-cinema'; readonly seconds: number };

export type FacingTarget = 'museum' | 'sky-islands' | 'away-from-island' | 'wing-doorway' | 'telescope' | 'moon' | 'fireflies' | 'fish' | 'lantern-walk' | 'beam';

export type VisitRule = 'first' | 'second' | 'third-plus' | 'away-7-days';

export type NarrationEntry =
  | { readonly id: string; readonly status: 'wired'; readonly trigger: NarrationTrigger }
  | { readonly id: string; readonly status: 'gated'; readonly gate: string; readonly trigger: NarrationTrigger | null }
  | { readonly id: string; readonly status: 'feature'; readonly feature: string }
  | { readonly id: string; readonly status: 'alternate'; readonly of: string; readonly missing: string }
  | { readonly id: string; readonly status: 'blocked'; readonly missing: string };

const w = (id: string, trigger: NarrationTrigger): NarrationEntry => ({ id, status: 'wired', trigger });
const gated = (id: string, gate: string, trigger: NarrationTrigger | null = null): NarrationEntry => ({ id, status: 'gated', gate, trigger });
const feature = (id: string, name: string): NarrationEntry => ({ id, status: 'feature', feature: name });
const blocked = (id: string, missing: string): NarrationEntry => ({ id, status: 'blocked', missing });
const place = (p: NarrationPlace, extra: Partial<Extract<NarrationTrigger, { kind: 'place' }>> = {}): NarrationTrigger => ({ kind: 'place', place: p, ...extra });
const ev = (event: NarrationEvent, extra: Partial<Extract<NarrationTrigger, { kind: 'event' }>> = {}): NarrationTrigger => ({ kind: 'event', event, ...extra });

const NO_THEME_TAGS = 'exhibits carry no theme tags (star, screen, social, bookcase, video, system diagram); decision: tag exhibits or name the exhibit(s) this line belongs to';
const W01 = 'pocket world W01 (Lagoon Depths) is dormant';
const POCKET = 'no pocket world is active';

/**
 * Theme lines bound to the exhibit the script describes, confirmed against what the visitor meets there:
 * E01 (the star loom), E34 (a control plane showing routes), E16 (a prerecorded performance replayed).
 */
const THEME_EXHIBIT: Partial<Record<WingId, string>> = { north: 'E01', infra: 'E34', media: 'E16' };
const THEME_BLOCKED: Partial<Record<WingId, string>> = {
  east: 'no east-wing exhibit is confidently a screen piece; decision: name one, or leave it unsaid',
  south: 'E25 (DnDex) is a solo, single encounter round at a table: nothing there shows people working together; decision: another exhibit, or leave it unsaid',
  west: 'there is no bookcase or shelving in the west wing scene to be near; needs real bookcase geometry',
};

/** Wing lines: entering, first exhibit, 30 s, theme, halfway, end, return. */
function wing(prefix: string, id: WingId): NarrationEntry[] {
  return [
    w(`${prefix}-01`, place(id)),
    w(`${prefix}-02`, { kind: 'wing-exhibit', wing: id }),
    w(`${prefix}-03`, { kind: 'stay', place: id, seconds: 30 }),
    THEME_EXHIBIT[id] ? w(`${prefix}-04`, { kind: 'exhibit-reach', exhibit: THEME_EXHIBIT[id]!, wing: id }) : blocked(`${prefix}-04`, THEME_BLOCKED[id] ?? NO_THEME_TAGS),
    w(`${prefix}-05`, { kind: 'wing-progress', wing: id, fraction: 0.5 }),
    w(`${prefix}-06`, { kind: 'wing-progress', wing: id, fraction: 0.9 }),
    w(`${prefix}-07`, place(id, { when: 'return' })),
  ];
}

export const NARRATION_SCRIPT: readonly NarrationEntry[] = [
  // A. Arrival and orientation
  w('arr-01', ev('arrival', { visit: 'first' })),
  w('arr-02', { kind: 'after', line: 'arr-01', seconds: 10 }),
  w('arr-03', { kind: 'since-arrival', seconds: 30 }),
  w('arr-04', ev('arrival', { visit: 'second' })),
  w('arr-05', ev('arrival', { visit: 'third-plus' })),
  w('arr-06', ev('arrival', { visit: 'away-7-days' })),
  w('arr-07', ev('sound-on', { withinArrival: 60, afterCaptionOnly: 'arr-01' })),
  // One first-visit orientation line after arr-02: reduced motion first, else the visitor's input mode.
  w('arr-08', { kind: 'after', line: 'arr-02', seconds: 8, orientation: 'reduced-motion' }),
  w('arr-09', { kind: 'after', line: 'arr-02', seconds: 8, orientation: 'touch' }),
  w('arr-10', { kind: 'after', line: 'arr-02', seconds: 8, orientation: 'keyboard' }),
  w('arr-11', ev('move-start')),
  w('arr-12', { kind: 'look', place: 'outside', pitch: 'up', seconds: 1.5 }),
  w('arr-13', ev('open:map')),
  w('arr-14', ev('open:settings')),
  w('arr-15', ev('open:guide')),

  // B. Moving and controls
  w('ctl-01', ev('jump')),
  w('ctl-02', ev('double-jump')),
  w('ctl-03', ev('double-jump', { nth: 5 })),
  w('ctl-04', ev('sprint')),
  w('ctl-05', { kind: 'stay', place: 'anywhere', seconds: 20, still: true }),
  // Walking into something: pressing to move for a second without getting anywhere.
  w('ctl-06', { kind: 'stuck', seconds: 1 }),
  w('ctl-07', ev('open:visitor-menu')),
  w('ctl-08', ev('open:command')),
  w('ctl-09', ev('exhibit-open')),
  w('ctl-10', ev('exhibit-close')),
  w('ctl-11', ev('exhibit-read-to-end')),
  gated('ctl-12', `stamps come only from pocket worlds; ${POCKET}`, ev('stamp')),
  gated('ctl-13', 'the passport opens only after a pocket-world exit; no pocket world is active', ev('open:passport')),
  w('ctl-14', ev('open:journal')),
  w('ctl-15', ev('pref:captions-off')),
  w('ctl-16', ev('pref:music-off')),
  w('ctl-17', ev('pref:quality-low')),
  w('ctl-18', ev('pref:quality-high')),
  feature('ctl-19', 'an in-museum fullscreen control'),
  // L (unused elsewhere; R is taken in cinema, installations and the Workshop).
  w('ctl-20', { kind: 'replay-key' }),

  // C. Plaza and the outside of the museum
  w('plz-01', place('plaza')),
  w('plz-02', { kind: 'face', target: 'museum', place: 'plaza', withinDeg: 20 }),
  w('plz-03', place('waymarkers')),
  w('plz-04', { kind: 'leave', place: 'plaza' }),
  w('plz-05', place('plaza', { when: 'return' })),
  w('plz-06', { kind: 'face', target: 'museum', place: 'outside', withinDeg: 15, minDistance: 80 }),
  feature('plz-07', 'weather (rain)'),
  w('plz-08', { kind: 'stay', place: 'plaza', seconds: 60 }),
  blocked('plz-09', 'no outer-wall walkway region is defined'),
  // The only lanterns in the scene are the Moonlit lantern walk.
  w('plz-10', { kind: 'face', target: 'lantern-walk', place: 'outside', withinDeg: 25, maxDistance: 45 }),

  // D. Rotunda
  w('rot-01', place('rotunda')),
  w('rot-02', { kind: 'look', place: 'rotunda', pitch: 'up', seconds: 1.5 }),
  w('rot-03', { kind: 'centre', place: 'rotunda', radius: 1.5 }),
  w('rot-04', place('rotunda', { nth: 3 })),
  w('rot-05', { kind: 'face', target: 'wing-doorway', place: 'rotunda', withinDeg: 12 }),
  w('rot-06', place('rotunda', { wingsSeen: 3 })),
  w('rot-07', place('rotunda', { wingsSeen: 6 })),
  w('rot-08', { kind: 'stay', place: 'rotunda', seconds: 45, still: true }),

  // E. Balcony
  w('bal-01', place('balcony')),
  blocked('bal-02', 'no railing-proximity signal'),
  w('bal-03', { kind: 'look', place: 'balcony', pitch: 'down', seconds: 1.5 }),
  w('bal-04', place('balcony', { when: 'return' })),
  w('bal-05', { kind: 'loop', place: 'balcony', degrees: 330 }),

  // F–K. Wings
  ...wing('nor', 'north'),
  ...wing('eas', 'east'),
  ...wing('sou', 'south'),
  ...wing('wes', 'west'),
  ...wing('med', 'media'),
  ...wing('inf', 'infra'),

  // L. Sanctuary
  w('san-01', place('sanctuary')),
  w('san-02', { kind: 'stay', place: 'sanctuary', seconds: 60 }),
  w('san-03', { kind: 'stay', place: 'sanctuary', seconds: 120, still: true }),
  w('san-04', place('sanctuary', { when: 'return' })),
  w('san-05', { kind: 'leave', place: 'sanctuary' }),
  w('san-06', place('sanctuary', { wingsSeen: 6 })),

  // M. Cinema
  w('cin-01', place('cinema')),
  // "Before a film" is the pre-show: opening the programme. The narrator never speaks over a film.
  w('cin-02', ev('cinema-preshow')),
  w('cin-03', ev('cinema-preshow-later')),
  w('cin-04', ev('film-ended')),
  w('cin-05', ev('film-left')),
  w('cin-06', ev('film-ended', { nth: 3 })),
  w('cin-07', { kind: 'quiet-cinema', seconds: 30 }),
  w('cin-08', { kind: 'leave', place: 'cinema' }),

  // N. Lighthouse
  w('lgt-01', place('lighthouse')),
  w('lgt-02', place('lighthouse-climb')),
  w('lgt-03', place('lighthouse-half')),
  w('lgt-04', place('lighthouse-gallery')),
  // Looking toward the visible beam (a point along it), not merely parallel to its sweep.
  // Held 0.75 s: the beam turns about 16° a second, so a longer hold would mean chasing it.
  w('lgt-05', { kind: 'face', target: 'beam', place: 'lighthouse-gallery', withinDeg: 20, seconds: 0.75 }),
  w('lgt-06', { kind: 'face', target: 'away-from-island', place: 'lighthouse-gallery', withinDeg: 45 }),
  w('lgt-07', place('lighthouse-gallery', { when: 'return' })),
  // The lens sits on the lighthouse's centre line: near it = the gallery deck's inner edge, by the core.
  w('lgt-08', place('lighthouse-lens')),

  // O. Observatory
  w('obs-01', place('observatory')),
  w('obs-02', place('observatory-inside')),
  w('obs-03', { kind: 'face', target: 'telescope', place: 'observatory-inside', withinDeg: 20 }),
  w('obs-04', { kind: 'stay', place: 'observatory-inside', seconds: 40 }),
  feature('obs-05', 'a rotating observatory dome (the dome does not turn)'),
  w('obs-06', place('observatory', { when: 'return' })),
  w('obs-07', { kind: 'leave', place: 'observatory' }),

  // P. Lagoon
  w('lag-01', place('lagoon-bank')),
  w('lag-02', { kind: 'after', line: 'lag-01', seconds: 6, place: 'lagoon-bank' }),
  w('lag-03', { kind: 'after', line: 'lag-02', seconds: 8, place: 'lagoon-bank' }),
  w('lag-04', { kind: 'stuck', seconds: 1, place: 'lagoon-bank' }),
  w('lag-05', { kind: 'look', place: 'lagoon-bank', pitch: 'down', seconds: 1.5 }),
  gated('lag-06', W01),
  gated('lag-07', W01),
  gated('lag-08', W01),
  w('lag-09', place('lagoon-bank', { when: 'return' })),
  w('lag-10', { kind: 'stay', place: 'lagoon-bank', seconds: 45 }),
  w('lag-11', { kind: 'face', target: 'fish', place: 'lagoon-bank', withinDeg: 25, maxDistance: 15, seconds: 3 }),
  // The visitor sky is always night.
  w('lag-12', place('lagoon-fireflies')),

  // Q. Ancient Tree
  w('tre-01', place('ancient-tree')),
  w('tre-02', { kind: 'loop', place: 'ancient-tree', degrees: 300 }),
  w('tre-03', { kind: 'face', target: 'fireflies', place: 'outside', withinDeg: 30, maxDistance: 12, reducedMotion: false }),
  w('tre-04', place('among-fireflies')),
  w('tre-05', { kind: 'stay', place: 'ancient-tree', seconds: 60 }),
  w('tre-06', place('ancient-tree', { when: 'return' })),
  w('tre-07', { kind: 'face', target: 'fireflies', place: 'outside', withinDeg: 30, maxDistance: 12, reducedMotion: true }),

  // R. Night sky
  // A shooting star counts as seen when it crosses within 40° of where the visitor is looking.
  w('sky-01', ev('shooting-star')),
  w('sky-02', ev('shooting-star', { nth: 3 })),
  w('sky-03', { kind: 'look', place: 'outside', pitch: 'up', seconds: 15 }),
  w('sky-04', { kind: 'face', target: 'moon', place: 'outside', withinDeg: 10, seconds: 10 }),
  w('sky-05', ev('shooting-star', { place: 'lighthouse' })),
  w('sky-06', ev('shooting-star', { nth: 10 })),

  // S. Shore
  // Coast: island land within 6 m of ISLAND_OUTLINE (the sea); water's edge within 2 m. The lagoon has its own outline.
  w('sho-01', place('shore')),
  w('sho-02', { kind: 'face', target: 'away-from-island', place: 'shore', withinDeg: 45, seconds: 3 }),
  w('sho-03', { kind: 'face', target: 'away-from-island', place: 'shore', withinDeg: 30, moving: true }),
  w('sho-04', { kind: 'stay', place: 'water-edge', seconds: 30, still: true }),
  w('sho-05', { kind: 'face', target: 'sky-islands', place: 'shore', withinDeg: 10 }),
  w('sho-06', place('shore', { when: 'return' })),

  // T. Rooftop café
  w('caf-01', place('rooftop-cafe')),
  w('caf-02', place('cafe-tables')),
  w('caf-03', { kind: 'look', place: 'cafe-edge', pitch: 'down', seconds: 1.5 }),
  w('caf-04', { kind: 'stay', place: 'rooftop-cafe', seconds: 60 }),
  w('caf-05', place('rooftop-cafe', { when: 'return' })),
  feature('caf-06', 'rooftop parkour course'),

  // U. Rootbound Hollow
  w('roo-01', place('rootbound-hollow')),
  w('roo-02', place('rootbound-inside')),
  w('roo-03', { kind: 'stay', place: 'rootbound-inside', seconds: 40 }),
  w('roo-04', place('rootbound-hollow', { when: 'return' })),
  w('roo-05', { kind: 'leave', place: 'rootbound-hollow' }),

  // V. Sky islands (seen from the island; visitors cannot reach them)
  w('ski-01', { kind: 'face', target: 'sky-islands', place: 'outside', withinDeg: 10 }),
  feature('ski-02', 'reachable sky islands'),
  feature('ski-03', 'reachable sky islands'),
  feature('ski-04', 'reachable sky islands'),
  feature('ski-05', 'reachable sky islands'),

  // W. Hot Dog Man (a conversation = buying a hot dog)
  w('hot-01', ev('hot-dog-served')),
  w('hot-02', { kind: 'after', line: 'hot-01', seconds: 8 }),
  w('hot-03', ev('hot-dog-served', { nth: 2 })),
  w('hot-04', ev('hot-dog-served', { nth: 3 })),
  w('hot-05', { kind: 'stay', place: 'hot-dog-cart', seconds: 30, noServe: true }),
  w('hot-06', { kind: 'leave', place: 'hot-dog-cart', afterServe: true }),

  // X. Pocket worlds, general
  gated('pkt-01', POCKET), gated('pkt-02', POCKET), gated('pkt-03', POCKET), gated('pkt-04', POCKET), gated('pkt-05', POCKET),
  gated('pkt-06', POCKET), gated('pkt-07', POCKET), gated('pkt-08', POCKET), gated('pkt-09', POCKET), gated('pkt-10', POCKET),

  // Y. Named pocket worlds (their clips are held out of the public build)
  gated('w01-01', W01), gated('w01-02', W01), gated('w01-03', W01), gated('w01-04', W01),
  gated('w02-01', 'pocket world W02 is dormant'), gated('w02-02', 'pocket world W02 is dormant'), gated('w02-03', 'pocket world W02 is dormant'),
  gated('w09-01', 'pocket world W09 is dormant'), gated('w09-02', 'pocket world W09 is dormant'), gated('w09-03', 'pocket world W09 is dormant'),

  // Z–AE. Features still to be built
  ...['rel-01', 'rel-02', 'rel-03', 'rel-04', 'rel-05', 'rel-06', 'rel-07', 'rel-08', 'rel-09', 'rel-10'].map((id) => feature(id, 'hidden relics (plan 8.1)')),
  ...['bk-01', 'bk-02', 'bk-03', 'bk-04', 'bk-05'].map((id) => feature(id, "secret bookcase and Founder's Study (plan 8.2)")),
  ...['pk-01', 'pk-02', 'pk-03', 'pk-04', 'pk-05', 'pk-06'].map((id) => feature(id, 'rooftop parkour (plan 8.3)')),
  ...['fsh-01', 'fsh-02', 'fsh-03', 'fsh-04', 'fsh-05', 'fsh-06'].map((id) => feature(id, 'fishing on the pier (plan 8.4)')),
  ...['zip-01', 'zip-02', 'zip-03', 'zip-04', 'zip-05'].map((id) => feature(id, 'zip line (plan 8.9)')),
  ...['wfl-01', 'wfl-02', 'wfl-03'].map((id) => feature(id, 'waterfall at Cascade Rock (plan 8.8)')),

  // AF. Safety and small mishaps
  feature('saf-01', 'safety net that catches falls'),
  feature('saf-02', 'safety net that catches falls'),
  w('saf-03', { kind: 'stuck', seconds: 1, place: 'rooftop-cafe' }),
  w('saf-04', { kind: 'stuck', seconds: 10 }),
  w('saf-05', ev('tab-return')),
  w('saf-06', ev('quality-auto-lowered')),

  // AG. Idle: four takes of ONE rotating cue (next take each time, at most every 5 minutes).
  w('idl-01', { kind: 'idle', seconds: 90, every: 300 }),
  w('idl-02', { kind: 'idle', seconds: 90, every: 300 }),
  w('idl-03', { kind: 'idle', seconds: 90, every: 300 }),
  w('idl-04', { kind: 'idle', seconds: 90, every: 300 }),

  // AH. Leaving
  // Audio cannot play on page unload, so these need a "Leave museum" moment the museum does not have yet.
  feature('bye-01', 'a "Leave museum" choice and farewell moment'),
  feature('bye-02', 'a "Leave museum" choice and farewell moment'),
  feature('bye-03', 'a "Leave museum" choice and farewell moment'),
];

export const NARRATION_BY_ID: ReadonlyMap<string, NarrationEntry> = new Map(NARRATION_SCRIPT.map((e) => [e.id, e]));
