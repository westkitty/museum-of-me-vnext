import { describe, expect, it } from 'vitest';
import { ResourceScope } from '../src/assets/ResourceScope';
import {
  FIREFLY_COUNTS, FIREFLY_MAX_Y, FIREFLY_MIN_Y, NightSkyLife, SHOOTING_STAR_DURATION, SHOOTING_STAR_GAP,
  fireflyHomes,
} from '../src/world/exterior/NightSkyLife';
import { isLagoon, isSiteLand } from '../src/world/exterior/IslandSiteLayout';

describe('night sky life', () => {
  it('places every firefly over real land, never over the lagoon, at hover height', () => {
    const homes = fireflyHomes(FIREFLY_COUNTS.high);
    expect(homes.length / 3).toBe(FIREFLY_COUNTS.high);
    for (let i = 0; i < homes.length; i += 3) {
      expect(isSiteLand(homes[i], homes[i + 2])).toBe(true);
      expect(isLagoon(homes[i], homes[i + 2])).toBe(false);
      expect(homes[i + 1]).toBeGreaterThanOrEqual(FIREFLY_MIN_Y);
      expect(homes[i + 1]).toBeLessThanOrEqual(FIREFLY_MAX_Y);
    }
  });

  it('draws the tier firefly count and can grow back after shrinking', () => {
    const scope = new ResourceScope('night-sky-life-tiers');
    const life = new NightSkyLife(scope, 'low');
    expect(life.fireflyCount).toBe(FIREFLY_COUNTS.low);
    life.setQuality('high');
    expect(life.fireflyCount).toBe(FIREFLY_COUNTS.high);
    life.setQuality('medium');
    expect(life.fireflyCount).toBe(FIREFLY_COUNTS.medium);
    scope.dispose();
  });

  it('launches a shooting star after the gap, then hides it after it crosses', () => {
    const scope = new ResourceScope('night-sky-life-star');
    const life = new NightSkyLife(scope, 'medium', () => 0.5);
    const eye = [0, 1.6, 150] as const;
    expect(life.starActive).toBe(false);
    life.update(SHOOTING_STAR_GAP[1] + 0.1, eye, false);
    expect(life.starActive).toBe(true);
    life.update(SHOOTING_STAR_DURATION / 2, eye, false);
    expect(life.starActive).toBe(true);
    expect(life.shootingStar.matrix.elements.every(Number.isFinite)).toBe(true);
    expect(life.shootingStar.matrix.elements[13]).toBeGreaterThan(100); // high in the sky
    life.update(SHOOTING_STAR_DURATION, eye, false);
    expect(life.starActive).toBe(false);
    scope.dispose();
  });

  it('shows no shooting stars and holds fireflies still under reduced motion', () => {
    const scope = new ResourceScope('night-sky-life-reduced');
    const life = new NightSkyLife(scope, 'high', () => 0);
    for (let i = 0; i < 100; i++) {
      life.update(1, [0, 1.6, 150], true);
      expect(life.starActive).toBe(false);
    }
    const material = life.fireflies.material as import('three').ShaderMaterial;
    expect(material.uniforms.reduced.value).toBe(1);
    scope.dispose();
  });
});
