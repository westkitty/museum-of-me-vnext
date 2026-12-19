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

const exteriorRewards = (reveal: LivingMuseumReveals) =>
  reveal.root.children.filter(child => !child.name.startsWith('forge-foreshadow-'));

describe('Forge exterior reveals', () => {
  it('only completed returns unlock each effect; repeating and abandoning cannot add one', () => {
    const passport = new Passport(null);
    const scope = new ResourceScope('forge-reveal-test');
    const bloom = new THREE.Group();
    const reveal = new LivingMuseumReveals(scope, new THREE.Group(), bloom);
    reveal.connect(passport);
    expect(bloom.visible).toBe(false);
    expect(exteriorRewards(reveal)).toHaveLength(0);
    passport.recordExit('W01', false);
    expect(exteriorRewards(reveal)).toHaveLength(0);
    expect(exteriorRevealState(passport).worlds[0]).toMatchObject({ id: 'W01', visited: true, complete: false });
    passport.recordExit('W03', true);
    passport.recordExit('W03', true);
    expect(exteriorRewards(reveal).map(child => child.name)).toEqual(['forge-w03-mechanical-heartbeat']);
    passport.recordExit('W05', true);
    expect(bloom.visible).toBe(true);
    passport.recordExit('W01', true);
    expect(exteriorRewards(reveal)).toHaveLength(2);
    expect(reveal.root.getObjectByName('watery-sea-turtle')).toBeDefined();
    passport.clear();
    expect(bloom.visible).toBe(false);
    expect(exteriorRewards(reveal).every(child => !child.visible)).toBe(true);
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
    const inlays = reveal.root.getObjectByName('forge-w03-mechanical-heartbeat')!.children.filter(child => child.name.endsWith('-inlay')) as typeof left[];
    expect(inlays).toHaveLength(2);
    reveal.update(0.08, true);
    expect(inlays[0].material.opacity).toBe(inlays[1].material.opacity);
    const still = whale.position.clone();
    expect(left.material.opacity).toBe(right.material.opacity);
    reveal.update(0.08, true);
    expect(whale.position.equals(still)).toBe(true);
    reveal.update(0.1, false);
    expect(whale.position.equals(still)).toBe(false);
    expect(left.material.opacity).not.toBe(right.material.opacity);
    reveal.update(0.1, false);
    expect(inlays[0].material.opacity).not.toBe(inlays[1].material.opacity);
    expect(lagoonWaterClearance(94, 0)).toBeGreaterThan(17);
    reveal.dispose();
    scope.dispose();
  });

  it('links the two W03 dial faces to the same motion-free fallback and reuses their geometry', () => {
    const passport = new Passport(null);
    const scope = new ResourceScope('forge-linked-w03-dials');
    const reveal = new LivingMuseumReveals(scope, new THREE.Group(), new THREE.Group());
    reveal.connect(passport);
    expect(reveal.root.getObjectByName('forge-w03-clock-dial-left')).toBeUndefined();
    passport.recordExit('W03', true);
    const left = reveal.root.getObjectByName('forge-w03-clock-dial-left')!;
    const right = reveal.root.getObjectByName('forge-w03-clock-dial-right')!;
    expect((left.children[0] as THREE.Mesh).geometry).toBe((right.children[0] as THREE.Mesh).geometry);
    expect((left.children[2] as THREE.InstancedMesh).count).toBe(12);
    const angles = () => [left, right].map(face =>
      ['forge-w03-minute', 'forge-w03-hour'].map(name => face.getObjectByName(name)!.rotation.z),
    );
    const idle = angles();
    expect(idle[0]).toEqual(idle[1]);
    reveal.update(0.1, false);
    const moving = angles();
    expect(moving[0]).toEqual(moving[1]);
    expect(moving[0]).not.toEqual(idle[0]);
    expect((idle[0][0] - moving[0][0]) / (idle[0][1] - moving[0][1])).toBeCloseTo(12);
    reveal.update(0.1, true);
    expect(angles()).toEqual(idle);
    reveal.update(0.1, true);
    expect(angles()).toEqual(idle);
    passport.clear();
    expect(reveal.root.getObjectByName('forge-w03-mechanical-heartbeat')!.visible).toBe(false);
    reveal.dispose();
    scope.dispose();
    expect(scope.size).toBe(0);
  });

  it('keeps foliage localized to existing greenhouse perimeters and away from the south door', () => {
    const scope = new ResourceScope('forge-bloom-envelope');
    const { minX, maxX, minZ } = ROOF_GREENHOUSE_SHELL;
    const { minX: doorMin, maxX: doorMax, z: doorZ } = ROOF_GREENHOUSE_DOOR;
    const root = makeImpossibleBloom(scope, [[minX + 0.72, 19.05, 15.1], [maxX - 0.72, 19.05, 15.1], [-26, 19.05, minZ + 0.72]]);
    expect(root.children).toHaveLength(2);
    expect(root.visible).toBe(false);
    expect((root.getObjectByName('forge-w05-perimeter-leaf-canopy') as THREE.InstancedMesh).count).toBe(15);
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

  it('mounts one prehistoric echo on a completed return and restores its quiet fallback after reload', () => {
    const storage = syntheticStorage();
    const passport = new Passport(storage);
    const scope = new ResourceScope('forge-fern-echo');
    const reveal = new LivingMuseumReveals(scope, new THREE.Group(), new THREE.Group());
    reveal.connect(passport);
    passport.recordExit('W02', false);
    expect(exteriorRewards(reveal)).toHaveLength(0);
    passport.recordExit('W02', true);
    passport.recordExit('W02', true);
    expect(exteriorRewards(reveal).map(child => child.name)).toEqual(['forge-w02-echoes-of-prehistory']);
    const echo = exteriorRewards(reveal)[0];
    reveal.update(0.1, true);
    const still = echo.position.clone();
    for (let frame = 0; frame < 15; frame++) reveal.update(0.1, true);
    expect(echo.position.equals(still)).toBe(true);
    for (let frame = 0; frame < 15; frame++) reveal.update(0.1, false);
    expect(echo.position.equals(still)).toBe(false);
    const reloadScope = new ResourceScope('forge-fern-reload');
    const reloaded = new LivingMuseumReveals(reloadScope, new THREE.Group(), new THREE.Group());
    reloaded.connect(new Passport(storage));
    expect(reloaded.root.getObjectByName('forge-w02-echoes-of-prehistory')?.visible).toBe(true);
    passport.clear();
    expect(echo.visible).toBe(false);
    reveal.dispose();
    reloaded.dispose();
    scope.dispose();
    reloadScope.dispose();
  });

  it('paces the Lagoon arrival and never restarts it on a duplicate or restored stamp', () => {
    const storage = syntheticStorage();
    const passport = new Passport(storage);
    const scope = new ResourceScope('forge-ocean-arrival');
    const reveal = new LivingMuseumReveals(scope, new THREE.Group(), new THREE.Group());
    reveal.connect(passport);
    passport.recordExit('W01', true);
    const names = ['watery-whale', 'watery-sea-turtle', 'watery-manta-ray'];
    const animals = names.map(name => reveal.root.getObjectByName(name)!);
    const shown = () => animals.map(animal => animal.visible);
    const advance = (ticks: number) => { for (let i = 0; i < ticks; i++) reveal.update(0.1, false); };
    expect(shown()).toEqual([false, false, false]);
    advance(15);
    expect(shown()).toEqual([true, false, false]);
    advance(15);
    expect(shown()).toEqual([true, true, false]);
    advance(120);
    expect(shown()).toEqual([true, true, true]);
    for (let tick = 0; tick < 36; tick++) {
      advance(5);
      for (const animal of animals) {
        const p = animal.getWorldPosition(new THREE.Vector3());
        expect(lagoonWaterClearance(p.x, p.z)).toBeGreaterThan(animal.scale.x * 3.45 + 0.1);
      }
    }
    passport.recordExit('W01', true);
    expect(shown()).toEqual([true, true, true]);
    const reloadScope = new ResourceScope('forge-ocean-reload');
    const reloaded = new LivingMuseumReveals(reloadScope, new THREE.Group(), new THREE.Group());
    reloaded.connect(new Passport(storage));
    expect(names.map(name => reloaded.root.getObjectByName(name)?.visible)).toEqual([true, true, true]);
    reveal.dispose();
    reloaded.dispose();
    scope.dispose();
    reloadScope.dispose();
  });

  it('uses the current exhibit copy as three separated large-print cards', () => {
    const cards = lecternCards({ problem: 'Problem text', made: 'Making text', interaction: 'Try text' });
    expect(cards.map(c => c.text)).toEqual(['Problem text', 'Making text', 'Try text']);
  });
});
