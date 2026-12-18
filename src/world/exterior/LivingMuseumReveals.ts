import * as THREE from 'three';
import type { ResourceScope } from '../../assets/ResourceScope';
import type { Passport } from '../../state/Passport';
import { ALL_POCKET_WORLD_IDS, type PocketWorldId } from '../pocket/types';
import { ENTRANCE_PORTAL_Z, GROUND_Y, type Vec3 } from '../layout';

export const revealTitles = {
  W01: 'Ocean Procession', W02: 'Echoes of Prehistory', W03: 'Mechanical Heartbeat',
  W04: 'Kinetic Symphony', W05: 'Impossible Bloom', W06: 'Sky Procession',
  W07: 'Impossible Delivery System', W08: 'Prismatic Courtyard', W09: 'Celestial Resurrection',
  W10: "Hero's Return", L01: 'Guardian of the Horizon',
} as const satisfies Record<PocketWorldId, string>;

export const MOUNTED_REVEALS = ['W01', 'W03', 'W05'] as const;

export function exteriorRevealState(passport: Pick<Passport, 'hasStamp' | 'hasBonusCompleted' | 'hasVisited'>) {
  const complete = (id: PocketWorldId) => id === 'L01' ? passport.hasBonusCompleted(id) : passport.hasStamp(id);
  return {
    worlds: ALL_POCKET_WORLD_IDS.map(id => ({ id, title: revealTitles[id], visited: passport.hasVisited(id), complete: complete(id) })),
    allComplete: ALL_POCKET_WORLD_IDS.every(complete),
  };
}

function named(name: string) {
  const object = new THREE.Group();
  object.name = name;
  return object;
}

function material(scope: ResourceScope, color: number, emissive = 0) {
  return scope.track(new THREE.MeshStandardMaterial({ color, roughness: 0.67, metalness: 0.20, emissive, emissiveIntensity: 0.34 }));
}

export function makeImpossibleBloom(scope: ResourceScope, planterCenters: readonly Vec3[]): THREE.Group {
  const root = named('forge-w05-impossible-bloom');
  // Every root comes from the existing planter positions. No new collision, door obstruction or floor.
  const clusters = scope.track(new THREE.InstancedMesh(
    scope.track(new THREE.IcosahedronGeometry(1, 1)), material(scope, 0x306a41, 0x102e17), planterCenters.length * 3,
  ));
  const petals = scope.track(new THREE.InstancedMesh(
    scope.track(new THREE.DodecahedronGeometry(1, 0)), material(scope, 0xffffff, 0x321a22), planterCenters.length * 4,
  ));
  const dummy = new THREE.Object3D();
  const palette = [0xf781ad, 0xffb970, 0xf7d8e1, 0xbb91f8, 0xe5727f];
  planterCenters.forEach(([x,y,z], i) => {
    for (let j = 0; j < 3; j++) {
      const angle = j * 2.4 + i * 1.2;
      dummy.position.set(x + Math.cos(angle) * 0.32, y + 0.86 * (j + 1), z + Math.sin(angle) * 0.32);
      dummy.rotation.set(0.18 * j, angle, -0.10 * j);
      dummy.scale.set(0.48, 0.76 - (j * 0.07), 0.55);
      dummy.updateMatrix();
      clusters.setMatrixAt(i * 3 + j, dummy.matrix);
    }
    for (let j = 0; j < 4; j++) {
      const angle = j * 2.35 + i * 1.3;
      dummy.position.set(x + Math.cos(angle) * 0.45, y + 0.75 + j * 0.54, z + Math.sin(angle) * 0.45);
      dummy.rotation.set(angle, j * 0.5, -angle / 4);
      dummy.scale.set(0.30, 0.20, 0.32);
      dummy.updateMatrix();
      petals.setMatrixAt(i * 4 + j, dummy.matrix);
      petals.setColorAt(i * 4 + j, new THREE.Color(palette[(i + j) % palette.length]));
    }
  });
  clusters.instanceMatrix.needsUpdate = true;
  petals.instanceMatrix.needsUpdate = true;
  if (petals.instanceColor) petals.instanceColor.needsUpdate = true;
  clusters.computeBoundingSphere();
  petals.computeBoundingSphere();
  root.add(clusters, petals);
  root.visible = false;
  return root;
}

function buildOcean(scope: ResourceScope) {
  const group = named('forge-w01-ocean-procession');
  // Surveyed within the existing water polygon; visual effects have no collision.
  group.position.set(94, GROUND_Y - 0.94, 0);
  const plume = scope.track(new THREE.MeshBasicMaterial({ color: 0x80e6ea, transparent: true, opacity: 0.55, depthWrite: false }));
  const waterForms = scope.track(new THREE.MeshStandardMaterial({ color: 0x66c9df, emissive: 0x1b658c, emissiveIntensity: 0.80, roughness: 0.29, metalness: 0.20, transparent: true, opacity: 0.73, depthWrite: false }));
  const ripple = scope.track(new THREE.MeshBasicMaterial({ color: 0x92e9d7, transparent: true, opacity: 0.35, depthWrite: false }));
  const jets = named('ascending-water-jets');
  const path = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, 0.1, 0), new THREE.Vector3(0.38, 17, 0), new THREE.Vector3(6.6, 0.08, 0));
  const stream = scope.track(new THREE.TubeGeometry(path, 25, 0.13, 4, false));
  for (let i = 0; i < 7; i++) {
    const mesh = new THREE.Mesh(stream, plume);
    mesh.rotation.y = i * Math.PI * 2 / 7;
    mesh.scale.y = 0.86 + (i % 3) * 0.16;
    jets.add(mesh);
  }
  const ringGeo = scope.track(new THREE.TorusGeometry(1, 0.035, 4, 30));
  for (const radius of [2.6, 5.1, 8.4]) {
    const ring = new THREE.Mesh(ringGeo, ripple);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.06;
    ring.scale.setScalar(radius);
    group.add(ring);
  }
  group.add(jets);
  const unit = scope.track(new THREE.IcosahedronGeometry(1, 2));
  const part = (parent: THREE.Group, p: Vec3, scale: Vec3, roll = 0) => {
    const mesh = new THREE.Mesh(unit, waterForms);
    mesh.position.set(...p);
    mesh.scale.set(...scale);
    mesh.rotation.z = roll;
    parent.add(mesh);
  };
  const whale = named('watery-whale');
  part(whale, [0, 0, 0], [2.7, 0.76, 0.9]);
  part(whale, [2.31, 0.06, 0], [0.92, 0.59, 0.80]);
  part(whale, [-2.4, 0.20, 0.51], [0.7, 0.14, 0.60]);
  part(whale, [-2.4, 0.20, -0.51], [0.7, 0.14, 0.60]);
  part(whale, [0.23, -0.22, 1.1], [0.70, 0.12, 1.14]);
  const turtle = named('watery-sea-turtle');
  part(turtle, [0, 0, 0], [1.37, 0.68, 0.99]);
  part(turtle, [1.48, -0.06, 0], [0.55, 0.37, 0.41]);
  for (const sign of [-1, 1]) {
    part(turtle, [0.65, -0.16, sign * 1.03], [0.60, 0.14, 0.81], sign * 0.12);
    part(turtle, [-0.94, -0.14, sign * 0.72], [0.50, 0.14, 0.52]);
  }
  const ray = named('watery-manta-ray');
  part(ray, [0.25, 0, 0], [1.16, 0.27, 0.68]);
  part(ray, [-0.97, 0, 0], [1.24, 0.055, 0.07]);
  for (const sign of [-1, 1]) {
    const points = new THREE.BufferGeometry();
    points.setAttribute('position', new THREE.Float32BufferAttribute([0.98, 0, sign * 0.42, -0.38, 0.01, sign * 2.18, -0.88, 0, sign * 0.24, 0.27, 0.24, sign * 0.87], 3));
    points.setIndex([0, 1, 3, 1, 2, 3, 2, 0, 3, 1, 0, 2]);
    points.computeVertexNormals();
    const wing = new THREE.Mesh(scope.track(points), waterForms);
    ray.add(wing);
  }
  const animals = [whale, turtle, ray];
  group.add(...animals);
  const update = (t: number, quiet: boolean) => {
    plume.opacity = quiet ? 0.35 : 0.52 + 0.10 * Math.sin(t * 0.6);
    animals.forEach((body, i) => {
      const phase = (quiet ? 0 : t * 0.22) + i * Math.PI * 2 / 3;
      const radius = i === 1 ? 10 : 12;
      body.position.set(Math.cos(phase) * radius, 4.4 + (quiet ? 0 : Math.sin(phase * 2) * 0.30) + i * 0.43, Math.sin(phase) * radius);
      body.rotation.set(0, -phase - Math.PI / 2, quiet ? 0 : Math.sin(phase * 2) * 0.055);
    });
  };
  update(0, true);
  return { group, update };
}

function buildHeartbeat(scope: ResourceScope, base: THREE.Vector3) {
  const group = named('forge-w03-mechanical-heartbeat');
  const machine = named('sundial-escapement');
  machine.position.copy(base);
  machine.position.y += 0.67;
  machine.rotation.y = 0.33;
  const brass = material(scope, 0xc39450, 0x805021);
  const bronze = material(scope, 0x702e2b, 0x492c18);
  const tooth = scope.track(new THREE.BoxGeometry(0.103, 0.081, 0.077));
  function cog(teeth: number, radius: number, x: number) {
    const g = named(teeth + '-tooth-clockwork-cog');
    const rim = new THREE.Mesh(scope.track(new THREE.TorusGeometry(radius * 0.89, 0.035, 6, teeth * 2)), bronze);
    g.position.x = x;
    g.add(rim);
    const teethMesh = scope.track(new THREE.InstancedMesh(tooth, brass, teeth));
    const m = new THREE.Object3D();
    for (let i = 0; i < teeth; i++) {
      const angle = i * Math.PI * 2 / teeth;
      m.position.set(Math.cos(angle) * radius, Math.sin(angle) * radius, 0);
      m.rotation.z = angle;
      m.updateMatrix();
      teethMesh.setMatrixAt(i, m.matrix);
    }
    teethMesh.instanceMatrix.needsUpdate = true;
    teethMesh.computeBoundingSphere();
    g.add(teethMesh);
    return g;
  }
  // Shallow z offset at the mesh point prevents intersecting solid teeth.
  const lead = cog(20, 0.36, -0.25);
  const follow = cog(13, 0.234, 0.357);
  follow.position.z = 0.082;
  const lever = named('visible-escapement-lever');
  const arm = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.065, 0.38, 0.064)), brass);
  arm.position.y = -0.18;
  lever.position.set(0.37, 0.36, 0.10);
  lever.add(arm);
  machine.add(lead, follow, lever);
  group.add(machine);
  const glow = [new THREE.MeshBasicMaterial({ color: 0xf5bd73, transparent: true, opacity: 0.46, depthWrite: false }), new THREE.MeshBasicMaterial({ color: 0xf5bd73, transparent: true, opacity: 0.46, depthWrite: false })].map(m => scope.track(m));
  const glazing = scope.track(new THREE.PlaneGeometry(3.02, 1.72));
  // Inset windows, not scene-wide lighting or a flash.
  glow.forEach((mat, i) => {
    const pane = new THREE.Mesh(glazing, mat);
    pane.name = i === 0 ? 'west-heartbeat-window' : 'east-heartbeat-window';
    pane.position.set(i === 0 ? -11.2 : 11.2, 6.8, ENTRANCE_PORTAL_Z + 0.57);
    group.add(pane);
  });
  const update = (t: number, quiet: boolean) => {
    const beat = quiet ? 0 : t * 1.45;
    lead.rotation.z = -beat * 0.44;
    follow.rotation.z = beat * 0.44 * 20 / 13;
    lever.rotation.z = quiet ? 0 : 0.18 * Math.sin(beat * Math.PI);
    const pulse = quiet ? 0 : Math.sin(beat * Math.PI);
    glow[0].opacity = 0.26 + pulse * 0.13;
    glow[1].opacity = 0.26 - pulse * 0.13;
  };
  update(0, true);
  return { group, update };
}

/** Owns only exterior scenery, never Passport writes, navigation, sound, or a second frame loop. */
export class LivingMuseumReveals {
  readonly root = named('dex-forge-living-museum');
  private ocean: ReturnType<typeof buildOcean> | null = null;
  private heartbeat: ReturnType<typeof buildHeartbeat> | null = null;
  private seconds = 0;
  private unbind: (() => void) | null = null;

  constructor(
    private readonly scope: ResourceScope,
    private readonly sundial: THREE.Object3D,
    private readonly bloom: THREE.Group,
  ) {}

  connect(passport: Passport): void {
    this.unbind?.();
    const sync = () => {
      if (passport.hasStamp('W01') && !this.ocean) {
        this.ocean = buildOcean(this.scope);
        this.root.add(this.ocean.group);
      }
      if (passport.hasStamp('W03') && !this.heartbeat) {
        this.heartbeat = buildHeartbeat(this.scope, this.sundial.getWorldPosition(new THREE.Vector3()));
        this.root.add(this.heartbeat.group);
      }
      if (this.ocean) this.ocean.group.visible = passport.hasStamp('W01');
      if (this.heartbeat) this.heartbeat.group.visible = passport.hasStamp('W03');
      this.bloom.visible = passport.hasStamp('W05');
    };
    sync();
    this.unbind = passport.subscribe(sync);
  }

  update(dt: number, reduced: boolean): void {
    if (!reduced && Number.isFinite(dt) && dt > 0) this.seconds = (this.seconds + Math.min(dt, 0.1)) % 2048;
    if (this.ocean?.group.visible) this.ocean.update(this.seconds, reduced);
    if (this.heartbeat?.group.visible) this.heartbeat.update(this.seconds, reduced);
  }

  dispose(): void {
    this.unbind?.();
    this.unbind = null;
  }
}
