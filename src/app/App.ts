import { floorLabelForZone } from '../ui/HUD';
import * as THREE from 'three';
import { Loop, type LoopCallbacks } from './Loop';
import { Diagnostics } from './Diagnostics';
import { RendererHost } from '../render/RendererHost';
import type { EnvironmentKind } from '../render/MuseumEnvironments';
import type { PocketWorldId } from '../world/pocket/types';
import { AdaptiveResolution } from '../render/AdaptiveResolution';
import { detectQualityTier, type QualityTier } from '../render/QualityTiers';
import { loadPreferencesResult, savePreferences, type VisitorPreferences } from '../state/Preferences';
import { Journal } from '../state/Journal';
import { Study } from '../state/Study';
import { VisitThread } from '../state/VisitThread';
import { Lifecycle } from './Lifecycle';
import type { SourceVisitors } from '../world/SourceVisitors';
import type { SupplementaryCases } from '../world/SupplementaryCases';
import type { SourceInstallations } from '../world/SourceInstallations';
import type { SourceArtwork } from '../world/SourceArtwork';
import { registerCuratedAssets, shellUrl, entranceUrl } from '../assets/curatedAssets';
import { registerIslandVisitorAssets } from '../assets/islandVisitorAssets';
import { registerAquaticKitAssets } from '../assets/aquaticKitAssets';
import { registerHotDogManAssets } from '../assets/hotDogManAssets';
import { registerQuaterniusAssets } from '../assets/quaterniusAssets';
import { registerFullWeaselArtifact } from '../assets/fullWeaselArtifact';
import { registerCinemaAssets } from '../assets/cinemaAssets';
import {
  SOURCE_INSTALLATIONS, SOURCE_SUPPLEMENTARY, SOURCE_VISITORS,
} from '../content/sourceParity';
import { EXHIBITS_BY_ID } from '../content/collection.generated';
import { ResourceScope } from '../assets/ResourceScope';
import type { Museum } from '../world/Museum';
import { getMuseumBuildCount } from '../world/museumBuildTracker';
import type { ArrivalGarden } from '../world/ArrivalGarden';
import { canEnterArrival, sampleArrivalCamera } from '../world/ArrivalCamera';
import { Lighting } from '../render/Lighting';
import { AtmosphereDirector } from '../render/AtmosphereDirector';
import { InputManager, touchLookGain } from '../player/Input';
import { PlayerController } from '../player/PlayerController';
import { CameraFeel } from '../player/CameraFeel';
import { zoneAtXYZ, ZONE_BY_ID, isOnFlightPad, exteriorLocationLabel, EXTERIOR_PLAZA_LABEL, ENTRANCE_PORTAL_Z, type ZoneId } from '../world/layout';
import { worldsVaultOptIn } from '../world/worldsvault/optIn';
import { TICKET_KIOSK_ID } from '../world/exterior/TicketKiosk';
import { LIGHTHOUSE_LENS_ID } from '../world/exterior/ExteriorLighthouse';
import { OBSERVATORY_ORRERY_ID } from '../world/exterior/ExteriorObservatory';
import { WEASEL_PIER_GUIDE_ID } from '../world/exterior/WeaselPierGuide';
import { ROOTBOUND_RELIC_ID } from '../world/exterior/ExteriorRootboundHollow';
import { GREENHOUSE_FLOWER_ID, ROOF_FLIGHT_PAD_II_TELEPORT_ID, ROOF_FLIGHT_PAD_II_TELEPORT_CENTER, isOnRooftopFlightPad, ROOF_FLIGHT_PAD_II_LAUNCH_SPEED } from '../world/exterior/rooftopLayout';
import { isInsideObsidianChamber } from '../world/exterior/ObsidianSphereEntrance';
import { isLagoon, LAGOON_OUTLINE, LAND_SUPPORT_Y } from '../world/exterior/IslandSiteLayout';
import { START_POSITION } from '../world/start';
import type { StreamingManager } from '../exhibits/StreamingManager';

const TITLE_PREWARM_MIN_DWELL_MS = 4_000;
import { InteractionManager } from '../interaction/InteractionManager';
import { AudioManager } from '../audio/AudioManager';
import { AssetManager } from '../assets/AssetManager';
import type { DexterSanctuary } from '../exhibits/sanctuary/DexterSanctuary';
import { Sky } from '../world/Sky';
import { Wayfinding } from '../world/Wayfinding';
import type { AmbientVisitors } from '../world/AmbientVisitors';
import type { FlightPadAtmosphere } from '../world/FlightPadAtmosphere';
import { UILayer } from './UILayer';
import { ExteriorWorld } from '../world/exterior/ExteriorWorld';
import type { InteriorWorld } from '../world/InteriorWorld';
import { LongFrameRecorder } from './LongFrameRecorder';
import { SECRETS } from '../content/secrets';
import { SecretsLog } from '../state/Secrets';
import { SecretSpots, isSecretControlId, type SecretFind } from '../world/SecretSpots';
import { Passport } from '../state/Passport';
import { PocketWorldHost } from '../world/pocket/PocketWorldHost';
import { ThirdPersonBoom } from '../world/pocket/thirdPersonBoom';
import { PocketWorldRegistry } from '../world/pocket/PocketWorldRegistry';
import { isPocketPortalControlId, type HostWorldId } from '../world/pocket/types';
import { WorldDirector, type WorldId } from './WorldDirector';
import type { AuthorableSceneRegistry } from '../workshop/AuthorableSceneRegistry';
import { NarrationPlayer } from '../audio/NarrationPlayer';
import { PocketAudio, hasPocketScore } from '../audio/PocketAudio';
import { publishedNarrationCatalog } from '../audio/narrationSources';
import { NarrationTriggers } from './NarrationTriggers';
import { NarrationPreloader } from '../audio/NarrationPreloader';
import { MUSEUM_SCORE_ASSET_ID, MuseumScore } from '../audio/MuseumScore';
import { NARRATION_SCRIPT } from '../content/narrationScript';
import { getAsset } from '../assets/manifest';

export interface AppOptions {
  canvas: HTMLCanvasElement;
  uiRoot: HTMLElement;
  a11yRoot: HTMLElement;
  /**
   * Development pocket-world previews only: keep the passport in memory so a
   * preview completion exercises the real host path without persisting a stamp.
   */
  ephemeralPassport?: boolean;
}

/**
 * Composition root. Owns every shared subsystem, wires them to the single Loop,
 * and maintains the active world context seam.
 *
 * Cold startup is strictly EXTERIOR-FIRST: the island, terrain, shoreline, waters,
 * sky, and outdoor lighting initialize into a real playable world. Interior museum
 * construction (Museum.build(), 35 exhibit mount anchors, installations, visitors)
 * is dynamically deferred and loaded on approach or intent without freezing the app.
 */
const LAGOON_CENTER_X = LAGOON_OUTLINE.reduce((s, [x]) => s + x, 0) / LAGOON_OUTLINE.length;
const LAGOON_CENTER_Z = LAGOON_OUTLINE.reduce((s, [, z]) => s + z, 0) / LAGOON_OUTLINE.length;

const POCKET_ENVIRONMENT_BIOME: Readonly<Record<PocketWorldId, EnvironmentKind>> = {
  W01: 'ocean',
  W02: 'brass',
  W03: 'neon',
  W04: 'gallery',
  W05: 'conservatory',
  W06: 'neon',
  W07: 'brass',
  W08: 'alpine',
  W09: 'brass',
  W10: 'ocean',
  L01: 'gallery',
};

export class App implements LoopCallbacks {
  readonly renderer: RendererHost;
  readonly loop: Loop;
  readonly diagnostics = new Diagnostics();
  private readonly adaptiveResolution = new AdaptiveResolution();
  readonly journal: Journal;
  readonly scope = new ResourceScope('app');
  /**
   * WorldsVault development graybox opt-in (`?worldsvault=1` under `npm run
   * dev` only). Default false; always false in production builds.
   */
  readonly worldsVaultEnabled: boolean;
  readonly wayfinding = new Wayfinding(this.scope);

  readonly exteriorWorld: ExteriorWorld;
  interiorWorld: InteriorWorld | null = null;
  readonly worldDirector: WorldDirector;
  readonly passport: Passport;
  readonly pocketRegistry = new PocketWorldRegistry();
  readonly pocketHost: PocketWorldHost;
  /** Frames over 50 ms, with the world and phase they happened in (local only). */
  readonly longFrames = new LongFrameRecorder(() => ({ world: this.activeWorld, phase: this.worldDirector?.phase ?? 'starting' }));
  sceneRegistry: AuthorableSceneRegistry | null = null;

  readonly lighting: Lighting;
  readonly atmosphere: AtmosphereDirector;
  readonly input: InputManager;
  readonly player: PlayerController;
  private readonly cameraFeel = new CameraFeel();
  readonly interaction = new InteractionManager();
  readonly audio = new AudioManager();
  /**
   * Approved narrator lines, said through `audio` and captioned on the HUD.
   * Never awaited by movement; a missing or failed clip leaves the caption.
   */
  readonly narration: NarrationPlayer = new NarrationPlayer(this.audio, {
    announce: (text, seconds) => this.ui?.hud.announce(text, seconds),
    subtitlesEnabled: () => this.preferences.subtitles,
  }, publishedNarrationCatalog());
  readonly pocketAudio = new PocketAudio(this.narration);
  /** When each narrator line plays (src/content/narrationScript.ts); created with the UI. */
  narrationTriggers: NarrationTriggers | null = null;
  private readonly narrationLookScratch = new THREE.Vector3();
  /** Downloads the wired narration as the museum opens, so it is ready before the visitor can enter. */
  readonly narrationPreloader = new NarrationPreloader(this.audio.assetLoader, (id) => getAsset(id)?.url);
  private narrationPreloadStarted = false;
  /** The museum's background score (src/audio/MuseumScore.ts). */
  readonly museumScore = new MuseumScore(this.audio);
  private entryWaitStartedAt: number | null = null;

  /**
   * Sound and entry. Silent visitors enter at once. With sound on, entry waits until the score
   * is decoded and the route narration downloaded, so both are ready before the visitor can
   * reach a cue. If that takes longer than ENTRY_WAIT_MS from the first attempt, the welcome
   * says the sound isn't ready and offers Try again or Enter without sound; nothing is
   * claimed ready and no delayed audio starts by itself.
   */
  get soundEntryState(): 'silent' | 'ready' | 'waiting' | 'timed-out' {
    if (this.preferences.masterVolume <= 0) return 'silent';
    const route = this.narrationPreloader.status;
    const scoreNeeded = this.preferences.musicVolume > 0;
    if (route !== null && route.failed.length === 0 && (!scoreNeeded || this.museumScore.isReady)) return 'ready';
    if (this.entryWaitStartedAt !== null && performance.now() - this.entryWaitStartedAt > App.ENTRY_WAIT_MS) return 'timed-out';
    return 'waiting';
  }

  get narrationReadyForEntry(): boolean {
    const state = this.soundEntryState;
    return state === 'silent' || state === 'ready';
  }

  /** The visitor tried to enter while the sound was still preparing: the wait limit starts now. */
  noteEntryAttempt(): void {
    this.entryWaitStartedAt ??= performance.now();
  }

  /** "Try again": fetch whatever failed, retry the score, and restart the wait. */
  retrySound(): void {
    this.entryWaitStartedAt = performance.now();
    this.museumScore.retry();
    if (this.preferences.masterVolume > 0) this.audio.start();
    const failed = this.narrationPreloader.status?.failed ?? [];
    if (failed.length) void this.narrationPreloader.preload(failed);
  }

  /** "Enter without sound": this visit continues silently; sound can be raised later in Settings. */
  enterSilently(persist = true): void {
    this.ui.applyPreferences({ masterVolume: 0 }, persist);
  }

  static readonly ENTRY_WAIT_MS = 30_000;

  /**
   * Start downloading the wired lines (once), for every visitor, as soon as the museum is built.
   * A visitor can enter the moment the welcome shows and may turn sound on just before, so waiting
   * for sound would leave the route audio still downloading after entry. Only compressed bytes are
   * held (about 2.8 MB); a line is decoded when it plays. Nothing plays unless sound is on, so silent
   * entry is unchanged.
   */
  ensureNarrationPreload(): void {
    if (this.narrationPreloadStarted) return;
    this.narrationPreloadStarted = true;
    const ids = NARRATION_SCRIPT
      .filter((e) => e.status === 'wired')
      .map((e) => this.narration.assetIdFor(e.id))
      .filter((id): id is string => id !== null);
    // The score first: a sound-on visitor hears it before entering.
    void this.narrationPreloader.preload([MUSEUM_SCORE_ASSET_ID, ...ids]);
  }
  private readonly thirdPersonBoom = new ThirdPersonBoom();
  /** Hidden things to find; saved on this device. */
  readonly secretsLog = new SecretsLog();
  readonly secrets = new SecretSpots(SECRETS, this.secretsLog, (find) => this.presentSecret(find));
  readonly assets = new AssetManager();
  readonly sky: Sky;
  readonly study: Study;
  readonly visitThread: VisitThread;
  lifecycle!: Lifecycle;
  ui!: UILayer;

  /** Zone the visitor is currently standing in. Drives audio and streaming. */
  currentZone: ZoneId = 'plaza';
  /** False while the interior's shaders and geometry are still being prepared off-screen. */
  interiorWorldWarmed: boolean | undefined;
  private exteriorLabel = EXTERIOR_PLAZA_LABEL;
  private zoneWasOutside = true;

  readonly uiRoot: HTMLElement;
  readonly a11yRoot: HTMLElement;

  preferences: VisitorPreferences;

  private disposed = false;
  private developmentTool: { update(dt: number): void; dispose(): void } | null = null;
  private menagerieRuntime: { update(dt: number): void; dispose(): void } | null = null;
  private developerOverlay: { update(): void; dispose(): void } | null = null;
  private workshopUpdate: (() => void) | null = null;
  private museumPlacementsRoot: THREE.Object3D | null = null;
  private workshopCameraOverride: (() => void) | null = null;
  private environmentVisibility: ((zone: ZoneId, deep: boolean, wings: ReadonlySet<string>) => void) | null = null;
  private readonly roomCullingEnabled: boolean;
  private arrivalUpdate: (() => void) | null = null;
  private ambientLoadTimer: number | null = null;
  private gamepadAudioNoticeShown = false;
  private diagnosticSampleElapsed = 0.1;
  private readonly eyePositionScratch: [number, number, number] = [0, 0, 0];
  private readonly cinematicArrivalEnabled: boolean;
  private readonly cinematicArrivalStartMs = performance.now();
  private cinematicArrivalEntered = false;
  private cinematicCameraCancelled = false;
  private interiorLoadingPromise: Promise<InteriorWorld> | null = null;
  /** The interior being built, before it becomes interiorWorld; dispose() stops it. */
  private buildingInterior: InteriorWorld | null = null;
  readonly interiorLoadTelemetry = {
    requestedAtMs: null as number | null,
    moduleLoadedAtMs: null as number | null,
    buildStartedAtMs: null as number | null,
    buildCompletedAtMs: null as number | null,
    buildStageMs: {} as Record<string, number>,
    entranceReadyAtMs: null as number | null,
    transitionCommittedAtMs: null as number | null,
    firstInteriorFrameAtMs: null as number | null,
    lastFailure: null as string | null,
  };

  /**
   * The visitor's admission ticket. Admission replaces the old "Enter the
   * museum" button: the interior is prepared while the ticket prints, so the
   * load is hidden behind the kiosk. `?qa=1`/`?edit` sessions start holding
   * one so automated walks are not blocked; set it to null to test the gate.
   */
  ticket: { readonly number: string; readonly date: string; readonly issuedAtMs: number } | null = null;

  get isRoomCullingEnabled(): boolean {
    return this.roomCullingEnabled;
  }

  constructor(opts: AppOptions) {
    this.passport = new Passport(opts.ephemeralPassport ? null : undefined);
    this.uiRoot = opts.uiRoot;
    this.a11yRoot = opts.a11yRoot;
    const query = new URLSearchParams(window.location.search);
    this.cinematicArrivalEnabled = !query.has('qa') && !query.has('edit');
    if (!this.cinematicArrivalEnabled) this.ticket = App.printTicket();
    // Workshop must see all authorable objects even when editing far-away bays.
    const workshopMode = import.meta.env.DEV && query.has('edit');
    this.worldsVaultEnabled = worldsVaultOptIn(window.location.search);
    this.roomCullingEnabled = !workshopMode;

    registerCuratedAssets();
    registerQuaterniusAssets();
    registerHotDogManAssets();
    registerIslandVisitorAssets();
    registerAquaticKitAssets();
    registerFullWeaselArtifact();
    registerCinemaAssets();
    if (typeof document !== 'undefined') {
      document.documentElement.style.setProperty('--reliquary-shell', `url(${shellUrl})`);
      document.documentElement.style.setProperty('--reliquary-entrance', `url(${entranceUrl})`);
      document.documentElement.classList.add('reliquary-shell');
    }
    const loaded = loadPreferencesResult();
    this.preferences = loaded.preferences;
    this.audio.setVolumes(this.preferences.masterVolume, this.preferences.ambienceVolume, this.preferences.musicVolume);
    this.journal = new Journal();
    this.visitThread = new VisitThread();
    this.study = new Study(() => new Set([
      ...SOURCE_INSTALLATIONS.map((i) => i.id),
      ...SOURCE_SUPPLEMENTARY.map((s) => s.id),
      ...SOURCE_VISITORS.map((v) => v.id),
      ...EXHIBITS_BY_ID.keys(),
    ]));
    if (loaded.notice) this.journal.recoveryNotice = loaded.notice;

    const tier: QualityTier =
      this.preferences.quality === 'auto' ? detectQualityTier() : this.preferences.quality;

    this.renderer = new RendererHost(opts.canvas, tier);
    this.renderer.camera.fov = this.preferences.fieldOfView;
    this.renderer.camera.updateProjectionMatrix();

    document.documentElement.style.setProperty('--ui-scale', String(this.preferences.uiScale));

    // Exterior world context: island terrain, shoreline, water, lanterns, and outdoor collider
    this.exteriorWorld = new ExteriorWorld(this.renderer.quality.tier, this.assets);
    this.renderer.scene.add(this.exteriorWorld.root);
    this.exteriorWorld.livingMuseum.connect(this.passport);
    this.exteriorWorld.root.add(this.wayfinding.group);
    this.secrets.attachObjects('exterior', this.exteriorWorld.root, this.exteriorWorld.scope,
      (id, control) => this.interaction.register(id, control));
    const kiosk = this.exteriorWorld.ticketKiosk.build(() => this.issueTicket(), () => Boolean(this.ticket));
    this.exteriorWorld.root.add(kiosk.group);
    this.interaction.register(TICKET_KIOSK_ID, kiosk.control);
    if (this.ticket) this.exteriorWorld.ticketKiosk.markIssued();
    this.interaction.register(
      ROOTBOUND_RELIC_ID,
      this.exteriorWorld.rootboundHollow.getRelicControl((message) => this.ui.hud.announce(message, 8)),
    );

    this.sky = new Sky(this.scope);
    this.renderer.scene.add(this.sky.mesh);

    this.lighting = new Lighting(this.scope, this.renderer.quality);
    this.renderer.scene.add(this.lighting.group);

    // Fog color matches the sky's horizon
    this.renderer.scene.fog = new THREE.Fog(this.sky.horizon.getHex(), 70, 300);
    this.atmosphere = new AtmosphereDirector(this.renderer.scene, this.renderer.renderer);

    this.input = new InputManager(opts.canvas);
    this.player = new PlayerController(this.exteriorWorld.collision, this.input);
    this.player.teleport(this.exteriorWorld.spawnPosition, this.exteriorWorld.spawnYaw);

    this.worldDirector = new WorldDirector(this);
    this.pocketHost = new PocketWorldHost({
      registry: this.pocketRegistry, passport: this.passport, worldDirector: this.worldDirector,
      scene: this.scene, camera: this.camera, sky: this.sky, lighting: this.lighting,
      getMuseumPlacementsRoot: () => this.museumPlacementsRoot,
      exteriorWorld: this.exteriorWorld, getInteriorWorld: () => this.interiorWorld,
      player: this.player, input: this.input, interaction: this.interaction, audio: this.audio,
      assets: this.assets, getQuality: () => this.renderer.quality,
      isContextLost: () => this.renderer.isContextLost,
      canEnter: () => !workshopMode && (!this.cinematicArrivalEnabled || this.arrivalEntered),
      getCurrentZone: () => this.currentZone,
      setCurrentZone: (zone) => { this.currentZone = zone; },
      reducedMotion: () => this.preferences.reducedMotion,
      announce: (message, seconds) => this.ui?.hud.announce(message, seconds),
      getTransitionController: () => this.ui?.pocketTransition ?? null,
      onPocketStateChange: () => {
        this.pocketAudio.sync(this.pocketHost.activeWorldId);
        if (!this.pocketHost.isActive) {
          this.narrationTriggers?.resetAbsenceTimers();
          this.exteriorWorld.weaselPierGuide.group.visible = this.pocketRegistry.isPlayable('W10', this.passport);
        }
        this.ui?.syncPocketState();
      },
      sayNarration: (clip) => this.pocketAudio.cue(clip),
      onEarnedReturn: (outcome) => this.ui?.presentEarnedReturn(outcome),
    });
    this.registerPocketAnchors();
    this.longFrames.start();
    this.adaptiveResolution.setBasePixelRatio(this.renderer.basePixelRatio);

    // File-backed loaders
    this.assets.attachRenderer(this.renderer.renderer);

    this.input.on('interact', () => {
      const focusId = this.interaction.currentFocus?.exhibitId;
      if (!this.input.uiCaptured && this.interaction.activate()) {
        this.recordInteractionVisit(focusId);
        if (this.preferences.masterVolume > 0) this.audio.start();
        this.audio.tick();
      }
    });

    this.loop = new Loop(this);
    const cap = this.preferences.frameCap;
    this.loop.setFrameCap(cap === '30' ? 30 : cap === '60' ? 60 : 0);
    this.ui = new UILayer(this);
    // eslint-disable-next-line @typescript-eslint/no-this-alias -- getters below read live App state
    const app = this;
    this.narrationTriggers = new NarrationTriggers({
      narration: this.narration,
      get isOutside() { return app.isOutside; },
      get currentZone() { return app.currentZone; },
      player: this.player,
      input: this.input,
      cameraForwardXZ: () => {
        const d = this.camera.getWorldDirection(this.narrationLookScratch);
        const len = Math.hypot(d.x, d.z) || 1;
        return [d.x / len, d.z / len];
      },
      get interactionExhibitId() { return app.interaction.currentFocus?.exhibitId ?? null; },
      get hotDogServes() { return app.exteriorWorld.rooftop.hotDogMan.serveCount; },
      get filmState() { return app.interiorWorld?.cinema?.playback.snapshot().state ?? null; },
      get resolutionAtFloor() { return app.adaptiveResolution.currentScale <= app.adaptiveResolution.minimumScale + 1e-3; },
      get shootingStar() { return app.exteriorWorld.nightSkyLife.starPosition; },
      cameraForward: () => {
        const d = this.camera.getWorldDirection(this.narrationLookScratch);
        return [d.x, d.y, d.z];
      },
      get reducedMotion() { return app.preferences.reducedMotion; },
      get fishCentres() { return app.exteriorWorld.wildlife.fishCentres; },
      beamPoints: () => this.exteriorWorld.lighthouse.beamPoints(),
      get uiOpen() { return app.input.uiCaptured; },
      get inputMode() { return app.input.touchActive ? 'touch' as const : 'keyboard' as const; },
    });
    this.ensureNarrationPreload();
    // Browser audio & fullscreen unlock: a visitor whose saved sound/fullscreen is on starts on their
    // first key, click or touch (browsers refuse audio and fullscreen before a gesture).
    const onFullscreenChange = () => { if (!this.disposed) this.renderer.resize(); };
    if (typeof document !== 'undefined') {
      document.addEventListener('fullscreenchange', onFullscreenChange);
      this.removeFullscreenListener = () => document.removeEventListener('fullscreenchange', onFullscreenChange);
    }
    const removeUnlock = () => {
      for (const type of ['keydown', 'pointerdown', 'touchstart'] as const) window.removeEventListener(type, unlock, true);
    };
    const unlock = (event: Event) => {
      removeUnlock();
      this.removeAudioUnlock = null;
      if (this.disposed) return;
      if (this.preferences.masterVolume > 0) this.audio.start();
      if (
        this.preferences.fullscreen
        && typeof document !== 'undefined'
        && !document.fullscreenElement
        && (event.type !== 'pointerdown' || this.input.uiCaptured)
      ) {
        void this.requestFullscreen();
      }
    };
    this.removeAudioUnlock = removeUnlock;
    for (const type of ['keydown', 'pointerdown', 'touchstart'] as const) window.addEventListener(type, unlock, true);
    this.lifecycle = new Lifecycle(this.loop, this.input, this.renderer, () => this.preferences, (message) => {
      this.ui.hud.announce(message);
    }, () => !this.ui.fullWeasel.isOpen, (reason) => {
      this.pocketHost.abortPendingEntry();
      if (reason === 'contextlost') this.pocketHost.exit({ reason: 'abort', viaVhsRewind: false });
      // A half-spoken line is not resumed later: it stops now; its caption fades on its own.
      this.narration.stop();
      if (reason !== 'hidden' || this.preferences.autoPauseOnBlur) {
        this.audio.suspendForLifecycle(reason);
      }
    }, (reason) => {
      this.audio.resumeFromLifecycle(reason);
      if (reason === 'visible') this.narrationTriggers?.returnFromHidden();
    });
  }

  private w04AnchorObject: THREE.Object3D | null = null;

  /**
   * Interior exhibits stream in and out, so their pocket anchors register with
   * the exhibit's own controls and release with them. E19 DexTilt's desktop
   * display (not one of its controls) becomes the W04 anchor; the exhibit's
   * phone and manual controls are untouched.
   */
  attachExhibitPocketAnchor(exhibitId: string, control: import('../exhibits/contract').ExhibitControl): (() => void) | null {
    if (exhibitId !== 'E19') return null;
    const display = control.object.parent?.getObjectByName('dextilt-desktop-display') ?? null;
    if (!display || this.w04AnchorObject === display) return null;
    this.w04AnchorObject = display;
    const announce = (message: string) => this.ui.hud.announce(message, 8);
    const off = this.interaction.register('pocket-portal:w04', this.pocketHost.createAnchorControl('W04', display, {
      dormantLabel: 'Watch the Desktop Rhythm',
      dormantDescription: 'The desktop the phone drives, answering each gesture.',
      dormantActivate: () => announce('The E19 display holds a steady rhythm. Digital Beat World (W04) is not open yet.'),
      activeLabel: 'Enter Digital Beat World Preview',
      activeDescription: 'Step into the rhythm behind the desktop and build a route from beats.',
      liveReturnAnchor: () => this.pocketHost.captureHostAnchor(),
    }));
    return () => {
      off();
      if (this.w04AnchorObject === display) this.w04AnchorObject = null;
    };
  }

  /**
   * W07's anchor is the interior test-lab door at the back of the Local
   * Systems wing; it registers with the interior that built it and releases
   * with it.
   */
  attachTestLabAnchor(object: THREE.Object3D): () => void {
    return this.interaction.register('pocket-portal:w07', this.pocketHost.createAnchorControl('W07', object, {
      dormantLabel: 'Inspect the Test Lab Door',
      dormantDescription: 'A sealed testing lab behind calibration glass, still under construction at the back of the Local Systems wing.',
      activeLabel: 'Enter Portal Slingshot Trials Preview',
      activeDescription: 'Press the lab button and step into the portal trials.',
      liveReturnAnchor: () => this.pocketHost.captureHostAnchor(),
    }));
  }

  private registerPocketAnchors(): void {
    const announce = (message: string) => this.ui.hud.announce(message, 8);
    this.interaction.register(WEASEL_PIER_GUIDE_ID, {
      object: this.exteriorWorld.weaselPierGuide.target,
      label: 'Ask the wind guide about the wild island',
      activate: () => {
        if (this.pocketRegistry.isPlayable('W10', this.passport)) void this.pocketHost.requestEntry('W10', this.pocketHost.captureHostAnchor());
      },
    });
    // A second, independent rooftop destination retains W06 at its console.
    const wildernessSignal = new THREE.Mesh(
      this.exteriorWorld.scope.track(new THREE.IcosahedronGeometry(0.55, 1)),
      this.exteriorWorld.scope.track(new THREE.MeshStandardMaterial({ color: 0x5c9a67, emissive: 0x234c2b, emissiveIntensity: 0.6 })),
    );
    wildernessSignal.name = 'flight-pad-ii-wilderness-destination';
    wildernessSignal.position.set(ROOF_FLIGHT_PAD_II_TELEPORT_CENTER[0] + 1.8, ROOF_FLIGHT_PAD_II_TELEPORT_CENTER[1] + 1.3, ROOF_FLIGHT_PAD_II_TELEPORT_CENTER[2]);
    this.exteriorWorld.root.add(wildernessSignal);
    this.interaction.register('pocket-portal:w10-roof', this.pocketHost.createAnchorControl('W10', wildernessSignal, {
      dormantLabel: 'Inspect Wilderness Destination',
      activeLabel: 'Enter Breath of the Weasel Preview',
      liveReturnAnchor: () => this.pocketHost.captureHostAnchor(),
    }));
    this.interaction.register(LIGHTHOUSE_LENS_ID, this.pocketHost.createAnchorControl('L01', this.exteriorWorld.lighthouse.getLensControl(announce).object, {
      dormantLabel: 'Inspect Lighthouse Lens (L01 dormant)',
      dormantActivate: () => announce('The Lighthouse at World\'s End (L01) is not open yet.'),
      activeLabel: 'Enter Lighthouse at World\'s End Preview',
      liveReturnAnchor: () => this.pocketHost.captureHostAnchor(),
    }));
    this.interaction.register(OBSERVATORY_ORRERY_ID, this.pocketHost.createAnchorControl('W09', this.exteriorWorld.observatory.getOrreryControl(announce).object, {
      dormantLabel: 'Inspect Broken Orrery (W09 dormant)',
      dormantActivate: () => announce('The Museum Between Seconds (W09) is not open yet.'),
      activeLabel: 'Enter The Museum Between Seconds Preview',
      liveReturnAnchor: () => this.pocketHost.captureHostAnchor(),
    }));
    const fernControl = this.exteriorWorld.getFernPortalControl(announce);
    this.interaction.register('pocket-portal:w02', this.pocketHost.createAnchorControl('W02', fernControl.object, {
      dormantLabel: fernControl.label,
      dormantDescription: fernControl.description,
      dormantActivate: fernControl.activate,
      activeLabel: 'Enter Prehistoric Fern Island Preview',
      activeDescription: 'Explore the ancient island and its root crossing.',
      liveReturnAnchor: () => this.pocketHost.captureHostAnchor(),
    }));
    const gnomonControl = this.exteriorWorld.getSundialPortalControl(announce);
    this.interaction.register('pocket-portal:w03', this.pocketHost.createAnchorControl('W03', gnomonControl.object, {
      dormantLabel: gnomonControl.label,
      dormantDescription: gnomonControl.description,
      dormantActivate: gnomonControl.activate,
      activeLabel: 'Enter Clockwork Sundial Preview',
      activeDescription: 'Cross the turning machine beneath the sundial and free the captive sunrise.',
      liveReturnAnchor: () => this.pocketHost.captureHostAnchor(),
    }));
    const raindropControl = this.exteriorWorld.getRaindropPortalControl(announce);
    this.interaction.register('pocket-portal:w08', this.pocketHost.createAnchorControl('W08', raindropControl.object, {
      dormantLabel: raindropControl.label,
      dormantDescription: raindropControl.description,
      dormantActivate: raindropControl.activate,
      activeLabel: 'Enter World Inside a Raindrop Preview',
      activeDescription: 'Step through the surface of the suspended raindrop.',
      liveReturnAnchor: () => this.pocketHost.captureHostAnchor(),
    }));
    const lagoonControl = this.exteriorWorld.getLagoonPortalControl(announce);
    this.interaction.register('pocket-portal:w01', this.pocketHost.createAnchorControl('W01', lagoonControl.object, {
      dormantLabel: lagoonControl.label,
      dormantDescription: lagoonControl.description,
      dormantActivate: lagoonControl.activate,
      activeLabel: 'Dive into Lagoon Depths',
      activeDescription: 'Enter W01: The Great Ocean Procession',
      liveReturnAnchor: () => this.pocketHost.captureHostAnchor(),
    }));
    for (const [id, control] of this.exteriorWorld.rooftop.getControls(announce)) {
      if (id === GREENHOUSE_FLOWER_ID) this.interaction.register(id, this.pocketHost.createAnchorControl('W05', control.object, {
        dormantLabel: control.label, dormantDescription: control.description, dormantActivate: control.activate,
        activeLabel: 'Enter Impossible Greenhouse Preview',
        activeDescription: 'Step through the conservatory flower into a glasshouse far larger inside.',
        liveReturnAnchor: () => this.pocketHost.captureHostAnchor(),
      }));
      else if (id === ROOF_FLIGHT_PAD_II_TELEPORT_ID) this.interaction.register(id, {
        ...control,
        label: () => this.pocketRegistry.isPlayable('W06', this.passport) ? 'Enter Skyborne Gardens Preview' : 'Inspect Flight Pad II Console',
        activate: () => {
          // W06 returns to the console it was entered from, on the rooftop.
          if (this.pocketRegistry.isPlayable('W06', this.passport)) void this.pocketHost.requestEntry('W06', this.pocketHost.captureHostAnchor());
          else control.activate();
        },
      });
      else this.interaction.register(id, control);
    }
  }

  recordInteractionVisit(id = this.interaction.currentFocus?.exhibitId): void {
    // Cinema seats, boards, dormant world anchors, the Rootbound relic, and rooftop interactables are not exhibits: keep out of visit journal.
    if (
      !id
      || isSecretControlId(id)
      || id === TICKET_KIOSK_ID
      || this.pocketHost.isActive
      || isPocketPortalControlId(id)
      || id === ROOTBOUND_RELIC_ID
      || id.startsWith('cinema-')
      || id.startsWith('rooftop-')
    ) return;
    this.journal.markVisited(id);
    this.visitThread.recordVisit(id);
  }

  /**
   * Dynamically loads and builds the interior museum world context.
   * Safe to call multiple times; returns the existing promise or instance.
   */
  async ensureInteriorLoaded(): Promise<InteriorWorld> {
    if (this.interiorWorld) return this.interiorWorld;
    if (this.interiorLoadingPromise) return this.interiorLoadingPromise;
    this.assertNotDisposed();
    this.worldDirector.interiorImportStarted = true;
    const telemetry = this.interiorLoadTelemetry;
    telemetry.requestedAtMs = performance.now();
    telemetry.buildStageMs = {};
    telemetry.lastFailure = null;
    const load = (async () => {
      let interior: InteriorWorld | null = null;
      try {
        const { InteriorWorld } = await import('../world/InteriorWorld');
        this.assertNotDisposed();
        telemetry.moduleLoadedAtMs = performance.now();
        telemetry.buildStartedAtMs = performance.now();
        interior = new InteriorWorld(this);
        this.buildingInterior = interior;
        await interior.buildCooperatively();
        this.assertNotDisposed();
        telemetry.buildCompletedAtMs = performance.now();
        this.interiorWorld = interior;
        interior.root.visible = this.activeWorld === 'interior';
        interior.setActive(this.activeWorld === 'interior');
        this.renderer.scene.add(interior.root);
        this.interiorWorldWarmed = false;
        this.interiorWarmPromise = this.renderer.warmWorld(interior.root)
          .catch((error) => console.warn('[App] interior warm-up incomplete', error))
          .finally(() => { this.interiorWorldWarmed = true; });
        this.worldDirector.interiorConstructed = true;
        this.scheduleAmbientPopulation(true);
        return interior;
      } catch (error) {
        interior?.dispose();
        telemetry.lastFailure = error instanceof Error ? error.message : String(error);
        throw error;
      } finally {
        this.buildingInterior = null;
      }
    })();
    this.interiorLoadingPromise = load;
    try {
      return await load;
    } catch (error) {
      if (this.interiorLoadingPromise === load) this.interiorLoadingPromise = null;
      throw error;
    }
  }

  private assertNotDisposed(): void {
    if (this.disposed) throw new Error('App disposed during interior preparation');
  }

  // ── Backward-compatible property accessors ────────────────────────────────

  /** WorldsVault development graybox context (null unless opted in and the interior exists). */
  get worldsVault(): import('../world/worldsvault/WorldsVaultContext').WorldsVaultContext | null {
    return this.interiorWorld?.worldsVault ?? null;
  }

  get museum(): Museum | undefined {
    return this.interiorWorld?.museum;
  }

  get streaming(): StreamingManager | undefined {
    return this.interiorWorld?.streaming;
  }

  get sanctuary(): DexterSanctuary | undefined {
    return this.interiorWorld?.sanctuary;
  }

  get visitors(): AmbientVisitors | undefined {
    return this.interiorWorld?.visitors;
  }

  get flightPadAtmosphere(): FlightPadAtmosphere | undefined {
    return this.interiorWorld?.flightPadAtmosphere;
  }

  get sourceVisitors(): SourceVisitors | undefined {
    return this.interiorWorld?.sourceVisitors;
  }

  get supplementary(): SupplementaryCases | undefined {
    return this.interiorWorld?.supplementary;
  }

  get sourceInstallations(): SourceInstallations | undefined {
    return this.interiorWorld?.sourceInstallations;
  }

  get sourceArtwork(): SourceArtwork | undefined {
    return this.interiorWorld?.sourceArtwork;
  }

  get arrivalGarden(): ArrivalGarden {
    return this.exteriorWorld.arrivalGarden;
  }

  // ── Active World & Telemetry Accessors ────────────────────────────────────

  get activeWorld(): WorldId {
    return this.worldDirector.activeWorld;
  }

  /** Museum-only editor and navigation consumers retain their two-world contract. */
  get museumWorld(): HostWorldId {
    return this.worldDirector.museumWorld;
  }

  set activeWorld(val: WorldId) {
    this.worldDirector.activeWorld = val;
  }

  async switchToInterior(): Promise<boolean> {
    return this.worldDirector.switchToInterior();
  }

  switchToExterior(): boolean {
    return this.worldDirector.switchToExterior();
  }

  get interiorConstructed(): boolean {
    return this.worldDirector.interiorConstructed;
  }

  get interiorImportStarted(): boolean {
    return this.worldDirector.interiorImportStarted;
  }

  get exteriorReady(): boolean {
    return this.worldDirector.exteriorReady;
  }

  get firstExteriorInteractiveMs(): number {
    return this.worldDirector.firstExteriorInteractiveMs;
  }

  get museumBuildCount(): number {
    return getMuseumBuildCount();
  }

  /** Human-readable name of the space the visitor is in. */
  get zoneLabel(): string {
    if (this.isOutside) return this.exteriorLabel;
    return ZONE_BY_ID.get(this.currentZone)?.label ?? this.currentZone;
  }

  /** True while the visitor is in the exterior world. Interior zones are never reported then. */
  get isOutside(): boolean {
    return this.worldDirector.activeWorld === 'exterior';
  }

  /** The exhibit the visitor is currently standing in, if any. */
  get currentExhibitId(): string | null {
    const focus = this.interaction.currentFocus;
    if (focus) return focus.exhibitId;
    return this.streaming?.nearestActiveId(this.player.writeEyePosition(this.eyePositionScratch), 100) ?? null;
  }

  get scene(): THREE.Scene {
    return this.renderer.scene;
  }

  get camera(): THREE.PerspectiveCamera {
    return this.renderer.camera;
  }

  get titlePrewarmStatus() {
    return {
      minimumDwellMs: TITLE_PREWARM_MIN_DWELL_MS,
      ...(this.interiorWorld?.streaming?.entrancePrewarmStatus ?? {
        ready: true,
        ids: ['E32', 'E33', 'E30', 'E31'],
        total: 4,
        criticalTotal: 2,
        startedAtMs: this.cinematicArrivalStartMs,
      }),
    };
  }

  get arrivalReady(): boolean {
    if (!this.cinematicArrivalEnabled || this.cinematicArrivalEntered) return true;
    const status = this.titlePrewarmStatus;
    const elapsed = Math.max(0, performance.now() - (status.startedAtMs ?? this.cinematicArrivalStartMs));
    return canEnterArrival(elapsed, status.minimumDwellMs, status.ready);
  }

  get arrivalEntered(): boolean {
    return this.cinematicArrivalEntered;
  }

  private static printTicket(): { number: string; date: string; issuedAtMs: number } {
    const number = String(1000 + Math.floor(Math.random() * 9000));
    const date = new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
    return { number, date, issuedAtMs: performance.now() };
  }

  /**
   * Take a ticket at the kiosk. Printing starts the interior's preparation,
   * so by the time the visitor reaches the doors the galleries are open.
   */
  issueTicket(): boolean {
    if (this.ticket) return false;
    this.ticket = App.printTicket();
    this.exteriorWorld.ticketKiosk.markIssued();
    this.audio.tick(880);
    void this.worldDirector.prepareInterior().catch(() => undefined);
    return true;
  }

  /** Close the welcome without the readiness gate: the ticket now carries it. */
  dismissArrival(): void {
    this.cinematicArrivalEntered = true;
    this.cinematicCameraCancelled = true;
    this.onArrivalEntered();
  }

  enterArrival(): boolean {
    if (!this.arrivalReady || !this.narrationReadyForEntry) return false;
    this.cinematicArrivalEntered = true;
    this.cinematicCameraCancelled = true;
    this.onArrivalEntered();
    return true;
  }

  /** Script line arr-01 plays "first arrival, after the title screen", once per visit. */
  private onArrivalEntered(): void {
    this.narrationTriggers?.arrive();
  }

  setQuality(tier: QualityTier | 'auto'): void {
    this.preferences.quality = tier;
    this.renderer.setQuality(tier === 'auto' ? detectQualityTier() : tier);
    this.adaptiveResolution.reset();
    this.adaptiveResolution.setBasePixelRatio(this.renderer.basePixelRatio);
    const radius = this.renderer.quality.exhibitStreamRadius;
    this.streaming?.setRadii(radius + 14, radius + 30, radius);
    this.exteriorWorld.setQuality(this.renderer.quality.tier);
    this.scheduleAmbientPopulation(false);
    savePreferences(this.preferences);
  }

  /**
   * The exterior shares X/Z with the interior plan, so outside the visitor is
   * told which side of the building they are on, never an interior zone.
   */
  /** Floor named in the last spoken location, so a floor change is said aloud. */
  private announcedFloor: string | null = null;

  private updateLocationAnnouncement(eye: readonly [number, number, number], zoneChanged: boolean): void {
    const outside = this.isOutside;
    const worldChanged = outside !== this.zoneWasOutside;
    this.zoneWasOutside = outside;
    if (outside) {
      const label = exteriorLocationLabel(eye[0], this.player.position.y + 0.1, eye[2]);
      if (label === this.exteriorLabel && !worldChanged) return;
      this.exteriorLabel = label;
      this.ui?.mirror.announce(worldChanged ? `Entering ${label}.` : `${label}.`);
    } else if (zoneChanged || worldChanged) {
      const floor = floorLabelForZone(this.currentZone);
      this.ui?.mirror.announce(locationAnnouncement(this.zoneLabel, floor, this.announcedFloor));
      this.announcedFloor = floor;
    }
  }

  private presentSecret({ secret, found, total }: SecretFind): void {
    const quiet = Boolean(secret.quiet);
    this.ui?.hud.showSecret(secret.title, secret.line, found, total, quiet);
    this.ui?.mirror.announce(`${quiet ? 'Found' : 'Secret found'}: ${secret.title}. ${secret.line} ${found} of ${total} secrets found.`);
    if (!quiet) this.audio.secretChime();
  }

  private interiorWarmPromise: Promise<void> | null = null;
  private ambientPreloadPromise: Promise<void> | null = null;

  private yieldForAmbient(): Promise<void> {
    return this.renderer.waitForNextFrame(() => this.loop.isRunning && !this.disposed);
  }

  /** Begin off-screen ambient visitor preloading only after entering the interior. */
  onInteriorEntered(): void {
    const target = this.interiorWorld;
    if (!target || this.ambientPreloadPromise) return;
    this.ambientPreloadPromise = (async () => {
      await this.interiorWarmPromise;
      if (this.disposed || this.interiorWorld !== target) return;
      await this.preloadAmbientVisitors(target);
    })();
  }

  private async preloadAmbientVisitors(interior: InteriorWorld): Promise<void> {
    if (this.renderer.quality.ambientVisitors <= 0) return;
    try {
      const yieldFrame = () => this.yieldForAmbient();
      for (const prototype of await interior.visitors.preloadPrototypes(this.assets, yieldFrame)) {
        if (this.disposed || this.interiorWorld !== interior) return;
        await this.renderer.prewarmObject(prototype);
        if (this.disposed || this.interiorWorld !== interior) return;
        await this.renderer.uploadObject(prototype);
        await yieldFrame();
      }
    } catch (error) {
      // setPopulation reports a real failure when it runs; this is only a head start.
      console.warn('[App] ambient visitor preload skipped', error);
    }
  }

  private scheduleAmbientPopulation(announceFailure: boolean): void {
    if (!this.interiorWorld) return;
    if (this.ambientLoadTimer !== null) window.clearTimeout(this.ambientLoadTimer);

    const started = performance.now();
    const titleWindowEnds = started + TITLE_PREWARM_MIN_DWELL_MS;
    const fallbackDeadline = titleWindowEnds + 4_000;
    const tryPopulate = (): void => {
      const now = performance.now();
      const prewarm = this.streaming?.telemetry;
      const allEntranceTargetsWarm = prewarm
        && prewarm.prewarmTotal > 0 && prewarm.prewarmWarmed === prewarm.prewarmTotal;
      const titleWindowSpent = now >= titleWindowEnds;
      const interiorVisible = this.activeWorld === 'interior';
      const safeToPopulate = this.interiorWorldWarmed && (Boolean(allEntranceTargetsWarm)
        || (interiorVisible && titleWindowSpent));

      if (!interiorVisible || !this.interiorWorldWarmed || (!safeToPopulate && now < fallbackDeadline)) {
        this.ambientLoadTimer = window.setTimeout(tryPopulate, interiorVisible ? 200 : 500);
        return;
      }
      this.ambientLoadTimer = null;
      const target = this.interiorWorld;
      if (target && interiorVisible) {
        const yieldFrame = () => this.yieldForAmbient();
        this.onInteriorEntered();
        void (this.ambientPreloadPromise ?? Promise.resolve())
          .then(() => {
            if (this.disposed || this.interiorWorld !== target || this.activeWorld !== 'interior') return;
            return target.visitors.setPopulation(this.assets, this.renderer.quality.ambientVisitors, yieldFrame);
          })
          .catch((error) => {
            console.error('Ambient visitors unavailable; no placeholder crowd was created.', error);
            if (announceFailure) this.ui.hud.announce('Ambient visitors are unavailable on this device.');
          });
      }
    };

    this.ambientLoadTimer = window.setTimeout(tryPopulate, 250);
  }

  start(): void {
    this.loop.start();
  }

  stop(): void {
    this.loop.stop();
  }

  resumeFromEmbedded(): void {
    if (this.disposed || typeof document !== 'undefined' && document.hidden
      || this.renderer.isContextLost || this.lifecycle?.isSuspended) return;
    this.audio.resumeFromLifecycle('embedded');
    this.loop.start();
  }

  setArrivalUpdate(update: (() => void) | null): void {
    this.arrivalUpdate = update;
  }

  setWorkshopCameraOverride(update: (() => void) | null): void {
    this.workshopCameraOverride = update;
  }

  attachMuseumPlacements(root: THREE.Object3D): void {
    this.museumPlacementsRoot = root;
    this.scene.add(root);
  }

  setWorkshopUpdate(update: (() => void) | null): void {
    this.workshopUpdate = update;
  }

  setDevelopmentTool(tool: { update(dt: number): void; dispose(): void }): void {
    if (this.disposed) { tool.dispose(); return; }
    this.developmentTool?.dispose();
    this.developmentTool = tool;
  }

  setMenagerieRuntime(runtime: { update(dt: number): void; dispose(): void }): void {
    if (this.disposed) { runtime.dispose(); return; }
    this.menagerieRuntime?.dispose();
    this.menagerieRuntime = runtime;
  }

  setDeveloperOverlay(tool: { update(): void; dispose(): void }): void {
    if (this.disposed) { tool.dispose(); return; }
    this.developerOverlay?.dispose();
    this.developerOverlay = tool;
  }

  setDevSkyTimeOfDay(hour: number | null): void {
    const preview = this.sky.setTimeOfDay(hour);
    this.lighting.setSkyPreview(preview);
    if (this.renderer.scene.fog instanceof THREE.Fog) {
      this.renderer.scene.fog.color.copy(this.sky.horizon);
    }
    this.renderer.requestShadowUpdate();
  }

  setEnvironmentVisibility(update: ((zone: ZoneId, deep: boolean, wings: ReadonlySet<string>) => void) | null): void {
    this.environmentVisibility = update;
  }

  // ── LoopCallbacks ─────────────────────────────────────────────────────────

  lastAnnouncement = '';

  announce(exhibitId: string, message: string): void {
    this.lastAnnouncement = message;
    for (const fn of this.announceListeners) fn(exhibitId, message);
  }

  private readonly announceListeners = new Set<(exhibitId: string, message: string) => void>();

  onAnnounce(fn: (exhibitId: string, message: string) => void): () => void {
    this.announceListeners.add(fn);
    return () => this.announceListeners.delete(fn);
  }

  fixedUpdate(dt: number): void {
    if (
      !this.player.flightMode
      && !this.player.isGuidedTransport
      && !this.player.isFrozen
      && !this.player.isSeated
      && !this.input.uiCaptured
      && this.player.grounded
    ) {
      if (
        this.activeWorld === 'interior'
        && isOnFlightPad(this.player.position.x, this.player.position.z, this.player.position.y)
      ) {
        this.player.enterFlight();
        this.ui?.hud.announce('Launched. Fly with W/A/S/D and look. Shift for speed. Land to walk again.');
      } else if (
        this.activeWorld === 'exterior'
        && !this.preferences.reducedMotion
        && isOnRooftopFlightPad(this.player.position.x, this.player.position.y, this.player.position.z)
      ) {
        this.player.enterFlight(ROOF_FLIGHT_PAD_II_LAUNCH_SPEED);
        this.ui?.hud.announce('Launched from Flight Pad II. Fly with W/A/S/D and look. Shift for speed. Land to walk again.');
      }
    }
    if (this.pocketHost.isActive) {
      this.player.fixedUpdate(dt);
      this.pocketHost.fixedUpdate(dt, this.player.writeEyePosition(this.eyePositionScratch));
      return;
    }
    // The obsidian chamber slows the visitor as if wading (eased, both ways).
    this.player.setInWater(this.activeWorld === 'exterior'
      && isInsideObsidianChamber(this.player.position.x, this.player.position.z));
    this.player.fixedUpdate(dt);
    const fixedEye = this.player.writeEyePosition(this.eyePositionScratch);

    if (this.activeWorld === 'interior' && this.interiorWorld) {
      this.interiorWorld.fixedUpdate(dt, fixedEye, this.currentZone);
    }
    if (this.activeWorld === 'exterior') {
      const p = this.player.position;
      if (!this.pocketHost.isTransitionBusy && !this.player.flightMode && isLagoon(p.x, p.z) && p.y < LAND_SUPPORT_Y - 0.35) {
        const dx = p.x - LAGOON_CENTER_X;
        const dz = p.z - LAGOON_CENTER_Z;
        const len = Math.hypot(dx, dz) || 1;
        const ux = dx / len;
        const uz = dz / len;
        let rx = 53.5;
        let rz = 4;
        for (let step = 1; step <= 45; step += 1.5) {
          const cx = p.x + ux * step;
          const cz = p.z + uz * step;
          if (!isLagoon(cx, cz)) {
            rx = cx;
            rz = cz;
            break;
          }
        }
        const shoreY = this.exteriorWorld.collision.supportHeight(rx, rz, 5, 1) ?? LAND_SUPPORT_Y;
        const yaw = Math.atan2(LAGOON_CENTER_X - rx, LAGOON_CENTER_Z - rz) + Math.PI;
        this.player.restorePose([rx, shoreY, rz], yaw, 0);
        this.player.velocity.set(0, 0, 0);
        if (performance.now() >= this.lagoonPromptCooldownUntil) {
          this.lagoonPromptCooldownUntil = performance.now() + 2500;
          void this.pocketHost.requestEntry('W01', {
            hostWorld: 'exterior',
            position: [rx, shoreY, rz],
            yaw,
            pitch: 0,
          });
        }
      }
      this.exteriorWorld.fixedUpdate(dt);
    }
  }

  variableUpdate(dt: number): void {
    this.input.pollGamepad(this.preferences.gamepadLayout, this.ui?.pocketTransition?.isPromptOpen);
    if (
      this.input.gamepadActive
      && !this.gamepadAudioNoticeShown
      && this.removeAudioUnlock !== null
      && this.preferences.masterVolume > 0
    ) {
      this.gamepadAudioNoticeShown = true;
      this.ui?.hud.announce('Controller active — click anywhere or press a key to unlock Museum sound.', 8);
    }
    this.arrivalUpdate?.();
    if (this.activeWorld === 'exterior' && this.worldDirector.firstExteriorInteractiveMs === 0
      && (this.input.isDown('forward') || this.input.isDown('back')
        || this.input.isDown('left') || this.input.isDown('right')
        || Math.abs(this.input.gamepadMoveX) + Math.abs(this.input.gamepadMoveY) > 0)) {
      this.worldDirector.firstExteriorInteractiveMs = performance.now();
    }
    const keyboardLook = this.input.keyboardLookReusable(dt, this.preferences.mouseSensitivity);
    const gamepadLook = this.input.gamepadLookReusable(dt, this.preferences.mouseSensitivity);
    // uplift2(D): touch look follows its own sensitivity setting.
    const touchGain = touchLookGain(this.preferences.touchSensitivity, this.preferences.mouseSensitivity);
    this.player.applyLook(
      this.input.mouseDeltaX + this.input.touchDeltaX * touchGain + keyboardLook.dx + gamepadLook.dx,
      this.input.mouseDeltaY + this.input.touchDeltaY * touchGain + keyboardLook.dy + gamepadLook.dy,
      this.preferences.mouseSensitivity,
      this.preferences.invertY,
    );

    // Weight for the museum's own camera only; pocket worlds own theirs.
    const cfInput = this.cameraFeelInputScratch;
    cfInput.velocity = this.player.velocity;
    cfInput.yaw = this.player.yaw;
    cfInput.grounded = this.player.grounded;
    cfInput.enabled = !this.preferences.reducedMotion && !this.pocketHost.isActive && !this.player.flightMode
      && !this.player.developerFlightMode && !this.player.isSeated && !this.player.isFrozen && !this.input.uiCaptured;
    this.cameraFeel.update(dt, cfInput);
    this.ui?.pocketTransition.update(dt);
    this.audio.update(dt);
    const scoreInput = this.museumScoreInputScratch;
    scoreInput.inPocketWorld = hasPocketScore(this.pocketHost.activeWorldId);
    scoreInput.filmPlaying = this.interiorWorld?.cinema?.playback.snapshot().state === 'playing';
    this.museumScore.update(scoreInput);
    if (this.pocketHost.isActive) {
      const pocketId = this.pocketHost.activeWorldId;
      if (pocketId) this.renderer.setEnvironmentKind(POCKET_ENVIRONMENT_BIOME[pocketId]);
      // Pocket worlds keep the order they were authored against.
      this.sky.mesh.renderOrder = -1;
      this.interaction.update(this.camera, dt);
      this.pocketHost.variableUpdate(dt, this.player.writeEyePosition(this.eyePositionScratch));
      this.ui?.update(dt);
      this.input.endFrame();
      return;
    }

    if (this.cinematicArrivalEnabled && !this.cinematicCameraCancelled) {
      const moved = Math.abs(this.player.position.x - START_POSITION[0]) > 0.05
        || Math.abs(this.player.position.z - START_POSITION[2]) > 0.05;
      if (moved || this.input.pointerLocked || this.input.touchActive || this.input.gamepadActive
        || this.currentZone !== 'plaza') {
        this.cinematicCameraCancelled = true;
      }
    }

    // Switch worlds first: a door crossing can carry the visitor across the
    // seam (SEAM_OFFSET_Z), and zone, culling and audio must see where they are now.
    this.worldDirector.update(this.player.position);
    const eye = this.player.writeEyePosition(this.eyePositionScratch);
    // currentZone is spatial: culling, streaming and atmosphere key off it in
    // both worlds. What the visitor is told is decided after the world switch.
    const zone = zoneAtXYZ(eye[0], this.player.position.y + 0.1, eye[2]);
    const zoneChanged = zone !== this.currentZone;
    if (zoneChanged) {
      this.currentZone = zone;
      this.audio.setZone(zone);
    }

    this.atmosphere.update(zone, dt, this.preferences.reducedMotion);
    this.interaction.update(this.camera, dt);
    this.workshopUpdate?.();
    this.developmentTool?.update(dt);
    this.menagerieRuntime?.update(dt);
    this.developerOverlay?.update();

    this.updateLocationAnnouncement(eye, zoneChanged);
    this.narrationTriggers?.update(dt);
    this.secrets.update(this.isOutside ? 'exterior' : 'interior', this.player.position, this.currentZone);

    if (this.interiorWorld) {
      if (this.activeWorld === 'interior') {
        const vis = this.interiorWorld.variableUpdate(dt, eye, zone, this.roomCullingEnabled);
        this.environmentVisibility?.(zone, vis.deep, vis.visibleWingIds);
      } else {
        this.interiorWorld.prepareUpdate(dt, eye, zone);
      }
    }
    if (this.activeWorld === 'exterior') {
      this.exteriorWorld.weaselPierGuide.group.visible = this.pocketRegistry.isPlayable('W10', this.passport);
      this.exteriorWorld.variableUpdate(dt, eye, zone, this.preferences.reducedMotion);
    }
    this.updateTicketCard();

    this.lighting.update(eye);
    this.renderer.setEnvironmentKind(this.isOutside ? 'night' : 'gallery');

    this.diagnostics.stats.activeExhibits = this.streaming?.telemetry.active ?? 0;
    this.diagnostics.stats.streamingResident = this.streaming?.telemetry.resident ?? 0;

    const diagnosticPosition = this.diagnostics.stats.playerPosition;
    diagnosticPosition[0] = Math.round(this.player.position.x * 10) / 10;
    diagnosticPosition[1] = Math.round(this.player.position.y * 10) / 10;
    diagnosticPosition[2] = Math.round(this.player.position.z * 10) / 10;
    this.diagnostics.stats.wing = this.zoneLabel;

    const activeRoot = this.activeWorld === 'interior' ? this.interiorWorld?.root : this.exteriorWorld.root;
    if (activeRoot && this.wayfinding.group.parent !== activeRoot) activeRoot.add(this.wayfinding.group);
    const targetBeforeUpdate = this.wayfinding.currentTarget;
    this.wayfinding.updateXYZ(
      dt,
      this.player.position.x,
      this.player.position.y,
      this.player.position.z,
      this.preferences.reducedMotion,
      this.museumWorld,
      this.isOutside ? this.exteriorWorld.collision : this.interiorWorld?.collision,
    );
    if (targetBeforeUpdate && !this.wayfinding.currentTarget) this.ui.clearGuideOnArrival(targetBeforeUpdate);
    this.arrivalGarden.update(dt, this.preferences.reducedMotion);
    // Last of the opaque draws: the sky shader runs only where the sky shows.
    this.sky.mesh.renderOrder = 1;

    this.ui?.update(dt);
    this.input.endFrame();
  }

  private updateTicketCard(): void {
    const hud = this.ui?.hud;
    if (!hud) return;
    // The card is shown on the forecourt only, and not in QA sessions that
    // begin with a ticket.
    if (!this.ticket || this.activeWorld !== 'exterior' || !this.cinematicArrivalEnabled
      || this.player.position.z < ENTRANCE_PORTAL_Z - 1 || this.player.position.z > ENTRANCE_PORTAL_Z + 60) {
      hud.showTicket(null);
      return;
    }
    const director = this.worldDirector;
    const failed = director.phase === 'PREPARATION_FAILED';
    const ready = this.interiorLoadTelemetry.entranceReadyAtMs !== null;
    hud.showTicket(this.ticket, failed ? 'The galleries could not be opened.'
      : ready ? 'Doors open. Walk on in.' : 'Printing… the galleries are opening.');
  }

  render(alpha: number): void {
    this.player.applyToCamera(this.camera, alpha);
    this.cameraFeel.apply(this.camera);
    if (this.pocketHost.activeCameraMode === 'third-person-dexter') {
      // The third-person adapter is active only during W10. The museum's
      // first-person transform is reapplied from PlayerController on return.
      // The boom keeps the camera in front of cliffs and walls (V6 finishing).
      const yaw = this.player.yaw;
      const target = this.player.writeInterpolatedPosition(this.thirdPersonTargetScratch, alpha);
      this.thirdPersonBoom.place(this.camera, target, yaw, this.pocketHost.activeRoot, this.loop.frameTimeMs / 1000);
      this.camera.lookAt(target.x - Math.sin(yaw) * 10, target.y + 1.5 + Math.sin(this.player.pitch) * 5, target.z - Math.cos(yaw) * 10);
    } else {
      this.thirdPersonBoom.reset();
    }
    if (this.cinematicArrivalEnabled && !this.cinematicArrivalEntered
      && !this.cinematicCameraCancelled && !this.preferences.reducedMotion
      && !this.reducedMotionQuery?.matches) {
      const prewarm = this.titlePrewarmStatus;
      const elapsed = performance.now() - (prewarm.startedAtMs ?? this.cinematicArrivalStartMs);
      const offset = sampleArrivalCamera(elapsed, prewarm.minimumDwellMs);
      this.camera.position.y += offset.rise;
      this.camera.position.z += offset.retreat;
      this.camera.rotation.x += offset.pitch;
    }
    this.workshopCameraOverride?.();
    if (!this.pocketHost.isActive || this.pocketHost.usesMuseumSky) this.sky.follow(this.camera);
    this.renderer.render();
    // A YouTube screening is laid over the cinema screen as this frame's camera sees it.
    if (this.activeWorld === 'interior') this.interiorWorld?.cinema?.afterRender(this.camera, this.renderer.canvas);
    if (!this.renderer.isContextLost && this.activeWorld === 'interior'
      && this.interiorLoadTelemetry.firstInteriorFrameAtMs === null) {
      this.interiorLoadTelemetry.firstInteriorFrameAtMs = performance.now();
    }
    this.diagnosticSampleElapsed += this.loop.frameTimeMs / 1000;
    if (this.diagnosticSampleElapsed >= 0.1) {
      this.diagnosticSampleElapsed = 0;
      this.diagnostics.sample(this.renderer.renderer, this.loop.fps, this.loop.wallFrameTimeMs);
    }
  }

  afterFrame(wallMs: number, fixedMs: number, variableMs: number, renderCpuMs: number, fixedSteps: number): void {
    this.diagnostics.recordFrame(wallMs, fixedMs, variableMs, renderCpuMs, fixedSteps);
    if (this.preferences.quality === 'auto' && this.preferences.frameCap !== '30'
      && this.loop.isRunning && !this.ui?.fullWeasel.isOpen) {
      const next = this.adaptiveResolution.update(wallMs, fixedMs + variableMs + renderCpuMs);
      if (next !== null) this.renderer.setResolutionScale(next);
    }
  }

  async requestFullscreen(): Promise<void> {
    if (typeof document === 'undefined' || document.fullscreenElement) return;
    try {
      await document.documentElement.requestFullscreen?.();
    } catch { /* browser denied or unsupported */ }
  }

  async exitFullscreen(): Promise<void> {
    if (typeof document === 'undefined' || !document.fullscreenElement) return;
    try {
      await document.exitFullscreen?.();
    } catch { /* browser denied or unsupported */ }
  }

  private lagoonPromptCooldownUntil = 0;
  private removeAudioUnlock: (() => void) | null = null;
  private removeFullscreenListener: (() => void) | null = null;
  private readonly thirdPersonTargetScratch = new THREE.Vector3();
  private readonly reducedMotionQuery = typeof window !== 'undefined'
    ? window.matchMedia?.('(prefers-reduced-motion: reduce)') ?? null
    : null;
  private readonly cameraFeelInputScratch = {
    velocity: new THREE.Vector3(),
    yaw: 0,
    grounded: true,
    enabled: false,
  };
  private readonly museumScoreInputScratch = {
    inPocketWorld: false,
    filmPlaying: false,
  };

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.removeAudioUnlock?.();
    this.removeAudioUnlock = null;
    this.removeFullscreenListener?.();
    this.removeFullscreenListener = null;
    this.loop.stop();
    this.longFrames.stop();
    this.secrets.dispose();
    this.developmentTool?.dispose();
    this.developmentTool = null;
    this.menagerieRuntime?.dispose();
    this.menagerieRuntime = null;
    this.developerOverlay?.dispose();
    this.developerOverlay = null;
    this.workshopUpdate = null;
    this.arrivalUpdate = null;
    this.environmentVisibility = null;
    if (this.ambientLoadTimer !== null) window.clearTimeout(this.ambientLoadTimer);
    this.ambientLoadTimer = null;
    this.pocketHost.dispose();
    this.ui?.dispose();
    this.narration.dispose();
    this.museumScore.dispose();
    this.audio.dispose();
    this.assets.dispose();
    this.exteriorWorld.dispose();
    this.interiorWorld?.dispose();
    this.buildingInterior?.dispose();
    this.sanctuary?.dispose();
    this.wayfinding.dispose();
    this.visitors?.dispose();
    this.flightPadAtmosphere?.dispose();
    this.sourceVisitors?.dispose();
    this.supplementary?.dispose();
    this.sourceArtwork?.dispose();
    this.sourceInstallations?.dispose();
    this.lifecycle?.dispose();
    this.streaming?.dispose();
    this.interaction.dispose();
    this.input.dispose();
    this.lighting.dispose();
    this.scope.dispose();
    this.renderer.dispose();
  }
}

/** Spoken location line. The floor is named whenever it changes, so screen-reader
 * visitors hear what the HUD shows visually ("Upper floor · …"). */
export function locationAnnouncement(zoneLabel: string, floor: string | null, previousFloor: string | null): string {
  return floor && floor !== previousFloor ? `Entering ${zoneLabel}, ${floor.toLocaleLowerCase()}.` : `Entering ${zoneLabel}.`;
}
