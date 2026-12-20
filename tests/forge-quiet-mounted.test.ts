import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { ResourceScope } from '../src/assets/ResourceScope';
import { Passport } from '../src/state/Passport';
import { CollisionWorld } from '../src/world/CollisionWorld';
import { InteriorForgeRewards } from '../src/world/InteriorForgeRewards';
import { ARRIVAL_PRISMS, DistantMuseumReveals } from '../src/world/exterior/DistantMuseumReveals';
import { ExteriorLighthouse } from '../src/world/exterior/ExteriorLighthouse';
import { OBSERVATORY_CENTER } from '../src/world/exterior/IslandSiteLayout';
import { LivingMuseumReveals, makeImpossibleBloom } from '../src/world/exterior/LivingMuseumReveals';
import type { PocketWorldId } from '../src/world/pocket/types';

const REWARDS = {
  W01: 'forge-w01-ocean-procession',
  W02: 'forge-w02-echoes-of-prehistory',
  W03: 'forge-w03-mechanical-heartbeat',
  W04: 'forge-w04-kinetic-symphony',
  W05: 'forge-w05-impossible-bloom',
  W06: 'forge-w06-sky-procession',
  W07: 'forge-w07-impossible-delivery',
  W08: 'forge-w08-prismatic-courtyard',
  W09: 'forge-w09-celestial-resurrection',
  W10: 'forge-w10-heros-return',
  L01: 'forge-l01-guardian-of-the-horizon',
} as const satisfies Partial<Record<PocketWorldId, string>>;
const IDS = Object.keys(REWARDS) as Array<keyof typeof REWARDS>;
type ZoneEye = readonly [number, number, number];
const OBSERVATORY_EYE: ZoneEye = [OBSERVATORY_CENTER[0], 4.15, OBSERVATORY_CENTER[2]];
const OTHER_EYE: ZoneEye = [OBSERVATORY_CENTER[0] + 2, 4.15, OBSERVATORY_CENTER[2] + 3];

function lookState(root: THREE.Object3D): unknown[] {
  const result: unknown[] = [];
  root.traverse((object) => {
    const renderable = object as THREE.Mesh;
    const mats = Array.isArray(renderable.material) ? renderable.material : [renderable.material];
    result.push({
      visible: object.visible,
      xyz: object.position.toArray(),
      rot: object.quaternion.toArray(),
      scale: object.scale.toArray(),
      looks: mats.filter(Boolean).map((mat) => ({
        opacity: mat.opacity,
        color: 'color' in mat && mat.color instanceof THREE.Color ? mat.color.getHex() : null,
        emissive: 'emissiveIntensity' in mat ? mat.emissiveIntensity : null,
      })),
      instances: object instanceof THREE.InstancedMesh ? Array.from(object.instanceMatrix.array) : null,
    });
  });
  return result;
}

describe('100-18 quiet completion: unit fixture of actual mounted reward owners', () => {
  it('holds all eleven mounted scenes and retains positive visible geometry', () => {
    const passport = new Passport(null);
    const scope = new ResourceScope('forge-quiet-test');
    const lighthouse = new ExteriorLighthouse(scope, new CollisionWorld());
    const bloom = makeImpossibleBloom(scope, [[-27, 19.05, 15]]);
    const exterior = new THREE.Group(), rotunda = new THREE.Group(), door = new THREE.Group();
    const distant = new DistantMuseumReveals(scope, lighthouse.group);
    const outside = new LivingMuseumReveals(scope, new THREE.Group(), bloom, distant);
    const inside = new InteriorForgeRewards(scope, rotunda, door);
    exterior.add(bloom, outside.root, lighthouse.group);
    function find(id: keyof typeof REWARDS): THREE.Object3D | undefined {
      return exterior.getObjectByName(REWARDS[id]) ?? rotunda.getObjectByName(REWARDS[id]) ?? door.getObjectByName(REWARDS[id]);
    }
    function update(quiet: boolean, eye: ZoneEye): void {
      outside.update(0.1, quiet, eye);
      inside.update(0.1, quiet);
    }
    try {
      outside.connect(passport);
      inside.connect(passport);
      // This is explicitly scene/unit fixture setup, not earned visitor proof.
      for (const id of IDS) passport.recordExit(id, false, 1);
      update(true, OBSERVATORY_EYE);
      expect(IDS.every((id) => find(id)?.visible !== true)).toBe(true);

      for (const id of IDS) passport.recordExit(id, true, 2);
      update(true, OBSERVATORY_EYE);
      const optical = lighthouse.group.getObjectByName('lighthouse-beam-fore') as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
      const opticalQuiet = optical.material.opacity;
      const baseline = new Map<keyof typeof REWARDS, unknown[]>();
      for (const id of IDS) {
        const root = find(id);
        if (!root) throw new Error('No reward attached for ' + id);
        expect(root.visible, id).toBe(true);
        let showable = 0;
        root.traverseVisible((obj) => {
          if (obj instanceof THREE.Mesh || obj instanceof THREE.Points || obj instanceof THREE.Line) {
            const material = obj.material as THREE.Material | THREE.Material[];
            if ((Array.isArray(material) ? material : [material]).some((m) => m.visible && m.opacity > 0)) showable++;
          }
        });
        expect(showable, id).toBeGreaterThan(0);
        baseline.set(id, lookState(root));
      }
      for (let i = 0; i < 40; i++) update(true, i % 2 ? OTHER_EYE : OBSERVATORY_EYE);
      for (const id of IDS) expect(lookState(find(id)!), id).toEqual(baseline.get(id));
      expect(optical.material.opacity).toBe(opticalQuiet);
      expect(passport.earnedCount).toBe(10);
      expect(passport.hasBonusCompleted()).toBe(true);
      expect(passport.hasStamp('L01')).toBe(false);
      expect(passport.hasStamp('W10')).toBe(true);

      // Positive controls separate a deliberately static quiet contract from a dead update.
      for (let i = 0; i < 12; i++) update(false, i % 2 ? OTHER_EYE : OBSERVATORY_EYE);
      for (const id of ['W01', 'W02', 'W03', 'W04', 'W06', 'W07', 'W09', 'W10'] as const) {
        expect(lookState(find(id)!), id).not.toEqual(baseline.get(id));
      }
      const prism = ARRIVAL_PRISMS[0];
      update(false, [prism.position[0] - 4, prism.position[1], prism.position[2] + 7]);
      const oneSide = lookState(find('W08')!);
      update(false, [prism.position[0] + 4, prism.position[1], prism.position[2] + 7]);
      expect(lookState(find('W08')!)).not.toEqual(oneSide);
      expect(lookState(find('W05')!), 'the additional planter border itself is static in both modes').toEqual(baseline.get('W05'));
      update(true, [OBSERVATORY_CENTER[0] + 35, 4.15, OBSERVATORY_CENTER[2]]);
      expect(find('W09')?.visible).toBe(false);

      passport.clear();
      update(true, OBSERVATORY_EYE);
      expect(IDS.every((id) => find(id)?.visible !== true)).toBe(true);
    } finally {
      inside.dispose();
      outside.dispose();
      scope.dispose();
    }
  });
});
