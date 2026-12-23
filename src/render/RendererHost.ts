import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { landscapeDetail } from './LandscapeShading';
import {
  attributeCompiles,
  highestProgramId,
  MAX_COMPILE_ATTRIBUTIONS,
  MAX_COMPILED_PROGRAM_IDS,
  programsCreatedSince,
  type CompiledProgram,
} from './compileAttribution';
import { bakeEnvironment, hasHdriEnvironment, loadHdriEnvironment, type EnvironmentKind } from './MuseumEnvironments';
import { QUALITY, type QualitySettings, type QualityTier } from './QualityTiers';
import { SustainedFrameWait } from '../util/yieldToEventLoop';

/** Active visitor camera far plane (m); safely encloses the 850 m sky dome and distant horizon islands. */
export const CAMERA_FAR = 1100;

/**
 * Owns the WebGL renderer, the camera, and the scene root.
 * Nothing else constructs a renderer. Resize, DPR capping, and context-loss
 * handling live here so no other system has to think about them.
 */
export class RendererHost {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly canvas: HTMLCanvasElement;

  private settings: QualitySettings;
  private resolutionScale = 1;
  private contextLost = false;
  private disposed = false;
  private environmentWarmupStarted = false;
  private environmentWarmupPromise: Promise<void> | null = null;
  private readonly environmentTargets = new Map<EnvironmentKind, THREE.WebGLRenderTarget>();
  private readonly hdriUpgraded = new Set<EnvironmentKind>();
  private readonly hdriInFlight = new Set<EnvironmentKind>();
  private environmentKind: EnvironmentKind = 'night';
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private gradePass: ShaderPass | null = null;
  private composerTarget: THREE.WebGLRenderTarget | null = null;
  readonly warmTelemetry = {
    objects: 0, textures: 0, lastTextureInitCpuMs: 0, lastCompileWallMs: 0,
    /** Whole-world warm-ups: shader variants compiled one at a time, then geometry uploaded in batches. */
    worldPrograms: 0, worldUploadsPending: 0, worldUploaded: 0, lastWorldWarmMs: 0, lastWorldScanMs: 0, longestUploadMs: 0,
    /** Warm slices grown past the minimum after sustained slow frames, and the largest. */
    grownSlices: 0, largestSliceMs: 0,
  };
  /** Shader programs compiled while drawing a visible frame (each one stalls that frame). */
  readonly frameTelemetry = {
    compilesInFrame: 0,
    framesWithCompile: 0,
    /** Which drawables caused them (first few only), so a failing gate names its cause. */
    compileAttributions: [] as string[],
    /**
     * IDs of the programs created inside visible frames, read at compile time
     * (first few hundred). IDs are meaningful only within this renderer run.
     */
    compiledProgramIds: [] as number[],
  };
  /** Program IDs already attributed, so one program is never named twice. */
  private readonly attributedProgramIds = new Set<number>();
  private readonly frameWaiters: (() => void)[] = [];
  /** Drawables waiting for their first GPU upload, a few per frame (see uploadBatch). */
  private readonly uploadQueue: { object: THREE.Object3D; world: THREE.Object3D }[] = [];
  private readonly uploadCamera = new THREE.PerspectiveCamera();
  private uploadLightsLayered = false;
  private readonly uploadViewport = new THREE.Vector4();
  private readonly uploadScissor = new THREE.Vector4();
  private readonly onResize = () => this.resize();
  private readonly onContextLost = (e: Event) => {
    e.preventDefault();
    this.contextLost = true;
    console.warn('[RendererHost] WebGL context lost');
  };
  private readonly onContextRestored = () => {
    this.contextLost = false;
    console.warn('[RendererHost] WebGL context restored');
    this.releaseEnvironments();
    this.scene.environment = null;
    this.environmentReady = false;
    this.environmentWarmupStarted = false;
    this.environmentWarmupPromise = null;
    this.applyShadowSettings();
    this.resize();
    this.setupPostProcessing();
    void this.warmEnvironment();
  };

  constructor(canvas: HTMLCanvasElement, tier: QualityTier) {
    this.canvas = canvas;
    this.settings = QUALITY[tier];
    landscapeDetail.value = tier === 'low' ? 0 : 1;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: this.settings.antialias,
      powerPreference: 'high-performance',
      stencil: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.applyShadowSettings();

    this.scene = new THREE.Scene();
    this.scene.name = 'museum';
    this.scene.fog = new THREE.FogExp2(0x08121e, 0.00155);

    this.scene.environmentIntensity = ENVIRONMENT_INTENSITY.night;
    // The light rooms are small procedural scenes (no add-on to fetch or parse),
    // so both are baked before anything compiles: every lit program is then
    // built once, with its final environment, instead of once without it and
    // again in a second wave when a deferred environment lands, and a world
    // change never allocates a texture. If the bake fails, the deferred
    // warm-up below remains the fallback.
    try {
      for (const kind of ['night', 'gallery'] as const) this.environmentTarget(kind);
      this.environmentReady = true;
      this.environmentWarmupStarted = true;
      this.environmentWarmupPromise = Promise.resolve();
      this.applyEnvironment();
    } catch (error) {
      console.error('[RendererHost] environment bake failed; deferring', error);
      this.environmentReady = false;
      this.environmentWarmupStarted = false;
      this.environmentWarmupPromise = null;
    }

    this.camera = new THREE.PerspectiveCamera(65, 1, 0.1, CAMERA_FAR);
    this.camera.name = 'visitor-camera';

    canvas.addEventListener('webglcontextlost', this.onContextLost);
    canvas.addEventListener('webglcontextrestored', this.onContextRestored);
    window.addEventListener('resize', this.onResize);
    this.resize();
    this.setupPostProcessing();
  }

  get quality(): QualitySettings {
    return this.settings;
  }

  get isContextLost(): boolean {
    return this.contextLost;
  }

  setQuality(tier: QualityTier): void {
    this.settings = QUALITY[tier];
    landscapeDetail.value = tier === 'low' ? 0 : 1;
    this.resolutionScale = 1;
    this.applyShadowSettings();
    this.resize();
    this.setupPostProcessing();
  }

  /** Pixel budget can change without changing simulation, geometry or assets. */
  setResolutionScale(scale: number): void {
    const next = Math.max(0.5, Math.min(1, Number.isFinite(scale) ? scale : 1));
    if (Math.abs(next - this.resolutionScale) < 0.01) return;
    this.resolutionScale = next;
    this.resize();
  }

  /** Device pixel ratio after the quality cap, before adaptive scaling. */
  get basePixelRatio(): number {
    const raw = Math.min(window.devicePixelRatio || 1, this.settings.maxPixelRatio);
    if ((this.settings.tier === 'medium' || this.settings.tier === 'high') && typeof window !== 'undefined') {
      const area = (window.innerWidth || 1) * (window.innerHeight || 1);
      if (area > 1280 * 800) return Math.min(raw, this.settings.tier === 'high' ? 1.5 : 1.25);
    }
    return raw;
  }

  get effectivePixelRatio(): number {
    return this.basePixelRatio * this.resolutionScale;
  }

  private applyShadowSettings(): void {
    this.renderer.shadowMap.enabled = this.settings.shadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    // Every production shadow caster is static. Bake once, then refresh only
    // when quality/context changes or the development Workshop edits geometry.
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = this.settings.shadows;
  }

  /** Development authoring can move static shadow casters; refresh on demand. */
  requestShadowUpdate(): void {
    if (this.settings.shadows) this.renderer.shadowMap.needsUpdate = true;
  }

  private warmEnvironment(): Promise<void> {
    if (this.environmentWarmupPromise) return this.environmentWarmupPromise;
    if (this.disposed) return Promise.resolve();

    this.environmentWarmupStarted = true;
    this.environmentWarmupPromise = (async () => {
      try {
        // Bake only the room the visitor is in. The other is baked the first
        // time it is asked for (applyEnvironment); both share one PMREM size,
        // so that later bake is a texture swap and never a shader recompile.
        const target = this.environmentTarget(this.environmentKind);
        if (this.disposed) { this.releaseEnvironments(); return; }
        // Switching scene.environment changes the shader variant of every lit
        // material, so assigning it straight away recompiled the whole visible
        // world inside one frame (~0.75 s on an M1). Compile the new variants in
        // short slices first, with the environment set only around each compile
        // call, so visible frames keep their existing programs until then.
        await this.precompileWithEnvironment(target.texture);
        if (this.disposed || this.contextLost) return;
        this.environmentReady = true;
        this.applyEnvironment();
      } catch (error) {
        console.error('[RendererHost] deferred environment warmup failed', error);
      }
    })();
    return this.environmentWarmupPromise;
  }

  private environmentReady = false;

  /** Which light room reflections and ambient light come from. Cheap to call every frame. */
  setEnvironmentKind(kind: EnvironmentKind): void {
    if (kind === this.environmentKind) return;
    this.environmentKind = kind;
    this.applyEnvironment();
  }

  private environmentTarget(kind: EnvironmentKind): THREE.WebGLRenderTarget {
    let target = this.environmentTargets.get(kind);
    if (!target) {
      target = bakeEnvironment(this.renderer, kind);
      this.environmentTargets.set(kind, target);
    }
    this.maybeUpgradeHdri(kind);
    return target;
  }

  private maybeUpgradeHdri(kind: EnvironmentKind): void {
    if (this.disposed || this.contextLost) return;
    if (!hasHdriEnvironment(kind) || this.hdriUpgraded.has(kind) || this.hdriInFlight.has(kind)) return;
    if (typeof window === 'undefined' || typeof fetch === 'undefined') return;
    this.hdriInFlight.add(kind);
    void loadHdriEnvironment(this.renderer, kind).then(
      (hdriTarget) => {
        this.hdriInFlight.delete(kind);
        if (!hdriTarget) return;
        if (this.disposed || this.contextLost) {
          hdriTarget.dispose();
          return;
        }
        const previous = this.environmentTargets.get(kind);
        this.environmentTargets.set(kind, hdriTarget);
        this.hdriUpgraded.add(kind);
        previous?.dispose();
        if (this.environmentKind === kind) this.applyEnvironment();
      },
      () => {
        this.hdriInFlight.delete(kind);
      },
    );
  }

  private applyEnvironment(): void {
    if (!this.environmentReady || this.disposed) return;
    const target = this.environmentTarget(this.environmentKind);
    this.scene.environment = target.texture;
    this.scene.environmentIntensity = ENVIRONMENT_INTENSITY[this.environmentKind];
  }

  private releaseEnvironments(): void {
    for (const target of this.environmentTargets.values()) target.dispose();
    this.environmentTargets.clear();
    this.hdriUpgraded.clear();
    this.hdriInFlight.clear();
  }

  private async precompileWithEnvironment(environment: THREE.Texture): Promise<void> {
    const seen = new Set<string>();
    const representatives: THREE.Object3D[] = [];
    this.scene.traverse((object) => {
      const drawable = object as THREE.Mesh;
      if (!drawable.isMesh && !(object as THREE.Points).isPoints && !(object as THREE.Line).isLine) return;
      const raw = drawable.material;
      for (const material of Array.isArray(raw) ? raw : raw ? [raw] : []) {
        const key = `${material.type}:${material.uuid}:${(object as THREE.InstancedMesh).isInstancedMesh ? 'i' : ''}${(object as THREE.SkinnedMesh).isSkinnedMesh ? 's' : ''}`;
        if (seen.has(key)) continue;
        seen.add(key);
        representatives.push(object);
      }
    });
    let sliceStart = performance.now();
    for (const object of representatives) {
      if (this.disposed || this.contextLost) return;
      const previous = this.scene.environment;
      this.scene.environment = environment;
      try {
        this.renderer.compile(object, this.camera, this.scene);
      } finally {
        this.scene.environment = previous;
      }
      if (performance.now() - sliceStart > this.warmSliceMs) { await this.nextFrame(); sliceStart = performance.now(); }
    }
    for (let frames = 0; frames < 600; frames++) {
      if (this.disposed || this.contextLost) return;
      const programs = (this.renderer.info.programs ?? []) as unknown as { isReady?: () => boolean }[];
      if (programs.every((program) => program.isReady?.() !== false)) break;
      await this.nextFrame();
    }
  }

  /**
   * Prepare an object for first visibility without rendering it. This is the
   * r62 GPU-warm seam used by exhibit streaming under the title/plaza window.
   */
  async prewarmObject(root: THREE.Object3D): Promise<boolean> {
    if (this.disposed || this.contextLost) return false;

    // Shader programs depend on scene lighting/environment, so compile only
    // after the deferred PMREM environment has reached its canonical state.
    await this.warmEnvironment();
    if (this.disposed || this.contextLost) return false;

    const textures = new Set<THREE.Texture>();
    const collectTexture = (value: unknown): void => {
      if (!value) return;
      if ((value as THREE.Texture).isTexture) {
        textures.add(value as THREE.Texture);
        return;
      }
      if (Array.isArray(value)) {
        for (const item of value) collectTexture(item);
      }
    };

    root.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh && !(object as THREE.Points).isPoints && !(object as THREE.Line).isLine) return;
      const raw = (mesh as THREE.Mesh).material;
      const materials = Array.isArray(raw) ? raw : raw ? [raw] : [];
      for (const material of materials) {
        for (const value of Object.values(material)) collectTexture(value);
        const uniforms = (material as THREE.ShaderMaterial).uniforms;
        if (uniforms) {
          for (const uniform of Object.values(uniforms)) collectTexture(uniform.value);
        }
      }
    });

    const textureStart = performance.now();
    let sliceStart = textureStart;
    for (const texture of textures) {
      if (this.disposed || this.contextLost) return false;
      if (!texture.image) continue;
      this.renderer.initTexture(texture);
      if (performance.now() - sliceStart > this.warmSliceMs) {
        await this.nextFrame();
        sliceStart = performance.now();
      }
    }
    this.warmTelemetry.lastTextureInitCpuMs = performance.now() - textureStart;
    const compileStart = performance.now();
    const materials = this.renderer.compile(root, this.camera, this.scene);
    const ready = await this.waitForObjectPrograms(materials);
    this.warmTelemetry.lastCompileWallMs = performance.now() - compileStart;
    if (!ready || this.disposed || this.contextLost) return false;
    this.warmTelemetry.textures += textures.size;
    this.warmTelemetry.objects += 1;
    return true;
  }

  private async waitForObjectPrograms(materials: Set<THREE.Material>): Promise<boolean> {
    // Three's compileAsync timer assumes each original material keeps a current
    // program. A streamed or abandoned exhibit may dispose it between polls.
    const { properties } = this.renderer;
    for (let frames = 0; frames < 600; frames++) {
      if (this.disposed || this.contextLost) return false;
      let ready = true;
      for (const material of materials) {
        if (!properties.has(material)) return false;
        const { currentProgram } = properties.get(material) as { currentProgram?: { isReady(): boolean } };
        if (!currentProgram) return false;
        if (!currentProgram.isReady()) ready = false;
      }
      if (ready) return true;
      await this.nextFrame();
    }
    return false;
  }

  /**
   * Prepares a whole hidden world before the visitor sees it, without one long
   * stall: every distinct shader variant is compiled on its own with a frame in
   * between, textures are uploaded, and then geometry is queued for upload a few
   * meshes per frame. Compiling against the live scene means the variants match
   * the lights and fog the world will actually be drawn with.
   */
  async warmWorld(root: THREE.Object3D): Promise<void> {
    const started = performance.now();
    await this.warmEnvironment();
    if (this.disposed || this.contextLost) return;
    const seenMaterials = new Set<string>();
    const representatives: THREE.Object3D[] = [];
    const textures = new Set<THREE.Texture>();
    const drawables: THREE.Object3D[] = [];
    const scanStarted = performance.now();
    root.traverse((object) => {
      const drawable = object as THREE.Mesh;
      if (!drawable.isMesh && !(object as THREE.Points).isPoints && !(object as THREE.Line).isLine && !(object as THREE.Sprite).isSprite) return;
      drawables.push(object);
      const raw = drawable.material;
      const materials = Array.isArray(raw) ? raw : raw ? [raw] : [];
      let novel = false;
      for (const material of materials) {
        // A program depends on the material and on how the object draws it.
        const key = `${material.uuid}:${(object as THREE.InstancedMesh).isInstancedMesh ? 'i' : ''}${(object as THREE.SkinnedMesh).isSkinnedMesh ? 's' : ''}${drawable.morphTargetInfluences ? 'm' : ''}`;
        if (!seenMaterials.has(key)) { seenMaterials.add(key); novel = true; }
        for (const value of Object.values(material)) {
          if ((value as THREE.Texture | null)?.isTexture) textures.add(value as THREE.Texture);
        }
      }
      if (novel) representatives.push(object);
    });
    this.warmTelemetry.lastWorldScanMs = performance.now() - scanStarted;
    await this.nextFrame();

    let sliceStart = performance.now();
    for (const texture of textures) {
      if (this.disposed || this.contextLost) return;
      if (!texture.image) continue;
      this.renderer.initTexture(texture);
      if (performance.now() - sliceStart > this.warmSliceMs) { await this.nextFrame(); sliceStart = performance.now(); }
    }
    // Many materials share one program (every caption plate, for instance), so
    // compile synchronously in short slices and yield a frame only when the
    // slice is spent; parallel shader compilation keeps each call cheap.
    sliceStart = performance.now();
    for (const object of representatives) {
      if (this.disposed || this.contextLost) return;
      const before = this.renderer.info.programs?.length ?? 0;
      this.renderer.compile(object, this.camera, this.scene);
      this.warmTelemetry.worldPrograms += Math.max(0, (this.renderer.info.programs?.length ?? 0) - before);
      if (performance.now() - sliceStart > this.warmSliceMs) { await this.nextFrame(); sliceStart = performance.now(); }
    }
    // Wait, a frame at a time, until the driver reports every program linked.
    // (A final compileAsync(root) would re-walk the whole world in one task.)
    for (let frames = 0; frames < 600; frames++) {
      if (this.disposed || this.contextLost) return;
      const programs = (this.renderer.info.programs ?? []) as unknown as { isReady?: () => boolean }[];
      if (programs.every((program) => program.isReady?.() !== false)) break;
      await this.nextFrame();
    }
    for (const object of drawables) this.uploadQueue.push({ object, world: root });
    this.warmTelemetry.worldUploadsPending = this.uploadQueue.length;
    while (this.uploadQueue.length && !this.disposed && !this.contextLost) await this.nextFrame();
    this.warmTelemetry.lastWorldWarmMs = performance.now() - started;
  }

  /** Queues a model (in the scene or detached) for its first GPU upload and waits for it. */
  async uploadObject(root: THREE.Object3D): Promise<void> {
    root.traverse((object) => {
      if ((object as THREE.Mesh).isMesh || (object as THREE.Points).isPoints || (object as THREE.Line).isLine) {
        this.uploadQueue.push({ object, world: root });
      }
    });
    while (this.uploadQueue.some((entry) => entry.world === root) && !this.disposed && !this.contextLost) await this.nextFrame();
  }

  /**
   * Draws a handful of queued meshes into a 1 px corner just before the real
   * frame, which uploads their buffers to the GPU. The real frame then clears
   * and covers that pixel. A dedicated layer keeps every other object out.
   */
  private uploadBatch(): void {
    const UPLOAD_LAYER = 31;
    if (!this.uploadLightsLayered) {
      this.scene.traverse((object) => { if ((object as THREE.Light).isLight) object.layers.enable(UPLOAD_LAYER); });
      this.uploadCamera.layers.set(UPLOAD_LAYER);
      this.uploadLightsLayered = true;
    }
    // Budget by bytes, not count: one merged architecture mesh can hold more
    // data than a hundred small props, and its upload is what takes the time.
    let bytes = 0;
    let take = 0;
    while (take < this.uploadQueue.length && take < 12 && (take === 0 || bytes < UPLOAD_BYTES_PER_FRAME)) {
      bytes += geometryBytes(this.uploadQueue[take].object);
      take++;
    }
    const uploadStarted = performance.now();
    const batch = this.uploadQueue.splice(0, take);
    const culled: boolean[] = [];
    const worlds = new Map<THREE.Object3D, boolean>();
    const detached: THREE.Object3D[] = [];
    for (const { world } of batch) {
      // A detached prototype (never drawn itself) is attached for this one pass.
      if (!world.parent && world !== this.scene && !detached.includes(world)) {
        this.scene.add(world);
        detached.push(world);
      }
    }
    for (const { object, world } of batch) {
      object.layers.enable(UPLOAD_LAYER);
      culled.push(object.frustumCulled);
      object.frustumCulled = false;
      if (!worlds.has(world)) { worlds.set(world, world.visible); world.visible = true; }
    }
    const autoClear = this.renderer.autoClear;
    this.renderer.getViewport(this.uploadViewport);
    this.renderer.getScissor(this.uploadScissor);
    const scissorTest = this.renderer.getScissorTest();
    this.renderer.autoClear = false;
    this.renderer.setViewport(0, 0, 1, 1);
    this.renderer.setScissor(0, 0, 1, 1);
    this.renderer.setScissorTest(true);
    try {
      this.renderer.render(this.scene, this.uploadCamera);
    } finally {
      this.renderer.setScissorTest(scissorTest);
      this.renderer.setScissor(this.uploadScissor);
      this.renderer.setViewport(this.uploadViewport);
      this.renderer.autoClear = autoClear;
      batch.forEach(({ object }, index) => {
        object.layers.disable(UPLOAD_LAYER);
        object.frustumCulled = culled[index];
      });
      for (const [world, visible] of worlds) world.visible = visible;
      for (const world of detached) this.scene.remove(world);
      this.warmTelemetry.worldUploaded += batch.length;
      this.warmTelemetry.longestUploadMs = Math.max(this.warmTelemetry.longestUploadMs, performance.now() - uploadStarted);
      this.warmTelemetry.worldUploadsPending = this.uploadQueue.length;
    }
  }

  private lastResizeW = 0;
  private lastResizeH = 0;
  private lastResizeDpr = 0;

  resize(): void {
    // A hidden or not-yet-laid-out surface can report zero, which would produce
    // a zero-size drawing buffer and a NaN aspect ratio. Hold the last good
    // size instead of rendering into nothing.
    const w = Math.max(1, window.innerWidth || this.canvas.clientWidth || 1);
    const h = Math.max(1, window.innerHeight || this.canvas.clientHeight || 1);
    const dpr = this.effectivePixelRatio;
    if (w === this.lastResizeW && h === this.lastResizeH && Math.abs(dpr - this.lastResizeDpr) < 0.001) {
      return;
    }
    this.lastResizeW = w;
    this.lastResizeH = h;
    this.lastResizeDpr = dpr;
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    if (this.composer) {
      this.composer.setPixelRatio(dpr);
      this.composer.setSize(w, h);
      this.bloomPass?.resolution.set(w, h);
    }
  }

  private isBloomEnabled(): boolean {
    if (this.settings.tier !== 'medium' && this.settings.tier !== 'high') return false;
    const search = typeof window !== 'undefined' ? (window.location?.search ?? '') : '';
    if (search && new URLSearchParams(search).get('bloom') === '0') return false;
    return true;
  }

  private disposePostProcessing(): void {
    this.bloomPass?.dispose();
    this.gradePass?.dispose();
    this.composer?.dispose();
    this.composerTarget?.dispose();
    this.bloomPass = null;
    this.gradePass = null;
    this.composer = null;
    this.composerTarget = null;
  }

  private setupPostProcessing(): void {
    this.disposePostProcessing();
    if (this.disposed || !this.isBloomEnabled()) return;
    try {
      const w = Math.max(1, this.lastResizeW || window.innerWidth || this.canvas.clientWidth || 1);
      const h = Math.max(1, this.lastResizeH || window.innerHeight || this.canvas.clientHeight || 1);
      const dpr = this.effectivePixelRatio;
      const target = new THREE.WebGLRenderTarget(Math.max(1, Math.round(w * dpr)), Math.max(1, Math.round(h * dpr)), {
        type: THREE.HalfFloatType,
      });
      const composer = new EffectComposer(this.renderer, target);
      composer.setPixelRatio(dpr);
      composer.setSize(w, h);
      const renderPass = new RenderPass(this.scene, this.camera);
      const bloomPass = new UnrealBloomPass(
        new THREE.Vector2(w, h),
        this.settings.tier === 'high' ? 0.30 : 0.24,
        0.65,
        0.92,
      );
      const gradePass = new ShaderPass(CINEMATIC_GRADE_SHADER);
      const outputPass = new OutputPass();
      composer.addPass(renderPass);
      composer.addPass(bloomPass);
      composer.addPass(gradePass);
      composer.addPass(outputPass);
      this.composerTarget = target;
      this.bloomPass = bloomPass;
      this.gradePass = gradePass;
      this.composer = composer;
    } catch {
      this.disposePostProcessing();
    }
  }

  /** Resolves after the next frame the single app loop draws (the only frame loop). */
  /**
   * Warm-up work per frame: 5 ms, growing only when frames are consistently
   * slow (> 40 ms, e.g. software WebGL), so one hitch on 60 Hz hardware never
   * cascades into missed vsyncs (see SustainedFrameWait).
   */
  private warmSliceMs = 5;
  private readonly warmWaits = new SustainedFrameWait(5, 250);

  waitForNextFrame(shouldContinue?: () => boolean): Promise<void> {
    if (shouldContinue && !shouldContinue()) return Promise.resolve();
    if (!shouldContinue) return this.nextFrame();
    return new Promise<void>((resolve) => {
      let settled = false;
      let pollId: ReturnType<typeof setTimeout>;
      const finish = () => {
        if (settled) return;
        settled = true;
        clearTimeout(pollId);
        resolve();
      };
      const poll = () => {
        if (settled) return;
        if (!shouldContinue() || this.disposed) {
          finish();
          return;
        }
        pollId = setTimeout(poll, 32);
      };
      pollId = setTimeout(poll, 32);
      void this.nextFrame().then(finish, finish);
    });
  }

  private nextFrame(): Promise<void> {
    if (this.disposed) return Promise.resolve();
    const waitStarted = performance.now();
    return new Promise<void>((resolve) => this.frameWaiters.push(resolve)).then(() => {
      this.warmSliceMs = this.warmWaits.observe(performance.now() - waitStarted);
      this.warmTelemetry.grownSlices = this.warmWaits.grownCount;
      this.warmTelemetry.largestSliceMs = this.warmWaits.largestSliceMs;
    });
  }

  render(): void {
    if (this.frameWaiters.length) {
      const waiters = this.frameWaiters.splice(0);
      // Resolve in a macrotask after this frame renders, so warm-up runs in the post-paint window.
      setTimeout(() => { for (const resolve of waiters) resolve(); }, 0);
    }
    if (this.contextLost) return;
    if (this.uploadQueue.length) this.uploadBatch();
    const programsBefore = this.renderer.info.programs?.length ?? 0;
    const highestBefore = highestProgramId((this.renderer.info.programs ?? []) as unknown as CompiledProgram[]);
    if (this.composer) this.composer.render();
    else this.renderer.render(this.scene, this.camera);
    // A program created inside the visible frame is a stall the visitor sees.
    const compiled = (this.renderer.info.programs?.length ?? 0) - programsBefore;
    if (compiled > 0) {
      this.frameTelemetry.compilesInFrame += compiled;
      this.frameTelemetry.framesWithCompile++;
      this.recordCompiledPrograms(highestBefore);
    }
    if (!this.environmentWarmupStarted) void this.warmEnvironment();
  }

  /** Compile-time record of this frame's new programs: their IDs, and who uses them. */
  private recordCompiledPrograms(highestBefore: number): void {
    const created = programsCreatedSince((this.renderer.info.programs ?? []) as unknown as CompiledProgram[], highestBefore);
    const { compileAttributions, compiledProgramIds } = this.frameTelemetry;
    for (const program of created) {
      if (compiledProgramIds.length < MAX_COMPILED_PROGRAM_IDS) compiledProgramIds.push(program.id);
    }
    compileAttributions.push(...attributeCompiles(
      this.scene,
      this.renderer.properties,
      created,
      MAX_COMPILE_ATTRIBUTIONS - compileAttributions.length,
      this.attributedProgramIds,
    ));
  }

  dispose(): void {
    this.disposed = true;
    this.uploadQueue.length = 0;
    for (const resolve of this.frameWaiters.splice(0)) resolve();
    window.removeEventListener('resize', this.onResize);
    this.canvas.removeEventListener('webglcontextlost', this.onContextLost);
    this.canvas.removeEventListener('webglcontextrestored', this.onContextRestored);
    this.scene.environment = null;
    this.disposePostProcessing();
    this.releaseEnvironments();
    this.renderer.dispose();
  }
}

const CINEMATIC_GRADE_SHADER = {
  uniforms: {
    tDiffuse: { value: null },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    varying vec2 vUv;
    void main() {
      vec4 tex = texture2D(tDiffuse, vUv);
      vec3 c = max(tex.rgb, vec3(0.0));
      // Subtle linear contrast + cool-shadow / warm-highlight filmic split.
      float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
      float shadowW = 1.0 - smoothstep(0.0, 0.35, luma);
      float highW = smoothstep(0.35, 1.2, luma);
      c *= mix(vec3(1.0), vec3(0.95, 0.99, 1.07), shadowW * 0.45);
      c *= mix(vec3(1.0), vec3(1.04, 1.01, 0.96), highW * 0.4);
      // Gentle vignette that frames the architecture without darkening edges.
      vec2 d = vUv - 0.5;
      float vig = 1.0 - dot(d, d) * 0.28;
      gl_FragColor = vec4(c * vig, tex.a);
    }
  `,
};

const ENVIRONMENT_INTENSITY: Readonly<Record<EnvironmentKind, number>> = {
  gallery: 1.15,
  night: 1.1,
  ocean: 1.15,
  brass: 1.25,
  neon: 1.2,
  conservatory: 1.1,
  alpine: 1.15,
};

const UPLOAD_BYTES_PER_FRAME = 400_000;

function geometryBytes(object: THREE.Object3D): number {
  const geometry = (object as THREE.Mesh).geometry as THREE.BufferGeometry | undefined;
  if (!geometry) return 0;
  let bytes = geometry.index?.array.byteLength ?? 0;
  for (const attribute of Object.values(geometry.attributes)) {
    bytes += (attribute as THREE.BufferAttribute).array?.byteLength ?? 0;
  }
  return bytes;
}

