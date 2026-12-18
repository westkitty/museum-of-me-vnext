import * as THREE from 'three';
import type { ResourceScope } from '../assets/ResourceScope';
import type { Passport } from '../state/Passport';
import { FORESHADOW_CLUES } from '../next50/courtyardSystems';
import { TRANSFORMATION_BY_WORLD } from '../next50/livingMuseumCatalog';
import type { PocketWorldId } from './pocket/types';
import type { Vec3 } from './layout';

function arc(radius: number, plane: 'xz' | 'xy', start=0, end=2*Math.PI): Vec3[] {
  return Array.from({length:21},(_,i)=>{
    const a=start+(end-start)*i/20, x=Math.cos(a)*radius, v=Math.sin(a)*radius;
    return plane==='xz' ? [x,0,v] : [x,v,0];
  });
}

const copper=0xaa884f;
// Offset only within the approved clue anchors; no geometry or colliders are replaced.
const motifs: Record<PocketWorldId, { color: number; paths: readonly Vec3[][] }> = {
  W01:{color:0x8cc8cc,paths:[arc(1.0,'xz'),arc(1.8,'xz'),arc(2.65,'xz')]},
  W02:{color:0x8bac82,paths:[
    [[0,0,0],[-0.55,0.6,0.05],[-1.05,1.0,0.12],[-1.60,1.12,0.24]],
    [[0,0,0],[0.45,0.55,0.05],[0.92,0.84,0.14],[1.36,1.00,0.20]],
    [[-0.6,0.63,0.04],[-0.64,0.92,0.15]],[[-0.83,0.81,0.07],[-1.12,0.71,0.22]],
    [[0.63,0.66,0.08],[0.80,0.98,0.19]],[[0.83,0.75,0.12],[1.07,0.58,0.20]],
  ]},
  W03:{color:copper,paths:[[[-0.11,0,-0.6],[-0.11,0,-2.4],[0.12,0,-2.8],[0.12,0,-3.7]],
    [[0.11,0,-0.6],[0.11,0,-2.3],[0.31,0,-2.65],[0.31,0,-3.7]]]},
  W04:{color:copper,paths:[arc(1.15,'xz',0.05,4.9),arc(1.65,'xz',0.25,5.25),arc(2.1,'xz',0.45,5.6)]},
  W05:{color:0x95c7ac,paths:[[[0,0,0],[0.2,0.78,-0.1],[0.4,1.28,-0.2]],
    [[0.2,0.78,-0.1],[-0.55,0.71,-0.1],[-0.83,0.44,-0.09]],
    [[0.24,0.91,-0.13],[0.56,1.06,-0.17],[0.92,1.12,-0.21]]]},
  W06:{color:0xbfd1e5,paths:[arc(1.4,'xy',0.1,3.8),arc(2.55,'xy',0.2,3.9)]},
  W07:{color:copper,paths:[arc(0.28,'xy'),arc(0.40,'xy'),[[-.42,-.02,0],[.42,-.02,0]]]},
  W08:{color:0xd0dad1,paths:[[[-0.78,0,0.02],[0,0.32,0],[0.78,0,0.02],[-0.78,0,0.02]],
    [[-0.57,-.07,0.02],[0.54,-.07,0.02]]]},
  W09:{color:0xb4bdee,paths:[arc(1.2,'xy',3.5,5.4),arc(1.3,'xy',3.5,5.4),
    [[-0.05,-0.88,0],[-0.05,-1.32,0]],[[0.15,-0.90,0],[0.15,-1.31,0]]]},
  W10:{color:0xbca870,paths:[arc(0.30,'xz'),arc(0.52,'xz')]},
  L01:{color:0xe2d5a7,paths:[[[0,0.45,0],[0.25,0,0],[0,-0.45,0],[-0.25,0,0],[0,0.45,0]]]},
};

export class ForgeForeshadowClues {
  readonly root = new THREE.Group();
  private readonly samples: { id: PocketWorldId; mark: THREE.Group }[] = [];

  constructor(scope: ResourceScope, host: 'exterior' | 'interior') {
    this.root.name = `forge-foreshadow-${host}`;
    for (const clue of FORESHADOW_CLUES) {
      if (TRANSFORMATION_BY_WORLD.get(clue.worldId)?.hostWorld !== host) continue;
      const form = motifs[clue.worldId];
      const mark = new THREE.Group();
      mark.name = clue.clueId;
      mark.position.set(...clue.clueAnchor);
      mark.visible = false;
      const material = scope.track(new THREE.LineBasicMaterial({
        color:form.color, transparent:true, opacity:clue.maxVisualIntensity, depthWrite:false,
      }));
      for (const raw of form.paths) {
        const geometry = scope.track(new THREE.BufferGeometry().setFromPoints(
          raw.map(([x,y,z]) => new THREE.Vector3(x,y,z)),
        ));
        const stroke = new THREE.Line(geometry,material);
        stroke.raycast = () => {};
        mark.add(stroke);
      }
      this.root.add(mark);
      this.samples.push({id:clue.worldId, mark});
    }
  }

  sync(passport: Pick<Passport,'hasStamp'|'hasBonusCompleted'>): void {
    for (const sample of this.samples) {
      sample.mark.visible = sample.id === 'L01' ? !passport.hasBonusCompleted() : !passport.hasStamp(sample.id);
    }
  }
}
