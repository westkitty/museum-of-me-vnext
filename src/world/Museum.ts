import * as THREE from 'three';
import { applyArchitecturalFinish } from '../render/ArchitecturalShading';
import { architecturalStoneFinish } from './SurfaceFinish';
import { softenBeam } from '../render/SoftLight';
import { buildCinemaArchitecture, buildCinemaArchitectureSteps, type CinemaArchitecture } from './Cinema';
import { runStepsCooperatively, runStepsSync, type BuildSteps } from '../util/buildSteps';
import { CINEMA_FACE, CINEMA_THRESHOLD_HEIGHT, CINEMA_THRESHOLD_WIDTH } from './cinemaLayout';
import { CINEMA_PROGRAMME, formatDuration } from '../cinema/programme';
import { GeometryKit } from './GeometryKit';
import { PaletteSet } from './palette';
import { CollisionWorld } from './CollisionWorld';
import { Detailing } from './Detailing';
import { GalleryPlinthKit } from './GalleryPlinth';
import { bayOpeningSpan } from './installationPlacement';
import { NO_MERGE, mergeStatic, mergeStaticCooperatively, type MergeReport } from './MergeStatic';
import type { ResourceScope } from '../assets/ResourceScope';
import { canRenderText, createFallbackTexture, createTextTexture } from '../assets/TextTexture';
import {
  ROTUNDA_APOTHEM, ROTUNDA_WALL, LEVEL_1_Y, BALCONY_INNER_APOTHEM,
  DOME_SPRING_Y, DOME_APEX_Y, GROUND_Y,
  OCTAGON_FACES, faceDirection, rightOf, place, add, stairArcPoint,
  WINGS, HALL_SIDE_WALL_THICKNESS, type WingSpec, type OctagonFace, type Vec3, type ZoneId,
  SOUTH, VESTIBULE_FROM, VESTIBULE_TO, PLAZA_DEPTH, PLAZA_HALF_WIDTH,
  ATRIUM_FRONT_Z, ATRIUM_HALF_WIDTH, ATRIUM_HEIGHT, ATRIUM_INNER_OPENING_WIDTH, ATRIUM_INNER_OPENING_HEIGHT,
  PORTAL_WIDTH, PORTAL_HEIGHT,
  SANCTUARY_DIR, SANCTUARY_RAMP_FROM, SANCTUARY_RAMP_TO, SANCTUARY_FLOOR_Y,
  SANCTUARY_RAMP_HALF_WIDTH, SANCTUARY_RADIUS, SANCTUARY_HEIGHT, SANCTUARY_CENTER,
  STAIRS, isOverStairOpening, stairOpeningOutline, STAIR_OPENING_FROM_T, STAIR_OPENING_MARGIN, PLACEMENTS, FLIGHT_PAD_CENTER, FLIGHT_PAD_RADIUS, PLINTH_RADIUS, PLINTH_HEIGHT, PLINTH_TOP_Y,
  PLINTH_FLOOR_HALF,
} from './layout';

/** Circumradius of the octagon whose apothem is `a`. */
const circum = (a: number) => a / Math.cos(Math.PI / 8);
/** Side length of the octagon whose apothem is `a`. */
const side = (a: number) => 2 * a * Math.tan(Math.PI / 8);

/** The two endpoints of an octagon face, at the given apothem. */
function faceEnds(face: OctagonFace, apothem: number): [Vec3, Vec3] {
  const d = faceDirection(face);
  const r = rightOf(d);
  const half = side(apothem) / 2;
  const mid = place(d, apothem);
  return [
    [mid[0] - r[0] * half, 0, mid[2] - r[2] * half],
    [mid[0] + r[0] * half, 0, mid[2] + r[2] * half],
  ];
}

export interface MuseumBuildResult {
  readonly root: THREE.Group;
  /** What the static-geometry merge saved, for diagnostics. */
  readonly merge: MergeReport;
  readonly collision: CollisionWorld;
  /** One group per exhibit bay: where exhibit modules mount their contents. */
  readonly exhibitMounts: ReadonlyMap<string, THREE.Group>;
  /** Streaming groups, keyed by zone, for Layer-2 detail. */
  readonly zoneGroups: ReadonlyMap<string, THREE.Group>;
}

import { recordMuseumBuild, getMuseumBuildCount, resetMuseumBuildCount } from './museumBuildTracker';
import { WORLDSVAULT_SPEC, entryCutContains, entryCutOutline } from './worldsvault/routeSpec';

/** Construction options. Every field defaults to the ordinary museum. */
export interface MuseumOptions {
  /**
   * Development opt-in WorldsVault graybox: opens the Rotunda's NE ground face
   * and withholds ground/floor support (and the visible ground plane) along
   * the descent so the ramp is the only thing to stand on there. Default off:
   * the building, its colliders and its dressing are then exactly as before.
   */
  readonly worldsVaultEntry?: boolean;
}
export { getMuseumBuildCount, resetMuseumBuildCount };

/**
 * Builds the entire museum: exterior, plaza, entrance, Rotunda, all six wings,
 * mezzanine, stairs, the Dexter Sanctuary, and all 35 exhibit volumes.
 *
 * Phase 2 builds this as a deliberately plain graybox. Phase 6 replaces the
 * materials and adds architectural detail without moving a single wall, because
 * every dimension comes from `layout.ts`.
 */
/** A material the atrium light-up can take from dark (0) to its authored look (1). */
interface Dimmable { set(level: number): void }

function dimmable(material: THREE.Material): Dimmable {
  const m = material as THREE.MeshStandardMaterial & THREE.MeshBasicMaterial & THREE.PointsMaterial;
  const baseColor = m.color ? m.color.clone() : null;
  const baseEmissive = 'emissiveIntensity' in m ? m.emissiveIntensity : 0;
  const baseOpacity = m.opacity;
  return {
    set(level) {
      // Glass, light and water fade in; solid surfaces brighten from near-black.
      if (m.transparent) { m.opacity = baseOpacity * level; return; }
      if (baseColor) m.color.copy(baseColor).multiplyScalar(0.06 + 0.94 * level);
      if ('emissiveIntensity' in m) m.emissiveIntensity = baseEmissive * level;
    },
  };
}

/** Height of the atrium hologram: mid-room, above the inner portal so it reads against dark blue. */
const HOLOGRAM_Y = 10.5;

export class Museum {
  readonly root = new THREE.Group();
  readonly collision = new CollisionWorld();
  readonly exhibitMounts = new Map<string, THREE.Group>();
  readonly zoneGroups = new Map<string, THREE.Group>();
  /** Render-side visibility only: never changes collision or interaction state. */
  readonly visibleWingIds = new Set<string>();

  private readonly kit: GeometryKit;
  private readonly pal: PaletteSet;
  private readonly plinthKit: GalleryPlinthKit;
  readonly buildStageMs: Record<string, number> = {};
  /** The Museum Cinema's architecture (screen, seats, house lights); runtime lives in src/cinema/. */
  cinema: CinemaArchitecture | null = null;

  private readonly worldsVaultEntry: boolean;

  constructor(private readonly scope: ResourceScope, options: MuseumOptions = {}) {
    this.worldsVaultEntry = options.worldsVaultEntry === true;
    this.root.name = 'museum-building';
    this.pal = new PaletteSet(scope);
    this.plinthKit = new GalleryPlinthKit(scope);
    this.kit = new GeometryKit(scope, this.collision, this.root);
  }

  build(): MuseumBuildResult {
    recordMuseumBuild();
    this.measureBuildStep('exterior', () => this.buildExterior());
    this.measureBuildStep('rotunda', () => this.buildRotunda());
    this.measureBuildStep('balcony', () => this.buildBalcony());
    this.measureBuildStep('stairs', () => this.buildStairs());
    this.measureBuildStep('wings', () => { for (const w of WINGS) this.buildWing(w); });
    this.measureBuildStep('entrance', () => this.buildEntrance());
    this.measureBuildStep('sanctuary', () => this.buildSanctuary());
    this.measureBuildStep('cinema', () => this.buildCinema());

    // Production dressing on geometry that is already proven traversable.
    // Nothing here moves a wall, so every traversal test stays valid.
    this.measureBuildStep('detailing', () => this.detailing().applyAll(this.zoneGroups));

    // Collapse the static architecture into one mesh per material. Collision
    // was already recorded during construction, so this changes only how the
    // building is drawn, never where its walls are.
    const merge = this.measureBuildStep('static-merge', () =>
      mergeStatic(this.root, this.scope, { preserveTopLevel: true, cellSize: 192 }));

    return {
      root: this.root,
      collision: this.collision,
      exhibitMounts: this.exhibitMounts,
      zoneGroups: this.zoneGroups,
      merge,
    };
  }

  /** Lazy interior path: spread independent architecture regions across event-loop turns. */
  async buildCooperatively(yieldControl: () => Promise<void>): Promise<MuseumBuildResult> {
    recordMuseumBuild();
    const step = async (name: string, build: () => void): Promise<void> => {
      this.measureBuildStep(name, build);
      await yieldControl();
    };
    // A routine split at safe boundaries (BuildSteps) yields inside itself;
    // its stage time is CPU only, excluding the frames handed back.
    const stepped = async (name: string, steps: BuildSteps): Promise<void> => {
      await runStepsCooperatively(steps, yieldControl, (ms) => { this.buildStageMs[name] = ms; });
      await yieldControl();
    };
    await step('exterior', () => this.buildExterior());
    await stepped('rotunda', this.buildRotundaSteps());
    await step('balcony', () => this.buildBalcony());
    await step('stairs', () => this.buildStairs());
    // One step per wing: building all of them at once overran the slice budget.
    for (const wing of WINGS) await step(`wing:${wing.id}`, () => this.buildWing(wing));
    this.buildStageMs.wings = WINGS.reduce((total, wing) => total + (this.buildStageMs[`wing:${wing.id}`] ?? 0), 0);
    await stepped('entrance', this.buildEntranceSteps());
    await step('sanctuary', () => this.buildSanctuary());
    await stepped('cinema', this.buildCinemaSteps());

    const detailing = this.detailing();
    const detailZones = ['rotunda', 'balcony', ...WINGS.map((wing) => wing.id), 'entrance-detail', 'sanctuary'];
    for (const zone of detailZones) {
      const name = `detailing:${zone}`;
      await stepped(name, detailing.applyZoneSteps(zone, this.zoneGroups));
    }
    this.buildStageMs.detailing = detailZones.reduce(
      (total, zone) => total + (this.buildStageMs[`detailing:${zone}`] ?? 0), 0,
    );

    const mergeTotals = { before: 0, after: 0, merged: 0 };
    let mergeCpuMs = 0;
    for (const child of [...this.root.children]) {
      const mergeStarted = performance.now();
      const report = await mergeStaticCooperatively(this.root, this.scope, {
        preserveTopLevel: true, cellSize: 192, onlyTopLevel: child,
      }, yieldControl);
      mergeCpuMs += performance.now() - mergeStarted;
      mergeTotals.before += report.before;
      mergeTotals.after += report.after;
      mergeTotals.merged += report.merged;
      await yieldControl();
    }
    this.buildStageMs['static-merge'] = mergeCpuMs;
    const merge: MergeReport = mergeTotals;

    return {
      root: this.root,
      collision: this.collision,
      exhibitMounts: this.exhibitMounts,
      zoneGroups: this.zoneGroups,
      merge,
    };
  }

  private measureBuildStep<T>(name: string, build: () => T): T {
    const started = performance.now();
    try {
      return build();
    } finally {
      this.buildStageMs[name] = performance.now() - started;
    }
  }

  /**
   * Architectural zones are separate rendering roots after spatial merging.
   * Deep inside one wing, solid corridor bends occlude distant wings. Keep all
   * wing roots visible at the Rotunda, balcony and arrival where open sight
   * lines matter; never touch collision or interactable source state.
   */
  updateVisibility(
    zone: ZoneId,
    eyeX: number,
    eyeZ: number,
    enabled = true,
    yaw?: number,
    fovDegrees = 75,
  ): boolean {
    // Keep sightlines through opposite axial halls. Culling applies to static
    // wing artwork only, not visitor states, controls, collisions or wayfinding.
    const deep = Math.hypot(eyeX, eyeZ) > 48;
    const cull = enabled && (zone === 'plaza' || (deep && (
      zone === 'north' || zone === 'east' || zone === 'south'
      || zone === 'west' || zone === 'media' || zone === 'infra'
      || zone === 'sanctuary' || zone === 'worldsvault'
    )));
    const opposite: Partial<Record<ZoneId, ZoneId>> = {
      north: 'south', south: 'north', east: 'west', west: 'east',
    };
    const upper = zone === 'media' || zone === 'infra';
    const canPortalCull = enabled && zone === 'rotunda' && Number.isFinite(yaw);
    const facingX = canPortalCull ? Math.sin(yaw!) : 0;
    const facingZ = canPortalCull ? -Math.cos(yaw!) : -1;
    this.visibleWingIds.clear();
    let anyPortalHidden = false;

    for (const wing of WINGS) {
      const group = this.zoneGroups.get(wing.id);
      if (!group) continue;
      let visible = !cull || wing.id === zone || wing.id === opposite[zone]
        || (zone === 'plaza' && (wing.id === 'south' || wing.id === 'north'))
        || (upper && wing.level === 1)
        || (!upper && zone !== 'sanctuary' && zone !== 'plaza' && zone !== 'worldsvault' && wing.level === 1);

      if (visible && canPortalCull) {
        // A gallery cannot appear through the rotunda wall when its actual
        // doorway is beyond the camera's horizontal field of view. Expand
        // that field by the doorway's real angular half-width plus margin,
        // so even wide-FOV visitors never see an opening pop out of existence.
        const dir = faceDirection(wing.face);
        const portalX = dir[0] * 20 - eyeX;
        const portalZ = dir[2] * 20 - eyeZ;
        const distance = Math.max(1, Math.hypot(portalX, portalZ));
        const portalHalfAngle = Math.atan2(wing.archWidth / 2 + 3, distance);
        const visibleHalfAngle = Math.min(
          Math.PI, fovDegrees * Math.PI / 360 + portalHalfAngle + 0.2,
        );
        const dot = (portalX * facingX + portalZ * facingZ) / distance;
        if (dot < Math.cos(visibleHalfAngle)) {
          visible = false;
          anyPortalHidden = true;
        }
      }
      group.visible = visible;
      if (visible) this.visibleWingIds.add(wing.id);
    }
    // The cinema is seen only from its own rooms, the balcony and the Rotunda
    // floor (its marquee faces the atrium); elsewhere it draws nothing.
    const cinema = this.zoneGroups.get('cinema');
    if (cinema) {
      cinema.visible = !enabled || zone === 'cinema' || zone === 'balcony' || zone === 'rotunda';
    }
    // The Rotunda and Sanctuary roots themselves are always present; only
    // portal-connected wing render roots can be culled.
    return cull || anyPortalHidden;
  }

  private buildCinema(): void {
    const group = this.zoneGroup('cinema');
    this.cinema = buildCinemaArchitecture(this.scope, this.collision, group, this.cinemaProgrammeLines());
  }

  private *buildCinemaSteps(): BuildSteps {
    const group = this.zoneGroup('cinema');
    this.cinema = yield* buildCinemaArchitectureSteps(this.scope, this.collision, group, this.cinemaProgrammeLines());
  }

  private cinemaProgrammeLines(): string[] {
    return CINEMA_PROGRAMME.films.map((film) => `${film.title} · ${film.kind === 'local' ? formatDuration(film.media.durationSeconds) : 'YouTube, online'}`);
  }

  private detailing(): Detailing {
    return new Detailing(this.scope, this.pal,
      new Set(this.worldsVaultEntry ? [WORLDSVAULT_SPEC.entry.face] : []));
  }

  /** Floor rect, withholding support over the WorldsVault entry cut when opted in. */
  private addSiteFloor(minX: number, maxX: number, minZ: number, maxZ: number, y: number): void {
    if (this.worldsVaultEntry) {
      this.collision.addMaskedFloor(minX, maxX, minZ, maxZ, y, (x, z) => !entryCutContains(x, z));
    } else {
      this.collision.addFloor(minX, maxX, minZ, maxZ, y);
    }
  }

  private zoneGroup(id: string): THREE.Group {
    let g = this.zoneGroups.get(id);
    if (!g) {
      g = new THREE.Group();
      g.name = `zone:${id}`;
      this.root.add(g);
      this.zoneGroups.set(id, g);
    }
    return g;
  }

  // ── Exterior and arrival ─────────────────────────────────────────────────

  /**
   * Exterior ground collision, with the Dexter Sanctuary's ramp trench left as
   * a genuine open cut.
   *
   * The ground plane sits at GROUND_Y - 0.5 and `supportHeight` stands the
   * visitor on the HIGHEST surface at or below their step-up. A single ground
   * rect across the whole site therefore sat on top of the descending sanctuary
   * ramp: the visitor walked over the trench at -0.5 and the Sanctuary could
   * not be reached on foot at all. The ground mesh is unchanged — a one-sided
   * plane is invisible from inside the chamber below it — but the collider now
   * omits the trench, so the ramp is the only thing to stand on there.
   */
  private addExteriorGroundCollision(): void {
    this.addFloorClearOfSanctuaryRamp(-300, 300, -300, 300, GROUND_Y - 0.5);
  }

  /**
   * Add a floor rect that stops short of the sanctuary ramp trench, so nothing
   * roofs the descent. Used for both the exterior ground and the rotunda slab,
   * whose generous square otherwise overhung the ramp mouth.
   */
  private addFloorClearOfSanctuaryRamp(
    rectMinX: number, rectMaxX: number, rectMinZ: number, rectMaxZ: number, y: number,
  ): void {
    const d = SANCTUARY_DIR;
    const r = rightOf(d);
    // Conservative trench envelope in (along, lateral) ramp coordinates.
    // The cut begins exactly where the ramp begins. Starting it any earlier
    // would punch a hole in the rotunda floor before there is a ramp to land on.
    const alongMin = SANCTUARY_RAMP_FROM;
    const alongMax = SANCTUARY_RAMP_TO + 2;
    const latMax = SANCTUARY_RAMP_HALF_WIDTH + 1.2;

    // World-space bounds of that envelope, so the cut-out stays local.
    let minX = Infinity; let maxX = -Infinity; let minZ = Infinity; let maxZ = -Infinity;
    for (const a of [alongMin, alongMax]) {
      for (const l of [-latMax, latMax]) {
        const x = d[0] * a + r[0] * l;
        const z = d[2] * a + r[2] * l;
        minX = Math.min(minX, x); maxX = Math.max(maxX, x);
        minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z);
      }
    }
    minX = Math.floor(minX) - 1; maxX = Math.ceil(maxX) + 1;
    minZ = Math.floor(minZ) - 1; maxZ = Math.ceil(maxZ) + 1;

    // Clamp the cut-out to the rect being added.
    minX = Math.max(minX, rectMinX); maxX = Math.min(maxX, rectMaxX);
    minZ = Math.max(minZ, rectMinZ); maxZ = Math.min(maxZ, rectMaxZ);
    if (minX >= maxX || minZ >= maxZ) {
      this.addSiteFloor(rectMinX, rectMaxX, rectMinZ, rectMaxZ, y);
      return;
    }

    // Everything outside the cut-out's bounding box, in four slabs.
    if (rectMinX < minX) this.addSiteFloor(rectMinX, minX, rectMinZ, rectMaxZ, y);
    if (maxX < rectMaxX) this.addSiteFloor(maxX, rectMaxX, rectMinZ, rectMaxZ, y);
    if (rectMinZ < minZ) this.addSiteFloor(minX, maxX, rectMinZ, minZ, y);
    if (maxZ < rectMaxZ) this.addSiteFloor(minX, maxX, maxZ, rectMaxZ, y);

    // Inside the box, tile the ground and drop only the tiles the trench
    // actually crosses. The chamber itself keeps its ground cover: it is
    // underground, and from the sanctuary floor the plane is already above the
    // visitor's step-up so it can never lift them.
    const step = 2;
    const inv = 1 / (d[0] * r[2] - d[2] * r[0]);
    for (let x = minX; x < maxX; x += step) {
      for (let z = minZ; z < maxZ; z += step) {
        const x1 = Math.min(x + step, maxX);
        const z1 = Math.min(z + step, maxZ);
        let aMin = Infinity; let aMax = -Infinity; let lMin = Infinity; let lMax = -Infinity;
        for (const cx of [x, x1]) {
          for (const cz of [z, z1]) {
            // Invert [d r] to recover (along, lateral) for this corner.
            const a = (cx * r[2] - cz * r[0]) * inv;
            const l = (cz * d[0] - cx * d[2]) * inv;
            aMin = Math.min(aMin, a); aMax = Math.max(aMax, a);
            lMin = Math.min(lMin, l); lMax = Math.max(lMax, l);
          }
        }
        // Remove only tiles that begin at or beyond the ramp start, so the
        // cut can never open a hole in the floor before there is a ramp to
        // land on. Laterally the test stays conservative, which clears the
        // full width of the corridor.
        const crossesTrench = aMin >= alongMin && aMin <= alongMax
          && lMax >= -latMax && lMin <= latMax;
        if (crossesTrench) continue;
        this.addSiteFloor(x, x1, z, z1, y);
      }
    }
  }

  private buildExterior(): void {
    const p = this.pal.get('plaza');
    const dir = faceDirection('s');

    // Ground plane wide enough that the building reads as sited, not floating.
    // This belongs to the separately visible INTERIOR world; it cannot be the
    // source of outside island/water seams while ExteriorWorld is active.
    // The Sanctuary ramp descends through it: its trench is cut out of the
    // visible plane as it already is out of the collision. Seen from the upper
    // ramp (eye above y = -0.5) the uncut plane lay across the descent at eye
    // height and hid the ramp (2026-11-21 walkthrough).
    const outline = new THREE.Shape([
      new THREE.Vector2(-300, -300), new THREE.Vector2(300, -300),
      new THREE.Vector2(300, 300), new THREE.Vector2(-300, 300),
    ]);
    const sd = SANCTUARY_DIR;
    const sr: Vec3 = [-sd[2], 0, sd[0]];
    const trenchHalf = SANCTUARY_RAMP_HALF_WIDTH + 0.4;
    const corner = (along: number, side: number) => {
      const wx = sd[0] * along + sr[0] * side * trenchHalf;
      const wz = sd[2] * along + sr[2] * side * trenchHalf;
      return new THREE.Vector2(wx, -wz); // the plane is laid flat by rotation.x = -π/2
    };
    outline.holes.push(new THREE.Path([
      corner(SANCTUARY_RAMP_FROM - 1, -1), corner(SANCTUARY_RAMP_TO, -1),
      corner(SANCTUARY_RAMP_TO, 1), corner(SANCTUARY_RAMP_FROM - 1, 1),
    ]));
    if (this.worldsVaultEntry) {
      // The WorldsVault descent crosses this plane exactly as the Sanctuary
      // ramp does: open it along the same entry cut that withholds support.
      outline.holes.push(new THREE.Path(entryCutOutline().map(([x, z]) => new THREE.Vector2(x, -z))));
    }
    const groundGeo = this.scope.track(new THREE.ShapeGeometry(outline));
    // Same 0–1 texture mapping across the 600 m square as the former plane.
    const uv = groundGeo.getAttribute('uv') as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) + 300) / 600, (uv.getY(i) + 300) / 600);
    const ground = new THREE.Mesh(groundGeo, p.floor);
    ground.name = 'interior-site-ground';
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = GROUND_Y - 0.5;
    ground.receiveShadow = true;
    this.root.add(ground);
    this.addExteriorGroundCollision();

    // Arrival plaza: a raised terrace in front of the atrium's front door.
    const plazaNear = ATRIUM_FRONT_Z;
    const plazaFar = ATRIUM_FRONT_Z + PLAZA_DEPTH;
    const nearZ = place(dir, plazaNear)[2];
    const farZ = place(dir, plazaFar)[2];
    this.kit.slab(-PLAZA_HALF_WIDTH, PLAZA_HALF_WIDTH, Math.min(nearZ, farZ), Math.max(nearZ, farZ), GROUND_Y, 0.5, p.floor);

    // Steps down from the plaza to the ground, so the entry has a real threshold.
    this.kit.stair(
      [0, 0, Math.max(nearZ, farZ)],
      [0, 0, Math.max(nearZ, farZ) + 6],
      GROUND_Y, GROUND_Y - 0.5, 12, 4, p.trim,
    );

    // Low parapets flanking the plaza — never fully enclosing it.
    for (const s of [-1, 1]) {
      this.kit.box(
        [s * PLAZA_HALF_WIDTH, GROUND_Y + 0.6, (Math.min(nearZ, farZ) + Math.max(nearZ, farZ)) / 2],
        [0.6, 0.6, PLAZA_DEPTH / 2],
        p.trim,
      );
    }
  }

  // ── Rotunda ──────────────────────────────────────────────────────────────

  private buildRotunda(): void {
    runStepsSync(this.buildRotundaSteps());
  }

  private *buildRotundaSteps(): BuildSteps {
    const g = this.zoneGroup('rotunda');
    const p = this.pal.get('rotunda');
    const kit = new GeometryKit(this.scope, this.collision, g);

    // Octagonal floor.
    const floorShape = octagonShape(circum(ROTUNDA_APOTHEM));
    const floorGeo = this.scope.track(new THREE.ExtrudeGeometry(floorShape, { depth: 0.6, bevelEnabled: false }));
    const floor = new THREE.Mesh(floorGeo, p.floor);
    floor.rotation.x = Math.PI / 2;
    floor.position.y = GROUND_Y;
    floor.receiveShadow = true;
    g.add(floor);
    // The rotunda slab is deliberately generous, which used to leave it
    // overhanging the sanctuary ramp mouth and standing the visitor at y=0 over
    // a ramp already 1.5 m below them. It now stops at the trench.
    this.addFloorClearOfSanctuaryRamp(
      -ROTUNDA_APOTHEM - 2, ROTUNDA_APOTHEM + 2, -ROTUNDA_APOTHEM - 2, ROTUNDA_APOTHEM + 2, GROUND_Y,
    );

    // Eight wall faces. Wings open on N/E/S/W; the Sanctuary threshold on NW.
    const wingFaces = new Map(WINGS.filter((w) => w.level === 0).map((w) => [w.face, w]));
    for (const face of OCTAGON_FACES) {
      const [a, b] = faceEnds(face, ROTUNDA_APOTHEM);
      const wing = wingFaces.get(face);
      if (wing) {
        kit.wallWithOpening(a, b, GROUND_Y, LEVEL_1_Y, ROTUNDA_WALL, wing.archWidth, wing.archHeight, p.wall);
      } else if (face === 'nw') {
        kit.wallWithOpening(a, b, GROUND_Y, LEVEL_1_Y, ROTUNDA_WALL, 5, 4.6, p.wall);
      } else if (this.worldsVaultEntry && face === WORLDSVAULT_SPEC.entry.face) {
        // Opt-in WorldsVault graybox: the one NE ground-floor entrance.
        kit.wallWithOpening(a, b, GROUND_Y, LEVEL_1_Y, ROTUNDA_WALL,
          WORLDSVAULT_SPEC.entry.doorWidth, WORLDSVAULT_SPEC.entry.doorHeight, p.wall);
      } else {
        kit.wall(a, b, GROUND_Y, LEVEL_1_Y, ROTUNDA_WALL, p.wall);
      }
      // Pier at each corner, giving the octagon a readable structure.
      kit.prop(add(a, [0, LEVEL_1_Y / 2, 0]), [1, LEVEL_1_Y / 2, 1], p.trim);
    }

    yield;
    // Drum above the balcony: solid on the wing faces, glazed clerestory elsewhere.
    const drumTop = DOME_SPRING_Y;
    const mezzFaces = new Set(WINGS.filter((w) => w.level === 1).map((w) => w.face));
    for (const face of OCTAGON_FACES) {
      const [a, b] = faceEnds(face, ROTUNDA_APOTHEM);
      const wing = WINGS.find((w) => w.level === 1 && w.face === face);
      if (wing) {
        kit.wallWithOpening(a, b, LEVEL_1_Y, drumTop - LEVEL_1_Y, ROTUNDA_WALL, wing.archWidth, wing.archHeight, p.wall);
      } else if (face === CINEMA_FACE) {
        // The Museum Cinema's threshold (src/world/Cinema.ts builds the room beyond).
        kit.wallWithOpening(a, b, LEVEL_1_Y, drumTop - LEVEL_1_Y, ROTUNDA_WALL, CINEMA_THRESHOLD_WIDTH, CINEMA_THRESHOLD_HEIGHT, p.wall);
      } else {
        // Solid below, clerestory glazing above — light without an opening.
        kit.wall(a, b, LEVEL_1_Y, 3.2, ROTUNDA_WALL, p.wall);
        const glassMid = add([(a[0] + b[0]) / 2, 0, (a[2] + b[2]) / 2], [0, LEVEL_1_Y + 3.2 + (drumTop - LEVEL_1_Y - 3.2) / 2, 0]);
        const glassPane = new THREE.Mesh(
          this.scope.track(new THREE.BoxGeometry(side(ROTUNDA_APOTHEM) * 0.82, drumTop - LEVEL_1_Y - 3.2, 0.2)),
          this.pal.glass(),
        );
        glassPane.position.set(glassMid[0], glassMid[1], glassMid[2]);
        const d = faceDirection(face);
        glassPane.rotation.y = Math.atan2(d[0], d[2]) + Math.PI;
        g.add(glassPane);
        kit.wallCollision(a, b, LEVEL_1_Y + 3.2, drumTop - LEVEL_1_Y - 3.2, ROTUNDA_WALL);
      }
      if (!mezzFaces.has(face)) continue;
    }

    yield;
    // A true spherical cap with its rim at the drum spring line and its
    // crown at the specified apex. The previous cap used a full sphere's
    // radius plus a Y scale, leaving its rim suspended above the drum.
    const domeRadius = circum(ROTUNDA_APOTHEM);
    const rise = DOME_APEX_Y - DOME_SPRING_Y;
    const sphereRadius = (domeRadius * domeRadius + rise * rise) / (2 * rise);
    const sphereCenterY = DOME_APEX_Y - sphereRadius;
    const rimAngle = Math.acos((sphereRadius - rise) / sphereRadius);
    const domeGeo = this.scope.track(new THREE.SphereGeometry(
      sphereRadius, 48, 20, 0, Math.PI * 2, 0, rimAngle,
    ));
    const dome = new THREE.Mesh(domeGeo, this.pal.glass());
    dome.position.y = sphereCenterY;
    g.add(dome);

    yield;
    // The glass is a ceiling for a flying visitor (the flight contract stops
    // the climb at ceilings). It had no collider, so flight passed through
    // the dome with the camera inside it and out of the museum (2026-11-21
    // walkthrough). Thin tiles on a 2 m grid sit just inside the glass, each
    // at the dome's lowest height over its square; walkers never reach them.
    const TILE = 2;
    const insideGlass = 0.45;
    for (let x = -domeRadius; x < domeRadius; x += TILE) {
      for (let z = -domeRadius; z < domeRadius; z += TILE) {
        const nearest = Math.hypot(Math.max(0, Math.abs(x + TILE / 2) - TILE / 2), Math.max(0, Math.abs(z + TILE / 2) - TILE / 2));
        if (nearest >= domeRadius) continue;
        const farthest = Math.min(domeRadius, Math.hypot(Math.max(Math.abs(x), Math.abs(x + TILE)), Math.max(Math.abs(z), Math.abs(z + TILE))));
        const y = sphereCenterY + Math.sqrt(sphereRadius * sphereRadius - farthest * farthest) - insideGlass;
        this.collision.addBox([x + TILE / 2, y + 0.1, z + TILE / 2], [TILE / 2, 0.1, TILE / 2]);
      }
    }

    yield;
    // Eight meridian ribs follow the same cap, from one spring-line point
    // over the apex to the opposite point. No second, incompatible dome shape.
    for (let i = 0; i < 8; i++) {
      const azimuth = (i / 8) * Math.PI;
      const points: THREE.Vector3[] = [];
      for (let step = 0; step <= 32; step++) {
        const latitude = -rimAngle + (2 * rimAngle * step) / 32;
        const radial = sphereRadius * Math.sin(latitude);
        points.push(new THREE.Vector3(
          Math.sin(azimuth) * radial,
          sphereCenterY + sphereRadius * Math.cos(latitude),
          Math.cos(azimuth) * radial,
        ));
      }
      const rib = new THREE.Mesh(
        this.scope.track(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 48, 0.16, 6, false)),
        p.trim,
      );
      g.add(rib);
    }

    yield;
    // Central orientation plinth, doubling as the flight pad: a low kerb a
    // visitor steps up onto like any other ledge (height stays under the
    // player's 0.55 m step-up, so it needs no stairs of its own). Stepping
    // onto it launches the visitor and suspends gravity — see
    // `PlayerController.enterFlight`, triggered from App's fixedUpdate.
    const plinth = new THREE.Mesh(
      this.scope.track(new THREE.CylinderGeometry(PLINTH_RADIUS, PLINTH_RADIUS + 0.6, PLINTH_HEIGHT, 32)),
      p.trim,
    );
    plinth.position.set(0, PLINTH_TOP_Y - PLINTH_HEIGHT / 2, 0);
    g.add(plinth);
    // A floor, not a wall: `addBox` would make this impassable regardless of
    // height (see the identical Sanctuary-dais fix above), but a kerb this
    // low should be climbed like any other low ledge. The floor is an
    // inscribed square, not one sized to the full radius -- see
    // `PLINTH_FLOOR_HALF` for why a circumscribed square would float a
    // visitor over open air at the disc's corners.
    this.collision.addFloor(
      -PLINTH_FLOOR_HALF, PLINTH_FLOOR_HALF, -PLINTH_FLOOR_HALF, PLINTH_FLOOR_HALF, PLINTH_TOP_Y,
    );

    const flightPad = new THREE.Mesh(
      this.scope.track(new THREE.CircleGeometry(FLIGHT_PAD_RADIUS - 0.1, 48)),
      p.accent,
    );
    flightPad.rotation.x = -Math.PI / 2;
    flightPad.position.set(FLIGHT_PAD_CENTER[0], PLINTH_TOP_Y + 0.01, FLIGHT_PAD_CENTER[2]);
    g.add(flightPad);
    const flightPadRing = new THREE.Mesh(
      this.scope.track(new THREE.RingGeometry(FLIGHT_PAD_RADIUS - 0.16, FLIGHT_PAD_RADIUS - 0.1, 48)),
      p.trim,
    );
    flightPadRing.rotation.x = -Math.PI / 2;
    flightPadRing.position.set(FLIGHT_PAD_CENTER[0], PLINTH_TOP_Y + 0.011, FLIGHT_PAD_CENTER[2]);
    g.add(flightPadRing);
  }

  private buildBalcony(): void {
    const g = this.zoneGroup('balcony');
    const p = this.pal.get('balcony');
    const kit = new GeometryKit(this.scope, this.collision, g);

    // Octagonal ring floor with the atrium open through the middle.
    const ringShape = octagonShape(circum(ROTUNDA_APOTHEM));
    ringShape.holes.push(octagonPath(circum(BALCONY_INNER_APOTHEM)));
    // The upper well of each grand stair is open: the treads rise through
    // here, so a solid slab would roof the flight (see isOverStairOpening).
    for (const stair of STAIRS) {
      const outline = stairOpeningOutline(stair);
      const well = new THREE.Path();
      outline.forEach(([x, z], index) => (index === 0 ? well.moveTo(x, z) : well.lineTo(x, z)));
      well.closePath();
      ringShape.holes.push(well);
    }
    const ringGeo = this.scope.track(new THREE.ExtrudeGeometry(ringShape, { depth: 0.7, bevelEnabled: false }));
    const ring = new THREE.Mesh(ringGeo, p.floor);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = LEVEL_1_Y;
    ring.receiveShadow = true;
    g.add(ring);

    // Ring collision: one oriented strip per octagon face. Each strip is a
    // straight chord, not a true arc, so extending it a little past its own
    // face's corner overlaps the neighbouring face's strip there. Without the
    // overlap, two adjacent rotated rectangles meet at a single point and
    // leave a thin uncovered sliver right at the turn -- too small to show up
    // as a hole underfoot, but enough to catch a capsule walking the ring and
    // deflect it off its line by half a metre.
    const CORNER_OVERLAP = 0.75;
    for (const face of OCTAGON_FACES) {
      const d = faceDirection(face);
      const r = rightOf(d);
      const half = side(ROTUNDA_APOTHEM) / 2 + CORNER_OVERLAP;
      const mid = (BALCONY_INNER_APOTHEM + ROTUNDA_APOTHEM) / 2;
      const c = place(d, mid);
      const from: Vec3 = [c[0] - r[0] * half, 0, c[2] - r[2] * half];
      const to: Vec3 = [c[0] + r[0] * half, 0, c[2] + r[2] * half];
      kit.orientedFloorCollision(from, to, (ROTUNDA_APOTHEM - BALCONY_INNER_APOTHEM) / 2, LEVEL_1_Y, clearOfStairWell);

      // Balustrade along the atrium edge: the same collision line as before,
      // drawn as a kerb, glass and a brass handrail so the Rotunda below is
      // visible from the balcony.
      const inner = place(d, BALCONY_INNER_APOTHEM);
      const ih = side(BALCONY_INNER_APOTHEM) / 2;
      kit.wallCollision(
        [inner[0] - r[0] * ih, 0, inner[2] - r[2] * ih],
        [inner[0] + r[0] * ih, 0, inner[2] + r[2] * ih],
        LEVEL_1_Y, 1.1, 0.35,
      );
      this.glassBalustrade(kit, inner, r, ih, p);
    }
  }

  private glassBalustrade(
    kit: GeometryKit, at: Vec3, r: Vec3, halfLength: number, p: { readonly trim: THREE.Material },
  ): void {
    const yaw = Math.atan2(-r[2], r[0]);
    kit.prop([at[0], LEVEL_1_Y + 0.07, at[2]], [halfLength, 0.07, 0.175], p.trim, yaw);
    kit.prop([at[0], LEVEL_1_Y + 1.06, at[2]], [halfLength, 0.04, 0.075], p.trim, yaw);
    const pane = kit.prop([at[0], LEVEL_1_Y + 0.58, at[2]], [halfLength, 0.44, 0.012], this.pal.glass(), yaw);
    pane.name = 'balcony-balustrade-glass';
    pane.receiveShadow = false;
    const posts = Math.max(3, Math.round(halfLength * 2 / 1.5));
    for (let i = 0; i <= posts; i++) {
      const s = -halfLength + (i / posts) * halfLength * 2;
      kit.prop([at[0] + r[0] * s, LEVEL_1_Y + 0.58, at[2] + r[2] * s], [0.022, 0.45, 0.022], p.trim, yaw);
    }
  }

  private buildStairs(): void {
    const g = this.zoneGroup('rotunda');
    const p = this.pal.get('rotunda');
    const kit = new GeometryKit(this.scope, this.collision, g);

    for (const s of STAIRS) {
      // Visible treads and collision both derive from the same short arc
      // chords. CollisionWorld has no true helix primitive, so overlapping
      // linear ramp segments approximate the curve without a separate path.
      for (let segment = 0; segment < s.collisionSegments; segment++) {
        const t0 = segment / s.collisionSegments;
        const t1 = (segment + 1) / s.collisionSegments;
        const from = stairArcPoint(s, t0);
        const to = stairArcPoint(s, t1);
        const steps = Math.max(1, Math.round(s.visibleSteps / s.collisionSegments));
        kit.stair(from, to, from[1], to[1], s.halfWidth, steps, p.trim);
      }

      const head = stairArcPoint(s, 1);
      const d = faceDirection(s.face);
      const ascent = Math.sign(s.endAngle - s.startAngle);
      const tangent: Vec3 = [
        -Math.sin(Math.atan2(d[2], d[0]) + s.endAngle) * ascent, 0,
        Math.cos(Math.atan2(d[2], d[0]) + s.endAngle) * ascent,
      ];
      // A short tangential landing continues the flight onto the balcony ring
      // without extending into either neighbouring wing threshold. It starts
      // at the stair head and runs outward only: a landing laid back over the
      // treads would roof the top of the flight at balcony height.
      kit.orientedFloorCollision(head, add(head, tangent, 2.5), s.halfWidth + 0.15, s.toY, clearOfStairWell);

      // Guard rails around the open well: both long sides and the low end.
      // They stand on the balcony slab (baseY = LEVEL_1_Y), so a visitor on
      // the treads below passes underneath; only the head is open.
      const rail = (t: number, radius: number): Vec3 => {
        const a = Math.atan2(d[2], d[0]) + s.startAngle + (s.endAngle - s.startAngle) * t;
        return [Math.cos(a) * radius, s.toY, Math.sin(a) * radius];
      };
      const innerRail = s.radius - s.halfWidth - STAIR_OPENING_MARGIN - 0.06;
      const outerRail = s.radius + s.halfWidth + STAIR_OPENING_MARGIN + 0.06;
      const RAIL_SEGMENTS = 4;
      const RAIL_THICKNESS = 0.22;
      for (let i = 0; i < RAIL_SEGMENTS; i++) {
        const t0 = STAIR_OPENING_FROM_T + (1 - STAIR_OPENING_FROM_T) * (i / RAIL_SEGMENTS);
        const t1 = STAIR_OPENING_FROM_T + (1 - STAIR_OPENING_FROM_T) * ((i + 1) / RAIL_SEGMENTS);
        kit.wall(rail(t0, innerRail), rail(t1, innerRail), s.toY, 1.05, RAIL_THICKNESS, p.trim);
        kit.wall(rail(t0, outerRail), rail(t1, outerRail), s.toY, 1.05, RAIL_THICKNESS, p.trim);
      }
      // The strip between the atrium balustrade and the inner rail is narrower
      // than a visitor, so the low-end rail runs all the way to the balustrade:
      // nobody is squeezed along it and pushed through into the well.
      kit.wall(rail(STAIR_OPENING_FROM_T, BALCONY_INNER_APOTHEM - 0.15), rail(STAIR_OPENING_FROM_T, outerRail), s.toY, 1.05, RAIL_THICKNESS, p.trim);
    }
  }

  // ── Wings ────────────────────────────────────────────────────────────────

  private buildWing(w: WingSpec): void {
    const g = this.zoneGroup(w.id);
    const p = this.pal.get(w.id);
    const kit = new GeometryKit(this.scope, this.collision, g);
    const d = faceDirection(w.face);
    const r = rightOf(d);
    const y = w.floorY;

    // Connector corridor from the rotunda wall to the hall.
    kit.orientedFloor(place(d, w.corridorFrom, 0, y), place(d, w.corridorTo, 0, y), w.corridorHalfWidth, y, 0.5, p.floor);
    for (const s of [-1, 1]) {
      kit.wall(
        place(d, w.corridorFrom, s * w.corridorHalfWidth, y),
        place(d, w.corridorTo, s * w.corridorHalfWidth, y),
        y, w.archHeight, 0.6, p.wall,
      );
    }
    kit.ceiling(
      Math.min(place(d, w.corridorFrom, -w.corridorHalfWidth)[0], place(d, w.corridorTo, w.corridorHalfWidth)[0]),
      Math.max(place(d, w.corridorFrom, -w.corridorHalfWidth)[0], place(d, w.corridorTo, w.corridorHalfWidth)[0]),
      Math.min(place(d, w.corridorFrom, -w.corridorHalfWidth)[2], place(d, w.corridorTo, w.corridorHalfWidth)[2]),
      Math.max(place(d, w.corridorFrom, -w.corridorHalfWidth)[2], place(d, w.corridorTo, w.corridorHalfWidth)[2]),
      y + w.archHeight, 0.4, p.ceiling,
    );

    // Main hall floor and ceiling.
    kit.orientedFloor(place(d, w.hallFrom, 0, y), place(d, w.hallTo, 0, y), w.hallHalfWidth, y, 0.5, p.floor);
    this.orientedCeiling(kit, d, w.hallFrom, w.hallTo, w.hallHalfWidth, y + w.hallHeight, p.ceiling);

    // Hall side walls, opened where a bay sits.
    const bayAlongs = new Map<'left' | 'right', number[]>([['left', []], ['right', []]]);
    const spanAt = new Map<string, { from: number; to: number }>();
    for (const pl of PLACEMENTS) {
      if (pl.wing !== w.id) continue;
      const centre = w.hallFrom + w.bayLead + pl.slot * w.bayPitch;
      bayAlongs.get(pl.side)!.push(centre);
      spanAt.set(`${pl.side}:${centre}`, bayOpeningSpan(pl.exhibitId));
    }

    for (const side of ['left', 'right'] as const) {
      const sign = side === 'right' ? 1 : -1;
      const openings = bayAlongs.get(side)!.sort((a, b) => a - b);
      let cursor = w.hallFrom;
      for (const centre of openings) {
        const openFrom = centre - w.bayOpening / 2;
        const openTo = centre + w.bayOpening / 2;
        // Where a source installation could not be set back clear of the
        // threshold, the wall returns to its edge (bayOpeningSpan): a solid
        // jamb, not a plinth standing in the doorway's corner.
        const span = spanAt.get(`${side}:${centre}`)!;
        for (const [a, b] of [[openFrom, centre + span.from], [centre + span.to, openTo]]) {
          if (b - a < 0.01) continue;
          kit.wall(
            place(d, a, sign * w.hallHalfWidth, y),
            place(d, b, sign * w.hallHalfWidth, y),
            y, w.bayHeight * 0.72, HALL_SIDE_WALL_THICKNESS, p.wall,
          );
        }
        if (openFrom > cursor) {
          kit.wall(
            place(d, cursor, sign * w.hallHalfWidth, y),
            place(d, openFrom, sign * w.hallHalfWidth, y),
            y, w.hallHeight, HALL_SIDE_WALL_THICKNESS, p.wall,
          );
        }
        // Lintel above the bay opening.
        kit.wall(
          place(d, openFrom, sign * w.hallHalfWidth, y),
          place(d, openTo, sign * w.hallHalfWidth, y),
          y + w.bayHeight * 0.72, w.hallHeight - w.bayHeight * 0.72, HALL_SIDE_WALL_THICKNESS, p.wall,
        );
        cursor = openTo;
      }
      if (cursor < w.hallTo) {
        kit.wall(
          place(d, cursor, sign * w.hallHalfWidth, y),
          place(d, w.hallTo, sign * w.hallHalfWidth, y),
          y, w.hallHeight, HALL_SIDE_WALL_THICKNESS, p.wall,
        );
      }
    }

    // End wall. The south hall's far end is the inner doorway to the vestibule,
    // so it is opened rather than closed.
    if (w.id === 'south') {
      kit.wallWithOpening(
        place(d, w.hallTo, -w.hallHalfWidth, y),
        place(d, w.hallTo, w.hallHalfWidth, y),
        y, w.hallHeight, 0.8, 8, 6, p.wall,
      );
    } else {
      kit.wall(
        place(d, w.hallTo, -w.hallHalfWidth, y),
        place(d, w.hallTo, w.hallHalfWidth, y),
        y, w.hallHeight, 0.8, p.wall,
      );
    }

    // Bays.
    for (const pl of PLACEMENTS) {
      if (pl.wing !== w.id) continue;
      this.buildBay(kit, w, d, r, pl.exhibitId, pl.slot, pl.side, g);
    }
  }

  private buildBay(
    kit: GeometryKit,
    w: WingSpec,
    d: Vec3,
    r: Vec3,
    exhibitId: string,
    slot: number,
    side: 'left' | 'right',
    parent: THREE.Group,
  ): void {
    const p = this.pal.get(w.id);
    const y = w.floorY;
    const sign = side === 'right' ? 1 : -1;
    const centreAlong = w.hallFrom + w.bayLead + slot * w.bayPitch;
    const nearLat = sign * w.hallHalfWidth;
    const farLat = sign * (w.hallHalfWidth + w.bayDepth);
    const a = w.bayHalfAlong;

    // Floor and ceiling.
    kit.orientedFloor(
      place(d, centreAlong, nearLat, y),
      place(d, centreAlong, farLat, y),
      a, y, 0.5, p.floor,
    );
    this.baySlabCeiling(kit, d, r, centreAlong, nearLat, farLat, a, y + w.bayHeight, p.ceiling);

    // Back wall and the two side walls.
    kit.wall(
      place(d, centreAlong - a, farLat, y),
      place(d, centreAlong + a, farLat, y),
      y, w.bayHeight, 0.7, p.wall,
    );
    for (const s of [-1, 1]) {
      kit.wall(
        place(d, centreAlong + s * a, nearLat, y),
        place(d, centreAlong + s * a, farLat, y),
        y, w.bayHeight, 0.7, p.wall,
      );
    }

    // Mount point for the exhibit module. Empty in the graybox.
    const mount = new THREE.Group();
    mount.name = `exhibit:${exhibitId}`;
    const anchor = place(d, centreAlong, (nearLat + farLat) / 2, y);
    mount.position.set(anchor[0], anchor[1], anchor[2]);
    // Orient so +Z of the mount points back toward the hall.
    mount.rotation.y = Math.atan2(-sign * r[0], -sign * r[2]);
    parent.add(mount);
    this.exhibitMounts.set(exhibitId, mount);

    // E20's freestanding workbench sits behind the mount. The empty plinth
    // masks it from the visitor spot and occupies the centre approach.
    if (exhibitId !== 'E20') {
      mount.add(this.plinthKit.build(exhibitId, p));
      this.collision.addBox([anchor[0], y + 0.45, anchor[2]], [1.3, 0.45, 1.3]);
    }
  }

  private baySlabCeiling(
    kit: GeometryKit, d: Vec3, r: Vec3,
    centreAlong: number, nearLat: number, farLat: number, halfAlong: number,
    y: number, mat: THREE.Material,
  ): void {
    const c1 = place(d, centreAlong, nearLat);
    const c2 = place(d, centreAlong, farLat);
    const minX = Math.min(c1[0], c2[0]) - Math.abs(d[0]) * halfAlong - Math.abs(r[0]) * 0.1;
    const maxX = Math.max(c1[0], c2[0]) + Math.abs(d[0]) * halfAlong + Math.abs(r[0]) * 0.1;
    const minZ = Math.min(c1[2], c2[2]) - Math.abs(d[2]) * halfAlong - Math.abs(r[2]) * 0.1;
    const maxZ = Math.max(c1[2], c2[2]) + Math.abs(d[2]) * halfAlong + Math.abs(r[2]) * 0.1;
    kit.ceiling(minX, maxX, minZ, maxZ, y, 0.4, mat);
  }

  private orientedCeiling(
    kit: GeometryKit, d: Vec3, from: number, to: number, halfWidth: number, y: number, mat: THREE.Material,
  ): void {
    const r = rightOf(d);
    const a = place(d, from, -halfWidth);
    const b = place(d, to, halfWidth);
    const pad = Math.abs(r[0]) > 0.01 && Math.abs(r[2]) > 0.01 ? halfWidth : 0;
    kit.ceiling(
      Math.min(a[0], b[0]) - pad, Math.max(a[0], b[0]) + pad,
      Math.min(a[2], b[2]) - pad, Math.max(a[2], b[2]) + pad,
      y, 0.5, mat,
    );
  }

  // ── Entrance ─────────────────────────────────────────────────────────────

  private buildEntrance(): void {
    runStepsSync(this.buildEntranceSteps());
  }

  private *buildEntranceSteps(): BuildSteps {
    const g = this.zoneGroup('south');
    const p = this.pal.get('south');
    const kit = new GeometryKit(this.scope, this.collision, g);
    const d = faceDirection('s');
    const hw = SOUTH.hallHalfWidth;

    kit.orientedFloor(place(d, VESTIBULE_FROM, 0, GROUND_Y), place(d, VESTIBULE_TO, 0, GROUND_Y), hw, GROUND_Y, 0.5, p.floor);
    this.orientedCeiling(kit, d, VESTIBULE_FROM, VESTIBULE_TO, hw, GROUND_Y + 9, p.ceiling);
    for (const s of [-1, 1]) {
      kit.wall(
        place(d, VESTIBULE_FROM, s * hw, GROUND_Y),
        place(d, VESTIBULE_TO, s * hw, GROUND_Y),
        GROUND_Y, 9, 0.8, p.wall,
      );
    }
    yield;
    yield* this.buildAtriumSteps(g, kit);
  }

  /**
   * The entrance atrium: the impossible reveal behind the 7 m front door.
   * Exterior z = ENTRANCE_PORTAL_Z is carried to interior z = ATRIUM_FRONT_Z,
   * so the visitor steps through a modest doorway into a hall wider, deeper
   * and taller than the facade around that doorway. Its far end opens wide
   * onto the vestibule and the long view up the south hall to the Rotunda.
   */
  private *buildAtriumSteps(g: THREE.Group, kit: GeometryKit): BuildSteps {
    const p = this.pal.get('plaza');
    const hw = ATRIUM_HALF_WIDTH;
    const near = VESTIBULE_TO;
    const far = ATRIUM_FRONT_Z;
    const mid = (near + far) / 2;
    // The atrium's own night-sky palette: deep blue walls, sky-blue stone.
    const std = (color: number, roughness: number, metalness = 0, emissive = 0x000000, emissiveIntensity = 0) =>
      this.scope.track(new THREE.MeshStandardMaterial({ color, roughness, metalness, emissive, emissiveIntensity }));
    const mineral = architecturalStoneFinish(this.scope);
    const stone = (material: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial => {
      material.map = mineral;
      material.roughnessMap = mineral;
      return applyArchitecturalFinish(material, 'atrium', new THREE.Color(0x7cc4ef));
    };
    const a = {
      floor: stone(std(0x1b3c6b, 0.6, 0.12)),
      wall: stone(std(0x14305f, 0.82, 0.04, 0x06122a, 0.6)),
      ceiling: stone(std(0x0c1d3a, 0.95, 0, 0x050c1c, 0.5)),
      trim: std(0x7cc4ef, 0.4, 0.25, 0x1d5f8f, 0.35),
      runner: std(0x5fb4e8, 0.5, 0.1, 0x173f63, 0.3),
    };
    void p; // the plaza palette still dresses the plaza beyond the front door

    kit.slab(-hw, hw, near - 0.4, far, GROUND_Y, 0.5, a.floor);
    kit.ceiling(-hw - 0.5, hw + 0.5, near - 0.5, far + 0.5, GROUND_Y + ATRIUM_HEIGHT, 0.6, a.ceiling);
    for (const s of [-1, 1]) {
      kit.wall([s * hw, 0, near], [s * hw, 0, far], GROUND_Y, ATRIUM_HEIGHT, 1.0, a.wall);
    }
    // Front wall: the same 7 x 5.2 m door the visitor walked through outside.
    kit.wallWithOpening([-hw, 0, far], [hw, 0, far], GROUND_Y, ATRIUM_HEIGHT, 1.2, PORTAL_WIDTH, PORTAL_HEIGHT, a.wall);
    // Far wall: a wide, tall portal into the vestibule and the south hall.
    kit.wallWithOpening([-hw, 0, near], [hw, 0, near], GROUND_Y, ATRIUM_HEIGHT, 1.2,
      ATRIUM_INNER_OPENING_WIDTH, ATRIUM_INNER_OPENING_HEIGHT, a.wall);

    // Skylight: a long lit lantern down the hall's axis (emissive, no new light).
    const skyMat = this.scope.track(new THREE.MeshBasicMaterial({ color: 0x9fd6ff, toneMapped: false }));
    const sky = new THREE.Mesh(this.scope.track(new THREE.BoxGeometry(9, 0.12, far - near - 6)), skyMat);
    sky.name = 'atrium-skylight';
    sky.position.set(0, GROUND_Y + ATRIUM_HEIGHT - 0.35, mid);
    g.add(sky);
    // Coffer beams across the skylight give the height a scale to read against.
    for (let z = near + 4; z <= far - 4; z += 4) {
      const beam = new THREE.Mesh(this.scope.track(new THREE.BoxGeometry(11, 0.5, 0.35)), a.trim);
      beam.name = 'atrium-coffer';
      beam.position.set(0, GROUND_Y + ATRIUM_HEIGHT - 0.6, z);
      g.add(beam);
    }
    // Colonnade: two rows of tall piers lead the eye to the inner portal.
    // Non-colliding visual mass would mislead, so the piers are solid but sit
    // well outside the walking axis.
    for (const s of [-1, 1]) {
      for (let z = near + 5; z <= far - 5; z += 6) {
        kit.box([s * (hw - 4.5), GROUND_Y + ATRIUM_HEIGHT / 2, z], [0.55, ATRIUM_HEIGHT / 2, 0.55], a.trim);
      }
    }
    // A runner on the floor from the front door to the inner portal.
    const runner = new THREE.Mesh(this.scope.track(new THREE.BoxGeometry(5, 0.02, far - near - 1.5)), a.runner);
    runner.name = 'atrium-runner';
    runner.position.set(0, GROUND_Y + 0.02, mid);
    g.add(runner);

    // Six tall banners, one per wing in its own accent, hung between the
    // piers: the whole museum is announced before the visitor reaches it.
    const bannerGeo = this.scope.track(new THREE.BoxGeometry(0.08, 11, 3.2, 1, 6, 28));
    // Hung cloth: folds gather at the top rail and open toward the hem.
    const cloth = bannerGeo.getAttribute('position');
    for (let i = 0; i < cloth.count; i++) {
      const hang = 0.5 - cloth.getY(i) / 11;
      cloth.setX(i, cloth.getX(i) + (0.05 + 0.07 * hang) * Math.sin(cloth.getZ(i) * (7.4 - 1.6 * hang)));
    }
    bannerGeo.computeVertexNormals();
    const bannerMats: THREE.Material[] = [];
    WINGS.forEach((wing, index) => {
      const side = index < 3 ? -1 : 1;
      const z = near + 8 + (index % 3) * 6;
      // Own material (the wing's accent is shared with the wing) so the
      // atrium can light it up on entry.
      const bannerMat = this.scope.track((this.pal.get(wing.id).accent as THREE.MeshStandardMaterial).clone());
      bannerMat.roughness = 0.92;
      bannerMat.metalness = 0;
      bannerMats.push(bannerMat);
      const banner = new THREE.Mesh(bannerGeo, bannerMat);
      banner.name = `atrium-banner:${wing.id}`;
      banner.position.set(side * (hw - 0.6), GROUND_Y + 10.5, z);
      g.add(banner);
    });

    // The reveal, named: a plaque just inside the door, read on entering.
    const plaqueMat = this.scope.track(new THREE.MeshStandardMaterial({
        map: canRenderText()
          ? createTextTexture(this.scope, [
            'The obsidian sphere concealed what stood beyond its second doorway.',
            'This hall is thirty-four metres long and twenty metres high.',
            'Inside, the museum is larger than the building that holds it.',
          ], {
            width: 1024, height: 580, title: 'The Entrance Atrium', titleSize: 62, bodySize: 36,
            padding: 48, background: '#1b1712', titleColor: '#e8c65a', color: '#e6dccb',
          })
          : createFallbackTexture(this.scope),
        roughness: 0.8,
      }));
    const plaque = new THREE.Mesh(this.scope.track(new THREE.PlaneGeometry(2.2, 1.25)), plaqueMat);
    yield;
    this.buildAtriumHologram(g, mid);
    yield;

    plaque.name = 'atrium-plaque';
    plaque.position.set(4.6, GROUND_Y + 1.75, far - 7);
    plaque.rotation.y = -0.35;
    g.add(plaque);
    kit.box([4.6 + 0.12, GROUND_Y + 0.55, far - 7 - 0.05], [0.08, 0.55, 0.08], a.trim);

    yield;
    this.buildAtriumFountains(g, near, far, a.trim);
    yield;

    // The atrium waits in the dark and lights up as the visitor steps in:
    // first the hologram, then the fountains, then the sides, then the floor.
    this.atriumStages = [
      { start: 0, duration: 1.4, items: this.holoMats.map(dimmable) },
      { start: 1.4, duration: 1.2, items: this.fountainMats.map(dimmable) },
      { start: 2.8, duration: 1.6, items: [a.wall, a.ceiling, a.trim, skyMat, plaqueMat, ...bannerMats].map(dimmable) },
      { start: 4.4, duration: 1.2, items: [a.floor, a.runner].map(dimmable) },
    ];
    this.applyAtriumLight(0);
  }

  private atriumStages: { start: number; duration: number; items: Dimmable[] }[] = [];
  private holoMats: THREE.Material[] = [];
  private fountainMats: THREE.Material[] = [];
  /** Ignition progress on the existing staged-light timeline; −1 while dark. */
  private atriumIgnition = -1;
  private atriumLastApplied = -1;

  /** Level 0..1 of the stage at `index` for a given ignition time. */
  private atriumStageLevel(index: number, t: number): number {
    const stage = this.atriumStages[index];
    if (!stage || t < 0) return 0;
    const u = Math.min(1, Math.max(0, (t - stage.start) / stage.duration));
    return u * u * (3 - 2 * u);
  }

  private applyAtriumLight(t: number): void {
    this.atriumStages.forEach((stage, index) => {
      const level = this.atriumStageLevel(index, t);
      for (const item of stage.items) item.set(level);
    });
    if (this.atriumHologram) this.atriumHologram.visible = this.atriumStageLevel(0, t) > 0;
    this.atriumLastApplied = t;
  }

  /** Return the atrium to darkness (the visitor has left the museum). */
  resetAtrium(): void {
    this.atriumIgnition = -1;
    this.applyAtriumLight(-1);
  }

  private atriumHologram: THREE.Group | null = null;
  private atriumHologramTime = 0;

  /**
   * "Museum of Me" in star-silk azure, floating at the centre of the atrium:
   * glowing lettering read from either end, a faint projection beam from the
   * skylight and a drift of star motes. Additive, unlit, no new light.
   */
  private buildAtriumHologram(g: THREE.Group, midZ: number): void {
    if (typeof document === 'undefined') return;
    const canvas = document.createElement('canvas');
    canvas.width = 2048;
    canvas.height = 360;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '600 220px Georgia, "Iowan Old Style", serif';
    // Three passes: a wide azure bloom, a saturated body, a hot pale core.
    ctx.shadowColor = '#1a8cff';
    ctx.shadowBlur = 70;
    ctx.fillStyle = '#1a8cff';
    ctx.fillText('Museum of Me', canvas.width / 2, canvas.height / 2);
    ctx.shadowBlur = 28;
    ctx.fillStyle = '#4fb8ff';
    ctx.fillText('Museum of Me', canvas.width / 2, canvas.height / 2);
    ctx.shadowBlur = 8;
    ctx.shadowColor = '#bfe8ff';
    ctx.fillStyle = '#e4f6ff';
    ctx.fillText('Museum of Me', canvas.width / 2, canvas.height / 2);
    // Scan lines: the lettering reads as projected light, not a sign.
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    for (let y = 0; y < canvas.height; y += 6) ctx.fillRect(0, y, canvas.width, 2);
    const texture = this.scope.track(new THREE.CanvasTexture(canvas));
    texture.colorSpace = THREE.SRGBColorSpace;

    const group = new THREE.Group();
    group.name = 'atrium-hologram';
    group.userData[NO_MERGE] = true; // animated: keep out of the static merge
    group.position.set(0, GROUND_Y + HOLOGRAM_Y, midZ);
    const glyphMat = this.scope.track(new THREE.MeshBasicMaterial({
      // Additive: in the dark blue room the lettering is light, not a sign.
      map: texture, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
    }));
    const glyphGeo = this.scope.track(new THREE.PlaneGeometry(20, 3.5));
    // A soft azure halo behind the words.
    const haloCanvas = document.createElement('canvas');
    haloCanvas.width = 256; haloCanvas.height = 256; // square: the falloff reaches zero at every edge
    const hctx = haloCanvas.getContext('2d');
    if (hctx) {
      const grad = hctx.createRadialGradient(128, 128, 4, 128, 128, 128);
      grad.addColorStop(0, 'rgba(40,150,255,0.55)');
      grad.addColorStop(0.5, 'rgba(20,100,255,0.18)');
      grad.addColorStop(1, 'rgba(0,40,255,0)');
      hctx.fillStyle = grad;
      hctx.fillRect(0, 0, 256, 256);
    }
    const halo = new THREE.Mesh(
      this.scope.track(new THREE.PlaneGeometry(30, 8)),
      this.scope.track(new THREE.MeshBasicMaterial({
        map: this.scope.track(new THREE.CanvasTexture(haloCanvas)), transparent: true,
        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
      })),
    );
    halo.name = 'atrium-hologram-halo';
    group.add(halo);
    // Back to back, so the words read correctly from the door and from the hall.
    for (const turn of [0, Math.PI]) {
      const face = new THREE.Mesh(glyphGeo, glyphMat);
      face.name = 'atrium-hologram-text';
      face.rotation.y = turn;
      face.position.z = turn === 0 ? 0.02 : -0.02;
      group.add(face);
    }
    // Projection beam from the skylight down to the lettering.
    const beam = new THREE.Mesh(
      this.scope.track(new THREE.CylinderGeometry(0.4, 8.5, ATRIUM_HEIGHT - HOLOGRAM_Y - 1.5, 32, 1, true)),
      softenBeam(this.scope.track(new THREE.MeshBasicMaterial({
        color: 0x3fa9ff, transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending,
        depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
      })), 1.8, 'top'),
    );
    beam.name = 'atrium-hologram-beam';
    beam.position.y = (ATRIUM_HEIGHT - HOLOGRAM_Y) / 2 - 0.3;
    group.add(beam);
    // Star silk: a slow drift of azure motes around the words.
    const count = 320;
    const positions = new Float32Array(count * 3);
    let seed = 7;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (rand() - 0.5) * 26;
      positions[i * 3 + 1] = (rand() - 0.5) * 7;
      positions[i * 3 + 2] = (rand() - 0.5) * 3;
    }
    const starsGeo = this.scope.track(new THREE.BufferGeometry());
    starsGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const stars = new THREE.Points(starsGeo, this.scope.track(new THREE.PointsMaterial({
      color: 0x8fd4ff, size: 0.12, transparent: true, opacity: 1,
      blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
    })));
    stars.name = 'atrium-hologram-stars';
    group.add(stars);
    g.add(group);
    this.atriumHologram = group;
    this.holoMats = [glyphMat, halo.material as THREE.Material, beam.material as THREE.Material, stars.material as THREE.Material];
  }

  private readonly fountainJets: THREE.Points[] = [];

  /**
   * Fountains down both sides of the atrium, between the runner and the
   * colonnade: a sky-blue basin, a lit pool and a rising jet of droplets.
   * Each basin is solid (a square collision footprint around the rim).
   */
  private buildAtriumFountains(g: THREE.Group, near: number, far: number, sharedRim: THREE.Material): void {
    // Own rim material: the fountains light up before the colonnade does.
    const rim = this.scope.track(sharedRim.clone());
    const water = this.scope.track(new THREE.MeshBasicMaterial({
      color: 0x3fb0ff, transparent: true, opacity: 0.95, toneMapped: false,
    }));
    const basinGeo = this.scope.track(new THREE.CylinderGeometry(1.7, 1.85, 0.6, 32));
    const poolGeo = this.scope.track(new THREE.CircleGeometry(1.5, 32));
    const stemGeo = this.scope.track(new THREE.CylinderGeometry(0.16, 0.24, 1.3, 12));
    const bowlGeo = this.scope.track(new THREE.CylinderGeometry(0.7, 0.25, 0.22, 20));
    const dropMat = this.scope.track(new THREE.PointsMaterial({
      color: 0xbfe6ff, size: 0.09, transparent: true, opacity: 1, blending: THREE.AdditiveBlending,
      depthWrite: false, toneMapped: false,
    }));
    const drops = 90;
    for (const x of [-8.5, 8.5]) {
      for (const z of [near + 9, (near + far) / 2 + 1, far - 9]) {
        const f = new THREE.Group();
        f.name = 'atrium-fountain';
        f.position.set(x, GROUND_Y, z);
        const basin = new THREE.Mesh(basinGeo, rim);
        basin.position.y = 0.3;
        const pool = new THREE.Mesh(poolGeo, water);
        pool.rotation.x = -Math.PI / 2;
        pool.position.y = 0.62;
        const stem = new THREE.Mesh(stemGeo, rim);
        stem.position.y = 1.15;
        const bowl = new THREE.Mesh(bowlGeo, rim);
        bowl.position.y = 1.85;
        f.add(basin, pool, stem, bowl);
        // Droplets: each has a phase; updateAtrium moves them on a parabola.
        const geo = this.scope.track(new THREE.BufferGeometry());
        const pos = new Float32Array(drops * 3);
        const phase = new Float32Array(drops * 2);
        for (let i = 0; i < drops; i++) {
          phase[i * 2] = i / drops;
          phase[i * 2 + 1] = (i * 2.399963) % (Math.PI * 2);
        }
        geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        geo.userData.phase = phase;
        const jet = new THREE.Points(geo, dropMat);
        jet.name = 'atrium-fountain-jet';
        jet.frustumCulled = false;
        f.add(jet);
        this.fountainJets.push(jet);
        f.userData[NO_MERGE] = true;
        g.add(f);
        this.collision.addBox([x, GROUND_Y + 0.5, z], [1.85, 0.5, 1.85]);
      }
    }
    this.fountainMats = [rim, water, dropMat];
    this.updateFountains(0);
  }

  private updateFountains(t: number): void {
    for (const jet of this.fountainJets) {
      const geo = jet.geometry;
      const pos = geo.getAttribute('position') as THREE.BufferAttribute;
      const phase = geo.userData.phase as Float32Array;
      for (let i = 0; i < pos.count; i++) {
        const u = (phase[i * 2] + t * 0.55) % 1;
        const angle = phase[i * 2 + 1];
        const r = u * 1.1;
        pos.setXYZ(i, Math.cos(angle) * r, 2.0 + u * 3.2 - u * u * 4.6, Math.sin(angle) * r);
      }
      pos.needsUpdate = true;
    }
  }

  /**
   * Progression through the atrium ignites the hologram first, then fountains,
   * wall banners and finally the floor. Spatial travel, rather than a timer or
   * a click, drives the real visitor journey. Calls without spatialProgress
   * preserve the legacy diagnostic/test timeline. Reduced motion is instantly
   * and stably illuminated.
   */
  updateAtrium(
    dt: number, reducedMotion: boolean, inAtrium: boolean,
    spatialProgress?: number,
  ): void {
    if (this.atriumIgnition < 0 && inAtrium) this.atriumIgnition = 0;
    if (this.atriumIgnition >= 0) {
      if (reducedMotion) {
        this.atriumIgnition = 10;
      } else if (spatialProgress !== undefined) {
        if (inAtrium) {
          const desired = 0.65 + THREE.MathUtils.clamp(spatialProgress, 0, 1) * 5.35;
          // Monotone even if the visitor hesitates or retraces their steps.
          this.atriumIgnition = Math.max(this.atriumIgnition, desired);
        }
      } else {
        this.atriumIgnition += dt;
      }
      const end = 6;
      if (this.atriumLastApplied < end) this.applyAtriumLight(Math.min(this.atriumIgnition, end));
    }
    const holo = this.atriumHologram;
    if (!holo || reducedMotion || this.atriumIgnition < 0) return;
    this.atriumHologramTime += dt;
    const t = this.atriumHologramTime;
    this.updateFountains(t);
    holo.position.y = GROUND_Y + HOLOGRAM_Y + Math.sin(t * 0.6) * 0.25;
    holo.rotation.y = Math.sin(t * 0.17) * 0.06;
    const halo = holo.getObjectByName('atrium-hologram-halo') as THREE.Mesh | undefined;
    if (halo) {
      (halo.material as THREE.MeshBasicMaterial).opacity = this.atriumStageLevel(0, this.atriumIgnition)
        * (0.8 + Math.sin(t * 1.3) * 0.2);
    }
    const stars = holo.getObjectByName('atrium-hologram-stars');
    if (stars) stars.rotation.y = t * 0.05;
  }

  // ── Dexter Sanctuary ─────────────────────────────────────────────────────

  /**
   * Plan §7. Below and behind the Rotunda axis, through a quieter threshold.
   * It is deliberately sparse and it is not one of the 35 exhibits.
   */
  private buildSanctuary(): void {
    const g = this.zoneGroup('sanctuary');
    const p = this.pal.get('sanctuary');
    const kit = new GeometryKit(this.scope, this.collision, g);
    const d = SANCTUARY_DIR;
    const hw = SANCTUARY_RAMP_HALF_WIDTH;

    // Descending approach.
    kit.ramp(
      place(d, SANCTUARY_RAMP_FROM), place(d, SANCTUARY_RAMP_TO),
      GROUND_Y, SANCTUARY_FLOOR_Y, hw, p.floor,
    );
    for (const s of [-1, 1]) {
      kit.wall(
        place(d, SANCTUARY_RAMP_FROM, s * hw, SANCTUARY_FLOOR_Y),
        place(d, SANCTUARY_RAMP_TO, s * hw, SANCTUARY_FLOOR_Y),
        SANCTUARY_FLOOR_Y, GROUND_Y - SANCTUARY_FLOOR_Y + 4.4, 0.6, p.wall,
      );
    }

    // The chamber: circular, low, quiet.
    const floorGeo = this.scope.track(new THREE.CylinderGeometry(SANCTUARY_RADIUS, SANCTUARY_RADIUS, 0.6, 48));
    const floor = new THREE.Mesh(floorGeo, p.floor);
    floor.position.set(SANCTUARY_CENTER[0], SANCTUARY_FLOOR_Y - 0.3, SANCTUARY_CENTER[2]);
    g.add(floor);
    this.collision.addFloor(
      SANCTUARY_CENTER[0] - SANCTUARY_RADIUS, SANCTUARY_CENTER[0] + SANCTUARY_RADIUS,
      SANCTUARY_CENTER[2] - SANCTUARY_RADIUS, SANCTUARY_CENTER[2] + SANCTUARY_RADIUS,
      SANCTUARY_FLOOR_Y,
    );

    // Enclosing wall, left open where the approach arrives.
    const segments = 32;
    const approach = Math.atan2(-d[0], -d[2]);
    for (let i = 0; i < segments; i++) {
      const a0 = (i / segments) * Math.PI * 2;
      const a1 = ((i + 1) / segments) * Math.PI * 2;
      let delta = Math.atan2(Math.sin(a0 - approach), Math.cos(a0 - approach));
      if (Math.abs(delta) < 0.22) continue; // the doorway
      const from: Vec3 = [
        SANCTUARY_CENTER[0] + Math.sin(a0) * SANCTUARY_RADIUS, 0,
        SANCTUARY_CENTER[2] + Math.cos(a0) * SANCTUARY_RADIUS,
      ];
      const to: Vec3 = [
        SANCTUARY_CENTER[0] + Math.sin(a1) * SANCTUARY_RADIUS, 0,
        SANCTUARY_CENTER[2] + Math.cos(a1) * SANCTUARY_RADIUS,
      ];
      kit.wall(from, to, SANCTUARY_FLOOR_Y, SANCTUARY_HEIGHT, 0.6, p.wall);
      delta = 0;
    }

    // Ceiling with a small oculus overhead — the only light that enters directly.
    const ceilGeo = this.scope.track(new THREE.RingGeometry(2.4, SANCTUARY_RADIUS + 0.4, 48));
    const ceil = new THREE.Mesh(ceilGeo, p.ceiling);
    ceil.rotation.x = Math.PI / 2;
    ceil.position.set(SANCTUARY_CENTER[0], SANCTUARY_FLOOR_Y + SANCTUARY_HEIGHT, SANCTUARY_CENTER[2]);
    g.add(ceil);
    this.collision.addBox(
      [SANCTUARY_CENTER[0], SANCTUARY_FLOOR_Y + SANCTUARY_HEIGHT + 0.2, SANCTUARY_CENTER[2]],
      [SANCTUARY_RADIUS, 0.2, SANCTUARY_RADIUS],
    );

    // The central resting platform. Nothing stands on it in the graybox.
    const platform = new THREE.Mesh(
      this.scope.track(new THREE.CylinderGeometry(2.6, 2.9, 0.55, 32)),
      p.trim,
    );
    platform.position.set(SANCTUARY_CENTER[0], SANCTUARY_FLOOR_Y + 0.28, SANCTUARY_CENTER[2]);
    g.add(platform);
    // A floor, not a wall: at 0.55 m tall this is a step, not an obstacle, and
    // a visitor should be able to walk up onto it like any other low ledge.
    // `addBox` made it a 'wall' collider, which resolveHorizontal always
    // treats as impassable regardless of height -- unlike a floor, walls are
    // never steppable -- so the dais sat there as a solid drum blocking the
    // exact centre of the chamber the whole route is built to reach.
    // The platform's own visible top radius is 2.6 m; a square floor sized to
    // that radius circumscribes the disc (corners at 2.6·√2 ≈ 3.68 m) and
    // floats a visitor over open air at each corner (see `PLINTH_FLOOR_HALF`
    // in layout.ts for the identical rotunda-plinth case). Inscribing the
    // square instead keeps it strictly inside the visible disc.
    const DAIS_TOP_RADIUS = 2.6;
    const daisFloorHalf = DAIS_TOP_RADIUS / Math.SQRT2;
    this.collision.addFloor(
      SANCTUARY_CENTER[0] - daisFloorHalf, SANCTUARY_CENTER[0] + daisFloorHalf,
      SANCTUARY_CENTER[2] - daisFloorHalf, SANCTUARY_CENTER[2] + daisFloorHalf,
      SANCTUARY_FLOOR_Y + 0.55,
    );

    // Quiet seating around the edge.
    for (let i = 0; i < 5; i++) {
      const a = approach + Math.PI + (i - 2) * 0.42;
      const bench = new THREE.Mesh(
        this.scope.track(new THREE.BoxGeometry(2.4, 0.45, 0.7)),
        p.trim,
      );
      bench.position.set(
        SANCTUARY_CENTER[0] + Math.sin(a) * (SANCTUARY_RADIUS - 2.6),
        SANCTUARY_FLOOR_Y + 0.22,
        SANCTUARY_CENTER[2] + Math.cos(a) * (SANCTUARY_RADIUS - 2.6),
      );
      bench.rotation.y = -a;
      g.add(bench);
    }
  }
}

// ── octagon helpers ────────────────────────────────────────────────────────

/** Balcony-height supports never cover the open upper well of a grand stair. */
function clearOfStairWell(x: number, z: number): boolean {
  return !isOverStairOpening(x, z);
}

function octagonPath(radius: number): THREE.Path {
  const path = new THREE.Path();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const x = Math.sin(a) * radius;
    const y = Math.cos(a) * radius;
    if (i === 0) path.moveTo(x, y);
    else path.lineTo(x, y);
  }
  path.closePath();
  return path;
}

function octagonShape(radius: number): THREE.Shape {
  const shape = new THREE.Shape();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const x = Math.sin(a) * radius;
    const y = Math.cos(a) * radius;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  return shape;
}
