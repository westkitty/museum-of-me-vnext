import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { applyArchitecturalFinish, finishUniforms } from '../src/render/ArchitecturalShading';
import { applyLandscape } from '../src/render/LandscapeShading';
import { isGraphicsSliceEnabled } from '../src/render/graphicsFlags';

describe('P2 architecture & shoreline shading', () => {
  it('supports reversible ?gfxP2=0 .. ?gfxP6=0 slice flags', () => {
    expect(isGraphicsSliceEnabled('p2', '')).toBe(true);
    expect(isGraphicsSliceEnabled('p2', '?gfxP2=1')).toBe(true);
    expect(isGraphicsSliceEnabled('p2', '?gfxP2=0')).toBe(false);
    expect(isGraphicsSliceEnabled('p3', '?gfxP2=0')).toBe(true);
    expect(isGraphicsSliceEnabled('p6', '?gfxP6=0')).toBe(false);
  });

  it('adds finP2 uniform and preserves shared architectural program cache key', () => {
    const uniforms = finishUniforms('rotunda', new THREE.Color(0xd9a85c));
    expect(uniforms.finP2?.value).toBe(1);

    const mat = new THREE.MeshStandardMaterial({ map: new THREE.Texture() });
    applyArchitecturalFinish(mat, 'rotunda', new THREE.Color(0xd9a85c));
    expect(mat.userData.architecturalFinish).toBe('rotunda');
    expect(mat.customProgramCacheKey()).toBe('museum-architectural-finish-1');

    const mockShader = {
      uniforms: {} as Record<string, THREE.IUniform>,
      vertexShader: '#include <common>\n#include <project_vertex>',
      fragmentShader: '#include <map_pars_fragment>\n#include <map_fragment>\n#include <roughnessmap_fragment>\n#include <normal_fragment_maps>\n#include <emissivemap_fragment>\n#include <aomap_fragment>',
    };
    mat.onBeforeCompile(mockShader as never, {} as never);
    expect(mockShader.uniforms.finP2.value).toBe(1);
    expect(mockShader.fragmentShader).toContain('basePatina');
    expect(mockShader.fragmentShader).toContain('finP2');
  });

  it('adds landP2 shoreline wet-stone uniform on LandscapeShading', () => {
    const mat = applyLandscape(new THREE.MeshStandardMaterial(), 'paving');
    expect(mat.userData.landscapeKind).toBe('paving');

    const mockShader = {
      uniforms: {} as Record<string, THREE.IUniform>,
      vertexShader: '#include <common>\n#include <project_vertex>',
      fragmentShader: '#include <map_pars_fragment>\n#include <color_fragment>\n#include <roughnessmap_fragment>\n#include <normal_fragment_maps>\n#include <emissivemap_fragment>\n#include <aomap_fragment>',
    };
    mat.onBeforeCompile(mockShader as never, {} as never);
    expect(mockShader.uniforms.landP2.value).toBe(1);
    expect(mockShader.fragmentShader).toContain('landP2');
  });
});
