import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { ResourceScope } from '../src/assets/ResourceScope';
import { Passport, PASSPORT_KEY } from '../src/state/Passport';
import { GreenhouseMemoryTrail, sampleGreenhouseMemoryTrail } from '../src/world/exterior/GreenhouseMemoryTrail';
import { LivingMuseumReveals } from '../src/world/exterior/LivingMuseumReveals';
import { GREENHOUSE_FLOWER_CENTER, ROOF_GREENHOUSE_DOOR, ROOF_WAYPOINTS } from '../src/world/exterior/rooftopLayout';

const mesh = (trail: GreenhouseMemoryTrail, name: string) =>
  trail.root.getObjectByName(name) as THREE.InstancedMesh;

function memoryStorage(): Storage {
  const values = new Map<string, string>();
  return {
    get length() { return values.size; },
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => { values.set(key, value); },
    removeItem: key => { values.delete(key); },
    key: index => [...values.keys()][index] ?? null,
    clear: () => { values.clear(); },
  };
}

function mount(storage: Storage) {
  // This is the same bloom parent and Passport sync used by ExteriorRooftop.
  const scope = new ResourceScope('w05-trail-test');
  const passport = new Passport(storage);
  const bloom = new THREE.Group();
  const trail = new GreenhouseMemoryTrail(scope);
  bloom.add(trail.root);
  const reveals = new LivingMuseumReveals(scope, new THREE.Group(), bloom);
  reveals.connect(passport);
  return {
    scope, passport, bloom, trail,
    update: (seconds: number, eye = ROOF_WAYPOINTS.greenhouseDoor, quiet = false) =>
      trail.update(seconds, eye, quiet, bloom.visible),
    dispose: () => { reveals.dispose(); scope.dispose(); },
  };
}

describe('W05 walk-edge memory trail', () => {
  it('uses only the existing stamp, installs once, reconstructs after reload and hides on Passport clear', () => {
    const storage = memoryStorage();
    const first = mount(storage);
    const pollen = mesh(first.trail, 'greenhouse-memory-drifting-pollen');
    first.update(0.1);
    expect(first.bloom.visible).toBe(false);
    expect(pollen.visible).toBe(false);
    first.passport.recordExit('W05', false);
    expect(first.bloom.visible).toBe(false);
    first.passport.recordExit('W05', true, 1_797_500_000_000);
    first.passport.recordExit('W05', true, 1_797_500_000_001);
    expect(first.bloom.visible).toBe(true);
    expect(first.bloom.children).toEqual([first.trail.root]);
    expect(first.passport.earnedCount).toBe(1);
    const saved = storage.getItem(PASSPORT_KEY);
    first.update(0.1);
    expect(pollen.visible).toBe(true);
    expect(storage.getItem(PASSPORT_KEY)).toBe(saved);
    first.dispose();

    const reloaded = mount(storage);
    expect(reloaded.bloom.visible).toBe(true);
    expect(reloaded.bloom.children).toEqual([reloaded.trail.root]);
    reloaded.passport.clear();
    reloaded.update(0.1);
    expect(reloaded.bloom.visible).toBe(false);
    expect(mesh(reloaded.trail, 'greenhouse-memory-drifting-pollen').visible).toBe(false);
    reloaded.dispose();
    expect(reloaded.scope.size).toBe(0);
  });

  it('keeps quiet flecks identical, hides airborne motes in reduced motion, and culls their update away from the roof', () => {
    const stage = mount(memoryStorage());
    stage.passport.recordExit('W05', true);
    const flecks = mesh(stage.trail, 'greenhouse-memory-still-seed-flecks');
    const pollen = mesh(stage.trail, 'greenhouse-memory-drifting-pollen');
    expect(flecks.count).toBe(16);
    expect(pollen.count).toBe(6);
    const still = Array.from(flecks.instanceMatrix.array);
    stage.update(0.1);
    const before = Array.from(pollen.instanceMatrix.array);
    stage.update(0.1);
    expect(Array.from(pollen.instanceMatrix.array)).not.toEqual(before);
    stage.update(0.1, ROOF_WAYPOINTS.greenhouseDoor, true);
    const quiet = Array.from(pollen.instanceMatrix.array);
    stage.update(0.1, ROOF_WAYPOINTS.greenhouseDoor, true);
    expect(pollen.visible).toBe(false);
    expect(flecks.visible).toBe(true);
    expect(Array.from(flecks.instanceMatrix.array)).toEqual(still);
    expect(Array.from(pollen.instanceMatrix.array)).toEqual(quiet);
    stage.update(0.1, [-26, 2, 21]);
    expect(pollen.visible).toBe(false);
    expect(Array.from(pollen.instanceMatrix.array)).toEqual(quiet);
    stage.update(0.1);
    expect(pollen.visible).toBe(true);
    stage.dispose();
  });

  it('leaves the threshold and collar unrouted and contributes no ray hits or blocking affordance', () => {
    const stage = mount(memoryStorage());
    const [flowerX, , flowerZ] = GREENHOUSE_FLOWER_CENTER;
    expect(sampleGreenhouseMemoryTrail(-1)).toEqual(sampleGreenhouseMemoryTrail(0));
    expect(sampleGreenhouseMemoryTrail(NaN)).toEqual(sampleGreenhouseMemoryTrail(0));
    expect(sampleGreenhouseMemoryTrail(2)).toEqual(sampleGreenhouseMemoryTrail(1));
    for (let n = 0; n <= 24; n++) {
      const [x, y, z] = sampleGreenhouseMemoryTrail(n / 24);
      expect(z).toBeLessThan(ROOF_GREENHOUSE_DOOR.z - 0.70);
      expect(z).toBeGreaterThan(flowerZ + 4.4);
      expect(x - flowerX).toBeGreaterThan(0.7);
      expect(x - flowerX).toBeLessThan(1.05);
      expect(y).toBe(ROOF_WAYPOINTS.greenhouseDoor[1]);
    }
    const [x, y, z] = sampleGreenhouseMemoryTrail(0);
    stage.trail.root.updateMatrixWorld(true);
    const ray = new THREE.Raycaster(new THREE.Vector3(x, y + 3, z), new THREE.Vector3(0, -1, 0));
    expect(ray.intersectObjects(stage.trail.root.children, true)).toEqual([]);
    stage.dispose();
  });
});
