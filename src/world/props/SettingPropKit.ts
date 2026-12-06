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
    viewpoints: ['South Pier Dock [-4.3, -0.49, 206]', 'East Trail Cache [43.5, -0.48, 50]'],
    source: 'Original procedural shore/camp kit (Kenney Pirate/Survival reference)',
    license: 'CC0-1.0',
  },
  W01: {
    setting: 'W01',
    baselineTypes: 2,
    addedTypes: ['wreck-ribs', 'shell-anchor-rock', 'brass-diving-bell', 'barnacle-amphora'],
    totalTypes: 6,
    placements: 6,
    viewpoints: ['Central Station [-5.5, 0, 5.2]', 'Turtle Reef [-63, 4, -49]'],
    source: 'Original procedural aquatic wreck/reef kit',
    license: 'CC0-1.0',
  },
  W02: {
    setting: 'W02',
    baselineTypes: 2,
    addedTypes: ['twig-nest-eggs', 'fossil-track-slab', 'curled-fallen-frond', 'hollow-amber-log'],
    totalTypes: 6,
    placements: 6,
    viewpoints: ['Spawn Clearing [-29.5, 0, 2.2]', 'West Shelf Edge [-21, 1.5, 4.0]'],
    source: 'Original procedural prehistoric flora/fauna-sign kit',
    license: 'CC0-1.0',
  },
  W03: {
    setting: 'W03',
    baselineTypes: 2,
    addedTypes: ['brass-oil-can', 'loose-cogwheel-stack', 'repair-parts-tray', 'caliper-plumb-bob'],
    totalTypes: 6,
    placements: 6,
    viewpoints: ['Spawn Terrace [3.8, 0, 38]', 'Shuttle Dock [-4.2, 1.0, 22]'],
    source: 'Original procedural horology repair kit',
    license: 'CC0-1.0',
  },
  W04: {
    setting: 'W04',
    baselineTypes: 2,
    addedTypes: ['flight-case', 'coiled-xlr-leads', 'stage-monitor-wedge', 'patchbay-mic-stand'],
    totalTypes: 6,
    placements: 6,
    viewpoints: ['Plaza Entry [-4.8, 0, 24]', 'Stage Wing [5.4, 0, -4]'],
    source: 'Original procedural backline/stage kit',
    license: 'CC0-1.0',
  },
  W05: {
    setting: 'W05',
    baselineTypes: 2,
    addedTypes: ['seedling-tray', 'wooden-seed-tags', 'glass-cutting-jars', 'copper-watering-can'],
    totalTypes: 6,
    placements: 6,
    viewpoints: ['Atrium Bench [-4.6, 0, 14]', 'Canopy Deck [4.2, 6.0, -6]'],
    source: 'Original procedural conservatory potting kit',
    license: 'CC0-1.0',
  },
  W06: {
    setting: 'W06',
    baselineTypes: 2,
    addedTypes: ['lashed-supply-bundle', 'cup-anemometer-post', 'wind-sock-pennant', 'tethered-wicker-basket'],
    totalTypes: 6,
    placements: 6,
    viewpoints: ['Seed Meadow [-4.8, 0, 12]', 'Wind Terrace [5.2, 4.0, -8]'],
    source: 'Original procedural sky-station wind gear kit',
    license: 'CC0-1.0',
  },
  W07: {
    setting: 'W07',
    baselineTypes: 2,
    addedTypes: ['calibration-cart', 'instrument-housing', 'optical-rangefinder', 'target-plate-rack'],
    totalTypes: 6,
    placements: 6,
    viewpoints: ['Launch Pad [-4.8, 0, 18]', 'Mid-Trial Deck [4.8, 0, -6]'],
    source: 'Original procedural calibration lab kit',
    license: 'CC0-1.0',
  },
  W08: {
    setting: 'W08',
    baselineTypes: 2,
    addedTypes: ['spiky-pollen-grain', 'quartz-mineral-fleck', 'curled-plant-fiber', 'micro-spore-cluster'],
    totalTypes: 6,
    placements: 6,
    viewpoints: ['Meniscus Rim [-4.5, 0, 10]', 'Drift Terrace [5.0, 2.0, -4]'],
    source: 'Original procedural micro-botanical raindrop kit',
    license: 'CC0-1.0',
  },
  W09: {
    setting: 'W09',
    baselineTypes: 2,
    addedTypes: ['open-archival-folio', 'glass-inkwell-pen', 'balance-weight-set', 'tagged-specimen-vials'],
    totalTypes: 6,
    placements: 6,
    viewpoints: ['Entry Corridor [-3.6, 0, 21]', 'Mid-Hall Alcove [3.6, 0, 4]'],
    source: 'Original procedural static archive kit',
    license: 'CC0-1.0',
  },
  W10: {
    setting: 'W10',
    baselineTypes: 2,
    addedTypes: ['canvas-bedroll-pack', 'campfire-ring-kettle', 'stacked-firewood-canteen', 'trail-cairn-cup'],
    totalTypes: 6,
    placements: 6,
    viewpoints: ['Launch Plateau [-4.8, 12, 33]', 'Valley Camp [5.2, 0, 4]'],
    source: 'Original procedural backcountry camp kit',
    license: 'CC0-1.0',
  },
  L01: {
    setting: 'L01',
    baselineTypes: 2,
    addedTypes: ['keeper-brass-lamp', 'slatted-lens-crate', 'polishing-cleaner-kit', 'coiled-mooring-hawser'],
    totalTypes: 6,
    placements: 6,
    viewpoints: ['Arrival Island [-4.2, 0, 23]', 'Watch Island [2.8, 0, 1]'],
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

  const mat = (color: number, roughness = 0.75, metalness = 0.1, emissive = 0x000000, emissiveIntensity = 0) =>
    scope.track(new THREE.MeshStandardMaterial({ color, roughness, metalness, emissive, emissiveIntensity }));

  const wood = mat(0x6e4e34, 0.88, 0.04);
  const darkWood = mat(0x463121, 0.92, 0.03);
  const brass = mat(0xc8a24e, 0.35, 0.82, 0x3b2c0c, 0.25);
  const steel = mat(0x7c8a96, 0.42, 0.78);
  const canvas = mat(0x9b8e74, 0.9, 0.02);
  const moss = mat(0x3a6442, 0.86, 0.02);
  const glass = scope.track(new THREE.MeshStandardMaterial({
    color: 0xaee2f0, roughness: 0.18, metalness: 0.1, transparent: true, opacity: 0.65,
  }));

  if (setting === 'exterior') {
    // Viewpoint 1: South Pier Dock [-4.3, -0.49, 206]
    const oarRack = makePropGroup('prop:oar-rack', -4.2, -0.49, 205.5, 0.15);
    const oarShaft = scope.track(new THREE.CylinderGeometry(0.03, 0.03, 1.85, 6));
    const oarBlade = scope.track(new THREE.BoxGeometry(0.18, 0.02, 0.52));
    for (const dx of [-0.14, 0.14]) {
      const s = new THREE.Mesh(oarShaft, wood);
      s.rotation.x = Math.PI * 0.42;
      s.position.set(dx, 0.38, 0);
      const b = new THREE.Mesh(oarBlade, darkWood);
      b.rotation.x = Math.PI * 0.42;
      b.position.set(dx, 0.16, 0.72);
      oarRack.add(s, b);
    }

    const spool = makePropGroup('prop:line-spool', -3.7, -0.49, 207.0, 0.4);
    const spoolCore = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.22, 0.22, 0.36, 10)), canvas);
    spoolCore.position.y = 0.2;
    const flangeGeo = scope.track(new THREE.CylinderGeometry(0.32, 0.32, 0.04, 12));
    const botF = new THREE.Mesh(flangeGeo, wood);
    botF.position.y = 0.02;
    const topF = new THREE.Mesh(flangeGeo, wood);
    topF.position.y = 0.38;
    spool.add(spoolCore, botF, topF);

    const bucket = makePropGroup('prop:bait-bucket', -4.4, -0.49, 208.2, 0);
    const bBody = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.19, 0.15, 0.32, 10)), steel);
    bBody.position.y = 0.16;
    const bRim = new THREE.Mesh(scope.track(new THREE.TorusGeometry(0.19, 0.015, 6, 12)), steel);
    bRim.rotation.x = Math.PI / 2;
    bRim.position.y = 0.32;
    bucket.add(bBody, bRim);

    const crate = makePropGroup('prop:timber-crate', -4.1, -0.49, 209.2, -0.2);
    const cBox = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.68, 0.52, 0.54)), wood);
    cBox.position.y = 0.26;
    const cBand = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.7, 0.08, 0.56)), darkWood);
    cBand.position.y = 0.26;
    crate.add(cBox, cBand);

    // Viewpoint 2: East Trail & Lighthouse Supply Cache [43.5, -0.48, 50]
    const lantern = makePropGroup('prop:storm-lantern-tin', 43.2, -0.48, 49.5, 0.3);
    const lBase = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.11, 0.13, 0.1, 8)), brass);
    lBase.position.y = 0.05;
    const lGlobe = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.08, 0.08, 0.16, 8)), mat(0xffe19c, 0.3, 0.1, 0xffaa44, 0.9));
    lGlobe.position.y = 0.18;
    const oilTin = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.22, 0.26, 0.16)), steel);
    oilTin.position.set(0.28, 0.13, 0.05);
    lantern.add(lBase, lGlobe, oilTin);

    const camp = makePropGroup('prop:trail-pack-stool', 43.8, -0.48, 51.2, -0.45);
    const pack = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.36, 0.44, 0.24)), canvas);
    pack.position.y = 0.22;
    const stoolTop = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.2, 0.2, 0.05, 8)), wood);
    stoolTop.position.set(0.42, 0.36, 0);
    const stoolLeg = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.04, 0.14, 0.34, 6)), darkWood);
    stoolLeg.position.set(0.42, 0.17, 0);
    camp.add(pack, stoolTop, stoolLeg);

    // Second dock & trail accents to reinforce variety
    const oar2 = makePropGroup('prop:oar-rack-north', 4.3, -0.49, 194.5, -0.2);
    const s2 = new THREE.Mesh(oarShaft, wood);
    s2.rotation.z = Math.PI * 0.44;
    s2.position.y = 0.22;
    oar2.add(s2);

    const crate2 = makePropGroup('prop:timber-crate-east', 44.0, -0.48, 48.0, 0.5);
    const c2 = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.56, 0.42, 0.48)), wood);
    c2.position.y = 0.21;
    crate2.add(c2);

    root.add(oarRack, spool, bucket, crate, lantern, camp, oar2, crate2);
  } else if (setting === 'W01') {
    const ribs = makePropGroup('prop:wreck-ribs', -6.2, 0.0, 5.4, 0.4);
    const ribGeo = scope.track(new THREE.TorusGeometry(1.1, 0.12, 6, 12, Math.PI * 0.65));
    for (let i = 0; i < 4; i++) {
      const r = new THREE.Mesh(ribGeo, darkWood);
      r.position.set(i * 0.55, 0.1, 0);
      r.rotation.y = Math.PI * 0.5;
      ribs.add(r);
    }

    const anchorRock = makePropGroup('prop:shell-anchor-rock', 6.4, 0.0, 4.8, -0.3);
    const rock = new THREE.Mesh(scope.track(new THREE.DodecahedronGeometry(0.65, 0)), mat(0x2a4e5a, 0.9));
    rock.scale.set(1.2, 0.7, 1.0);
    rock.position.y = 0.32;
    const shell = new THREE.Mesh(scope.track(new THREE.ConeGeometry(0.14, 0.22, 6)), mat(0xd8b89a, 0.75, 0, 0x4d3422, 0.25));
    shell.position.set(0.22, 0.62, 0.12);
    anchorRock.add(rock, shell);

    const bell = makePropGroup('prop:brass-diving-bell', -62.5, 4.0, -49.5, 0.2);
    const bDome = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.45, 0.62, 0.95, 10)), brass);
    bDome.position.y = 0.48;
    const bPort = new THREE.Mesh(scope.track(new THREE.SphereGeometry(0.18, 8, 6)), glass);
    bPort.position.set(0, 0.62, 0.46);
    bell.add(bDome, bPort);

    const amphora = makePropGroup('prop:barnacle-amphora', -65.2, 4.0, -48.0, 0.8);
    const aJar = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.14, 0.24, 0.68, 9)), mat(0x8e6b52, 0.85));
    aJar.rotation.z = 0.65;
    aJar.position.y = 0.22;
    amphora.add(aJar);

    const ribs2 = makePropGroup('prop:wreck-ribs-turtle', -71.0, 4.0, -50.2, 1.1);
    const r2 = new THREE.Mesh(ribGeo, darkWood);
    r2.position.y = 0.1;
    ribs2.add(r2);

    const amphora2 = makePropGroup('prop:barnacle-amphora-station', -4.8, 0.0, -5.8, -0.5);
    const aJar2 = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.12, 0.22, 0.6, 8)), mat(0x8e6b52, 0.85));
    aJar2.position.y = 0.3;
    amphora2.add(aJar2);

    root.add(ribs, anchorRock, bell, amphora, ribs2, amphora2);
  } else if (setting === 'W02') {
    const nest = makePropGroup('prop:twig-nest-eggs', -29.5, 0.0, 2.2, 0.2);
    const ring = new THREE.Mesh(scope.track(new THREE.TorusGeometry(0.55, 0.14, 6, 12)), darkWood);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.1;
    const eggMat = mat(0xd8d2b8, 0.72);
    for (const [ex, ez] of [[-0.14, 0.06], [0.15, -0.05], [0, 0.16]] as const) {
      const egg = new THREE.Mesh(scope.track(new THREE.SphereGeometry(0.13, 8, 6)), eggMat);
      egg.scale.set(0.85, 1.25, 0.85);
      egg.position.set(ex, 0.16, ez);
      nest.add(egg);
    }
    nest.add(ring);

    const track = makePropGroup('prop:fossil-track-slab', -26.5, 0.0, -2.5, 0.6);
    const slab = new THREE.Mesh(scope.track(new THREE.BoxGeometry(1.1, 0.1, 0.9)), mat(0x5e695c, 0.95));
    slab.position.y = 0.05;
    const toeMat = mat(0x3a4238, 0.96);
    for (const rot of [-0.35, 0, 0.35]) {
      const toe = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.12, 0.04, 0.42)), toeMat);
      toe.rotation.y = rot;
      toe.position.set(Math.sin(rot) * 0.16, 0.11, Math.cos(rot) * 0.16);
      track.add(toe);
    }
    track.add(slab);

    const frond = makePropGroup('prop:curled-fallen-frond', -21.0, 1.5, 4.0, -0.4);
    const frondMesh = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.28, 0.06, 1.65)), moss);
    frondMesh.position.y = 0.04;
    const curl = new THREE.Mesh(scope.track(new THREE.TorusGeometry(0.18, 0.06, 6, 10, Math.PI * 1.4)), moss);
    curl.position.set(0, 0.2, 0.82);
    frond.add(frondMesh, curl);

    const log = makePropGroup('prop:hollow-amber-log', -22.5, 1.5, -3.6, 0.9);
    const logCyl = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.32, 0.38, 1.9, 8)), darkWood);
    logCyl.rotation.z = Math.PI / 2;
    logCyl.position.y = 0.28;
    const amber = new THREE.Mesh(scope.track(new THREE.SphereGeometry(0.12, 7, 6)), mat(0xe69f2e, 0.25, 0, 0x9c5a08, 0.4));
    amber.position.set(0.2, 0.56, 0.1);
    log.add(logCyl, amber);

    const frond2 = makePropGroup('prop:curled-fallen-frond-2', -31.0, 0.0, -3.5, 1.2);
    const fm2 = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.24, 0.06, 1.4)), moss);
    fm2.position.y = 0.04;
    frond2.add(fm2);

    const track2 = makePropGroup('prop:fossil-track-slab-2', -19.0, 1.5, 2.5, -0.8);
    const s2 = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.95, 0.1, 0.8)), mat(0x5e695c, 0.95));
    s2.position.y = 0.05;
    track2.add(s2);

    root.add(nest, track, frond, log, frond2, track2);
  } else if (setting === 'W03') {
    const oilCan = makePropGroup('prop:brass-oil-can', 3.8, 0.0, 38.0, 0.3);
    const ocBody = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.14, 0.2, 0.26, 10)), brass);
    ocBody.position.y = 0.13;
    const ocSpout = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.015, 0.035, 0.32, 6)), brass);
    ocSpout.rotation.z = -0.75;
    ocSpout.position.set(0.18, 0.32, 0);
    oilCan.add(ocBody, ocSpout);

    const cogs = makePropGroup('prop:loose-cogwheel-stack', 4.6, 0.0, 36.8, 0.1);
    for (let i = 0; i < 3; i++) {
      const c = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.32 - i * 0.07, 0.32 - i * 0.07, 0.06, 12)), i % 2 === 0 ? brass : steel);
      c.position.y = 0.03 + i * 0.065;
      cogs.add(c);
    }

    const tray = makePropGroup('prop:repair-parts-tray', -4.2, 1.0, 22.0, -0.4);
    const tBase = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.75, 0.08, 0.52)), darkWood);
    tBase.position.y = 0.04;
    const tScrew = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.04, 0.04, 0.16, 6)), brass);
    tScrew.rotation.z = Math.PI / 2;
    tScrew.position.set(-0.15, 0.1, 0);
    tray.add(tBase, tScrew);

    const caliper = makePropGroup('prop:caliper-plumb-bob', -3.6, 1.0, 20.6, 0.5);
    const bar = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.56, 0.03, 0.06)), steel);
    bar.position.y = 0.02;
    const plumb = new THREE.Mesh(scope.track(new THREE.ConeGeometry(0.07, 0.18, 8)), brass);
    plumb.rotation.x = Math.PI;
    plumb.position.set(0.25, 0.1, 0.18);
    caliper.add(bar, plumb);

    const cogs2 = makePropGroup('prop:loose-cogwheel-2', -4.8, 1.0, 23.2, 0.7);
    cogs2.add(new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.28, 0.28, 0.06, 10)), brass));

    const oilCan2 = makePropGroup('prop:brass-oil-can-2', 3.2, 0.0, 35.5, -0.6);
    const oc2 = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.12, 0.18, 0.24, 8)), brass);
    oc2.position.y = 0.12;
    oilCan2.add(oc2);

    root.add(oilCan, cogs, tray, caliper, cogs2, oilCan2);
  } else if (setting === 'W04') {
    const flightCase = makePropGroup('prop:flight-case', -4.8, 0.0, 24.0, 0.25);
    const fcBox = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.95, 0.58, 0.62)), mat(0x1f252e, 0.5, 0.45));
    fcBox.position.y = 0.29;
    const fcTrim = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.98, 0.06, 0.65)), steel);
    fcTrim.position.y = 0.52;
    flightCase.add(fcBox, fcTrim);

    const xlr = makePropGroup('prop:coiled-xlr-leads', -4.1, 0.0, 22.8, 0);
    for (let i = 0; i < 2; i++) {
      const coil = new THREE.Mesh(scope.track(new THREE.TorusGeometry(0.26 - i * 0.04, 0.03, 6, 14)), mat(0x181a1f, 0.8));
      coil.rotation.x = Math.PI / 2;
      coil.position.y = 0.03 + i * 0.05;
      xlr.add(coil);
    }

    const wedge = makePropGroup('prop:stage-monitor-wedge', 5.4, 0.0, -4.0, -0.4);
    const wCab = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.68, 0.36, 0.48)), mat(0x22262e, 0.72));
    wCab.rotation.x = -0.48;
    wCab.position.y = 0.22;
    wedge.add(wCab);

    const patch = makePropGroup('prop:patchbay-mic-stand', 6.1, 0.0, -2.5, 0.3);
    const rack = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.58, 0.72, 0.45)), mat(0x252c36, 0.45, 0.5));
    rack.position.y = 0.36;
    const led = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.42, 0.06, 0.02)), mat(0x46e0ff, 0.2, 0, 0x46e0ff, 0.85));
    led.position.set(0, 0.56, 0.23);
    patch.add(rack, led);

    const flightCase2 = makePropGroup('prop:flight-case-stage', 4.9, 0.0, -5.6, 0.8);
    const fc2 = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.82, 0.48, 0.52)), mat(0x1f252e, 0.5, 0.45));
    fc2.position.y = 0.24;
    flightCase2.add(fc2);

    const xlr2 = makePropGroup('prop:coiled-xlr-stage', -5.4, 0.0, 21.8, 0.4);
    const c2 = new THREE.Mesh(scope.track(new THREE.TorusGeometry(0.24, 0.03, 6, 12)), mat(0x181a1f, 0.8));
    c2.rotation.x = Math.PI / 2;
    c2.position.y = 0.03;
    xlr2.add(c2);

    root.add(flightCase, xlr, wedge, patch, flightCase2, xlr2);
  } else if (setting === 'W05') {
    const tray = makePropGroup('prop:seedling-tray', -4.6, 0.0, 14.0, 0.2);
    const tBox = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.85, 0.14, 0.55)), wood);
    tBox.position.y = 0.07;
    for (const sx of [-0.22, 0, 0.22]) {
      const sprout = new THREE.Mesh(scope.track(new THREE.ConeGeometry(0.08, 0.18, 5)), moss);
      sprout.position.set(sx, 0.2, 0);
      tray.add(sprout);
    }
    tray.add(tBox);

    const tags = makePropGroup('prop:wooden-seed-tags', -3.9, 0.0, 13.0, -0.3);
    for (let i = 0; i < 3; i++) {
      const stake = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.06, 0.28, 0.02)), canvas);
      stake.position.set((i - 1) * 0.14, 0.14, 0);
      stake.rotation.z = (i - 1) * 0.15;
      tags.add(stake);
    }

    const jars = makePropGroup('prop:glass-cutting-jars', 4.2, 6.0, -6.0, 0.1);
    for (const jx of [-0.14, 0.14]) {
      const jar = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.09, 0.09, 0.24, 8)), glass);
      jar.position.set(jx, 0.12, 0);
      const sprig = new THREE.Mesh(scope.track(new THREE.ConeGeometry(0.06, 0.22, 5)), moss);
      sprig.position.set(jx, 0.26, 0);
      jars.add(jar, sprig);
    }

    const can = makePropGroup('prop:copper-watering-can', 4.8, 6.0, -4.8, -0.5);
    const cBody = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.16, 0.18, 0.3, 10)), mat(0xc47344, 0.38, 0.72));
    cBody.position.y = 0.15;
    const cSpout = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.02, 0.04, 0.34, 6)), mat(0xc47344, 0.38, 0.72));
    cSpout.rotation.z = -0.8;
    cSpout.position.set(0.22, 0.24, 0);
    can.add(cBody, cSpout);

    const tray2 = makePropGroup('prop:seedling-tray-canopy', 3.6, 6.0, -7.2, 0.6);
    const tb2 = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.72, 0.12, 0.48)), wood);
    tb2.position.y = 0.06;
    tray2.add(tb2);

    const jars2 = makePropGroup('prop:glass-cutting-jars-atrium', -5.2, 0.0, 12.6, 0.4);
    const j2 = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.1, 0.1, 0.26, 8)), glass);
    j2.position.y = 0.13;
    jars2.add(j2);

    root.add(tray, tags, jars, can, tray2, jars2);
  } else if (setting === 'W06') {
    const bundle = makePropGroup('prop:lashed-supply-bundle', -4.8, 0.0, 12.0, 0.2);
    const sack = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.68, 0.44, 0.52)), canvas);
    sack.position.y = 0.22;
    const rope = new THREE.Mesh(scope.track(new THREE.TorusGeometry(0.32, 0.025, 5, 12)), wood);
    rope.position.y = 0.22;
    bundle.add(sack, rope);

    const anemo = makePropGroup('prop:cup-anemometer-post', -4.0, 0.0, 10.6, 0);
    const pole = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.03, 0.04, 1.35, 6)), steel);
    pole.position.y = 0.68;
    const arm = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.5, 0.03, 0.04)), steel);
    arm.position.y = 1.35;
    anemo.add(pole, arm);

    const windsock = makePropGroup('prop:wind-sock-pennant', 5.2, 4.0, -8.0, -0.3);
    const wsPole = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.03, 0.04, 1.6, 6)), wood);
    wsPole.position.y = 0.8;
    const sock = new THREE.Mesh(scope.track(new THREE.ConeGeometry(0.14, 0.65, 7)), mat(0xf0b868, 0.72));
    sock.rotation.z = -Math.PI * 0.45;
    sock.position.set(0.34, 1.48, 0);
    windsock.add(wsPole, sock);

    const basket = makePropGroup('prop:tethered-wicker-basket', 4.6, 4.0, -9.4, 0.5);
    const bsk = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.34, 0.26, 0.42, 9)), wood);
    bsk.position.y = 0.21;
    basket.add(bsk);

    const bundle2 = makePropGroup('prop:lashed-supply-bundle-2', 5.8, 4.0, -6.8, -0.7);
    const s2 = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.56, 0.38, 0.46)), canvas);
    s2.position.y = 0.19;
    bundle2.add(s2);

    const anemo2 = makePropGroup('prop:cup-anemometer-2', -5.4, 0.0, 13.4, 0.4);
    const p2 = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.03, 0.04, 1.15, 6)), steel);
    p2.position.y = 0.58;
    anemo2.add(p2);

    root.add(bundle, anemo, windsock, basket, bundle2, anemo2);
  } else if (setting === 'W07') {
    const cart = makePropGroup('prop:calibration-cart', -4.8, 0.0, 18.0, 0.2);
    const deck = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.95, 0.1, 0.62)), steel);
    deck.position.y = 0.28;
    const wheelGeo = scope.track(new THREE.CylinderGeometry(0.12, 0.12, 0.06, 8));
    wheelGeo.rotateZ(Math.PI / 2);
    for (const [wx, wz] of [[-0.44, -0.24], [0.44, -0.24], [-0.44, 0.24], [0.44, 0.24]] as const) {
      const w = new THREE.Mesh(wheelGeo, mat(0x22262b, 0.85));
      w.position.set(wx, 0.12, wz);
      cart.add(w);
    }
    cart.add(deck);

    const housing = makePropGroup('prop:instrument-housing', -4.2, 0.0, 16.5, -0.3);
    const hBody = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.62, 0.52, 0.48)), mat(0x3a4856, 0.48, 0.55));
    hBody.position.y = 0.26;
    housing.add(hBody);

    const rangefinder = makePropGroup('prop:optical-rangefinder', 4.8, 0.0, -6.0, 0.4);
    const rfPost = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.04, 0.18, 1.05, 6)), steel);
    rfPost.position.y = 0.52;
    const rfHead = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.1, 0.1, 0.42, 8)), brass);
    rfHead.rotation.x = Math.PI / 2;
    rfHead.position.y = 1.1;
    rangefinder.add(rfPost, rfHead);

    const targetRack = makePropGroup('prop:target-plate-rack', 5.4, 0.0, -4.4, -0.5);
    const plate = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.32, 0.32, 0.05, 12)), mat(0xe6b85c, 0.45, 0.2));
    plate.rotation.z = Math.PI / 2;
    plate.position.y = 0.42;
    targetRack.add(plate);

    const housing2 = makePropGroup('prop:instrument-housing-2', 4.2, 0.0, -7.2, 0.7);
    const hb2 = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.54, 0.44, 0.42)), mat(0x3a4856, 0.48, 0.55));
    hb2.position.y = 0.22;
    housing2.add(hb2);

    const cart2 = makePropGroup('prop:calibration-cart-2', -5.4, 0.0, 19.4, -0.4);
    const d2 = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.75, 0.14, 0.52)), steel);
    d2.position.y = 0.14;
    cart2.add(d2);

    root.add(cart, housing, rangefinder, targetRack, housing2, cart2);
  } else if (setting === 'W08') {
    const pollen = makePropGroup('prop:spiky-pollen-grain', -4.5, 0.0, 10.0, 0.2);
    const pCore = new THREE.Mesh(scope.track(new THREE.IcosahedronGeometry(0.28, 1)), mat(0xf4c84c, 0.65, 0, 0x805a10, 0.35));
    pCore.position.y = 0.3;
    pollen.add(pCore);

    const quartz = makePropGroup('prop:quartz-mineral-fleck', -3.8, 0.0, 8.6, 0.6);
    const qBody = new THREE.Mesh(scope.track(new THREE.OctahedronGeometry(0.24, 0)), glass);
    qBody.scale.set(0.8, 1.4, 0.8);
    qBody.position.y = 0.28;
    quartz.add(qBody);

    const fiber = makePropGroup('prop:curled-plant-fiber', 5.0, 2.0, -4.0, -0.4);
    const fLoop = new THREE.Mesh(scope.track(new THREE.TorusGeometry(0.32, 0.045, 6, 14, Math.PI * 1.45)), mat(0x8ee6a8, 0.55, 0, 0x246b3c, 0.25));
    fLoop.position.y = 0.28;
    fiber.add(fLoop);

    const spore = makePropGroup('prop:micro-spore-cluster', 4.4, 2.0, -5.2, 0.3);
    const spMat = mat(0xa8f2ff, 0.4, 0, 0x2e8ca8, 0.38);
    for (const [sx, sy, sz] of [[-0.1, 0.16, 0], [0.12, 0.22, 0.08], [0, 0.32, -0.08]] as const) {
      const s = new THREE.Mesh(scope.track(new THREE.SphereGeometry(0.11, 7, 6)), spMat);
      s.position.set(sx, sy, sz);
      spore.add(s);
    }

    const pollen2 = makePropGroup('prop:spiky-pollen-2', 5.6, 2.0, -2.8, 1.0);
    const p2 = new THREE.Mesh(scope.track(new THREE.IcosahedronGeometry(0.24, 1)), mat(0xf4c84c, 0.65, 0, 0x805a10, 0.35));
    p2.position.y = 0.25;
    pollen2.add(p2);

    const quartz2 = makePropGroup('prop:quartz-fleck-2', -5.2, 0.0, 11.2, -0.5);
    const q2 = new THREE.Mesh(scope.track(new THREE.OctahedronGeometry(0.2, 0)), glass);
    q2.position.y = 0.22;
    quartz2.add(q2);

    root.add(pollen, quartz, fiber, spore, pollen2, quartz2);
  } else if (setting === 'W09') {
    // Strictly static archival props obeying W09 frozen-time rule
    const folio = makePropGroup('prop:open-archival-folio', -3.6, 0.0, 21.0, 0.2);
    const fLeft = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.32, 0.04, 0.44)), canvas);
    fLeft.rotation.z = 0.08;
    fLeft.position.set(-0.16, 0.03, 0);
    const fRight = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.32, 0.04, 0.44)), canvas);
    fRight.rotation.z = -0.08;
    fRight.position.set(0.16, 0.03, 0);
    folio.add(fLeft, fRight);

    const inkwell = makePropGroup('prop:glass-inkwell-pen', -3.0, 0.0, 20.0, -0.2);
    const ink = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.08, 0.1, 0.14, 8)), glass);
    ink.position.y = 0.07;
    const pen = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.012, 0.008, 0.34, 5)), brass);
    pen.rotation.z = 0.55;
    pen.position.set(0.08, 0.18, 0);
    inkwell.add(ink, pen);

    const weights = makePropGroup('prop:balance-weight-set', 3.6, 0.0, 4.0, 0.4);
    for (let i = 0; i < 3; i++) {
      const w = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.08 - i * 0.015, 0.09 - i * 0.015, 0.18 - i * 0.03, 8)), brass);
      w.position.set((i - 1) * 0.18, 0.09 - i * 0.015, 0);
      weights.add(w);
    }

    const vials = makePropGroup('prop:tagged-specimen-vials', 3.1, 0.0, 2.8, -0.3);
    for (const vx of [-0.1, 0.1]) {
      const v = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.05, 0.05, 0.24, 7)), glass);
      v.position.set(vx, 0.12, 0);
      const tag = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.08, 0.05, 0.01)), canvas);
      tag.position.set(vx + 0.05, 0.16, 0.04);
      vials.add(v, tag);
    }

    const folio2 = makePropGroup('prop:open-archival-folio-2', 3.8, 0.0, 5.4, -0.6);
    const fl2 = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.56, 0.05, 0.42)), canvas);
    fl2.position.y = 0.025;
    folio2.add(fl2);

    const weights2 = makePropGroup('prop:balance-weight-set-2', -3.8, 0.0, 19.0, 0.5);
    const w2 = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.09, 0.1, 0.2, 8)), brass);
    w2.position.y = 0.1;
    weights2.add(w2);

    root.add(folio, inkwell, weights, vials, folio2, weights2);
  } else if (setting === 'W10') {
    // Camp supplies on Launch Plateau & Valley Camp without touching Dexter
    const bedroll = makePropGroup('prop:canvas-bedroll-pack', -4.8, 12.0, 33.0, 0.35);
    const roll = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.18, 0.18, 0.72, 8)), canvas);
    roll.rotation.z = Math.PI / 2;
    roll.position.y = 0.18;
    const pack = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.36, 0.42, 0.26)), mat(0x586b4c, 0.88));
    pack.position.set(0, 0.21, 0.34);
    bedroll.add(roll, pack);

    const campfire = makePropGroup('prop:campfire-ring-kettle', 5.2, 0.0, 4.0, 0);
    const stoneMat = mat(0x596266, 0.94);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const st = new THREE.Mesh(scope.track(new THREE.DodecahedronGeometry(0.16, 0)), stoneMat);
      st.position.set(Math.cos(a) * 0.42, 0.08, Math.sin(a) * 0.42);
      campfire.add(st);
    }
    const kettle = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.12, 0.15, 0.2, 8)), steel);
    kettle.position.y = 0.12;
    campfire.add(kettle);

    const firewood = makePropGroup('prop:stacked-firewood-canteen', 6.1, 0.0, 5.1, 0.4);
    for (const fy of [0.06, 0.17]) {
      const fw = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.06, 0.07, 0.54, 6)), wood);
      fw.rotation.z = Math.PI / 2;
      fw.position.y = fy;
      firewood.add(fw);
    }
    const canteen = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.1, 0.1, 0.08, 8)), brass);
    canteen.rotation.x = Math.PI / 2;
    canteen.position.set(0.32, 0.1, 0.15);
    firewood.add(canteen);

    const cairn = makePropGroup('prop:trail-cairn-cup', -4.2, 12.0, 31.4, -0.3);
    for (let i = 0; i < 3; i++) {
      const cs = new THREE.Mesh(scope.track(new THREE.DodecahedronGeometry(0.22 - i * 0.05, 0)), stoneMat);
      cs.position.y = 0.14 + i * 0.22;
      cairn.add(cs);
    }

    const bedroll2 = makePropGroup('prop:canvas-bedroll-valley', 4.4, 0.0, 2.8, -0.5);
    const r2 = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.16, 0.16, 0.64, 8)), canvas);
    r2.rotation.z = Math.PI / 2;
    r2.position.y = 0.16;
    bedroll2.add(r2);

    const firewood2 = makePropGroup('prop:stacked-firewood-plateau', -5.4, 12.0, 34.4, 0.8);
    const fw2 = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.07, 0.08, 0.5, 6)), wood);
    fw2.rotation.z = Math.PI / 2;
    fw2.position.y = 0.07;
    firewood2.add(fw2);

    root.add(bedroll, campfire, firewood, cairn, bedroll2, firewood2);
  } else if (setting === 'L01') {
    // Keeper supplies on Arrival Island & Watch Island, clear of the beacon return anchor
    const lamp = makePropGroup('prop:keeper-brass-lamp', -4.2, 0.0, 23.0, 0.2);
    const lBase = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.14, 0.18, 0.14, 8)), brass);
    lBase.position.y = 0.07;
    const lGlass = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.1, 0.1, 0.22, 8)), mat(0xffe9a6, 0.25, 0, 0xffbd55, 0.95));
    lGlass.position.y = 0.25;
    lamp.add(lBase, lGlass);

    const lensCrate = makePropGroup('prop:slatted-lens-crate', -3.6, 0.0, 21.4, -0.35);
    const lcBox = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.76, 0.64, 0.62)), wood);
    lcBox.position.y = 0.32;
    const lcSlat = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.78, 0.1, 0.64)), darkWood);
    lcSlat.position.y = 0.48;
    lensCrate.add(lcBox, lcSlat);

    const kit = makePropGroup('prop:polishing-cleaner-kit', 2.8, 0.0, 1.0, 0.4);
    const bottle = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.06, 0.08, 0.22, 8)), glass);
    bottle.position.y = 0.11;
    const cloth = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.28, 0.04, 0.24)), canvas);
    cloth.position.set(0.22, 0.02, 0.06);
    kit.add(bottle, cloth);

    const hawser = makePropGroup('prop:coiled-mooring-hawser', 3.4, 0.0, -0.5, 0);
    for (let i = 0; i < 2; i++) {
      const h = new THREE.Mesh(scope.track(new THREE.TorusGeometry(0.32 - i * 0.05, 0.06, 7, 14)), canvas);
      h.rotation.x = Math.PI / 2;
      h.position.y = 0.06 + i * 0.1;
      hawser.add(h);
    }

    const lamp2 = makePropGroup('prop:keeper-brass-lamp-watch', 2.2, 0.0, 2.4, -0.5);
    const l2 = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.12, 0.15, 0.24, 8)), brass);
    l2.position.y = 0.12;
    lamp2.add(l2);

    const crate2 = makePropGroup('prop:slatted-lens-crate-watch', -4.8, 0.0, 24.4, 0.6);
    const c2 = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.62, 0.5, 0.5)), wood);
    c2.position.y = 0.25;
    crate2.add(c2);

    root.add(lamp, lensCrate, kit, hawser, lamp2, crate2);
  }

  disableRaycast(root);
  return root;
}
