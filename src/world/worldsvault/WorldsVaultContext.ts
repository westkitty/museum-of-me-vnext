import * as THREE from 'three';
import { ResourceScope } from '../../assets/ResourceScope';
import type { CollisionWorld } from '../CollisionWorld';
import type { ExhibitControl } from '../../exhibits/contract';
import { setWorldsVaultZoneActive, type ZoneId } from '../layout';
import {
  WORLDSVAULT_ROUTE, WORLDSVAULT_SPEC, SPEC_VERSION, inFrameB, nearestSampleXZ, seamCrossing, toLogical,
} from './routeSpec';
import { buildVaultCollision, entryGateWall, type VaultCollisionBuild, type VaultRecoveryAnchor } from './vaultCollision';
import { buildVaultVisualSteps, trunkTable, type SliceBudget, type VaultVisualBuild } from './vaultGeometry';
import { vaultLookFor, type VaultLook, type VaultTier } from './vaultLook';
import { applyLookUniforms, createVaultUniforms, setCrystalOptics, type VaultUniforms } from './vaultShaders';

/**
 * WorldsVault — the Source of Wonder — DEVELOPMENT GRAYBOX CONTEXT.
 *
 * A lazy, reversible underground context owned by the interior museum world.
 * It is created only when the development opt-in is present (see
 * `worldsVaultOptIn`), and even then builds its geometry only when the visitor
 * is near the Rotunda, and releases it when they have left.
 *
 * Ownership: one ResourceScope for every GPU resource, one overlay
 * CollisionWorld attached to the interior collision in a single assignment,
 * one root group under the interior root, one interaction registration, and
 * the zone gate. `release()` undoes all of them; until the vault is ready the
 * NE doorway stays closed by a dynamic gate wall (see `entryGateWall`).
 *
 * The concealed seam is a pure translation (PlayerController.shift), carried
 * out in the same fixed step that moved the visitor across it: position,
 * interpolation origin, last safe spot, velocity, facing, grounded state and
 * input are all preserved, so there is no visible teleport or black frame.
 */

export type WorldsVaultState = 'dormant' | 'building' | 'ready' | 'failed' | 'released' | 'disposed';

export interface WorldsVaultPlayer {
  readonly position: THREE.Vector3;
  readonly grounded: boolean;
  readonly isFrozen: boolean;
  yaw: number;
  shift(dx: number, dy: number, dz: number): void;
  teleport(p: readonly [number, number, number], yaw?: number): void;
}

export interface WorldsVaultHost {
  readonly collision: CollisionWorld;
  readonly parent: THREE.Object3D;
  readonly player: WorldsVaultPlayer;
  register(id: string, control: ExhibitControl): () => void;
  announce(message: string): void;
  reducedMotion(): boolean;
  /** Yield until the next frame (cooperative build). */
  yieldFrame(): Promise<void>;
  /** Optional: compile materials ahead of first view. */
  warm?(object: THREE.Object3D): void;
  /** Optional: the museum quality tier (selects the WorldsVault visual profile). Default 'medium'. */
  qualityTier?(): VaultTier;
  /** Optional: the renderer, used only by the development material-comparison lab (candidate B). */
  renderer?: THREE.WebGLRenderer;
}

/** Material comparison candidates (development lab): A economical, B native physical transmission, C internal optics. */
export type OpticsCandidate = 'profile' | 'A' | 'B' | 'C';

export const WORLDSVAULT_GATE_ID = 'worldsvault:gate';
export const WORLDSVAULT_PLINTH_ID = 'worldsvault:plinth';

const BUILD_NEAR_DOOR = 42;
const RELEASE_AFTER_SECONDS = 12;
const ACTIVATION_TAU = 1.1;
const ILLUM_TAU = 0.7;

export interface WorldsVaultTelemetry {
  readonly version: string;
  readonly state: WorldsVaultState;
  readonly builds: number;
  readonly releases: number;
  readonly buildMs: Record<string, number>;
  readonly longestBuildSliceMs: number;
  readonly triangles: number;
  readonly colliders: number;
  readonly overlayAttached: boolean;
  readonly gateClosed: boolean;
  readonly seamCrossings: { readonly forward: number; readonly back: number };
  readonly recoveries: number;
  readonly activationTarget: number;
  readonly activation: number;
  readonly illumination: { readonly progress: number; readonly radius: number; readonly strength: number };
  readonly frame: 'A' | 'B' | 'outside';
  readonly routeS: number | null;
  readonly scopeSize: number;
  readonly lastFailure: string | null;
  readonly look: { readonly tier: VaultTier; readonly heroOptics: number; readonly fieldOptics: number; readonly candidate: OpticsCandidate; readonly crystals: number; readonly motion: number };
}

export class WorldsVaultContext {
  private state: WorldsVaultState = 'dormant';
  private scope: ResourceScope | null = null;
  private visuals: VaultVisualBuild | null = null;
  private collisionBuild: VaultCollisionBuild | null = null;
  private readonly overlayOwner = Symbol('worldsvault');
  private readonly uniforms: VaultUniforms = createVaultUniforms();
  private tier: VaultTier = 'medium';
  private look: VaultLook = vaultLookFor('medium');
  private lookOverrides: Partial<VaultLook> = {};
  private candidate: OpticsCandidate = 'profile';
  /** 1: currents travel, sparks fly. 0 (reduced motion): steady, static illumination. */
  private motion = 1;
  private labMaterial: THREE.Material | null = null;
  private heroMaterial: THREE.Material | null = null;
  private unregisterPlinth: (() => void) | null = null;
  private buildPromise: Promise<void> | null = null;
  private buildToken = 0;
  private awaySeconds = 0;
  private failureCooldown = 0;
  private gateClosed = false;
  private readonly veil: THREE.Mesh;
  private readonly veilScope = new ResourceScope('worldsvault-veil');
  private activationTarget = 0;
  private activation = 0;
  private illumProgress = 0;
  private illumRadius = 0;
  private illumStrength = 0;
  private time = 0;
  private builds = 0;
  private releases = 0;
  private recoveries = 0;
  private forward = 0;
  private back = 0;
  private buildMs: Record<string, number> = {};
  private longestSlice = 0;
  private lastFailure: string | null = null;
  private frame: 'A' | 'B' | 'outside' = 'outside';
  private routeS: number | null = null;
  /** Fault injection for tests: the next build throws at this stage. */
  failNextBuildAt: 'collision' | 'visual' | null = null;

  constructor(private readonly host: WorldsVaultHost) {
    this.tier = host.qualityTier?.() ?? 'medium';
    this.look = vaultLookFor(this.tier);
    applyLookUniforms(this.uniforms, this.look);
    // The tunnel's trunk currents, shared with the rock shader (wall coupling).
    trunkTable().forEach((row, i) => this.uniforms.uTrunk.value[i].set(row[0], row[1], row[2], row[3]));
    this.motion = host.reducedMotion() ? 0 : 1;
    this.uniforms.uFlow2.value.w = this.motion;
    // The doorway is closed until the vault is ready, and the veil shows it.
    this.closeGate();
    const entry = WORLDSVAULT_SPEC.entry;
    const start = WORLDSVAULT_SPEC.route.start;
    const [dx, dz] = [Math.sin(start.headingDeg * Math.PI / 180), -Math.cos(start.headingDeg * Math.PI / 180)];
    this.veil = new THREE.Mesh(
      this.veilScope.track(new THREE.PlaneGeometry(entry.doorWidth, entry.doorHeight)),
      this.veilScope.track(new THREE.MeshBasicMaterial({ color: 0x07090f, fog: true })),
    );
    this.veil.name = 'worldsvault:veil';
    const along = WORLDSVAULT_SPEC.rotunda.apothem + WORLDSVAULT_SPEC.rotunda.wallThickness / 2 - 0.05;
    this.veil.position.set(dx * along, entry.doorHeight / 2, dz * along);
    this.veil.rotation.y = Math.atan2(dx, dz) + Math.PI;
    host.parent.add(this.veil);
  }

  get currentState(): WorldsVaultState {
    return this.state;
  }

  get isReady(): boolean {
    return this.state === 'ready';
  }

  get anchors(): readonly VaultRecoveryAnchor[] {
    return this.collisionBuild?.anchors ?? [];
  }

  // ── Gate ────────────────────────────────────────────────────────────────

  private closeGate(): void {
    this.host.collision.setDynamicWall(WORLDSVAULT_GATE_ID, entryGateWall());
    this.gateClosed = true;
  }

  private openGate(): void {
    this.host.collision.setDynamicWall(WORLDSVAULT_GATE_ID, null);
    this.gateClosed = false;
  }

  // ── Lifecycle ───────────────────────────────────────────────────────────

  /** Build if not built. Safe to call repeatedly; returns the in-flight build. */
  ensureBuilt(): Promise<void> {
    if (this.state === 'ready') return Promise.resolve();
    if (this.state === 'disposed') return Promise.reject(new Error('WorldsVault context disposed'));
    if (this.buildPromise) return this.buildPromise;
    const token = ++this.buildToken;
    this.state = 'building';
    this.buildMs = {};
    this.longestSlice = 0;
    const scope = new ResourceScope('worldsvault');
    this.scope = scope;
    const timed = <T>(name: string, fn: () => T): T => {
      const t0 = performance.now();
      try { return fn(); } finally {
        const ms = performance.now() - t0;
        this.buildMs[name] = (this.buildMs[name] ?? 0) + ms;
        this.longestSlice = Math.max(this.longestSlice, ms);
      }
    };
    const current = () => token === this.buildToken && this.state === 'building' && !scope.isDisposed;
    this.buildPromise = (async () => {
      // Yield once first: a synchronous failure must not settle (and clear
      // buildPromise in `finally`) before buildPromise has been assigned, or a
      // stale settled promise would block every retry.
      await Promise.resolve();
      try {
        const collision = timed('collision', () => {
          if (this.failNextBuildAt === 'collision') { this.failNextBuildAt = null; throw new Error('injected collision build failure'); }
          return buildVaultCollision();
        });
        await this.host.yieldFrame();
        if (!current()) throw new Error('WorldsVault build superseded');
        // Slices are ~6 ms at interactive frame rates. When frames themselves are
        // slow (software rendering, a busy device) each yield already costs that
        // frame, so the slice widens with the observed frame wait (≤ 50 ms) and
        // the background build finishes in reasonable wall time.
        const budget: SliceBudget = { ms: 6, start: performance.now() };
        const steps = buildVaultVisualSteps(scope, this.uniforms, this.look, budget);
        let index = 0;
        let result: IteratorResult<void, VaultVisualBuild>;
        for (;;) {
          budget.start = performance.now();
          result = timed(`visual:${index++}`, () => {
            if (this.failNextBuildAt === 'visual') { this.failNextBuildAt = null; throw new Error('injected visual build failure'); }
            return steps.next();
          });
          if (result.done) break;
          const waitStart = performance.now();
          await this.host.yieldFrame();
          const waited = performance.now() - waitStart;
          budget.ms = waited > 40 ? Math.min(50, waited * 0.5) : 6;
          if (!current()) throw new Error('WorldsVault build superseded');
        }
        const visuals = result.value;
        // Atomic commit: nothing above touched shared state.
        if (!current()) throw new Error('WorldsVault build superseded');
        this.collisionBuild = collision;
        this.visuals = visuals;
        if (!this.host.collision.attachOverlay(this.overlayOwner, collision.world)) {
          throw new Error('interior collision overlay is owned by another context');
        }
        this.host.parent.add(visuals.root);
        this.unregisterPlinth = this.host.register(WORLDSVAULT_PLINTH_ID, {
          object: visuals.plinth,
          label: () => (this.activationTarget > 0 ? 'Let the facets rest' : 'Wake the facets (placeholder imagery)'),
          description: 'WorldsVault activation plinth (graybox). Wakes or rests locally generated neutral test imagery within the crystal facets.',
          activate: () => this.toggleActivation(),
        });
        this.heroMaterial = visuals.heroCrystals.material as THREE.Material;
        if (this.candidate !== 'profile') this.applyCandidate();
        this.host.warm?.(visuals.root);
        setWorldsVaultZoneActive(true);
        this.openGate();
        this.veil.visible = false;
        this.state = 'ready';
        this.builds++;
      } catch (error) {
        // Roll back anything partial; the doorway stays closed.
        this.lastFailure = error instanceof Error ? error.message : String(error);
        if (token === this.buildToken) {
          this.teardownBuilt();
          this.state = this.state === 'disposed' ? 'disposed' : 'failed';
          this.failureCooldown = 5;
          if (!/superseded/.test(this.lastFailure)) {
            console.error('[WorldsVault] build failed', error);
            this.host.announce('The way below is not ready. The doorway stays closed; the museum is unaffected.');
          }
        }
      } finally {
        if (token === this.buildToken) this.buildPromise = null;
      }
    })();
    return this.buildPromise;
  }

  /** Remove every built resource and close the doorway. Never while the visitor is inside, unless forced. */
  release(reason: string, force = false): boolean {
    if (this.state === 'disposed') return false;
    if (!force && this.isVisitorInside()) return false;
    this.buildToken++;
    this.buildPromise = null;
    const wasBuilt = this.visuals !== null || this.collisionBuild !== null || this.scope !== null;
    this.teardownBuilt();
    if (wasBuilt) this.releases++;
    this.state = 'released';
    this.lastFailure = this.lastFailure ?? null;
    void reason;
    return true;
  }

  private teardownBuilt(): void {
    this.closeGate();
    this.veil.visible = true;
    setWorldsVaultZoneActive(false);
    this.host.collision.detachOverlay(this.overlayOwner);
    this.unregisterPlinth?.();
    this.unregisterPlinth = null;
    if (this.visuals) this.visuals.root.removeFromParent();
    this.visuals = null;
    this.labMaterial = null;
    this.heroMaterial = null;
    this.collisionBuild = null;
    this.scope?.dispose();
    this.scope = null;
    this.activation = 0;
    this.activationTarget = 0;
    this.uniforms.uActivation.value = 0;
  }

  dispose(): void {
    if (this.state === 'disposed') return;
    this.release('dispose', true);
    this.host.collision.setDynamicWall(WORLDSVAULT_GATE_ID, null);
    this.gateClosed = false;
    this.veil.removeFromParent();
    this.veilScope.dispose();
    this.state = 'disposed';
  }

  // ── Interaction ─────────────────────────────────────────────────────────

  toggleActivation(): void {
    if (this.state !== 'ready') return;
    this.activationTarget = this.activationTarget > 0 ? 0 : 1;
    this.host.announce(this.activationTarget > 0
      ? 'The facets wake. Placeholder test imagery rises within the crystal.'
      : 'The facets rest.');
  }

  setActivation(on: boolean): void {
    if (this.state !== 'ready') return;
    this.activationTarget = on ? 1 : 0;
  }

  // ── Per-frame ───────────────────────────────────────────────────────────

  private isVisitorInside(): boolean {
    const p = this.host.player.position;
    if (inFrameB(p.x, p.z)) return true;
    if (p.y < -1.2) {
      const hit = nearestSampleXZ(p.x, p.z);
      if (Math.abs(hit.lateral) <= hit.sample.halfWidth + 3 && hit.distSq < 64) return true;
    }
    return false;
  }

  /** Fixed step, immediately after the player's own fixed step. */
  fixedUpdate(dt: number): void {
    if (this.state !== 'ready') return;
    const player = this.host.player;
    const p = player.position;
    const crossing = seamCrossing(p.x, p.y, p.z);
    if (crossing !== 0) {
      const o = WORLDSVAULT_ROUTE.frameBOffset;
      player.shift(crossing * o[0], crossing * o[1], crossing * o[2]);
      if (crossing > 0) this.forward++; else this.back++;
    }
    this.recoverIfFallen();
    void dt;
  }

  private recoverIfFallen(): void {
    const player = this.host.player;
    if (player.isFrozen) return;
    const p = player.position;
    const drop = WORLDSVAULT_SPEC.vault.recoveryDropBelowWalkway;
    let floorY: number | null = null;
    if (inFrameB(p.x, p.z)) {
      floorY = WORLDSVAULT_ROUTE.portal.y + WORLDSVAULT_ROUTE.frameBOffset[1];
    } else if (p.y < -1.2) {
      const hit = nearestSampleXZ(p.x, p.z);
      if (Math.abs(hit.lateral) <= hit.sample.halfWidth + 6) floorY = hit.sample.y;
    }
    if (floorY === null || p.y >= floorY - drop) return;
    const anchor = this.nearestAnchor(p.x, p.y, p.z);
    if (!anchor) return;
    player.teleport(anchor.position, anchor.yaw);
    this.recoveries++;
    this.host.announce('You are back on the path.');
  }

  nearestAnchor(x: number, y: number, z: number): VaultRecoveryAnchor | null {
    let best: VaultRecoveryAnchor | null = null;
    let bestD = Infinity;
    for (const a of this.anchors) {
      const d = (a.position[0] - x) ** 2 + (a.position[1] - y) ** 2 * 0.25 + (a.position[2] - z) ** 2;
      if (d < bestD) { bestD = d; best = a; }
    }
    return best;
  }

  /** Variable frame: lazy build/release, illumination and activation. */
  variableUpdate(dt: number, zone: ZoneId): void {
    if (this.state === 'disposed') return;
    this.syncTier();
    const p = this.host.player.position;
    const door = WORLDSVAULT_SPEC.entry.expectedFaceCenter;
    const nearDoor = Math.hypot(p.x - door[0], p.z - door[2]) < BUILD_NEAR_DOOR && p.y > -3 && p.y < 14;
    const wanted = zone === 'rotunda' || zone === 'worldsvault' || nearDoor || this.isVisitorInside();
    if (this.failureCooldown > 0) this.failureCooldown -= dt;
    if (wanted) {
      this.awaySeconds = 0;
      if ((this.state === 'dormant' || this.state === 'released' || (this.state === 'failed' && this.failureCooldown <= 0))) {
        void this.ensureBuilt();
      }
    } else if (this.state === 'ready' || this.state === 'building') {
      this.awaySeconds += dt;
      if (this.awaySeconds >= RELEASE_AFTER_SECONDS) this.release('visitor left');
    }
    if (this.state !== 'ready') {
      this.frame = 'outside';
      this.routeS = null;
      return;
    }

    // Where the visitor is, logically.
    const inB = inFrameB(p.x, p.z);
    const logical = toLogical(p.x, p.y, p.z);
    const hit = nearestSampleXZ(logical[0], logical[2]);
    const onRoute = Math.abs(hit.lateral) <= hit.sample.halfWidth + 3 && Math.abs(logical[1] - hit.sample.y) < 12;
    this.frame = inB ? 'B' : onRoute && p.y < 6 ? 'A' : 'outside';
    this.routeS = onRoute ? hit.sample.s : null;

    // Illumination: progress along the causeway toward the platform.
    const vault = WORLDSVAULT_SPEC.vault;
    const portal = WORLDSVAULT_ROUTE.portal;
    let progress = 0;
    if (inB) {
      const off = WORLDSVAULT_ROUTE.frameBOffset;
      const along = (p.x - (portal.x + off[0])) * portal.dirX + (p.z - (portal.z + off[2])) * portal.dirZ;
      progress = Math.max(0, Math.min(1, along / WORLDSVAULT_ROUTE.causewayLength));
    }
    const illum = vault.illumination;
    const targetRadius = illum.startRadius + (illum.fullRadius - illum.startRadius) * Math.pow(progress, 1.6);
    const targetStrength = inB ? 0.22 + 0.78 * progress : 0;
    const k = 1 - Math.exp(-dt / ILLUM_TAU);
    this.illumProgress += (progress - this.illumProgress) * k;
    this.illumRadius += (targetRadius - this.illumRadius) * k;
    this.illumStrength += (targetStrength - this.illumStrength) * k;
    const ka = 1 - Math.exp(-dt / ACTIVATION_TAU);
    this.activation += (this.activationTarget - this.activation) * ka;
    if (Math.abs(this.activation - this.activationTarget) < 1e-3) this.activation = this.activationTarget;
    if (!this.host.reducedMotion()) this.time = (this.time + Math.min(dt, 0.1)) % 3600;

    const u = this.uniforms;
    u.uPlayer.value.set(p.x, p.y + 1.6, p.z);
    const g = WORLDSVAULT_ROUTE.geodeCenterWorld;
    const pB = WORLDSVAULT_ROUTE.portal;
    const off = WORLDSVAULT_ROUTE.frameBOffset;
    u.uBridgeStart.value.set(pB.x + off[0], pB.y + off[1], pB.z + off[2]);
    u.uBridgeEnd.value.set(g[0], g[1], g[2]);
    u.uIllum.value.set(g[0], g[1], g[2], this.illumRadius);
    u.uIllumStrength.value = this.illumStrength;
    u.uLantern.value.set(this.look.lanternRadius, this.look.lanternStrength);
    // Reduced motion eases the currents into a steady glow (no travelling pulses, no sparks).
    const wantMotion = this.host.reducedMotion() ? 0 : 1;
    this.motion += (wantMotion - this.motion) * (1 - Math.exp(-dt / 0.6));
    if (Math.abs(this.motion - wantMotion) < 1e-3) this.motion = wantMotion;
    u.uFlow2.value.w = this.motion;
    u.uActivation.value = this.activation;
    u.uTime.value = this.time;
    // The plinth's soft key light: present from the first step onto the
    // causeway, growing with the illumination and a little with activation.
    const vy = WORLDSVAULT_ROUTE.portal.y + WORLDSVAULT_ROUTE.frameBOffset[1];
    u.uCentre.value.set(g[0], vy + 6, g[2], this.look.centreLightStrength * this.illumStrength * (1 + 0.2 * this.activation));
  }

  // ── Visual profile ──────────────────────────────────────────────────────

  private syncTier(): void {
    const tier = this.host.qualityTier?.() ?? 'medium';
    if (tier === this.tier) return;
    this.tier = tier;
    this.refreshLook();
  }

  private refreshLook(): void {
    this.look = vaultLookFor(this.tier, this.lookOverrides);
    applyLookUniforms(this.uniforms, this.look);
    if (this.visuals) this.applyCandidate();
  }

  /**
   * Development tuning: override any profile value live (uniforms and optics
   * variants immediately; densities and detail on the next build). Pass
   * nothing to clear all overrides.
   */
  tuneLook(overrides?: Partial<VaultLook>): VaultLook {
    this.lookOverrides = overrides ? { ...this.lookOverrides, ...overrides } : {};
    this.refreshLook();
    return this.look;
  }

  get visualProfile(): VaultLook {
    return this.look;
  }

  /**
   * Development material-comparison lab. 'profile' restores the tier's
   * selection. A: economical optics everywhere. C: internal optics
   * everywhere. B: the cavern's nearby crystals use native
   * MeshPhysicalMaterial transmission (adds the renderer's transmission pass).
   */
  setOpticsCandidate(candidate: OpticsCandidate): void {
    this.candidate = candidate;
    if (this.visuals) this.applyCandidate();
  }

  private applyCandidate(): void {
    const v = this.visuals;
    if (!v) return;
    const c = this.candidate;
    const heroOptics = c === 'A' ? 0 : c === 'C' ? 1 : this.look.heroOptics;
    const fieldOptics = c === 'A' ? 0 : c === 'C' ? 1 : this.look.fieldOptics;
    for (const m of v.crystalMaterials.hero) setCrystalOptics(m, heroOptics, this.look.dispersionTaps);
    for (const m of v.crystalMaterials.field) setCrystalOptics(m, fieldOptics, this.look.dispersionTaps);
    if (c === 'B') {
      v.heroCrystals.material = this.physicalLabMaterial();
    } else if (this.heroMaterial) {
      v.heroCrystals.material = this.heroMaterial;
    }
  }

  /** Candidate B: native quartz-like transmission with a PMREM of a dark Geode light room. */
  private physicalLabMaterial(): THREE.Material {
    if (this.labMaterial) return this.labMaterial;
    const scope = this.scope!;
    let envMap: THREE.Texture | null = null;
    const renderer = this.host.renderer;
    if (renderer) {
      const room = new THREE.Scene();
      const dome = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), new THREE.MeshBasicMaterial({ color: 0x050b18, side: THREE.BackSide }));
      room.add(dome);
      const veinMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x3a9cff).multiplyScalar(2.5) });
      const veins: THREE.Mesh[] = [];
      for (let i = 0; i < 10; i++) {
        const vein = new THREE.Mesh(new THREE.BoxGeometry(60, 0.4, 0.4), veinMat);
        vein.position.set(0, (i - 5) * 6, -40 + (i % 3) * 30);
        vein.rotation.set(i * 0.7, i * 1.3, i * 0.4);
        room.add(vein);
        veins.push(vein);
      }
      const pmrem = new THREE.PMREMGenerator(renderer);
      envMap = scope.track(pmrem.fromScene(room, 0.03)).texture;
      pmrem.dispose();
      dome.geometry.dispose();
      (dome.material as THREE.Material).dispose();
      for (const v of veins) v.geometry.dispose();
      veinMat.dispose();
    }
    const t = this.look.tints[0];
    this.labMaterial = scope.track(new THREE.MeshPhysicalMaterial({
      name: 'worldsvault-lab-physical',
      color: 0xffffff, metalness: 0, roughness: 0.06, transmission: 0.92, ior: this.look.ior, thickness: 1.6,
      attenuationColor: new THREE.Color().setRGB(t[0], t[1], t[2], THREE.LinearSRGBColorSpace), attenuationDistance: 1.4,
      dispersion: 0.3, specularIntensity: 1, envMap, envMapIntensity: 1.3,
      emissive: new THREE.Color().setRGB(0.02, 0.08, 0.2, THREE.LinearSRGBColorSpace),
      flatShading: true,
    }));
    return this.labMaterial;
  }

  telemetry(): WorldsVaultTelemetry {
    return {
      version: SPEC_VERSION,
      state: this.state,
      builds: this.builds,
      releases: this.releases,
      buildMs: { ...this.buildMs },
      longestBuildSliceMs: this.longestSlice,
      triangles: this.visuals?.triangles ?? 0,
      colliders: this.collisionBuild?.world.ownSize ?? 0,
      overlayAttached: this.host.collision.hasOverlay,
      gateClosed: this.gateClosed,
      seamCrossings: { forward: this.forward, back: this.back },
      recoveries: this.recoveries,
      activationTarget: this.activationTarget,
      activation: this.activation,
      illumination: { progress: this.illumProgress, radius: this.illumRadius, strength: this.illumStrength },
      frame: this.frame,
      routeS: this.routeS,
      scopeSize: this.scope?.size ?? 0,
      lastFailure: this.lastFailure,
      look: { tier: this.tier, heroOptics: this.look.heroOptics, fieldOptics: this.look.fieldOptics, candidate: this.candidate, crystals: this.visuals?.crystals ?? 0, motion: this.motion },
    };
  }
}
