import * as THREE from 'three';
import type { ResourceScope } from '../../assets/ResourceScope';
import type { DistantMuseumReveals } from './DistantMuseumReveals';
import { ForgeForeshadowClues } from '../ForgeForeshadowClues';
import type { Passport } from '../../state/Passport';
import { ALL_POCKET_WORLD_IDS, type PocketWorldId } from '../pocket/types';
import { ENTRANCE_PORTAL_Z, GROUND_Y, type Vec3 } from '../layout';
import { LAND_SUPPORT_Y } from './IslandSiteLayout';
import {
  evaluateFernIslandEchoes,
  evaluateLagoonChoreography,
  evaluateMechanicalHeartbeat,
} from '../../next50/worldLabsA';

export const revealTitles = {
  W01: 'Ocean Procession', W02: 'Echoes of Prehistory', W03: 'Mechanical Heartbeat',
  W04: 'Kinetic Symphony', W05: 'Impossible Bloom', W06: 'Sky Procession',
  W07: 'Impossible Delivery System', W08: 'Prismatic Courtyard', W09: 'Celestial Resurrection',
  W10: "Hero's Return", L01: 'Guardian of the Horizon',
} as const satisfies Record<PocketWorldId, string>;

export const MOUNTED_REVEALS = ['W01', 'W02', 'W03', 'W05'] as const;

const LAGOON_SETTLED_SECONDS = 12;
const PRESENTATION_SAMPLES_PER_SECOND = 12;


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
  const stemsPerPlanter = 5;
  const clusters = scope.track(new THREE.InstancedMesh(
    scope.track(new THREE.IcosahedronGeometry(1, 1)), material(scope, 0x306a41, 0x102e17), planterCenters.length * stemsPerPlanter,
  ));
  clusters.name = 'forge-w05-perimeter-leaf-canopy';
  const petals = scope.track(new THREE.InstancedMesh(
    scope.track(new THREE.DodecahedronGeometry(1, 0)), material(scope, 0xffffff, 0x321a22), planterCenters.length * 4,
  ));
  const dummy = new THREE.Object3D();
  const palette = [0xf781ad, 0xffb970, 0xf7d8e1, 0xbb91f8, 0xe5727f];
  planterCenters.forEach(([x,y,z], i) => {
    for (let j = 0; j < stemsPerPlanter; j++) {
      const angle = j * 2.4 + i * 1.2;
      // Fill the glass sightline upward, rather than widening into the visitor aisle.
      // The native troughs own the only floor footprint and the existing colliders.
      dummy.position.set(x + Math.cos(angle) * 0.18, y + 0.62 + j * 0.54, z + Math.sin(angle) * 0.18);
      dummy.rotation.set(0.07 * j, angle, -0.045 * j);
      dummy.scale.set(0.52, 0.84 - (j * 0.05), 0.55);
      dummy.updateMatrix();
      clusters.setMatrixAt(i * stemsPerPlanter + j, dummy.matrix);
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
  // The choreography module provides absolute positions. The group remains
  // rooted at the existing fountain so the jets and ring geometry stay put.
  let sampleFrame = -1;
  let sampleQuiet: boolean | null = null;
  let sample = evaluateLagoonChoreography(0);
  let nextSample = sample;
  const orbit = new THREE.Vector2();
  const update = (t: number, quiet: boolean) => {
    const frame = Math.floor(t * PRESENTATION_SAMPLES_PER_SECOND);
    if (frame !== sampleFrame || sampleQuiet !== quiet) {
      const sampleTime = frame / PRESENTATION_SAMPLES_PER_SECOND;
      sample = evaluateLagoonChoreography(sampleTime, { reducedMotion: quiet });
      nextSample = quiet ? sample : evaluateLagoonChoreography(sampleTime + 1 / PRESENTATION_SAMPLES_PER_SECOND);
      sampleFrame = frame;
      sampleQuiet = quiet;
    }
    const u = quiet ? 0 : t * PRESENTATION_SAMPLES_PER_SECOND - frame;
    plume.opacity = 0.18 + 0.44 * THREE.MathUtils.lerp(sample.fountainTurbulence, nextSample.fountainTurbulence, u);
    animals.forEach((body, i) => {
      const now = sample.creatures[i];
      const next = nextSample.creatures[i];
      body.position.set(
        THREE.MathUtils.lerp(now.position[0], next.position[0], u) - group.position.x,
        THREE.MathUtils.lerp(now.position[1], next.position[1], u) - group.position.y,
        THREE.MathUtils.lerp(now.position[2], next.position[2], u) - group.position.z,
      );
      // Existing mesh's nose faces +X. Use tangent direction when moving;
      // in reduced motion keep a static outward, distinct silhouette.
      orbit.set(next.position[0] - now.position[0], next.position[2] - now.position[2]);
      if (orbit.lengthSq() < 0.00001) orbit.set(body.position.x, body.position.z);
      body.rotation.set(0, -Math.atan2(orbit.y, orbit.x), 0);
      const edgeScale = THREE.MathUtils.clamp((Math.min(now.waterClearanceM, next.waterClearanceM) - 0.25) / 4, 0, 1);
      const scale = Math.min(edgeScale, THREE.MathUtils.lerp(now.emergenceProgress, next.emergenceProgress, u));
      body.scale.setScalar(scale);
      body.visible = scale > 0.02;
    });
  };
  update(LAGOON_SETTLED_SECONDS, true);
  return { group, update };
}

/** Scoped, visual-only silhouette on the far side of the existing west fern ravine. */
function buildFernEcho(scope: ResourceScope) {
  const group = named('forge-w02-echoes-of-prehistory');
  const tone = scope.track(new THREE.MeshBasicMaterial({
    color: 0x738574, transparent: true, opacity: 0.67, depthWrite: false,
  }));
  const orb = scope.track(new THREE.IcosahedronGeometry(1, 1));
  const part = (x: number, y: number, z: number, sx: number, sy: number, sz: number, pitch = 0) => {
    const piece = new THREE.Mesh(orb, tone);
    piece.position.set(x, y, z);
    piece.scale.set(sx, sy, sz);
    piece.rotation.x = pitch;
    group.add(piece);
  };
  // One long-necked prehistoric silhouette, traveling across the viewer's
  // westward sightline. Existing ferns and boulders occlude it normally.
  part(0, -0.83, 0, 0.99, 1.13, 2.1);
  part(0, 0.08, 1.53, 0.62, 1.23, 0.89, 0.62);
  part(0, 1.56, 2.30, 0.44, 1.49, 0.53, 0.44);
  part(0, 2.72, 2.95, 0.48, 0.50, 0.78);
  part(0, -1.13, -2.38, 0.54, 0.48, 1.52, 0.17);
  part(0, -0.90, -3.92, 0.23, 0.26, 0.96, 0.20);
  for (const side of [-1, 1]) {
    part(side * 0.56, -1.98, 1.02, 0.30, 1.13, 0.31, side * 0.08);
    part(side * 0.62, -1.99, -0.97, 0.33, 1.12, 0.35, side * -0.09);
  }
  const update = (t: number, quiet: boolean) => {
    // The noticeability lab rates a fixed approach viewpoint. Do not gate
    // rendering on camera facing or on a report made from a made-up visitor.
    const sample = evaluateFernIslandEchoes(t, [-125, LAND_SUPPORT_Y + 1.6, -5], -Math.PI / 2, { reducedMotion: quiet });
    group.position.set(...sample.silhouettePosition);
    tone.opacity = quiet ? 0.67 : 0.62 + 0.06 * Math.sin(t * 0.28);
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
  // Rebuild the Forge Clockwork study's linked dial idea at the real
  // Causality assembly, rather than importing its synthetic courtyard.
  // Both indicators share geometry and the existing 48-beat drive.
  const dialBack = scope.track(new THREE.CircleGeometry(0.149, 24));
  const dialRim = scope.track(new THREE.RingGeometry(0.142, 0.162, 24));
  const dialTicks = scope.track(new THREE.BoxGeometry(0.010, 0.022, 0.009));
  const dialHand = scope.track(new THREE.BoxGeometry(0.011, 0.105, 0.012));
  const dialInk = material(scope, 0x182733, 0x0b1a24);
  const dialGold = material(scope, 0xffd898, 0xd99a4e);
  const perimeter = new THREE.Object3D();
  const tickMatrices: THREE.Matrix4[] = [];
  for (let index = 0; index < 12; index++) {
    const tick = index * Math.PI / 6;
    perimeter.position.set(0.117 * Math.sin(tick), 0.117 * Math.cos(tick), 0.017);
    perimeter.rotation.z = -tick;
    perimeter.scale.set(1, index % 3 === 0 ? 1.35 : 0.72, 1);
    perimeter.updateMatrix();
    tickMatrices.push(perimeter.matrix.clone());
  }
  const indicators = [-0.42, 0.20].map((x, index) => {
    const face = named(index === 0 ? 'forge-w03-clock-dial-left' : 'forge-w03-clock-dial-right');
    face.position.set(x, 0.48, 0.14);
    const field = new THREE.Mesh(dialBack, dialInk);
    const ring = new THREE.Mesh(dialRim, dialGold);
    ring.position.z = 0.006;
    const ticks = scope.track(new THREE.InstancedMesh(dialTicks, dialGold, tickMatrices.length));
    tickMatrices.forEach((matrix, tick) => ticks.setMatrixAt(tick, matrix));
    ticks.instanceMatrix.needsUpdate = true;
    ticks.computeBoundingSphere();
    const minute = named('forge-w03-minute');
    const hour = named('forge-w03-hour');
    const minuteNeedle = new THREE.Mesh(dialHand, dialGold);
    const hourNeedle = new THREE.Mesh(dialHand, brass);
    minuteNeedle.position.y = 0.045;
    hourNeedle.position.y = 0.027;
    hourNeedle.scale.set(1.42, 0.68, 1);
    minute.position.z = 0.028;
    hour.position.z = 0.023;
    minute.add(minuteNeedle);
    hour.add(hourNeedle);
    face.add(field, ring, ticks, minute, hour);
    machine.add(face);
    return { minute, hour };
  });
  const glow = [new THREE.MeshBasicMaterial({ color: 0xf5bd73, transparent: true, opacity: 0.46, depthWrite: false }), new THREE.MeshBasicMaterial({ color: 0xf5bd73, transparent: true, opacity: 0.46, depthWrite: false })].map(m => scope.track(m));
  const glazing = scope.track(new THREE.PlaneGeometry(3.02, 1.72));
  // Inset windows, not scene-wide lighting or a flash.
  glow.forEach((mat, i) => {
    const pane = new THREE.Mesh(glazing, mat);
    pane.name = i === 0 ? 'west-heartbeat-window' : 'east-heartbeat-window';
    pane.position.set(i === 0 ? -11.2 : 11.2, 6.8, ENTRANCE_PORTAL_Z + 0.57);
    group.add(pane);
  });
  // Intermediate receivers are flush inlays, not additional point lights.
  // Keep moving parts on the original sundial and the existing facade planes.
  const pulseRing = scope.track(new THREE.RingGeometry(0.21, 0.35, 14));
  const receivers = [1, 2].map(index => {
    const node = evaluateMechanicalHeartbeat(0, { reducedMotion: true }).nodes[index];
    const mat = scope.track(new THREE.MeshBasicMaterial({
      color: 0xe7a54f, transparent: true, opacity: 0.27, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1,
    }));
    const light = new THREE.Mesh(pulseRing, mat);
    light.name = 'forge-w03-' + node.id + '-inlay';
    light.rotation.x = -Math.PI / 2;
    light.position.set(node.position[0], GROUND_Y + 0.05, node.position[2]);
    group.add(light);
    return mat;
  });
  let lastFrame = -1;
  let lastQuiet: boolean | null = null;
  let sample = evaluateMechanicalHeartbeat(0);
  let nextSample = sample;
  const update = (t: number, quiet: boolean) => {
    const beat = quiet ? 0 : t * (48 / 60) * Math.PI * 2;
    lead.rotation.z = -beat * 0.44;
    follow.rotation.z = beat * 0.44 * 20 / 13;
    lever.rotation.z = quiet ? 0 : 0.18 * Math.sin(beat);
    for (const { minute, hour } of indicators) {
      // Presentation-only display. Quiet mode pins two matching readable hands.
      minute.rotation.z = Math.PI / 3 - (quiet ? 0 : beat / 12);
      hour.rotation.z = -Math.PI / 3 - (quiet ? 0 : beat / 144);
    }
    const frame = Math.floor(t * PRESENTATION_SAMPLES_PER_SECOND);
    if (frame !== lastFrame || quiet !== lastQuiet) {
      const sec = frame / PRESENTATION_SAMPLES_PER_SECOND;
      sample = evaluateMechanicalHeartbeat(sec, { reducedMotion: quiet });
      nextSample = quiet ? sample : evaluateMechanicalHeartbeat(sec + 1 / PRESENTATION_SAMPLES_PER_SECOND);
      lastFrame = frame;
      lastQuiet = quiet;
    }
    const u = quiet ? 0 : t * PRESENTATION_SAMPLES_PER_SECOND - frame;
    const intensity = (index: number) => THREE.MathUtils.lerp(sample.nodes[index].pulseIntensity, nextSample.nodes[index].pulseIntensity, u);
    receivers[0].opacity = 0.16 + intensity(1) * 0.34;
    receivers[1].opacity = 0.16 + intensity(2) * 0.34;
    glow[0].opacity = 0.16 + intensity(3) * 0.31;
    glow[1].opacity = 0.16 + intensity(4) * 0.31;
  };
  update(0, true);
  return { group, update };
}

/** Owns only exterior scenery, never Passport writes, navigation, sound, or a second frame loop. */
export class LivingMuseumReveals {
  readonly root = named('dex-forge-living-museum');
  private readonly clues: ForgeForeshadowClues;
  private ocean: ReturnType<typeof buildOcean> | null = null;
  private oceanAge = LAGOON_SETTLED_SECONDS;
  private echoes: ReturnType<typeof buildFernEcho> | null = null;
  private heartbeat: ReturnType<typeof buildHeartbeat> | null = null;
  private seconds = 0;
  private unbind: (() => void) | null = null;

  constructor(
    private readonly scope: ResourceScope,
    private readonly sundial: THREE.Object3D,
    private readonly bloom: THREE.Group,
    private readonly distant?: DistantMuseumReveals,
  ) {
    this.clues = new ForgeForeshadowClues(this.scope, 'exterior');
    this.root.add(this.clues.root);
    if (this.distant) this.root.add(this.distant.root);
  }

  connect(passport: Passport): void {
    this.unbind?.();
    let oceanWasStamped = false;
    const sync = (initial = false) => {
      const hasOcean = passport.hasStamp('W01');
      if (hasOcean && !this.ocean) {
        this.ocean = buildOcean(this.scope);
        this.root.add(this.ocean.group);
      }
      // Only an actual newly earned stamp starts the entrance choreography.
      // Rebuilding with a stored stamp or duplicate completed visits stay calm.
      if (hasOcean && !oceanWasStamped) {
        this.oceanAge = initial ? LAGOON_SETTLED_SECONDS : 0;
        this.ocean?.update(this.oceanAge, false);
      }
      oceanWasStamped = hasOcean;
      if (passport.hasStamp('W02') && !this.echoes) {
        this.echoes = buildFernEcho(this.scope);
        this.root.add(this.echoes.group);
      }
      if (passport.hasStamp('W03') && !this.heartbeat) {
        this.heartbeat = buildHeartbeat(this.scope, this.sundial.getWorldPosition(new THREE.Vector3()));
        this.root.add(this.heartbeat.group);
      }
      if (this.ocean) this.ocean.group.visible = hasOcean;
      if (this.echoes) this.echoes.group.visible = passport.hasStamp('W02');
      if (this.heartbeat) this.heartbeat.group.visible = passport.hasStamp('W03');
      this.bloom.visible = passport.hasStamp('W05');
      this.distant?.sync(passport);
      this.clues.sync(passport);
    };
    sync(true);
    this.unbind = passport.subscribe(() => sync());
  }

  update(dt: number, reduced: boolean, eye?: Vec3): void {
    if (!reduced && Number.isFinite(dt) && dt > 0) {
      const step = Math.min(dt, 0.1);
      this.seconds = (this.seconds + step) % 2048;
      if (this.ocean?.group.visible) this.oceanAge = Math.min(this.oceanAge + step, LAGOON_SETTLED_SECONDS + 2048);
    }
    if (this.ocean?.group.visible) this.ocean.update(this.oceanAge, reduced);
    if (this.echoes?.group.visible) this.echoes.update(this.seconds, reduced);
    if (this.heartbeat?.group.visible) this.heartbeat.update(this.seconds, reduced);
    if (eye) this.distant?.update(dt, reduced, eye);
  }

  dispose(): void {
    this.distant?.dispose();
    this.clues.root.removeFromParent();
    this.unbind?.();
    this.unbind = null;
  }
}
