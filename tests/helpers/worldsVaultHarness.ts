import * as THREE from 'three';
import { Museum } from '../../src/world/Museum';
import { ResourceScope } from '../../src/assets/ResourceScope';
import { PlayerController } from '../../src/player/PlayerController';
import type { InputManager } from '../../src/player/Input';
import type { ExhibitControl } from '../../src/exhibits/contract';
import { WorldsVaultContext } from '../../src/world/worldsvault/WorldsVaultContext';
import {
  WORLDSVAULT_ROUTE, WORLDSVAULT_SPEC, inFrameB, nearestSampleXZ, sampleAt, toLogical,
} from '../../src/world/worldsvault/routeSpec';
import { zoneAtXYZ, type ZoneId } from '../../src/world/layout';

/** Minimal input double: held actions only, no DOM. */
export class HeldInput {
  readonly held = new Set<string>();
  touchMoveX = 0;
  touchMoveY = 0;
  uiCaptured = false;
  private readonly listeners = new Map<string, (() => void)[]>();
  on(action: string, fn: () => void): () => void {
    const list = this.listeners.get(action) ?? [];
    list.push(fn);
    this.listeners.set(action, list);
    return () => undefined;
  }
  isDown(action: string): boolean {
    return this.held.has(action);
  }
  press(action: string): void {
    for (const fn of this.listeners.get(action) ?? []) fn();
  }
}

export interface VaultHarness {
  readonly museum: Museum;
  readonly scope: ResourceScope;
  readonly player: PlayerController;
  readonly input: HeldInput;
  readonly context: WorldsVaultContext;
  readonly parent: THREE.Group;
  readonly registered: Map<string, ExhibitControl>;
  readonly announcements: string[];
}

export function buildVaultHarness(): VaultHarness {
  const scope = new ResourceScope('test-worldsvault-museum');
  const museum = new Museum(scope, { worldsVaultEntry: true });
  const built = museum.build();
  const input = new HeldInput();
  const player = new PlayerController(built.collision, input as unknown as InputManager);
  const parent = new THREE.Group();
  const registered = new Map<string, ExhibitControl>();
  const announcements: string[] = [];
  const context = new WorldsVaultContext({
    collision: built.collision,
    parent,
    player,
    register: (id, control) => { registered.set(id, control); return () => { registered.delete(id); }; },
    announce: (m) => { announcements.push(m); },
    reducedMotion: () => false,
    yieldFrame: () => Promise.resolve(),
  });
  return { museum, scope, player, input, context, parent, registered, announcements };
}

export const DT = 1 / 60;

/** One app-equivalent tick: player fixed step, then the context's fixed and variable updates. */
export function tick(h: VaultHarness): ZoneId {
  h.player.fixedUpdate(DT);
  h.context.fixedUpdate(DT);
  const p = h.player.position;
  const zone = zoneAtXYZ(p.x, p.y + 0.1, p.z);
  h.context.variableUpdate(DT, zone);
  return zone;
}

/** Face (x, z) from the player's position. Forward is (−sin yaw, −cos yaw). */
export function face(player: PlayerController, x: number, z: number): void {
  const dx = x - player.position.x;
  const dz = z - player.position.z;
  if (Math.hypot(dx, dz) < 1e-6) return;
  player.yaw = Math.atan2(-dx, -dz);
}

export interface WalkLog {
  seconds: number;
  minClearanceToFloor: number;
  maxDropBelowRoute: number;
  ungroundedSteps: number;
  seamFrames: { step: number; before: THREE.Vector3; after: THREE.Vector3; velocityBefore: THREE.Vector3; velocityAfter: THREE.Vector3; groundedBefore: boolean; groundedAfter: boolean; yawBefore: number; yawAfter: number }[];
  zones: Set<ZoneId>;
  reached: boolean;
  path: THREE.Vector3[];
}

/** Arc length of the player's logical position along route + causeway (causeway s continues past the portal). */
export function logicalProgress(p: THREE.Vector3): number {
  const logical = toLogical(p.x, p.y, p.z);
  if (inFrameB(p.x, p.z)) {
    const portal = WORLDSVAULT_ROUTE.portal;
    const along = (logical[0] - portal.x) * portal.dirX + (logical[2] - portal.z) * portal.dirZ;
    if (along > 0) return WORLDSVAULT_ROUTE.length + along;
  }
  const hit = nearestSampleXZ(logical[0], logical[2]);
  return hit.sample.s + hit.along;
}

/** World-space point on route+causeway at progress s, in the frame the visitor is in. */
export function targetAt(s: number, inB: boolean): THREE.Vector3 {
  const route = WORLDSVAULT_ROUTE;
  const off = inB ? route.frameBOffset : [0, 0, 0];
  if (s < 0) {
    // Before the route start: continue back along the entry heading, into the Rotunda.
    const p0 = route.samples[0];
    return new THREE.Vector3(p0.x + p0.dirX * s, p0.y, p0.z + p0.dirZ * s);
  }
  if (s <= route.length) {
    const p = sampleAt(route.samples, s);
    return new THREE.Vector3(p.x + off[0], p.y + off[1], p.z + off[2]);
  }
  const portal = route.portal;
  const d = Math.min(s - route.length, route.causewayLength + WORLDSVAULT_SPEC.vault.platformRadius - 2.4);
  return new THREE.Vector3(portal.x + portal.dirX * d + route.frameBOffset[0], portal.y, portal.z + portal.dirZ * d + route.frameBOffset[2]);
}

/**
 * Walk along route + causeway from the player's current progress to `toS`
 * (either direction), steering at a lookahead point, holding forward (and
 * optionally run). Records grounding, drops and seam crossings.
 */
export function walkTo(h: VaultHarness, toS: number, opts: { run?: boolean; maxSeconds?: number; lookahead?: number } = {}): WalkLog {
  const log: WalkLog = { seconds: 0, minClearanceToFloor: Infinity, maxDropBelowRoute: 0, ungroundedSteps: 0, seamFrames: [], zones: new Set(), reached: false, path: [] };
  const look = opts.lookahead ?? 2.5;
  const maxSteps = Math.round((opts.maxSeconds ?? 400) / DT);
  h.input.held.add('forward');
  if (opts.run) h.input.held.add('run');
  let forwardBefore = h.context.telemetry().seamCrossings.forward + h.context.telemetry().seamCrossings.back;
  for (let i = 0; i < maxSteps; i++) {
    const p = h.player.position;
    const s = logicalProgress(p);
    if (Math.abs(s - toS) < 0.6) { log.reached = true; break; }
    const dir = Math.sign(toS - s);
    const clampTarget = dir > 0 ? Math.min(s + look, toS) : Math.max(s - look, toS);
    const tgt = targetAt(clampTarget, inFrameB(p.x, p.z));
    face(h.player, tgt.x, tgt.z);
    const before = h.player.position.clone();
    const vBefore = h.player.velocity.clone();
    const gBefore = h.player.grounded;
    const yawBefore = h.player.yaw;
    const zone = tick(h);
    log.zones.add(zone);
    log.seconds += DT;
    if (!h.player.grounded) log.ungroundedSteps++;
    const tel = h.context.telemetry();
    const crossings = tel.seamCrossings.forward + tel.seamCrossings.back;
    if (crossings !== forwardBefore) {
      forwardBefore = crossings;
      log.seamFrames.push({ step: i, before, after: h.player.position.clone(), velocityBefore: vBefore, velocityAfter: h.player.velocity.clone(), groundedBefore: gBefore, groundedAfter: h.player.grounded, yawBefore, yawAfter: h.player.yaw });
    }
    const q = h.player.position;
    const logical = toLogical(q.x, q.y, q.z);
    const routeS = logicalProgress(q);
    const floor = routeS <= WORLDSVAULT_ROUTE.length ? sampleAt(WORLDSVAULT_ROUTE.samples, Math.max(0, routeS)).y : WORLDSVAULT_ROUTE.portal.y;
    log.maxDropBelowRoute = Math.max(log.maxDropBelowRoute, floor - logical[1]);
    if (i % 30 === 0) log.path.push(q.clone());
  }
  h.input.held.delete('forward');
  h.input.held.delete('run');
  // Let the visitor come to rest.
  for (let i = 0; i < 30; i++) tick(h);
  return log;
}
