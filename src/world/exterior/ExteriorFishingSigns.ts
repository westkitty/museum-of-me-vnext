import * as THREE from 'three';
import type { ResourceScope } from '../../assets/ResourceScope';
import { canRenderText, createFallbackTexture, createTextTexture } from '../../assets/TextTexture';
import type { CollisionWorld } from '../CollisionWorld';
import { LAND_SUPPORT_Y, LIGHTHOUSE_PENINSULA_CENTER } from './IslandSiteLayout';

export interface FishingSignSpec {
  readonly id: 'fishing-hole' | 'fishing-pier' | 'fish-here';
  readonly label: string;
  readonly subtitle: string;
  readonly position: readonly [number, number, number];
  readonly yaw: number;
}

export const FISHING_SIGNS: readonly FishingSignSpec[] = [
  {
    id: 'fishing-hole',
    label: 'Fishing Hole',
    subtitle: 'Sheltered Lagoon Shallows',
    position: [89, LAND_SUPPORT_Y, 52.5],
    yaw: 0.25,
  },
  {
    id: 'fishing-pier',
    label: 'Fishing Pier',
    subtitle: 'Deep Water Pilings',
    position: [5.8, -0.49, 217.2],
    yaw: Math.PI,
  },
  {
    id: 'fish-here',
    label: 'Fish Here',
    subtitle: 'Lighthouse Point',
    position: [LIGHTHOUSE_PENINSULA_CENTER[0] + 11.5, LIGHTHOUSE_PENINSULA_CENTER[1], LIGHTHOUSE_PENINSULA_CENTER[2]],
    yaw: -Math.PI / 2,
  },
];

/** Three weathered cedar rustic signs at the lagoon south bank, pier end, and lighthouse tip. */
export class ExteriorFishingSigns {
  readonly group = new THREE.Group();

  constructor(private readonly scope: ResourceScope, private readonly collision: CollisionWorld) {
    this.group.name = 'exterior-fishing-signs';
    this.build();
  }

  private build(): void {
    const cedarMat = this.scope.track(new THREE.MeshStandardMaterial({
      color: 0x5c4330, roughness: 0.92, metalness: 0.04,
    }));
    const boardBackMat = this.scope.track(new THREE.MeshStandardMaterial({
      color: 0x433022, roughness: 0.9, metalness: 0.04,
    }));
    const postGeo = this.scope.track(new THREE.CylinderGeometry(0.07, 0.09, 1.85, 7));
    const capGeo = this.scope.track(new THREE.ConeGeometry(0.11, 0.14, 7));
    const braceGeo = this.scope.track(new THREE.BoxGeometry(1.18, 0.08, 0.06));
    const boardGeo = this.scope.track(new THREE.BoxGeometry(1.36, 0.62, 0.07));
    const faceGeo = this.scope.track(new THREE.PlaneGeometry(1.28, 0.54));

    for (const spec of FISHING_SIGNS) {
      const sign = new THREE.Group();
      sign.name = `fishing-sign:${spec.id}`;
      sign.userData.signLabel = spec.label;
      sign.position.set(spec.position[0], spec.position[1], spec.position[2]);
      sign.rotation.y = spec.yaw;

      const post = new THREE.Mesh(postGeo, cedarMat);
      post.position.y = 0.925;
      post.castShadow = true;

      const cap = new THREE.Mesh(capGeo, cedarMat);
      cap.position.y = 1.91;

      const brace = new THREE.Mesh(braceGeo, cedarMat);
      brace.position.set(0, 1.38, -0.02);

      const board = new THREE.Mesh(boardGeo, boardBackMat);
      board.position.set(0, 1.56, 0.05);
      board.castShadow = true;

      const tex = canRenderText()
        ? createTextTexture(this.scope, [spec.subtitle], {
          width: 512,
          height: 224,
          background: '#4a3525',
          title: spec.label,
          titleSize: 48,
          bodySize: 22,
          align: 'center',
          rule: false,
          padding: 18,
          titleColor: '#f3e3c6',
          color: '#cdb38b',
        })
        : createFallbackTexture(this.scope);
      const faceMat = this.scope.track(new THREE.MeshStandardMaterial({
        map: tex, roughness: 0.85, metalness: 0.02,
      }));
      const face = new THREE.Mesh(faceGeo, faceMat);
      face.position.set(0, 1.56, 0.09);

      sign.add(post, cap, brace, board, face);
      this.group.add(sign);
      this.collision.addBox(
        [spec.position[0], spec.position[1] + 0.9, spec.position[2]],
        [0.24, 0.95, 0.24],
      );
    }
  }
}
