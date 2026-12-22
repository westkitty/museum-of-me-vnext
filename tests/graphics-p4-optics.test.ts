import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { softenBeam } from '../src/render/SoftLight';
import { AtmosphereDirector } from '../src/render/AtmosphereDirector';

describe('P4 optics, beams, and atmosphere', () => {
  it('refines softenBeam near-camera fade without changing program cache key', () => {
    const mat = softenBeam(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.3 }), 2.2, 'top');
    expect(mat.customProgramCacheKey()).toBe('museum-soft-beam-1:top');

    const mockShader = {
      uniforms: {} as Record<string, THREE.IUniform>,
      vertexShader: '#include <common>\n#include <project_vertex>',
      fragmentShader: '#include <common>\n#include <opaque_fragment>',
    };
    mat.onBeforeCompile(mockShader as never, {} as never);
    expect(mockShader.uniforms.beamGain.value).toBe(2.2);
    expect(mockShader.fragmentShader).toContain('smoothstep(0.6, 3.8, length(vBeamView))');
  });

  it('snaps AtmosphereDirector cleanly in reduced motion and preserves canonical night/rotunda', () => {
    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0x000000, 10, 100);
    const renderer = { toneMappingExposure: 1 };
    const director = new AtmosphereDirector(scene, renderer);

    director.update('rotunda', 0.016, true);
    expect(scene.fog.near).toBe(95);
    expect(scene.fog.far).toBe(315);
    expect(renderer.toneMappingExposure).toBe(1.02);

    director.update('north', 0.016, true);
    expect(scene.fog.near).toBe(60);
    expect(scene.fog.far).toBe(210);
  });
});
