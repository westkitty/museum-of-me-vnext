import * as THREE from 'three';
import type { ResourceScope } from '../../assets/ResourceScope';

/**
 * WorldsVault crystal morphology engine. Deterministic, dependency-free
 * procedural mineral geometry built from CONVEX SOLIDS BY PLANE CLIPPING:
 *
 *  - Quartz: an irregular hexagonal prism (six independently set face planes,
 *    so the cross-section is never a regular hexagon), terminated by six
 *    rhombohedral planes inclined at quartz's 51.8° r-face angle to the c-axis,
 *    alternating large (r) and small (z) faces around an off-axis apex. Optional
 *    fractured tops, chipped edges and narrow edge bevels that catch light.
 *  - Fractured masses: an irregular block clipped by slanted fracture planes,
 *    shoulder chips and a split top (geological outcrops and abyss blocks).
 *  - Colonies: one dominant crystal surrounded by subordinate shards and
 *    rubble, all leaning off the parent surface normal.
 *
 * Techniques adapted (original implementation, no code copied), see
 * docs/worldsvault/CRYSTALLINE_SOURCES.md:
 *  - plane-clipped convex solids, chips and bisector-plane bevels — Rock Lab
 *    (smithmw7/rock-lab, MIT, src/geometry.js clipSolid/rockFaces/bevelSolid);
 *  - jittered hex columns, off-axis apex, main/shard/rubble colony hierarchy
 *    and lean about the surface normal — Geometry Painter
 *    (achrefelouafi/GeometryPainterThreeJS, MIT, src/modes/crystals.ts).
 *
 * Every solid is flat-shaded (one normal per planar face) and emitted with
 * per-vertex crystal data the optical shader uses: the c-axis and radius, the
 * base point and length (for internal path length and absorption), the face
 * kind (prism / termination / fracture / chip) and the crystal's tint class.
 */

export type Vec = readonly [number, number, number];

interface Face {
  v: Vec[];
  n: Vec;
  /** 0 prism, 1 termination, 2 fracture, 3 chip/bevel, 4 base. */
  kind: number;
}

const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = (a: Vec): Vec => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

/** Deterministic PRNG (LCG); every generator call draws from it in a fixed order. */
export function forgeRng(seed: number): () => number {
  let s = (Math.floor(seed) >>> 0) || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// ── Convex solid by plane clipping ────────────────────────────────────────────

const EPS = 1e-7;

/** Keep the part of a convex solid where dot(n, p) <= d; cap the cut with a new face. */
function clip(faces: Face[], n: Vec, d: number, kind: number): Face[] {
  const out: Face[] = [];
  const cap: Vec[] = [];
  let cut = false;
  for (const f of faces) {
    const res: Vec[] = [];
    const k = f.v.length;
    for (let i = 0; i < k; i++) {
      const a = f.v[i];
      const b = f.v[(i + 1) % k];
      const da = dot(n, a) - d;
      const db = dot(n, b) - d;
      const ia = da <= EPS;
      const ib = db <= EPS;
      if (ia) res.push(a); else cut = true;
      if (ia !== ib) {
        const t = da / (da - db);
        const p: Vec = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
        res.push(p);
        cap.push(p);
      }
    }
    const v = dedupe(res);
    if (v.length >= 3) out.push({ v, n: f.n, kind: f.kind });
  }
  if (!cut) return faces;
  const capped = dedupe(cap);
  if (capped.length >= 3) out.push({ v: orderAround(capped, n), n, kind });
  return out;
}

function dedupe(points: Vec[]): Vec[] {
  const out: Vec[] = [];
  for (const p of points) {
    if (!out.some((q) => Math.abs(q[0] - p[0]) < 1e-6 && Math.abs(q[1] - p[1]) < 1e-6 && Math.abs(q[2] - p[2]) < 1e-6)) out.push(p);
  }
  return out;
}

/** Order coplanar points counter-clockwise seen from outside (looking along -n). */
function orderAround(points: Vec[], n: Vec): Vec[] {
  const c: [number, number, number] = [0, 0, 0];
  for (const p of points) { c[0] += p[0]; c[1] += p[1]; c[2] += p[2]; }
  c[0] /= points.length; c[1] /= points.length; c[2] /= points.length;
  const ref: Vec = Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const u = norm(cross(ref, n));
  const w = cross(n, u);
  return points
    .map((p) => { const d = sub(p, c); return { p, a: Math.atan2(dot(d, w), dot(d, u)) }; })
    .sort((x, y) => x.a - y.a)
    .map((e) => e.p);
}

function box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): Face[] {
  const P = (x: number, y: number, z: number): Vec => [x, y, z];
  return [
    { v: [P(x1, y0, z0), P(x1, y1, z0), P(x1, y1, z1), P(x1, y0, z1)], n: [1, 0, 0], kind: 0 },
    { v: [P(x0, y0, z1), P(x0, y1, z1), P(x0, y1, z0), P(x0, y0, z0)], n: [-1, 0, 0], kind: 0 },
    { v: [P(x0, y1, z0), P(x0, y1, z1), P(x1, y1, z1), P(x1, y1, z0)], n: [0, 1, 0], kind: 1 },
    { v: [P(x0, y0, z1), P(x0, y0, z0), P(x1, y0, z0), P(x1, y0, z1)], n: [0, -1, 0], kind: 4 },
    { v: [P(x0, y0, z1), P(x1, y0, z1), P(x1, y1, z1), P(x0, y1, z1)], n: [0, 0, 1], kind: 0 },
    { v: [P(x1, y0, z0), P(x0, y0, z0), P(x0, y1, z0), P(x1, y1, z0)], n: [0, 0, -1], kind: 0 },
  ];
}

function support(faces: Face[], n: Vec): number {
  let m = -Infinity;
  for (const f of faces) for (const p of f.v) m = Math.max(m, dot(n, p));
  return m;
}

/** Narrow bevels on sharp edges: each is a plane along the bisector of the two face normals. */
function bevel(faces: Face[], width: number, rng: () => number, maxEdges = 24): Face[] {
  if (width <= 0) return faces;
  const key = (p: Vec) => `${Math.round(p[0] * 1e4)},${Math.round(p[1] * 1e4)},${Math.round(p[2] * 1e4)}`;
  const edges = new Map<string, { a: Vec; b: Vec; f: Face[] }>();
  for (const f of faces) {
    for (let i = 0; i < f.v.length; i++) {
      const a = f.v[i];
      const b = f.v[(i + 1) % f.v.length];
      const ka = key(a);
      const kb = key(b);
      const k = ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
      const e = edges.get(k);
      if (e) e.f.push(f); else edges.set(k, { a, b, f: [f] });
    }
  }
  let out = faces;
  let count = 0;
  for (const e of edges.values()) {
    if (count >= maxEdges) break;
    if (e.f.length !== 2) continue;
    const [f0, f1] = e.f;
    if (f0.kind === 4 || f1.kind === 4) continue;
    const c = dot(f0.n, f1.n);
    if (c > 0.985 || c < -0.9) continue;
    const len = Math.hypot(...sub(e.a, e.b));
    if (len < width * 4) continue;
    const n = norm([f0.n[0] + f1.n[0], f0.n[1] + f1.n[1], f0.n[2] + f1.n[2]]);
    const w = width * (0.6 + rng() * 0.8) * Math.sqrt((1 - c) / 2);
    out = clip(out, n, dot(n, e.a) - w, 3);
    count++;
  }
  return out;
}

// ── Solids (local space: c-axis +Y, base at y = 0) ─────────────────────────────

/** Quartz r-face normals are inclined 51.8° to the c-axis (interfacial angle r∧m = 38.2°). */
const R_FACE = (51.8 * Math.PI) / 180;

export type Termination = 'point' | 'broken' | 'flat';

export interface QuartzOptions {
  readonly radius: number;
  readonly length: number;
  /** Fraction the prism narrows toward the termination (0 = none). */
  readonly taper?: number;
  readonly termination?: Termination;
  /** 0..1: how far the apex wanders off-axis. */
  readonly asymmetry?: number;
  readonly chips?: number;
  readonly bevel?: number;
  /** How deep the base is sunk below y = 0 (into the parent surface). */
  readonly sink?: number;
}

export interface Solid {
  readonly faces: Face[];
  /** Length along +Y from the base to the highest point. */
  readonly height: number;
  readonly radius: number;
}

export function quartzSolid(rng: () => number, o: QuartzOptions): Solid {
  const R = o.radius;
  const L = o.length;
  const sink = o.sink ?? R * 0.6;
  let faces = box(-R * 2.4, R * 2.4, -sink, L * 1.6 + R * 2, -R * 2.4, R * 2.4);
  // Six prism planes. Azimuths jitter a little; their distances jitter more,
  // so faces have unequal widths (Geometry Painter's jittered columns, but
  // with exact planes, the prism edges stay straight and every face is flat).
  const phase = rng() * Math.PI * 2;
  const taper = o.taper ?? 0.04;
  const az: number[] = [];
  for (let i = 0; i < 6; i++) {
    const a = phase + (i + (rng() - 0.5) * 0.22) * (Math.PI / 3);
    az.push(a);
    const lean = Math.atan(taper * R / Math.max(L, 1e-3) * 2.2);
    const n = norm([Math.cos(a) * Math.cos(lean), Math.sin(lean), Math.sin(a) * Math.cos(lean)]);
    faces = clip(faces, n, R * (0.78 + rng() * 0.42) * Math.cos(lean), 0);
  }
  const term = o.termination ?? 'point';
  const asym = o.asymmetry ?? 0.5;
  if (term === 'flat') {
    faces = clip(faces, [0, 1, 0], L, 2);
  } else {
    // Rhombohedral termination through an off-axis apex; r and z faces alternate.
    const apexX = (rng() - 0.5) * R * 0.9 * asym;
    const apexZ = (rng() - 0.5) * R * 0.9 * asym;
    const H = L;
    for (let i = 0; i < 6; i++) {
      const a = az[i];
      const n: Vec = [Math.cos(a) * Math.sin(R_FACE), Math.cos(R_FACE), Math.sin(a) * Math.sin(R_FACE)];
      // Pushing a plane outward shrinks its face: z faces sit out, r faces dominate.
      const zFace = i % 2 === 1;
      const push = zFace ? R * (0.1 + rng() * 0.3) : R * (rng() - 0.5) * 0.16 * asym;
      faces = clip(faces, n, dot(n, [apexX, H, apexZ]) + push, 1);
    }
    if (term === 'broken') {
      // A fresh fracture across the upper prism or the termination.
      const tilt = 0.25 + rng() * 0.6;
      const ta = rng() * Math.PI * 2;
      const n = norm([Math.cos(ta) * tilt, 1, Math.sin(ta) * tilt]);
      const at = L * (0.55 + rng() * 0.3);
      faces = clip(faces, n, dot(n, [0, at, 0]), 2);
    }
  }
  // Chips: small shoulder cuts across prism edges.
  const chips = o.chips ?? 0;
  for (let i = 0; i < chips; i++) {
    const a = az[Math.floor(rng() * 6)] + Math.PI / 6;
    const up = (rng() - 0.3) * 1.2;
    const n = norm([Math.cos(a), up, Math.sin(a)]);
    faces = clip(faces, n, support(faces, n) - R * (0.08 + rng() * 0.22), 3);
  }
  faces = bevel(faces, (o.bevel ?? 0) * R, rng);
  return { faces, height: support(faces, [0, 1, 0]), radius: R };
}

export interface MassOptions {
  readonly width: number;
  readonly height: number;
  readonly depth: number;
  /** 0..1 fracture roughness. */
  readonly rough?: number;
  readonly bevel?: number;
  readonly sink?: number;
}

/** An irregular fractured mineral block (Rock Lab-style fracture envelope). */
export function fracturedMass(rng: () => number, o: MassOptions): Solid {
  const W = o.width / 2;
  const D = o.depth / 2;
  const H = o.height;
  const rough = o.rough ?? 0.5;
  const sink = o.sink ?? 0.4;
  let faces = box(-W * 1.3, W * 1.3, -sink, H * 1.3, -D * 1.3, D * 1.3);
  const ring = 5 + Math.floor(rng() * 3);
  const phase = rng() * Math.PI * 2;
  for (let i = 0; i < ring; i++) {
    const a = phase + (i / ring) * Math.PI * 2 + (rng() - 0.5) * (0.35 + rough * 0.3);
    const slope = (rng() - 0.45) * (0.7 + rough * 0.6);
    const n = norm([Math.cos(a), slope, Math.sin(a)]);
    const ext = Math.abs(Math.cos(a)) * W + Math.abs(Math.sin(a)) * D;
    faces = clip(faces, n, ext * (0.78 + rng() * 0.3), 0);
  }
  // Split top: one or two steep planes, so the crown reads as a cleaved break.
  const tops = 1 + Math.floor(rng() * 2);
  for (let i = 0; i < tops; i++) {
    const ta = rng() * Math.PI * 2;
    const s = 0.2 + rng() * (0.7 + rough * 0.5);
    const n = norm([Math.cos(ta) * s, 1, Math.sin(ta) * s]);
    faces = clip(faces, n, H * (0.75 + rng() * 0.25), 2);
  }
  const shoulders = 3 + Math.floor(rng() * 4);
  for (let i = 0; i < shoulders; i++) {
    const a = phase + rng() * Math.PI * 2;
    const n = norm([Math.cos(a), 0.6 + rng() * 0.7, Math.sin(a)]);
    faces = clip(faces, n, support(faces, n) - Math.min(W, D) * (0.12 + rng() * 0.25), 3);
  }
  faces = bevel(faces, (o.bevel ?? 0) * Math.min(W, D), rng, 16);
  return { faces, height: support(faces, [0, 1, 0]), radius: Math.max(W, D) };
}

// ── Emission ──────────────────────────────────────────────────────────────────

/** Body tint classes (the shader maps them through the profile's palette). */
export const TINT = { sapphire: 0, smoky: 1, clear: 2, obsidian: 3, violet: 4 } as const;
export type TintClass = (typeof TINT)[keyof typeof TINT];

export interface Placement {
  readonly origin: Vec;
  /** Unit c-axis (growth direction). */
  readonly axis: Vec;
  /** Rotation about the axis, radians. */
  readonly spin: number;
  readonly tint: TintClass;
  /** Internal light, 0..1. */
  readonly glow: number;
  /** Optional coupling to an Azure current (see vaultShaders currentAt). */
  readonly flow?: Flow;
}

/**
 * A crystal's coupling to an Azure current: the current id, its coordinate at
 * the crystal's root, how the coordinate advances per metre up the c-axis
 * (positive: energy rises from root to tip; negative: it descends), and the
 * coupling weight (0 = uncoupled).
 */
export interface Flow {
  readonly id: number;
  readonly x0: number;
  readonly rise: number;
  readonly weight: number;
}

/**
 * Accumulates flat-shaded crystal solids into one indexed BufferGeometry with
 * the optical attributes the crystal shader reads.
 */
export class CrystalSoup {
  readonly positions: number[] = [];
  readonly normals: number[] = [];
  readonly axes: number[] = [];
  readonly origins: number[] = [];
  readonly metas: number[] = [];
  readonly flows: number[] = [];
  readonly indices: number[] = [];
  crystals = 0;

  get vertices(): number {
    return this.positions.length / 3;
  }

  get triangles(): number {
    return this.indices.length / 3;
  }

  /**
   * Emit a solid. `test` may reject the placed solid (returns false) before
   * anything is written, e.g. when any vertex would enter a walkable volume.
   */
  add(solid: Solid, at: Placement, test?: (x: number, y: number, z: number) => boolean): boolean {
    const Y = norm(at.axis);
    const ref: Vec = Math.abs(Y[1]) < 0.95 ? [0, 1, 0] : [1, 0, 0];
    const X0 = norm(cross(ref, Y));
    const Z0 = cross(Y, X0);
    const cs = Math.cos(at.spin);
    const sn = Math.sin(at.spin);
    const X: Vec = [X0[0] * cs + Z0[0] * sn, X0[1] * cs + Z0[1] * sn, X0[2] * cs + Z0[2] * sn];
    const Z = cross(X, Y);
    const o = at.origin;
    const tx = (p: Vec): Vec => [
      o[0] + X[0] * p[0] + Y[0] * p[1] + Z[0] * p[2],
      o[1] + X[1] * p[0] + Y[1] * p[1] + Z[1] * p[2],
      o[2] + X[2] * p[0] + Y[2] * p[1] + Z[2] * p[2],
    ];
    if (test) {
      for (const f of solid.faces) for (const p of f.v) { const q = tx(p); if (!test(q[0], q[1], q[2])) return false; }
      for (const s of [0.25, 0.5, 0.75]) {
        const m = solid.height * s;
        if (!test(o[0] + Y[0] * m, o[1] + Y[1] * m, o[2] + Y[2] * m)) return false;
      }
    }
    const seed = (this.crystals * 0.618034) % 1;
    for (const f of solid.faces) {
      if (f.v.length < 3) continue;
      const n = norm([
        X[0] * f.n[0] + Y[0] * f.n[1] + Z[0] * f.n[2],
        X[1] * f.n[0] + Y[1] * f.n[1] + Z[1] * f.n[2],
        X[2] * f.n[0] + Y[2] * f.n[1] + Z[2] * f.n[2],
      ]);
      const base = this.vertices;
      const pts = f.v.map(tx);
      for (const q of pts) {
        this.positions.push(q[0], q[1], q[2]);
        this.normals.push(n[0], n[1], n[2]);
        this.axes.push(Y[0], Y[1], Y[2], solid.radius);
        this.origins.push(o[0], o[1], o[2], solid.height);
        this.metas.push(f.kind + at.tint * 8, seed, at.glow, 0);
        this.flows.push(at.flow?.id ?? 0, at.flow?.x0 ?? 0, at.flow?.rise ?? 0, at.flow?.weight ?? 0);
      }
      // Fan; keep the winding consistent with the face normal (outward).
      const c = cross(sub(pts[1], pts[0]), sub(pts[2], pts[0]));
      const flip = dot(c, n) < 0;
      for (let i = 1; i < pts.length - 1; i++) {
        if (flip) this.indices.push(base, base + i + 1, base + i);
        else this.indices.push(base, base + i, base + i + 1);
      }
    }
    this.crystals++;
    return true;
  }

  /**
   * A single planar crystalline face (e.g. a facet's polished margin), facing
   * the origin of its coordinate space (the Geode centre, where viewers stand).
   * `axis` and `centre` give the optical shader its body frame.
   */
  polygon(points: readonly Vec[], centre: readonly number[], axis: readonly number[], tint: TintClass, glow: number, flow?: Flow): void {
    if (points.length < 3) return;
    let n = norm(cross(sub(points[1], points[0]), sub(points[2], points[0])));
    const c = points.reduce((a, p) => [a[0] + p[0] / points.length, a[1] + p[1] / points.length, a[2] + p[2] / points.length] as Vec, [0, 0, 0] as Vec);
    if (dot(n, c) > 0) n = [-n[0], -n[1], -n[2]];
    const base = this.vertices;
    const ax = norm([axis[0], axis[1], axis[2]]);
    for (const q of points) {
      this.positions.push(q[0], q[1], q[2]);
      this.normals.push(n[0], n[1], n[2]);
      this.axes.push(ax[0], ax[1], ax[2], 3);
      this.origins.push(centre[0], centre[1], centre[2], 3);
      this.metas.push(0 + tint * 8, (this.crystals * 0.618034) % 1, glow, 0);
      this.flows.push(flow?.id ?? 0, flow?.x0 ?? 0, flow?.rise ?? 0, flow?.weight ?? 0);
    }
    const cr = cross(sub(points[1], points[0]), sub(points[2], points[0]));
    const flip = dot(cr, n) < 0;
    for (let i = 1; i < points.length - 1; i++) {
      if (flip) this.indices.push(base, base + i + 1, base + i);
      else this.indices.push(base, base + i, base + i + 1);
    }
  }

  build(scope: ResourceScope): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3));
    g.setAttribute('aAxis', new THREE.Float32BufferAttribute(this.axes, 4));
    g.setAttribute('aOrigin', new THREE.Float32BufferAttribute(this.origins, 4));
    g.setAttribute('aMeta', new THREE.Float32BufferAttribute(this.metas, 4));
    g.setAttribute('aFlow', new THREE.Float32BufferAttribute(this.flows, 4));
    g.setIndex(this.vertices > 65535 ? new THREE.Uint32BufferAttribute(this.indices, 1) : new THREE.Uint16BufferAttribute(this.indices, 1));
    g.computeBoundingSphere();
    g.computeBoundingBox();
    return scope.track(g);
  }
}

// ── Colonies ──────────────────────────────────────────────────────────────────

export interface ColonyOptions {
  /** Length of the dominant crystal. */
  readonly size: number;
  /** Subordinate crystals. */
  readonly shards: number;
  readonly rubble: number;
  /** Footprint radius as a multiple of size. */
  readonly spread: number;
  /** 0..1 lean away from the surface normal. */
  readonly tilt: number;
  /** Length / radius ratio of the dominant crystal. */
  readonly slender: number;
  readonly tint: (rng: () => number) => TintClass;
  readonly glow: number;
  readonly bevel?: number;
  /** Probability that a crystal is broken (fractured top) rather than terminated. */
  readonly broken?: number;
  /** Optional preferred lean direction (unit, in the tangent plane), e.g. along a vein. */
  readonly leanToward?: Vec;
  /** How far bases sink into the parent surface, in crystal radii (default 0.8; hanging colonies use ~0). */
  readonly sink?: number;
  /** Coupling to an Azure current at the colony anchor (x0 is the current coordinate there). */
  readonly flow?: Flow;
  /** Receives the tip of each emitted main crystal (spark sources). */
  readonly tips?: (tip: Vec, axis: Vec) => void;
}

/**
 * Grow a colony on a surface point. Returns the number of crystals emitted
 * (rejected crystals, e.g. those entering a walkable volume, are skipped).
 */
export function growColony(
  soup: CrystalSoup, rng: () => number, anchor: Vec, normal: Vec, o: ColonyOptions,
  test?: (x: number, y: number, z: number) => boolean,
): number {
  const n = norm(normal);
  const ref: Vec = Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const t1 = norm(cross(ref, n));
  const t2 = cross(n, t1);
  const foot = o.size * o.spread;
  let emitted = 0;
  const one = (offFrac: number, heightMul: number, tiltMul: number, kind: 'main' | 'shard' | 'rubble') => {
    const oa = rng() * Math.PI * 2;
    const r = offFrac * foot;
    const len = o.size * heightMul;
    const slender = kind === 'rubble' ? 1.6 + rng() * 1.2 : o.slender * (0.75 + rng() * 0.5);
    const radius = len / slender;
    // Lean: tipped off the normal around a stable azimuth (outward from the
    // cluster centre for shards, so the colony fans open like a real druse).
    let la = rng() * Math.PI * 2;
    if (kind !== 'main') la = oa + (rng() - 0.5) * 1.2;
    const lean = o.tilt * tiltMul * (0.25 + rng() * 0.75) * 0.95;
    let dir: Vec = [
      n[0] * Math.cos(lean) + (t1[0] * Math.cos(la) + t2[0] * Math.sin(la)) * Math.sin(lean),
      n[1] * Math.cos(lean) + (t1[1] * Math.cos(la) + t2[1] * Math.sin(la)) * Math.sin(lean),
      n[2] * Math.cos(lean) + (t1[2] * Math.cos(la) + t2[2] * Math.sin(la)) * Math.sin(lean),
    ];
    if (o.leanToward) {
      const k = 0.55;
      dir = norm([dir[0] + o.leanToward[0] * k, dir[1] + o.leanToward[1] * k, dir[2] + o.leanToward[2] * k]);
    }
    const sinkR = o.sink ?? 0.8;
    const bury = radius * Math.min(0.35, sinkR);
    const origin: Vec = [
      anchor[0] + (t1[0] * Math.cos(oa) + t2[0] * Math.sin(oa)) * r - n[0] * bury,
      anchor[1] + (t1[1] * Math.cos(oa) + t2[1] * Math.sin(oa)) * r - n[1] * bury,
      anchor[2] + (t1[2] * Math.cos(oa) + t2[2] * Math.sin(oa)) * r - n[2] * bury,
    ];
    const termination: Termination = kind === 'rubble' ? (rng() < 0.6 ? 'broken' : 'point') : rng() < (o.broken ?? 0.12) ? 'broken' : 'point';
    const solid = quartzSolid(rng, {
      radius, length: len, taper: 0.02 + rng() * 0.08, termination, asymmetry: 0.3 + rng() * 0.7,
      chips: kind === 'main' ? 1 + Math.floor(rng() * 3) : rng() < 0.4 ? 1 : 0,
      bevel: kind === 'main' ? (o.bevel ?? 0) : 0,
      sink: Math.max(radius * sinkR, 0.02),
    });
    const flow = o.flow ? { ...o.flow, weight: o.flow.weight * (kind === 'main' ? 1 : kind === 'shard' ? 0.75 : 0.4) } : undefined;
    if (soup.add(solid, { origin, axis: dir, spin: rng() * Math.PI * 2, tint: o.tint(rng), glow: o.glow * (kind === 'main' ? 1 : 0.55 + rng() * 0.4), flow }, test)) {
      emitted++;
      if (kind === 'main' && o.tips) o.tips([origin[0] + dir[0] * solid.height, origin[1] + dir[1] * solid.height, origin[2] + dir[2] * solid.height], dir);
    }
  };
  one(rng() * 0.12, 1, 0.5, 'main');
  for (let i = 0; i < o.shards; i++) one(0.2 + rng() * 0.8, 0.3 + rng() * 0.45, 1, 'shard');
  for (let i = 0; i < o.rubble; i++) one(0.55 + rng() * 0.75, 0.08 + rng() * 0.12, 1.4, 'rubble');
  return emitted;
}
