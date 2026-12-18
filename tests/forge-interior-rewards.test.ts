import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Passport } from '../src/state/Passport';
import { ResourceScope } from '../src/assets/ResourceScope';
import { InteriorForgeRewards, sampleCalibrationParcel } from '../src/world/InteriorForgeRewards';
import { ForgeForeshadowClues } from '../src/world/ForgeForeshadowClues';
import { FORESHADOW_CLUES } from '../src/next50/courtyardSystems';

describe('Forge interior scene rewards use Passport and bounded display geometry', () => {
  it('mounts on the existing roots, appears only on completion, and unbinds on dispose', () => {
    const scope = new ResourceScope('interior-forge-fixture');
    const rotunda = new THREE.Group(), door = new THREE.Group();
    const rewards = new InteriorForgeRewards(scope, rotunda, door);
    const passport = new Passport(null);
    rewards.connect(passport);
    expect([rotunda.children[0], door.children[0]]).toEqual([rewards.symphony, rewards.delivery]);
    expect([rewards.symphony.visible, rewards.delivery.visible]).toEqual([false, false]);
    passport.recordExit('W04', false);
    expect(rewards.symphony.visible).toBe(false);
    passport.recordExit('W04', true);
    passport.recordExit('W07', true);
    expect([rewards.symphony.visible, rewards.delivery.visible]).toEqual([true, true]);
    rewards.update(0.08, true);
    const firstStill = rewards.symphony.children.map(node => node.position.y);
    rewards.update(0.08, true);
    expect(rewards.symphony.children.map(node => node.position.y)).toEqual(firstStill);
    rewards.update(0.08, false);
    expect(rewards.symphony.children.map(node => node.position.y)).not.toEqual(firstStill);
    rewards.dispose();
    expect([rotunda.children.length, door.children.length]).toEqual([0, 0]);
    scope.dispose();
  });

  it('never creates a second parcel and resumes exit in the forward direction', () => {
    expect(sampleCalibrationParcel(2.5, false).opacity).toBe(0);
    expect(sampleCalibrationParcel(3.3, false).x).toBeGreaterThan(sampleCalibrationParcel(2.8, false).x);
    expect(sampleCalibrationParcel(0, true)).toEqual(sampleCalibrationParcel(500, true));
    for (let t = 0; t <= 30; t += 0.04) {
      const sample = sampleCalibrationParcel(t, false);
      expect(sample.x).toBeGreaterThan(0.16);
      expect(sample.x).toBeLessThan(1.34);
      expect(sample.opacity).toBeLessThanOrEqual(0.85);
      expect(sample.opacity).toBeGreaterThanOrEqual(0);
    }
  });

  it('keeps one subdued physical clue per world and retires only the completed clue', () => {
    const scope = new ResourceScope('forge-physical-clues-fixture');
    const passport = new Passport(null);
    const views = ['exterior', 'interior'].map(host =>
      new ForgeForeshadowClues(scope, host as 'interior' | 'exterior'));
    const markers = views.flatMap(v => v.root.children);
    expect(markers).toHaveLength(11);
    expect(new Set(markers.map(m => m.name)).size).toBe(11);
    for (const v of views) v.sync(passport);
    for (const spec of FORESHADOW_CLUES) {
      const mark = markers.find(m => m.name === spec.clueId)!;
      expect(mark.visible).toBe(true);
      expect(mark.position.toArray()).toEqual([...spec.clueAnchor]);
      expect(mark.children.length).toBeGreaterThan(0);
      for (const c of mark.children) expect((c as THREE.Line<THREE.BufferGeometry, THREE.LineBasicMaterial>).material.opacity)
        .toBeLessThanOrEqual(spec.maxVisualIntensity);
    }
    passport.recordExit('W08', true);
    passport.recordExit('L01', true);
    for (const v of views) v.sync(passport);
    expect(markers.filter(m => !m.visible).map(m => m.name).sort()).toEqual([
      'clue-l01-dormant-fresnel-glint',
      'clue-w08-cut-prism-groove',
    ]);
    expect(passport.earnedCount).toBe(1);
    scope.dispose();
  });
});
