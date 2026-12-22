import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  applyCausticShimmer,
  applyFoliageSway,
  applyHologramScan,
  LivingSignatureClock,
} from '../src/render/LivingSignature';

describe('P5 living signatures & scoped clock', () => {
  it('advances LivingSignatureClock in normal motion and freezes under reduced motion', () => {
    const clock = new LivingSignatureClock();
    clock.update(4.5, false);
    expect(clock.timeUniform.value).toBe(4.5);
    expect(clock.motionUniform.value).toBe(1);

    clock.update(9.0, true);
    expect(clock.timeUniform.value).toBe(4.5);
    expect(clock.motionUniform.value).toBe(0);
  });

  it('installs caustic, foliage sway, and hologram scan patches with stable cache keys', () => {
    const clock = new LivingSignatureClock();
    const caustic = applyCausticShimmer(new THREE.MeshStandardMaterial(), clock);
    const sway = applyFoliageSway(new THREE.MeshStandardMaterial(), clock);
    const holo = applyHologramScan(new THREE.MeshStandardMaterial(), clock);

    expect(caustic.customProgramCacheKey()).toBe('museum-sig-caustic-1');
    expect(sway.customProgramCacheKey()).toBe('museum-sig-sway-1');
    expect(holo.customProgramCacheKey()).toBe('museum-sig-holo-1');

    const mockStdShader = () => ({
      uniforms: {} as Record<string, THREE.IUniform>,
      vertexShader: '#include <common>\n#include <begin_vertex>\n#include <project_vertex>',
      fragmentShader: '#include <common>\n#include <emissivemap_fragment>',
    });

    const s1 = mockStdShader();
    caustic.onBeforeCompile(s1 as never, {} as never);
    expect(s1.fragmentShader).toContain('caustic');

    const s2 = mockStdShader();
    sway.onBeforeCompile(s2 as never, {} as never);
    expect(s2.vertexShader).toContain('uSigAmp');

    const s3 = mockStdShader();
    holo.onBeforeCompile(s3 as never, {} as never);
    expect(s3.fragmentShader).toContain('fresnel');
  });

  it('acts as a clean no-op when enabled=false', () => {
    const clock = new LivingSignatureClock();
    const mat = applyCausticShimmer(new THREE.MeshStandardMaterial(), clock, { enabled: false });
    expect(mat.userData.livingSignature).toBeUndefined();
  });
});
