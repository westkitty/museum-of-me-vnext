// Feeds the narration director from what the museum already knows: the
// visitor's position, look and input, the current zone, interaction focus, UI
// panels, preferences and a few island features. No new player and no new
// audio path: lines are said through App.narration (NarrationPlayer).

import { NarrationDirector, type NarrationMemoryState, type NarrationMemoryStore, type NarrationSnapshot } from '../audio/NarrationDirector';
import type { NarrationPlayer } from '../audio/NarrationPlayer';
import { EXHIBITS_BY_ID } from '../content/collection.generated';
import { NARRATION_SCRIPT, type NarrationEvent, type NarrationPlace } from '../content/narrationScript';
import type { WingId } from '../content/types';
import { ZONES, type ZoneId } from '../world/layout';
import { WAYMARKER_POSTS } from '../world/exterior/ExteriorWaymarkers';
import { FIREFLY_COUNTS, fireflyHomes } from '../world/exterior/NightSkyLife';
import { lanternWalkStations } from '../world/exterior/ExteriorSignatureFeatures';
import { NIGHT_MOON_DIRECTION } from '../world/Sky';
import { SKY_ISLANDS_ANCHOR } from '../world/exterior/ExteriorDistantIslands';
import {
  ANCIENT_TREE_CENTER, ANCIENT_TREE_CLEARING_RADIUS, ISLAND_OUTLINE, LAGOON_OUTLINE, LIGHTHOUSE_PENINSULA_CENTER, OBSERVATORY_CENTER, isSiteLand,
  PIER_JUNCTION, PIER_JUNCTION_TO_DOORS, ROOTBOUND_HOLLOW_CENTER, ROOTBOUND_HOLLOW_PORTAL,
} from '../world/exterior/IslandSiteLayout';
import { LIGHTHOUSE_GALLERY_Y, LIGHTHOUSE_TERRACE_Y } from '../world/exterior/ExteriorLighthouse';
import { ROOTBOUND_THRESHOLD_Y } from '../world/exterior/ExteriorRootboundHollow';
import { HOT_DOG_STAND_CENTER, ROOF_CAFE_DECK, ROOF_CAFE_TABLES, ROOF_DECK_Y } from '../world/exterior/rooftopLayout';

/** The parts of App the narrator reads. */
export interface NarrationHost {
  readonly narration: NarrationPlayer;
  readonly isOutside: boolean;
  readonly currentZone: ZoneId;
  readonly player: { readonly position: { x: number; y: number; z: number }; readonly pitch: number; readonly airJumpsInUse: number };
  readonly input: { isDown(action: 'forward' | 'back' | 'left' | 'right' | 'run'): boolean };
  /** Unit XZ direction the camera faces. */
  cameraForwardXZ(): readonly [number, number];
  readonly interactionExhibitId: string | null;
  readonly hotDogServes: number;
  /** The cinema's playback state ('playing', 'paused', 'ended', …), or null before the cinema exists. */
  readonly filmState: string | null;
  /** Adaptive resolution has reached its floor (quality lowered automatically). */
  readonly resolutionAtFloor: boolean;
  /** Where a shooting star started, while one is crossing the sky. */
  readonly shootingStar: readonly [number, number, number] | null;
  /** Unit 3-D direction the camera faces. */
  cameraForward(): readonly [number, number, number];
  /** Where the lagoon fish circle (x, z). */
  readonly fishCentres: readonly (readonly [number, number])[];
  /** Points along each visible lighthouse beam. */
  beamPoints(): readonly (readonly [number, number, number])[];
  /** A menu or panel holds the visitor's input. */
  readonly uiOpen: boolean;
  /** Touch or keyboard and mouse. */
  readonly inputMode: 'touch' | 'keyboard';
  readonly reducedMotion: boolean;
}

export const NARRATION_MEMORY_KEY = 'museum.narration.memory.v1';

export function localNarrationMemory(storage: Storage | null = safeStorage()): NarrationMemoryStore {
  return {
    load() {
      try { return storage ? JSON.parse(storage.getItem(NARRATION_MEMORY_KEY) ?? 'null') as NarrationMemoryState | null : null; } catch { return null; }
    },
    save(state) {
      try { storage?.setItem(NARRATION_MEMORY_KEY, JSON.stringify(state)); } catch { /* storage full or blocked: memory lasts this visit only */ }
    },
  };
}

function safeStorage(): Storage | null {
  try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch { return null; }
}

const TICK = 0.25;
const WINGS = new Set<string>(['north', 'south', 'east', 'west', 'media', 'infra']);
const INDOOR_PLACES = new Set<string>(['rotunda', 'balcony', 'sanctuary', 'cinema', ...WINGS]);
const DOORS: readonly [number, number] = [PIER_JUNCTION[0], PIER_JUNCTION[1] - PIER_JUNCTION_TO_DOORS];
const ROTUNDA_CENTRE = ZONES.find((z) => z.id === 'rotunda')?.center ?? null;
const WING_CENTRES = ZONES.filter((z) => WINGS.has(z.id)).map((z) => z.center);
/** Each wing's slab: progress is measured along it from the rotunda end. */
const WING_SLABS = new Map(ZONES.filter((z) => WINGS.has(z.id)).flatMap((z) => {
  const slab = z.shapes.find((shape) => shape.kind === 'slab');
  return slab && slab.kind === 'slab' ? [[z.id, slab] as const] : [];
}));
/** Points the visitor walks round: the balcony rings the rotunda. */
const LOOP_CENTRES: Partial<Record<NarrationPlace, readonly [number, number]>> = {
  ...(ROTUNDA_CENTRE ? { balcony: [ROTUNDA_CENTRE[0], ROTUNDA_CENTRE[2]] as const } : {}),
  'ancient-tree': [ANCIENT_TREE_CENTER[0], ANCIENT_TREE_CENTER[2]],
};

/** Firefly homes (x, z), the same layout the night sky draws. */
const FIREFLIES: readonly (readonly [number, number])[] = (() => {
  const homes = fireflyHomes(FIREFLY_COUNTS.high);
  const out: [number, number][] = [];
  for (let i = 0; i < homes.length; i += 3) out.push([homes[i], homes[i + 2]]);
  return out;
})();
const MOON: readonly [number, number, number] = [NIGHT_MOON_DIRECTION.x, NIGHT_MOON_DIRECTION.y, NIGHT_MOON_DIRECTION.z];
const STAR_SEEN_DEG = 40;
/** Gallery-deck positions by the lighthouse core (half-width 2.2 m), where the lens is. */
const LENS_REACH = 3.4;

/** The lantern bollards of the Moonlit lantern walk (x, z). */
const LANTERNS: readonly (readonly [number, number])[] = lanternWalkStations().map((s) => [s.bx, s.bz] as const);

/** The nearest firefly home to a point, and its distance. */
export function nearestFirefly(x: number, z: number): { readonly at: readonly [number, number]; readonly distance: number } {
  let best = FIREFLIES[0];
  let bestD = Infinity;
  for (const f of FIREFLIES) {
    const d = Math.hypot(f[0] - x, f[1] - z);
    if (d < bestD) { bestD = d; best = f; }
  }
  return { at: best, distance: bestD };
}

function angle3(f: readonly [number, number, number], dx: number, dy: number, dz: number): number {
  const len = Math.hypot(dx, dy, dz) || 1;
  const cos = (f[0] * dx + f[1] * dy + f[2] * dz) / len;
  return (Math.acos(Math.max(-1, Math.min(1, cos))) * 180) / Math.PI;
}

/** The fish the visitor faces most directly, as a facing entry. */
function nearestFish(fish: readonly (readonly [number, number])[], x: number, z: number, fx: number, fz: number) {
  let best: { angleDeg: number; distance: number } | null = null;
  for (const [cx, cz] of fish) {
    const a = angleTo(fx, fz, x, z, cx, cz);
    if (a.distance <= 20 && (!best || a.angleDeg < best.angleDeg)) best = a;
  }
  return best ? { fish: best } : null;
}

/** How far along a wing the visitor is (0 at the rotunda end, 1 at the far end). */
export function wingProgress(wing: string, x: number, z: number): number | null {
  const slab = WING_SLABS.get(wing as ZoneId);
  if (!slab || slab.kind !== 'slab') return null;
  const along = x * slab.dir[0] + z * slab.dir[2];
  const outward = Math.max(0, Math.min(1, (along - slab.alongMin) / (slab.alongMax - slab.alongMin)));
  // Visitors walk the south wing from its entrance (the far end) toward the rotunda.
  return wing === 'south' ? 1 - outward : outward;
}

/** The island places the visitor is in (outside only). Pure, for tests. */
export function islandPlaces(x: number, y: number, z: number): NarrationPlace[] {
  const out: NarrationPlace[] = ['outside'];
  const d2 = (cx: number, cz: number) => Math.hypot(x - cx, z - cz);
  if (d2(DOORS[0], DOORS[1]) <= 32 && z >= DOORS[1] - 4) out.push('plaza');
  const lh = d2(LIGHTHOUSE_PENINSULA_CENTER[0], LIGHTHOUSE_PENINSULA_CENTER[2]);
  if (lh <= 14) {
    out.push('lighthouse');
    if (y > LIGHTHOUSE_TERRACE_Y + 1.5) out.push('lighthouse-climb');
    if (y > (LIGHTHOUSE_TERRACE_Y + LIGHTHOUSE_GALLERY_Y) / 2) out.push('lighthouse-half');
    if (y >= LIGHTHOUSE_GALLERY_Y - 0.5) out.push('lighthouse-gallery');
    if (y >= LIGHTHOUSE_GALLERY_Y - 0.5 && Math.max(Math.abs(x - LIGHTHOUSE_PENINSULA_CENTER[0]), Math.abs(z - LIGHTHOUSE_PENINSULA_CENTER[2])) <= LENS_REACH) out.push('lighthouse-lens');
  }
  const obs = d2(OBSERVATORY_CENTER[0], OBSERVATORY_CENTER[2]);
  if (obs <= 16) out.push('observatory');
  if (obs <= 6 && y >= OBSERVATORY_CENTER[1] - 0.3) out.push('observatory-inside');
  if (distanceToOutline(x, z, LAGOON_OUTLINE) <= 4) out.push('lagoon-bank');
  if (d2(ANCIENT_TREE_CENTER[0], ANCIENT_TREE_CENTER[2]) <= ANCIENT_TREE_CLEARING_RADIUS) out.push('ancient-tree');
  if (d2(ROOTBOUND_HOLLOW_PORTAL[0], ROOTBOUND_HOLLOW_PORTAL[1]) <= 6 || d2(ROOTBOUND_HOLLOW_CENTER[0], ROOTBOUND_HOLLOW_CENTER[2]) <= 5) out.push('rootbound-hollow');
  if (d2(ROOTBOUND_HOLLOW_CENTER[0], ROOTBOUND_HOLLOW_CENTER[2]) <= 5 && y < ROOTBOUND_THRESHOLD_Y) out.push('rootbound-inside');
  const onRoof = y > ROOF_DECK_Y - 1;
  if (onRoof && x >= ROOF_CAFE_DECK.minX && x <= ROOF_CAFE_DECK.maxX && z >= ROOF_CAFE_DECK.minZ && z <= ROOF_CAFE_DECK.maxZ) out.push('rooftop-cafe');
  if (onRoof && ROOF_CAFE_TABLES.some((t) => d2(t[0], t[2]) <= 2.5)) out.push('cafe-tables');
  if (onRoof && x >= ROOF_CAFE_DECK.minX && x <= ROOF_CAFE_DECK.maxX && z >= ROOF_CAFE_DECK.minZ && z <= ROOF_CAFE_DECK.maxZ
    && Math.min(x - ROOF_CAFE_DECK.minX, ROOF_CAFE_DECK.maxX - x, z - ROOF_CAFE_DECK.minZ, ROOF_CAFE_DECK.maxZ - z) <= 1.5) out.push('cafe-edge');
  if (onRoof && d2(HOT_DOG_STAND_CENTER[0], HOT_DOG_STAND_CENTER[2]) <= 4) out.push('hot-dog-cart');
  if (WAYMARKER_POSTS.some((post) => d2(post.x, post.z) <= 4)) out.push('waymarkers');
  // The coast: on island land, near the island's own outline (the sea). The lagoon has a separate outline.
  if (isSiteLand(x, z)) {
    const sea = distanceToOutline(x, z, ISLAND_OUTLINE);
    if (sea <= 6) out.push('shore');
    if (sea <= 2) out.push('water-edge');
  }
  return out;
}

function distanceToOutline(x: number, z: number, outline: readonly (readonly [number, number])[]): number {
  let best = Infinity;
  for (let i = 0; i < outline.length; i++) {
    const [ax, az] = outline[i];
    const [bx, bz] = outline[(i + 1) % outline.length];
    const dx = bx - ax, dz = bz - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    best = Math.min(best, Math.hypot(x - (ax + t * dx), z - (az + t * dz)));
  }
  return best;
}

function angleTo(fx: number, fz: number, px: number, pz: number, tx: number, tz: number): { angleDeg: number; distance: number } {
  const dx = tx - px, dz = tz - pz;
  const distance = Math.hypot(dx, dz);
  const cos = distance > 0 ? (fx * dx + fz * dz) / distance : 1;
  return { angleDeg: (Math.acos(Math.max(-1, Math.min(1, cos))) * 180) / Math.PI, distance };
}

export class NarrationTriggers {
  readonly director: NarrationDirector;
  private sinceTick = 0;
  private wasMoving = false;
  private wasSprinting = false;
  private airJumps = 0;
  private serves: number;
  private stuckFrom: { t: number; x: number; z: number } | null = null;
  private stuckSeconds = 0;
  private arrived = false;
  private filmState: string | null = null;
  private filmsEnded = 0;
  private wasInCinema = false;
  private atFloor = false;
  private starCounted = false;
  private lastActivity = 0;
  private lastForward: readonly [number, number] = [0, 0];
  private readonly loopState = new Map<NarrationPlace, { last: number; swept: number }>();

  constructor(private readonly host: NarrationHost, store: NarrationMemoryStore = localNarrationMemory(), private readonly clock: () => number = () => performance.now() / 1000) {
    this.serves = host.hotDogServes;
    this.director = new NarrationDirector(NARRATION_SCRIPT, {
      has: (id) => host.narration.has(id),
      say: (id) => host.narration.play(id),
      get isSpeaking() { return host.narration.isSpeaking; },
    }, store);
  }

  /** The visitor has entered (welcome dismissed): this visit starts. */
  arrive(): void {
    if (this.arrived) return;
    this.arrived = true;
    this.director.arrive(this.clock());
  }

  /** Reset idle/stay timers after returning from a pocket world without reporting tab-return. */
  resetAbsenceTimers(): void {
    if (!this.arrived) return;
    const now = this.clock();
    this.lastActivity = now;
    this.director.resumeAfterAbsence(now);
  }

  /** The tab is visible again: nothing from before is said late; then the tab-return line. */
  returnFromHidden(): void {
    if (!this.arrived) return;
    this.lastActivity = this.clock();
    this.director.resumeAfterAbsence(this.clock());
    this.report('tab-return');
  }

  report(event: NarrationEvent): void {
    this.lastActivity = this.clock();
    if (this.arrived) this.director.report(event, this.clock());
  }

  /** The replay key (L): repeat the last line, never over another. */
  replay(): void {
    this.lastActivity = this.clock();
    this.director.requestReplay(this.clock());
  }

  /** The context of a pending action ended (its panel closed): an unspoken reply is dropped. */
  retract(event: NarrationEvent): void {
    if (this.arrived) this.director.retract(event, this.clock());
  }

  /** Call every frame; the director runs a few times a second. */
  update(dt: number): void {
    this.sinceTick += dt;
    if (this.sinceTick < TICK) return;
    this.sinceTick = 0;
    const snapshot = this.snapshot();
    this.director.update(snapshot);
  }

  private snapshot(): NarrationSnapshot {
    const h = this.host;
    const now = this.clock();
    const { x, y, z } = h.player.position;
    const film = h.filmState;
    const moving = h.input.isDown('forward') || h.input.isDown('back') || h.input.isDown('left') || h.input.isDown('right');
    if (this.arrived) {
      if (moving && !this.wasMoving) this.report('move-start');
      const sprinting = moving && h.input.isDown('run');
      if (sprinting && !this.wasSprinting) this.report('sprint');
      this.wasSprinting = sprinting;
      if (h.player.airJumpsInUse > this.airJumps) this.report('double-jump');
      if (h.hotDogServes > this.serves) this.report('hot-dog-served');
    }
    // The cinema: films starting/ending, and leaving partway through one.
    if (film === 'playing' && this.filmState !== 'playing') h.narration.stop?.();
    if (this.arrived && film === 'ended' && this.filmState !== 'ended') { this.filmsEnded++; this.report('film-ended'); }
    const inCinema = !h.isOutside && h.currentZone === 'cinema';
    if (this.arrived && this.wasInCinema && !inCinema && (film === 'playing' || film === 'paused')) this.report('film-left');
    if (this.arrived && h.resolutionAtFloor && !this.atFloor) this.report('quality-auto-lowered');
    // A shooting star counts once, if it crosses near where the visitor is looking.
    const star = h.isOutside ? h.shootingStar : null;
    if (!star) this.starCounted = false;
    else if (this.arrived && !this.starCounted && angle3(h.cameraForward(), star[0] - x, star[1] - (y + 1.6), star[2] - z) <= STAR_SEEN_DEG) {
      this.starCounted = true;
      this.report('shooting-star');
    }
    this.atFloor = h.resolutionAtFloor;
    this.filmState = film;
    this.wasInCinema = inCinema;
    this.wasMoving = moving;
    this.airJumps = h.player.airJumpsInUse;
    this.serves = h.hotDogServes;

    // Pressing to move without getting anywhere.
    if (moving) {
      if (!this.stuckFrom || Math.hypot(x - this.stuckFrom.x, z - this.stuckFrom.z) > 0.5) this.stuckFrom = { t: now, x, z };
      this.stuckSeconds = now - this.stuckFrom.t;
    } else { this.stuckFrom = null; this.stuckSeconds = 0; }

    const places = new Set<NarrationPlace>();
    const firefly = h.isOutside ? nearestFirefly(x, z) : null;
    if (h.isOutside) {
      for (const p of islandPlaces(x, y, z)) places.add(p);
      if (firefly && firefly.distance <= 3) places.add('among-fireflies');
      if (firefly && firefly.distance <= 10 && places.has('lagoon-bank')) places.add('lagoon-fireflies');
    }
    else if (INDOOR_PLACES.has(h.currentZone)) places.add(h.currentZone as NarrationPlace);

    const [fx, fz] = h.cameraForwardXZ();
    if (moving || Math.hypot(fx - this.lastForward[0], fz - this.lastForward[1]) > 0.02) this.lastActivity = now;
    this.lastForward = [fx, fz];
    const facing: NarrationSnapshot['facing'] = h.isOutside ? {
      museum: angleTo(fx, fz, x, z, DOORS[0], DOORS[1]),
      'sky-islands': angleTo(fx, fz, x, z, SKY_ISLANDS_ANCHOR[0], SKY_ISLANDS_ANCHOR[2]),
      // Looking out: facing away from the island's middle.
      'away-from-island': angleTo(fx, fz, x, z, 2 * x, 2 * z),
      telescope: angleTo(fx, fz, x, z, OBSERVATORY_CENTER[0], OBSERVATORY_CENTER[2]),
      moon: { angleDeg: angle3(h.cameraForward(), MOON[0], MOON[1], MOON[2]), distance: Infinity },
      ...(firefly ? { fireflies: angleTo(fx, fz, x, z, firefly.at[0], firefly.at[1]) } : {}),
      ...(nearestFish(h.fishCentres, x, z, fx, fz) ?? {}),
      'lantern-walk': LANTERNS.map(([lx, lz]) => angleTo(fx, fz, x, z, lx, lz)).sort((a, b) => a.distance - b.distance)[0],
      ...(places.has('lighthouse-gallery') ? { beam: h.beamPoints().map(([bx, , bz]) => angleTo(fx, fz, x, z, bx, bz)).sort((a, b) => a.angleDeg - b.angleDeg)[0] } : {}),
    } : {
      // The nearest wing doorway the visitor faces from the rotunda.
      'wing-doorway': WING_CENTRES.map((c) => angleTo(fx, fz, x, z, c[0], c[2])).sort((a, b) => a.angleDeg - b.angleDeg)[0],
    };

    // Walking round a place: the angle swept around its centre during this stay.
    const loops: Partial<Record<NarrationPlace, number>> = {};
    for (const [place, centre] of Object.entries(LOOP_CENTRES) as [NarrationPlace, readonly [number, number]][]) {
      if (!places.has(place)) { this.loopState.delete(place); continue; }
      const angle = Math.atan2(z - centre[1], x - centre[0]);
      const st = this.loopState.get(place);
      if (!st) { this.loopState.set(place, { last: angle, swept: 0 }); continue; }
      let delta = angle - st.last;
      if (delta > Math.PI) delta -= 2 * Math.PI;
      if (delta < -Math.PI) delta += 2 * Math.PI;
      st.swept += delta;
      st.last = angle;
      loops[place] = Math.abs(st.swept) * 180 / Math.PI;
    }
    const exhibitWing = h.interactionExhibitId ? EXHIBITS_BY_ID.get(h.interactionExhibitId)?.wing ?? null : null;
    return {
      now,
      places,
      pitch: h.player.pitch,
      moving,
      facing,
      rotundaCentreDistance: !h.isOutside && ROTUNDA_CENTRE ? Math.hypot(x - ROTUNDA_CENTRE[0], z - ROTUNDA_CENTRE[2]) : null,
      wingExhibit: exhibitWing && WINGS.has(h.currentZone) && exhibitWing === h.currentZone ? exhibitWing as WingId : null,
      stuckSeconds: this.stuckSeconds,
      serves: h.hotDogServes,
      filmPlaying: film === 'playing',
      loops,
      wingProgress: WINGS.has(h.currentZone) && !h.isOutside ? wingProgress(h.currentZone, x, z) : null,
      reducedMotion: h.reducedMotion,
      inputMode: h.inputMode,
      uiOpen: h.uiOpen,
      idleSeconds: now - this.lastActivity,
      focusExhibit: h.interactionExhibitId,
    };
  }

  /** The cinema programme opened: the pre-show for the first film, or for a later one. */
  programmeOpened(): void {
    this.report(this.filmsEnded === 0 ? 'cinema-preshow' : 'cinema-preshow-later');
  }
}
