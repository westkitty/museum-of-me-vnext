import type { Vec3 } from './layout';

/**
 * Simplified static collision. Plan §21: a capsule player against simplified
 * static geometry, with ramps under visible stairs. No physics engine.
 *
 * Three primitive kinds:
 *   - Wall:  axis-aligned box, blocks horizontally
 *   - Floor: horizontal rectangle at a height, supports from above
 *   - Ramp:  rectangle whose height varies linearly along one horizontal axis
 *
 * Everything is bucketed into a uniform XZ grid so a query touches only the
 * handful of primitives near the player rather than the whole museum.
 */

export interface Wall {
  readonly kind: 'wall';
  readonly minX: number; readonly maxX: number;
  readonly minY: number; readonly maxY: number;
  readonly minZ: number; readonly maxZ: number;
  /** Exact rotated authored partition segment, broad-phase remains min/max. */
  readonly oriented?: {
    readonly centerX: number; readonly centerZ: number;
    readonly halfX: number; readonly halfZ: number;
    readonly yaw: number;
  };
}

export interface Floor {
  readonly kind: 'floor';
  readonly minX: number; readonly maxX: number;
  readonly minZ: number; readonly maxZ: number;
  readonly y: number;
  /** Optional exact land mask for a large, irregular support area.
   * The same grid remains authoritative for lookup; the mask is tested only
   * after the broad-phase rectangle has matched. */
  readonly contains?: (x: number, z: number) => boolean;
}

export interface Ramp {
  readonly kind: 'ramp';
  readonly minX: number; readonly maxX: number;
  readonly minZ: number; readonly maxZ: number;
  /** Which horizontal axis the height varies along. */
  readonly axis: 'x' | 'z';
  /** Height at the axis minimum and maximum. */
  readonly yAtMin: number;
  readonly yAtMax: number;
  /**
   * Exact rotated ramp: a rectangle whose height rises along its local x, from
   * `yAtMin` at local −halfX to `yAtMax` at +halfX (same yaw convention as
   * oriented walls). The min/max box stays the broad phase. Used for the
   * curved grand stairs, whose diagonal chords an axis-aligned ramp could only
   * follow along their centreline.
   */
  readonly oriented?: {
    readonly centerX: number; readonly centerZ: number;
    readonly halfX: number; readonly halfZ: number;
    readonly yaw: number;
  };
}

export type Collider = Wall | Floor | Ramp;
export type ColliderSnapshot =
  | (Wall & { readonly id: string; readonly ownership: 'static' | 'dynamic' })
  | (Omit<Floor, 'contains'> & { readonly id: string; readonly ownership: 'static' | 'dynamic'; readonly hasMask: boolean })
  | (Ramp & { readonly id: string; readonly ownership: 'static' | 'dynamic' });

function snapshotCollider(id: string, ownership: 'static' | 'dynamic', collider: Collider): ColliderSnapshot {
  if (collider.kind === 'floor') {
    return { id, ownership, kind: 'floor', minX: collider.minX, maxX: collider.maxX,
      minZ: collider.minZ, maxZ: collider.maxZ, y: collider.y, hasMask: Boolean(collider.contains) };
  }
  if (collider.kind === 'wall') return { ...collider, id, ownership,
    ...(collider.oriented ? { oriented: { ...collider.oriented } } : {}) };
  return { ...collider, id, ownership,
    ...(collider.oriented ? { oriented: { ...collider.oriented } } : {}) };
}

const CELL = 12;

/** Spatial index for mutable authored colliders, independent of visual residency. */
class DynamicColliderIndex<T extends Wall | Floor> {
  private readonly entries = new Map<string, { collider: T; cells: string[]; order: number }>();
  private readonly cells = new Map<string, Set<string>>();
  private readonly candidateIds = new Set<string>();
  private readonly candidates: { collider: T; cells: string[]; order: number }[] = [];
  private nextOrder = 0;

  get size(): number { return this.entries.size; }

  snapshot(): readonly { id: string; collider: T }[] {
    return [...this.entries].map(([id, entry]) => ({ id, collider: entry.collider }))
      .sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  }

  set(id: string, collider: T | null): void {
    if (collider) {
      if (![collider.minX, collider.maxX, collider.minZ, collider.maxZ].every(Number.isFinite)
        || collider.minX > collider.maxX || collider.minZ > collider.maxZ) {
        throw new Error('Dynamic collider has invalid bounds');
      }
      if (collider.kind === 'wall' && (!Number.isFinite(collider.minY) || !Number.isFinite(collider.maxY) || collider.minY > collider.maxY)) {
        throw new Error('Dynamic wall collider has invalid Y bounds');
      }
      if (collider.kind === 'floor' && !Number.isFinite(collider.y)) {
        throw new Error('Dynamic floor collider has invalid Y');
      }
      if (collider.kind === 'wall' && collider.oriented) {
        const o = collider.oriented;
        if (![o.centerX, o.centerZ, o.halfX, o.halfZ, o.yaw].every(Number.isFinite) || o.halfX <= 0 || o.halfZ <= 0) {
          throw new Error('Dynamic oriented wall collider has invalid dimensions');
        }
      }
    }
    const previous = this.entries.get(id);
    if (previous) {
      for (const cell of previous.cells) {
        const bucket = this.cells.get(cell)!;
        bucket.delete(id);
        if (!bucket.size) this.cells.delete(cell);
      }
      this.entries.delete(id);
    }
    if (!collider) return;
    const cells: string[] = [];
    for (let x = Math.floor(collider.minX / CELL); x <= Math.floor(collider.maxX / CELL); x++) {
      for (let z = Math.floor(collider.minZ / CELL); z <= Math.floor(collider.maxZ / CELL); z++) {
        const key = `${x},${z}`;
        let bucket = this.cells.get(key);
        if (!bucket) this.cells.set(key, (bucket = new Set()));
        bucket.add(id);
        cells.push(key);
      }
    }
    this.entries.set(id, { collider, cells, order: previous?.order ?? this.nextOrder++ });
  }

  appendNearby(out: Collider[], x: number, z: number, radius: number): void {
    const ids = this.candidateIds;
    ids.clear();
    for (let cx = Math.floor((x - radius) / CELL); cx <= Math.floor((x + radius) / CELL); cx++) {
      for (let cz = Math.floor((z - radius) / CELL); cz <= Math.floor((z + radius) / CELL); cz++) {
        const bucket = this.cells.get(`${cx},${cz}`);
        if (bucket) for (const id of bucket) ids.add(id);
      }
    }
    const candidates = this.candidates;
    candidates.length = 0;
    for (const id of ids) candidates.push(this.entries.get(id)!);
    candidates.sort((a, b) => a.order - b.order);
    for (const { collider } of candidates) {
      if (collider.minX <= x + radius && collider.maxX >= x - radius
        && collider.minZ <= z + radius && collider.maxZ >= z - radius) out.push(collider);
    }
  }

  clear(): void {
    this.entries.clear(); this.cells.clear(); this.candidateIds.clear();
    this.candidates.length = 0; this.nextOrder = 0;
  }
}

export class CollisionWorld {
  private readonly colliders: Collider[] = [];
  /** Small authored objects are dynamic, so edits never mutate static architecture. */
  private readonly dynamicWalls = new DynamicColliderIndex<Wall>();
  /** Authored floors support walking without changing static museum floors. */
  private readonly dynamicFloors = new DynamicColliderIndex<Floor>();
  private readonly grid = new Map<string, number[]>();
  private readonly nearby: Collider[] = [];
  private seen = new Uint32Array(1024);
  private visitStamp = 0;
  /**
   * Optional attached collision world, consulted after this one's own
   * primitives. A lazily built context (the WorldsVault graybox) owns its
   * colliders here and attaches/detaches them in one assignment, so ownership
   * changes atomically and detaching removes every one of them at once.
   */
  private overlay: CollisionWorld | null = null;
  private overlayOwner: symbol | null = null;

  /** Attach an overlay. Refused (false) while another owner holds the slot. */
  attachOverlay(owner: symbol, world: CollisionWorld): boolean {
    if (this.overlayOwner && this.overlayOwner !== owner) return false;
    if (world === this) return false;
    this.overlay = world;
    this.overlayOwner = owner;
    return true;
  }

  /** Detach only if `owner` holds the slot. */
  detachOverlay(owner: symbol): boolean {
    if (this.overlayOwner !== owner) return false;
    this.overlay = null;
    this.overlayOwner = null;
    return true;
  }

  get hasOverlay(): boolean {
    return this.overlay !== null;
  }

  static key(x: number, z: number): string {
    return `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;
  }

  get size(): number {
    return this.colliders.length + this.dynamicWalls.size + this.dynamicFloors.size;
  }

  /** Own primitives only (never the overlay's); `size` keeps that meaning too. */
  get ownSize(): number {
    return this.size;
  }

  get overlaySize(): number {
    return this.overlay?.ownSize ?? 0;
  }

  /** Detached diagnostic snapshot. Static ordinals are local to this built world. */
  snapshot(): readonly ColliderSnapshot[] {
    return [
      ...this.colliders.map((collider, index) => snapshotCollider(`static:${index}`, 'static', collider)),
      ...this.dynamicWalls.snapshot().map(({ id, collider }) => snapshotCollider(`wall:${id}`, 'dynamic', collider)),
      ...this.dynamicFloors.snapshot().map(({ id, collider }) => snapshotCollider(`floor:${id}`, 'dynamic', collider)),
    ];
  }

  setDynamicWall(id: string, wall: Wall | null): void {
    this.dynamicWalls.set(id, wall);
  }

  setDynamicFloor(id: string, floor: Floor | null): void {
    this.dynamicFloors.set(id, floor);
  }

  add(c: Collider): void {
    if (![c.minX, c.maxX, c.minZ, c.maxZ].every(Number.isFinite) || c.minX > c.maxX || c.minZ > c.maxZ) {
      throw new Error('Collider has invalid XZ bounds');
    }
    const index = this.colliders.length;
    this.colliders.push(c);
    for (let x = Math.floor(c.minX / CELL); x <= Math.floor(c.maxX / CELL); x++) {
      for (let z = Math.floor(c.minZ / CELL); z <= Math.floor(c.maxZ / CELL); z++) {
        const k = `${x},${z}`;
        let bucket = this.grid.get(k);
        if (!bucket) this.grid.set(k, (bucket = []));
        bucket.push(index);
      }
    }
  }

  addBox(center: Vec3, half: Vec3): void {
    this.add({
      kind: 'wall',
      minX: center[0] - half[0], maxX: center[0] + half[0],
      minY: center[1] - half[1], maxY: center[1] + half[1],
      minZ: center[2] - half[2], maxZ: center[2] + half[2],
    });
  }

  addFloor(minX: number, maxX: number, minZ: number, maxZ: number, y: number): void {
    this.add({ kind: 'floor', minX, maxX, minZ, maxZ, y });
  }

  /** Exact support for a polygonal region without a pile of tiny AABBs.
   * This supplements conservative tiles only where visible land needs it.
   * No support is granted if the predicate rejects the query coordinate. */
  addMaskedFloor(
    minX: number, maxX: number, minZ: number, maxZ: number, y: number,
    contains: (x: number, z: number) => boolean,
  ): void {
    this.add({ kind: 'floor', minX, maxX, minZ, maxZ, y, contains });
  }

  clear(): void {
    this.colliders.length = 0;
    this.dynamicWalls.clear();
    this.dynamicFloors.clear();
    this.grid.clear();
    this.nearby.length = 0;
    this.seen.fill(0);
    this.visitStamp = 0;
  }

  /** Colliders whose cells overlap the square of `radius` around (x, z). */
  private near(x: number, z: number, radius: number): Collider[] {
    // Every caller consumes this synchronously; none nests another near() call.
    const out = this.nearby;
    out.length = 0;
    if (!Number.isFinite(x) || !Number.isFinite(z) || !Number.isFinite(radius) || radius < 0) return out;
    if (this.seen.length < this.colliders.length) {
      const grown = new Uint32Array(Math.max(this.colliders.length, this.seen.length * 2));
      grown.set(this.seen);
      this.seen = grown;
    }
    this.visitStamp = (this.visitStamp + 1) >>> 0;
    if (this.visitStamp === 0) {
      this.seen.fill(0);
      this.visitStamp = 1;
    }
    for (let cx = Math.floor((x - radius) / CELL); cx <= Math.floor((x + radius) / CELL); cx++) {
      for (let cz = Math.floor((z - radius) / CELL); cz <= Math.floor((z + radius) / CELL); cz++) {
        const bucket = this.grid.get(`${cx},${cz}`);
        if (!bucket) continue;
        for (const i of bucket) {
          if (this.seen[i] === this.visitStamp) continue;
          this.seen[i] = this.visitStamp;
          out.push(this.colliders[i]);
        }
      }
    }
    this.dynamicWalls.appendNearby(out, x, z, radius);
    this.dynamicFloors.appendNearby(out, x, z, radius);
    this.overlay?.appendOwnNearby(out, x, z, radius);
    return out;
  }

  /** Append this world's own static/dynamic primitives near (x, z) to `out`. */
  private appendOwnNearby(out: Collider[], x: number, z: number, radius: number): void {
    const own = this.near(x, z, radius);
    for (let i = 0; i < own.length; i++) out.push(own[i]);
  }

  /**
   * Highest supporting surface at (x, z) that is at or below `maxY`,
   * allowing a step-up of `stepUp` metres above the current feet height.
   * Returns null where the visitor would be standing over nothing.
   */
  supportHeight(x: number, z: number, feetY: number, stepUp = 0.55): number | null {
    let best: number | null = null;
    const ceiling = feetY + stepUp;
    for (const c of this.near(x, z, 0.6)) {
      if (c.kind === 'wall') continue;
      if (x < c.minX || x > c.maxX || z < c.minZ || z > c.maxZ) continue;
      if (c.kind === 'floor' && c.contains && !c.contains(x, z)) continue;
      if (c.kind === 'ramp' && c.oriented && orientedRampT(c, x, z) === null) continue;
      const y = c.kind === 'floor' ? c.y : rampHeight(c, x, z);
      if (!Number.isFinite(y) || y > ceiling) continue;
      if (best === null || y > best) best = y;
    }
    return best;
  }

  /**
   * Push a vertical capsule out of any wall it overlaps. Resolves along the
   * shallowest axis, iterating so corners settle.
   */
  resolveHorizontal(
    pos: { x: number; y: number; z: number },
    radius: number,
    height: number,
    iterations = 4,
  ): boolean {
    let touched = false;
    const top = () => pos.y + height;
    for (let iter = 0; iter < iterations; iter++) {
      let moved = false;
      for (const c of this.near(pos.x, pos.z, radius + 1)) {
        if (c.kind !== 'wall') continue;
        if (top() <= c.minY || pos.y >= c.maxY) continue;
        if (c.oriented) {
          const wall = c.oriented;
          const cos = Math.cos(wall.yaw), sin = Math.sin(wall.yaw);
          const dx = pos.x - wall.centerX, dz = pos.z - wall.centerZ;
          const localX = cos * dx - sin * dz;
          const localZ = sin * dx + cos * dz;
          const closestX = Math.max(-wall.halfX, Math.min(localX, wall.halfX));
          const closestZ = Math.max(-wall.halfZ, Math.min(localZ, wall.halfZ));
          const awayX = localX - closestX, awayZ = localZ - closestZ;
          const sq = awayX * awayX + awayZ * awayZ;
          if (sq > radius * radius) continue;
          let pushX = 0, pushZ = 0;
          if (sq > 1e-8) {
            const distance = Math.sqrt(sq);
            pushX = awayX * (radius - distance) / distance;
            pushZ = awayZ * (radius - distance) / distance;
          } else {
            const left = localX + wall.halfX + radius;
            const right = wall.halfX - localX + radius;
            const near = localZ + wall.halfZ + radius;
            const far = wall.halfZ - localZ + radius;
            const shallow = Math.min(left, right, near, far);
            if (shallow === left) pushX = -left;
            else if (shallow === right) pushX = right;
            else if (shallow === near) pushZ = -near;
            else pushZ = far;
          }
          if (Math.abs(pushX) < 1e-8 && Math.abs(pushZ) < 1e-8) continue;
          pos.x += cos * pushX + sin * pushZ;
          pos.z += -sin * pushX + cos * pushZ;
          moved = true;
          touched = true;
          continue;
        }

        const cx = Math.max(c.minX, Math.min(pos.x, c.maxX));
        const cz = Math.max(c.minZ, Math.min(pos.z, c.maxZ));
        const dx = pos.x - cx;
        const dz = pos.z - cz;
        const distSq = dx * dx + dz * dz;

        if (distSq > radius * radius) continue;

        if (distSq > 1e-8) {
          const dist = Math.sqrt(distSq);
          const push = radius - dist;
          pos.x += (dx / dist) * push;
          pos.z += (dz / dist) * push;
        } else {
          // Centre is inside the box: escape along the shallowest face.
          const toMinX = pos.x - c.minX + radius;
          const toMaxX = c.maxX - pos.x + radius;
          const toMinZ = pos.z - c.minZ + radius;
          const toMaxZ = c.maxZ - pos.z + radius;
          const m = Math.min(toMinX, toMaxX, toMinZ, toMaxZ);
          if (m === toMinX) pos.x = c.minX - radius;
          else if (m === toMaxX) pos.x = c.maxX + radius;
          else if (m === toMinZ) pos.z = c.minZ - radius;
          else pos.z = c.maxZ + radius;
        }
        moved = true;
        touched = true;
      }
      if (!moved) break;
    }
    return touched;
  }

  /**
   * Walkable surfaces (floors and ramps, honouring masks) at (x, z) whose top
   * lies within (minY, maxY]. A floor collider only records its top face; for
   * free flight the slab beneath that face is solid too (FLIGHT_SLAB_DEPTH),
   * so a flying visitor can neither rise through a slab nor slide into its
   * edge. Returns the lowest such surface, or null.
   */
  walkableSurfaceBetween(x: number, z: number, minY: number, maxY: number): number | null {
    let best: number | null = null;
    for (const c of this.near(x, z, 0.6)) {
      if (c.kind === 'wall') continue;
      if (x < c.minX || x > c.maxX || z < c.minZ || z > c.maxZ) continue;
      if (c.kind === 'floor' && c.contains && !c.contains(x, z)) continue;
      if (c.kind === 'ramp' && c.oriented && orientedRampT(c, x, z) === null) continue;
      const y = c.kind === 'floor' ? c.y : rampHeight(c, x, z);
      if (!Number.isFinite(y) || y <= minY || y > maxY) continue;
      if (best === null || y < best) best = y;
    }
    return best;
  }

  /** Lowest ceiling above the visitor's head at (x, z), or Infinity. */
  ceilingHeight(x: number, z: number, headY: number): number {
    let best = Infinity;
    for (const c of this.near(x, z, 0.6)) {
      if (c.kind !== 'wall') continue;
      if (x < c.minX || x > c.maxX || z < c.minZ || z > c.maxZ) continue;
      if (c.oriented) {
        const w = c.oriented;
        const cos = Math.cos(w.yaw), sin = Math.sin(w.yaw);
        const dx = x - w.centerX, dz = z - w.centerZ;
        if (Math.abs(cos * dx - sin * dz) > w.halfX
          || Math.abs(sin * dx + cos * dz) > w.halfZ) continue;
      }
      if (c.minY >= headY && c.minY < best) best = c.minY;
    }
    return best;
  }
}

/** Position (0–1) along an oriented ramp's rise, or null outside its rectangle. */
function orientedRampT(r: Ramp, x: number, z: number): number | null {
  const o = r.oriented!;
  if (!Number.isFinite(o.halfX) || o.halfX <= 0 || !Number.isFinite(o.halfZ) || o.halfZ <= 0) return null;
  const cos = Math.cos(o.yaw), sin = Math.sin(o.yaw);
  const dx = x - o.centerX, dz = z - o.centerZ;
  const localX = cos * dx - sin * dz;
  const localZ = sin * dx + cos * dz;
  if (Math.abs(localX) > o.halfX || Math.abs(localZ) > o.halfZ) return null;
  return (localX + o.halfX) / (2 * o.halfX);
}

export function rampHeight(r: Ramp, x: number, z: number): number {
  if (r.oriented) {
    const along = orientedRampT(r, x, z) ?? 0;
    return r.yAtMin + (r.yAtMax - r.yAtMin) * along;
  }
  const t =
    r.axis === 'x'
      ? (x - r.minX) / Math.max(1e-6, r.maxX - r.minX)
      : (z - r.minZ) / Math.max(1e-6, r.maxZ - r.minZ);
  const clamped = Math.max(0, Math.min(1, t));
  return r.yAtMin + (r.yAtMax - r.yAtMin) * clamped;
}
