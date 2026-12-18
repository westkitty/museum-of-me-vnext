import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ResourceScope } from '../src/assets/ResourceScope';
import { NaturePocketWildlife, type NaturePocketBiome } from '../src/world/pocket/kit/NaturePocketWildlife';

const BIOMES: readonly NaturePocketBiome[] = [
  'lagoon',
  'fern',
  'greenhouse',
  'skyborne',
  'raindrop',
  'lighthouse',
  'wild-island',
];

describe('NaturePocketWildlife', () => {
  it('builds instanced wildlife for all 7 nature-themed pocket biomes and animates smoothly', () => {
    for (const biome of BIOMES) {
      const scope = new ResourceScope(`nature-wildlife-${biome}`);
      const wildlife = new NaturePocketWildlife(scope, biome, [0, 0, 0]);

      const instanced: THREE.InstancedMesh[] = [];
      wildlife.group.traverse((obj) => {
        if ((obj as THREE.InstancedMesh).isInstancedMesh) {
          instanced.push(obj as THREE.InstancedMesh);
        }
      });

      expect(wildlife.group.name).toBe(`pocket-wildlife-${biome}`);
      expect(instanced.length).toBeGreaterThanOrEqual(1);
      let totalInstances = 0;
      for (const mesh of instanced) {
        expect(mesh.count).toBeGreaterThanOrEqual(4);
        totalInstances += mesh.count;
      }
      expect(totalInstances).toBeGreaterThanOrEqual(14);

      const firstMesh = instanced[0];
      const before = new THREE.Matrix4();
      const after = new THREE.Matrix4();
      firstMesh.getMatrixAt(0, before);

      // Reduced motion keeps matrices unchanged
      wildlife.update(0.5, true);
      firstMesh.getMatrixAt(0, after);
      expect(after.equals(before)).toBe(true);

      // Normal motion advances matrices
      wildlife.update(0.5, false);
      firstMesh.getMatrixAt(0, after);
      expect(after.equals(before)).toBe(false);

      scope.dispose();
      expect(scope.size).toBe(0);
    }
  });
});
