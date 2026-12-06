import * as THREE from 'three';
import type { ResourceScope } from '../../assets/ResourceScope';

export type PropSettingId =
  | 'exterior'
  | 'W01'
  | 'W02'
  | 'W03'
  | 'W04'
  | 'W05'
  | 'W06'
  | 'W07'
  | 'W08'
  | 'W09'
  | 'W10'
  | 'L01';

export interface SettingPropEntry {
  readonly setting: PropSettingId;
  readonly baselineTypes: number;
  readonly addedTypes: readonly string[];
  readonly totalTypes: number;
  readonly placements: number;
  readonly viewpoints: readonly [string, string];
  readonly source: string;
  readonly license: string;
}

export const SETTING_PROP_CATALOG: Readonly<Record<PropSettingId, SettingPropEntry>> = {
  exterior: {
    setting: 'exterior',
    baselineTypes: 3,
    addedTypes: ['oar-rack', 'line-spool', 'bait-bucket', 'timber-crate', 'storm-lantern-tin', 'trail-pack-stool'],
    totalTypes: 9,
    placements: 8,
    viewpoints: ['South Pier Dock [-3.6, -0.49, 200.5]', 'East Lagoon Trail [43.8, -0.48, 22.0]'],
    source: 'Original procedural shore/camp kit (Kenney Pirate/Survival reference)',
    license: 'CC0-1.0',
  },
  W01: {
    setting: 'W01',
    baselineTypes: 2,
    addedTypes: ['wreck-ribs', 'shell-anchor-rock', 'brass-diving-bell', 'barnacle-amphora'],
    totalTypes: 6,
    placements: 6,
    viewpoints: ['Central Station Arrival [-4.4, 0, 0.4] & [4.5, 0, -0.6]', 'Forward Station & Turtle Reef [-4.6, 0, -5.8] & [-63, 4, -49]'],
    source: 'Original procedural aquatic wreck/reef kit',
    license: 'CC0-1.0',
  },
  W02: {
    setting: 'W02',
    baselineTypes: 2,
    addedTypes: ['twig-nest-eggs', 'fossil-track-slab', 'curled-fallen-frond', 'hollow-amber-log'],
    totalTypes: 6,
    placements: 6,
    viewpoints: ['Spawn Clearing [-34.5, 0, 5.2] & [-34.0, 0, 10.8]', 'Route Forward [-24.5, 0, 6.2] & [-23.5, 0, 10.2]'],
    source: 'Original procedural prehistoric flora/fauna-sign kit',
    license: 'CC0-1.0',
  },
  W03: {
    setting: 'W03',
    baselineTypes: 2,
    addedTypes: ['brass-oil-can', 'loose-cogwheel-stack', 'repair-parts-tray', 'caliper-plumb-bob'],
    totalTypes: 6,
    placements: 6,
    viewpoints: ['Arrival Plaza [3.8, 0, 24.2] & [-3.8, 0, 23.8]', 'Forward Route [-3.8, 0, 15.5] & [3.8, 0, 15.0]'],
    source: 'Original procedural horology repair kit',
    license: 'CC0-1.0',
  },
  W04: {
    setting: 'W04',
    baselineTypes: 2,
    addedTypes: ['flight-case', 'coiled-xlr-leads', 'stage-monitor-wedge', 'patchbay-mic-stand'],
    totalTypes: 6,
    placements: 6,
    viewpoints: ['Arrival Plaza [-3.8, 0, 18.2] & [3.8, 0, 18.0]', 'Forward Stage [4.6, 0, 8.0] & [-4.6, 0, 8.5]'],
    source: 'Original procedural backline/stage kit',
    license: 'CC0-1.0',
  },
  W05: {
    setting: 'W05',
    baselineTypes: 2,
    addedTypes: ['seedling-tray', 'wooden-seed-tags', 'glass-cutting-jars', 'copper-watering-can'],
    totalTypes: 6,
    placements: 6,
    viewpoints: ['Atrium Entry [-3.6, 0, 18.5] & [3.6, 0, 18.2]', 'Forward Atrium [-3.8, 0, 11.0] & [3.8, 0, 11.0]'],
    source: 'Original procedural conservatory potting kit',
    license: 'CC0-1.0',
  },
  W06: {
    setting: 'W06',
    baselineTypes: 2,
    addedTypes: ['lashed-supply-bundle', 'cup-anemometer-post', 'wind-sock-pennant', 'tethered-wicker-basket'],
    totalTypes: 6,
    placements: 6,
    viewpoints: ['Seed Meadow [-3.6, 0, 18.5] & [3.8, 0, 18.0]', 'Meadow Forward [4.0, 0, 11.5] & [-4.0, 0, 11.5]'],
    source: 'Original procedural sky-station wind gear kit',
    license: 'CC0-1.0',
  },
  W07: {
    setting: 'W07',
    baselineTypes: 2,
    addedTypes: ['calibration-cart', 'instrument-housing', 'optical-rangefinder', 'target-plate-rack'],
    totalTypes: 6,
    placements: 6,
    viewpoints: ['Foyer Entry [-3.6, 0, 20.5] & [3.6, 0, 20.2]', 'Forward Chamber [-3.8, 0, 13.0] & [3.8, 0, 13.0]'],
    source: 'Original procedural calibration lab kit',
    license: 'CC0-1.0',
  },
  W08: {
    setting: 'W08',
    baselineTypes: 2,
    addedTypes: ['spiky-pollen-grain', 'quartz-mineral-fleck', 'curled-plant-fiber', 'micro-spore-cluster'],
    totalTypes: 6,
    placements: 6,
    viewpoints: ['Meniscus Arrival [-3.4, 0, 11.2] & [3.4, 0, 11.0]', 'Meniscus Forward [3.8, 0, 5.0] & [-3.8, 0, 5.0]'],
    source: 'Original procedural micro-botanical raindrop kit',
    license: 'CC0-1.0',
  },
  W09: {
    setting: 'W09',
    baselineTypes: 2,
    addedTypes: ['open-archival-folio', 'glass-inkwell-pen', 'balance-weight-set', 'tagged-specimen-vials'],
    totalTypes: 6,
    placements: 6,
    viewpoints: ['Entry Corridor [-3.8, 0, 19.5] & [3.8, 0, 19.2]', 'Forward Corridor [-3.8, 0, 15.0] & [3.8, 0, 15.0]'],
    source: 'Original procedural static archive kit',
    license: 'CC0-1.0',
  },
  W10: {
    setting: 'W10',
    baselineTypes: 2,
    addedTypes: ['canvas-bedroll-pack', 'campfire-ring-kettle', 'stacked-firewood-canteen', 'trail-cairn-cup'],
    totalTypes: 6,
    placements: 6,
    viewpoints: ['Launch Plateau [-3.8, 12, 30.2] & [3.8, 12, 29.8]', 'Valley Camp [5.2, 0, 4.0] & [-5.2, 0, 4.0]'],
    source: 'Original procedural backcountry camp kit',
    license: 'CC0-1.0',
  },
  L01: {
    setting: 'L01',
    baselineTypes: 2,
    addedTypes: ['keeper-brass-lamp', 'slatted-lens-crate', 'polishing-cleaner-kit', 'coiled-mooring-hawser'],
    totalTypes: 6,
    placements: 6,
    viewpoints: ['Arrival Island [-3.6, 0, 20.5] & [3.6, 0, 20.2]', 'Watch Island [2.8, 0, 1.0] & [-2.8, 0, 1.0]'],
    source: 'Original procedural lighthouse keeper kit',
    license: 'CC0-1.0',
  },
};

function disableRaycast(obj: THREE.Object3D): void {
  obj.traverse((child) => {
    child.raycast = () => {};
  });
}

function makePropGroup(name: string, x: number, y: number, z: number, yaw = 0): THREE.Group {
  const g = new THREE.Group();
  g.name = name;
  g.position.set(x, y, z);
  g.rotation.y = yaw;
  return g;
}

export function buildSettingProps(
  scope: ResourceScope,
  setting: PropSettingId,
): THREE.Group {
  const root = new THREE.Group();
  root.name = `setting-props:${setting}`;

  const mat = (color: number, roughness = 0.72, metalness = 0.1, emissive = 0x000000, emissiveIntensity = 0) =>
    scope.track(new THREE.MeshStandardMaterial({ color, roughness, metalness, emissive, emissiveIntensity }));

  const wood = mat(0x946b47, 0.82, 0.04, 0x24180d, 0.18);
  const darkWood = mat(0x63442c, 0.86, 0.03, 0x1a1109, 0.16);
  const brass = mat(0xddb659, 0.32, 0.82, 0x523b10, 0.32);
  const steel = mat(0x9aa9b8, 0.38, 0.78, 0x222c36, 0.22);
  const canvas = mat(0xc4b596, 0.85, 0.02, 0x29241b, 0.18);
  const moss = mat(0x4b8756, 0.82, 0.02, 0x16331b, 0.22);
  const glass = scope.track(new THREE.MeshStandardMaterial({
    color: 0xbef0ff, roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.72, emissive: 0x357c96, emissiveIntensity: 0.28,
  }));

  if (setting === 'exterior') {
    // Viewpoint 1: South Pier Dock [-3.6, -0.49, 200.5] (squarely ahead-left on normal pier walk)
    const oarRack = makePropGroup('prop:oar-rack', -3.7, -0.49, 199.2, 0.22);
    const oarShaft = scope.track(new THREE.CylinderGeometry(0.038, 0.038, 2.1, 6));
    const oarBlade = scope.track(new THREE.BoxGeometry(0.22, 0.03, 0.62));
    for (const dx of [-0.18, 0.18]) {
      const s = new THREE.Mesh(oarShaft, wood);
      s.rotation.x = Math.PI * 0.42;
      s.position.set(dx, 0.46, 0);
      const b = new THREE.Mesh(oarBlade, darkWood);
      b.rotation.x = Math.PI * 0.42;
      b.position.set(dx, 0.18, 0.84);
      oarRack.add(s, b);
    }

    const spool = makePropGroup('prop:line-spool', -3.3, -0.49, 200.8, 0.4);
    const spoolCore = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.26, 0.26, 0.44, 10)), canvas);
    spoolCore.position.y = 0.24;
    const flangeGeo = scope.track(new THREE.CylinderGeometry(0.38, 0.38, 0.05, 12));
    const botF = new THREE.Mesh(flangeGeo, wood);
    botF.position.y = 0.025;
    const topF = new THREE.Mesh(flangeGeo, wood);
    topF.position.y = 0.46;
    spool.add(spoolCore, botF, topF);

    const bucket = makePropGroup('prop:bait-bucket', -3.9, -0.49, 201.9, 0);
    const bBody = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.22, 0.18, 0.38, 10)), steel);
    bBody.position.y = 0.19;
    const bRim = new THREE.Mesh(scope.track(new THREE.TorusGeometry(0.22, 0.018, 6, 12)), steel);
    bRim.rotation.x = Math.PI / 2;
    bRim.position.y = 0.38;
    bucket.add(bBody, bRim);

    const crate = makePropGroup('prop:timber-crate', -3.6, -0.49, 203.0, -0.18);
    const cBox = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.84, 0.64, 0.66)), wood);
    cBox.position.y = 0.32;
    const cBand = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.86, 0.09, 0.68)), darkWood);
    cBand.position.y = 0.32;
    const dockLantern = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.11, 0.13, 0.24, 8)), mat(0xffe19c, 0.25, 0.1, 0xffaa44, 1.1));
    dockLantern.position.set(0, 0.76, 0);
    crate.add(cBox, cBand, dockLantern);

    // Viewpoint 2: East Lagoon Trail Cache [43.8, -0.48, 22.0] (right beside the lagoon walk)
    const lantern = makePropGroup('prop:storm-lantern-tin', 43.6, -0.48, 21.4, 0.3);
    const lBox = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.68, 0.52, 0.54)), wood);
    lBox.position.y = 0.26;
    const lBase = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.12, 0.14, 0.1, 8)), brass);
    lBase.position.y = 0.57;
    const lGlobe = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.09, 0.09, 0.18, 8)), mat(0xffe19c, 0.25, 0.1, 0xffaa44, 1.1));
    lGlobe.position.y = 0.71;
    const oilTin = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.24, 0.3, 0.18)), steel);
    oilTin.position.set(0.42, 0.15, 0.05);
    lantern.add(lBox, lBase, lGlobe, oilTin);

    const camp = makePropGroup('prop:trail-pack-stool', 44.0, -0.48, 23.0, -0.45);
    const pack = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.42, 0.52, 0.28)), canvas);
    pack.position.y = 0.26;
    const stoolTop = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.24, 0.24, 0.06, 8)), wood);
    stoolTop.position.set(0.46, 0.42, 0);
    const stoolLeg = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.05, 0.16, 0.4, 6)), darkWood);
    stoolLeg.position.set(0.46, 0.2, 0);
    camp.add(pack, stoolTop, stoolLeg);

    const oar2 = makePropGroup('prop:oar-rack-east', 3.7, -0.49, 196.0, -0.2);
    const s2 = new THREE.Mesh(oarShaft, wood);
    s2.rotation.z = Math.PI * 0.44;
    s2.position.y = 0.24;
    oar2.add(s2);

    const crate2 = makePropGroup('prop:timber-crate-east', 44.1, -0.48, 19.8, 0.5);
    const c2 = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.68, 0.5, 0.56)), wood);
    c2.position.y = 0.25;
    crate2.add(c2);

    root.add(oarRack, spool, bucket, crate, lantern, camp, oar2, crate2);
  } else if (setting === 'W01') {
    // Viewpoint 1 (First Arrival View from [0, 0, 7] looking -Z): squarely framed left & right of altar!
    const ribs = makePropGroup('prop:wreck-ribs', -4.4, 0.0, 0.4, 0.38);
    const ribGeo = scope.track(new THREE.TorusGeometry(1.35, 0.16, 7, 14, Math.PI * 0.72));
    const ribMat = mat(0xb59167, 0.78, 0.05, 0x382816, 0.34);
    for (let i = 0; i < 4; i++) {
      const r = new THREE.Mesh(ribGeo, ribMat);
      r.position.set((i - 1.5) * 0.62, 0.08, 0);
      r.rotation.y = Math.PI * 0.5;
      ribs.add(r);
    }

    const anchorRock = makePropGroup('prop:shell-anchor-rock', 4.5, 0.0, -0.6, -0.4);
    const rock = new THREE.Mesh(scope.track(new THREE.DodecahedronGeometry(0.92, 0)), mat(0x3a6e7d, 0.84, 0.05, 0x112b36, 0.28));
    rock.scale.set(1.25, 0.78, 1.05);
    rock.position.y = 0.42;
    const shellMat = mat(0xf2c9a0, 0.65, 0.04, 0x734928, 0.38);
    for (const [sx, sy, sz] of [[-0.3, 0.78, 0.2], [0.28, 0.85, 0.15], [0, 0.62, 0.65]] as const) {
      const shell = new THREE.Mesh(scope.track(new THREE.ConeGeometry(0.18, 0.28, 6)), shellMat);
      shell.position.set(sx, sy, sz);
      anchorRock.add(shell);
    }
    const anchorShaft = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.06, 0.06, 1.25, 7)), steel);
    anchorShaft.rotation.z = 0.45;
    anchorShaft.position.set(-0.55, 0.62, 0.25);
    anchorRock.add(rock, anchorShaft);

    // Viewpoint 2 (Forward Route View along Central Station + Turtle Reef)
    const bell = makePropGroup('prop:brass-diving-bell', -4.6, 0.0, -5.8, 0.32);
    const bDome = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.58, 0.78, 1.35, 12)), brass);
    bDome.position.y = 0.68;
    const bCap = new THREE.Mesh(scope.track(new THREE.SphereGeometry(0.58, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.5)), brass);
    bCap.position.y = 1.35;
    const bPort = new THREE.Mesh(scope.track(new THREE.SphereGeometry(0.24, 8, 6)), mat(0x9ff5ff, 0.15, 0.1, 0x4de0f5, 0.9));
    bPort.position.set(0, 0.84, 0.62);
    bell.add(bDome, bCap, bPort);

    const amphora = makePropGroup('prop:barnacle-amphora', 4.4, 0.0, -5.6, -0.4);
    const ampMat = mat(0xc78962, 0.76, 0.04, 0x4d2a16, 0.32);
    const aJar = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.2, 0.34, 1.05, 10)), ampMat);
    aJar.rotation.z = 0.48;
    aJar.position.y = 0.38;
    const aJar2 = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.16, 0.26, 0.88, 10)), ampMat);
    aJar2.position.set(0.45, 0.44, 0.22);
    amphora.add(aJar, aJar2);

    const ribs2 = makePropGroup('prop:wreck-ribs-turtle', -63.0, 4.0, -49.0, 1.1);
    const r2 = new THREE.Mesh(ribGeo, ribMat);
    r2.position.y = 0.08;
    ribs2.add(r2);

    const amphora2 = makePropGroup('prop:barnacle-amphora-turtle', -61.2, 4.0, -48.5, -0.6);
    const at2 = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.18, 0.3, 0.92, 9)), ampMat);
    at2.position.y = 0.46;
    amphora2.add(at2);

    root.add(ribs, anchorRock, bell, amphora, ribs2, amphora2);
  } else if (setting === 'W02') {
    // Spawn [-42, 0, 8], spawnYaw = -PI/2 (looking +X), zero modern gear
    const nest = makePropGroup('prop:twig-nest-eggs', -34.5, 0.0, 5.2, 0.2);
    const ring = new THREE.Mesh(scope.track(new THREE.TorusGeometry(0.75, 0.2, 6, 12)), darkWood);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.2;
    const eggMat = mat(0xece4c8, 0.68, 0, 0x3b3628, 0.22);
    for (const [ex, ez] of [[-0.2, 0.08], [0.22, -0.06], [0, 0.22]] as const) {
      const egg = new THREE.Mesh(scope.track(new THREE.SphereGeometry(0.2, 8, 6)), eggMat);
      egg.scale.set(0.85, 1.25, 0.85);
      egg.position.set(ex, 0.36, ez);
      nest.add(egg);
    }
    nest.add(ring);

    const track = makePropGroup('prop:fossil-track-slab', -34.0, 0.0, 10.8, 0.6);
    const trackBase = new THREE.Mesh(scope.track(new THREE.BoxGeometry(1.35, 0.34, 1.1)), mat(0x526150, 0.92));
    trackBase.position.y = 0.17;
    const slab = new THREE.Mesh(scope.track(new THREE.BoxGeometry(1.25, 0.14, 1.0)), mat(0x738270, 0.9, 0, 0x1d241c, 0.2));
    slab.position.y = 0.41;
    const toeMat = mat(0x3a4238, 0.96);
    for (const rot of [-0.35, 0, 0.35]) {
      const toe = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.15, 0.05, 0.52)), toeMat);
      toe.rotation.y = rot;
      toe.position.set(Math.sin(rot) * 0.2, 0.49, Math.cos(rot) * 0.2);
      track.add(toe);
    }
    track.add(trackBase, slab);

    const frond = makePropGroup('prop:curled-fallen-frond', -24.5, 0.0, 6.2, -0.4);
    const frondMesh = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.36, 0.08, 2.0)), moss);
    frondMesh.position.y = 0.06;
    const curl = new THREE.Mesh(scope.track(new THREE.TorusGeometry(0.24, 0.08, 6, 10, Math.PI * 1.4)), moss);
    curl.position.set(0, 0.26, 0.96);
    frond.add(frondMesh, curl);

    const log = makePropGroup('prop:hollow-amber-log', -23.5, 0.0, 10.2, 0.9);
    const logCyl = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.4, 0.46, 2.1, 8)), darkWood);
    logCyl.rotation.z = Math.PI / 2;
    logCyl.position.y = 0.36;
    const amber = new THREE.Mesh(scope.track(new THREE.SphereGeometry(0.16, 7, 6)), mat(0xf2aa38, 0.22, 0, 0xb86b0c, 0.65));
    amber.position.set(0.24, 0.7, 0.12);
    log.add(logCyl, amber);

    const frond2 = makePropGroup('prop:curled-fallen-frond-2', -28.0, 0.0, 5.4, 1.1);
    const fm2 = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.3, 0.08, 1.6)), moss);
    fm2.position.y = 0.05;
    frond2.add(fm2);

    const track2 = makePropGroup('prop:fossil-track-slab-2', -28.5, 0.0, 10.6, -0.7);
    const s2 = new THREE.Mesh(scope.track(new THREE.BoxGeometry(1.1, 0.12, 0.95)), mat(0x738270, 0.9));
    s2.position.y = 0.06;
    track2.add(s2);

    root.add(nest, track, frond, log, frond2, track2);
  } else if (setting === 'W03') {
    const oilCan = makePropGroup('prop:brass-oil-can', 3.8, 0.0, 24.2, 0.3);
    const bench = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.75, 0.42, 0.55)), darkWood);
    bench.position.y = 0.21;
    const ocBody = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.16, 0.24, 0.32, 10)), brass);
    ocBody.position.y = 0.58;
    const ocSpout = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.02, 0.04, 0.38, 6)), brass);
    ocSpout.rotation.z = -0.75;
    ocSpout.position.set(0.2, 0.78, 0);
    oilCan.add(bench, ocBody, ocSpout);

    const cogs = makePropGroup('prop:loose-cogwheel-stack', -3.8, 0.0, 23.8, 0.1);
    const cogBase = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.84, 0.36, 0.84)), darkWood);
    cogBase.position.y = 0.18;
    cogs.add(cogBase);
    for (let i = 0; i < 4; i++) {
      const c = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.42 - i * 0.08, 0.42 - i * 0.08, 0.1, 12)), i % 2 === 0 ? brass : steel);
      c.position.y = 0.41 + i * 0.105;
      cogs.add(c);
    }

    const tray = makePropGroup('prop:repair-parts-tray', -3.8, 0.0, 15.5, -0.4);
    const tPlinth = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.85, 0.4, 0.6)), darkWood);
    tPlinth.position.y = 0.2;
    const tScrew = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.06, 0.06, 0.26, 6)), brass);
    tScrew.rotation.z = Math.PI / 2;
    tScrew.position.set(-0.15, 0.46, 0);
    tray.add(tPlinth, tScrew);

    const caliper = makePropGroup('prop:caliper-plumb-bob', 3.8, 0.0, 15.0, 0.5);
    const bar = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.68, 0.05, 0.09)), steel);
    bar.position.y = 0.46;
    const cBlock = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.75, 0.44, 0.52)), wood);
    cBlock.position.y = 0.22;
    const plumb = new THREE.Mesh(scope.track(new THREE.ConeGeometry(0.1, 0.26, 8)), brass);
    plumb.rotation.x = Math.PI;
    plumb.position.set(0.25, 0.56, 0.15);
    caliper.add(cBlock, bar, plumb);

    const cogs2 = makePropGroup('prop:loose-cogwheel-2', 4.4, 0.0, 22.8, 0.7);
    const cg2Base = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.68, 0.4, 0.56)), wood);
    cg2Base.position.y = 0.2;
    const cg2 = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.32, 0.32, 0.12, 10)), brass);
    cg2.position.y = 0.46;
    cogs2.add(cg2Base, cg2);

    const oilCan2 = makePropGroup('prop:brass-oil-can-2', -4.4, 0.0, 14.0, -0.6);
    const oc2 = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.16, 0.22, 0.32, 8)), brass);
    oc2.position.y = 0.16;
    oilCan2.add(oc2);

    root.add(oilCan, cogs, tray, caliper, cogs2, oilCan2);
  } else if (setting === 'W04') {
    const flightCase = makePropGroup('prop:flight-case', -3.8, 0.0, 18.2, 0.25);
    const fcBox = new THREE.Mesh(scope.track(new THREE.BoxGeometry(1.1, 0.72, 0.72)), mat(0x2d3645, 0.45, 0.45));
    fcBox.position.y = 0.36;
    const fcTrim = new THREE.Mesh(scope.track(new THREE.BoxGeometry(1.14, 0.08, 0.76)), steel);
    fcTrim.position.y = 0.66;
    flightCase.add(fcBox, fcTrim);

    const xlr = makePropGroup('prop:coiled-xlr-leads', -3.2, 0.0, 16.8, 0);
    const xlrRiser = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.72, 0.38, 0.62)), mat(0x2d3645, 0.45, 0.45));
    xlrRiser.position.y = 0.19;
    xlr.add(xlrRiser);
    for (let i = 0; i < 3; i++) {
      const coil = new THREE.Mesh(scope.track(new THREE.TorusGeometry(0.28 - i * 0.04, 0.04, 6, 14)), mat(0x46e0ff, 0.5, 0.2, 0x1e607a, 0.35));
      coil.rotation.x = Math.PI / 2;
      coil.position.y = 0.42 + i * 0.06;
      xlr.add(coil);
    }

    const wedge = makePropGroup('prop:stage-monitor-wedge', 3.8, 0.0, 18.0, -0.4);
    const wCab = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.84, 0.48, 0.58)), mat(0x2f3542, 0.65));
    wCab.rotation.x = -0.48;
    wCab.position.y = 0.28;
    wedge.add(wCab);

    const patch = makePropGroup('prop:patchbay-mic-stand', 4.6, 0.0, 8.0, 0.3);
    const rack = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.72, 0.92, 0.54)), mat(0x2c3645, 0.45, 0.5));
    rack.position.y = 0.46;
    const led = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.52, 0.08, 0.03)), mat(0x46e0ff, 0.2, 0, 0x46e0ff, 1.0));
    led.position.set(0, 0.72, 0.28);
    patch.add(rack, led);

    const flightCase2 = makePropGroup('prop:flight-case-stage', -4.6, 0.0, 8.5, 0.8);
    const fc2 = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.95, 0.58, 0.62)), mat(0x2d3645, 0.45, 0.45));
    fc2.position.y = 0.29;
    flightCase2.add(fc2);

    const xlr2 = makePropGroup('prop:coiled-xlr-stage', 3.2, 0.0, 16.5, 0.4);
    const x2Riser = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.68, 0.42, 0.56)), mat(0x2d3645, 0.45, 0.45));
    x2Riser.position.y = 0.21;
    const c2 = new THREE.Mesh(scope.track(new THREE.TorusGeometry(0.26, 0.04, 6, 12)), mat(0xff4fd8, 0.5, 0.2, 0x802068, 0.4));
    c2.rotation.x = Math.PI / 2;
    c2.position.y = 0.46;
    xlr2.add(x2Riser, c2);

    root.add(flightCase, xlr, wedge, patch, flightCase2, xlr2);
  } else if (setting === 'W05') {
    const tray = makePropGroup('prop:seedling-tray', -3.6, 0.0, 18.5, 0.2);
    const bench = new THREE.Mesh(scope.track(new THREE.BoxGeometry(1.05, 0.44, 0.68)), wood);
    bench.position.y = 0.22;
    for (const sx of [-0.28, 0, 0.28]) {
      const sprout = new THREE.Mesh(scope.track(new THREE.ConeGeometry(0.11, 0.24, 5)), moss);
      sprout.position.set(sx, 0.56, 0);
      tray.add(sprout);
    }
    tray.add(bench);

    const tags = makePropGroup('prop:wooden-seed-tags', -3.2, 0.0, 17.0, -0.3);
    for (let i = 0; i < 3; i++) {
      const stake = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.11, 0.56, 0.035)), canvas);
      stake.position.set((i - 1) * 0.2, 0.28, 0);
      stake.rotation.z = (i - 1) * 0.15;
      tags.add(stake);
    }

    const jars = makePropGroup('prop:glass-cutting-jars', 3.6, 0.0, 18.2, 0.1);
    const jTable = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.75, 0.38, 0.52)), wood);
    jTable.position.y = 0.19;
    jars.add(jTable);
    for (const jx of [-0.18, 0.18]) {
      const jar = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.11, 0.11, 0.3, 8)), glass);
      jar.position.set(jx, 0.53, 0);
      const sprig = new THREE.Mesh(scope.track(new THREE.ConeGeometry(0.08, 0.26, 5)), moss);
      sprig.position.set(jx, 0.72, 0);
      jars.add(jar, sprig);
    }

    const can = makePropGroup('prop:copper-watering-can', 3.8, 0.0, 11.0, -0.5);
    const cBody = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.22, 0.26, 0.42, 10)), mat(0xd9804c, 0.35, 0.72, 0x4f2912, 0.25));
    cBody.position.y = 0.21;
    const cSpout = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.03, 0.05, 0.44, 6)), mat(0xd9804c, 0.35, 0.72));
    cSpout.rotation.z = -0.8;
    cSpout.position.set(0.28, 0.34, 0);
    can.add(cBody, cSpout);

    const tray2 = makePropGroup('prop:seedling-tray-canopy', -3.8, 0.0, 11.0, 0.6);
    const tb2 = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.88, 0.36, 0.56)), wood);
    tb2.position.y = 0.18;
    tray2.add(tb2);

    const jars2 = makePropGroup('prop:glass-cutting-jars-atrium', 3.2, 0.0, 16.5, 0.4);
    const j2Stool = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.56, 0.38, 0.48)), wood);
    j2Stool.position.y = 0.19;
    const j2 = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.14, 0.14, 0.34, 8)), glass);
    j2.position.y = 0.55;
    jars2.add(j2Stool, j2);

    root.add(tray, tags, jars, can, tray2, jars2);
  } else if (setting === 'W06') {
    const bundle = makePropGroup('prop:lashed-supply-bundle', -3.6, 0.0, 18.5, 0.2);
    const sack = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.84, 0.56, 0.64)), canvas);
    sack.position.y = 0.28;
    const rope = new THREE.Mesh(scope.track(new THREE.TorusGeometry(0.38, 0.035, 5, 12)), wood);
    rope.position.y = 0.28;
    bundle.add(sack, rope);

    const anemo = makePropGroup('prop:cup-anemometer-post', 3.8, 0.0, 18.0, 0);
    const pole = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.04, 0.05, 1.55, 6)), steel);
    pole.position.y = 0.78;
    const arm = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.62, 0.04, 0.05)), steel);
    arm.position.y = 1.55;
    anemo.add(pole, arm);

    const windsock = makePropGroup('prop:wind-sock-pennant', 4.0, 0.0, 11.5, -0.3);
    const wsPole = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.04, 0.05, 1.8, 6)), wood);
    wsPole.position.y = 0.9;
    const sock = new THREE.Mesh(scope.track(new THREE.ConeGeometry(0.18, 0.8, 7)), mat(0xf5bf62, 0.65, 0, 0x805a10, 0.25));
    sock.rotation.z = -Math.PI * 0.45;
    sock.position.set(0.42, 1.65, 0);
    windsock.add(wsPole, sock);

    const basket = makePropGroup('prop:tethered-wicker-basket', -4.0, 0.0, 11.5, 0.5);
    const bsk = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.42, 0.32, 0.54, 9)), wood);
    bsk.position.y = 0.27;
    basket.add(bsk);

    const bundle2 = makePropGroup('prop:lashed-supply-bundle-2', 3.2, 0.0, 16.5, -0.7);
    const s2 = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.68, 0.52, 0.52)), canvas);
    s2.position.y = 0.26;
    bundle2.add(s2);

    const anemo2 = makePropGroup('prop:cup-anemometer-2', -3.2, 0.0, 16.8, 0.4);
    const p2 = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.04, 0.05, 1.25, 6)), steel);
    p2.position.y = 0.62;
    anemo2.add(p2);

    root.add(bundle, anemo, windsock, basket, bundle2, anemo2);
  } else if (setting === 'W07') {
    const cart = makePropGroup('prop:calibration-cart', -3.6, 0.0, 20.5, 0.2);
    const deck = new THREE.Mesh(scope.track(new THREE.BoxGeometry(1.1, 0.14, 0.72)), steel);
    deck.position.y = 0.34;
    const wheelGeo = scope.track(new THREE.CylinderGeometry(0.15, 0.15, 0.08, 8));
    wheelGeo.rotateZ(Math.PI / 2);
    for (const [wx, wz] of [[-0.5, -0.28], [0.5, -0.28], [-0.5, 0.28], [0.5, 0.28]] as const) {
      const w = new THREE.Mesh(wheelGeo, mat(0x283038, 0.8));
      w.position.set(wx, 0.15, wz);
      cart.add(w);
    }
    const handle = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.03, 0.03, 0.72, 6)), steel);
    handle.rotation.x = Math.PI / 2;
    handle.position.set(-0.48, 0.72, 0);
    const handlePost = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.03, 0.03, 0.42, 6)), steel);
    handlePost.position.set(-0.48, 0.52, 0);
    cart.add(deck, handle, handlePost);

    const housing = makePropGroup('prop:instrument-housing', -3.8, 0.0, 13.0, -0.3);
    const hBody = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.75, 0.64, 0.58)), mat(0x475a6b, 0.45, 0.55));
    hBody.position.y = 0.32;
    housing.add(hBody);

    const rangefinder = makePropGroup('prop:optical-rangefinder', 3.6, 0.0, 20.2, 0.4);
    const rfPost = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.05, 0.22, 1.25, 6)), steel);
    rfPost.position.y = 0.62;
    const rfHead = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.13, 0.13, 0.52, 8)), brass);
    rfHead.rotation.x = Math.PI / 2;
    rfHead.position.y = 1.3;
    rangefinder.add(rfPost, rfHead);

    const targetRack = makePropGroup('prop:target-plate-rack', 3.8, 0.0, 13.0, -0.5);
    const plate = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.4, 0.4, 0.07, 12)), mat(0xf0c260, 0.4, 0.2));
    plate.rotation.z = Math.PI / 2;
    plate.position.y = 0.52;
    targetRack.add(plate);

    const housing2 = makePropGroup('prop:instrument-housing-2', 3.2, 0.0, 18.8, 0.7);
    const hb2 = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.64, 0.52, 0.48)), mat(0x475a6b, 0.45, 0.55));
    hb2.position.y = 0.26;
    housing2.add(hb2);

    const cart2 = makePropGroup('prop:calibration-cart-2', -3.2, 0.0, 18.8, -0.4);
    const d2 = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.84, 0.18, 0.58)), steel);
    d2.position.y = 0.18;
    const d2Box = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.5, 0.34, 0.4)), mat(0x475a6b, 0.45, 0.55));
    d2Box.position.y = 0.44;
    cart2.add(d2, d2Box);

    root.add(cart, housing, rangefinder, targetRack, housing2, cart2);
  } else if (setting === 'W08') {
    const pollen = makePropGroup('prop:spiky-pollen-grain', -3.4, 0.0, 11.2, 0.2);
    const pCore = new THREE.Mesh(scope.track(new THREE.IcosahedronGeometry(0.38, 1)), mat(0xf7cd4e, 0.55, 0, 0x996d12, 0.45));
    pCore.position.y = 0.4;
    pollen.add(pCore);

    const quartz = makePropGroup('prop:quartz-mineral-fleck', -3.8, 0.0, 5.0, 0.6);
    const qBody = new THREE.Mesh(scope.track(new THREE.OctahedronGeometry(0.34, 0)), glass);
    qBody.scale.set(0.85, 1.5, 0.85);
    qBody.position.y = 0.42;
    quartz.add(qBody);

    const fiber = makePropGroup('prop:curled-plant-fiber', 3.4, 0.0, 11.0, -0.4);
    const fLoop = new THREE.Mesh(scope.track(new THREE.TorusGeometry(0.42, 0.065, 6, 14, Math.PI * 1.45)), mat(0x8ef2ad, 0.5, 0, 0x287842, 0.35));
    fLoop.position.y = 0.38;
    fiber.add(fLoop);

    const spore = makePropGroup('prop:micro-spore-cluster', 3.8, 0.0, 5.0, 0.3);
    const spMat = mat(0xaef5ff, 0.35, 0, 0x359ec0, 0.48);
    for (const [sx, sy, sz] of [[-0.14, 0.22, 0], [0.16, 0.3, 0.1], [0, 0.44, -0.1]] as const) {
      const s = new THREE.Mesh(scope.track(new THREE.SphereGeometry(0.15, 7, 6)), spMat);
      s.position.set(sx, sy, sz);
      spore.add(s);
    }

    const pollen2 = makePropGroup('prop:spiky-pollen-2', 3.0, 0.0, 9.6, 1.0);
    const p2 = new THREE.Mesh(scope.track(new THREE.IcosahedronGeometry(0.3, 1)), mat(0xf7cd4e, 0.55, 0, 0x996d12, 0.45));
    p2.position.y = 0.32;
    pollen2.add(p2);

    const quartz2 = makePropGroup('prop:quartz-fleck-2', -3.0, 0.0, 9.8, -0.5);
    const q2 = new THREE.Mesh(scope.track(new THREE.OctahedronGeometry(0.28, 0)), glass);
    q2.position.y = 0.3;
    quartz2.add(q2);

    root.add(pollen, quartz, fiber, spore, pollen2, quartz2);
  } else if (setting === 'W09') {
    // Strictly static archival props obeying W09 frozen-time rule
    const folio = makePropGroup('prop:open-archival-folio', -3.8, 0.0, 19.5, 0.2);
    const lectern = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.84, 0.58, 0.62)), darkWood);
    lectern.position.y = 0.29;
    const fLeft = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.38, 0.05, 0.5)), canvas);
    fLeft.rotation.z = 0.08;
    fLeft.position.set(-0.18, 0.62, 0);
    const fRight = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.38, 0.05, 0.5)), canvas);
    fRight.rotation.z = -0.08;
    fRight.position.set(0.18, 0.62, 0);
    folio.add(lectern, fLeft, fRight);

    const inkwell = makePropGroup('prop:glass-inkwell-pen', -3.8, 0.0, 15.0, -0.2);
    const plinthL = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.6, 0.46, 0.5)), darkWood);
    plinthL.position.y = 0.23;
    const ink = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.1, 0.13, 0.18, 8)), glass);
    ink.position.y = 0.55;
    const pen = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.016, 0.01, 0.4, 5)), brass);
    pen.rotation.z = 0.55;
    pen.position.set(0.1, 0.68, 0);
    inkwell.add(plinthL, ink, pen);

    const weights = makePropGroup('prop:balance-weight-set', 3.8, 0.0, 19.2, 0.4);
    const plinthR = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.76, 0.46, 0.52)), darkWood);
    plinthR.position.y = 0.23;
    weights.add(plinthR);
    for (let i = 0; i < 3; i++) {
      const w = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.1 - i * 0.018, 0.12 - i * 0.018, 0.24 - i * 0.04, 8)), brass);
      w.position.set((i - 1) * 0.2, 0.58 - i * 0.02, 0);
      weights.add(w);
    }

    const vials = makePropGroup('prop:tagged-specimen-vials', 3.8, 0.0, 15.0, -0.3);
    const vBase = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.64, 0.42, 0.46)), darkWood);
    vBase.position.y = 0.21;
    vials.add(vBase);
    for (const vx of [-0.14, 0.14]) {
      const v = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.07, 0.07, 0.3, 7)), glass);
      v.position.set(vx, 0.57, 0);
      const tag = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.1, 0.07, 0.01)), canvas);
      tag.position.set(vx + 0.06, 0.62, 0.06);
      vials.add(v, tag);
    }

    const folio2 = makePropGroup('prop:open-archival-folio-2', 3.2, 0.0, 17.2, -0.6);
    const fl2Stand = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.66, 0.44, 0.52)), darkWood);
    fl2Stand.position.y = 0.22;
    const fl2 = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.68, 0.08, 0.5)), canvas);
    fl2.position.y = 0.48;
    folio2.add(fl2Stand, fl2);

    const weights2 = makePropGroup('prop:balance-weight-set-2', -3.2, 0.0, 17.2, 0.5);
    const w2Stand = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.56, 0.42, 0.48)), darkWood);
    w2Stand.position.y = 0.21;
    const w2 = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.12, 0.14, 0.26, 8)), brass);
    w2.position.y = 0.55;
    weights2.add(w2Stand, w2);

    root.add(folio, inkwell, weights, vials, folio2, weights2);
  } else if (setting === 'W10') {
    const bedroll = makePropGroup('prop:canvas-bedroll-pack', -3.8, 12.0, 30.2, 0.35);
    const roll = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.22, 0.22, 0.88, 8)), canvas);
    roll.rotation.z = Math.PI / 2;
    roll.position.y = 0.22;
    const pack = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.44, 0.52, 0.32)), mat(0x586b4c, 0.88));
    pack.position.set(0, 0.26, 0.42);
    bedroll.add(roll, pack);

    const campfire = makePropGroup('prop:campfire-ring-kettle', 3.8, 12.0, 29.8, 0);
    const stoneMat = mat(0x647075, 0.92);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const st = new THREE.Mesh(scope.track(new THREE.DodecahedronGeometry(0.19, 0)), stoneMat);
      st.position.set(Math.cos(a) * 0.48, 0.1, Math.sin(a) * 0.48);
      campfire.add(st);
    }
    const kettle = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.15, 0.19, 0.26, 8)), steel);
    kettle.position.y = 0.28;
    const tripodGeo = scope.track(new THREE.CylinderGeometry(0.025, 0.03, 0.82, 5));
    for (const tz of [-0.28, 0.28]) {
      const leg = new THREE.Mesh(tripodGeo, wood);
      leg.position.set(0, 0.38, tz);
      leg.rotation.x = tz < 0 ? 0.34 : -0.34;
      campfire.add(leg);
    }
    campfire.add(kettle);

    const firewood = makePropGroup('prop:stacked-firewood-canteen', 5.2, 0.0, 4.0, 0.4);
    for (const fy of [0.08, 0.22]) {
      const fw = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.08, 0.09, 0.68, 6)), wood);
      fw.rotation.z = Math.PI / 2;
      fw.position.y = fy;
      firewood.add(fw);
    }
    const canteen = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.13, 0.13, 0.1, 8)), brass);
    canteen.rotation.x = Math.PI / 2;
    canteen.position.set(0.38, 0.14, 0.18);
    firewood.add(canteen);

    const cairn = makePropGroup('prop:trail-cairn-cup', -5.2, 0.0, 4.0, -0.3);
    for (let i = 0; i < 3; i++) {
      const cs = new THREE.Mesh(scope.track(new THREE.DodecahedronGeometry(0.28 - i * 0.06, 0)), stoneMat);
      cs.position.y = 0.18 + i * 0.28;
      cairn.add(cs);
    }

    const bedroll2 = makePropGroup('prop:canvas-bedroll-valley', 3.4, 12.0, 28.2, -0.5);
    const b2Pack = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.52, 0.34, 0.4)), mat(0x586b4c, 0.88));
    b2Pack.position.y = 0.17;
    const r2 = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.2, 0.2, 0.74, 8)), canvas);
    r2.rotation.z = Math.PI / 2;
    r2.position.y = 0.52;
    bedroll2.add(b2Pack, r2);

    const firewood2 = makePropGroup('prop:stacked-firewood-plateau', -3.4, 12.0, 28.5, 0.8);
    const fw2Stump = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.3, 0.36, 0.36, 8)), darkWood);
    fw2Stump.position.y = 0.18;
    const fw2 = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.09, 0.1, 0.6, 6)), wood);
    fw2.rotation.z = Math.PI / 2;
    fw2.position.y = 0.45;
    firewood2.add(fw2Stump, fw2);

    root.add(bedroll, campfire, firewood, cairn, bedroll2, firewood2);
  } else if (setting === 'L01') {
    const lensCrate = makePropGroup('prop:slatted-lens-crate', -3.6, 0.0, 20.5, 0.25);
    const lcBox = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.92, 0.76, 0.74)), wood);
    lcBox.position.y = 0.38;
    const lcSlat = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.95, 0.12, 0.76)), darkWood);
    lcSlat.position.y = 0.58;
    const lBase = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.15, 0.19, 0.14, 8)), brass);
    lBase.position.y = 0.83;
    const lGlass = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.11, 0.11, 0.24, 8)), mat(0xffe9a6, 0.22, 0, 0xffbd55, 1.1));
    lGlass.position.y = 1.02;
    lensCrate.add(lcBox, lcSlat, lBase, lGlass);

    const hawser = makePropGroup('prop:coiled-mooring-hawser', 3.6, 0.0, 20.2, 0);
    const bollard = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.14, 0.18, 0.68, 8)), darkWood);
    bollard.position.y = 0.34;
    hawser.add(bollard);
    for (let i = 0; i < 3; i++) {
      const h = new THREE.Mesh(scope.track(new THREE.TorusGeometry(0.38 - i * 0.06, 0.075, 7, 14)), canvas);
      h.rotation.x = Math.PI / 2;
      h.position.y = 0.075 + i * 0.13;
      hawser.add(h);
    }

    const kit = makePropGroup('prop:polishing-cleaner-kit', 2.8, 0.0, 1.0, 0.4);
    const kBox = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.62, 0.4, 0.48)), wood);
    kBox.position.y = 0.2;
    const bottle = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.08, 0.1, 0.28, 8)), glass);
    bottle.position.y = 0.54;
    const cloth = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.32, 0.05, 0.28)), canvas);
    cloth.position.set(0.18, 0.42, 0.06);
    kit.add(kBox, bottle, cloth);

    const lamp = makePropGroup('prop:keeper-brass-lamp', -2.8, 0.0, 1.0, -0.35);
    const lpBox = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.58, 0.42, 0.48)), darkWood);
    lpBox.position.y = 0.21;
    const lpB = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.14, 0.18, 0.14, 8)), brass);
    lpB.position.y = 0.49;
    const lpG = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.1, 0.1, 0.24, 8)), mat(0xffe9a6, 0.22, 0, 0xffbd55, 1.1));
    lpG.position.y = 0.68;
    lamp.add(lpBox, lpB, lpG);

    const lamp2 = makePropGroup('prop:keeper-brass-lamp-arrival', 3.2, 0.0, 18.8, -0.5);
    const l2Box = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.56, 0.38, 0.48)), darkWood);
    l2Box.position.y = 0.19;
    const l2 = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.14, 0.18, 0.3, 8)), brass);
    l2.position.y = 0.53;
    lamp2.add(l2Box, l2);

    const crate2 = makePropGroup('prop:slatted-lens-crate-arrival', -3.2, 0.0, 18.8, 0.6);
    const c2 = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.7, 0.56, 0.56)), wood);
    c2.position.y = 0.28;
    crate2.add(c2);

    root.add(lensCrate, hawser, kit, lamp, lamp2, crate2);
  }

  disableRaycast(root);
  return root;
}
