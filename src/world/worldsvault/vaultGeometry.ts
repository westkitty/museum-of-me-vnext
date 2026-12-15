import * as THREE from 'three';
import type { ResourceScope } from '../../assets/ResourceScope';
import {
  FRAME_A_TUNNEL_END_S, FRAME_B_TUNNEL_START_S, WORLDSVAULT_ROUTE, WORLDSVAULT_SPEC, sampleAt,
  type RouteSample, type V3,
} from './routeSpec';
import {
  CrystalSoup, TINT, forgeRng, growColony, quartzSolid,
  type Flow, type TintClass, type Vec,
} from './crystalForge';
import type { VaultLook } from './vaultLook';
import { TRUNKS, vaultMaterial, vaultSparkMaterial, type VaultUniforms } from './vaultShaders';

export { createVaultUniforms, type VaultUniforms } from './vaultShaders';

/**
 * WorldsVault geometry — the Digital Geode. Deterministic and procedural:
 * every vertex is a pure function of the spatial specification, arc length
 * and fixed seeds.
 *
 * Seam identity: tunnel content (rock, floor, threads, crystals) is built in
 * frame-A coordinates and seeded per metre of arc length; frame B draws the
 * same content under a group translated by the frame offset. Where the two
 * frames overlap around the concealed seam they are therefore identical
 * (geometry, and the shaders' object-space patterns).
 *
 * Containment: no visual crystal enters a walkable volume (the tunnel lane up
 * to head height, the causeway corridor, the platform), the portal sightline,
 * or a cinematic facet's view cone from the platform (tests/worldsvault.test.ts).
 */

// ── Deterministic noise ─────────────────────────────────────────────────────

function hash(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

function hash2(a: number, b: number): number {
  return hash(a * 57.31 + b * 113.97);
}

/** Smooth value noise in 2D (lattice integers), range 0..1. */
function noise2(x: number, y: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi);
  const b = hash2(xi + 1, yi);
  const c = hash2(xi, yi + 1);
  const d = hash2(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Per-slice work budget shared with the driver: `ms` of work per slice, and
 * `start`, the time the driver resumed the build for the current slice (the
 * driver stamps it before every step, so time spent waiting for a frame is
 * never counted as work).
 */
export interface SliceBudget { ms: number; start: number }

/** Cooperative build slices: yield once the slice's budget (default ~6 ms) of work has accumulated. */
function sliceClock(budget?: SliceBudget): () => boolean {
  if (budget) return () => performance.now() - budget.start >= budget.ms;
  // Undriven (tests, tools): measure from the last yield.
  let t0 = performance.now();
  return () => {
    const now = performance.now();
    if (now - t0 < 6) return false;
    t0 = now;
    return true;
  };
}

// ── Generic attribute buffer ───────────────────────────────────────────────────

class Buf {
  readonly positions: number[] = [];
  readonly attrs = new Map<string, { size: number; data: number[] }>();
  readonly indices: number[] = [];

  constructor(attrs: Record<string, number>) {
    for (const [k, size] of Object.entries(attrs)) this.attrs.set(k, { size, data: [] });
  }

  get count(): number {
    return this.positions.length / 3;
  }

  get triangles(): number {
    return this.indices.length / 3;
  }

  vert(p: V3 | Vec, attrs: Record<string, readonly number[]>): number {
    this.positions.push(p[0], p[1], p[2]);
    for (const [k, a] of this.attrs) {
      const v = attrs[k];
      for (let i = 0; i < a.size; i++) a.data.push(v ? v[i] ?? 0 : 0);
    }
    return this.count - 1;
  }

  tri(a: number, b: number, c: number): void {
    this.indices.push(a, b, c);
  }

  quad(a: V3, b: V3, c: V3, d: V3, attrs: Record<string, readonly number[]>): void {
    const i = this.vert(a, attrs);
    this.vert(b, attrs);
    this.vert(c, attrs);
    this.vert(d, attrs);
    this.tri(i, i + 1, i + 2);
    this.tri(i, i + 2, i + 3);
  }

  build(scope: ResourceScope, normals = true): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    for (const [k, a] of this.attrs) g.setAttribute(k, new THREE.Float32BufferAttribute(a.data, a.size));
    g.setIndex(this.count > 65535 ? new THREE.Uint32BufferAttribute(this.indices, 1) : new THREE.Uint16BufferAttribute(this.indices, 1));
    if (normals) g.computeVertexNormals();
    g.computeBoundingSphere();
    g.computeBoundingBox();
    return scope.track(g);
  }
}

// ── Tunnel cross-section ───────────────────────────────────────────────────

const PROFILE_POINTS = 26;

/** Unit profile parameter t∈[0,1] → (lateral, height, inward normal) for a sample, before displacement. */
function profilePoint(p: RouteSample, t: number): [number, number, number, number] {
  const W = p.halfWidth + 0.55;
  const spring = p.clearHeight * 0.42;
  const rise = p.clearHeight - spring;
  const wallFrac = 0.16;
  if (t < wallFrac) {
    const k = t / wallFrac;
    return [-W, spring * k, 1, 0];
  }
  if (t > 1 - wallFrac) {
    const k = (1 - t) / wallFrac;
    return [W, spring * k, -1, 0];
  }
  const a = Math.PI * (1 - (t - wallFrac) / (1 - 2 * wallFrac));
  const u = Math.cos(a) * W;
  const v = spring + Math.sin(a) * rise;
  const nu = -Math.cos(a) / W;
  const nv = -Math.sin(a) / rise;
  const len = Math.hypot(nu, nv) || 1;
  return [u, v, nu / len, nv / len];
}

/** Rectangular profile matching the Rotunda doorway (the tunnel's mouth). */
function doorProfile(t: number): [number, number] {
  const entry = WORLDSVAULT_SPEC.entry;
  const W = entry.doorWidth / 2 + 0.05;
  const H = entry.doorHeight + 0.05;
  const perimeter = 2 * H + 2 * W;
  const d = t * perimeter;
  if (d < H) return [-W, d];
  if (d < H + 2 * W) return [-W + (d - H), H];
  return [W, H - (d - H - 2 * W)];
}

/** Arc length of the Rotunda wall's outer face along the route. */
const MOUTH_S = WORLDSVAULT_SPEC.rotunda.apothem + WORLDSVAULT_SPEC.rotunda.wallThickness / 2 - WORLDSVAULT_SPEC.route.start.along;
const MOUTH_BLEND = 4;
/** No crystals or outcrops before this arc length (the entry steps stay as built). */
const DECOR_FROM_S = 22;

/** Surface point of the tunnel at arc length s and profile parameter t (frame A coordinates). */
function tunnelSurface(s: number, t: number): { pos: V3; inward: V3; mineral: number; sample: RouteSample } {
  const p = sampleAt(WORLDSVAULT_ROUTE.samples, s);
  let [u, v, nu, nv] = profilePoint(p, t);
  // The mouth fills the rectangular doorway exactly, then eases into the arch,
  // so nothing beyond the tunnel shows around it.
  const q = 1 - Math.min(1, Math.max(0, (s - MOUTH_S) / MOUTH_BLEND));
  if (q > 0) {
    const [du, dv] = doorProfile(t);
    const y0 = WORLDSVAULT_SPEC.route.start.y; // the Rotunda floor
    u = u + (du - u) * q;
    v = v + (dv + y0 - p.y - v) * q;
    nu *= 1 - q; nv = nv * (1 - q) - q;
  }
  const m = p.mineral;
  // Natural rock: rounded noise plus stepped strata ledges (layered geology).
  // Crystalline: coarser, sharper planar steps. Always biased outward, away
  // from the walker: relief never narrows the walkable tunnel.
  const yAbs = p.y + v;
  const layer = (yAbs + (noise2(s * 0.06, t * 3) - 0.5) * 2.2) / 1.65;
  const ledge = Math.pow(layer - Math.floor(layer), 1.6) * 0.2;
  const natural = (noise2(s * 0.35, t * 9.0) - 0.5) * 0.7 + (noise2(s * 1.1, t * 23.0) - 0.5) * 0.3 + ledge + 0.12;
  const crystal = Math.round((noise2(s * 0.18, t * 6.0) - 0.5) * 4) / 4 * 1.2 + 0.25;
  const mouth = Math.min(1, Math.max(0, (s - MOUTH_S) / MOUTH_BLEND));
  const amp = (natural * (1 - m) + crystal * m) * mouth;
  // Positive amp pushes the wall outward (away from the walker).
  const lateral = u - nu * amp;
  const height = v - nv * amp;
  return {
    pos: [p.x + p.rightX * lateral, p.y + height, p.z + p.rightZ * lateral],
    inward: [p.rightX * nu, nv, p.rightZ * nu],
    mineral: m,
    sample: p,
  };
}

/**
 * Walkable-lane guard for tunnel decoration: false if the point is inside the
 * lane the visitor can occupy (inside the collision walls, below head height
 * plus a jump) — visual crystals never stand where a visitor can walk.
 */
function tunnelLaneTest(s: number): (x: number, y: number, z: number) => boolean {
  const p = sampleAt(WORLDSVAULT_ROUTE.samples, s);
  return (x, y, z) => {
    const dx = x - p.x;
    const dz = z - p.z;
    const u = dx * p.rightX + dz * p.rightZ;
    const v = y - p.y;
    return !(Math.abs(u) < p.halfWidth - 0.02 && v > -0.6 && v < TUNNEL_HEADROOM);
  };
}

/** Clear height above the walkway kept free of crystals inside the lane. */
export const TUNNEL_HEADROOM = 2.6;

export interface TunnelBuildStats {
  readonly triangles: number;
  readonly crystals: number;
  readonly sFrom: number;
  readonly sTo: number;
}

interface TunnelMats {
  readonly rock: THREE.Material;
  readonly crystal: THREE.Material;
  readonly thread: THREE.Material;
  readonly sparks: THREE.Material;
}

const TUNNEL_CHUNK = 60;

/** Tint mix for tunnel crystals by depth: smoky and clear early, sapphire deep, rare violet. */
function tunnelTint(m: number): (rng: () => number) => TintClass {
  return (rng) => {
    const r = rng();
    if (m < 0.5) return r < 0.45 ? TINT.smoky : r < 0.85 ? TINT.clear : TINT.sapphire;
    if (r < 0.55) return TINT.sapphire;
    if (r < 0.75) return TINT.clear;
    if (r < 0.88) return TINT.smoky;
    if (r < 0.97) return TINT.obsidian;
    return TINT.violet;
  };
}

/** One tunnel chunk's crystals; every placement is seeded by its own metre of arc length. */
export function growTunnelCrystals(soup: CrystalSoup, s0: number, s1: number, density: number, sparks?: SparkSource[]): void {
  const L = WORLDSVAULT_ROUTE.length;
  for (let s = Math.max(Math.ceil(s0), DECOR_FROM_S); s < s1; s++) {
    const rng = forgeRng(Math.floor(hash(s * 0.7919 + 0.17) * 2 ** 31) + s);
    const sample = sampleAt(WORLDSVAULT_ROUTE.samples, s);
    const m = sample.mineral;
    const test = tunnelLaneTest(s);
    const threshold = Math.max(0, Math.min(1, (s - (L - 80)) / 40));
    // Restrained mineral traces in the first excavation: a rare speck of quartz in a crack.
    if (m < 0.3 && rng() < 0.05 * density) {
      const surf = tunnelSurface(s + rng(), 0.18 + rng() * 0.64);
      const solid = quartzSolid(rng, { radius: 0.025 + rng() * 0.03, length: 0.12 + rng() * 0.12, termination: 'point', sink: 0.04 });
      soup.add(solid, { origin: surf.pos, axis: tilt(surf.inward, rng, 0.5), spin: rng() * 6.28, tint: rng() < 0.5 ? TINT.clear : TINT.smoky, glow: 0.25 }, test);
    }
    // Crystal clusters at the foot of the walls through the descent (keep portal mouth clear).
    const bell = Math.exp(-(((m - 0.38) / 0.24) ** 2));
    if (s > 18 && s < WORLDSVAULT_ROUTE.length - 25 && rng() < 0.20 * (bell + 0.35) * density) {
      const side = rng() < 0.5 ? 0.02 + rng() * 0.05 : 0.93 + rng() * 0.05;
      const surf = tunnelSurface(s + rng(), side);
      const axis = normalize3([surf.inward[0] * 0.45, 1, surf.inward[2] * 0.45]);
      growColony(soup, rng, surf.pos, axis, {
        size: 0.55 + rng() * 0.65, shards: 2 + Math.floor(rng() * 2), rubble: 0,
        spread: 0.75, tilt: 0.45, slender: 2.8 + rng() * 1.4,
        tint: () => (rng() < 0.55 ? TINT.sapphire : rng() < 0.8 ? TINT.clear : TINT.violet), glow: 0.35 + m * 0.35, broken: 0.2,
      }, test);
    }
    // Colonies in walls and ceiling, thickening with the mineral and at the threshold.
    const patch = 0.45 + 1.7 * Math.max(0, Math.min(1, (noise2(s * 0.07, 3.3) - 0.34) / 0.25));
    const pCol = (0.08 + 1.5 * Math.pow(m, 1.4) * patch + threshold * 1.0) * density;
    let tries = pCol;
    while (tries > 0) {
      const here = Math.min(1, tries);
      tries -= 1;
      if (rng() >= here) continue;
      const r = rng();
      const t = r < 0.42 ? 0.36 + rng() * 0.28 : r < 0.84 ? (rng() < 0.5 ? 0.17 + rng() * 0.15 : 0.68 + rng() * 0.15) : (rng() < 0.5 ? 0.02 + rng() * 0.06 : 0.92 + rng() * 0.06);
      // Keep the portal mouth clear where the tunnel meets the causeway.
      if (s > L - 10) continue;
      const surf = tunnelSurface(s + rng(), t);
      const grand = t > 0.3 && t < 0.7 && rng() < 0.12 * m;
      const size = (0.20 + 0.95 * m + threshold * 0.35) * (0.7 + rng() * 0.5) * (grand ? 1.35 : t > 0.3 && t < 0.7 ? 1.05 : 1);
      // Optical coupling: the colony carries the nearest trunk current; its
      // energy rises from the root (coordinate s) up each crystal at ~1/2.5 speed.
      const near = nearestTrunk(s, t);
      const weight = near ? 0.25 + 0.75 * Math.exp(-((near.dist / 2.2) ** 2)) : 0;
      const flow: Flow | undefined = near ? { id: near.id, x0: s, rise: 2.5, weight: weight * Math.min(1, 0.4 + m) } : undefined;
      const sparkTip = sparks && near && weight > 0.55 && m > 0.35;
      growColony(soup, rng, surf.pos, surf.inward, {
        flow,
        tips: sparkTip ? (tip, axis) => sparks!.push({ pos: tip, dir: axis, id: near!.id, x: s + Math.hypot(tip[0] - surf.pos[0], tip[1] - surf.pos[1], tip[2] - surf.pos[2]) * 2.5 }) : undefined,
        size, shards: 2 + Math.floor(rng() * (2 + m * 5)), rubble: 1 + Math.floor(rng() * 3), spread: 0.75, tilt: 0.55,
        slender: 2.7 + rng() * 1.5, tint: tunnelTint(m), glow: 0.2 + 0.65 * m, broken: 0.15,
        bevel: size > 0.6 ? 0.05 : 0,
        // At the threshold the crystals lean toward the Geode, as if the geology flows into it.
        leanToward: threshold > 0 ? [sample.dirX * threshold, 0, sample.dirZ * threshold] : undefined,
      }, test);
    }
  }
}

function normalize3(v: Vec): Vec {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}

function tilt(n: V3 | Vec, rng: () => number, amount: number): Vec {
  return normalize3([n[0] + (rng() - 0.5) * amount, n[1] + (rng() - 0.5) * amount, n[2] + (rng() - 0.5) * amount]);
}

// ── Azure Threads (tunnel) ──────────────────────────────────────────────────

interface ThreadPoint { s: number; t: number; core: number; intensity: number; flow: readonly [number, number, number, number] }

/**
 * The tunnel's twenty trunk currents: wall height (profile t), phase, first and
 * last arc length. Shared by the geometry and (as the uTrunk uniform) by the
 * rock shader, which evaluates the same currents to light the wall around them.
 */
export function trunkTable(): ReadonlyArray<readonly [number, number, number, number]> {
  const L = WORLDSVAULT_ROUTE.length;
  return Array.from({ length: TRUNKS }, (_, i) => {
    const start = 55 + hash(i * 3.1) * 260;
    // Each trunk lives 150-340 m, then sinks back into the rock: the network
    // renews itself along the descent instead of accumulating into a bundle.
    const end = Math.min(L, start + 150 + hash(i * 5.9) * 190);
    // Spread over the whole wall and vault (the graybox bunched every trunk at two heights).
    return [0.14 + hash(i * 7.7) * 0.72, hash(i * 1.3) * 100, start, end] as const;
  });
}
const TRUNK_TABLE = trunkTable();

/** Trunk centre along the wall: preserves the graybox's progression (first bend → thickening). */
function trunkT(i: number, s: number): number {
  const [side, phase] = TRUNK_TABLE[i];
  return Math.min(0.9, Math.max(0.1, side + 0.1 * Math.sin(s * 0.05 + phase) + 0.04 * Math.sin(s * 0.17 + phase * 2)));
}

/** The trunk current nearest a wall point, for optical coupling (null if none is live there). */
function nearestTrunk(s: number, t: number): { id: number; dist: number } | null {
  let best: { id: number; dist: number } | null = null;
  for (let i = 0; i < TRUNKS; i++) {
    const [, , start, end] = TRUNK_TABLE[i];
    if (s < start + 10 || s > end) continue;
    const dist = Math.abs(t - trunkT(i, s)) * 13;
    if (!best || dist < best.dist) best = { id: i, dist };
  }
  return best;
}

/** A spark source: a Thread junction or an energised crystal tip on a current. */
export interface SparkSource { readonly pos: Vec; readonly dir: Vec; readonly id: number; readonly x: number }

/**
 * The tunnel's thread network over [sFrom, sTo]: twenty trunks (as in the
 * graybox) that now branch, fork again and taper, with natural junctions.
 * Every path is a pure function of its own seed and arc length.
 */
function threadPaths(sFrom: number, sTo: number, junctions?: SparkSource[]): ThreadPoint[][] {
  const L = WORLDSVAULT_ROUTE.length;
  const out: ThreadPoint[][] = [];
  const step = 0.5;
  for (let i = 0; i < TRUNKS; i++) {
    const [, , start, end] = TRUNK_TABLE[i];
    const trunk: ThreadPoint[] = [];
    for (let s = Math.max(Math.ceil(Math.max(sFrom, start) / step) * step, start); s <= Math.min(sTo, end); s += step) {
      const m = sampleAt(WORLDSVAULT_ROUTE.samples, s).mineral;
      const grow = Math.min(1, (s - start) / 40, (end - s) / 30 + (end >= L ? 1 : 0));
      trunk.push({ s, t: trunkT(i, s), core: (0.012 + 0.036 * m) * grow, intensity: (0.35 + 0.65 * m) * grow, flow: [i, 0, 0, 0] });
    }
    if (trunk.length > 1) out.push(trunk);
    // Branches: spawned per metre from the trunk, from 20 m before sFrom so a
    // branch straddling a frame boundary is drawn identically by both frames.
    for (let sb = Math.ceil(Math.max(sFrom - 22, start + 8)); sb < Math.min(sTo, L - 3, end - 10); sb++) {
      const mb = sampleAt(WORLDSVAULT_ROUTE.samples, sb).mineral;
      if (hash2(i * 91.7, sb * 1.37) > 0.025 + 0.07 * mb) continue;
      const rng = forgeRng(Math.floor(hash2(i, sb) * 2 ** 31) + 7);
      const growB = Math.min(1, (sb - start) / 40);
      // Branches continue the trunk's coordinate from the junction (lag 0.25: a
      // little slower than the trunk); each fork gates pulses with its own seed.
      const addBranch = (s0: number, t0: number, w0: number, depth: number) => {
        const flow = [i, 1 + hash2(i * 3.7 + depth, sb * 0.91) * 97, sb, 0.25] as const;
        const len = (5 + rng() * 14) / (depth + 1);
        const slope = (rng() < 0.5 ? -1 : 1) * (0.008 + rng() * 0.02);
        const wob = rng() * 10;
        const pts: ThreadPoint[] = [];
        let forkAt = depth < 1 && rng() < 0.45 ? s0 + len * (0.3 + rng() * 0.4) : -1;
        for (let s = s0; s <= s0 + len && s <= L; s += step) {
          const k = (s - s0) / len;
          const t = t0 + slope * (s - s0) + 0.02 * Math.sin(s * 0.3 + wob) * k;
          if (t < 0.05 || t > 0.95) break;
          const taper = (1 - k) * (1 - k * 0.3);
          const m = sampleAt(WORLDSVAULT_ROUTE.samples, s).mineral;
          if (s >= sFrom && s <= sTo) pts.push({ s, t, core: w0 * taper, intensity: (0.3 + 0.6 * m) * growB * (0.4 + 0.6 * taper), flow });
          if (forkAt > 0 && s >= forkAt) { addBranch(s, t, w0 * taper * 0.7, depth + 1); forkAt = -1; }
        }
        if (pts.length > 1) out.push(pts);
      };
      const w = (0.018 + 0.05 * mb) * growB * 0.7;
      // The junction sparks when a pulse divides there (sources inside this range only).
      if (junctions && sb >= sFrom && sb < sTo && mb > 0.2) {
        const surf = tunnelSurface(sb, trunkT(i, sb));
        junctions.push({ pos: [surf.pos[0] + surf.inward[0] * 0.04, surf.pos[1] + surf.inward[1] * 0.04, surf.pos[2] + surf.inward[2] * 0.04], dir: surf.inward, id: i, x: sb });
      }
      addBranch(sb, trunkT(i, sb), w, 0);
    }
  }
  return out;
}

/** Ribbon geometry for thread paths: soft core inside a wide halo, set just inside the rock. */
function threadRibbons(buf: Buf, paths: ThreadPoint[][], surface: (s: number, t: number) => { pos: V3; inward: V3 }): void {
  for (const path of paths) {
    let prev: [number, number] | null = null;
    for (const q of path) {
      const surf = surface(q.s, q.t);
      const along = surface(q.s, Math.min(1, q.t + 0.004)).pos;
      let ex = along[0] - surf.pos[0];
      let ey = along[1] - surf.pos[1];
      let ez = along[2] - surf.pos[2];
      const el = Math.hypot(ex, ey, ez) || 1;
      ex /= el; ey /= el; ez /= el;
      const halo = Math.max(0.05, q.core * 5);
      const inset = 0.025;
      const cx = surf.pos[0] + surf.inward[0] * inset;
      const cy = surf.pos[1] + surf.inward[1] * inset;
      const cz = surf.pos[2] + surf.inward[2] * inset;
      const coreFrac = q.core / halo;
      const a = buf.vert([cx - ex * halo, cy - ey * halo, cz - ez * halo], { aVein: [-1, q.s, q.intensity, coreFrac], aFlow: q.flow, normal: surf.inward });
      buf.vert([cx + ex * halo, cy + ey * halo, cz + ez * halo], { aVein: [1, q.s, q.intensity, coreFrac], aFlow: q.flow, normal: surf.inward });
      if (prev) { buf.tri(prev[0], prev[1], a + 1); buf.tri(prev[0], a + 1, a); }
      prev = [a, a + 1];
    }
  }
}

/**
 * Tunnel shell, floor, Azure Threads and crystals over [sFrom, sTo] in frame-A
 * coordinates, in chunks of ~60 m (frustum culling). The caller positions the
 * returned group (frame B is the same build translated by the frame offset).
 */
function* buildTunnelSteps(scope: ResourceScope, mats: TunnelMats, sFrom: number, sTo: number, name: string, look: VaultLook, slice: () => boolean, sparkPool: number): Generator<void, { group: THREE.Group; stats: TunnelBuildStats }, void> {
  const sparkSources: SparkSource[] = [];
  const group = new THREE.Group();
  group.name = name;
  const s0 = Math.max(0, Math.floor(sFrom));
  const s1 = Math.min(WORLDSVAULT_ROUTE.length, Math.ceil(sTo));
  let triangles = 0;
  let crystals = 0;
  const segments = WORLDSVAULT_ROUTE.segments;
  const stepRanges = segments.filter((r) => r.spec.steps).map((r) => [r.s0, r.s1] as const);
    const P = (p: RouteSample, lat: number, y: number): V3 => [p.x + p.rightX * lat, y, p.z + p.rightZ * lat];

  for (let c0 = s0; c0 < s1; c0 += TUNNEL_CHUNK) {
    const c1 = Math.min(s1, c0 + TUNNEL_CHUNK);
    const rock = new Buf({ aRock: 3, aWall: 2 });
    // Shell: indexed rings (smooth normals in natural rock; the shader adds planar facets as it turns crystalline).
    const from = Math.max(c0, MOUTH_S);
    if (from < c1) {
      const ringS: number[] = [];
      for (let s = from; s < c1; s = Math.min(c1, Math.floor(s) + 1)) ringS.push(s);
      ringS.push(c1);
      let prevRow = -1;
      for (const s of ringS) {
        const row = rock.count;
        for (let k = 0; k <= PROFILE_POINTS; k++) {
          const t = k / PROFILE_POINTS;
          const surf = tunnelSurface(s, t);
          rock.vert(surf.pos, { aRock: [surf.mineral, hash2(Math.round(s), k), 0], aWall: [s, t] });
        }
        if (prevRow >= 0) {
          for (let k = 0; k < PROFILE_POINTS; k++) {
            rock.tri(prevRow + k, prevRow + k + 1, row + k + 1);
            rock.tri(prevRow + k, row + k + 1, row + k);
          }
        }
        prevRow = row;
      }
    }
    // Floor: worn stone becoming polished mineral; rough-hewn treads over the entry steps.
    for (let s = Math.max(c0, 1.9); s < c1;) {
      const range = stepRanges.find(([a, b]) => s >= a - 1e-6 && s < b - 1e-6);
      // Over the entry steps the treads below are the floor; resume exactly where they end.
      if (range) { s = range[1]; continue; }
      const nextStep = stepRanges.map(([a]) => a).filter((a) => a > s + 1e-6).reduce((m, a) => Math.min(m, a), Infinity);
      const sn = Math.min(c1, Math.floor(s) + 1, nextStep);
      const a = sampleAt(WORLDSVAULT_ROUTE.samples, s);
      const b = sampleAt(WORLDSVAULT_ROUTE.samples, sn);
      const wa = a.halfWidth + 0.55;
      const wb = b.halfWidth + 0.55;
      const lift = 0.006;
      const attr = { aRock: [a.mineral, hash(Math.floor(s)), 1], aWall: [s, -1] };
      rock.quad(P(a, -wa, a.y + lift), P(b, -wb, b.y + lift), P(b, wb, b.y + lift), P(a, wa, a.y + lift), attr);
      s = sn;
    }
    for (const [a0, a1] of stepRanges) {
      if (a1 <= c0 || a0 >= c1) continue;
      const tread = 0.36;
      const n = Math.round((a1 - a0) / tread);
      for (let i = 0; i < n; i++) {
        const sa = a0 + ((a1 - a0) * i) / n;
        const sb = a0 + ((a1 - a0) * (i + 1)) / n;
        if (sa < c0 || sa >= c1) continue;
        const A = sampleAt(WORLDSVAULT_ROUTE.samples, sa);
        const B = sampleAt(WORLDSVAULT_ROUTE.samples, sb);
        const w = A.halfWidth + 0.55;
        const top = A.y;
        const attr = { aRock: [0, hash(sa * 7), 1], aWall: [sa, -1] };
        rock.quad(P(A, -w, top), P(B, -w, top), P(B, w, top), P(A, w, top), attr);
        rock.quad(P(B, -w, top), P(B, -w, B.y), P(B, w, B.y), P(B, w, top), attr);
      }
    }
    if (rock.count > 0) {
      const mesh = new THREE.Mesh(rock.build(scope), mats.rock);
      mesh.name = `${name}:rock:${c0}`;
      group.add(mesh);
      triangles += rock.triangles;
    }
    if (slice()) yield;

    // Azure Threads.
    const threads = new Buf({ aVein: 4, aFlow: 4, normal: 3 });
    threadRibbons(threads, threadPaths(c0, c1, sparkSources), tunnelSurface);
    if (threads.count > 0) {
      const mesh = new THREE.Mesh(threads.build(scope, false), mats.thread);
      mesh.name = `${name}:threads:${c0}`;
      mesh.renderOrder = 2;
      group.add(mesh);
      triangles += threads.triangles;
    }
    if (slice()) yield;

    // Crystals: specks, outcrops, colonies; denser and larger toward the threshold.
    const soup = new CrystalSoup();
    const span = c1 - c0;
    const parts = Math.max(1, Math.ceil(span / 15));
    for (let k = 0; k < parts; k++) {
      growTunnelCrystals(soup, c0 + (span * k) / parts, c0 + (span * (k + 1)) / parts, look.crystalDensity, sparkSources);
      if (slice()) yield;
    }
    // Junction growths where threads fork in mineral rock.
    if (soup.vertices > 0) {
      yield;
      const mesh = new THREE.Mesh(soup.build(scope), mats.crystal);
      mesh.name = `${name}:crystals:${c0}`;
      group.add(mesh);
      triangles += soup.triangles;
      crystals += soup.crystals;
    }
    yield;
  }
  const sparkMesh = buildSparks(scope, sparkSources, sparkPool, mats.sparks, `${name}:sparks`);
  if (sparkMesh) group.add(sparkMesh);
  return { group, stats: { triangles, crystals, sFrom, sTo } };
}

/**
 * A pre-allocated spark pool: up to `pool` streak quads (two per source),
 * sources chosen deterministically. Everything else happens on the GPU.
 */
function buildSparks(scope: ResourceScope, sources: readonly SparkSource[], pool: number, material: THREE.Material, name: string): THREE.Mesh | null {
  if (pool <= 0 || sources.length === 0) return null;
  // Each source is kept or not by its own hash (never by its position in a
  // list), so both frames keep the same sources where they overlap at the seam.
  const keep = Math.min(1, pool / 400);
  const chosen = sources
    .map((src) => ({ src, k: hash(src.x * 0.37 + src.id * 11.3 + src.pos[1] * 0.71) }))
    .filter((e) => e.k < keep)
    .sort((a, b) => a.k - b.k)
    .slice(0, Math.floor(pool / 2))
    .map((e) => e.src);
  const buf = new Buf({ aDir: 3, aSpark: 4 });
  let n = 0;
  for (const src of chosen) {
    for (let j = 0; j < 2; j++) {
      const seed = hash(n * 1.618 + src.x);
      const base = buf.count;
      for (let c = 0; c < 4; c++) buf.vert(src.pos, { aDir: src.dir, aSpark: [src.id, src.x, seed, c] });
      buf.tri(base, base + 1, base + 3);
      buf.tri(base, base + 3, base + 2);
      n++;
    }
  }
  const g = buf.build(scope, false);
  // Sparks fly up to ~2 m from their sources.
  if (g.boundingSphere) g.boundingSphere.radius += 3;
  const mesh = new THREE.Mesh(g, material);
  mesh.name = name;
  mesh.renderOrder = 3;
  return mesh;
}

// ── Cavern ─────────────────────────────────────────────────────────────────

export interface FacetSpec {
  readonly id: number;
  readonly center: V3;
  readonly normal: V3;
  readonly span: number;
  readonly vertices: readonly V3[];
}

/** Deterministic placement of the major cinematic facets (geode-local coordinates). */
export function planFacets(): readonly FacetSpec[] {
  const cfg = WORLDSVAULT_SPEC.vault.facets;
  const vault = WORLDSVAULT_SPEC.vault;
  const rng = seeded(cfg.seed);
  const portal = WORLDSVAULT_ROUTE.portal;
  const portalDir = new THREE.Vector3(-portal.dirX, 0, -portal.dirZ); // from centre toward the portal
  const out: FacetSpec[] = [];
  // Even candidate directions over the whole sphere, visited in a seeded
  // order, accepted greedily with a minimum angular spacing: facets spread
  // far above AND below the platform rather than filling one hemisphere.
  const candidates = cfg.count * 6;
  const golden = Math.PI * (3 - Math.sqrt(5));
  const exclusion = Math.cos((cfg.portalExclusionDeg * Math.PI) / 180);
  const order = Array.from({ length: candidates }, (_, i) => i)
    .map((i) => ({ i, k: hash(i * 12.9898 + cfg.seed % 1000) }))
    .sort((a, b) => a.k - b.k)
    .map((e) => e.i);
  const chosen: THREE.Vector3[] = [];
  for (const i of order) {
    if (out.length >= cfg.count) break;
    const y = 1 - (2 * (i + 0.5)) / candidates;
    const r = Math.sqrt(1 - y * y);
    const theta = golden * i + 0.7;
    const dir = new THREE.Vector3(Math.cos(theta) * r, y, Math.sin(theta) * r).normalize();
    // Leave the portal and the causeway's sightline clear, and the poles.
    if (dir.dot(portalDir) > exclusion) continue;
    if (Math.abs(dir.y) > 0.94) continue;
    if (chosen.some((c) => c.dot(dir) > Math.cos(0.62))) continue;
    chosen.push(dir);
    const span = cfg.minSpan + rng() * (cfg.maxSpan - cfg.minSpan);
    const inner = vault.shellRadius - cfg.inset - 4;
    const dist = Math.sqrt(Math.max(1, inner * inner - (span / 2) ** 2)) - 2;
    const center = dir.clone().multiplyScalar(dist);
    // Facet faces the centre.
    const normal = dir.clone().negate();
    const ref = Math.abs(normal.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
    const ax = normal.clone().cross(ref).normalize();
    const ay = normal.clone().cross(ax).normalize();
    const k = 6 + Math.floor(rng() * 4);
    const vertices: V3[] = [];
    for (let j = 0; j < k; j++) {
      const a = (j / k) * Math.PI * 2 + (rng() - 0.5) * (Math.PI / k) * 0.8;
      const rr = (span / 2) * (0.68 + rng() * 0.32);
      const p = center.clone().addScaledVector(ax, Math.cos(a) * rr).addScaledVector(ay, Math.sin(a) * rr);
      vertices.push([p.x, p.y, p.z]);
    }
    out.push({ id: out.length, center: [center.x, center.y, center.z], normal: [normal.x, normal.y, normal.z], span, vertices });
  }
  return out;
}

/**
 * Geode-local volumes no cavern formation may enter. Exported for the
 * containment tests. Coordinates: metres from the Geode centre (platform level).
 */
export function cavernGuards(facets: readonly FacetSpec[]) {
  const vault = WORLDSVAULT_SPEC.vault;
  const portal = WORLDSVAULT_ROUTE.portal;
  const pdx = -portal.dirX;
  const pdz = -portal.dirZ;
  const R = vault.shellRadius;
  const halfW = vault.causewayWidth / 2;
  const cones = facets.map((f) => {
    const dist = Math.hypot(...f.center);
    const dir: V3 = [f.center[0] / dist, f.center[1] / dist, f.center[2] / dist];
    let maxR = 0;
    for (const v of f.vertices) maxR = Math.max(maxR, Math.hypot(v[0] - f.center[0], v[1] - f.center[1], v[2] - f.center[2]));
    return { dir, dist, cos: Math.cos(Math.atan(maxR / dist) * 1.12 + 0.06) };
  });
  /** Inside the causeway corridor (deck, parapets, a visitor's reach and sightline) or the platform. */
  const walkable = (x: number, y: number, z: number): boolean => {
    // Along the causeway from the centre toward the portal.
    const along = x * pdx + z * pdz;
    const lat = Math.abs(-x * pdz + z * pdx);
    if (along > -2 && along < R + 6 && lat < halfW + 14 && y > -10 && y < 20) return true;
    const rh = Math.hypot(x, z);
    if (rh < vault.platformRadius + 16 && y > -6 && y < 22) return true;
    return false;
  };
  const portalMouth = (x: number, y: number, z: number): boolean => {
    const px = pdx * R;
    const pz = pdz * R;
    return Math.hypot(x - px, y, z - pz) < 30;
  };
  const occludesFacet = (x: number, y: number, z: number, ignore = -1): boolean => {
    const d = Math.hypot(x, y, z);
    if (d < 1) return false;
    for (let i = 0; i < cones.length; i++) {
      if (i === ignore) continue;
      const c = cones[i];
      if (d < c.dist + 0.5 && (x * c.dir[0] + y * c.dir[1] + z * c.dir[2]) / d > c.cos) return true;
    }
    return false;
  };
  /** The general rule for cavern formations. */
  const clear = (x: number, y: number, z: number): boolean => !walkable(x, y, z) && !portalMouth(x, y, z) && !occludesFacet(x, y, z);
  return { walkable, portalMouth, occludesFacet, clear, cones };
}

/** Point on the (ellipsoidal) shell in a direction, geode-local. */
function shellPoint(dir: Vec, inset = 0): Vec {
  const vault = WORLDSVAULT_SPEC.vault;
  const k = vault.shellVerticalRadius / vault.shellRadius;
  // Scale so the point lies on the ellipsoid x²/R² + y²/(kR)² + z²/R² = 1.
  const s = 1 / Math.sqrt(dir[0] ** 2 + (dir[1] / k) ** 2 + dir[2] ** 2);
  const r = vault.shellRadius * s - inset;
  return [dir[0] * r, dir[1] * r, dir[2] * r];
}

function randomDir(rng: () => number, yMin = -1, yMax = 1): Vec {
  const y = yMin + rng() * (yMax - yMin);
  const a = rng() * Math.PI * 2;
  const r = Math.sqrt(Math.max(0, 1 - y * y));
  return [Math.cos(a) * r, y, Math.sin(a) * r];
}

export interface CavernBuild {
  readonly group: THREE.Group;
  readonly heroCrystals: THREE.Mesh;
  readonly triangles: number;
  readonly crystals: number;
}

interface VeinPoint { p: Vec; n: Vec; x: number; w: number; intensity: number; open: boolean }
interface VeinPath { id: number; flow: readonly [number, number, number, number]; points: VeinPoint[] }
/** The causeway current: portal crown → guide inlay → platform rings → plinth, and down the keel. */
const CAUSEWAY_CURRENT = 200;

interface CavernMats {
  readonly sparks: THREE.Material;
  readonly rock: THREE.Material;
  readonly crystalHero: THREE.Material;
  readonly crystalField: THREE.Material;
  readonly thread: THREE.Material;
  readonly facet: THREE.Material;
  readonly deck: THREE.Material;
}

function* buildCavernSteps(scope: ResourceScope, mats: CavernMats, facets: readonly FacetSpec[], look: VaultLook, slice: () => boolean): Generator<void, CavernBuild, void> {
  const group = new THREE.Group();
  group.name = 'worldsvault:cavern';
  const g = WORLDSVAULT_ROUTE.geodeCenterWorld;
  group.position.set(g[0], g[1], g[2]);
  const vault = WORLDSVAULT_SPEC.vault;
  const route = WORLDSVAULT_ROUTE;
  const portal = route.portal;
  const R = vault.shellRadius;
  const portalLocal = new THREE.Vector3(-portal.dirX * R, 0, -portal.dirZ * R);
  const guards = cavernGuards(facets);
  let triangles = 0;
  const add = (buf: { triangles: number }, mesh: THREE.Mesh, name: string, order = 0) => {
    mesh.name = name;
    mesh.renderOrder = order;
    group.add(mesh);
    triangles += buf.triangles;
  };

  // Shell: an irregular geode wall, far above and below the platform. Flat
  // facets; the shader adds strata, druse glitter and luminous fractures.
  const ico = new THREE.IcosahedronGeometry(1, look.shellDetail);
  const pos = ico.getAttribute('position') as THREE.BufferAttribute;
  const shell = new Buf({ aRock: 3 });
  const vert = (i: number): V3 => {
    const v = new THREE.Vector3(pos.getX(i), pos.getY(i), pos.getZ(i)).normalize();
    const n = noise2(v.x * 3 + 7, v.z * 3 + v.y * 2) - 0.5;
    const plates = Math.round((noise2(v.x * 9 + 2, v.z * 9 - v.y * 7) - 0.5) * 4) / 4;
    const portalFade = Math.min(1, v.clone().multiplyScalar(R).distanceTo(portalLocal) / 30);
    const r = R + (n * 10 + plates * 4.5) * portalFade;
    return [v.x * r, v.y * (vault.shellVerticalRadius / R) * r, v.z * r];
  };
  const holeR = vault.causewayWidth / 2 + 3.4;
  for (let i = 0; i < pos.count; i += 3) {
    const a = vert(i);
    const b = vert(i + 1);
    const d = vert(i + 2);
    const cx = (a[0] + b[0] + d[0]) / 3;
    const cy = (a[1] + b[1] + d[1]) / 3;
    const cz = (a[2] + b[2] + d[2]) / 3;
    if (Math.hypot(cx - portalLocal.x, cy - 3.6, cz - portalLocal.z) < holeR + 4) continue;
    const tone = hash2(Math.round(cx * 3), Math.round(cz * 3 + cy));
    const attr = { aRock: [1, tone, 0] };
    const ia = shell.vert(a, attr);
    shell.vert(d, attr);
    shell.vert(b, attr);
    shell.tri(ia, ia + 1, ia + 2);
  }
  ico.dispose();
  add(shell, new THREE.Mesh(shell.build(scope), mats.rock), 'worldsvault:shell');
  if (slice()) yield;

  // Portal collar: a short flared mouth from the tunnel's last ring to the shell.
  const collar = new Buf({ aRock: 3 });
  const last = route.length;
  const ringAt = (s: number, scale: number, push: number): V3[] => {
    const pts: V3[] = [];
    const p = sampleAt(route.samples, s);
    for (let k = 0; k <= PROFILE_POINTS; k++) {
      const [u, v] = profilePoint(p, k / PROFILE_POINTS);
      const lat = u * scale;
      const h = (v - p.clearHeight * 0.3) * scale + p.clearHeight * 0.3;
      pts.push([
        p.x + p.rightX * lat + p.dirX * push + route.frameBOffset[0] - g[0],
        p.y + h + route.frameBOffset[1] - g[1],
        p.z + p.rightZ * lat + p.dirZ * push + route.frameBOffset[2] - g[2],
      ]);
    }
    return pts;
  };
  const inner = ringAt(last, 1, 0);
  const outer = ringAt(last, 2.6, 2.5);
  for (let k = 0; k < PROFILE_POINTS; k++) collar.quad(inner[k], outer[k], outer[k + 1], inner[k + 1], { aRock: [1, 0.3, 0] });
  const collarMesh = new THREE.Mesh(collar.build(scope), mats.rock);
  add(collar, collarMesh, 'worldsvault:portal-collar');

  // ── The cavern's Azure current network (data first: formations couple to it) ──
  // Great veins wander around the shell (some overhead), each with two
  // branches; meridian currents run from the ceiling down into the abyss. Every
  // path carries a true cumulative arc length, the coordinate the shaders flow along.
  const pl0 = portalLocal;
  const veinPaths: VeinPath[] = [];
  const sparkSources: SparkSource[] = [];
  const tracePath = (id: number, flow: readonly [number, number, number, number], x0: number, n: number, dirAt: (k: number) => Vec, width: (k: number) => number, intensity: (k: number) => number): VeinPath => {
    const pts: VeinPoint[] = [];
    let x = x0;
    let last: Vec | null = null;
    for (let k = 0; k <= n; k++) {
      const dir = dirAt(k / n);
      const p = shellPoint(dir, 2.2);
      if (last) x += Math.hypot(p[0] - last[0], p[1] - last[1], p[2] - last[2]);
      last = p;
      const open = Math.hypot(p[0] - pl0.x, p[1], p[2] - pl0.z) >= 26;
      pts.push({ p, n: [-dir[0], -dir[1], -dir[2]], x, w: width(k / n), intensity: intensity(k / n), open });
    }
    return { id, flow, points: pts };
  };
  for (let i = 0; i < 16; i++) {
    const vr = forgeRng(9100 + i);
    const a0 = vr() * Math.PI * 2;
    const tiltY = (vr() - 0.5) * 1.6;
    const dirOf = (t: number, latOff: number, t0: number, t1: number): Vec => {
      const lon = a0 + t * 1.8 + 0.2 * Math.sin(t * 9 + i);
      const lat = tiltY + latOff * (t - t0) / Math.max(t1 - t0, 1e-3) + 0.5 * Math.sin(t * 3 + i * 0.7);
      return [Math.cos(lat) * Math.cos(lon), Math.sin(lat), Math.cos(lat) * Math.sin(lon)];
    };
    const id = 100 + i;
    const main = tracePath(id, [id, 0, 0, 0], 0, 80, (k) => dirOf(k, 0, 0, 1), () => 1, () => 1);
    veinPaths.push(main);
    for (let b = 0; b < 2; b++) {
      const tb = vr() * 0.8;
      const t1 = tb + 0.15 + vr() * 0.25;
      const latOff = (vr() - 0.5) * 0.9;
      const xj = main.points[Math.round(tb * 80)].x;
      const seed = 1 + vr() * 97;
      const branch = tracePath(id, [id, seed, xj, 0.2], xj, 40, (k) => dirOf(tb + (t1 - tb) * k, latOff, tb, t1),
        (k) => 0.55 * Math.max(0.15, 1 - Math.pow(k, 1.2)), (k) => 0.55 + 0.45 * (1 - k));
      veinPaths.push(branch);
      const j = branch.points[0];
      if (j.open) sparkSources.push({ pos: j.p, dir: j.n, id, x: xj });
    }
  }
  // Meridian currents: from high in the ceiling down the walls into the abyss.
  for (let j = 0; j < 8; j++) {
    const mr = forgeRng(9300 + j);
    const lon0 = (j / 8) * Math.PI * 2 + mr() * 0.5;
    const id = 120 + j;
    veinPaths.push(tracePath(id, [id, 0, 0, 0], 0, 90, (k) => {
      const lat = 1.25 - k * 2.72;
      const lon = lon0 + 0.25 * Math.sin(k * 7 + j) + 0.12 * Math.sin(k * 19 + j * 2);
      return [Math.cos(lat) * Math.cos(lon), Math.sin(lat), Math.cos(lat) * Math.sin(lon)];
    }, (k) => 0.8 * (0.6 + 0.4 * Math.sin(k * Math.PI)), (k) => 0.75 + 0.25 * Math.sin(k * Math.PI)));
  }
  const veinSamples = veinPaths.flatMap((v) => v.points.filter((q, k) => q.open && k % 2 === 0).map((q) => ({ p: q.p, id: v.id, x: q.x })));
  /** The nearest current sample to a point (for optical coupling), within maxDist. */
  const nearestCurrent = (q: Vec, maxDist: number): { id: number; x: number; dist: number } | null => {
    let best: { id: number; x: number; dist: number } | null = null;
    for (const v of veinSamples) {
      const d = Math.hypot(v.p[0] - q[0], v.p[1] - q[1], v.p[2] - q[2]);
      if (d < maxDist && (!best || d < best.dist)) best = { id: v.id, x: v.x, dist: d };
    }
    return best;
  };
  /** Coupling for a formation rooted at q: rising (+) or descending (-) through it. */
  const couple = (q: Vec, maxDist: number, rise: number, weight: number, height = 0): Flow | undefined => {
    const c = nearestCurrent(q, maxDist);
    if (!c) return undefined;
    const w = weight * (0.35 + 0.65 * Math.exp(-((c.dist / (maxDist * 0.5)) ** 2)));
    // Descending currents enter at the tip: shift the root so the tip carries the junction coordinate.
    return { id: c.id, x0: rise < 0 ? c.x - rise * height : c.x + c.dist, rise, weight: w };
  };
  if (slice()) yield;

  // ── Crystals: hero (near the visitor) and field (distant) ──
  const hero = new CrystalSoup();
  const field = new CrystalSoup();
  const density = look.crystalDensity;
  const distant = look.distantDetail * density;
  const rng = forgeRng(20261213);
  const nearPath = (q: Vec) => {
    const along = q[0] * -portal.dirX + q[2] * -portal.dirZ;
    const lat = Math.abs(q[0] * portal.dirZ - q[2] * portal.dirX);
    return Math.hypot(q[0], q[2]) < 48 && Math.abs(q[1]) < 45 || (along > 0 && along < R && lat < 30 && Math.abs(q[1]) < 30);
  };
  const soupFor = (q: Vec) => (nearPath(q) ? hero : field);
  const tintMix = (weights: readonly [number, number, number, number, number]) => (r: () => number): TintClass => {
    let x = r() * weights.reduce((a, b) => a + b, 0);
    for (let i = 0; i < 5; i++) { x -= weights[i]; if (x <= 0) return i as TintClass; }
    return TINT.sapphire;
  };

  // 1. Monumental quartz integrated into the shell walls (mid latitudes, scaled back to preserve Geode sightlines).
  const monuments = Math.round(28 * look.distantDetail);
  for (let i = 0, tries = 0; i < monuments && tries < monuments * 14; tries++) {
    const dir = randomDir(rng, -0.55, 0.62);
    const base = shellPoint(dir, -3);
    const inward = normalize3([-dir[0], -dir[1] * 0.6, -dir[2]]);
    const axis = tilt(normalize3([inward[0], inward[1] + 0.35 + rng() * 0.3, inward[2]]), rng, 0.5);
    const radius = 1.8 + rng() * 2.4;
    const solid = quartzSolid(rng, {
      radius, length: radius * (3.0 + rng() * 1.8), taper: 0.03 + rng() * 0.05, asymmetry: 0.5 + rng() * 0.5,
      termination: rng() < 0.22 ? 'broken' : 'point', chips: rng() < 0.5 ? 1 : 0, bevel: 0.02, sink: radius * 2,
    });
    const tint = tintMix([5, 2, 1.2, 2.5, 0.3])(rng);
    const flow = couple(base, 40, 1.0, 1);
    if (field.add(solid, { origin: base, axis, spin: rng() * 6.28, tint, glow: 0.5 + rng() * 0.4, flow }, guards.clear)) {
      i++;
      if (flow && flow.weight > 0.5) sparkSources.push({ pos: [base[0] + axis[0] * solid.height, base[1] + axis[1] * solid.height, base[2] + axis[2] * solid.height], dir: axis, id: flow.id, x: flow.x0 + solid.height * flow.rise });
      growColony(field, rng, shellPoint(normalize3([dir[0] + (rng() - 0.5) * 0.12, dir[1] + (rng() - 0.5) * 0.12, dir[2] + (rng() - 0.5) * 0.12]), 0.5), inward, {
        size: radius * (0.9 + rng() * 0.5), shards: 3 + Math.floor(rng() * 2), rubble: 1, spread: 0.9, tilt: 0.6, slender: 3.2,
        tint: tintMix([5, 2, 1, 2, 0.3]), glow: 0.45, bevel: 0.03, flow: flow ? { ...flow, weight: flow.weight * 0.8 } : undefined,
      }, guards.clear);
    }
    if (slice()) yield;
  }

  // 2. The abyss: crystalline spires blanketing the Geode floor below the sightline.
  const spires = Math.round(24 * look.distantDetail);
  const bottomY = -vault.shellVerticalRadius;
  for (let i = 0, tries = 0; i < spires && tries < spires * 12; tries++) {
    const dir = randomDir(rng, -1, -0.52);
    const base = shellPoint(dir, -2);
    const rh = Math.hypot(base[0], base[2]);
    const topMax = rh < 50 ? -48 : -30;
    const axis = tilt(normalize3([-base[0] * 0.004, 1, -base[2] * 0.004]), rng, 0.45);
    const radius = 2.6 + rng() * 3.8;
    const want = radius * (3.2 + rng() * 2.4);
    const length = Math.min(want, (topMax - base[1]) / Math.max(axis[1], 0.2));
    if (length < radius * 2.0) continue;
    const solid = quartzSolid(rng, { radius, length, taper: 0.05, asymmetry: 0.7, termination: rng() < 0.25 ? 'broken' : 'point', chips: 3, bevel: 0.03, sink: radius * 2 });
    const tint = tintMix([4, 2.5, 0.8, 4.5, 0.4])(rng);
    const flow = couple([base[0] + axis[0] * length, base[1] + axis[1] * length, base[2] + axis[2] * length], 60, -1.0, 1, solid.height);
    if (field.add(solid, { origin: base, axis, spin: rng() * 6.28, tint, glow: 0.6 + rng() * 0.35, flow }, guards.clear)) i++;
    if (slice()) yield;
  }
  const abyssColonies = Math.round(16 * look.distantDetail);
  for (let i = 0; i < abyssColonies; i++) {
    const dir = randomDir(rng, -1, -0.62);
    const base = shellPoint(dir, 0.5);
    const inward = normalize3([-dir[0], -dir[1], -dir[2]]);
    growColony(field, rng, base, inward, {
      size: 3.2 + rng() * 3.8, shards: 3 + Math.floor(rng() * 2), rubble: 1, spread: 0.9, tilt: 0.5, slender: 2.6,
      tint: tintMix([5, 2.5, 1.2, 3.2, 0.3]), glow: 0.55 + rng() * 0.3, flow: couple(base, 40, -1.0, 0.9),
    }, guards.clear);
  }
  void bottomY;
  if (slice()) yield;

  // 3. Ceiling: inverted crystal stalactites well above the platform sightline.
  const hanging = Math.round(18 * look.distantDetail);
  for (let i = 0, tries = 0; i < hanging && tries < hanging * 12; tries++) {
    const dir = randomDir(rng, 0.58, 0.97);
    const base = shellPoint(dir, -2);
    const axis = tilt([0, -1, 0], rng, 0.5);
    const radius = 1.8 + rng() * 2.6;
    const length = Math.min(radius * (3.0 + rng() * 2.0), (base[1] - 58) / Math.max(-axis[1], 0.2));
    if (length < radius * 2) continue;
    const solid = quartzSolid(rng, { radius, length, taper: 0.05, asymmetry: 0.6, termination: 'point', chips: 2, bevel: 0.03, sink: radius * 2 });
    const flow = couple(base, 45, 1.0, 1);
    if (field.add(solid, { origin: base, axis, spin: rng() * 6.28, tint: tintMix([4, 2, 1, 2, 0.5])(rng), glow: 0.55, flow }, guards.clear)) {
      i++;
      if (flow && flow.weight > 0.5) sparkSources.push({ pos: [base[0] + axis[0] * solid.height, base[1] + axis[1] * solid.height, base[2] + axis[2] * solid.height], dir: axis, id: flow.id, x: flow.x0 + solid.height });
    }
    if (slice()) yield;
  }

  // 4. Uniform Fibonacci-sphere druse colonies blanketing the shell with zero bare gaps.
  const colonies = Math.round(260 * distant);
  for (let i = 0; i < colonies; i++) {
    const fy = 1 - (2 * (i + 0.5)) / Math.max(1, colonies);
    const fr = Math.sqrt(Math.max(0, 1 - fy * fy));
    const fTheta = Math.PI * (3 - Math.sqrt(5)) * i + (rng() - 0.5) * 0.22;
    const dir: Vec = [Math.cos(fTheta) * fr, fy, Math.sin(fTheta) * fr];
    const anchor = shellPoint(dir, 1.5);
    const inward = normalize3([-dir[0], -dir[1], -dir[2]]);
    const size = 1.4 + rng() * 1.9;
    growColony(soupFor(anchor), rng, anchor, inward, {
      size, shards: 3 + Math.floor(rng() * 2), rubble: 1, spread: 0.85, tilt: 0.5, slender: 2.6 + rng() * 1.4,
      tint: tintMix([5, 2.2, 1.6, 1.8, 0.25]), glow: 0.35 + rng() * 0.45, broken: 0.12, flow: couple(anchor, 22, 1.5, 0.85),
    }, guards.clear);
    if (slice()) yield;
  }

  // 5. Facet margins: a recessed polished frame and crystals embedded around it.
  for (const f of facets) {
    const c = f.center;
    const n = f.normal;
    const k = f.vertices.length;
    const lip = (v: V3, scale: number, lift: number): Vec => [
      c[0] + (v[0] - c[0]) * scale + n[0] * lift, c[1] + (v[1] - c[1]) * scale + n[1] * lift, c[2] + (v[2] - c[2]) * scale + n[2] * lift,
    ];
    // Irregular per-vertex lip and slope: a broken mineral margin, never a uniform bezel.
    const fr = forgeRng(5000 + f.id);
    const lips = f.vertices.map((v) => lip(v, 1.02 + fr() * 0.05, 0.6 + fr() * 2.4));
    const slopes = f.vertices.map((v) => lip(v, 1.14 + fr() * 0.16, -1.5 - fr() * 3));
    for (let j = 0; j < k; j++) {
      const a = f.vertices[j];
      const b = f.vertices[(j + 1) % k];
      const a1 = lips[j];
      const b1 = lips[(j + 1) % k];
      const a2 = slopes[j];
      const b2 = slopes[(j + 1) % k];
      const marginFlow = couple(a2, 50, 1.0, 0.6);
      field.polygon([[a[0], a[1], a[2]], [b[0], b[1], b[2]], b1, a1], c, n, TINT.smoky, 0.25, marginFlow);
      field.polygon([a1, b1, b2, a2], c, n, TINT.obsidian, 0.15, marginFlow);
      // Crystals grown on the frame, leaning away from the optical surface.
      const count = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / 6 * distant));
      for (let q = 0; q < count; q++) {
        const u = (q + 0.5 + (rng() - 0.5) * 0.6) / count;
        const at: Vec = [a2[0] + (b2[0] - a2[0]) * u, a2[1] + (b2[1] - a2[1]) * u, a2[2] + (b2[2] - a2[2]) * u];
        const out = normalize3([at[0] - c[0], at[1] - c[1], at[2] - c[2]]);
        growColony(field, rng, at, normalize3([n[0] + out[0] * 0.5, n[1] + out[1] * 0.5, n[2] + out[2] * 0.5]), {
          size: 2.2 + rng() * 3.6, shards: 3 + Math.floor(rng() * 4), rubble: 2, spread: 0.8, tilt: 0.45, slender: 3.3,
          tint: tintMix([5, 2, 1.5, 1.2, 0.4]), glow: 0.5, leanToward: out, flow: couple(at, 50, 1.5, 0.75),
        }, (x, y, z) => !guards.walkable(x, y, z) && !guards.occludesFacet(x, y, z));
      }
    }
    if (slice()) yield;
  }

  // 6. Near the visitor: the portal crown, the causeway's crystalline underside and the platform keel.
  // From the portal toward the centre (the route's own heading at the portal).
  const dirAlong: Vec = [portal.dirX, 0, portal.dirZ];
  const right: Vec = [portal.rightX, 0, portal.rightZ];
  const pl = portalLocal;
  for (let i = 0; i < Math.round(22 * density); i++) {
    const a = Math.PI * (0.05 + rng() * 0.9) * (rng() < 0.85 ? 1 : -1);
    const rr = 11 + rng() * 7;
    const at: Vec = [pl.x + right[0] * Math.cos(a) * rr + dirAlong[0] * 1.5, Math.sin(a) * rr + 3, pl.z + right[2] * Math.cos(a) * rr + dirAlong[2] * 1.5];
    const out = normalize3([right[0] * Math.cos(a), Math.sin(a), right[2] * Math.cos(a)]);
    growColony(hero, rng, at, normalize3([dirAlong[0] + out[0] * 0.8, out[1] * 0.8, dirAlong[2] + out[2] * 0.8]), {
      size: 1.0 + rng() * 1.6, shards: 3 + Math.floor(rng() * 4), rubble: 2, spread: 0.8, tilt: 0.45, slender: 3.8,
      tint: tintMix([5, 2, 2, 1, 0.3]), glow: 0.6, bevel: 0.04, leanToward: out,
      // The causeway current starts at the portal crown (coordinate 0 at the mouth).
      flow: { id: CAUSEWAY_CURRENT, x0: rr * 0.6, rise: 1.5, weight: 1 },
      tips: (tip, axis) => sparkSources.push({ pos: tip, dir: axis, id: CAUSEWAY_CURRENT, x: rr * 0.6 + 3 }),
    }, (x, y, z) => {
      // Keep the tunnel opening clear: nothing within 10.5 m of the portal's axis near the mouth.
      const along = (x - pl.x) * dirAlong[0] + (z - pl.z) * dirAlong[2];
      const lat = (x - pl.x) * right[0] + (z - pl.z) * right[2];
      return !guards.walkable(x, y, z) && (along > 28 || Math.hypot(lat, y - 3.0) > 10.5);
    });
  }
  if (slice()) yield;
  // Under the causeway: inverted colonies along its keel (a bridge grown from crystal).
  const span = route.causewayLength;
  for (let along = 6; along < span - 4; along += 7 + rng() * 5) {
    for (const side of [-1, 1]) {
      if (rng() > 0.75) continue;
      const lat = side * (vault.causewayWidth / 2 - 0.6 - rng() * 1.5);
      const at: Vec = [pl.x + dirAlong[0] * along + right[0] * lat, -1.7, pl.z + dirAlong[2] * along + right[2] * lat];
      growColony(hero, rng, at, tilt([right[0] * side * 0.4, -1, right[2] * side * 0.4], rng, 0.2), {
        size: 2.2 + rng() * 3.5, shards: 2 + Math.floor(rng() * 3), rubble: 0, spread: 0.6, tilt: 0.35, slender: 4,
        tint: tintMix([5, 2, 2, 1.5, 0.2]), glow: 0.55, bevel: 0.04, sink: 0.05,
        flow: { id: CAUSEWAY_CURRENT, x0: along, rise: 1.2, weight: 1 },
        tips: (tip, axis) => sparkSources.push({ pos: tip, dir: axis, id: CAUSEWAY_CURRENT, x: along + 3 }),
      }, (_x, y) => y < -1.62);
    }
  }
  // Platform keel: a great inverted cluster carrying the platform over the abyss.
  growColony(hero, rng, [0, -2.4, 0], [0, -1, 0], {
    size: 34, shards: Math.round(14 * density) + 4, rubble: 0, spread: 0.42, tilt: 0.5, slender: 3.4,
    tint: tintMix([5, 1.5, 1, 2.5, 0.2]), glow: 0.7, bevel: 0.03, sink: 0.04,
    // Pulses reaching the platform descend through the keel into the abyss.
    flow: { id: CAUSEWAY_CURRENT, x0: R + 2, rise: 0.8, weight: 1 },
    tips: (tip, axis) => sparkSources.push({ pos: tip, dir: axis, id: CAUSEWAY_CURRENT, x: R + 2 + Math.abs(tip[1]) * 0.8 }),
  }, (x, y, z) => y < -2.25 && (y < -3.3 || Math.hypot(x, z) < vault.platformRadius - 0.2));
  if (slice()) yield;

  yield;
  const fieldMesh = new THREE.Mesh(field.build(scope), mats.crystalField);
  add(field, fieldMesh, 'worldsvault:crystals-field');
  yield;
  const heroMesh = new THREE.Mesh(hero.build(scope), mats.crystalHero);
  add(hero, heroMesh, 'worldsvault:crystals-hero');
  yield;

  // ── Facets: the optical surfaces themselves ──
  const facetBuf = new Buf({ aFacet: 4, aTangent: 4 });
  for (const f of facets) {
    const center = f.center;
    const n = f.vertices.length;
    const nrm = new THREE.Vector3(...f.normal);
    const ref = Math.abs(nrm.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
    const ax = nrm.clone().cross(ref).normalize();
    const ay = nrm.clone().cross(ax).normalize();
    const uvOf = (p: V3): [number, number] => {
      const d = new THREE.Vector3(p[0] - center[0], p[1] - center[1], p[2] - center[2]);
      return [d.dot(ax) / (f.span / 2), d.dot(ay) / (f.span / 2)];
    };
    const tangent = [ax.x, ax.y, ax.z, f.span];
    for (let k = 0; k < n; k++) {
      const a = f.vertices[k];
      const b = f.vertices[(k + 1) % n];
      const [cu, cv] = uvOf(center);
      const [au, av] = uvOf(a);
      const [bu, bv] = uvOf(b);
      // Counter-clockwise seen from the Geode centre (the facet normal points
      // there and ax × ay = normal), so the front face looks inward.
      const i0 = facetBuf.vert(center, { aFacet: [f.id, 1, cu, cv], aTangent: tangent });
      facetBuf.vert(a, { aFacet: [f.id, 0, au, av], aTangent: tangent });
      facetBuf.vert(b, { aFacet: [f.id, 0, bu, bv], aTangent: tangent });
      facetBuf.tri(i0, i0 + 1, i0 + 2);
    }
  }
  add(facetBuf, new THREE.Mesh(facetBuf.build(scope), mats.facet), 'worldsvault:facets');

  // The current network's ribbons (grown, branching, never wired).
  const veins = new Buf({ aVein: 4, aFlow: 4, normal: 3 });
  for (const v of veinPaths) {
    let prev: [number, number] | null = null;
    for (const q of v.points) {
      if (!q.open) { prev = null; continue; }
      const side = normalize3([q.n[2], 0, -q.n[0]]);
      const halo = 4.2 * q.w;
      const attrs = (across: number) => ({ aVein: [across, q.x, q.intensity, 0.22], aFlow: v.flow, normal: q.n });
      const ia = veins.vert([q.p[0] - side[0] * halo, q.p[1] - side[1] * halo, q.p[2] - side[2] * halo], attrs(-1));
      veins.vert([q.p[0] + side[0] * halo, q.p[1] + side[1] * halo, q.p[2] + side[2] * halo], attrs(1));
      if (prev) { veins.tri(prev[0], prev[1], ia + 1); veins.tri(prev[0], ia + 1, ia); }
      prev = [ia, ia + 1];
    }
  }
  yield;
  add(veins, new THREE.Mesh(veins.build(scope, false), mats.thread), 'worldsvault:veins', 2);
  yield;
  const sparkMesh = buildSparks(scope, sparkSources, look.sparkPool, mats.sparks, 'worldsvault:sparks');
  if (sparkMesh) group.add(sparkMesh);
  if (slice()) yield;

  // ── Causeway, platform, parapets (polished dark stone with azure inlays) ──
  const deck = new Buf({ aDeck: 3 });
  const y = 0;
  const px = pl.x;
  const pz = pl.z;
  const halfW = vault.causewayWidth / 2;
  const len = route.causewayLength + 1.5;
  const PR = vault.platformRadius;
  const P = (along: number, lat: number, h: number): V3 => [px + dirAlong[0] * along + right[0] * lat, y + h, pz + dirAlong[2] * along + right[2] * lat];
  const box = (along0: number, along1: number, lat0: number, lat1: number, h0: number, h1: number, inlay = 0, tone = 0.5, flowX = 0) => {
    const v = (a: number, l: number, h: number) => P(a, l, h);
    const attr = { aDeck: [inlay, tone, flowX] };
    deck.quad(v(along0, lat0, h1), v(along1, lat0, h1), v(along1, lat1, h1), v(along0, lat1, h1), attr);
    deck.quad(v(along0, lat0, h0), v(along0, lat1, h0), v(along1, lat1, h0), v(along1, lat0, h0), attr);
    deck.quad(v(along0, lat0, h0), v(along1, lat0, h0), v(along1, lat0, h1), v(along0, lat0, h1), attr);
    deck.quad(v(along0, lat1, h0), v(along0, lat1, h1), v(along1, lat1, h1), v(along1, lat1, h0), attr);
    deck.quad(v(along0, lat0, h0), v(along0, lat0, h1), v(along0, lat1, h1), v(along0, lat1, h0), attr);
    deck.quad(v(along1, lat0, h0), v(along1, lat1, h0), v(along1, lat1, h1), v(along1, lat0, h1), attr);
  };
  // Deck slabs (alternating tone gives a human-scale rhythm along the span).
  for (let a = -0.6, k = 0; a < len; a += 4, k++) box(a, Math.min(len, a + 4), -halfW, halfW, -1.6, 0.004, 0, 0.35 + hash(k) * 0.4);
  // Parapets with caps and small azure studs every 4 m.
  for (const side of [-1, 1]) {
    const l0 = side < 0 ? -halfW - 0.4 : halfW;
    const l1 = side < 0 ? -halfW : halfW + 0.4;
    box(0, len - 1, l0, l1, 0, vault.parapetHeight - 0.08, 0, 0.3);
    box(0, len - 1, l0 - 0.05, l1 + 0.05, vault.parapetHeight - 0.08, vault.parapetHeight, 0, 0.7);
    for (let a = 2; a < len - 2; a += 4) {
      const face = side < 0 ? -halfW + 0.004 : halfW - 0.004;
      box(a - 0.09, a + 0.09, Math.min(face, face - side * 0.02), Math.max(face, face - side * 0.02), 0.72, 0.84, 1, 0.5, a);
    }
  }
  // Guide inlay down the causeway's centre: the causeway current runs along it
  // (coordinate = distance from the portal), metre by metre so pulses travel.
  for (let a = 0.5; a < len - 1; a += 1) {
    const a1 = Math.min(len - 1, a + 1);
    const i0 = deck.vert(P(a, -0.06, 0.012), { aDeck: [0.55, 0.5, a] });
    deck.vert(P(a1, -0.06, 0.012), { aDeck: [0.55, 0.5, a1] });
    deck.vert(P(a1, 0.06, 0.012), { aDeck: [0.55, 0.5, a1] });
    deck.vert(P(a, 0.06, 0.012), { aDeck: [0.55, 0.5, a] });
    deck.tri(i0, i0 + 1, i0 + 2);
    deck.tri(i0, i0 + 2, i0 + 3);
  }

  // Platform disc with concentric inlay rings and a polished rim band.
  const segs = 72;
  const centreAttr = { aDeck: [0, 0.55] };
  const A = (a: number, r: number, h: number): V3 => [Math.cos(a) * r, y + h, Math.sin(a) * r];
  // Angle from the centre toward the portal: the parapet stays open where the causeway arrives.
  const arrival = Math.atan2(-portal.dirZ, -portal.dirX);
  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * Math.PI * 2;
    const a1 = ((i + 1) / segs) * Math.PI * 2;
    const c0 = deck.vert([0, y + 0.004, 0], centreAttr);
    deck.vert(A(a1, PR, 0.004), { aDeck: [0, 0.5] });
    deck.vert(A(a0, PR, 0.004), { aDeck: [0, 0.5] });
    deck.tri(c0, c0 + 1, c0 + 2);
    deck.quad(A(a0, PR, -2.2), A(a0, PR, 0.004), A(a1, PR, 0.004), A(a1, PR, -2.2), { aDeck: [0, 0.25] });
    deck.quad(A(a1, PR, -2.2), A(a0, PR, -2.2), A(a0, PR * 0.55, -3.2), A(a1, PR * 0.55, -3.2), { aDeck: [0, 0.2] });
    // Rings: the causeway current divides at the arrival point and runs around both ways.
    const ringX = (ang: number, ring: number) => R - ring + ring * Math.abs(Math.atan2(Math.sin(ang - arrival), Math.cos(ang - arrival)));
    for (const ring of [6.2, 12.4]) {
      const r0 = deck.vert(A(a0, ring - 0.05, 0.009), { aDeck: [0.5, 0.5, ringX(a0, ring)] });
      deck.vert(A(a0, ring + 0.05, 0.009), { aDeck: [0.5, 0.5, ringX(a0, ring)] });
      deck.vert(A(a1, ring + 0.05, 0.009), { aDeck: [0.5, 0.5, ringX(a1, ring)] });
      deck.vert(A(a1, ring - 0.05, 0.009), { aDeck: [0.5, 0.5, ringX(a1, ring)] });
      deck.tri(r0, r0 + 1, r0 + 2);
      deck.tri(r0, r0 + 2, r0 + 3);
    }
    const am = (a0 + a1) / 2;
    const delta = Math.abs(Math.atan2(Math.sin(am - arrival), Math.cos(am - arrival)));
    if (delta > Math.asin(Math.min(1, (halfW + 0.05) / PR))) {
      const ph = vault.parapetHeight;
      deck.quad(A(a0, PR + 0.4, 0), A(a1, PR + 0.4, 0), A(a1, PR + 0.4, ph), A(a0, PR + 0.4, ph), { aDeck: [0, 0.3] });
      deck.quad(A(a0, PR - 0.05, ph), A(a1, PR - 0.05, ph), A(a1, PR + 0.45, ph), A(a0, PR + 0.45, ph), { aDeck: [0, 0.7] });
      deck.quad(A(a1, PR, 0), A(a0, PR, 0), A(a0, PR, ph - 0.08), A(a1, PR, ph - 0.08), { aDeck: [0, 0.3] });
      if (i % 3 === 0) deck.quad(A(am - 0.004, PR - 0.004, 0.72), A(am + 0.004, PR - 0.004, 0.72), A(am + 0.004, PR - 0.004, 0.84), A(am - 0.004, PR - 0.004, 0.84), { aDeck: [1, 0.5, ringX(am, PR)] });
    }
  }
  yield;
  add(deck, new THREE.Mesh(deck.build(scope), mats.deck), 'worldsvault:causeway-platform');

  return { group, heroCrystals: heroMesh, triangles, crystals: hero.crystals + field.crystals };
}

/** The activation plinth: a polished stone pedestal with an azure inlay; a quartz point grows from it. */
function buildPlinth(scope: ResourceScope, mats: { deck: THREE.Material; crystal: THREE.Material }): THREE.Mesh {
  const vault = WORLDSVAULT_SPEC.vault;
  const g = WORLDSVAULT_ROUTE.geodeCenterWorld;
  const y = WORLDSVAULT_ROUTE.portal.y + WORLDSVAULT_ROUTE.frameBOffset[1];
  const buf = new Buf({ aDeck: 3 });
  const r = vault.plinth.radius;
  const h = vault.plinth.height;
  const sides = 7;
  for (let i = 0; i < sides; i++) {
    const a0 = (i / sides) * Math.PI * 2 + 0.3;
    const a1 = ((i + 1) / sides) * Math.PI * 2 + 0.3;
    const rr0 = r * (0.92 + hash(i) * 0.12);
    const rr1 = r * (0.92 + hash(i + 1 === sides ? 0 : i + 1) * 0.12);
    const at = (a: number, rr: number, hh: number): V3 => [g[0] + Math.cos(a) * rr, y + hh, g[2] + Math.sin(a) * rr];
    buf.quad(at(a0, rr0, 0), at(a0, rr0 * 0.84, h - 0.06), at(a1, rr1 * 0.84, h - 0.06), at(a1, rr1, 0), { aDeck: [0, 0.45] });
    buf.quad(at(a0, rr0 * 0.84, h - 0.06), at(a0, rr0 * 0.78, h), at(a1, rr1 * 0.78, h), at(a1, rr1 * 0.84, h - 0.06), { aDeck: [0, 0.8] });
    const c = buf.vert([g[0], y + h + 0.02, g[2]], { aDeck: [0, 0.6] });
    buf.vert(at(a1, rr1 * 0.78, h), { aDeck: [0, 0.6] });
    buf.vert(at(a0, rr0 * 0.78, h), { aDeck: [0, 0.6] });
    buf.tri(c, c + 1, c + 2);
    // Inlaid azure band near the top.
    buf.quad(at(a0, rr0 * 0.873, h - 0.3), at(a0, rr0 * 0.86, h - 0.22), at(a1, rr1 * 0.86, h - 0.22), at(a1, rr1 * 0.873, h - 0.3), { aDeck: [1, 0.5, WORLDSVAULT_SPEC.vault.shellRadius + 0.5] });
  }
  const mesh = new THREE.Mesh(buf.build(scope), mats.deck);
  mesh.name = 'worldsvault:plinth';
  // The quartz point that grows from the plinth (part of the plinth object).
  const soup = new CrystalSoup();
  growColony(soup, forgeRng(1213), [g[0], y + h - 0.05, g[2]], [0, 1, 0], {
    size: 0.62, shards: 5, rubble: 2, spread: 0.55, tilt: 0.35, slender: 3.6, tint: (rng) => (rng() < 0.7 ? TINT.clear : TINT.sapphire), glow: 0.9, bevel: 0.06,
    flow: { id: CAUSEWAY_CURRENT, x0: WORLDSVAULT_SPEC.vault.shellRadius + 0.6, rise: 4, weight: 1 },
  });
  const crystal = new THREE.Mesh(soup.build(scope), mats.crystal);
  crystal.name = 'worldsvault:plinth-crystal';
  mesh.add(crystal);
  return mesh;
}

export interface VaultVisualBuild {
  readonly root: THREE.Group;
  readonly frameA: THREE.Group;
  readonly frameB: THREE.Group;
  readonly cavern: THREE.Group;
  readonly plinth: THREE.Mesh;
  readonly facets: readonly FacetSpec[];
  readonly triangles: number;
  readonly crystals: number;
  readonly materials: readonly THREE.ShaderMaterial[];
  /** Crystal materials by role, for live optics changes. */
  readonly crystalMaterials: { readonly hero: readonly THREE.ShaderMaterial[]; readonly field: readonly THREE.ShaderMaterial[] };
  /** The cavern's nearby crystals (material comparison lab). */
  readonly heroCrystals: THREE.Mesh;
}

/** Build steps (yield between bounded slices) so the context can spread them across frames. */
export function* buildVaultVisualSteps(scope: ResourceScope, uniforms: VaultUniforms, look: VaultLook, budget?: SliceBudget): Generator<void, VaultVisualBuild, void> {
  const slice = sliceClock(budget);
  const root = new THREE.Group();
  root.name = 'worldsvault';
  const crystal = (space: 0 | 1, optics: 0 | 1) => vaultMaterial(scope, uniforms, 'crystal', { space, optics, dispersion: look.dispersionTaps });
  const tunnelMats = {
    rock: vaultMaterial(scope, uniforms, 'rock', { space: 0, side: THREE.DoubleSide }),
    crystal: crystal(0, look.heroOptics),
    thread: vaultMaterial(scope, uniforms, 'thread', { space: 0, side: THREE.DoubleSide }),
    sparks: vaultSparkMaterial(scope, uniforms, 0),
  };
  const cavernMats = {
    rock: vaultMaterial(scope, uniforms, 'rock', { space: 1, side: THREE.DoubleSide }),
    crystalHero: crystal(1, look.heroOptics),
    crystalField: crystal(1, look.fieldOptics),
    thread: vaultMaterial(scope, uniforms, 'thread', { space: 1, side: THREE.DoubleSide }),
    facet: vaultMaterial(scope, uniforms, 'facet', { space: 1 }),
    deck: vaultMaterial(scope, uniforms, 'deck', { space: 1, side: THREE.DoubleSide }),
    sparks: vaultSparkMaterial(scope, uniforms, 1),
  };
  const a = yield* buildTunnelSteps(scope, tunnelMats, 0, FRAME_A_TUNNEL_END_S, 'worldsvault:frame-a', look, slice, look.sparkPool);
  root.add(a.group);
  yield;
  const b = yield* buildTunnelSteps(scope, tunnelMats, FRAME_B_TUNNEL_START_S, WORLDSVAULT_ROUTE.length, 'worldsvault:frame-b', look, slice, look.sparkPool);
  const off = WORLDSVAULT_ROUTE.frameBOffset;
  b.group.position.set(off[0], off[1], off[2]);
  root.add(b.group);
  yield;
  const facets = planFacets();
  const cavern = yield* buildCavernSteps(scope, cavernMats, facets, look, slice);
  root.add(cavern.group);
  yield;
  const plinth = buildPlinth(scope, { deck: cavernMats.deck, crystal: cavernMats.crystalHero });
  root.add(plinth);
  root.updateMatrixWorld(true);
  let triangles = 0;
  const materials = new Set<THREE.ShaderMaterial>();
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const index = mesh.geometry.getIndex();
    triangles += (index ? index.count : mesh.geometry.getAttribute('position')?.count ?? 0) / 3;
    materials.add(mesh.material as THREE.ShaderMaterial);
  });
  return {
    root, frameA: a.group, frameB: b.group, cavern: cavern.group, plinth, facets, triangles,
    crystals: a.stats.crystals + b.stats.crystals + cavern.crystals,
    materials: [...materials],
    crystalMaterials: { hero: [tunnelMats.crystal, cavernMats.crystalHero], field: [cavernMats.crystalField] },
    heroCrystals: cavern.heroCrystals,
  };
}
