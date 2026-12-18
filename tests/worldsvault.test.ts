import { describe, it, expect, beforeAll, afterEach } from 'vitest';
import * as THREE from 'three';
import { Museum } from '../src/world/Museum';
import { ResourceScope } from '../src/assets/ResourceScope';
import { PLAYER_HEIGHT, WALK_SPEED } from '../src/player/PlayerController';
import {
  WORLDSVAULT_ROUTE, WORLDSVAULT_SPEC, ROUTE_SEGMENTS, FRAME_A_TUNNEL_END_S, FRAME_B_TUNNEL_START_S, ENTRY_CUT,
  entryCutContains, nearestSampleXZ, sampleAt, seamCrossing, routeYRange,
} from '../src/world/worldsvault/routeSpec';
import { entryGateWall } from '../src/world/worldsvault/vaultCollision';
import { planFacets } from '../src/world/worldsvault/vaultGeometry';
import { worldsVaultOptIn } from '../src/world/worldsvault/optIn';
import {
  SANCTUARY_CENTER, SANCTUARY_RADIUS, SANCTUARY_DIR, SANCTUARY_RAMP_TO, SANCTUARY_RAMP_HALF_WIDTH, FLIGHT_PAD_RADIUS,
  ROTUNDA_APOTHEM, ZONES, zoneAtXYZ, setWorldsVaultZoneActive, isWorldsVaultZoneActive, faceDirection,
} from '../src/world/layout';
import { buildVaultHarness, tick, walkTo, logicalProgress, DT, type VaultHarness } from './helpers/worldsVaultHarness';

const route = WORLDSVAULT_ROUTE;
const spec = WORLDSVAULT_SPEC;
const END = route.length + route.causewayLength + spec.vault.platformRadius - 2.4;

describe('WorldsVault spatial specification (one versioned source)', () => {
  it('is versioned, typed and internally consistent', () => {
    expect(spec.schema).toBe('museum-of-me.worldsvault.spatial');
    expect(spec.version).toMatch(/^\d+\.\d+\.\d+/);
    expect(spec.status).toMatch(/PROTOTYPE CANDIDATE/);
    for (const seg of ROUTE_SEGMENTS) {
      expect(['straight', 'arc']).toContain(seg.kind);
      if (seg.kind === 'straight') expect(seg.length).toBeGreaterThan(0);
      else { expect(seg.radius).toBeGreaterThan(0); expect(Math.abs(seg.turnDeg!)).toBeGreaterThan(0); }
      expect(seg.halfWidth).toBeGreaterThan(2);
      expect(seg.clearHeight).toBeGreaterThan(PLAYER_HEIGHT + 2.2);
      expect(Math.abs(seg.grade)).toBeLessThanOrEqual((seg.steps ? spec.targets.stepsGradeMax : spec.targets.gradeNominal) + 1e-9);
      expect(seg.mineral).toBeGreaterThanOrEqual(0);
      expect(seg.mineral).toBeLessThanOrEqual(1);
    }
    expect(new Set(ROUTE_SEGMENTS.map((s) => s.id)).size).toBe(ROUTE_SEGMENTS.length);
  });

  it('starts at the real NE Rotunda face (metre-based, Y-up, -Z north)', () => {
    expect(spec.rotunda.acrossFlats).toBe(2 * ROTUNDA_APOTHEM);
    const ne = faceDirection('ne');
    const c = spec.entry.expectedFaceCenter;
    expect(ne[0] * ROTUNDA_APOTHEM).toBeCloseTo(c[0], 1);
    expect(ne[2] * ROTUNDA_APOTHEM).toBeCloseTo(c[2], 1);
    // NE is +X (east) and -Z (north).
    expect(c[0]).toBeGreaterThan(0);
    expect(c[2]).toBeLessThan(0);
    const s0 = route.samples[0];
    expect(s0.dirX).toBeCloseTo(ne[0], 6);
    expect(s0.dirZ).toBeCloseTo(ne[2], 6);
  });

  it('meets the adjustable prototype targets for length, descent and grade', () => {
    const y = routeYRange();
    const descent = y.max - y.min;
    expect(route.length).toBeGreaterThanOrEqual(spec.targets.physicalSpiralMin);
    expect(route.length).toBeLessThanOrEqual(spec.targets.physicalSpiralMax);
    expect(descent).toBeGreaterThanOrEqual(spec.targets.descentMin);
    expect(descent).toBeLessThanOrEqual(spec.targets.descentMax);
    // The ramp proper is at most the nominal 1:10 along its arc length; only
    // the short entry `steps` segment is steeper (see route.stepsNote).
    const stepped = route.segments.filter((r) => r.spec.steps);
    expect(stepped.length).toBe(1);
    expect(stepped[0].s1 - stepped[0].s0).toBeLessThanOrEqual(15);
    for (let i = 1; i < route.samples.length; i++) {
      const a = route.samples[i - 1];
      const b = route.samples[i];
      const onSteps = stepped.some((r) => b.s > r.s0 + 1e-6 && a.s < r.s1 - 1e-6);
      const run = b.s - a.s;
      const limit = onSteps ? spec.targets.stepsGradeMax : spec.targets.gradeNominal;
      if (run > 1e-6) expect(Math.abs(b.y - a.y) / run).toBeLessThanOrEqual(limit + 1e-6);
    }
    // Clockwise from above: every turn of the spiral proper is to the right.
    for (const id of ['turn-east', 'spiral-east', 'spiral-south', 'spiral-southwest', 'inward-turn']) {
      expect(ROUTE_SEGMENTS.find((s) => s.id === id)!.turnDeg).toBeGreaterThan(0);
    }
    // Nominal walking time Rotunda doorway → plinth at full walking speed.
    const seconds = END / WALK_SPEED;
    expect(seconds).toBeGreaterThanOrEqual(spec.targets.walkSecondsMin);
    expect(seconds).toBeLessThanOrEqual(spec.targets.walkSecondsMax);
  });

  it('describes one causeway, one circular platform and 12-20 monumental irregular facets', () => {
    expect(route.causewayLength).toBeCloseTo(102, 6);
    expect(spec.vault.causewayWidth).toBe(5.6);
    expect(spec.vault.platformRadius * 2).toBe(36);
    const facets = planFacets();
    expect(facets.length).toBeGreaterThanOrEqual(12);
    expect(facets.length).toBeLessThanOrEqual(20);
    for (const f of facets) {
      expect(f.span).toBeGreaterThanOrEqual(spec.vault.facets.minSpan);
      expect(f.span).toBeLessThanOrEqual(spec.vault.facets.maxSpan);
      // Irregular polygons, not rectangles, inside the crystalline shell.
      expect(f.vertices.length).toBeGreaterThanOrEqual(6);
      for (const v of f.vertices) expect(Math.hypot(v[0], v[1], v[2])).toBeLessThan(spec.vault.shellRadius - 2);
    }
    // Facets far above and below the platform.
    expect(facets.some((f) => f.center[1] > 50)).toBe(true);
    expect(facets.some((f) => f.center[1] < -50)).toBe(true);
    // Deterministic.
    expect(JSON.stringify(planFacets())).toBe(JSON.stringify(facets));
  });
});

describe('concealment: the Geode is hidden until the bridge reveal', () => {
  // Plan-view sightlines inside the tunnel's visible envelope. The visual wall
  // may be pushed up to ~0.6 m outward by rock displacement; test against that
  // conservative (wider) envelope.
  const visibleHalf = (s: number) => sampleAt(route.samples, s).halfWidth + 0.55 + 0.7;
  function inside(x: number, z: number, sLo: number, sHi: number): boolean {
    const hit = nearestSampleXZ(x, z, sLo, sHi);
    if (hit.distSq > 400) return false;
    return Math.abs(hit.lateral) <= visibleHalf(hit.sample.s);
  }
  function visible(ax: number, az: number, bx: number, bz: number, sLo: number, sHi: number): boolean {
    const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.25);
    for (let i = 1; i < n; i++) {
      const t = i / n;
      if (!inside(ax + (bx - ax) * t, az + (bz - az) * t, sLo, sHi)) return false;
    }
    return true;
  }
  function points(sFrom: number, sTo: number, step: number): { x: number; z: number; s: number }[] {
    const out: { x: number; z: number; s: number }[] = [];
    for (let s = sFrom; s <= sTo; s += step) {
      const p = sampleAt(route.samples, s);
      for (const f of [-0.9, -0.45, 0, 0.45, 0.9]) {
        const lat = f * (p.halfWidth - 0.35);
        out.push({ x: p.x + p.rightX * lat, z: p.z + p.rightZ * lat, s });
      }
    }
    return out;
  }

  it('no point before the seam can see beyond frame A\'s drawn overlap (so never the portal)', () => {
    const viewers = points(route.seamS - 60, route.seamS, 2);
    const targets = points(FRAME_A_TUNNEL_END_S, route.length, 1);
    expect(route.length).toBeGreaterThan(FRAME_A_TUNNEL_END_S);
    for (const v of viewers) for (const t of targets) {
      expect(visible(v.x, v.z, t.x, t.z, v.s - 80, t.s + 5), `s=${v.s.toFixed(1)} sees s=${t.s.toFixed(1)}`).toBe(false);
    }
  });

  it('no point after the seam can see back beyond frame B\'s drawn overlap', () => {
    const viewers = points(route.seamS, route.length, 2);
    const targets = points(Math.max(0, FRAME_B_TUNNEL_START_S - 60), FRAME_B_TUNNEL_START_S, 1);
    for (const v of viewers) for (const t of targets) {
      expect(visible(v.x, v.z, t.x, t.z, t.s - 5, v.s + 5), `s=${v.s.toFixed(1)} sees back to s=${t.s.toFixed(1)}`).toBe(false);
    }
  });

  it('the seam sits inside the overlap that both frames draw identically', () => {
    expect(FRAME_B_TUNNEL_START_S).toBeLessThan(route.seamS);
    expect(FRAME_A_TUNNEL_END_S).toBeGreaterThan(route.seamS);
    const o = route.frameBOffset;
    // Seam carries forward in frame A only, back in frame B only.
    const s = route.seam;
    expect(seamCrossing(s.x + s.dirX * 0.2, s.y + 0.5, s.z + s.dirZ * 0.2)).toBe(1);
    expect(seamCrossing(s.x - s.dirX * 0.2, s.y + 0.5, s.z - s.dirZ * 0.2)).toBe(0);
    expect(seamCrossing(s.x + o[0] - s.dirX * 0.2, s.y + 0.5, s.z + o[2] - s.dirZ * 0.2)).toBe(-1);
    expect(seamCrossing(s.x + o[0] + s.dirX * 0.2, s.y + 0.5, s.z + o[2] + s.dirZ * 0.2)).toBe(0);
    // Not outside the tunnel cross-section.
    expect(seamCrossing(s.x + s.dirX * 0.2 + s.rightX * 12, s.y, s.z + s.dirZ * 0.2 + s.rightZ * 12)).toBe(0);
  });
});

describe('zones: WorldsVault is dormant unless its context is active', () => {
  // These tests drive the module-level gate directly; restore it after each.
  afterEach(() => setWorldsVaultZoneActive(false));

  it('nothing resolves to worldsvault while the gate is off (ordinary visitors, exterior)', () => {
    expect(isWorldsVaultZoneActive()).toBe(false);
    for (const p of route.samples) expect(zoneAtXYZ(p.x, p.y + 0.1, p.z)).not.toBe('worldsvault');
    const g = route.geodeCenterWorld;
    expect(zoneAtXYZ(g[0], g[1] + 0.1, g[2])).not.toBe('worldsvault');
  });

  it('with the gate on, the descent and the Geode read as WorldsVault and the Sanctuary keeps its volume', () => {
    setWorldsVaultZoneActive(true);
    for (const p of route.samples) {
      if (p.s < ENTRY_CUT.sFrom + 0.5) continue;
      expect(zoneAtXYZ(p.x, p.y + 0.1, p.z), `s=${p.s}`).toBe('worldsvault');
    }
    const g = route.geodeCenterWorld;
    expect(zoneAtXYZ(g[0], g[1] + 0.1, g[2])).toBe('worldsvault');
    expect(zoneAtXYZ(SANCTUARY_CENTER[0], SANCTUARY_CENTER[1] + 0.1, SANCTUARY_CENTER[2])).toBe('sanctuary');
    expect(zoneAtXYZ(0, 0.1, 0)).toBe('rotunda');
    for (const z of ZONES) if (z.id !== 'worldsvault') expect(zoneAtXYZ(z.center[0], z.center[1], z.center[2]), z.id).toBe(z.id);
  });
});

describe('protected volumes and existing structure', () => {
  let museumOnly: ReturnType<Museum['build']>;
  beforeAll(() => {
    museumOnly = new Museum(new ResourceScope('wv-protected'), { worldsVaultEntry: true }).build();
  });

  it('no existing museum wall, floor or ceiling intrudes into the tunnel clearance (frame A)', () => {
    const c = museumOnly.collision;
    const problems: string[] = [];
    for (let s = ENTRY_CUT.sFrom + 0.3; s <= FRAME_A_TUNNEL_END_S; s += 0.5) {
      const p = sampleAt(route.samples, s);
      for (const f of [-1, 0, 1]) {
        const lat = f * (p.halfWidth - 0.4);
        const x = p.x + p.rightX * lat;
        const z = p.z + p.rightZ * lat;
        const probe = { x, y: p.y, z };
        if (c.resolveHorizontal(probe, 0.35, PLAYER_HEIGHT)) problems.push(`wall at s=${s.toFixed(1)} lat=${lat.toFixed(1)}`);
        const support = c.supportHeight(x, z, p.y, 0.55);
        if (support !== null && support > p.y - 0.6 && support !== 0) problems.push(`museum support ${support.toFixed(2)} at s=${s.toFixed(1)}`);
        const ceiling = c.ceilingHeight(x, z, p.y);
        if (ceiling < p.y + p.clearHeight - 0.3) problems.push(`museum ceiling ${ceiling.toFixed(2)} at s=${s.toFixed(1)}`);
      }
    }
    expect(problems).toEqual([]);
  });

  it('keeps clear of the Dexter Sanctuary (floor -5 m) and its ramp', () => {
    const clearance = spec.protectedVolumes.find((v) => v.kind === 'sanctuary')!.clearance;
    let min = Infinity;
    for (const p of route.samples) {
      if (p.s > FRAME_A_TUNNEL_END_S) break;
      const dChamber = Math.hypot(p.x - SANCTUARY_CENTER[0], p.z - SANCTUARY_CENTER[2]) - SANCTUARY_RADIUS;
      const along = p.x * SANCTUARY_DIR[0] + p.z * SANCTUARY_DIR[2];
      const lateral = Math.abs(p.x * -SANCTUARY_DIR[2] + p.z * SANCTUARY_DIR[0]);
      const dRamp = along >= ROTUNDA_APOTHEM && along <= SANCTUARY_RAMP_TO ? lateral - SANCTUARY_RAMP_HALF_WIDTH : Infinity;
      min = Math.min(min, dChamber - p.halfWidth, dRamp - p.halfWidth);
    }
    expect(min).toBeGreaterThanOrEqual(clearance);
  });

  it('leaves the Rotunda flight pad and floor untouched', () => {
    const p0 = route.samples[0];
    expect(Math.hypot(p0.x, p0.z) - FLIGHT_PAD_RADIUS).toBeGreaterThan(spec.protectedVolumes.find((v) => v.kind === 'flight-pad')!.clearance);
    // The entry cut never removes Rotunda floor inside the wall.
    for (let r = 0; r < ROTUNDA_APOTHEM - 0.6; r += 0.5) {
      for (let a = 0; a < Math.PI * 2; a += Math.PI / 16) {
        expect(entryCutContains(Math.cos(a) * r, Math.sin(a) * r)).toBe(false);
      }
    }
  });
});

describe('default OFF: the ordinary museum is unchanged', () => {
  it('builds identically with no option and with the option explicitly off', () => {
    const a = new Museum(new ResourceScope('wv-off-a')).build().collision.snapshot();
    const b = new Museum(new ResourceScope('wv-off-b'), { worldsVaultEntry: false }).build().collision.snapshot();
    expect(JSON.stringify(b)).toBe(JSON.stringify(a));
  });

  it('keeps the NE ground face solid and its ground support intact when off', () => {
    const c = new Museum(new ResourceScope('wv-off-c')).build().collision;
    const ne = faceDirection('ne');
    const probe = { x: ne[0] * ROTUNDA_APOTHEM, y: 0, z: ne[2] * ROTUNDA_APOTHEM };
    expect(c.resolveHorizontal(probe, 0.35, PLAYER_HEIGHT)).toBe(true);
    expect(c.supportHeight(ne[0] * 30, ne[2] * 30, 0, 0.55)).toBe(-0.5);
  });

  it('is live by default and opts out with ?worldsvault=0 or ?worldsvault=off', () => {
    expect(worldsVaultOptIn('', true)).toBe(true);
    expect(worldsVaultOptIn('?qa=1', true)).toBe(true);
    expect(worldsVaultOptIn('?worldsvault=1', true)).toBe(true);
    expect(worldsVaultOptIn('?qa=1&worldsvault=1', false)).toBe(true);
    expect(worldsVaultOptIn('?worldsvault=0', true)).toBe(false);
    expect(worldsVaultOptIn('?worldsvault=off', false)).toBe(false);
  });
});

function startInRotunda(h: VaultHarness): void {
  const p0 = route.samples[0];
  h.player.teleport([p0.x - p0.dirX * 2, 0, p0.z - p0.dirZ * 2], 0);
  for (let i = 0; i < 10; i++) tick(h);
}

describe('walkable graybox: Rotunda → spiral → seam → causeway → plinth → back', () => {
  let h: VaultHarness;
  beforeAll(async () => {
    h = buildVaultHarness();
    await h.context.ensureBuilt();
  });

  it('builds in bounded slices and attaches its collision atomically', () => {
    const t = h.context.telemetry();
    expect(t.state).toBe('ready');
    expect(t.overlayAttached).toBe(true);
    expect(t.gateClosed).toBe(false);
    expect(t.colliders).toBeGreaterThan(500);
    // Structural, not wall-clock: the build is split into many cooperative
    // slices. Per-slice time is a browser measurement (journey: 10.7 ms on M1);
    // Node timing under the parallel suite is not a reliable budget signal.
    expect(Object.keys(t.buildMs).length).toBeGreaterThanOrEqual(20);
  });

  it('walks in and out at walking speed within the 2.5-3 minute target, without falls', () => {
    startInRotunda(h);
    const before = h.context.telemetry().seamCrossings;
    const inbound = walkTo(h, END);
    expect(inbound.reached).toBe(true);
    expect(inbound.seconds).toBeGreaterThanOrEqual(spec.targets.walkSecondsMin);
    expect(inbound.seconds).toBeLessThanOrEqual(spec.targets.walkSecondsMax);
    expect(inbound.maxDropBelowRoute).toBeLessThan(0.3);
    expect(inbound.zones.has('worldsvault')).toBe(true);
    expect(inbound.seamFrames.length).toBe(1);
    // Arrived on the platform near the plinth, in frame B.
    expect(h.context.telemetry().frame).toBe('B');
    const outbound = walkTo(h, -1.5);
    expect(outbound.reached).toBe(true);
    expect(outbound.seconds).toBeLessThanOrEqual(spec.targets.walkSecondsMax);
    expect(outbound.maxDropBelowRoute).toBeLessThan(0.3);
    expect(outbound.seamFrames.length).toBe(1);
    const p = h.player.position;
    expect(zoneAtXYZ(p.x, p.y + 0.1, p.z)).toBe('rotunda');
    const after = h.context.telemetry().seamCrossings;
    expect(after.forward - before.forward).toBe(1);
    expect(after.back - before.back).toBe(1);
    expect(h.context.telemetry().recoveries).toBe(0);
  }, 60000);

  it('sprints in and out too', () => {
    startInRotunda(h);
    const inbound = walkTo(h, END, { run: true });
    const outbound = walkTo(h, -1.5, { run: true });
    expect(inbound.reached && outbound.reached).toBe(true);
    expect(inbound.seconds).toBeLessThan(60);
    expect(outbound.seconds).toBeLessThan(60);
    expect(Math.max(inbound.maxDropBelowRoute, outbound.maxDropBelowRoute)).toBeLessThan(0.3);
  }, 60000);

  it('carries pose, velocity, grounding, last-safe and interpolation across the seam (no visible jump)', () => {
    startInRotunda(h);
    walkTo(h, route.seamS - 3);
    h.input.held.add('forward');
    const cam = new THREE.PerspectiveCamera();
    const o = route.frameBOffset;
    let checked = false;
    for (let i = 0; i < 300 && !checked; i++) {
      const s = route.seam;
      h.player.yaw = Math.atan2(-s.dirX, -s.dirZ);
      h.player.applyToCamera(cam, 1);
      const camBefore = cam.position.clone();
      const posBefore = h.player.position.clone();
      const vBefore = h.player.velocity.clone();
      const before = h.context.telemetry().seamCrossings.forward;
      tick(h);
      if (h.context.telemetry().seamCrossings.forward !== before) {
        const moved = h.player.position.clone().sub(posBefore).sub(new THREE.Vector3(o[0], o[1], o[2]));
        expect(moved.length()).toBeLessThan(0.2);
        expect(h.player.velocity.distanceTo(vBefore)).toBeLessThan(0.6);
        expect(h.player.grounded).toBe(true);
        const safe = h.player.lastSafePosition;
        expect(Math.hypot(safe[0] - h.player.position.x, safe[2] - h.player.position.z)).toBeLessThan(1);
        // Interpolated camera at any alpha is continuous with the frame before, shifted.
        for (const alpha of [0, 0.5, 1]) {
          h.player.applyToCamera(cam, alpha);
          const jump = cam.position.clone().sub(new THREE.Vector3(o[0], o[1], o[2])).distanceTo(camBefore);
          expect(jump).toBeLessThan(0.2);
        }
        checked = true;
      }
    }
    h.input.held.delete('forward');
    expect(checked).toBe(true);
    walkTo(h, -1.5, { run: true });
  }, 60000);

  it('rapid back-and-forth across the seam neither duplicates nor drifts', () => {
    startInRotunda(h);
    walkTo(h, route.seamS - 1.5, { run: true });
    const t0 = h.context.telemetry().seamCrossings;
    for (let k = 0; k < 10; k++) {
      walkTo(h, route.seamS + 1.5, { lookahead: 1 });
      walkTo(h, route.seamS - 1.5, { lookahead: 1 });
    }
    const t1 = h.context.telemetry().seamCrossings;
    expect(t1.forward - t0.forward).toBe(10);
    expect(t1.back - t0.back).toBe(10);
    // Back in frame A, on the route.
    expect(Math.abs(logicalProgress(h.player.position) - (route.seamS - 1.5))).toBeLessThan(1);
    expect(h.player.position.x).toBeLessThan(1000);
    walkTo(h, -1.5, { run: true });
  }, 120000);

  it('an airborne visitor is carried by the seam too (no bypass)', () => {
    startInRotunda(h);
    walkTo(h, route.seamS - 2.2, { run: true });
    const before = h.context.telemetry().seamCrossings.forward;
    h.input.held.add('forward');
    h.input.press('jump');
    let airborneAtCrossing = false;
    for (let i = 0; i < 120; i++) {
      const s = route.seam;
      h.player.yaw = Math.atan2(-s.dirX, -s.dirZ);
      const wasAir = !h.player.grounded;
      tick(h);
      if (h.context.telemetry().seamCrossings.forward !== before) { airborneAtCrossing = wasAir; break; }
    }
    h.input.held.delete('forward');
    expect(h.context.telemetry().seamCrossings.forward).toBe(before + 1);
    expect(airborneAtCrossing).toBe(true);
    for (let i = 0; i < 60; i++) tick(h);
    expect(h.player.grounded).toBe(true);
    walkTo(h, -1.5, { run: true });
  }, 60000);

  it('cannot leave the causeway or platform: parapet safety walls stop walking and double jumps', () => {
    startInRotunda(h);
    walkTo(h, route.length + 40, { run: true });
    const portal = route.portal;
    const start = h.player.position.clone();
    // Face across the causeway and push, jumping twice.
    h.player.yaw = Math.atan2(-portal.rightX, -portal.rightZ);
    h.input.held.add('forward');
    h.input.press('jump');
    for (let i = 0; i < 240; i++) {
      if (i === 20) h.input.press('jump');
      tick(h);
    }
    h.input.held.delete('forward');
    for (let i = 0; i < 60; i++) tick(h);
    const p = h.player.position;
    const lateral = (p.x - start.x) * portal.rightX + (p.z - start.z) * portal.rightZ;
    expect(Math.abs(lateral)).toBeLessThan(spec.vault.causewayWidth / 2);
    expect(p.y).toBeCloseTo(route.portal.y, 1);
    expect(h.context.telemetry().recoveries).toBe(0);
    walkTo(h, -1.5, { run: true });
  }, 60000);

  it('recovers a visitor below the walkway to the nearest anchor in the same frame', () => {
    startInRotunda(h);
    walkTo(h, route.length + 50, { run: true });
    const r0 = h.context.telemetry().recoveries;
    const p = h.player.position;
    h.player.position.set(p.x + 30, p.y - 12, p.z);
    tick(h);
    expect(h.context.telemetry().recoveries).toBe(r0 + 1);
    expect(h.player.position.y).toBeCloseTo(route.portal.y, 1);
    expect(h.context.telemetry().frame).toBe('B');
    for (let i = 0; i < 30; i++) tick(h);
    expect(h.player.grounded).toBe(true);
    // Frame A: below the tunnel floor mid-spiral.
    const mid = sampleAt(route.samples, 200);
    h.player.teleport([mid.x, mid.y, mid.z]);
    tick(h);
    h.player.position.y = mid.y - 15;
    tick(h);
    expect(h.context.telemetry().recoveries).toBe(r0 + 2);
    expect(Math.abs(h.player.position.y - mid.y)).toBeLessThan(3);
    for (let i = 0; i < 30; i++) tick(h);
    expect(h.player.grounded).toBe(true);
    walkTo(h, -1.5, { run: true });
  }, 60000);

  it('plinth activation is separate from illumination and reversible; reduced motion holds imagery still', () => {
    startInRotunda(h);
    walkTo(h, END, { run: true });
    for (let i = 0; i < 180; i++) tick(h);
    const illumBefore = h.context.telemetry().illumination;
    expect(illumBefore.progress).toBeGreaterThan(0.95);
    const control = h.registered.get('worldsvault:plinth')!;
    expect(control).toBeTruthy();
    control.activate();
    for (let i = 0; i < 60 * 8; i++) tick(h);
    const on = h.context.telemetry();
    expect(on.activation).toBeCloseTo(1, 2);
    expect(on.illumination.radius).toBeCloseTo(illumBefore.radius, 0);
    control.activate();
    for (let i = 0; i < 60 * 8; i++) tick(h);
    expect(h.context.telemetry().activation).toBeCloseTo(0, 2);
    walkTo(h, -1.5, { run: true });
  }, 60000);

  it('illumination grows with proximity along the causeway', () => {
    startInRotunda(h);
    walkTo(h, route.length + 2, { run: true });
    for (let i = 0; i < 240; i++) tick(h);
    const near = h.context.telemetry().illumination;
    walkTo(h, route.length + 60, { run: true });
    for (let i = 0; i < 240; i++) tick(h);
    const mid = h.context.telemetry().illumination;
    walkTo(h, END, { run: true });
    for (let i = 0; i < 240; i++) tick(h);
    const far = h.context.telemetry().illumination;
    expect(mid.radius).toBeGreaterThan(near.radius);
    expect(far.radius).toBeGreaterThan(mid.radius);
    expect(far.strength).toBeGreaterThan(near.strength);
    walkTo(h, -1.5, { run: true });
  }, 60000);
});

describe('lifecycle: gate, failure recovery and ten entry/exit cycles', () => {
  it('keeps the doorway closed until ready and closes it again on release', async () => {
    const h = buildVaultHarness();
    const ne = faceDirection('ne');
    const blocked = () => {
      const probe = { x: ne[0] * ROTUNDA_APOTHEM, y: 0, z: ne[2] * ROTUNDA_APOTHEM };
      return h.museum.collision.resolveHorizontal(probe, 0.35, PLAYER_HEIGHT);
    };
    expect(h.context.currentState).toBe('dormant');
    expect(blocked()).toBe(true);
    await h.context.ensureBuilt();
    expect(blocked()).toBe(false);
    expect(h.context.release('test')).toBe(true);
    expect(blocked()).toBe(true);
    expect(entryGateWall().maxY).toBeGreaterThan(spec.entry.doorHeight);
  });

  it('a failed build leaves nothing behind, keeps the door closed and retries cleanly', async () => {
    for (const stage of ['collision', 'visual'] as const) {
      const h = buildVaultHarness();
      const childrenBefore = h.parent.children.length;
      h.context.failNextBuildAt = stage;
      await h.context.ensureBuilt();
      const t = h.context.telemetry();
      expect(t.state).toBe('failed');
      expect(t.overlayAttached).toBe(false);
      expect(t.gateClosed).toBe(true);
      expect(t.scopeSize).toBe(0);
      expect(h.parent.children.length).toBe(childrenBefore);
      expect(h.registered.size).toBe(0);
      expect(isWorldsVaultZoneActive()).toBe(false);
      await h.context.ensureBuilt();
      expect(h.context.currentState).toBe('ready');
      h.context.dispose();
    }
  });

  it('ten build/release cycles leave no scope, collider, listener or scene growth', async () => {
    const h = buildVaultHarness();
    const baselineChildren = h.parent.children.length;
    const baselineColliders = h.museum.collision.size;
    for (let i = 0; i < 10; i++) {
      await h.context.ensureBuilt();
      expect(h.context.telemetry().overlayAttached).toBe(true);
      expect(h.registered.has('worldsvault:plinth')).toBe(true);
      expect(isWorldsVaultZoneActive()).toBe(true);
      expect(h.context.release(`cycle ${i}`)).toBe(true);
      const t = h.context.telemetry();
      expect(t.overlayAttached).toBe(false);
      expect(t.scopeSize).toBe(0);
      expect(t.gateClosed).toBe(true);
      expect(h.registered.size).toBe(0);
      expect(h.parent.children.length).toBe(baselineChildren);
      expect(h.museum.collision.size).toBe(baselineColliders);
      expect(isWorldsVaultZoneActive()).toBe(false);
    }
    expect(h.context.telemetry().builds).toBe(10);
    expect(h.context.telemetry().releases).toBe(10);
    h.context.dispose();
    expect(h.museum.collision.size).toBe(baselineColliders - 1); // gate removed on final dispose
  }, 60000);

  it('never releases while the visitor is inside unless forced; builds lazily near the Rotunda', async () => {
    const h = buildVaultHarness();
    h.player.teleport([60, 0, 60]);
    h.context.variableUpdate(DT, 'east');
    expect(h.context.currentState).toBe('dormant');
    h.player.teleport([6, 0, -6]);
    h.context.variableUpdate(DT, 'rotunda');
    await h.context.ensureBuilt();
    expect(h.context.currentState).toBe('ready');
    const mid = sampleAt(route.samples, 150);
    h.player.teleport([mid.x, mid.y, mid.z]);
    expect(h.context.release('test')).toBe(false);
    expect(h.context.currentState).toBe('ready');
    expect(h.context.release('forced', true)).toBe(true);
    h.context.dispose();
  });

  it('derives under-bridge volumetric glow uniforms from WORLDSVAULT_ROUTE and scopes to Geode space', async () => {
    const { createVaultUniforms, applyLookUniforms } = await import('../src/world/worldsvault/vaultShaders');
    const { vaultLookFor } = await import('../src/world/worldsvault/vaultLook');
    const u = createVaultUniforms();
    const expectedStart = [
      WORLDSVAULT_ROUTE.portal.x + WORLDSVAULT_ROUTE.frameBOffset[0],
      WORLDSVAULT_ROUTE.portal.y + WORLDSVAULT_ROUTE.frameBOffset[1],
      WORLDSVAULT_ROUTE.portal.z + WORLDSVAULT_ROUTE.frameBOffset[2],
    ];
    expect(u.uBridgeStart.value.toArray()).toEqual(expectedStart);
    expect(u.uBridgeEnd.value.toArray()).toEqual([...WORLDSVAULT_ROUTE.geodeCenterWorld]);
    for (const tier of ['low', 'medium', 'high'] as const) {
      const look = vaultLookFor(tier);
      applyLookUniforms(u, look);
      expect(u.uUnderGlow.value.w).toBeCloseTo(look.underbridgeGlowStrength, 5);
    }
    const { readFileSync } = await import('node:fs');
    const shaderSrc = readFileSync('src/world/worldsvault/vaultShaders.ts', 'utf8');
    expect(shaderSrc).toContain('if (uSpace > 0.5 && dist > 1.0 && uUnderGlow.w > 0.001)');
  });
});
