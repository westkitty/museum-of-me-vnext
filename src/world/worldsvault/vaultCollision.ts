import { CollisionWorld, type Ramp, type Wall } from '../CollisionWorld';
import {
  FRAME_A_TUNNEL_END_S, FRAME_B_TUNNEL_START_S, WORLDSVAULT_ROUTE, WORLDSVAULT_SPEC, sampleAt,
  type RouteSample, type V3,
} from './routeSpec';

/**
 * WorldsVault collision, derived from the spatial specification only.
 *
 * Built into its own CollisionWorld and attached to the interior's collision as
 * an overlay (CollisionWorld.attachOverlay), so the whole set is owned, added
 * and removed atomically by the WorldsVault context.
 *
 *   - walkway: oriented ramps chunked along the curved centreline, overlapped
 *     so the outside of every bend has continuous support;
 *   - tunnel side walls and a ceiling (a flying visitor cannot leave the tunnel);
 *   - causeway and platform: masked floors with a parapet and an invisible
 *     safety wall 4.5 m tall (no jump or double jump clears it);
 *   - the activation plinth: a solid block.
 */

const WALL_THICKNESS = 0.6;
/** Tunnel side walls and ceiling begin inside the Rotunda wall's thickness, never in the Rotunda itself. */
const TUNNEL_WALLS_FROM_S = 2.0;

export interface VaultRecoveryAnchor {
  readonly id: string;
  readonly position: V3;
  readonly yaw: number;
  readonly frame: 'A' | 'B';
}

export interface VaultCollisionBuild {
  readonly world: CollisionWorld;
  readonly anchors: readonly VaultRecoveryAnchor[];
  readonly counts: { readonly ramps: number; readonly walls: number; readonly floors: number };
  /** Walkway height of the causeway/platform in world (frame B) coordinates. */
  readonly vaultFloorY: number;
  /** Plinth centre in world coordinates. */
  readonly plinth: V3;
}

/** Yaw for an oriented collider whose local +x runs along (dirX, dirZ). */
function yawAlong(dirX: number, dirZ: number): number {
  return Math.atan2(-dirZ, dirX);
}

function orientedBroad(cx: number, cz: number, halfX: number, halfZ: number, dirX: number, dirZ: number) {
  const bx = Math.abs(dirX) * halfX + Math.abs(dirZ) * halfZ;
  const bz = Math.abs(dirZ) * halfX + Math.abs(dirX) * halfZ;
  return { minX: cx - bx, maxX: cx + bx, minZ: cz - bz, maxZ: cz + bz };
}

function orientedWall(cx: number, cz: number, halfX: number, halfZ: number, dirX: number, dirZ: number, minY: number, maxY: number): Wall {
  return {
    kind: 'wall', ...orientedBroad(cx, cz, halfX, halfZ, dirX, dirZ), minY, maxY,
    oriented: { centerX: cx, centerZ: cz, halfX, halfZ, yaw: yawAlong(dirX, dirZ) },
  };
}

/** Yaw of a facing direction in the player's convention (forward = (−sin yaw, −cos yaw)). */
export function yawFacing(dirX: number, dirZ: number): number {
  return Math.atan2(-dirX, -dirZ);
}

function addTunnel(world: CollisionWorld, sFrom: number, sTo: number, off: V3, counts: { ramps: number; walls: number }): void {
  const route = WORLDSVAULT_ROUTE;
  const cfg = WORLDSVAULT_SPEC.route;
  const chunk = cfg.collisionChunk;
  const overlap = cfg.collisionChunkOverlap;
  // Chunks never straddle a segment boundary: each oriented ramp lies within
  // one authored grade, so no chord cuts below a change of grade (the top of
  // the entry steps once dipped 0.32 m when it did).
  const pieces: [number, number][] = [];
  for (const seg of route.segments) {
    const a = Math.max(sFrom, seg.s0);
    const b = Math.min(sTo, seg.s1);
    if (b - a <= 1e-6) continue;
    const n = Math.max(1, Math.ceil((b - a) / chunk));
    for (let i = 0; i < n; i++) pieces.push([a + ((b - a) * i) / n, a + ((b - a) * (i + 1)) / n]);
  }
  for (const [s0, s1] of pieces) {
    const mid = sampleAt(route.samples, (s0 + s1) / 2);
    const ends = { a: sampleAt(route.samples, s0), b: sampleAt(route.samples, s1) };
    const grade = (ends.b.y - ends.a.y) / Math.max(1e-6, s1 - s0);
    // Overlap continues this chunk's own grade (never a neighbour's).
    const a = { ...ends.a, y: ends.a.y - grade * overlap };
    const b = { ...ends.b, y: ends.b.y + grade * overlap };
    const halfX = (s1 - s0) / 2 + overlap;
    const cx = mid.x + off[0];
    const cz = mid.z + off[2];
    const yLow = Math.min(a.y, b.y) + off[1];
    const ramp: Ramp = {
      kind: 'ramp', axis: 'x',
      ...orientedBroad(cx, cz, halfX, mid.halfWidth, mid.dirX, mid.dirZ),
      // Heights continue the authored grade across the overlap at both ends.
      yAtMin: a.y + off[1],
      yAtMax: b.y + off[1],
      oriented: { centerX: cx, centerZ: cz, halfX, halfZ: mid.halfWidth, yaw: yawAlong(mid.dirX, mid.dirZ) },
    };
    // The local +x of the ramp runs along the route, so yAtMin is the
    // up-route end (s0 − overlap) and yAtMax the down-route end.
    world.add(ramp);
    counts.ramps++;
    if (s1 <= TUNNEL_WALLS_FROM_S) continue;
    const ceilingY = Math.min(a.y + a.clearHeight, b.y + b.clearHeight) + off[1];
    for (const side of [-1, 1]) {
      const lateral = side * (mid.halfWidth + WALL_THICKNESS / 2);
      world.add(orientedWall(
        cx + mid.rightX * lateral, cz + mid.rightZ * lateral, halfX, WALL_THICKNESS / 2,
        mid.dirX, mid.dirZ, yLow - 2, ceilingY + 2,
      ));
      counts.walls++;
    }
    world.add(orientedWall(cx, cz, halfX, mid.halfWidth + WALL_THICKNESS, mid.dirX, mid.dirZ, ceilingY, ceilingY + 1.5));
    counts.walls++;
  }
}

function addEndCap(world: CollisionWorld, p: RouteSample, off: V3, counts: { walls: number }): void {
  world.add(orientedWall(p.x + off[0], p.z + off[2], WALL_THICKNESS / 2, p.halfWidth + WALL_THICKNESS,
    p.dirX, p.dirZ, p.y + off[1] - 2, p.y + off[1] + p.clearHeight + 2));
  counts.walls++;
}

export function buildVaultCollision(): VaultCollisionBuild {
  const world = new CollisionWorld();
  const route = WORLDSVAULT_ROUTE;
  const vault = WORLDSVAULT_SPEC.vault;
  const zero: V3 = [0, 0, 0];
  const off = route.frameBOffset;
  const counts = { ramps: 0, walls: 0, floors: 0 };

  // Frame A: Rotunda threshold through the seam and its overlap.
  addTunnel(world, 0, FRAME_A_TUNNEL_END_S, zero, counts);
  addEndCap(world, sampleAt(route.samples, FRAME_A_TUNNEL_END_S + 0.5), zero, counts);
  // Frame B: identical tunnel from the overlap before the seam to the portal.
  addTunnel(world, FRAME_B_TUNNEL_START_S, route.length, off, counts);
  addEndCap(world, sampleAt(route.samples, FRAME_B_TUNNEL_START_S - 0.5), off, counts);

  // Causeway and platform, in frame B.
  const portal = route.portal;
  const y = portal.y + off[1];
  const px = portal.x + off[0];
  const pz = portal.z + off[2];
  const dirX = portal.dirX;
  const dirZ = portal.dirZ;
  const rightX = portal.rightX;
  const rightZ = portal.rightZ;
  const halfW = vault.causewayWidth / 2;
  const g = route.geodeCenterWorld;
  const causewayLen = route.causewayLength;
  // The causeway floor runs into the platform disc so the junction is solid.
  const reach = causewayLen + 2;
  const causeMid = [px + dirX * reach / 2, pz + dirZ * reach / 2] as const;
  const causeBroad = orientedBroad(causeMid[0], causeMid[1], reach / 2 + 0.5, halfW + 0.5, dirX, dirZ);
  world.addMaskedFloor(causeBroad.minX, causeBroad.maxX, causeBroad.minZ, causeBroad.maxZ, y, (x, z) => {
    const dx = x - px;
    const dz = z - pz;
    const along = dx * dirX + dz * dirZ;
    const lateral = dx * rightX + dz * rightZ;
    // Starts 0.8 m inside the portal so the tunnel ramp and causeway overlap.
    return along >= -0.8 && along <= reach && Math.abs(lateral) <= halfW;
  });
  counts.floors++;
  const R = vault.platformRadius;
  world.addMaskedFloor(g[0] - R, g[0] + R, g[2] - R, g[2] + R, y, (x, z) => (x - g[0]) ** 2 + (z - g[2]) ** 2 <= R * R);
  counts.floors++;

  // Causeway parapets with an invisible safety wall above them.
  const wallTop = y + vault.safetyWallHeight;
  for (const side of [-1, 1]) {
    // Stop where the parapet meets the platform's ring.
    const len = causewayLen - 0.2;
    const lateral = side * (halfW + WALL_THICKNESS / 2);
    const cx = px + dirX * len / 2 + rightX * lateral;
    const cz = pz + dirZ * len / 2 + rightZ * lateral;
    world.add(orientedWall(cx, cz, len / 2, WALL_THICKNESS / 2, dirX, dirZ, y - 1, wallTop));
    counts.walls++;
    // Portal jamb: closes the step from the tunnel's half-width to the causeway's.
    const jambLat = side * (portal.halfWidth + (halfW + WALL_THICKNESS - portal.halfWidth) / 2);
    world.add(orientedWall(px + rightX * jambLat, pz + rightZ * jambLat, WALL_THICKNESS / 2,
      (halfW + WALL_THICKNESS - portal.halfWidth) / 2, dirX, dirZ, y - 1, wallTop));
    counts.walls++;
  }

  // Platform parapet ring, open only where the causeway arrives.
  const segments = 56;
  const ringR = R + WALL_THICKNESS / 2;
  const arrival = Math.atan2(-dirZ, -dirX); // angle (about the centre) of the causeway junction
  const gapHalf = Math.asin(Math.min(1, (halfW + 0.05) / R)) ;
  for (let i = 0; i < segments; i++) {
    const a0 = (i / segments) * Math.PI * 2;
    const a1 = ((i + 1) / segments) * Math.PI * 2;
    const am = (a0 + a1) / 2;
    let delta = Math.atan2(Math.sin(am - arrival), Math.cos(am - arrival));
    delta = Math.abs(delta);
    if (delta < gapHalf) continue;
    const tx = -Math.sin(am);
    const tz = Math.cos(am);
    const chord = 2 * ringR * Math.sin((a1 - a0) / 2) + 0.25;
    world.add(orientedWall(g[0] + Math.cos(am) * ringR, g[2] + Math.sin(am) * ringR, chord / 2, WALL_THICKNESS / 2,
      tx, tz, y - 1, wallTop));
    counts.walls++;
  }

  // The activation plinth.
  const plinth: V3 = [g[0], y, g[2]];
  const pr = vault.plinth.radius;
  world.addBox([plinth[0], y + vault.plinth.height / 2, plinth[2]], [pr, vault.plinth.height / 2, pr]);
  counts.walls++;

  // Recovery anchors: a supported spot every few tens of metres, in the frame
  // that is actually walkable there, plus the causeway and the platform.
  const anchors: VaultRecoveryAnchor[] = [];
  const spacing = vault.recoveryAnchorSpacing;
  for (let s = 3; s <= route.length; s += spacing) {
    const p = sampleAt(route.samples, s);
    const inB = s > route.seamS;
    const o = inB ? off : zero;
    anchors.push({ id: `route:${Math.round(s)}`, position: [p.x + o[0], p.y + o[1], p.z + o[2]], yaw: yawFacing(p.dirX, p.dirZ), frame: inB ? 'B' : 'A' });
  }
  for (let d = spacing; d < causewayLen; d += spacing) {
    anchors.push({ id: `causeway:${Math.round(d)}`, position: [px + dirX * d, y, pz + dirZ * d], yaw: yawFacing(dirX, dirZ), frame: 'B' });
  }
  anchors.push({ id: 'platform', position: [g[0] - dirX * (pr + 2.5), y, g[2] - dirZ * (pr + 2.5)], yaw: yawFacing(dirX, dirZ), frame: 'B' });

  return { world, anchors, counts, vaultFloorY: y, plinth };
}

/**
 * The doorway gate: a wall filling the NE opening inside the Rotunda wall's
 * thickness. Present whenever the vault is not ready (never built, building,
 * failed or released), so a visitor can never walk into an unbuilt descent.
 */
export function entryGateWall(): Wall {
  const start = WORLDSVAULT_SPEC.route.start;
  const a = (start.headingDeg * Math.PI) / 180;
  const dirX = Math.sin(a);
  const dirZ = -Math.cos(a);
  const along = WORLDSVAULT_SPEC.rotunda.apothem;
  const entry = WORLDSVAULT_SPEC.entry;
  return orientedWall(dirX * along, dirZ * along, WORLDSVAULT_SPEC.rotunda.wallThickness / 2,
    entry.doorWidth / 2 + 0.2, dirX, dirZ, -0.5, entry.doorHeight + 0.5);
}
