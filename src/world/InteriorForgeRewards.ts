import * as THREE from 'three';
import type { ResourceScope } from '../assets/ResourceScope';
import type { Passport } from '../state/Passport';
import { KineticSymphonyEditor } from '../next50/worldLabsA';
import { ImpossibleDeliveryBoard } from '../next50/worldLabsB';
import { ForgeForeshadowClues } from './ForgeForeshadowClues';

const cycle = 5.6;
const visibleOnly = (obj: THREE.Object3D) => { obj.raycast = () => {}; };
const portals = [
  { id: 'amber-calibration', linkedTo: 'cyan-calibration', exitNormal: [1, 0, 0] as const },
  { id: 'cyan-calibration', linkedTo: 'amber-calibration', exitNormal: [1, 0, 0] as const },
];

export function sampleCalibrationParcel(seconds: number, quiet: boolean): { x: number; opacity: number } {
  if (quiet) return { x: 1.20, opacity: 0.85 };
  const t = (Number.isFinite(seconds) ? Math.max(0, seconds) : 0) % cycle;
  if (t < 2.35) return { x: 0.18 + 0.37 * t / 2.35, opacity: Math.min(0.85, Math.max(0, (2.35 - t) * 2.5)) };
  if (t < 2.7) return { x: 0.95, opacity: 0 };
  if (t < 4.95) return { x: 0.95 + 0.36 * (t - 2.7) / 2.25, opacity: Math.min(0.85, (t - 2.7) * 3.5) };
  return { x: 1.31, opacity: Math.min(0.85, (cycle - t) * 1.6) };
}

/** Owns visual-only pieces local to the two existing interior exhibit anchors. */
export class InteriorForgeRewards {
  readonly symphony = new THREE.Group();
  readonly delivery = new THREE.Group();
  private readonly editor = new KineticSymphonyEditor();
  private readonly resonators: THREE.Mesh<THREE.TorusGeometry, THREE.MeshBasicMaterial>[] = [];
  private readonly parcel: THREE.Mesh<THREE.BoxGeometry, THREE.MeshBasicMaterial>;
  private readonly clues: ForgeForeshadowClues;
  private stopWatching: (() => void) | null = null;
  private t = 0;

  constructor(scope: ResourceScope, rotunda: THREE.Group, calibrationDoor: THREE.Group) {
    this.symphony.name = 'forge-w04-kinetic-symphony';
    this.delivery.name = 'forge-w07-impossible-delivery';
    this.symphony.position.set(0, 8.50, 18);
    this.symphony.visible = this.delivery.visible = false;
    const hoopGeo = scope.track(new THREE.TorusGeometry(1, 0.026, 5, 44));
    for (const [i, color] of [0x48dce1, 0xc989ea, 0xe5c478].entries()) {
      const mat = scope.track(new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.42, depthWrite: false }));
      const hoop = new THREE.Mesh(hoopGeo, mat);
      hoop.rotation.set(Math.PI * 0.41, i * 0.44, Math.PI * 0.15 * (i - 1));
      hoop.scale.setScalar(1.35 + i * 0.62);
      visibleOnly(hoop);
      this.symphony.add(hoop);
      this.resonators.push(hoop);
    }

    const proof = new ImpossibleDeliveryBoard(portals).audit([{
      parcelId: 'calibration-display', enterPortalId: portals[0].id, exitPortalId: portals[1].id,
      exitVelocity: [1, 0, 0], blocksVisitorNavigation: false,
    }]);
    if (!proof.ok) throw new Error('Museum calibration display pair does not link cleanly');
    // On the same sealed panel as the existing ring pair, inside its glass.
    const parcelGeo = scope.track(new THREE.BoxGeometry(0.13, 0.11, 0.025));
    const parcelMat = scope.track(new THREE.MeshBasicMaterial({
      color: 0xffdda0, transparent: true, opacity: 0.85, depthWrite: false,
    }));
    this.parcel = new THREE.Mesh(parcelGeo, parcelMat);
    this.parcel.position.set(0.18, 2.14, 0.045);
    visibleOnly(this.parcel);
    this.delivery.add(this.parcel);
    rotunda.add(this.symphony);
    calibrationDoor.add(this.delivery);
    this.clues = new ForgeForeshadowClues(scope, 'interior');
    rotunda.add(this.clues.root);
  }

  connect(passport: Pick<Passport, 'hasStamp' | 'hasBonusCompleted' | 'subscribe'>): void {
    this.stopWatching?.();
    const refresh = () => {
      this.symphony.visible = passport.hasStamp('W04');
      this.delivery.visible = passport.hasStamp('W07');
      this.clues.sync(passport);
    };
    refresh();
    this.stopWatching = passport.subscribe(refresh);
  }

  update(dt: number, reducedMotion: boolean): void {
    if (!this.symphony.visible && !this.delivery.visible) return;
    if (!reducedMotion && Number.isFinite(dt) && dt > 0) this.t = (this.t + Math.min(dt, 0.10)) % 140;
    if (this.symphony.visible) {
      const visual = this.editor.evaluate(this.t, { reducedMotion });
      visual.channels.forEach((channel, i) => {
        const hoop = this.resonators[i];
        hoop.position.y = i * 0.10 + channel.offsetY * 0.25;
        // Cap contrast; the fastest timed channel cannot produce a flash.
        hoop.material.opacity = reducedMotion ? 0.50 : 0.30 + 0.19 * channel.luminance;
      });
    }
    if (this.delivery.visible) {
      const sample = sampleCalibrationParcel(this.t, reducedMotion);
      this.parcel.position.x = sample.x;
      this.parcel.material.opacity = sample.opacity;
    }
  }

  dispose(): void {
    this.stopWatching?.();
    this.stopWatching = null;
    this.symphony.removeFromParent();
    this.delivery.removeFromParent();
    this.clues.root.removeFromParent();
  }
}
