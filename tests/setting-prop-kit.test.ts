import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ResourceScope } from '../src/assets/ResourceScope';
import {
  buildSettingProps,
  type PropSettingId,
  SETTING_PROP_CATALOG,
} from '../src/world/props/SettingPropKit';

const ALL_SETTINGS: readonly PropSettingId[] = [
  'exterior',
  'W01',
  'W02',
  'W03',
  'W04',
  'W05',
  'W06',
  'W07',
  'W08',
  'W09',
  'W10',
  'L01',
];

const POCKET_SPAWNS: Readonly<Record<Exclude<PropSettingId, 'exterior'>, {
  readonly pos: readonly [number, number, number];
  readonly fwd: readonly [number, number, number];
}>> = {
  W01: { pos: [0, 0, 7], fwd: [0, 0, -1] },
  W02: { pos: [-42, 0, 8], fwd: [1, 0, 0] },
  W03: { pos: [0, 0, 30], fwd: [0, 0, -1] },
  W04: { pos: [0, 0, 24], fwd: [0, 0, -1] },
  W05: { pos: [0, 0, 24], fwd: [0, 0, -1] },
  W06: { pos: [0, 0, 24], fwd: [0, 0, -1] },
  W07: { pos: [0, 0, 26], fwd: [0, 0, -1] },
  W08: { pos: [0, 0, 16], fwd: [0, 0, -1] },
  W09: { pos: [0, 0, 25], fwd: [0, 0, -1] },
  W10: { pos: [0, 12, 36], fwd: [0, 0, -1] },
  L01: { pos: [0, 0, 26], fwd: [0, 0, -1] },
};

describe('SettingPropKit — triple prop variety and route sightlines across all 12 settings', () => {
  it('triples distinct prop types per setting with clean ResourceScope disposal across repeat entries', () => {
    for (const id of ALL_SETTINGS) {
      const entry = SETTING_PROP_CATALOG[id];
      expect(entry.totalTypes).toBeGreaterThanOrEqual(entry.baselineTypes * 3);
      expect(entry.viewpoints).toHaveLength(2);

      // Repeat mount/dispose twice to simulate repeated portal entry/exit without leaks
      for (let cycle = 0; cycle < 2; cycle++) {
        const scope = new ResourceScope(`props-${id}-${cycle}`);
        const group = buildSettingProps(scope, id);
        expect(group.name).toBe(`setting-props:${id}`);
        expect(group.children.length).toBe(entry.placements);
        scope.dispose();
        expect(scope.size).toBe(0);
      }
    }
  });

  it('frames at least 2 legible hero props in front of arrival spawn for every pocket world', () => {
    for (const [id, spawn] of Object.entries(POCKET_SPAWNS) as [Exclude<PropSettingId, 'exterior'>, typeof POCKET_SPAWNS['W01']][]) {
      const scope = new ResourceScope(`sightline-${id}`);
      const group = buildSettingProps(scope, id);
      group.updateMatrixWorld(true);

      let inArrivalFov = 0;
      for (const child of group.children) {
        const dx = child.position.x - spawn.pos[0];
        const dz = child.position.z - spawn.pos[2];
        const dist = Math.hypot(dx, dz);
        if (dist < 1e-4 || dist > 13.5) continue;
        const dot = (dx * spawn.fwd[0] + dz * spawn.fwd[2]) / dist;
        if (dot > 0.5) {
          const bb = new THREE.Box3().setFromObject(child);
          const height = bb.max.y - bb.min.y;
          expect(height, `${id} ${child.name}`).toBeGreaterThanOrEqual(0.45);
          inArrivalFov++;
        }
      }
      expect(inArrivalFov).toBeGreaterThanOrEqual(2);
      scope.dispose();
    }
  });
});
