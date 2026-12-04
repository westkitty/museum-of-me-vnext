import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { attributeCompiles } from '../src/render/compileAttribution';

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
  const standard = { name: 'MeshStandardMaterial' };
  const physical = { name: 'MeshPhysicalMaterial' };
  const basic = { name: 'MeshBasicMaterial' };
  const programs = new Map<object, unknown>([[plaque.material, standard], [glass, physical], [frame, basic]]);
  const properties = { get: (material: object) => ({ currentProgram: programs.get(material) }) };
  return { scene, properties, standard, physical, basic };
}

describe('attributeCompiles', () => {
  it('names the object and material behind each new program, including multi-material meshes', () => {
    const { scene, properties, standard, physical } = fixture();
    expect(attributeCompiles(scene, properties, [physical, standard], 16)).toEqual([
      'Scene/south-wing/plaque > MeshStandardMaterial "brass" (MeshStandardMaterial)',
      'Scene/south-wing/vitrine > MeshPhysicalMaterial "glass" (MeshPhysicalMaterial)',
    ]);
  });

  it('lists a shared program once, by the first drawable that uses it', () => {
    const { scene, properties, standard } = fixture();
    const twin = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ name: 'brass-twin' }));
    scene.add(twin);
    const shared = { get: (material: object) => (material === twin.material ? { currentProgram: standard } : properties.get(material)) };
    expect(attributeCompiles(scene, shared, [standard], 16)).toEqual([
      'Scene/south-wing/plaque > MeshStandardMaterial "brass" (MeshStandardMaterial)',
    ]);
  });

  it('ignores programs that were not new and reports unclaimed ones by shader name', () => {
    const { scene, properties } = fixture();
    expect(attributeCompiles(scene, properties, [{ name: 'SpriteMaterial' }], 16))
      .toEqual(['unclaimed program (SpriteMaterial)']);
  });

  it('respects the remaining limit and does nothing without new programs', () => {
    const { scene, properties, standard, physical, basic } = fixture();
    expect(attributeCompiles(scene, properties, [standard, physical, basic], 1)).toHaveLength(1);
    expect(attributeCompiles(scene, properties, [standard], 0)).toEqual([]);
    expect(attributeCompiles(scene, properties, [], 16)).toEqual([]);
  });
});
