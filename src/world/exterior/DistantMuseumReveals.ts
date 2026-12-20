import * as THREE from 'three';
import type { ResourceScope } from '../../assets/ResourceScope';
import type { Passport } from '../../state/Passport';
import { ENTRANCE_PORTAL_Z, GROUND_Y, type Vec3 } from '../layout';
import {
  isSiteLand, LAND_SUPPORT_Y, LIGHTHOUSE_PENINSULA_CENTER, OBSERVATORY_CENTER, PIER_JUNCTION,
} from './IslandSiteLayout';
import {
  analyzeGuardianSightlines,
  DEFAULT_SKY_PROCESSION_TRACKS,
  evaluateCelestialDial,
  evaluateHerosReturnStaging,
  type PrismaticEmitterSpec,
} from '../../next50/worldLabsB';

export const ARRIVAL_PRISMS: readonly PrismaticEmitterSpec[] = [
  { id: 'west-prism', position: [-17, GROUND_Y + 2, ENTRANCE_PORTAL_Z + 16], azimuthRad: -0.38, intensity: 0.58, spreadDeg: 24 },
  { id: 'east-prism', position: [17, GROUND_Y + 2, ENTRANCE_PORTAL_Z + 16], azimuthRad: 0.38, intensity: 0.58, spreadDeg: 24 },
];
const OBSERVATORY_VIEW_RADIUS = 24;
const GUARDIAN_PEAK = 0.66;
const TAU = 2 * Math.PI;

function group(name: string) {
  const node = new THREE.Group();
  node.name = name;
  return node;
}

function makeSky(scope: ResourceScope) {
  const root = group('forge-w06-sky-procession');
  const canopy = scope.track(new THREE.SphereGeometry(1, 18, 8, 0, TAU, 0, Math.PI / 2));
  const rim = scope.track(new THREE.TorusGeometry(1, 0.027, 5, 28));
  const ribbon = scope.track(new THREE.TorusGeometry(1, 0.042, 5, 28, Math.PI * 1.45));
  const forms = DEFAULT_SKY_PROCESSION_TRACKS.map((track, i) => {
    const form = group(track.id);
    const mat = scope.track(new THREE.MeshBasicMaterial({ color: [0x7be8d0, 0xedba83, 0xb8b0ff][i], side: THREE.DoubleSide }));
    const cloth = new THREE.Mesh(i === 2 ? ribbon : canopy, mat);
    cloth.scale.set(track.boundingRadiusM * 0.83, i === 2 ? 0.56 : 0.83, track.boundingRadiusM * 0.83);
    cloth.rotation.x = i === 2 ? -0.52 : 0;
    const border = new THREE.Mesh(rim, mat);
    border.rotation.x = Math.PI / 2;
    border.scale.setScalar(track.boundingRadiusM * 0.83);
    form.add(cloth, border);
    root.add(form);
    return form;
  });
  const update = (t: number, quiet: boolean) => {
    DEFAULT_SKY_PROCESSION_TRACKS.forEach((track, i) => {
      const phase = track.phaseRad + (quiet ? 0 : t * track.angularSpeed);
      forms[i].position.set(
        track.center[0] + Math.cos(phase) * track.radiusX,
        track.baseAltitudeY - Math.abs(Math.sin(phase)) * track.dipAmplitudeY,
        track.center[1] + Math.sin(phase) * track.radiusZ,
      );
      forms[i].rotation.y = phase;
    });
  };
  update(0, true);
  return { root, update };
}

function makePrisms(scope: ResourceScope) {
  const root = group('forge-w08-prismatic-courtyard');
  const blade = scope.track(new THREE.PlaneGeometry(0.32, 2.3));
  const palettes = [0xe779ab, 0xecb27a, 0xe7e39b, 0x7fe4d7, 0xa3aaff];
  const contents = ARRIVAL_PRISMS.map(spec => {
    const fan = group(spec.id);
    fan.position.set(...spec.position);
    fan.rotation.y = spec.azimuthRad;
    root.add(fan);
    return palettes.map((color, i) => {
      const mat = scope.track(new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true, opacity: 0.28, depthWrite: false }));
      const strip = new THREE.Mesh(blade, mat);
      strip.rotation.z = (i - 2) * 0.19;
      strip.position.set((i - 2) * 0.46, 0, 0);
      fan.add(strip);
      return { mat, strip };
    });
  });
  const update = (eye: Vec3, quiet: boolean) => {
    ARRIVAL_PRISMS.forEach((spec, emitter) => {
      const dx = eye[0] - spec.position[0], dz = eye[2] - spec.position[2];
      const heading = Math.atan2(dx, dz) - spec.azimuthRad;
      const offset = Math.atan2(Math.sin(heading), Math.cos(heading));
      const strength = Math.max(0, 1 - Math.abs(offset) / THREE.MathUtils.degToRad(spec.spreadDeg)) /
        (1 + Math.hypot(dx, dz) * 0.04);
      contents[emitter].forEach(({ mat, strip }, i) => {
        // No lights, bloom, fog, lens overlay, or screen tint: only these two sculptures change.
        mat.opacity = quiet ? 0.31 : 0.22 + strength * spec.intensity * 0.44;
        strip.rotation.y = quiet ? 0 : THREE.MathUtils.clamp(offset, -0.65, 0.65) * (i - 2) * 0.33;
      });
    });
  };
  return { root, update };
}

function makeObservatory(scope: ResourceScope) {
  const root = group('forge-w09-celestial-resurrection');
  root.position.set(...OBSERVATORY_CENTER);
  const dome = group('forge-w09-orrery-sky');
  root.add(dome);
  dome.position.y = 9.8;
  const coordinates = [
    [-5, 0.5, -1], [-3, 2, 0], [-1.2, 1, 2.1], [1.2, 2.7, 1.8], [4.8, 3.1, 0.2], [5.3, 0.4, -2.7],
    [3, -0.4, -4.1], [0, 1.2, -4], [-2.4, 1.7, -4.1], [-4.6, 0.1, -3.5], [0.3, 3.5, -1.8],
  ] as const;
  const stars = scope.track(new THREE.BufferGeometry());
  stars.setAttribute('position', new THREE.Float32BufferAttribute(coordinates.flat(), 3));
  const starMat = scope.track(new THREE.PointsMaterial({ color: 0xf1d9ae, size: 0.22, transparent: true, depthWrite: false }));
  dome.add(new THREE.Points(stars, starMat));
  const chords = scope.track(new THREE.BufferGeometry());
  const paths = [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8], [8, 9], [7, 10], [10, 3]];
  chords.setAttribute('position', new THREE.Float32BufferAttribute(paths.flatMap(([from, to]) => [...coordinates[from], ...coordinates[to]]), 3));
  const lineMat = scope.track(new THREE.LineBasicMaterial({ color: 0xbedfff, transparent: true, depthWrite: false }));
  dome.add(new THREE.LineSegments(chords, lineMat));
  const ringMat = scope.track(new THREE.MeshBasicMaterial({ color: 0xa3cac3, transparent: true, depthWrite: false }));
  const ring = new THREE.Mesh(scope.track(new THREE.TorusGeometry(6.1, 0.031, 5, 36)), ringMat);
  ring.name = 'forge-w09-local-sky-dial';
  ring.rotation.x = Math.PI * 0.45;
  dome.add(ring);
  const normalPlan = evaluateCelestialDial(0.88, { localizedRadiusM: OBSERVATORY_VIEW_RADIUS });
  const quietPlan = evaluateCelestialDial(0.88, { reducedMotion: true, localizedRadiusM: OBSERVATORY_VIEW_RADIUS });
  const update = (t: number, quiet: boolean, eye: Vec3) => {
    const distance = Math.hypot(eye[0] - OBSERVATORY_CENTER[0], eye[1] - OBSERVATORY_CENTER[1] - 2.2, eye[2] - OBSERVATORY_CENTER[2]);
    const fade = THREE.MathUtils.clamp((OBSERVATORY_VIEW_RADIUS - distance) / 7, 0, 1);
    root.visible = fade > 0;
    if (!root.visible) return;
    const plan = quiet ? quietPlan : normalPlan;
    const shift = quiet ? 0 : t * 0.022;
    dome.rotation.y = shift;
    ringMat.opacity = plan.orreryRingOpacity * fade * 0.61;
    starMat.opacity = plan.constellationIntensity * fade;
    lineMat.opacity = plan.constellationIntensity * fade * 0.5;
  };
  return { root, update };
}

function makeLighthouse(scope: ResourceScope, lighthouse: THREE.Object3D) {
  const turret = lighthouse.getObjectByName('lighthouse-fresnel-turret');
  const fore = turret?.getObjectByName('lighthouse-beam-fore') as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> | undefined;
  const beam = fore?.material;
  const oldOpacity = beam?.opacity ?? 0;
  const root = group('forge-l01-guardian-of-the-horizon');
  const pivot = group('forge-l01-offshore-guardian');
  root.add(pivot);
  const shape = scope.track(new THREE.IcosahedronGeometry(1, 2));
  const enamel = scope.track(new THREE.MeshBasicMaterial({ color: 0x28364e }));
  ([[0, 0, 0, 5.2, 0.82, 1.35], [-3.8, 0.14, 0, 1.6, 0.53, 0.84], [3.25, 0.61, 0, 2.1, 0.55, 1.1],
    [0.5, 0.7, 0, 0.61, 1.05, 0.42]] as const).forEach(([x, y, z, sx, sy, sz]) => {
    const mesh = new THREE.Mesh(shape, enamel);
    mesh.position.set(x, y, z);
    mesh.scale.set(sx, sy, sz);
    pivot.add(mesh);
  });
  const [lx, , lz] = LIGHTHOUSE_PENINSULA_CENTER;
  const guardianX = lx + 35, guardianZ = lz + 44;
  const offshore = [[0, 0], [-7, -2], [-7, 2], [7, -2], [7, 2]].every(([x, z]) => !isSiteLand(guardianX + x, guardianZ + z));
  const bearing = Math.atan2(guardianX - lx, guardianZ - lz);
  // Use the existing opposing Fresnel cones. A settled beam is never brighter
  // than the sightline model's no-flash peak, and no second light is created.
  const plan = analyzeGuardianSightlines(bearing, { peakBeamIntensity: GUARDIAN_PEAK });
  const setActive = (active: boolean) => {
    root.visible = active;
    if (beam) beam.opacity = active && plan.noHarshFlash ? Math.min(0.36, plan.peakBeamIntensity) : oldOpacity;
  };
  const update = (quiet: boolean) => {
    const beamAngle = turret?.rotation.y ?? bearing;
    const angularDistance = Math.acos(Math.abs(Math.cos(beamAngle - bearing)));
    const approach = THREE.MathUtils.clamp(1 - angularDistance / 0.56, 0, 1);
    const dive = quiet ? 0 : THREE.MathUtils.smoothstep(approach, 0.1, 1) * 2;
    pivot.visible = offshore;
    pivot.position.set(guardianX, -0.72 - dive, guardianZ);
  };
  setActive(false);
  update(true);
  return { root, setActive, update };
}

/**
 * 100-13 Hero's Return: the approved staging elements only — a cedar, a
 * weathered stone memorial, and green-and-gold banners at the Southern
 * Arrival Pier anchor. No Dexter likeness, no new rig, no canonical event,
 * no collider or route change: a visual-only persistent cosmetic driven by
 * the existing Passport W10 stamp. Quiet mode holds the banners still
 * (0 Hz, inside the staging kit's 0.1 Hz reduced-motion cap).
 */
export const HERO_RETURN_ANCHOR: Vec3 = [PIER_JUNCTION[0] + 6, LAND_SUPPORT_Y, PIER_JUNCTION[1] + 8];

function makeHeroReturn(scope: ResourceScope) {
  const plan = evaluateHerosReturnStaging({
    hasCedarTree: true,
    hasWeatheredStoneMemorial: true,
    hasGreenAndGoldBanners: true,
    introducesUnapprovedDexterLikeness: false,
    claimsNewCanonicalEvent: false,
    reducedMotion: true,
    bannerSwayHz: 0,
  });
  const root = group('forge-w10-heros-return');
  root.position.set(...HERO_RETURN_ANCHOR);
  // Face the pier path to the west so arriving and departing visitors read
  // the memorial and banners in profile against the southern shore.
  root.rotation.y = Math.PI / 2;
  root.visible = plan.ok;

  const stone = scope.track(new THREE.MeshStandardMaterial({ color: 0x8d8a80, roughness: 0.95, metalness: 0.02 }));
  const stoneDark = scope.track(new THREE.MeshStandardMaterial({ color: 0x6f6c63, roughness: 0.98, metalness: 0.02 }));
  const cedarWood = scope.track(new THREE.MeshStandardMaterial({ color: 0x6b4a33, roughness: 0.9, metalness: 0.02 }));
  const cedarLeaf = scope.track(new THREE.MeshStandardMaterial({
    color: 0x2e5d43, roughness: 0.85, metalness: 0.02, emissive: 0x123324, emissiveIntensity: 0.35,
  }));
  const bannerGreen = scope.track(new THREE.MeshStandardMaterial({
    color: 0x1f6b4a, roughness: 0.8, metalness: 0.05, side: THREE.DoubleSide,
    emissive: 0x0d3a28, emissiveIntensity: 0.4,
  }));
  const bannerGold = scope.track(new THREE.MeshStandardMaterial({
    color: 0xc9a227, roughness: 0.55, metalness: 0.35, side: THREE.DoubleSide,
    emissive: 0x5c4708, emissiveIntensity: 0.4,
  }));

  const memorial = group('forge-w10-stone-memorial');
  const plinth = new THREE.Mesh(scope.track(new THREE.BoxGeometry(2.4, 0.45, 1.1)), stoneDark);
  plinth.position.y = 0.22;
  const stele = new THREE.Mesh(scope.track(new THREE.BoxGeometry(1.5, 1.9, 0.42)), stone);
  stele.position.y = 1.35;
  const cap = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.78, 0.78, 0.42, 3, 1)), stoneDark);
  cap.rotation.set(Math.PI / 2, 0, Math.PI);
  cap.scale.set(1, 1, 0.55);
  cap.position.y = 2.42;
  const inlay = new THREE.Mesh(scope.track(new THREE.TorusGeometry(0.34, 0.045, 6, 24)), bannerGold);
  inlay.position.set(0, 1.55, 0.24);
  memorial.add(plinth, stele, cap, inlay);
  root.add(memorial);

  const cedar = group('forge-w10-cedar');
  cedar.position.set(2.1, 0, -0.7);
  const trunk = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.16, 0.26, 2.6, 8)), cedarWood);
  trunk.position.y = 1.3;
  cedar.add(trunk);
  const tier = scope.track(new THREE.ConeGeometry(1, 1.5, 10));
  ([[1.55, 2.9], [1.2, 3.9], [0.82, 4.8]] as const).forEach(([radius, y]) => {
    const cone = new THREE.Mesh(tier, cedarLeaf);
    cone.scale.set(radius, 1, radius);
    cone.position.y = y;
    cedar.add(cone);
  });
  root.add(cedar);

  const banners: THREE.Group[] = [];
  const poleGeo = scope.track(new THREE.CylinderGeometry(0.05, 0.05, 3.6, 6));
  const clothGeo = scope.track(new THREE.PlaneGeometry(0.72, 1.7));
  const trimGeo = scope.track(new THREE.PlaneGeometry(0.72, 0.22));
  [-1.9, 1.9].forEach((x, i) => {
    const banner = group(i === 0 ? 'forge-w10-banner-west' : 'forge-w10-banner-east');
    banner.position.set(x, 0, 0.55);
    const pole = new THREE.Mesh(poleGeo, cedarWood);
    pole.position.y = 1.8;
    const finial = new THREE.Mesh(scope.track(new THREE.SphereGeometry(0.11, 10, 8)), bannerGold);
    finial.position.y = 3.68;
    const clothPivot = group('forge-w10-banner-cloth');
    clothPivot.position.y = 3.45;
    const cloth = new THREE.Mesh(clothGeo, i === 0 ? bannerGreen : bannerGold);
    cloth.position.set(0.4, -0.85, 0);
    const trim = new THREE.Mesh(trimGeo, i === 0 ? bannerGold : bannerGreen);
    trim.position.set(0.4, -1.58, 0.01);
    clothPivot.add(cloth, trim);
    banner.add(pole, finial, clothPivot);
    banners.push(clothPivot);
    root.add(banner);
  });

  const update = (t: number, quiet: boolean) => {
    // Gentle ceremonial sway only; quiet/reduced-motion is a held still.
    banners.forEach((pivot, i) => {
      pivot.rotation.z = quiet ? 0 : 0.055 * Math.sin(t * 0.9 + i * 1.7);
      pivot.rotation.y = quiet ? 0 : 0.08 * Math.sin(t * 0.63 + i * 2.3);
    });
  };
  update(0, true);
  return { root, update };
}

/** Read-only satellite of LivingMuseumReveals. Uses the same Passport lifecycle and frame loop. */
export class DistantMuseumReveals {
  readonly root = group('forge-distant-museum-reveals');
  private sky: ReturnType<typeof makeSky> | null = null;
  private prisms: ReturnType<typeof makePrisms> | null = null;
  private celestial: ReturnType<typeof makeObservatory> | null = null;
  private guardian: ReturnType<typeof makeLighthouse> | null = null;
  private hero: ReturnType<typeof makeHeroReturn> | null = null;
  private skyActive = false;
  private prismsActive = false;
  private celestialActive = false;
  private guardianActive = false;
  private heroActive = false;
  private time = 0;

  constructor(private readonly scope: ResourceScope, private readonly lighthouse: THREE.Object3D) {}

  sync(passport: Pick<Passport, 'hasStamp' | 'hasBonusCompleted'>): void {
    this.skyActive = passport.hasStamp('W06');
    this.prismsActive = passport.hasStamp('W08');
    this.celestialActive = passport.hasStamp('W09');
    this.guardianActive = passport.hasBonusCompleted('L01');
    this.heroActive = passport.hasStamp('W10');
    if (this.skyActive && !this.sky) {
      this.sky = makeSky(this.scope);
      this.root.add(this.sky.root);
    }
    if (this.prismsActive && !this.prisms) {
      this.prisms = makePrisms(this.scope);
      this.root.add(this.prisms.root);
    }
    if (this.celestialActive && !this.celestial) {
      this.celestial = makeObservatory(this.scope);
      this.celestial.root.visible = false;
      this.root.add(this.celestial.root);
    }
    if (this.guardianActive && !this.guardian) {
      this.guardian = makeLighthouse(this.scope, this.lighthouse);
      this.root.add(this.guardian.root);
    }
    if (this.heroActive && !this.hero) {
      this.hero = makeHeroReturn(this.scope);
      this.root.add(this.hero.root);
    }
    if (this.hero) this.hero.root.visible = this.heroActive;
    if (this.sky) this.sky.root.visible = this.skyActive;
    if (this.prisms) this.prisms.root.visible = this.prismsActive;
    if (this.celestial && !this.celestialActive) this.celestial.root.visible = false;
    this.guardian?.setActive(this.guardianActive);
  }

  update(dt: number, quiet: boolean, eye: Vec3): void {
    if (!quiet && Number.isFinite(dt) && dt > 0) this.time += Math.min(dt, 0.1);
    if (this.skyActive) this.sky?.update(this.time, quiet);
    if (this.prismsActive) this.prisms?.update(eye, quiet);
    if (this.celestialActive) this.celestial?.update(this.time, quiet, eye);
    if (this.guardianActive) this.guardian?.update(quiet);
    if (this.heroActive) this.hero?.update(this.time, quiet);
  }

  dispose(): void {
    this.guardian?.setActive(false);
  }
}
