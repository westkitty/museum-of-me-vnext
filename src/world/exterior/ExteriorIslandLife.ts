import * as THREE from 'three';
import type { AssetManager } from '../../assets/AssetManager';
import type { ResourceScope } from '../../assets/ResourceScope';
import type { QualityTier } from '../../render/QualityTiers';

interface GullFlight {
  readonly group: THREE.Group;
  readonly cx: number;
  readonly cy: number;
  readonly cz: number;
  readonly rx: number;
  readonly rz: number;
  readonly speed: number;
  readonly phase: number;
}

interface BeeSite {
  readonly fx: number;
  readonly fz: number;
  readonly tx: number;
  readonly tz: number;
  readonly phase: number;
  readonly speed: number;
}

function seed01(n: number): number {
  const v = Math.sin(n * 12.9898 + 41.17) * 43758.5453;
  return v - Math.floor(v);
}

function cloneNormalized(source: THREE.Object3D, targetSize: number): THREE.Group {
  const clone = source.clone(true);
  clone.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(clone);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);
  const scale = targetSize / Math.max(size.x, size.y, size.z, 1e-4);
  clone.scale.setScalar(scale);
  clone.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
  const wrap = new THREE.Group();
  wrap.add(clone);
  wrap.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh) {
      m.castShadow = false;
      m.receiveShadow = false;
      m.raycast = () => {};
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      for (const mat of mats) {
        const std = mat as THREE.MeshStandardMaterial;
        if (std && std.emissive && std.emissiveIntensity === 0) {
          std.emissive.setHex(0x334048);
          std.emissiveIntensity = 0.28;
        }
      }
    }
  });
  return wrap;
}

function buildGlaucousGullGlider(scope: ResourceScope): THREE.Group {
  const group = new THREE.Group();
  const bodyMat = scope.track(new THREE.MeshStandardMaterial({
    color: 0xf2f5f8, roughness: 0.65, emissive: 0x455b73, emissiveIntensity: 0.45,
  }));
  const mantleMat = scope.track(new THREE.MeshStandardMaterial({
    color: 0x8697a8, roughness: 0.72, emissive: 0x2e4054, emissiveIntensity: 0.35,
  }));
  const body = new THREE.Mesh(scope.track(new THREE.ConeGeometry(0.11, 0.56, 6)), bodyMat);
  body.rotation.x = Math.PI / 2;
  const wingGeo = scope.track(new THREE.BoxGeometry(0.76, 0.03, 0.22));
  const leftWing = new THREE.Mesh(wingGeo, mantleMat);
  leftWing.position.set(-0.36, 0.04, 0.04);
  leftWing.rotation.set(0.05, 0.22, -0.14);
  const rightWing = new THREE.Mesh(wingGeo, mantleMat);
  rightWing.position.set(0.36, 0.04, 0.04);
  rightWing.rotation.set(0.05, -0.22, 0.14);
  group.add(body, leftWing, rightWing);
  group.traverse((o) => { o.raycast = () => {}; });
  return group;
}

/**
 * Island-wide staggered wildlife (Pass 2):
 * 1) Pier & lighthouse: 2 banking glaucous-winged gulls + 1 perched gull on parapet
 * 2) Woodland & ravine: mossy fallen snag with fern regrowth, hopping woodland bird, rare deer glimpse
 * 3) Pollinator meadow: 6 instanced bumblebees hopping flower-to-flower (sleeps when distant)
 */
export class ExteriorIslandLife {
  readonly group = new THREE.Group();
  private readonly gulls: GullFlight[] = [];
  private readonly perchedGull = new THREE.Group();
  private readonly woodlandBird = new THREE.Group();
  private readonly ravineDeer = new THREE.Group();
  private readonly beeBodies: THREE.InstancedMesh;
  private readonly beeWings: THREE.InstancedMesh;
  private readonly beeSites: BeeSite[] = [];
  private readonly beeDummy = new THREE.Object3D();
  // Pass 3 (doubled island encounters: 5 -> 10)
  private readonly leeHeron = new THREE.Group();
  private readonly heronNeckPivot = new THREE.Group();
  private readonly crossingBird = new THREE.Group();
  private readonly woodlandVole = new THREE.Group();
  private readonly voleRustleTufts: THREE.InstancedMesh;
  private readonly voleDummy = new THREE.Object3D();
  private readonly farMeadowButterflies: THREE.InstancedMesh;
  private readonly farButterflyDummy = new THREE.Object3D();
  private readonly spireSongbird = new THREE.Group();
  private readonly birdPerches: readonly (readonly [number, number, number])[] = [
    [-121.6, 0.35, -7.8],
    [-123.5, 0.9, -4.5],
    [-125.0, 0.45, -1.2],
  ];
  private elapsed = 0;
  private disposed = false;
  private coastalLoaded = false;
  private inlandLoaded = false;

  constructor(
    private readonly scope: ResourceScope,
    private quality: QualityTier,
    private readonly assets?: Pick<AssetManager, 'load'>,
  ) {
    this.group.name = 'exterior-island-life';

    // 1. Coastal gulls (2 banking gliders + 1 perched on lighthouse parapet)
    const gullGroup = new THREE.Group();
    gullGroup.name = 'coastal-gulls';
    const gullConfigs = [
      { cx: -2, cy: 8.5, cz: 196, rx: 16, rz: 12, speed: 0.28, phase: 0.4 },
      { cx: 176, cy: 11.5, cz: 150, rx: 20, rz: 15, speed: 0.24, phase: 2.9 },
    ];
    for (const cfg of gullConfigs) {
      const g = buildGlaucousGullGlider(this.scope);
      g.scale.setScalar(1.35);
      g.position.set(cfg.cx + cfg.rx, cfg.cy, cfg.cz);
      gullGroup.add(g);
      this.gulls.push({ group: g, ...cfg });
    }
    this.perchedGull.name = 'lighthouse-perched-gull';
    const fallbackPerched = new THREE.Mesh(
      this.scope.track(new THREE.SphereGeometry(0.16, 7, 6)),
      this.scope.track(new THREE.MeshStandardMaterial({ color: 0xe8ecf0, roughness: 0.78 })),
    );
    fallbackPerched.scale.set(0.85, 1.1, 1.45);
    fallbackPerched.position.y = 0.18;
    fallbackPerched.raycast = () => {};
    this.perchedGull.add(fallbackPerched);
    this.perchedGull.position.set(189.2, 2.04, 140.5);
    gullGroup.add(this.perchedGull);
    this.group.add(gullGroup);

    // 2. Woodland & ravine: fallen mossy snag + fern regrowth + hopping bird + rare deer
    const ravineGroup = new THREE.Group();
    ravineGroup.name = 'ravine-woodland-life';

    const snagGroup = new THREE.Group();
    snagGroup.name = 'ravine-fallen-snag';
    const barkMat = this.scope.track(new THREE.MeshStandardMaterial({ color: 0x4b3828, roughness: 0.94 }));
    const mossMat = this.scope.track(new THREE.MeshStandardMaterial({ color: 0x335d3b, roughness: 0.9 }));
    const trunk = new THREE.Mesh(this.scope.track(new THREE.CylinderGeometry(0.32, 0.42, 4.8, 8)), barkMat);
    trunk.rotation.z = Math.PI * 0.47;
    trunk.rotation.y = 0.42;
    trunk.position.set(-121.2, -0.18, -8.2);
    trunk.castShadow = true;
    trunk.receiveShadow = true;
    snagGroup.add(trunk);
    for (const [mx, my, mz] of [[-120.2, 0.08, -7.8], [-121.8, 0.04, -8.5]] as const) {
      const moss = new THREE.Mesh(this.scope.track(new THREE.DodecahedronGeometry(0.38, 0)), mossMat);
      moss.scale.set(1.4, 0.45, 0.9);
      moss.position.set(mx, my, mz);
      moss.raycast = () => {};
      snagGroup.add(moss);
    }
    const regrowth = this.scope.track(new THREE.InstancedMesh(
      this.scope.track(new THREE.PlaneGeometry(0.28, 0.72)),
      mossMat,
      12,
    ));
    regrowth.name = 'ravine-snag-fern-regrowth';
    regrowth.raycast = () => {};
    const d = new THREE.Object3D();
    for (let i = 0; i < 12; i++) {
      const t = (i - 5.5) * 0.32;
      d.position.set(-121.2 + t * 0.9, 0.14, -8.2 + t * 0.4);
      d.rotation.set(0.35, i * 1.1, 0);
      d.updateMatrix();
      regrowth.setMatrixAt(i, d.matrix);
    }
    regrowth.instanceMatrix.needsUpdate = true;
    regrowth.computeBoundingSphere();
    snagGroup.add(regrowth);
    ravineGroup.add(snagGroup);

    this.woodlandBird.name = 'ravine-woodland-bird';
    const birdFallback = new THREE.Mesh(
      this.scope.track(new THREE.SphereGeometry(0.11, 7, 6)),
      this.scope.track(new THREE.MeshStandardMaterial({ color: 0x6f5946, roughness: 0.85 })),
    );
    birdFallback.scale.set(0.85, 0.95, 1.35);
    birdFallback.position.y = 0.1;
    birdFallback.raycast = () => {};
    this.woodlandBird.add(birdFallback);
    this.woodlandBird.position.set(...this.birdPerches[0]);
    ravineGroup.add(this.woodlandBird);

    this.ravineDeer.name = 'ravine-rare-deer';
    const deerFallback = new THREE.Mesh(
      this.scope.track(new THREE.BoxGeometry(0.45, 0.85, 1.15)),
      this.scope.track(new THREE.MeshStandardMaterial({ color: 0x7a5c43, roughness: 0.88 })),
    );
    deerFallback.position.y = 0.55;
    deerFallback.raycast = () => {};
    this.ravineDeer.add(deerFallback);
    this.ravineDeer.position.set(-136.5, -0.48, -14.5);
    ravineGroup.add(this.ravineDeer);

    this.group.add(ravineGroup);

    // 3. Pollinator meadow bumblebees (2 instanced draw calls, sleeps when visitor > 36 m away)
    const beeGroup = new THREE.Group();
    beeGroup.name = 'meadow-bumblebees';
    const beeCount = 6;
    const bodyGeo = this.scope.track(new THREE.SphereGeometry(0.072, 6, 5));
    bodyGeo.scale(0.85, 0.85, 1.35);
    this.beeBodies = this.scope.track(new THREE.InstancedMesh(
      bodyGeo,
      this.scope.track(new THREE.MeshStandardMaterial({
        color: 0xf0be42, roughness: 0.58, emissive: 0x664910, emissiveIntensity: 0.42,
      })),
      beeCount,
    ));
    this.beeWings = this.scope.track(new THREE.InstancedMesh(
      this.scope.track(new THREE.PlaneGeometry(0.18, 0.08)),
      this.scope.track(new THREE.MeshBasicMaterial({
        color: 0xf4f9ff, transparent: true, opacity: 0.72, side: THREE.DoubleSide, depthWrite: false,
      })),
      beeCount,
    ));
    this.beeBodies.raycast = () => {};
    this.beeWings.raycast = () => {};
    const flowerSpots: readonly (readonly [number, number])[] = [
      [-66, 116], [-70, 117], [-67, 121], [-72, 119], [-64, 119], [-69, 123],
    ];
    for (let i = 0; i < beeCount; i++) {
      const [fx, fz] = flowerSpots[i];
      const [tx, tz] = flowerSpots[(i + 2) % flowerSpots.length];
      this.beeSites.push({
        fx,
        fz,
        tx,
        tz,
        phase: seed01(i * 19 + 3) * 14,
        speed: 0.25 + seed01(i * 23 + 7) * 0.15,
      });
    }
    beeGroup.add(this.beeBodies, this.beeWings);
    this.group.add(beeGroup);

    // 4. Lee-shore wading heron ([118, -0.48, -38]) that stalks, freezes, and strikes
    this.leeHeron.name = 'lee-shore-heron';
    const heronMat = this.scope.track(new THREE.MeshStandardMaterial({
      color: 0x8fa3b3, roughness: 0.75, emissive: 0x2c3c4a, emissiveIntensity: 0.35,
    }));
    const heronLegGeo = this.scope.track(new THREE.CylinderGeometry(0.02, 0.02, 0.65, 5));
    for (const lx of [-0.07, 0.07]) {
      const leg = new THREE.Mesh(heronLegGeo, heronMat);
      leg.position.set(lx, 0.32, 0);
      leg.raycast = () => {};
      this.leeHeron.add(leg);
    }
    const heronBody = new THREE.Mesh(this.scope.track(new THREE.SphereGeometry(0.16, 7, 6)), heronMat);
    heronBody.scale.set(0.75, 0.8, 1.6);
    heronBody.position.set(0, 0.66, 0);
    heronBody.raycast = () => {};
    this.heronNeckPivot.position.set(0, 0.72, 0.16);
    const heronNeck = new THREE.Mesh(this.scope.track(new THREE.CylinderGeometry(0.03, 0.04, 0.42, 5)), heronMat);
    heronNeck.position.set(0, 0.2, 0.06);
    heronNeck.rotation.x = 0.25;
    const heronBill = new THREE.Mesh(
      this.scope.track(new THREE.ConeGeometry(0.022, 0.2, 4)),
      this.scope.track(new THREE.MeshStandardMaterial({ color: 0xc99f4c, roughness: 0.7 })),
    );
    heronBill.rotation.x = Math.PI * 0.5;
    heronBill.position.set(0, 0.39, 0.18);
    heronNeck.raycast = () => {};
    heronBill.raycast = () => {};
    this.heronNeckPivot.add(heronNeck, heronBill);
    this.leeHeron.add(heronBody, this.heronNeckPivot);
    this.leeHeron.position.set(118, -0.48, -38);
    this.group.add(this.leeHeron);

    // 5. Upper-path crossing bird ([-42, 4.5, -112] <-> [-18, 5.2, -108])
    this.crossingBird.name = 'upper-path-crossing-bird';
    const crossFallback = new THREE.Mesh(
      this.scope.track(new THREE.SphereGeometry(0.12, 6, 5)),
      this.scope.track(new THREE.MeshStandardMaterial({ color: 0x5c6870, roughness: 0.8 })),
    );
    crossFallback.scale.set(1.8, 0.55, 1.1);
    crossFallback.raycast = () => {};
    this.crossingBird.add(crossFallback);
    this.crossingBird.position.set(-42, 4.5, -112);
    this.group.add(this.crossingBird);

    // 6. Woodland floor vole + rustling grass/fern blades ([-96, -0.48, 46])
    const voleGroup = new THREE.Group();
    voleGroup.name = 'woodland-floor-vole';
    const voleMat = this.scope.track(new THREE.MeshStandardMaterial({ color: 0x5d4736, roughness: 0.88 }));
    const voleBody = new THREE.Mesh(this.scope.track(new THREE.SphereGeometry(0.08, 6, 5)), voleMat);
    voleBody.scale.set(0.8, 0.7, 1.5);
    voleBody.position.y = 0.06;
    voleBody.raycast = () => {};
    this.woodlandVole.add(voleBody);
    this.woodlandVole.position.set(-96, -0.48, 46);
    this.voleRustleTufts = this.scope.track(new THREE.InstancedMesh(
      this.scope.track(new THREE.ConeGeometry(0.09, 0.28, 4)),
      mossMat,
      4,
    ));
    this.voleRustleTufts.raycast = () => {};
    for (let i = 0; i < 4; i++) {
      this.voleDummy.position.set(-95.6 + i * 0.55, -0.48, 45.8 + (i % 2) * 0.45);
      this.voleDummy.rotation.set(0, i * 0.9, 0);
      this.voleDummy.updateMatrix();
      this.voleRustleTufts.setMatrixAt(i, this.voleDummy.matrix);
    }
    this.voleRustleTufts.instanceMatrix.needsUpdate = true;
    voleGroup.add(this.woodlandVole, this.voleRustleTufts);
    this.group.add(voleGroup);

    // 7. Far-meadow drifting butterflies (4 instanced, [-76, -0.48, 124])
    const farGroup = new THREE.Group();
    farGroup.name = 'far-meadow-pollinators';
    const farButterflyGeo = this.scope.track(new THREE.PlaneGeometry(0.28, 0.22));
    this.farMeadowButterflies = this.scope.track(new THREE.InstancedMesh(
      farButterflyGeo,
      this.scope.track(new THREE.MeshBasicMaterial({
        color: 0xf4c868, side: THREE.DoubleSide,
      })),
      4,
    ));
    this.farMeadowButterflies.raycast = () => {};
    farGroup.add(this.farMeadowButterflies);
    this.group.add(farGroup);

    // 8. Spire-court perched songbird ([-98, 0.9, -76])
    this.spireSongbird.name = 'spire-court-songbird';
    const spireBirdFallback = new THREE.Mesh(
      this.scope.track(new THREE.SphereGeometry(0.1, 6, 5)),
      this.scope.track(new THREE.MeshStandardMaterial({ color: 0x705845, roughness: 0.85 })),
    );
    spireBirdFallback.scale.set(0.85, 0.95, 1.3);
    spireBirdFallback.position.y = 0.09;
    spireBirdFallback.raycast = () => {};
    this.spireSongbird.add(spireBirdFallback);
    this.spireSongbird.position.set(-98, 0.9, -76);
    this.group.add(this.spireSongbird);

    this.applyQuality();
    this.updateBees(0);
    this.updateFarButterflies(0);
  }

  private async loadCoastalModels(): Promise<void> {
    if (!this.assets) return;
    try {
      const gull = await this.assets.load('island-gull-perched', this.scope);
      if (!this.disposed && gull?.object) {
        this.perchedGull.clear();
        this.perchedGull.add(cloneNormalized(gull.object, 0.48));
      }
    } catch { /* keep stand-in */ }
  }

  private async loadInlandModels(): Promise<void> {
    if (!this.assets) return;
    try {
      const bird = await this.assets.load('island-woodland-bird', this.scope);
      if (!this.disposed && bird?.object) {
        this.woodlandBird.clear();
        this.woodlandBird.add(cloneNormalized(bird.object, 0.24));
        this.crossingBird.clear();
        this.crossingBird.add(cloneNormalized(bird.object, 0.26));
        this.spireSongbird.clear();
        this.spireSongbird.add(cloneNormalized(bird.object, 0.22));
      }
    } catch { /* keep stand-in */ }
    try {
      const deer = await this.assets.load('island-ravine-deer', this.scope);
      if (!this.disposed && deer?.object) {
        this.ravineDeer.clear();
        this.ravineDeer.add(cloneNormalized(deer.object, 1.35));
      }
    } catch { /* keep stand-in */ }
  }

  private applyQuality(): void {
    const beeCount = this.quality === 'low' ? 3 : 6;
    this.beeBodies.count = beeCount;
    this.beeWings.count = beeCount;
  }

  private updateBees(t: number): void {
    const count = this.beeBodies.count;
    for (let i = 0; i < count; i++) {
      const b = this.beeSites[i];
      const cycle = (t * b.speed + b.phase) % 4;
      // Rest on flower for half the cycle, hop to paired flower for the other half.
      const hop = cycle < 2 ? 0 : Math.sin(((cycle - 2) / 2) * Math.PI);
      const u = cycle < 2 ? 0 : (cycle - 2) / 2;
      const x = b.fx + (b.tx - b.fx) * u;
      const z = b.fz + (b.tz - b.fz) * u;
      const y = 0.34 + hop * 0.38;
      this.beeDummy.position.set(x, y, z);
      this.beeDummy.rotation.set(0, Math.atan2(b.tx - b.fx, b.tz - b.fz), 0);
      this.beeDummy.updateMatrix();
      this.beeBodies.setMatrixAt(i, this.beeDummy.matrix);
      this.beeDummy.position.y = y + 0.04;
      this.beeDummy.rotation.x = Math.sin(t * 28 + i) * 0.45;
      this.beeDummy.updateMatrix();
      this.beeWings.setMatrixAt(i, this.beeDummy.matrix);
    }
    this.beeBodies.instanceMatrix.needsUpdate = true;
    this.beeWings.instanceMatrix.needsUpdate = true;
  }

  private updateFarButterflies(t: number): void {
    const count = this.farMeadowButterflies.count;
    for (let i = 0; i < count; i++) {
      const a = t * (0.45 + i * 0.08) + i * 1.6;
      const x = -76 + Math.cos(a) * 2.4;
      const z = 124 + Math.sin(a * 0.8) * 2.1;
      const y = 0.25 + Math.sin(t * 2.4 + i) * 0.18;
      this.farButterflyDummy.position.set(x, y, z);
      this.farButterflyDummy.rotation.set(Math.sin(t * 14 + i) * 0.45, -a, 0);
      this.farButterflyDummy.updateMatrix();
      this.farMeadowButterflies.setMatrixAt(i, this.farButterflyDummy.matrix);
    }
    this.farMeadowButterflies.instanceMatrix.needsUpdate = true;
  }

  setQuality(tier: QualityTier): void {
    this.quality = tier;
    this.applyQuality();
  }

  update(dt: number, eye: readonly [number, number, number], reducedMotion: boolean): void {
    if (this.assets && dt > 0) {
      if (!this.coastalLoaded && (eye[2] > 140 || eye[0] > 110)) {
        this.coastalLoaded = true;
        void this.loadCoastalModels();
      }
      if (!this.inlandLoaded && eye[0] < -60) {
        this.inlandLoaded = true;
        void this.loadInlandModels();
      }
    }

    if (reducedMotion) return;
    this.elapsed = (this.elapsed + Math.min(dt, 0.1)) % 4096;
    const t = this.elapsed;

    // 1. Coastal gulls always wheel slowly overhead
    for (const g of this.gulls) {
      const a = t * g.speed + g.phase;
      const x = g.cx + Math.cos(a) * g.rx;
      const z = g.cz + Math.sin(a) * g.rz;
      const dx = -Math.sin(a) * g.rx;
      const dz = Math.cos(a) * g.rz;
      g.group.position.set(x, g.cy + Math.sin(a * 2) * 0.9, z);
      g.group.rotation.set(0, Math.atan2(dx, dz), -0.18);
    }
    this.perchedGull.rotation.y = Math.sin(t * 0.35) * 0.45 - Math.PI * 0.65;

    // 2. Woodland & ravine life: sleep when visitor is > 55 m away from ravine
    if (Math.hypot(eye[0] + 126, eye[2] + 2) < 55) {
      const bCycle = t % 11;
      const pIdx = Math.floor(t / 11) % this.birdPerches.length;
      const nIdx = (pIdx + 1) % this.birdPerches.length;
      const [ax, ay, az] = this.birdPerches[pIdx];
      const [bx, by, bz] = this.birdPerches[nIdx];
      const hopU = bCycle > 9.4 ? (bCycle - 9.4) / 1.6 : 0;
      const ease = hopU * hopU * (3 - 2 * hopU);
      this.woodlandBird.position.set(
        ax + (bx - ax) * ease,
        ay + (by - ay) * ease + Math.sin(hopU * Math.PI) * 0.45,
        az + (bz - az) * ease,
      );
      this.woodlandBird.rotation.y = Math.atan2(bx - ax, bz - az);

      // Rare deer glimpse across the ravine (emerges for ~7 s on a 37 s staggered cycle)
      const dCycle = (t + 14.2) % 37;
      const glimpse = dCycle < 7.5 ? Math.sin((dCycle / 7.5) * Math.PI) : 0;
      this.ravineDeer.position.set(-136.5 + glimpse * 5.2, -0.48, -14.5 + glimpse * 3.1);
      this.ravineDeer.rotation.y = Math.atan2(5.2, 3.1);
    }

    // 3. Meadow bumblebees & far-meadow butterflies: active only when visitor is within 38 m
    if (Math.hypot(eye[0] + 68, eye[2] - 118) < 38) {
      this.updateBees(t);
      this.updateFarButterflies(t);
    }

    // 4. Lee-shore wading heron ([118, -0.48, -38]): stalks, freezes, and strikes on 27 s cycle
    if (Math.hypot(eye[0] - 118, eye[2] + 38) < 50) {
      const hc = (t + 6.4) % 27;
      const stalkU = hc < 14 ? hc / 14 : hc < 21 ? 1 : 1 - (hc - 21) / 6;
      const strike = hc >= 17.5 && hc < 19.2 ? Math.sin(((hc - 17.5) / 1.7) * Math.PI) : 0;
      this.leeHeron.position.set(118 - stalkU * 1.8, -0.48, -38 + stalkU * 2.2);
      this.leeHeron.rotation.y = Math.atan2(-1.8, 2.2);
      this.heronNeckPivot.rotation.x = strike * 0.95;
    }

    // 5. Upper-path crossing bird ([-42, 4.5, -112] <-> [-18, 5.2, -108]) on 19 s cycle
    if (Math.hypot(eye[0] + 30, eye[2] + 110) < 55) {
      const cc = (t + 3.5) % 19;
      const u = cc < 5.5 ? cc / 5.5 : 0;
      const ease = u * u * (3 - 2 * u);
      this.crossingBird.visible = cc < 5.5;
      this.crossingBird.position.set(-42 + ease * 24, 4.5 + Math.sin(ease * Math.PI) * 1.4, -112 + ease * 4);
      this.crossingBird.rotation.y = Math.atan2(24, 4);
    }

    // 6. Woodland floor vole + rustling tufts ([-96, -0.48, 46]) on 23 s cycle
    if (Math.hypot(eye[0] + 96, eye[2] - 46) < 40) {
      const vc = (t + 8.8) % 23;
      const dart = vc < 3.6 ? Math.sin((vc / 3.6) * Math.PI) : 0;
      this.woodlandVole.position.set(-96 + dart * 1.9, -0.48, 46 + dart * 0.7);
      this.woodlandVole.rotation.y = Math.atan2(1.9, 0.7);
      for (let i = 0; i < 4; i++) {
        this.voleDummy.position.set(-95.6 + i * 0.55, -0.48, 45.8 + (i % 2) * 0.45);
        this.voleDummy.rotation.set(dart * Math.sin(t * 24 + i) * 0.35, i * 0.9, 0);
        this.voleDummy.updateMatrix();
        this.voleRustleTufts.setMatrixAt(i, this.voleDummy.matrix);
      }
      this.voleRustleTufts.instanceMatrix.needsUpdate = true;
    }

    // 7. Spire-court perched songbird ([-98, 0.9, -76]) on 17 s cycle
    if (Math.hypot(eye[0] + 98, eye[2] + 76) < 45) {
      const sc = (t + 2.2) % 17;
      const hop = sc < 1.4 ? Math.sin((sc / 1.4) * Math.PI) : 0;
      this.spireSongbird.position.set(-98 + hop * 0.35, 0.9 + hop * 0.25, -76);
      this.spireSongbird.rotation.y = Math.sin(t * 0.8) * 0.55;
    }
  }

  /** Step internal clock for deterministic unit/browser verification of rare sightings. */
  advanceForVerification(seconds: number, eye?: readonly [number, number, number]): void {
    this.elapsed = (this.elapsed + seconds) % 4096;
    const probe = eye ?? [-126, 1.2, -2];
    this.update(0, probe, false);
  }

  getEncounterSnapshot(): {
    readonly encounterCount: number;
    readonly deerX: number;
    readonly heronStrikeAngle: number;
    readonly crossingBirdVisible: boolean;
    readonly voleX: number;
  } {
    const names = [
      'coastal-gulls', 'lighthouse-perched-gull', 'ravine-fallen-snag',
      'ravine-woodland-bird', 'ravine-rare-deer', 'meadow-bumblebees',
      'lee-shore-heron', 'upper-path-crossing-bird', 'woodland-floor-vole',
      'far-meadow-pollinators', 'spire-court-songbird',
    ];
    return {
      encounterCount: names.filter((n) => Boolean(this.group.getObjectByName(n))).length,
      deerX: this.ravineDeer.position.x,
      heronStrikeAngle: this.heronNeckPivot.rotation.x,
      crossingBirdVisible: this.crossingBird.visible,
      voleX: this.woodlandVole.position.x,
    };
  }

  dispose(): void {
    this.disposed = true;
  }
}
