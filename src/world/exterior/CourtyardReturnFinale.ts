import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ResourceScope } from '../../assets/ResourceScope';
import type { FinaleVisualFrame } from '../pocket/MuseumReturnFinale';
import { GROUND_Y } from '../layout';

/** The rill is just north of the viewing terrace. Mount a visual-only arch over
 * the terrace, not the doorway, water surface, path collider, or sky layer. */
const STAGE_Z = 141.5;
const isCourtyardHeight = (y: number) => y >= GROUND_Y - 1.5 && y <= GROUND_Y + 4.5;
export function canSeeCourtyardFinale(x: number, y: number, z: number): boolean {
  return isCourtyardHeight(y) && Math.abs(x) <= 23 && z >= 131 && z <= 168;
}
export function canStartCourtyardFinale(x: number, y: number, z: number): boolean {
  return canSeeCourtyardFinale(x, y, z) && Math.abs(x) <= 12
    && (z <= 136 || (z >= 147 && z <= 161));
}

type Point = readonly [number, number];
type Stroke = readonly Point[];
interface Motif { readonly id: string; readonly color: number; readonly paths: readonly Stroke[] }
const ring = (radius: number, sides = 18): Stroke => Array.from({ length: sides + 1 }, (_, i) => {
  const a = 2 * Math.PI * i / sides;
  return [radius * Math.cos(a), radius * Math.sin(a)];
});

const MOTIFS = [
  { id: 'W01', color: 0x6de0f4, paths: [
    [[-1.0,-.31],[-.72,-.07],[-.42,.02],[-.18,-.06],[.08,-.16],[.38,-.13],[.68,.02],[1,.16]],
    [[-.95,-.62],[-.63,-.35],[-.28,-.36],[.06,-.49],[.39,-.39],[.70,-.19],[.94,-.21]],
    [[-.89,.04],[-.62,.50],[-.29,.73],[.02,.74],[.29,.61],[.39,.38],[.29,.22],[.08,.24],[-.02,.42]] ] },
  { id: 'W02', color: 0xafe8ac, paths: [
    [[-.62,-.72],[-.46,-.39],[-.24,-.14],[.03,.07],[.30,.25],[.56,.49],[.70,.76]],
    [[-.23,-.13],[-.45,.13],[-.49,.39],[-.41,.49],[-.22,.31],[-.10,-.03]],
    [[-.03,.03],[.02,-.24],[.26,-.32],[.43,-.25],[.34,-.06],[.07,.14]],
    [[.28,.23],[.10,.47],[.16,.64],[.31,.59],[.43,.37]],
    [[.41,.34],[.68,.32],[.83,.40],[.92,.56],[.70,.61],[.55,.53]] ] },
  { id: 'W03', color: 0xf7ce81, paths: [
    ring(.65), [[0,.64],[0,.91]], [[-.65,0],[-.91,0]], [[.65,0],[.91,0]], [[0,-.64],[0,-.91]],
    [[-.45,.45],[-.65,.65]], [[.45,.45],[.65,.65]], [[-.45,-.45],[-.65,-.65]], [[.45,-.45],[.65,-.65]],
    [[0,.37],[0,0],[.34,-.18]] ] },
  { id: 'W04', color: 0xe9adff, paths: [
    [[-.97,.05],[-.71,.05],[-.50,.42],[-.28,-.44],[-.02,.77],[.22,-.52],[.43,.34],[.63,-.07],[.93,-.07]],
    [[-.87,-.54],[-.62,-.54]], [[.46,.55],[.86,.55]] ] },
  { id: 'W05', color: 0xffaccc, paths: [
    [[0,.20],[-.17,.46],[-.17,.68],[0,.80],[.17,.68],[.17,.46],[0,.20], [.30,.47],[.58,.45],
      [.64,.26],[.48,.10],[.18,.05],[.28,-.19],[.30,-.42],[.14,-.53],[0,-.37],[-.12,-.52],[-.31,-.43],
      [-.34,-.19],[-.17,.04],[-.49,.08],[-.66,.24],[-.56,.43],[-.31,.47],[0,.20]],
    [[0,-.37],[0,-.76],[-.29,-.81]], [[0,-.67],[.33,-.60]] ] },
  { id: 'W06', color: 0x9adcfb, paths: [
    [[-.93,-.12],[-.76,-.01],[-.55,-.05],[-.40,-.19],[-.22,-.16],[-.02,-.06]],
    [[-.34,.41],[-.15,.60],[.06,.60],[.24,.44],[.44,.48],[.59,.66]],
    [[.16,-.34],[.36,-.26],[.55,-.37],[.65,-.49],[.83,-.46],[.98,-.36]] ] },
  { id: 'W07', color: 0xe6bbff, paths: [
    [[-.77,-.51],[-.93,-.28],[-.93,.28],[-.77,.51],[-.61,.28],[-.61,-.28],[-.77,-.51]],
    [[.77,-.55],[.57,-.29],[.57,.29],[.77,.55],[.97,.29],[.97,-.29],[.77,-.55]],
    [[-.75,.0],[-.52,.14],[-.29,.23],[.01,.21],[.27,.04],[.46,-.07],[.73,.0]],
    [[.26,.26],[.53,-.09],[.19,-.22]] ] },
  { id: 'W08', color: 0xe2c0fe, paths: [
    [[0,.86],[-.61,-.08],[-.42,-.55],[0,-.72],[.42,-.55],[.61,-.08],[0,.86]],
    [[-.61,-.08],[0,-.31],[.61,-.08]], [[0,-.72],[0,-.31],[0,.86]], [[-.85,.30],[-.62,.16]], [[.64,.18],[.91,.33]] ] },
  { id: 'W09', color: 0xb2b5fb, paths: [
    [[-.88,-.29],[-.57,.06],[-.23,-.19],[.12,.37],[.49,.21],[.87,.55]],
    [[-.60,.29],[-.60,-.13]], [[-.77,.08],[-.43,.08]],
    [[.13,.62],[.13,.16]], [[-.07,.39],[.34,.39]],
    [[.86,.74],[.86,.36]], [[.66,.55],[1.04,.55]] ] },
  { id: 'L01', color: 0xffdc8f, paths: [
    [[-.40,-.74],[.42,-.74]], [[-.31,-.73],[-.21,.25],[.21,.25],[.31,-.73]],
    [[-.29,.27],[-.29,.50],[0,.73],[.29,.50],[.29,.27],[-.29,.27]],
    [[-.21,.40],[-.81,.61]], [[-.24,.38],[-.88,.30]], [[.21,.40],[.81,.61]], [[.23,.38],[.89,.30]] ] },
] as const satisfies readonly Motif[];

function strokeGeometry(paths: readonly Stroke[], radius: number): THREE.BufferGeometry {
  const tubes = paths.map(path => {
    const pts = path.map(([x, y]) => new THREE.Vector3(x, y, 0));
    const curve = new THREE.CurvePath<THREE.Vector3>();
    for (let i = 1; i < pts.length; i++) curve.add(new THREE.LineCurve3(pts[i - 1], pts[i]));
    return new THREE.TubeGeometry(curve, Math.max(3, path.length * 3), radius, 5, false);
  });
  try {
    const merged = mergeGeometries(tubes);
    if (!merged) throw new Error('Incompatible courtyard stroke geometry.');
    return merged;
  } finally {
    for (const tube of tubes) tube.dispose();
  }
}

function paint(scope: ResourceScope, name: string, paths: readonly Stroke[], radius: number, color: number) {
  const material = scope.track(new THREE.MeshBasicMaterial({
    color, toneMapped: false, transparent: true, depthWrite: false,
  }));
  const mesh = new THREE.Mesh(scope.track(strokeGeometry(paths, radius)), material);
  mesh.name = name;
  return mesh;
}

const crown: readonly Stroke[] = [
  [[-10.1,0],[-8.6,.88],[-6.9,1.45],[-5.2,1.90],[-3.45,2.22],[-1.75,2.38],[0,2.44],
    [1.75,2.38],[3.45,2.22],[5.2,1.90],[6.9,1.45],[8.6,.88],[10.1,0]],
  [[-10.1,-.14],[-8.6,.68],[-6.9,1.26],[-5.2,1.70],[-3.45,2.01],[-1.75,2.15],[0,2.23],
    [1.75,2.15],[3.45,2.01],[5.2,1.70],[6.9,1.26],[8.6,.68],[10.1,-.14]],
  [[0,2.08],[-.34,1.52],[0,1.01],[.34,1.52],[0,2.08]],
];

type Scene = {
  readonly scope: ResourceScope;
  readonly root: THREE.Group;
  readonly symbols: readonly ReturnType<typeof paint>[];
  readonly arch: ReturnType<typeof paint>;
};

/** Scoped render-only projection of the existing completion ceremony. Does not
 * own Passport, playback time, collision, global light, or any frame callbacks. */
export class CourtyardReturnFinale {
  private scene: Scene | null = null;
  private disposed = false;
  constructor(private readonly parent: THREE.Object3D) {}
  get resourceCount(): number { return this.scene?.scope.size ?? 0; }

  show(frame: FinaleVisualFrame | null): void {
    if (this.disposed) return;
    if (!frame) {
      this.release();
      return;
    }
    const { symbols, arch } = this.scene ?? this.mount();
    const all = frame.phase !== 'cue';
    const strength = THREE.MathUtils.clamp(frame.strength, 0, 1);
    arch.material.opacity = frame.phase === 'quiet' ? .56 : all ? .48 + .42 * strength : .34;
    symbols.forEach((symbol, i) => {
      const highlight = frame.cueId === MOTIFS[i].id;
      symbol.material.opacity = frame.phase === 'quiet' ? .78 : all ? .58 + .32 * strength
        : highlight ? .66 + .27 * strength : .30;
      symbol.scale.setScalar(frame.phase === 'quiet' ? 1 : all
        ? 1 + .09 * strength : highlight ? 1 + .10 * strength : 1);
    });
  }

  private mount(): Scene {
    const scope = new ResourceScope('courtyard-return-finale');
    const root = new THREE.Group();
    root.name = 'courtyard-return-finale';
    root.position.set(0, GROUND_Y + 3.2, STAGE_Z);
    try {
      const arch = paint(scope, 'courtyard-gold-thread', crown, .024, 0xffd995);
      arch.position.z = -.12;
      const symbols = MOTIFS.map(({ id, color, paths }, i) => {
        const symbol = paint(scope, 'courtyard-world-' + id, paths, .053, color);
        const x = (i - (MOTIFS.length - 1) / 2) * 2.14;
        symbol.position.set(x, .88 * (1 - (x / 10.8) ** 2), 0);
        return symbol;
      });
      root.add(arch, ...symbols);
      this.parent.add(root);
      const scene = { scope, root, arch, symbols };
      this.scene = scene;
      return scene;
    } catch (error) {
      scope.dispose();
      throw error;
    }
  }

  private release(): void {
    if (!this.scene) return;
    this.scene.root.removeFromParent();
    this.scene.scope.dispose();
    this.scene = null;
  }

  dispose(): void {
    this.release();
    this.disposed = true;
  }
}
