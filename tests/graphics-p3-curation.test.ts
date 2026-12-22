import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ResourceScope } from '../src/assets/ResourceScope';
import { GalleryPlinthKit } from '../src/world/GalleryPlinth';
import { PaletteSet } from '../src/world/palette';

describe('P3 curatorial plinth trim & silhouette detail', () => {
  it('adds stepped metal-reveal collar geometry within existing 4-mesh and 0.90m height bounds', () => {
    const scope = new ResourceScope('p3-plinth');
    const palette = new PaletteSet(scope);
    const kit = new GalleryPlinthKit(scope);
    const plinth = kit.build('E03', palette.get('east'));

    expect(plinth.children).toHaveLength(4);
    const seamMesh = plinth.children[2] as THREE.Mesh;
    expect(seamMesh.name).toBe('plinth-metal-reveal:E03');
    // Merged stepped collar has 3x the vertex count of a single RoundedBoxGeometry.
    expect(seamMesh.geometry.getAttribute('position').count).toBeGreaterThan(200);

    const bounds = new THREE.Box3().setFromObject(plinth);
    expect(bounds.min.y).toBeGreaterThanOrEqual(-0.001);
    expect(bounds.max.y).toBeLessThanOrEqual(0.902);
    expect(bounds.min.x).toBeGreaterThanOrEqual(-1.38);
    expect(bounds.max.x).toBeLessThanOrEqual(1.38);

    scope.dispose();
    expect(scope.size).toBe(0);
  });
});
