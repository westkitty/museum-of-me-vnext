import spec from './worldsvault.spatial.json' with { type: 'json' };

/**
 * WORLDSVAULT ROUTE DERIVATION — pure maths, no Three.js, no museum imports.
 *
 * Everything the WorldsVault graybox draws, collides, routes, maps and measures
 * is derived here from the one versioned spatial specification
 * (`worldsvault.spatial.json`). `layout.ts` imports this module for the zone
 * volumes, so it must never import `layout.ts` back.
 *
 * Coordinates: metres, Y up, −Z north, +X east (the museum's own convention).
 * The route is authored as a turtle path from the NE Rotunda face: straight
 * runs and constant-radius arcs, each with its own grade and cross-section.
 * Positive `turnDeg` is a right (clockwise from above) turn.
 */

export type V3 = readonly [number, number, number];

export interface RouteSegmentSpec {
  readonly id: string;
  readonly kind: 'straight' | 'arc';
  readonly length?: number;
  readonly turnDeg?: number;
  readonly radius?: number;
  readonly grade: number;
  readonly halfWidth: number;
  readonly clearHeight: number;
  readonly mineral: number;
  /** Drawn as rough-hewn steps over a collision ramp (the grand-stair pattern). */
  readonly steps?: boolean;
}

export const WORLDSVAULT_SPEC = spec;
/** Route segments, typed. `validateWorldsVaultSpec` checks every kind at load. */
export const ROUTE_SEGMENTS = spec.route.segments as unknown as readonly RouteSegmentSpec[];

export const SPEC_VERSION = WORLDSVAULT_SPEC.version;

/** Compass bearing (degrees, 0 = north, clockwise) → unit XZ heading. */
export function headingVector(bearingDeg: number): [number, number] {
  const a = (bearingDeg * Math.PI) / 180;
  return [Math.sin(a), -Math.cos(a)];
}

export interface RouteSample {
  /** Arc length from the route start, metres. */
  readonly s: number;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly headingDeg: number;
  readonly dirX: number;
  readonly dirZ: number;
  /** Right-hand unit vector (walking along the heading, Y up). */
  readonly rightX: number;
  readonly rightZ: number;
  readonly halfWidth: number;
  readonly clearHeight: number;
  /** 0 = natural excavated rock, 1 = fully crystalline. */
  readonly mineral: number;
  readonly segment: number;
  /** Signed curvature, 1/m (positive = turning right). */
  readonly curvature: number;
}

interface SegmentRange {
  readonly id: string;
  readonly index: number;
  readonly s0: number;
  readonly s1: number;
  readonly spec: RouteSegmentSpec;
}

function segmentLength(seg: RouteSegmentSpec): number {
  if (seg.kind === 'straight') return seg.length ?? 0;
  return (Math.abs(seg.turnDeg ?? 0) * Math.PI / 180) * (seg.radius ?? 0);
}

/** Exact pose at distance `u` into a segment that starts at `p0` with `heading0`. */
function poseInSegment(seg: RouteSegmentSpec, p0: [number, number], heading0: number, u: number): { x: number; z: number; heading: number } {
  const [dx, dz] = headingVector(heading0);
  if (seg.kind === 'straight') return { x: p0[0] + dx * u, z: p0[1] + dz * u, heading: heading0 };
  const rho = seg.radius!;
  const sign = Math.sign(seg.turnDeg!);
  // right(d) = (−dz, dx). Turn centre sits rho to the turning side.
  const cx = p0[0] + sign * rho * -dz;
  const cz = p0[1] + sign * rho * dx;
  const heading = heading0 + sign * (u / rho) * 180 / Math.PI;
  const [hx, hz] = headingVector(heading);
  // point = C − sign·rho·right(d(θ))
  return { x: cx - sign * rho * -hz, z: cz - sign * rho * hx, heading };
}

export interface DerivedRoute {
  readonly samples: readonly RouteSample[];
  readonly segments: readonly SegmentRange[];
  readonly length: number;
  /** Arc length of the concealed seam. */
  readonly seamS: number;
  readonly seam: RouteSample;
  /** End of the tunnel: the vault portal on the Geode shell, at the causeway start. */
  readonly portal: RouteSample;
  /** Geode centre and platform level in frame-A (virtual) coordinates. */
  readonly geodeCenterVirtual: V3;
  readonly frameBOffset: V3;
  /** Geode centre in the world (frame B). */
  readonly geodeCenterWorld: V3;
  readonly causewayLength: number;
  readonly causewayHeadingDeg: number;
}

function deriveRoute(): DerivedRoute {
  const route = WORLDSVAULT_SPEC.route;
  const startHeading = route.start.headingDeg;
  const [h0x, h0z] = headingVector(startHeading);
  let px = h0x * route.start.along;
  let pz = h0z * route.start.along;
  let py = route.start.y;
  let heading = startHeading;
  let s = 0;
  const samples: RouteSample[] = [];
  const segments: SegmentRange[] = [];
  const step = route.sampleStep;
  let prevSpec: RouteSegmentSpec | null = null;

  ROUTE_SEGMENTS.forEach((seg, index) => {
    const len = segmentLength(seg);
    const s0 = s;
    const p0: [number, number] = [px, pz];
    const y0 = py;
    const heading0 = heading;
    const from = prevSpec ?? seg;
    const n = Math.max(1, Math.ceil(len / step));
    const curvature = seg.kind === 'arc' ? Math.sign(seg.turnDeg!) / seg.radius! : 0;
    for (let i = index === 0 ? 0 : 1; i <= n; i++) {
      const u = (len * i) / n;
      const t = len > 0 ? u / len : 1;
      const pose = poseInSegment(seg, p0, heading0, u);
      const [dx, dz] = headingVector(pose.heading);
      // Cross-section and mineral blend from the previous segment's values
      // across this segment, so nothing steps abruptly at a junction.
      const lerp = (a: number, b: number) => a + (b - a) * t;
      samples.push({
        s: s0 + u,
        x: pose.x, y: y0 + seg.grade * u, z: pose.z,
        headingDeg: pose.heading,
        dirX: dx, dirZ: dz, rightX: -dz, rightZ: dx,
        halfWidth: lerp(from.halfWidth, seg.halfWidth),
        clearHeight: lerp(from.clearHeight, seg.clearHeight),
        mineral: lerp(from.mineral, seg.mineral),
        segment: index,
        curvature,
      });
    }
    const end = poseInSegment(seg, p0, heading0, len);
    px = end.x; pz = end.z; py = y0 + seg.grade * len; heading = end.heading;
    s = s0 + len;
    segments.push({ id: seg.id, index, s0, s1: s, spec: seg });
    prevSpec = seg;
  });

  const seamSeg = segments.find((r) => r.id === route.seam.atEndOfSegment);
  if (!seamSeg) throw new Error(`WorldsVault seam segment ${route.seam.atEndOfSegment} is not in the route`);
  const seamS = seamSeg.s1;
  const portal = samples[samples.length - 1];
  const vault = WORLDSVAULT_SPEC.vault;
  const geodeCenterVirtual: V3 = [
    portal.x + portal.dirX * vault.shellRadius,
    portal.y,
    portal.z + portal.dirZ * vault.shellRadius,
  ];
  const offset = WORLDSVAULT_SPEC.frameB.offset as unknown as V3;
  return {
    samples,
    segments,
    length: s,
    seamS,
    seam: sampleAt(samples, seamS),
    portal,
    geodeCenterVirtual,
    frameBOffset: offset,
    geodeCenterWorld: [geodeCenterVirtual[0] + offset[0], geodeCenterVirtual[1] + offset[1], geodeCenterVirtual[2] + offset[2]],
    causewayLength: vault.shellRadius - vault.platformRadius,
    causewayHeadingDeg: portal.headingDeg,
  };
}

/** Linear interpolation of a sample at arc length s (clamped). */
export function sampleAt(samples: readonly RouteSample[], s: number): RouteSample {
  if (s <= samples[0].s) return samples[0];
  const last = samples[samples.length - 1];
  if (s >= last.s) return last;
  let lo = 0;
  let hi = samples.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (samples[mid].s <= s) lo = mid; else hi = mid;
  }
  const a = samples[lo];
  const b = samples[hi];
  const t = (s - a.s) / Math.max(1e-9, b.s - a.s);
  const l = (p: number, q: number) => p + (q - p) * t;
  const dx = l(a.dirX, b.dirX);
  const dz = l(a.dirZ, b.dirZ);
  const n = Math.hypot(dx, dz) || 1;
  return {
    s,
    x: l(a.x, b.x), y: l(a.y, b.y), z: l(a.z, b.z),
    headingDeg: l(a.headingDeg, b.headingDeg),
    dirX: dx / n, dirZ: dz / n, rightX: -dz / n, rightZ: dx / n,
    halfWidth: l(a.halfWidth, b.halfWidth),
    clearHeight: l(a.clearHeight, b.clearHeight),
    mineral: l(a.mineral, b.mineral),
    segment: t < 0.5 ? a.segment : b.segment,
    curvature: t < 0.5 ? a.curvature : b.curvature,
  };
}

export const WORLDSVAULT_ROUTE: DerivedRoute = deriveRoute();

/** NE entry direction (outward normal of the Rotunda face). */
export const ENTRY_DIR: readonly [number, number] = headingVector(WORLDSVAULT_SPEC.route.start.headingDeg);

/** Frame-B drawing range of the tunnel (arc length), and frame-A range. */
export const FRAME_A_TUNNEL_END_S = WORLDSVAULT_ROUTE.seamS + WORLDSVAULT_SPEC.route.seam.overlap;
export const FRAME_B_TUNNEL_START_S = WORLDSVAULT_ROUTE.seamS - WORLDSVAULT_SPEC.route.seam.overlap;

/** Highest and lowest walkway heights along the physical route. */
export function routeYRange(): { min: number; max: number } {
  let min = Infinity;
  let max = -Infinity;
  for (const p of WORLDSVAULT_ROUTE.samples) {
    min = Math.min(min, p.y);
    max = Math.max(max, p.y);
  }
  return { min, max };
}

/**
 * Zone volumes for the museum's zone system (layout.ts). Kept deliberately
 * coarse: the NE entry trench as a slab, everything well below the museum
 * floor as one cylinder (the Sanctuary is tested before it), and frame B as a
 * box around the Geode and its approach.
 */
export function worldsVaultZoneVolumes(): {
  readonly entry: { readonly dir: V3; readonly alongMin: number; readonly alongMax: number; readonly halfWidth: number; readonly yMin: number; readonly yMax: number };
  readonly deep: { readonly c: V3; readonly radius: number; readonly yMin: number; readonly yMax: number };
  readonly frameB: { readonly c: V3; readonly h: V3 };
  readonly center: V3;
} {
  const entry = WORLDSVAULT_SPEC.entry;
  const g = WORLDSVAULT_ROUTE.geodeCenterWorld;
  const vault = WORLDSVAULT_SPEC.vault;
  const reach = vault.shellRadius + 90;
  return {
    entry: {
      dir: [ENTRY_DIR[0], 0, ENTRY_DIR[1]],
      alongMin: entry.cutFromAlong,
      alongMax: 60,
      halfWidth: 4.5,
      yMin: -70,
      yMax: 5,
    },
    deep: { c: [0, 0, 0], radius: 280, yMin: -90, yMax: -1.6 },
    frameB: { c: g, h: [reach, vault.shellVerticalRadius + 20, reach] },
    center: [g[0], g[1], g[2]],
  };
}

// ── Entry cut: where the route passes through museum ground support ────────

/** Nearest route sample by XZ among samples with s in [sMin, sMax]. */
export function nearestSampleXZ(x: number, z: number, sMin = 0, sMax = Infinity): { sample: RouteSample; lateral: number; along: number; distSq: number } {
  let best: RouteSample = WORLDSVAULT_ROUTE.samples[0];
  let bestD = Infinity;
  for (const p of WORLDSVAULT_ROUTE.samples) {
    if (p.s < sMin || p.s > sMax) continue;
    const d = (x - p.x) ** 2 + (z - p.z) ** 2;
    if (d < bestD) { bestD = d; best = p; }
  }
  const dx = x - best.x;
  const dz = z - best.z;
  return { sample: best, lateral: dx * best.rightX + dz * best.rightZ, along: dx * best.dirX + dz * best.dirZ, distSq: bestD };
}

/**
 * Arc-length range of the entry cut: from the Rotunda wall's inner face until
 * the tunnel's outer crown has sunk below the interior site ground (plus a
 * margin). Over this range the museum's own floor/ground supports must not
 * roof the descent (supportHeight takes the highest surface within step-up),
 * and the visible ground plane must be open (eye above it would see it lying
 * across the ramp, the 2026-11-21 Sanctuary defect).
 */
export const ENTRY_CUT: { readonly sFrom: number; readonly sTo: number; readonly lateralMargin: number } = (() => {
  const entry = WORLDSVAULT_SPEC.entry;
  const sFrom = Math.max(0, entry.cutFromAlong - WORLDSVAULT_SPEC.route.start.along);
  let sTo = sFrom;
  for (const p of WORLDSVAULT_ROUTE.samples) {
    const crown = p.y + p.clearHeight + entry.rockShellThickness;
    if (crown >= entry.cutUntilCeilingBelowY) sTo = p.s;
  }
  return { sFrom, sTo: sTo + entry.cutExtraLength, lateralMargin: entry.cutLateralMargin };
})();

const CUT_SAMPLES: readonly RouteSample[] = WORLDSVAULT_ROUTE.samples.filter((p) => p.s >= ENTRY_CUT.sFrom - 1 && p.s <= ENTRY_CUT.sTo + 1);
const CUT_BOUNDS = (() => {
  let minX = Infinity; let maxX = -Infinity; let minZ = Infinity; let maxZ = -Infinity;
  for (const p of CUT_SAMPLES) {
    const w = p.halfWidth + ENTRY_CUT.lateralMargin + 1;
    minX = Math.min(minX, p.x - w); maxX = Math.max(maxX, p.x + w);
    minZ = Math.min(minZ, p.z - w); maxZ = Math.max(maxZ, p.z + w);
  }
  return { minX, maxX, minZ, maxZ };
})();

/** True where museum ground/floor support must be withheld for the descent. */
export function entryCutContains(x: number, z: number): boolean {
  if (x < CUT_BOUNDS.minX || x > CUT_BOUNDS.maxX || z < CUT_BOUNDS.minZ || z > CUT_BOUNDS.maxZ) return false;
  let best = CUT_SAMPLES[0];
  let bestD = Infinity;
  for (let i = 0; i < CUT_SAMPLES.length; i++) {
    const p = CUT_SAMPLES[i];
    const d = (x - p.x) * (x - p.x) + (z - p.z) * (z - p.z);
    if (d < bestD) { bestD = d; best = p; }
  }
  const dx = x - best.x;
  const dz = z - best.z;
  const along = dx * best.dirX + dz * best.dirZ;
  const lateral = dx * best.rightX + dz * best.rightZ;
  const s = best.s + along;
  if (s < ENTRY_CUT.sFrom || s > ENTRY_CUT.sTo) return false;
  return Math.abs(lateral) <= best.halfWidth + ENTRY_CUT.lateralMargin;
}

/** Closed XZ outline of the entry cut (for the visible ground-plane hole). */
export function entryCutOutline(): Array<readonly [number, number]> {
  const left: Array<readonly [number, number]> = [];
  const right: Array<readonly [number, number]> = [];
  const n = Math.max(1, Math.ceil(ENTRY_CUT.sTo - ENTRY_CUT.sFrom));
  for (let i = 0; i <= n; i++) {
    const p = sampleAt(WORLDSVAULT_ROUTE.samples, ENTRY_CUT.sFrom + ((ENTRY_CUT.sTo - ENTRY_CUT.sFrom) * i) / n);
    const w = p.halfWidth + ENTRY_CUT.lateralMargin;
    left.push([p.x - p.rightX * w, p.z - p.rightZ * w]);
    right.push([p.x + p.rightX * w, p.z + p.rightZ * w]);
  }
  return [...left, ...right.reverse()];
}

// ── Concealed seam (frame A ↔ frame B) ──────────────────────────────────────

export type SeamCrossing = 1 | -1 | 0;

/**
 * Seam test for a position in world coordinates. Returns +1 when a visitor in
 * frame A has passed the seam plane inside the tunnel's trigger volume (carry
 * them by +offset), −1 when a visitor in frame B has passed back across it
 * (carry them by −offset), otherwise 0. Opposite sides give hysteresis: after a
 * carry the visitor is on the far side in the new frame, so no ping-pong.
 */
export function seamCrossing(x: number, y: number, z: number): SeamCrossing {
  const seam = WORLDSVAULT_ROUTE.seam;
  const cfg = WORLDSVAULT_SPEC.route.seam;
  const off = WORLDSVAULT_ROUTE.frameBOffset;
  const test = (ox: number, oy: number, oz: number): number | null => {
    const dx = x - (seam.x + ox);
    const dz = z - (seam.z + oz);
    const dy = y - (seam.y + oy);
    if (Math.abs(dy) > cfg.triggerHeight) return null;
    const along = dx * seam.dirX + dz * seam.dirZ;
    const lateral = dx * seam.rightX + dz * seam.rightZ;
    if (Math.abs(lateral) > seam.halfWidth + cfg.triggerHalfWidthMargin) return null;
    if (Math.abs(along) > 8) return null;
    return along;
  };
  const a = test(0, 0, 0);
  if (a !== null && a > 0) return 1;
  const b = test(off[0], off[1], off[2]);
  if (b !== null && b < 0) return -1;
  return 0;
}

/** True when a world position lies in frame B's region (the Geode and its approach). */
export function inFrameB(x: number, z: number): boolean {
  const g = WORLDSVAULT_ROUTE.geodeCenterWorld;
  const reach = WORLDSVAULT_SPEC.vault.shellRadius + 90;
  return Math.abs(x - g[0]) <= reach && Math.abs(z - g[2]) <= reach;
}

/** Frame-B world position → frame-A virtual (logical) position. */
export function toLogical(x: number, y: number, z: number): V3 {
  if (!inFrameB(x, z)) return [x, y, z];
  const o = WORLDSVAULT_ROUTE.frameBOffset;
  return [x - o[0], y - o[1], z - o[2]];
}

/** Apparent (map/elevation) height for a logical point: after the seam, the
 * Geode platform reads at vault.apparent.platformY. */
export function apparentY(logicalY: number, afterSeam: boolean): number {
  if (!afterSeam) return logicalY;
  const apparent = WORLDSVAULT_SPEC.vault.apparent;
  return apparent.platformY + (logicalY - WORLDSVAULT_ROUTE.portal.y);
}
