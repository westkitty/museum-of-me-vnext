import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { ResourceScope } from '../src/assets/ResourceScope';
import { lecternCards } from '../src/content/lecternCards';
import { Passport } from '../src/state/Passport';
import { lagoonWaterClearance } from '../src/world/exterior/IslandSiteLayout';
import { exteriorRevealState, LivingMuseumReveals, makeImpossibleBloom } from '../src/world/exterior/LivingMuseumReveals';
import { ROOF_GREENHOUSE_DOOR, ROOF_GREENHOUSE_SHELL } from '../src/world/exterior/rooftopLayout';
import { STAMPED_WORLD_IDS } from '../src/world/pocket/types';

function syntheticStorage(): Storage {
  const values = new Map<string, string>();
  return {
    get length() { return values.size; },
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
    removeItem: (key: string) => { values.delete(key); },
    key: (index: number) => [...values.keys()][index] ?? null,
    clear: () => values.clear(),
  };
}

describe('Forge exterior reveals', () => {
  it('only completed returns unlock each effect; repeating and abandoning cannot add one', () => {
    const passport = new Passport(null);
    const scope = new ResourceScope('forge-reveal-test');
    const bloom = new THREE.Group();
    const reveal = new LivingMuseumReveals(scope, new THREE.Group(), bloom);
    reveal.connect(passport);
    expect(bloom.visible).toBe(false);
    expect(reveal.root.children).toHaveLength(0);
    passport.recordExit('W01', false);
    expect(reveal.root.children).toHaveLength(0);
    expect(exteriorRevealState(passport).worlds[0]).toMatchObject({ id: 'W01', visited: true, complete: false });
    passport.recordExit('W03', true);
    passport.recordExit('W03', true);
    expect(reveal.root.children.map(child => child.name)).toEqual(['forge-w03-mechanical-heartbeat']);
    passport.recordExit('W05', true);
    expect(bloom.visible).toBe(true);
    passport.recordExit('W01', true);
    expect(reveal.root.children).toHaveLength(2);
    expect(reveal.root.getObjectByName('watery-sea-turtle')).toBeDefined();
    passport.clear();
    expect(bloom.visible).toBe(false);
    expect(reveal.root.children.every(child => !child.visible)).toBe(true);
    reveal.dispose();
    scope.dispose();
  });

  it('rebuilds all existing reveal state after reload, leaves L01 separate, and keeps motion optional', () => {
    const storage = syntheticStorage();
    const first = new Passport(storage);
    for (const id of STAMPED_WORLD_IDS) first.recordExit(id, true);
    expect(exteriorRevealState(first).allComplete).toBe(false);
    first.recordExit('L01', true);
    const passport = new Passport(storage);
    expect(passport.earnedCount).toBe(10);
    expect(exteriorRevealState(passport).allComplete).toBe(true);
    const scope = new ResourceScope('forge-reveal-reload');
    const reveal = new LivingMuseumReveals(scope, new THREE.Group(), new THREE.Group());
    reveal.connect(passport);
    const whale = reveal.root.getObjectByName('watery-whale')!;
    const left = reveal.root.getObjectByName('west-heartbeat-window') as THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
    const right = reveal.root.getObjectByName('east-heartbeat-window') as typeof left;
    reveal.update(0.08, true);
    const still = whale.position.clone();
    expect(left.material.opacity).toBe(right.material.opacity);
    reveal.update(0.08, true);
    expect(whale.position.equals(still)).toBe(true);
    reveal.update(0.1, false);
    expect(whale.position.equals(still)).toBe(false);
    expect(left.material.opacity).not.toBe(right.material.opacity);
    expect(lagoonWaterClearance(94, 0)).toBeGreaterThan(17);
    reveal.dispose();
    scope.dispose();
  });

  it('keeps foliage localized to existing greenhouse perimeters and away from the south door', () => {
    const scope = new ResourceScope('forge-bloom-envelope');
    const { minX, maxX, minZ } = ROOF_GREENHOUSE_SHELL;
    const { minX: doorMin, maxX: doorMax, z: doorZ } = ROOF_GREENHOUSE_DOOR;
    const root = makeImpossibleBloom(scope, [[minX + 0.72, 19.05, 15.1], [maxX - 0.72, 19.05, 15.1], [-26, 19.05, minZ + 0.72]]);
    expect(root.children).toHaveLength(2);
    expect(root.visible).toBe(false);
    for (const child of root.children) {
      const mesh = child as THREE.InstancedMesh;
      const matrix = new THREE.Matrix4();
      const position = new THREE.Vector3();
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, matrix);
        position.setFromMatrixPosition(matrix);
        expect(position.z + 1 >= doorZ - 1 && position.x + 1 > doorMin && position.x - 1 < doorMax).toBe(false);
      }
    }
    scope.dispose();
  });

  it('uses the current exhibit copy as three separated large-print cards', () => {
    const cards = lecternCards({ problem: 'Problem text', made: 'Making text', interaction: 'Try text' });
    expect(cards.map(c => c.text)).toEqual(['Problem text', 'Making text', 'Try text']);
  });
});
