import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { attributeCompiles, highestProgramId, programsCreatedSince } from '../src/render/compileAttribution';

/** Stand-in renderer properties: material -> the program it currently draws with. */
function propertiesFor(programs: Map<object, unknown>) {
  return { get: (material: object) => ({ currentProgram: programs.get(material) }) };
}

function fixture() {
  const scene = new THREE.Scene();
  const wing = new THREE.Group();
  wing.name = 'south-wing';
  const plaque = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ name: 'brass' }));
  plaque.name = 'plaque';
  const glass = new THREE.MeshPhysicalMaterial({ name: 'glass' });
  const frame = new THREE.MeshBasicMaterial({ name: 'frame' });
  const vitrine = new THREE.Mesh(new THREE.BoxGeometry(), [glass, frame]);
  vitrine.name = 'vitrine';
  wing.add(plaque, vitrine);
  scene.add(wing);
  const standard = { id: 7, name: 'MeshStandardMaterial' };
  const physical = { id: 8, name: 'MeshPhysicalMaterial' };
  const basic = { id: 9, name: 'MeshBasicMaterial' };
  const properties = propertiesFor(new Map<object, unknown>([[plaque.material, standard], [glass, physical], [frame, basic]]));
  return { scene, properties, standard, physical, basic };
}

describe('attributeCompiles', () => {
  it('names the object, material and program ID behind each new program, including multi-material meshes', () => {
    const { scene, properties, standard, physical } = fixture();
    expect(attributeCompiles(scene, properties, [physical, standard], 16)).toEqual([
      'Scene/south-wing/plaque > MeshStandardMaterial "brass" (MeshStandardMaterial #7)',
      'Scene/south-wing/vitrine > MeshPhysicalMaterial "glass" (MeshPhysicalMaterial #8)',
    ]);
  });

  it('keeps two distinct programs whose object/material labels are identical', () => {
    const scene = new THREE.Scene();
    const a = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
    const b = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
    scene.add(a, b);
    const first = { id: 41, name: 'MeshStandardMaterial' };
    const second = { id: 42, name: 'MeshStandardMaterial' };
    const lines = attributeCompiles(scene, propertiesFor(new Map<object, unknown>([[a.material, first], [b.material, second]])), [first, second], 16);
    expect(lines).toEqual([
      'Scene/Mesh > MeshStandardMaterial "" (MeshStandardMaterial #41)',
      'Scene/Mesh > MeshStandardMaterial "" (MeshStandardMaterial #42)',
    ]);
  });

  it('lists one program once, however often it is observed', () => {
    const { scene, properties, standard } = fixture();
    const twin = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ name: 'brass-twin' }));
    scene.add(twin);
    const shared = { get: (material: object) => (material === twin.material ? { currentProgram: standard } : properties.get(material)) };
    const attributed = new Set<number>();
    // Used by two drawables, and passed twice in one frame.
    expect(attributeCompiles(scene, shared, [standard, standard], 16, attributed)).toEqual([
      'Scene/south-wing/plaque > MeshStandardMaterial "brass" (MeshStandardMaterial #7)',
    ]);
    // Observed again in a later frame.
    expect(attributeCompiles(scene, shared, [standard], 16, attributed)).toEqual([]);
  });

  it('reports a program no drawable claims by shader name and ID', () => {
    const { scene, properties } = fixture();
    expect(attributeCompiles(scene, properties, [{ id: 99, name: 'SpriteMaterial' }], 16))
      .toEqual(['unclaimed program (SpriteMaterial #99)']);
  });

  it('respects the remaining limit and does nothing without new programs', () => {
    const { scene, properties, standard, physical, basic } = fixture();
    expect(attributeCompiles(scene, properties, [standard, physical, basic], 1)).toHaveLength(1);
    expect(attributeCompiles(scene, properties, [standard], 0)).toEqual([]);
    expect(attributeCompiles(scene, properties, [], 16)).toEqual([]);
  });
});

describe('compile-time program record', () => {
  it('finds new programs by ID even after three.js refills a released slot', () => {
    // Before: ids 3, 5, 4. Program 5 is released (slot refilled by the last
    // entry), then 6 is created: the array is [3, 4, 6], so the newest program
    // is not reliably at the end, and only the ID shows which one is new.
    const before = [{ id: 3 }, { id: 5 }, { id: 4 }];
    const highest = highestProgramId(before);
    expect(highest).toBe(5);
    const after = [{ id: 3 }, { id: 6 }, { id: 4 }];
    expect(programsCreatedSince(after, highest)).toEqual([{ id: 6 }]);
    expect(highestProgramId([])).toBe(-1);
  });
});
