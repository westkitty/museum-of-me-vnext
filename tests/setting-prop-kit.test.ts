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

describe('SettingPropKit — triple prop variety across all 12 settings', () => {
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
});
