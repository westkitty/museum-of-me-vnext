import { describe, expect, it, beforeAll } from 'vitest';
import * as THREE from 'three';
import { ResourceScope } from '../src/assets/ResourceScope';
import { CrystalSoup, forgeRng, fracturedMass, quartzSolid } from '../src/world/worldsvault/crystalForge';
import { FRAME_A_TUNNEL_END_S, FRAME_B_TUNNEL_START_S, WORLDSVAULT_ROUTE, WORLDSVAULT_SPEC, nearestSampleXZ, sampleAt } from '../src/world/worldsvault/routeSpec';
import { TUNNEL_HEADROOM, buildVaultVisualSteps, growTunnelCrystals, planFacets, type VaultVisualBuild } from '../src/world/worldsvault/vaultGeometry';
import { vaultLookFor } from '../src/world/worldsvault/vaultLook';
import { createVaultUniforms } from '../src/world/worldsvault/vaultShaders';

/**
 * WorldsVault crystalline uplift: morphology, determinism, seam identity and
 * containment. The ray tests run against the actually built meshes, so any
 * visual geometry that obstructs the walking line (or a floor that is not
 * drawn under it) fails here, whatever produced it.
 */

describe('crystal morphology engine', () => {
  it('builds closed, planar, quartz-terminated solids deterministically', () => {
    const a = quartzSolid(forgeRng(42), { radius: 1, length: 4, chips: 2, bevel: 0.05 });
    const b = quartzSolid(forgeRng(42), { radius: 1, length: 4, chips: 2, bevel: 0.05 });
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    // Every face is planar: all its vertices lie on the plane of its normal.
    for (const f of a.faces) {
      const d0 = f.n[0] * f.v[0][0] + f.n[1] * f.v[0][1] + f.n[2] * f.v[0][2];
      for (const p of f.v) expect(Math.abs(f.n[0] * p[0] + f.n[1] * p[1] + f.n[2] * p[2] - d0)).toBeLessThan(1e-6);
    }
    // Closed convex solid: positive volume by the divergence theorem.
    let vol = 0;
    for (const f of a.faces) for (let i = 1; i < f.v.length - 1; i++) {
      const [p, q, r] = [f.v[0], f.v[i], f.v[i + 1]];
      const c = [(q[1] - p[1]) * (r[2] - p[2]) - (q[2] - p[2]) * (r[1] - p[1]), (q[2] - p[2]) * (r[0] - p[0]) - (q[0] - p[0]) * (r[2] - p[2]), (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])];
      vol += (Math.sign(c[0] * f.n[0] + c[1] * f.n[1] + c[2] * f.n[2]) * (p[0] * c[0] + p[1] * c[1] + p[2] * c[2])) / 6;
    }
    expect(vol).toBeGreaterThan(0.5);
    // A pointed quartz carries rhombohedral termination faces inclined 51.8° to the c-axis
    // (six, or five when a small z face is suppressed, as in natural quartz).
    const plain = quartzSolid(forgeRng(7), { radius: 1, length: 5 });
    const crown = plain.faces.filter((f) => f.kind === 1);
    expect(crown.length).toBeGreaterThanOrEqual(5);
    for (const f of crown) expect(Math.acos(f.n[1]) * 180 / Math.PI).toBeCloseTo(51.8, 1);
    expect(fracturedMass(forgeRng(3), { width: 3, height: 2, depth: 2 }).faces.length).toBeGreaterThan(8);
  });

  it('seeds tunnel crystals per metre: identical however the range is chunked (seam identity)', () => {
    const whole = new CrystalSoup();
    growTunnelCrystals(whole, FRAME_B_TUNNEL_START_S, FRAME_A_TUNNEL_END_S, 1);
    const parts = new CrystalSoup();
    const mid = Math.round((FRAME_B_TUNNEL_START_S + FRAME_A_TUNNEL_END_S) / 2);
    growTunnelCrystals(parts, FRAME_B_TUNNEL_START_S, mid, 1);
    growTunnelCrystals(parts, mid, FRAME_A_TUNNEL_END_S, 1);
    expect(parts.crystals).toBe(whole.crystals);
    expect(parts.positions).toEqual(whole.positions);
    expect(whole.crystals).toBeGreaterThan(50);
  });

  it('keeps every tunnel crystal out of the walkable lane up to head height', () => {
    const soup = new CrystalSoup();
    growTunnelCrystals(soup, 0, WORLDSVAULT_ROUTE.length, 1);
    expect(soup.crystals).toBeGreaterThan(500);
    let worst = 0;
    for (let i = 0; i < soup.positions.length; i += 3) {
      const [x, y, z] = [soup.positions[i], soup.positions[i + 1], soup.positions[i + 2]];
      const hit = nearestSampleXZ(x, z);
      const v = y - hit.sample.y;
      if (Math.abs(hit.lateral) < hit.sample.halfWidth - 0.1 && v > -0.4 && v < TUNNEL_HEADROOM - 0.05) {
        worst = Math.max(worst, hit.sample.halfWidth - Math.abs(hit.lateral));
      }
    }
    expect(worst).toBe(0);
  });
});

describe('built WorldsVault visuals: the walking line is clear and floored', () => {
  let visuals: VaultVisualBuild;
  let scope: ResourceScope;
  const ray = new THREE.Raycaster();
  let meshes: THREE.Mesh[] = [];
  let solidMeshes: THREE.Mesh[] = [];

  beforeAll(() => {
    scope = new ResourceScope('worldsvault-crystal-test');
    const steps = buildVaultVisualSteps(scope, createVaultUniforms(), vaultLookFor('high'));
    let r = steps.next();
    while (!r.done) r = steps.next();
    visuals = r.value;
    visuals.root.updateMatrixWorld(true);
    meshes = [];
    visuals.root.traverse((o) => { if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh); });
    // Threads are additive glow ribbons lying on the walls and sparks are
    // transient additive streaks: neither obstructs.
    solidMeshes = meshes.filter((m) => !/threads|veins|sparks/.test(m.name));
    for (const m of meshes) (m.material as THREE.Material).side = THREE.DoubleSide;
    return () => scope.dispose();
  }, 120_000);

  const blocked = (from: THREE.Vector3, to: THREE.Vector3, exclude: RegExp | null = null): string | null => {
    const d = to.clone().sub(from);
    const len = d.length();
    ray.set(from, d.normalize());
    ray.far = len;
    const hits = ray.intersectObjects(solidMeshes.filter((m) => !exclude || !exclude.test(m.name)), false);
    return hits.length ? `${hits[0].object.name} at ${hits[0].point.toArray().map((v) => v.toFixed(2)).join(',')}` : null;
  };

  it('tunnel: nothing drawn across the lane, in either frame', () => {
    const problems: string[] = [];
    const off = WORLDSVAULT_ROUTE.frameBOffset;
    const check = (s: number, o: readonly number[]) => {
      const a = sampleAt(WORLDSVAULT_ROUTE.samples, s);
      const b = sampleAt(WORLDSVAULT_ROUTE.samples, s + 1);
      for (const lat of [0, -(a.halfWidth - 0.6), a.halfWidth - 0.6]) {
        for (const h of [0.45, 1.0, 1.75]) {
          const from = new THREE.Vector3(a.x + a.rightX * lat + o[0], a.y + h + o[1], a.z + a.rightZ * lat + o[2]);
          const to = new THREE.Vector3(b.x + b.rightX * lat + o[0], b.y + h + o[1], b.z + b.rightZ * lat + o[2]);
          const why = blocked(from, to);
          if (why) problems.push(`s=${s.toFixed(0)} lat=${lat.toFixed(1)} h=${h}: ${why}`);
        }
      }
    };
    for (let s = 3; s < FRAME_A_TUNNEL_END_S - 1; s += 1) check(s, [0, 0, 0]);
    for (let s = FRAME_B_TUNNEL_START_S + 1; s < WORLDSVAULT_ROUTE.length - 1; s += 1) check(s, off);
    expect(problems.slice(0, 10)).toEqual([]);
  }, 120_000);

  it('causeway and platform: clear to the plinth, with a drawn deck under every step', () => {
    const problems: string[] = [];
    const p = WORLDSVAULT_ROUTE.portal;
    const o = WORLDSVAULT_ROUTE.frameBOffset;
    const g = WORLDSVAULT_ROUTE.geodeCenterWorld;
    const y = p.y + o[1];
    const toCentre = Math.hypot(g[0] - (p.x + o[0]), g[2] - (p.z + o[2]));
    const halfW = WORLDSVAULT_SPEC.vault.causewayWidth / 2;
    for (let along = 0.5; along < toCentre - 2; along += 1) {
      for (const lat of [-(halfW - 0.5), 0, halfW - 0.5]) {
        const at = (a: number, h: number) => new THREE.Vector3(p.x + o[0] + p.dirX * a + p.rightX * lat, y + h, p.z + o[2] + p.dirZ * a + p.rightZ * lat);
        for (const h of [0.45, 1.0, 1.75]) {
          const why = blocked(at(along, h), at(along + 1, h), /plinth/);
          if (why) problems.push(`along=${along} lat=${lat} h=${h}: ${why}`);
        }
        // A visible floor lies directly under the walker.
        const down = at(along + 0.5, 1.0);
        ray.set(down, new THREE.Vector3(0, -1, 0));
        ray.far = 1.2;
        if (!ray.intersectObjects(solidMeshes, false).length) problems.push(`no deck drawn under along=${along + 0.5} lat=${lat}`);
      }
    }
    expect(problems.slice(0, 10)).toEqual([]);
  }, 120_000);

  it('the tunnel floor is drawn under the walker along the whole route', () => {
    const missing: string[] = [];
    for (let s = 2.5; s < WORLDSVAULT_ROUTE.length - 0.5; s += 2) {
      const a = sampleAt(WORLDSVAULT_ROUTE.samples, s);
      const o = s > FRAME_A_TUNNEL_END_S - 2 ? WORLDSVAULT_ROUTE.frameBOffset : [0, 0, 0];
      ray.set(new THREE.Vector3(a.x + o[0], a.y + 1 + o[1], a.z + o[2]), new THREE.Vector3(0, -1, 0));
      ray.far = 1.6;
      if (!ray.intersectObjects(solidMeshes, false).length) missing.push(`s=${s}`);
    }
    expect(missing).toEqual([]);
  }, 120_000);

  it('no crystal stands in the visitor volume of the causeway or platform', () => {
    const vault = WORLDSVAULT_SPEC.vault;
    const p = WORLDSVAULT_ROUTE.portal;
    const g = WORLDSVAULT_ROUTE.geodeCenterWorld;
    const crystals = meshes.filter((m) => /crystals/.test(m.name));
    let bad = 0;
    const v = new THREE.Vector3();
    for (const m of crystals) {
      const pos = m.geometry.getAttribute('position');
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
        const lx = v.x - g[0];
        const ly = v.y - g[1];
        const lz = v.z - g[2];
        if (ly < -0.05 || ly > vault.safetyWallHeight) continue;
        const along = -(lx * p.dirX + lz * p.dirZ);
        const lat = Math.abs(lx * p.dirZ - lz * p.dirX);
        const onCauseway = along > 0 && along < vault.shellRadius && lat < vault.causewayWidth / 2 + 0.4;
        const onPlatform = Math.hypot(lx, lz) < vault.platformRadius + 0.45;
        if (onCauseway || onPlatform) bad++;
      }
    }
    expect(bad).toBe(0);
  });

  it('every cinematic facet stays visible from the platform (no crystal in its sightlines)', () => {
    const g = WORLDSVAULT_ROUTE.geodeCenterWorld;
    const eye = new THREE.Vector3(g[0], g[1] + 1.6, g[2]);
    const crystals = meshes.filter((m) => /crystals/.test(m.name));
    const blockedLines: string[] = [];
    for (const f of planFacets()) {
      const targets = [f.center, ...f.vertices.map((v) => [f.center[0] + (v[0] - f.center[0]) * 0.75, f.center[1] + (v[1] - f.center[1]) * 0.75, f.center[2] + (v[2] - f.center[2]) * 0.75])];
      for (const t of targets) {
        const to = new THREE.Vector3(t[0] + g[0], t[1] + g[1], t[2] + g[2]);
        const d = to.clone().sub(eye);
        ray.set(eye, d.clone().normalize());
        ray.far = d.length() - 3;
        const hit = ray.intersectObjects(crystals, false)[0];
        if (hit) blockedLines.push(`facet ${f.id}: ${hit.object.name} at ${hit.distance.toFixed(1)} m`);
      }
    }
    // Allow at most a grazing sliver at one sample line in total.
    expect(blockedLines.length, blockedLines.join('\n')).toBeLessThanOrEqual(1);
  });

  it('sixteen facets, one plinth, and every resource owned by the build scope', () => {
    expect(visuals.facets.length).toBe(16);
    expect(visuals.plinth.name).toBe('worldsvault:plinth');
    const geometries = new Set<THREE.BufferGeometry>();
    visuals.root.traverse((o) => { if ((o as THREE.Mesh).isMesh) geometries.add((o as THREE.Mesh).geometry); });
    // Every geometry and material is tracked (the scope disposes it on release).
    expect(scope.size).toBeGreaterThanOrEqual(geometries.size + visuals.materials.length);
    expect(visuals.crystals).toBeGreaterThan(2000);
  });
});
