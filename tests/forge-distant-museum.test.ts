import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { ResourceScope } from '../src/assets/ResourceScope';
import { Passport } from '../src/state/Passport';
import { evaluatePrismaticCourtyard, planSkyProcessionCrossings } from '../src/next50/worldLabsB';
import { CollisionWorld } from '../src/world/CollisionWorld';
import { DistantMuseumReveals, ARRIVAL_PRISMS, HERO_RETURN_ANCHOR } from '../src/world/exterior/DistantMuseumReveals';
import { ExteriorLighthouse } from '../src/world/exterior/ExteriorLighthouse';
import { distanceToPaths, isSiteLand, LIGHTHOUSE_PENINSULA_CENTER, OBSERVATORY_CENTER, PIER_JUNCTION } from '../src/world/exterior/IslandSiteLayout';
import { LivingMuseumReveals } from '../src/world/exterior/LivingMuseumReveals';
import { ENTRANCE_PORTAL_Z } from '../src/world/layout';

describe('Distant Museum exterior mounts', () => {
  it('reads only completed exit state and leaves the sky, optics, and coast reset-safe', () => {
    const scope = new ResourceScope('distant-reveals-fixture');
    const passport = new Passport(null);
    const lighthouse = new ExteriorLighthouse(scope, new CollisionWorld());
    const distant = new DistantMuseumReveals(scope, lighthouse.group);
    const reveal = new LivingMuseumReveals(scope, new THREE.Group(), new THREE.Group(), distant);
    reveal.connect(passport);
    for (const id of ['W06', 'W08', 'W09', 'L01'] as const) passport.recordExit(id, false, 1);
    expect(distant.root.children).toHaveLength(0);

    passport.recordExit('W06', true, 2);
    const sky = distant.root.getObjectByName('forge-w06-sky-procession')!;
    expect(sky.children).toHaveLength(3);
    expect(planSkyProcessionCrossings(undefined, { durationSec: 120, stepSec: 0.1 }).ok).toBe(true);
    const north = [0, 1.65, ENTRANCE_PORTAL_Z + 25] as const;
    reveal.update(0.1, true, north);
    const still = sky.children[0].position.clone();
    reveal.update(0.1, true, north);
    expect(sky.children[0].position.equals(still)).toBe(true);
    reveal.update(0.1, false, north);
    expect(sky.children[0].position.equals(still)).toBe(false);

    passport.recordExit('W08', true, 3);
    const walk = [[-22, 1.65, ENTRANCE_PORTAL_Z + 25], north, [22, 1.65, ENTRANCE_PORTAL_Z + 25]] as const;
    expect(evaluatePrismaticCourtyard(walk, ARRIVAL_PRISMS).ok).toBe(true);
    const red = distant.root.getObjectByName('west-prism')!.children[0] as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
    reveal.update(0.1, false, walk[0]);
    const bright = red.material.opacity;
    reveal.update(0.1, false, north);
    expect(bright).toBeGreaterThan(red.material.opacity);

    passport.recordExit('W09', true, 4);
    const stars = distant.root.getObjectByName('forge-w09-celestial-resurrection')!;
    reveal.update(0.1, false, north);
    expect(stars.visible).toBe(false);
    reveal.update(0.1, false, [OBSERVATORY_CENTER[0], 4.15, OBSERVATORY_CENTER[2]]);
    expect(stars.visible).toBe(true);
    reveal.update(0.1, false, [OBSERVATORY_CENTER[0] + 25, 4.15, OBSERVATORY_CENTER[2]]);
    expect(stars.visible).toBe(false);

    const beam = lighthouse.group.getObjectByName('lighthouse-beam-fore') as typeof red;
    const baseline = beam.material.opacity;
    passport.recordExit('L01', true, 5);
    passport.recordExit('L01', true, 6);
    expect(passport.earnedCount).toBe(3);
    expect(beam.material.opacity).toBeGreaterThan(baseline);
    expect(0.361).toBeGreaterThan(beam.material.opacity);
    const animal = distant.root.getObjectByName('forge-l01-offshore-guardian')!;
    expect(isSiteLand(animal.position.x, animal.position.z)).toBe(false);
    const turret = lighthouse.group.getObjectByName('lighthouse-fresnel-turret')!;
    turret.rotation.y = Math.atan2(animal.position.x - LIGHTHOUSE_PENINSULA_CENTER[0], animal.position.z - LIGHTHOUSE_PENINSULA_CENTER[2]);
    reveal.update(0.1, false, north);
    const deep = animal.position.y;
    reveal.update(0.1, true, north);
    expect(animal.position.y).toBeGreaterThan(deep);
    expect(distant.root.children).toHaveLength(4);
    passport.clear();
    expect(beam.material.opacity).toBe(baseline);
    expect(distant.root.children.every(child => !child.visible)).toBe(true);
    reveal.dispose();
    scope.dispose();
  });

  it("mounts Hero's Return only from the earned W10 stamp, on land beside the pier path, reset-safe", () => {
    const scope = new ResourceScope('hero-return-fixture');
    const passport = new Passport(null);
    const lighthouse = new ExteriorLighthouse(scope, new CollisionWorld());
    const distant = new DistantMuseumReveals(scope, lighthouse.group);
    const reveal = new LivingMuseumReveals(scope, new THREE.Group(), new THREE.Group(), distant);
    reveal.connect(passport);
    // A visit without completion earns nothing and mounts nothing.
    passport.recordExit('W10', false, 1);
    expect(distant.root.getObjectByName('forge-w10-heros-return')).toBeUndefined();

    passport.recordExit('W10', true, 2);
    const hero = distant.root.getObjectByName('forge-w10-heros-return')!;
    expect(hero.visible).toBe(true);
    expect(hero.position.toArray()).toEqual([...HERO_RETURN_ANCHOR]);
    expect(HERO_RETURN_ANCHOR).toEqual([PIER_JUNCTION[0] + 6, -0.5, PIER_JUNCTION[1] + 8]);
    expect(isSiteLand(HERO_RETURN_ANCHOR[0], HERO_RETURN_ANCHOR[2])).toBe(true);
    // Beside, not on, the visitor path: no route or collider is claimed.
    expect(distanceToPaths(HERO_RETURN_ANCHOR[0], HERO_RETURN_ANCHOR[2])).toBeGreaterThan(3);
    for (const name of ['forge-w10-stone-memorial', 'forge-w10-cedar', 'forge-w10-banner-west', 'forge-w10-banner-east']) {
      expect(hero.getObjectByName(name), name).toBeDefined();
    }
    let meshes = 0;
    hero.traverseVisible((obj) => { if (obj instanceof THREE.Mesh) meshes++; });
    expect(meshes).toBeGreaterThan(10);

    // Revisit/re-earn is idempotent: one memorial, one stamp.
    passport.recordExit('W10', true, 3);
    expect(passport.earnedCount).toBe(1);
    expect(distant.root.children.filter(child => child.name === 'forge-w10-heros-return')).toHaveLength(1);

    // Quiet holds the banners still; normal mode sways them.
    const eye = [0, 1.65, PIER_JUNCTION[1]] as const;
    reveal.update(0.5, true, eye);
    const cloth = hero.getObjectByName('forge-w10-banner-west')!.getObjectByName('forge-w10-banner-cloth')!;
    expect(cloth.rotation.z).toBe(0);
    expect(cloth.rotation.y).toBe(0);
    reveal.update(0.5, false, eye);
    reveal.update(0.5, false, eye);
    expect(Math.abs(cloth.rotation.z) + Math.abs(cloth.rotation.y)).toBeGreaterThan(0);
    reveal.update(0.1, true, eye);
    expect(cloth.rotation.z).toBe(0);

    passport.clear();
    expect(hero.visible).toBe(false);
    reveal.dispose();
    scope.dispose();
  });
});
