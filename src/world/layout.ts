import type { WingId } from '../content/types';
import { worldsVaultZoneVolumes } from './worldsvault/routeSpec';

/**
 * THE MUSEUM'S SPATIAL SPINE.
 *
 * Pure data and pure maths — no Three.js. Geometry, collision, streaming zones,
 * the map, wayfinding and exhibit anchors are all derived from this one module,
 * so the building can never disagree with itself.
 *
 * Coordinate system: Y up, −Z north, +X east, +Z south, −X west. Metres.
 */

export type Vec3 = readonly [number, number, number];

export interface Box {
  /** Centre. */
  readonly c: Vec3;
  /** Half-extents. */
  readonly h: Vec3;
}

// ── Rotunda ────────────────────────────────────────────────────────────────

/** Inner apothem of the octagon: wall face sits 16 m from the centre. */
export const ROTUNDA_APOTHEM = 16;
export const ROTUNDA_WALL = 1.2;
/** Balcony floor height. Two architectural levels. */
export const LEVEL_1_Y = 10;
/** Inner edge of the balcony ring — the atrium opening. */
export const BALCONY_INNER_APOTHEM = 11;
/** Where the dome springs from the drum. */
export const DOME_SPRING_Y = 19;
/** Interior apex. Plan §6.3 asks for roughly 25 m floor-to-dome. */
export const DOME_APEX_Y = 25;
export const GROUND_Y = 0;

/** The eight octagon faces, by compass bearing. Index 0 is north. */
export const OCTAGON_FACES = ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw'] as const;
export type OctagonFace = (typeof OCTAGON_FACES)[number];

/** Outward unit normal of each octagon face. */
export function faceDirection(face: OctagonFace): Vec3 {
  const i = OCTAGON_FACES.indexOf(face);
  const a = (i * Math.PI) / 4;
  // i=0 → north (0,0,−1); rotating clockwise when viewed from above.
  return [Math.sin(a), 0, -Math.cos(a)];
}

/** Right-hand vector when walking along `dir` with Y up. */
export function rightOf(dir: Vec3): Vec3 {
  return [-dir[2], 0, dir[0]];
}

export function add(a: Vec3, b: Vec3, s = 1): Vec3 {
  return [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
}

/** Point at `along` metres outward from the centre plus `lateral` metres right. */
export function place(dir: Vec3, along: number, lateral = 0, y = 0): Vec3 {
  const r = rightOf(dir);
  return [dir[0] * along + r[0] * lateral, y, dir[2] * along + r[2] * lateral];
}

// ── Wings ──────────────────────────────────────────────────────────────────

export interface BaySpec {
  /** 0-based index along the hall, outward from the rotunda. */
  readonly slot: number;
  readonly side: 'left' | 'right';
  /** Half-width along the hall axis. */
  readonly halfAlong: number;
  /** Depth outward from the hall wall. */
  readonly depth: number;
  readonly height: number;
}

export interface WingSpec {
  readonly id: WingId;
  readonly face: OctagonFace;
  readonly level: 0 | 1;
  /** Floor height of this wing. */
  readonly floorY: number;
  /** Clear opening of the threshold arch. */
  readonly archWidth: number;
  readonly archHeight: number;
  /** Connector corridor: from the rotunda wall out to the hall. */
  readonly corridorFrom: number;
  readonly corridorTo: number;
  readonly corridorHalfWidth: number;
  /** Main hall. */
  readonly hallFrom: number;
  readonly hallTo: number;
  readonly hallHalfWidth: number;
  readonly hallHeight: number;
  /** Distance between bay centres along the hall. */
  readonly bayPitch: number;
  /** Distance from `hallFrom` to the first bay centre. */
  readonly bayLead: number;
  readonly bayDepth: number;
  readonly bayHalfAlong: number;
  readonly bayHeight: number;
  /** Clear opening between hall and bay. */
  readonly bayOpening: number;
  /** Exhibit IDs in visitor order, alternating left/right outward. */
  readonly exhibits: readonly string[];
}

const BAY_PITCH = 18;
const BAY_LEAD = 9;
const BAY_DEPTH = 16;
const BAY_HALF_ALONG = 8;
const BAY_OPENING = 9;
export const HALL_SIDE_WALL_THICKNESS = 0.6;

export const WINGS: readonly WingSpec[] = [
  {
    id: 'north', face: 'n', level: 0, floorY: GROUND_Y,
    archWidth: 10, archHeight: 8,
    corridorFrom: ROTUNDA_APOTHEM, corridorTo: 24, corridorHalfWidth: 5,
    hallFrom: 24, hallTo: 96, hallHalfWidth: 8, hallHeight: 14,
    bayPitch: BAY_PITCH, bayLead: BAY_LEAD, bayDepth: BAY_DEPTH,
    // Bay walls run baseY..bayHeight at GROUND_Y. The media and infra wings
    // (nw/ne) run diagonally over the north wing's bays at LEVEL_1_Y = 10; at
    // the old bayHeight of 12 a north bay's own side wall stood two metres
    // taller than that floor, poking straight through it and blocking the
    // exhibit bays directly above (E14, E34) with a wall no visitor could see
    // coming. 9 matches the east/west bays and stays clear of the floor above.
    bayHalfAlong: BAY_HALF_ALONG, bayHeight: 9, bayOpening: BAY_OPENING,
    exhibits: ['E01', 'E02', 'E03', 'E04', 'E05', 'E06', 'E07', 'E08'],
  },
  {
    id: 'east', face: 'e', level: 0, floorY: GROUND_Y,
    archWidth: 9, archHeight: 7,
    corridorFrom: ROTUNDA_APOTHEM, corridorTo: 24, corridorHalfWidth: 4.5,
    hallFrom: 24, hallTo: 96, hallHalfWidth: 7, hallHeight: 10,
    bayPitch: BAY_PITCH, bayLead: BAY_LEAD, bayDepth: BAY_DEPTH,
    bayHalfAlong: BAY_HALF_ALONG, bayHeight: 9, bayOpening: BAY_OPENING,
    exhibits: ['E17', 'E18', 'E19', 'E20', 'E21', 'E22', 'E23'],
  },
  {
    id: 'south', face: 's', level: 0, floorY: GROUND_Y,
    archWidth: 11, archHeight: 8,
    corridorFrom: ROTUNDA_APOTHEM, corridorTo: 24, corridorHalfWidth: 5.5,
    hallFrom: 24, hallTo: 114, hallHalfWidth: 9, hallHeight: 11,
    bayPitch: BAY_PITCH, bayLead: BAY_LEAD, bayDepth: BAY_DEPTH,
    bayHalfAlong: BAY_HALF_ALONG, bayHeight: 10, bayOpening: BAY_OPENING,
    exhibits: ['E24', 'E25', 'E26', 'E27', 'E28', 'E29', 'E30', 'E31', 'E32', 'E33'],
  },
  {
    id: 'west', face: 'w', level: 0, floorY: GROUND_Y,
    archWidth: 9, archHeight: 7,
    corridorFrom: ROTUNDA_APOTHEM, corridorTo: 24, corridorHalfWidth: 4.5,
    hallFrom: 24, hallTo: 60, hallHalfWidth: 7, hallHeight: 10,
    bayPitch: BAY_PITCH, bayLead: BAY_LEAD, bayDepth: BAY_DEPTH,
    bayHalfAlong: BAY_HALF_ALONG, bayHeight: 9, bayOpening: BAY_OPENING,
    exhibits: ['E09', 'E10', 'E11', 'E12'],
  },
  {
    id: 'media', face: 'nw', level: 1, floorY: LEVEL_1_Y,
    archWidth: 8, archHeight: 6.5,
    corridorFrom: ROTUNDA_APOTHEM, corridorTo: 26, corridorHalfWidth: 4,
    hallFrom: 26, hallTo: 62, hallHalfWidth: 6.5, hallHeight: 8,
    bayPitch: BAY_PITCH, bayLead: BAY_LEAD, bayDepth: 14,
    bayHalfAlong: 7, bayHeight: 7.5, bayOpening: 8,
    exhibits: ['E13', 'E14', 'E15', 'E16'],
  },
  {
    id: 'infra', face: 'ne', level: 1, floorY: LEVEL_1_Y,
    archWidth: 8, archHeight: 6.5,
    corridorFrom: ROTUNDA_APOTHEM, corridorTo: 26, corridorHalfWidth: 4,
    hallFrom: 26, hallTo: 48, hallHalfWidth: 6.5, hallHeight: 9,
    bayPitch: BAY_PITCH, bayLead: BAY_LEAD, bayDepth: 18,
    bayHalfAlong: 9, bayHeight: 8.5, bayOpening: 9,
    exhibits: ['E34', 'E35'],
  },
];

export const WING_BY_ID = new Map(WINGS.map((w) => [w.id, w]));

/**
 * Which bay an exhibit occupies. Visitors meet exhibits in numeric order by
 * alternating sides as they walk outward, which keeps the route legible.
 */
export function bayForIndex(index: number): { slot: number; side: 'left' | 'right' } {
  return { slot: Math.floor(index / 2), side: index % 2 === 0 ? 'left' : 'right' };
}

export interface ExhibitPlacement {
  readonly exhibitId: string;
  readonly wing: WingId;
  readonly slot: number;
  readonly side: 'left' | 'right';
  /** Centre of the bay floor. The hero object stands here. */
  readonly anchor: Vec3;
  /** In the hall, directly outside the bay opening. */
  readonly doorway: Vec3;
  /** Inside the bay, in front of the hero object — where a visitor stands. */
  readonly visitorSpot: Vec3;
  /** Axis-aligned bounds the exhibit owns. */
  readonly bounds: Box;
  /** Outward direction of the wing, for orienting the hero object. */
  readonly facing: Vec3;
}

/** Resolve every exhibit's world placement from the wing specs. */
export function computePlacements(): readonly ExhibitPlacement[] {
  const out: ExhibitPlacement[] = [];
  for (const w of WINGS) {
    const dir = faceDirection(w.face);
    w.exhibits.forEach((exhibitId, i) => {
      const { slot, side } = bayForIndex(i);
      const r = rightOf(dir);
      const along = w.hallFrom + w.bayLead + slot * w.bayPitch;
      const sign = side === 'right' ? 1 : -1;
      const lateral = sign * (w.hallHalfWidth + w.bayDepth / 2);
      // Just inside the hall, clear of the wall plane.
      const doorLateral = sign * (w.hallHalfWidth - 1.2);
      out.push({
        exhibitId,
        wing: w.id,
        slot,
        side,
        anchor: place(dir, along, lateral, w.floorY),
        doorway: place(dir, along, doorLateral, w.floorY),
        visitorSpot: place(dir, along, sign * (w.hallHalfWidth + 3.2), w.floorY),
        bounds: {
          c: place(dir, along, lateral, w.floorY + w.bayHeight / 2),
          h: bayHalfExtents(dir, w),
        },
        // The hero object faces back toward the hall, greeting the visitor.
        facing: [-sign * r[0], 0, -sign * r[2]],
      });
    });
  }
  return out;
}

/**
 * Half-extents of a bay in world axes. Wings on diagonal faces are rotated, so
 * the axis-aligned bound is the rotated box's enclosing extent — deliberately
 * slightly generous, which is correct for streaming and activation tests.
 */
function bayHalfExtents(dir: Vec3, w: WingSpec): Vec3 {
  const r = rightOf(dir);
  const a = w.bayHalfAlong;
  const d = w.bayDepth / 2;
  const hx = Math.abs(dir[0]) * a + Math.abs(r[0]) * d;
  const hz = Math.abs(dir[2]) * a + Math.abs(r[2]) * d;
  return [hx, w.bayHeight / 2, hz];
}

export const PLACEMENTS = computePlacements();
export const PLACEMENT_BY_EXHIBIT = new Map(PLACEMENTS.map((p) => [p.exhibitId, p]));

// ── Entrance, plaza, and the main axis ─────────────────────────────────────

export const SOUTH = WING_BY_ID.get('south')!;
/** Vestibule between the south hall and the outside world. */
export const VESTIBULE_FROM = SOUTH.hallTo;
export const VESTIBULE_TO = SOUTH.hallTo + 14;
export const ENTRANCE_DOOR: Vec3 = place(faceDirection('s'), VESTIBULE_TO, 0, GROUND_Y);
/** Where a visitor is standing when the museum opens. */
export const SPAWN_POSITION: Vec3 = place(faceDirection('s'), VESTIBULE_TO - 5, 0, GROUND_Y);
/** Facing: looking north, up the main axis toward the Rotunda. */
export const SPAWN_YAW = 0;
export const PLAZA_DEPTH = 30;
export const PLAZA_HALF_WIDTH = 34;

// ── Non-Euclidean Doorway & Threshold Constants ────────────────────────────
export const ENTRANCE_PORTAL_Z = VESTIBULE_TO; // 128
export const THRESHOLD_PREPARE_DISTANCE = 6;
export const THRESHOLD_PREPARE_Z = ENTRANCE_PORTAL_Z + THRESHOLD_PREPARE_DISTANCE; // 134
export const PORTAL_WIDTH = 7;
export const PORTAL_HEIGHT = 5.2;
/** Sightline buffer behind the real 7 m exterior doorway; not a world-wide Z plane. */
export const PORTAL_VESTIBULE_DEPTH = 6;
export const EXTERIOR_RETURN_POSITION: Vec3 = [0, GROUND_Y, ENTRANCE_PORTAL_Z + 4]; // [0, 0, 132]

// ── Entrance atrium (interior world only) ──────────────────────────────────
/**
 * The impossible reveal. Outside, the visitor walks through a 7 m doorway in a
 * facade a few storeys tall. Inside, that same doorway is the FRONT of a grand
 * hall far wider, deeper and taller than the facade could contain. The two
 * worlds meet at the seam: exterior z = ENTRANCE_PORTAL_Z maps to interior
 * z = ATRIUM_FRONT_Z (the visitor is carried SEAM_OFFSET_Z across it), and the
 * atrium runs from there back to the old vestibule at ENTRANCE_PORTAL_Z.
 */
export const ATRIUM_DEPTH = 34;
export const ATRIUM_HALF_WIDTH = 18;
export const ATRIUM_HEIGHT = 20;
export const ATRIUM_FRONT_Z = ENTRANCE_PORTAL_Z + ATRIUM_DEPTH; // 162, interior only
export const SEAM_OFFSET_Z = ATRIUM_DEPTH;
/** The atrium's own front door, inside. Walking out through it returns outside. */
export const ATRIUM_DOOR: Vec3 = [0, GROUND_Y, ATRIUM_FRONT_Z];
/** Width and height of the opening from the atrium into the vestibule. */
export const ATRIUM_INNER_OPENING_WIDTH = 14;
export const ATRIUM_INNER_OPENING_HEIGHT = 8.6;
export const INTERIOR_ENTRY_POSITION: Vec3 = [0, GROUND_Y, ATRIUM_FRONT_Z - 3]; // [0, 0, 159]
/** The exterior-only physical sphere conceals the existing seam at z=128. */
export const OBSIDIAN_SPHERE_CENTER_Z = ENTRANCE_PORTAL_Z + 10; // 138
export const OBSIDIAN_SPHERE_RADIUS = 10.2;
/**
 * Predictive preparation starts when a visitor walks north past the pier
 * junction on the arrival axis (and always when a ticket is printed). Measured
 * 2026-11-21 on the production build under software WebGL: ticket → entrance
 * ready 11.9 s (17.5 s at 4× CPU throttle). From z = 158 a sprinting visitor
 * reached the seam in ~8 s and was held at the doorway; from here a walk takes
 * ~21 s and a sprint ~10 s, including the obsidian chamber's wading pace.
 * Cold boot on the pier (z = 196) still requests nothing.
 */
export const ENTRANCE_PREWARM_START_Z = ENTRANCE_PORTAL_Z + 56; // 184
/** Kiosk moved from inside the new sphere onto the approach path. */
export const TICKET_KIOSK_POSITION: Vec3 = [-5.6, GROUND_Y, ENTRANCE_PORTAL_Z + 25.5]; // 153.5

// ── Dexter Sanctuary ───────────────────────────────────────────────────────

/**
 * Plan §7: slightly below and behind the central Rotunda axis, reached through a
 * quieter threshold. It descends from the north-west face, passing beneath
 * nothing and arriving in its own quiet volume. It is NOT one of the 35.
 */
export const SANCTUARY_FACE: OctagonFace = 'nw';
export const SANCTUARY_DIR = faceDirection(SANCTUARY_FACE);
export const SANCTUARY_RAMP_FROM = ROTUNDA_APOTHEM;
export const SANCTUARY_RAMP_TO = ROTUNDA_APOTHEM + 30;
export const SANCTUARY_FLOOR_Y = -5;
export const SANCTUARY_RAMP_HALF_WIDTH = 3;
export const SANCTUARY_RADIUS = 14;
export const SANCTUARY_HEIGHT = 9;
export const SANCTUARY_CENTER: Vec3 = place(
  SANCTUARY_DIR,
  SANCTUARY_RAMP_TO + SANCTUARY_RADIUS - 2,
  0,
  SANCTUARY_FLOOR_Y,
);

// ── Vertical circulation ───────────────────────────────────────────────────

export interface StairSpec {
  readonly id: string;
  /** Octagon face whose inside wall the stair follows. */
  readonly face: OctagonFace;
  readonly fromY: number;
  readonly toY: number;
  readonly halfWidth: number;
  /** Radius of the centreline, between balcony void and rotunda wall. */
  readonly radius: number;
  /** Arc offsets about the face normal, in radians. */
  readonly startAngle: number;
  readonly endAngle: number;
  readonly visibleSteps: number;
  readonly collisionSegments: number;
}

/**
 * Two grand stairs wind along the inside of the south-west and south-east
 * Rotunda walls to the balcony. Both carry sequential ramp collision beneath
 * the visible steps, so the capsule controller walks them without a jump and
 * they double as the accessible route.
 *
 * The SW/SE octagon faces are only `side(ROTUNDA_APOTHEM) ≈ 13.3 m` wide. A run
 * A previous 26 m straight run swung each landing into a neighbouring wing's
 * solid lintel. The 13.8 m arc radius sits safely inside the 16 m wall and
 * outside the 11 m balcony void; the +/-0.3 radian endpoints stay within each
 * 45-degree face sector, clear of corner piers and neighbouring thresholds.
 */
export const STAIRS: readonly StairSpec[] = [
  {
    id: 'grand-stair-sw', face: 'sw', fromY: GROUND_Y, toY: LEVEL_1_Y,
    halfWidth: 1.6, radius: 13.8, startAngle: -0.3, endAngle: 0.3,
    visibleSteps: 24, collisionSegments: 8,
  },
  {
    id: 'grand-stair-se', face: 'se', fromY: GROUND_Y, toY: LEVEL_1_Y,
    halfWidth: 1.6, radius: 13.8, startAngle: 0.3, endAngle: -0.3,
    visibleSteps: 24, collisionSegments: 8,
  },
];

/** One point on a grand stair's authoritative centreline arc. */
export function stairArcPoint(stair: StairSpec, t: number): Vec3 {
  const direction = faceDirection(stair.face);
  const baseAngle = Math.atan2(direction[2], direction[0]);
  const angle = baseAngle + stair.startAngle + (stair.endAngle - stair.startAngle) * t;
  const y = stair.fromY + (stair.toY - stair.fromY) * t;
  return [Math.cos(angle) * stair.radius, y, Math.sin(angle) * stair.radius];
}

/**
 * Each grand stair rises under the balcony ring for most of its flight. Where
 * the treads come within a visitor's height of the slab's underside the slab
 * must be open, or a visitor climbing passes through it and a visitor on the
 * balcony walks straight over the stairwell at balcony height and can never
 * descend. The slab is 0.7 m thick at `LEVEL_1_Y`; at `t = 0.7` the tread is
 * 2.3 m below its underside, so the opening starts there.
 */
export const STAIR_OPENING_FROM_T = 0.7;
/** Extra clearance beyond the tread half-width on each side of the well. */
export const STAIR_OPENING_MARGIN = 0.15;

function wrapAngle(a: number): number {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/** Arc parameter of (x, z) along a stair, or null when off its arc span. */
export function stairArcParameter(stair: StairSpec, x: number, z: number): number | null {
  const direction = faceDirection(stair.face);
  const baseAngle = Math.atan2(direction[2], direction[0]);
  const offset = wrapAngle(Math.atan2(z, x) - baseAngle);
  const span = stair.endAngle - stair.startAngle;
  const t = (offset - stair.startAngle) / span;
  return Number.isFinite(t) ? t : null;
}

/** True over the open upper well of either grand stair (one shared authority
 * for the balcony slab hole, its collision mask and tests). */
export function isOverStairOpening(x: number, z: number): boolean {
  const r = Math.hypot(x, z);
  for (const stair of STAIRS) {
    if (Math.abs(r - stair.radius) > stair.halfWidth + STAIR_OPENING_MARGIN) continue;
    const t = stairArcParameter(stair, x, z);
    if (t !== null && t >= STAIR_OPENING_FROM_T && t <= 1) return true;
  }
  return false;
}

/**
 * Ground-floor point in front of a stair foot, on its walking line: where a
 * visitor steps onto the flight from (and off it at the bottom). Routes join
 * the stair here, never diagonally across its lowest treads, whose open inner
 * side drops back to the rotunda floor.
 */
export function stairApproach(stair: StairSpec): Vec3 {
  const p = stairArcPoint(stair, -0.2);
  return [p[0], stair.fromY, p[2]];
}

/** Balcony-level point just beyond a stair head, continuing its ascent
 * tangentially onto the ring. Routes join the balcony here, never across the
 * open well behind the head. */
export function stairLanding(stair: StairSpec, distance = 2.2): Vec3 {
  const direction = faceDirection(stair.face);
  const angle = Math.atan2(direction[2], direction[0]) + stair.endAngle;
  const ascent = Math.sign(stair.endAngle - stair.startAngle);
  const head = stairArcPoint(stair, 1);
  return [
    head[0] - Math.sin(angle) * ascent * distance,
    stair.toY,
    head[2] + Math.cos(angle) * ascent * distance,
  ];
}

/** Octagon face a stair head arrives toward on the balcony ring. */
export function stairArrivalFace(stair: StairSpec): OctagonFace {
  const landing = stairLanding(stair);
  let best: OctagonFace = stair.face;
  let bestDot = -Infinity;
  for (const face of OCTAGON_FACES) {
    if (face === stair.face) continue;
    const d = faceDirection(face);
    const dot = (d[0] * landing[0] + d[2] * landing[2]) / Math.hypot(landing[0], landing[2]);
    if (dot > bestDot) { bestDot = dot; best = face; }
  }
  return best;
}

/** Closed XZ outline of a stair's upper well, for the visible slab hole. */
export function stairOpeningOutline(stair: StairSpec, samples = 8): Array<readonly [number, number]> {
  const direction = faceDirection(stair.face);
  const baseAngle = Math.atan2(direction[2], direction[0]);
  const angleAt = (t: number) => baseAngle + stair.startAngle + (stair.endAngle - stair.startAngle) * t;
  const inner = stair.radius - stair.halfWidth - STAIR_OPENING_MARGIN;
  const outer = stair.radius + stair.halfWidth + STAIR_OPENING_MARGIN;
  const points: Array<readonly [number, number]> = [];
  for (let i = 0; i <= samples; i++) {
    const a = angleAt(STAIR_OPENING_FROM_T + (1 - STAIR_OPENING_FROM_T) * (i / samples));
    points.push([Math.cos(a) * outer, Math.sin(a) * outer]);
  }
  for (let i = samples; i >= 0; i--) {
    const a = angleAt(STAIR_OPENING_FROM_T + (1 - STAIR_OPENING_FROM_T) * (i / samples));
    points.push([Math.cos(a) * inner, Math.sin(a) * inner]);
  }
  return points;
}

// ── Rotunda centre plinth / flight pad ─────────────────────────────────────

/**
 * The rotunda's central orientation plinth, at the room's exact centre. Its
 * top doubles as the flight pad: walking onto it while grounded suspends
 * gravity (see `PlayerController.enterFlight`); landing again on any floor
 * hands control back. Height stays at or under the player's step-up (0.55 m,
 * `PlayerController.STEP_UP`) so it is climbed like any other low kerb rather
 * than needing dedicated stairs.
 */
export const PLINTH_RADIUS = 3.2;
export const PLINTH_HEIGHT = 0.5;
export const PLINTH_TOP_Y = GROUND_Y + PLINTH_HEIGHT;

/**
 * `CollisionWorld` has no round primitive, only axis-aligned floors. A square
 * floor sized to the plinth's own radius circumscribes the circular top --
 * its corners land past the visible disc's edge, over open rotunda floor 0.5 m
 * below -- so a visitor cutting the corner is carried onto a floating,
 * invisible platform. Inscribing the square instead (half-extent = radius /
 * √2) keeps every covered point strictly inside the visible disc: its own
 * corners just touch the circle, so nothing floats. The cost is a thin,
 * uncovered sliver at the disc's cardinal edges, where a visitor arriving
 * dead-on from N/E/S/W steps down onto the ordinary floor half a metre below
 * instead of the lip -- a minor, bounded imperfection, not a floating hazard.
 */
export const PLINTH_FLOOR_HALF = PLINTH_RADIUS / Math.SQRT2;

export const FLIGHT_PAD_CENTER: Vec3 = [0, PLINTH_TOP_Y, 0];
export const FLIGHT_PAD_RADIUS = PLINTH_RADIUS;
export const FLIGHT_PAD_Y_TOLERANCE = 0.6;

export function isOnFlightPad(x: number, z: number, y?: number): boolean {
  if (y !== undefined && Math.abs(y - FLIGHT_PAD_CENTER[1]) > FLIGHT_PAD_Y_TOLERANCE) return false;
  const dx = x - FLIGHT_PAD_CENTER[0];
  const dz = z - FLIGHT_PAD_CENTER[2];
  return dx * dx + dz * dz <= FLIGHT_PAD_RADIUS * FLIGHT_PAD_RADIUS;
}

// ── Zones (streaming, audio, wayfinding, the map) ──────────────────────────

export type ZoneId = 'rotunda' | 'plaza' | 'sanctuary' | 'balcony' | 'cinema' | 'worldsvault' | WingId;

/**
 * Zone volumes. Wings run on diagonals, so an axis-aligned box would swallow the
 * Rotunda; each zone therefore declares the shape that actually describes it.
 */
export type ZoneShape =
  | { readonly kind: 'box'; readonly c: Vec3; readonly h: Vec3 }
  | { readonly kind: 'cylinder'; readonly c: Vec3; readonly radius: number; readonly yMin: number; readonly yMax: number }
  | {
      readonly kind: 'slab';
      readonly dir: Vec3;
      readonly alongMin: number;
      readonly alongMax: number;
      readonly halfWidth: number;
      readonly yMin: number;
      readonly yMax: number;
    };

export interface Zone {
  readonly id: ZoneId;
  readonly label: string;
  /** A zone may be several volumes — the Sanctuary is a narrow ramp plus a room. */
  readonly shapes: readonly ZoneShape[];
  /** A representative standing point — used by the map and by wayfinding. */
  readonly center: Vec3;
  /** Zones whose Layer-2 detail should also be resident while inside this one. */
  readonly neighbours: readonly ZoneId[];
  readonly level: 0 | 1;
}

function shapeContainsXYZ(shape: ZoneShape, x: number, y: number, z: number): boolean {
  switch (shape.kind) {
    case 'box':
      return (
        Math.abs(x - shape.c[0]) <= shape.h[0] &&
        Math.abs(y - shape.c[1]) <= shape.h[1] &&
        Math.abs(z - shape.c[2]) <= shape.h[2]
      );
    case 'cylinder': {
      if (y < shape.yMin || y > shape.yMax) return false;
      const dx = x - shape.c[0];
      const dz = z - shape.c[2];
      return dx * dx + dz * dz <= shape.radius * shape.radius;
    }
    case 'slab': {
      if (y < shape.yMin || y > shape.yMax) return false;
      const along = x * shape.dir[0] + z * shape.dir[2];
      if (along < shape.alongMin || along > shape.alongMax) return false;
      const r = rightOf(shape.dir);
      const lateral = x * r[0] + z * r[2];
      return Math.abs(lateral) <= shape.halfWidth;
    }
  }
}

export function shapeContains(shape: ZoneShape, p: Vec3): boolean {
  return shapeContainsXYZ(shape, p[0], p[1], p[2]);
}

function wingShape(w: WingSpec): ZoneShape {
  // The south wing owns its vestibule, so arriving visitors are already inside.
  const outer = w.id === 'south' ? VESTIBULE_TO : w.hallTo;
  // Zones are level-aware. A ground wing's volume stops at the upper floor even
  // where its hall is taller than that, because a visitor standing at balcony
  // height is on the upper level — and the mezzanine wings run diagonally over
  // the ground wings' bays, so without this clamp a ground wing swallows them.
  const isUpper = w.level === 1;
  return {
    kind: 'slab',
    dir: faceDirection(w.face),
    alongMin: ROTUNDA_APOTHEM - 0.5,
    alongMax: outer + 1,
    halfWidth: w.hallHalfWidth + w.bayDepth + 1,
    yMin: isUpper ? LEVEL_1_Y - 0.6 : w.floorY - 1,
    yMax: isUpper ? w.floorY + w.hallHeight + 2 : Math.min(w.floorY + w.hallHeight + 2, LEVEL_1_Y - 0.6),
  };
}

/** Visitor-facing names for the wing zones. */
const WING_LABELS: Record<WingId, string> = {
  north: 'Starsilk & Drakken Wing',
  east: 'Dex Systems Wing',
  south: 'Games & Play Wing',
  west: 'Archive & Canon Wing',
  media: 'Music, Promptcraft & Media',
  infra: 'Local Systems',
};

export const ZONES: readonly Zone[] = [
  {
    id: 'rotunda', label: 'Reliquary Rotunda', level: 0,
    shapes: [{ kind: 'cylinder', c: [0, 0, 0], radius: ROTUNDA_APOTHEM + 1.5, yMin: -1.5, yMax: LEVEL_1_Y - 0.5 }],
    center: [0, GROUND_Y, 0],
    neighbours: ['north', 'east', 'south', 'west', 'balcony', 'sanctuary'],
  },
  {
    id: 'balcony', label: 'Rotunda Balcony', level: 1,
    shapes: [{ kind: 'cylinder', c: [0, 0, 0], radius: ROTUNDA_APOTHEM + 1.5, yMin: LEVEL_1_Y - 0.5, yMax: LEVEL_1_Y + 8 }],
    center: [0, LEVEL_1_Y, ROTUNDA_APOTHEM - 3],
    neighbours: ['rotunda', 'media', 'infra', 'cinema'],
  },
  {
    // Outside, the HUD names exterior places itself (exteriorLocationLabel);
    // inside, this zone is the entrance atrium and its own front plaza.
    id: 'plaza', label: 'Entrance Atrium', level: 0,
    shapes: [{
      kind: 'slab',
      dir: faceDirection('s'),
      alongMin: VESTIBULE_TO + 0.5,
      alongMax: VESTIBULE_TO + ATRIUM_DEPTH + PLAZA_DEPTH + 12,
      halfWidth: PLAZA_HALF_WIDTH + 6,
      yMin: -4,
      yMax: 24,
    }],
    center: place(faceDirection('s'), VESTIBULE_TO + 10, 0, GROUND_Y),
    neighbours: ['south'],
  },
  {
    id: 'sanctuary', label: 'Dexter Sanctuary', level: 0,
    // Two volumes: the narrow descending approach, and the chamber itself.
    // A single wide slab would reach sideways into the north wing's bays.
    shapes: [
      {
        kind: 'slab',
        dir: SANCTUARY_DIR,
        alongMin: ROTUNDA_APOTHEM + 0.5,
        alongMax: SANCTUARY_RAMP_TO + 2,
        halfWidth: SANCTUARY_RAMP_HALF_WIDTH + 1.5,
        yMin: SANCTUARY_FLOOR_Y - 2,
        yMax: GROUND_Y + 3,
      },
      {
        kind: 'cylinder',
        c: SANCTUARY_CENTER,
        radius: SANCTUARY_RADIUS + 1.5,
        yMin: SANCTUARY_FLOOR_Y - 2,
        yMax: SANCTUARY_FLOOR_Y + SANCTUARY_HEIGHT + 2,
      },
    ],
    center: SANCTUARY_CENTER,
    neighbours: ['rotunda'],
  },
  {
    // The Museum Cinema (src/world/cinemaLayout.ts): lobby and auditorium over
    // the east wing, entered from the balcony. Listed before the wings: the NE
    // wing's zone slab is wide enough to reach across the auditorium.
    id: 'cinema', label: 'Museum Cinema', level: 1,
    shapes: [
      { kind: 'box', c: [21.6, LEVEL_1_Y + 3, 0], h: [5.2, 3.6, 5.1] },
      { kind: 'box', c: [41.85, LEVEL_1_Y + 6, 12.4], h: [17.65, 6.6, 12.4] },
    ],
    center: [30, LEVEL_1_Y + 0.6, 12.4],
    neighbours: ['balcony'],
  },
  (() => {
    // WorldsVault (development opt-in graybox, src/world/worldsvault/). Its
    // volumes are derived from the one spatial specification. The zone is
    // dormant unless setWorldsVaultZoneActive(true): ordinary visitors and
    // the exterior world never resolve to it. Listed before the wings so the
    // entry trench reads as the descent, after the Sanctuary so the Sanctuary
    // (floor -5 m) keeps its own volume.
    const v = worldsVaultZoneVolumes();
    return {
      id: 'worldsvault' as const, label: 'WorldsVault', level: 0 as const,
      shapes: [
        { kind: 'slab' as const, ...v.entry },
        { kind: 'cylinder' as const, ...v.deep },
        { kind: 'box' as const, ...v.frameB },
      ],
      center: v.center,
      neighbours: ['rotunda'] as const,
    };
  })(),
  ...WINGS.map(
    (w): Zone => ({
      id: w.id,
      label: WING_LABELS[w.id],
      level: w.level,
      shapes: [wingShape(w)],
      center: place(faceDirection(w.face), (w.hallFrom + w.hallTo) / 2, 0, w.floorY),
      neighbours: w.level === 0 ? ['rotunda'] : ['balcony'],
    }),
  ),
];

export const ZONE_BY_ID = new Map(ZONES.map((z) => [z.id, z]));

/**
 * Which zone the visitor is in. Wings and the Sanctuary are tested before the
 * Rotunda, so a threshold reads as belonging to the space you are walking into.
 * Outside every volume the nearest zone centre wins.
 */
const ZONE_TEST_ORDER: readonly Zone[] = [
  ...ZONES.filter((z) => z.id !== 'rotunda' && z.id !== 'balcony'),
  ...ZONES.filter((z) => z.id === 'rotunda' || z.id === 'balcony'),
];

export function zoneContains(z: Zone, p: Vec3): boolean {
  for (const shape of z.shapes) if (shapeContains(shape, p)) return true;
  return false;
}

export function zoneAt(p: Vec3): ZoneId {
  return zoneAtXYZ(p[0], p[1], p[2]);
}

/** Allocation-free zone lookup for frame-loop callers that already have xyz scalars. */
/**
 * WorldsVault zone gate. False by default and in every ordinary session; the
 * development-only WorldsVault context switches it on while it is attached to
 * the active interior, and off again when it is disposed.
 */
let worldsVaultZoneActive = false;
export function setWorldsVaultZoneActive(active: boolean): void {
  worldsVaultZoneActive = active;
}
export function isWorldsVaultZoneActive(): boolean {
  return worldsVaultZoneActive;
}

export function zoneAtXYZ(x: number, y: number, zPos: number): ZoneId {
  for (const zone of ZONE_TEST_ORDER) {
    if (zone.id === 'worldsvault' && !worldsVaultZoneActive) continue;
    for (const shape of zone.shapes) {
      if (shapeContainsXYZ(shape, x, y, zPos)) return zone.id;
    }
  }
  let best: ZoneId = 'plaza';
  let bestDist = Infinity;
  for (const z of ZONES) {
    if (z.id === 'worldsvault' && !worldsVaultZoneActive) continue;
    const d = (x - z.center[0]) ** 2 + (zPos - z.center[2]) ** 2 + (y - z.center[1]) ** 2 * 4;
    if (d < bestDist) {
      bestDist = d;
      best = z.id;
    }
  }
  return best;
}

const EXTERIOR_SIDES = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'] as const;
/** Fixed labels, so a per-frame lookup allocates nothing. */
export const EXTERIOR_LABELS: readonly string[] = EXTERIOR_SIDES.map((side) => `Exterior · ${side} side`);
export const EXTERIOR_PLAZA_LABEL = 'Exterior · Arrival Plaza';

/**
 * Where a visitor outside the museum is, by compass side of the building
 * (north is −Z). The exterior shares X/Z with the interior plan, so interior
 * zones must never be reported from outside.
 */
export function exteriorLocationLabel(x: number, y: number, zPos: number): string {
  if (ZONE_BY_ID.get('plaza')!.shapes.some((shape) => shapeContainsXYZ(shape, x, y, zPos))) return EXTERIOR_PLAZA_LABEL;
  // The arrival drive continues straight out from the plaza: anywhere in front
  // of the entrance, on the entrance axis, is still the arrival.
  if (zPos > VESTIBULE_TO && Math.abs(x) <= PLAZA_HALF_WIDTH + 6) return EXTERIOR_PLAZA_LABEL;
  const degrees = (Math.atan2(x, -zPos) * 180 / Math.PI + 360) % 360;
  return EXTERIOR_LABELS[Math.round(degrees / 45) % 8];
}
