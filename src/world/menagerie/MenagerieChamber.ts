import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { App } from '../../app/App';
import { ResourceScope } from '../../assets/ResourceScope';
import { MENAGERIE_BY_ID, MENAGERIE_SPECIMEN_REGISTRY } from './specimenRegistry';
import { LyriborisSpecimen } from './specimens/LyriborisSpecimen';
import { SkymournSpecimen } from './specimens/SkymournSpecimen';
import { GridsaintSpecimen } from './specimens/GridsaintSpecimen';
import { FoldhowlSpecimen } from './specimens/FoldhowlSpecimen';
import { MagmaPleuronSpecimen } from './specimens/MagmaPleuronSpecimen';
import { FeralseedSpecimen } from './specimens/FeralseedSpecimen';
import { CradleExeSpecimen } from './specimens/CradleExeSpecimen';
import type {
  EnrichmentInput,
  EnrichmentOutcome,
  MenagerieSpecimenController,
  MenagerieSpecimenId,
  SpecimenDiagnostics,
  SpecimenQualityTier,
  SpecimenUpdateContext,
} from './types';

export type ChamberPreset = 'front' | 'side' | 'rear' | 'three-quarter' | 'visitor-distance' | 'detail';
export type ChamberLighting = 'day' | 'night';

const CHAMBER_ORIGIN = new THREE.Vector3(0, 420, -420);
const CHAMBER_STYLE_ID = 'menagerie-chamber-styles';

export interface MenagerieChamberHandle {
  selectSpecimen(id: MenagerieSpecimenId): boolean;
  setPreset(preset: ChamberPreset): void;
  setLighting(mode: ChamberLighting): void;
  setEffectsEnabled(enabled: boolean): void;
  setPlaying(playing: boolean): void;
  setReducedMotion(reduced: boolean): void;
  triggerEnrichment(input: EnrichmentInput): EnrichmentOutcome | null;
  reset(): void;
  getDiagnostics(): {
    activeSpecimen: MenagerieSpecimenId;
    preset: ChamberPreset;
    lighting: ChamberLighting;
    playing: boolean;
    effectsEnabled: boolean;
    reducedMotion: boolean;
    drawCalls: number;
    geometries: number;
    textures: number;
    specimen: SpecimenDiagnostics | null;
  };
  dispose(): void;
}

export class MenagerieChamber implements MenagerieChamberHandle {
  private readonly scope = new ResourceScope('menagerie:chamber');
  private readonly root = new THREE.Group();
  private readonly specimenMount = new THREE.Group();
  private readonly controls: OrbitControls;
  private readonly keyLight: THREE.DirectionalLight;
  private readonly fillLight: THREE.DirectionalLight;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly chamberBg: THREE.Color;
  private readonly chamberCamPos = new THREE.Vector3();
  private readonly prevSceneBg: THREE.Color | THREE.Texture | null;
  private readonly prevSceneFog: THREE.Fog | THREE.FogExp2 | null;
  private readonly prevExteriorVisible: boolean;
  private readonly prevUiVisibility: string;

  private activeId: MenagerieSpecimenId = 'lyriboris';
  private controller: MenagerieSpecimenController | null = null;
  private preset: ChamberPreset = 'three-quarter';
  private lighting: ChamberLighting = 'night';
  private playing = true;
  private effectsEnabled = true;
  private reducedMotion = false;
  private elapsed = 0;
  private disposed = false;

  private readonly overlayEl: HTMLElement;
  private readonly transcriptEl: HTMLElement;
  private readonly diagEl: HTMLElement;
  private readonly enrichmentEl: HTMLElement;
  private readonly queuedNotes: number[] = [0, 2, 4];
  private readonly observerLocalPos: [number, number, number] = [0, 0, 10];
  private readonly updateCtx: SpecimenUpdateContext = {
    elapsed: 0,
    reducedMotion: false,
    qualityTier: 'medium',
    visitorDistance: 8,
    observerPosition: [0, 0, 10],
  };

  constructor(private readonly app: App) {
    this.root.name = 'menagerie-qualification-chamber';
    this.root.position.copy(CHAMBER_ORIGIN);
    this.specimenMount.name = 'menagerie-specimen-mount';
    this.root.add(this.specimenMount);

    // Architectural dark stone/bronze qualification pedestal & floor
    const floorGeo = this.scope.track(new THREE.CylinderGeometry(16, 16.5, 0.6, 48));
    const floorMat = this.scope.track(new THREE.MeshStandardMaterial({
      color: '#1b2028',
      roughness: 0.72,
      metalness: 0.25,
    }));
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.position.set(0, -6.8, 0);
    floor.receiveShadow = true;

    const ringGeo = this.scope.track(new THREE.TorusGeometry(11.5, 0.14, 12, 64));
    ringGeo.rotateX(Math.PI / 2);
    const ringMat = this.scope.track(new THREE.MeshStandardMaterial({
      color: '#8a6d43',
      roughness: 0.38,
      metalness: 0.75,
    }));
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.set(0, -6.48, 0);

    const plinthGeo = this.scope.track(new THREE.CylinderGeometry(2.6, 3.0, 0.35, 32));
    const plinth = new THREE.Mesh(plinthGeo, ringMat);
    plinth.position.set(0, -6.35, 0);
    this.root.add(floor, ring, plinth);

    // Studio lighting rig
    this.hemiLight = new THREE.HemisphereLight('#d4e8ff', '#1b222c', 1.15);
    this.keyLight = new THREE.DirectionalLight('#fff2df', 2.4);
    this.keyLight.position.set(12, 18, 14);
    this.fillLight = new THREE.DirectionalLight('#68b8ff', 1.1);
    this.fillLight.position.set(-14, 8, -10);
    this.root.add(this.hemiLight, this.keyLight, this.fillLight);

    this.prevSceneBg = this.app.renderer.scene.background;
    this.prevSceneFog = this.app.renderer.scene.fog;
    this.chamberBg = new THREE.Color('#0c121a');
    this.app.renderer.scene.background = this.chamberBg;
    this.app.renderer.scene.fog = null;

    this.prevExteriorVisible = this.app.exteriorWorld.root.visible;
    this.app.exteriorWorld.root.visible = false;
    this.app.ui.hud.completeArrival();
    this.prevUiVisibility = this.app.uiRoot.style.visibility;
    this.app.uiRoot.style.visibility = 'hidden';
    this.app.renderer.scene.add(this.root);

    // Freeze player traversal & override camera cleanly on the single authoritative Loop
    this.app.player.setFrozen(true);
    this.controls = new OrbitControls(this.app.camera, this.app.renderer.canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.enablePan = true;
    this.controls.minDistance = 2.0;
    this.controls.maxDistance = 42.0;
    this.app.setWorkshopCameraOverride(() => {
      this.app.camera.position.copy(this.chamberCamPos);
      this.controls.update();
      this.chamberCamPos.copy(this.app.camera.position);
    });

    this.injectStyles();
    this.overlayEl = this.buildOverlay();
    this.transcriptEl = this.overlayEl.querySelector('#mc-transcript')!;
    this.diagEl = this.overlayEl.querySelector('#mc-diagnostics')!;
    this.enrichmentEl = this.overlayEl.querySelector('#mc-enrichment')!;
    document.body.appendChild(this.overlayEl);

    this.setLighting('night');
    this.selectSpecimen('lyriboris');
    if (import.meta.env.DEV) {
      window.__museumMenagerie = this;
    }
  }

  private injectStyles(): void {
    if (document.getElementById(CHAMBER_STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = CHAMBER_STYLE_ID;
    style.textContent = `
      #menagerie-chamber-ui {
        position: fixed; inset: 14px auto 14px 14px; z-index: 40;
        width: 340px; max-height: calc(100vh - 28px); overflow-y: auto;
        background: rgba(12, 18, 26, 0.92); color: #edf3f5;
        border: 1px solid #304252; border-radius: 12px; padding: 14px;
        font: 12px/1.45 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        backdrop-filter: blur(10px);
      }
      #menagerie-chamber-ui h2 { margin: 0 0 4px; font-size: 15px; color: #e8cd93; }
      #menagerie-chamber-ui .mc-sub { color: #9db0ba; font-size: 11px; margin-bottom: 10px; }
      #menagerie-chamber-ui .mc-sec { border-top: 1px solid #263644; padding-top: 9px; margin-top: 9px; }
      #menagerie-chamber-ui .mc-lbl { display: block; font-size: 10px; text-transform: uppercase; letter-spacing: 0.08em; color: #8da2ae; margin-bottom: 5px; }
      #menagerie-chamber-ui .mc-row { display: flex; flex-wrap: wrap; gap: 5px; }
      #menagerie-chamber-ui button, #menagerie-chamber-ui select {
        background: #17232e; color: #edf3f5; border: 1px solid #354959;
        border-radius: 6px; padding: 5px 8px; font-size: 11px; cursor: pointer;
      }
      #menagerie-chamber-ui button:hover { border-color: #e8cd93; }
      #menagerie-chamber-ui button[aria-pressed="true"] { background: #264152; border-color: #5eead4; color: #5eead4; }
      #menagerie-chamber-ui select { width: 100%; }
      #menagerie-chamber-ui .mc-box {
        background: #0b1118; border: 1px solid #243340; border-radius: 6px;
        padding: 7px 8px; font-family: ui-monospace, monospace; font-size: 10.5px; white-space: pre-wrap; color: #bfd6e2;
      }
    `;
    document.head.appendChild(style);
  }

  private buildOverlay(): HTMLElement {
    const panel = document.createElement('aside');
    panel.id = 'menagerie-chamber-ui';
    panel.setAttribute('aria-label', 'Drakken Menagerie Qualification Chamber');

    const specimenOptions = MENAGERIE_SPECIMEN_REGISTRY.map((rec) => {
      const tag = rec.qualificationStatus === 'PLANNED' ? 'PLANNED' : 'READY';
      return `<option value="${rec.specimenId}">${rec.folioId.toUpperCase()} — ${rec.displayName} (${tag})</option>`;
    }).join('');

    panel.innerHTML = `
      <h2>Drakken Menagerie · Qualification Chamber</h2>
      <div class="mc-sub">Dev-only inspection · Single Loop.ts · Orbit / Scroll Zoom / Right-Drag Pan</div>
      <div class="mc-sec">
        <label class="mc-lbl" for="mc-specimen">Specimen (7 Approved Roster)</label>
        <select id="mc-specimen">${specimenOptions}</select>
      </div>
      <div class="mc-sec">
        <span class="mc-lbl">Camera Presets</span>
        <div class="mc-row" id="mc-presets">
          <button type="button" data-preset="front">Front</button>
          <button type="button" data-preset="side">Side</button>
          <button type="button" data-preset="rear">Rear</button>
          <button type="button" data-preset="three-quarter" aria-pressed="true">3/4</button>
          <button type="button" data-preset="visitor-distance">Visitor</button>
          <button type="button" data-preset="detail">Face/Detail</button>
        </div>
      </div>
      <div class="mc-sec">
        <span class="mc-lbl">Environment & Playback</span>
        <div class="mc-row">
          <button type="button" id="mc-light-day" aria-pressed="false">Day</button>
          <button type="button" id="mc-light-night" aria-pressed="true">Night</button>
          <button type="button" id="mc-play" aria-pressed="true">Playing</button>
          <button type="button" id="mc-effects" aria-pressed="true">Effects ON</button>
          <button type="button" id="mc-reduced" aria-pressed="false">Reduced Motion</button>
          <button type="button" id="mc-reset">Reset</button>
        </div>
      </div>
      <div class="mc-sec">
        <span class="mc-lbl">Enrichment (Court of Small Requests)</span>
        <div id="mc-enrichment"></div>
        <div id="mc-transcript" class="mc-box" style="margin-top:6px;">Ready.</div>
      </div>
      <div class="mc-sec">
        <span class="mc-lbl">Technical Diagnostics & Provenance</span>
        <div id="mc-diagnostics" class="mc-box">Loading…</div>
      </div>
    `;

    const sel = panel.querySelector<HTMLSelectElement>('#mc-specimen')!;
    sel.addEventListener('change', () => {
      this.selectSpecimen(sel.value as MenagerieSpecimenId);
    });

    panel.querySelectorAll<HTMLButtonElement>('#mc-presets button').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.setPreset(btn.dataset.preset as ChamberPreset);
      });
    });

    panel.querySelector('#mc-light-day')!.addEventListener('click', () => this.setLighting('day'));
    panel.querySelector('#mc-light-night')!.addEventListener('click', () => this.setLighting('night'));
    panel.querySelector('#mc-play')!.addEventListener('click', () => this.setPlaying(!this.playing));
    panel.querySelector('#mc-effects')!.addEventListener('click', () => this.setEffectsEnabled(!this.effectsEnabled));
    panel.querySelector('#mc-reduced')!.addEventListener('click', () => this.setReducedMotion(!this.reducedMotion));
    panel.querySelector('#mc-reset')!.addEventListener('click', () => this.reset());

    return panel;
  }

  private renderEnrichmentControls(): void {
    if (this.activeId === 'lyriboris') {
      const notes = ['C4', 'D4', 'Eb4', 'F4', 'G4', 'Ab4', 'Bb4', 'C5'];
      this.enrichmentEl.innerHTML = `
        <div class="mc-row" style="margin-bottom:5px;">
          ${notes.map((n, idx) => `<button type="button" class="mc-note" data-note="${idx}">${n}</button>`).join('')}
        </div>
        <div class="mc-row">
          <button type="button" id="mc-send-motif">Send Motif [C4-Eb4-G4]</button>
          <button type="button" id="mc-force-refuse">Test Refusal</button>
        </div>
      `;
      this.enrichmentEl.querySelectorAll<HTMLButtonElement>('.mc-note').forEach((b) => {
        b.addEventListener('click', () => {
          const n = Number(b.dataset.note);
          this.queuedNotes.push(n);
          if (this.queuedNotes.length > 5) this.queuedNotes.shift();
          this.triggerEnrichment({ kind: 'musical-motif', notes: [...this.queuedNotes] });
        });
      });
      this.enrichmentEl.querySelector('#mc-send-motif')!.addEventListener('click', () => {
        this.triggerEnrichment({ kind: 'musical-motif', notes: [...this.queuedNotes] });
      });
      this.enrichmentEl.querySelector('#mc-force-refuse')!.addEventListener('click', () => {
        this.triggerEnrichment({ kind: 'musical-motif', notes: [...this.queuedNotes], forceRefusal: true });
      });
    } else if (this.activeId === 'skymourn') {
      this.enrichmentEl.innerHTML = `
        <div class="mc-row">
          <button type="button" id="mc-cool">Dial: Cooler (-0.85)</button>
          <button type="button" id="mc-neutral">Dial: Neutral (0.0)</button>
          <button type="button" id="mc-warm">Dial: Warmer (+0.85)</button>
          <button type="button" id="mc-force-refuse">Test Refusal</button>
        </div>
      `;
      this.enrichmentEl.querySelector('#mc-cool')!.addEventListener('click', () => {
        this.triggerEnrichment({ kind: 'thermal-dial', thermalDelta: -0.85 });
      });
      this.enrichmentEl.querySelector('#mc-neutral')!.addEventListener('click', () => {
        this.triggerEnrichment({ kind: 'thermal-dial', thermalDelta: 0 });
      });
      this.enrichmentEl.querySelector('#mc-warm')!.addEventListener('click', () => {
        this.triggerEnrichment({ kind: 'thermal-dial', thermalDelta: 0.85 });
      });
      this.enrichmentEl.querySelector('#mc-force-refuse')!.addEventListener('click', () => {
        this.triggerEnrichment({ kind: 'thermal-dial', thermalDelta: -0.5, forceRefusal: true });
      });
    } else if (this.activeId === 'gridsaint') {
      this.enrichmentEl.innerHTML = `
        <div class="mc-row">
          <button type="button" id="mc-crank-low">Crank: Low (25%)</button>
          <button type="button" id="mc-crank-med">Crank: Med (55%)</button>
          <button type="button" id="mc-crank-high">Crank: High (92%)</button>
          <button type="button" id="mc-force-refuse">Test Refusal</button>
        </div>
      `;
      this.enrichmentEl.querySelector('#mc-crank-low')!.addEventListener('click', () => {
        this.triggerEnrichment({ kind: 'power-crank', supplyLevel: 0.25 });
      });
      this.enrichmentEl.querySelector('#mc-crank-med')!.addEventListener('click', () => {
        this.triggerEnrichment({ kind: 'power-crank', supplyLevel: 0.55 });
      });
      this.enrichmentEl.querySelector('#mc-crank-high')!.addEventListener('click', () => {
        this.triggerEnrichment({ kind: 'power-crank', supplyLevel: 0.92 });
      });
      this.enrichmentEl.querySelector('#mc-force-refuse')!.addEventListener('click', () => {
        this.triggerEnrichment({ kind: 'power-crank', supplyLevel: 0.7, forceRefusal: true });
      });
    } else if (this.activeId === 'foldhowl') {
      this.enrichmentEl.innerHTML = `
        <div class="mc-row">
          <button type="button" id="mc-toy-twist">Twist Geometric Toy</button>
          <button type="button" id="mc-force-refuse">Test Refusal</button>
        </div>
      `;
      this.enrichmentEl.querySelector('#mc-toy-twist')!.addEventListener('click', () => {
        this.triggerEnrichment({ kind: 'geometric-toy' });
      });
      this.enrichmentEl.querySelector('#mc-force-refuse')!.addEventListener('click', () => {
        this.triggerEnrichment({ kind: 'geometric-toy', forceRefusal: true });
      });
    } else if (this.activeId === 'magma-pleuron') {
      this.enrichmentEl.innerHTML = `
        <div class="mc-row">
          <button type="button" id="mc-valve-small">Valve: Trickle (35%)</button>
          <button type="button" id="mc-valve-surge">Valve: Surge (85%)</button>
          <button type="button" id="mc-force-refuse">Test Refusal</button>
        </div>
      `;
      this.enrichmentEl.querySelector('#mc-valve-small')!.addEventListener('click', () => {
        this.triggerEnrichment({ kind: 'magma-valve', valveQuantity: 0.35 });
      });
      this.enrichmentEl.querySelector('#mc-valve-surge')!.addEventListener('click', () => {
        this.triggerEnrichment({ kind: 'magma-valve', valveQuantity: 0.85 });
      });
      this.enrichmentEl.querySelector('#mc-force-refuse')!.addEventListener('click', () => {
        this.triggerEnrichment({ kind: 'magma-valve', valveQuantity: 0.6, forceRefusal: true });
      });
    } else if (this.activeId === 'feralseed') {
      this.enrichmentEl.innerHTML = `
        <div class="mc-row">
          <button type="button" data-sample="fern">Sample: Fern</button>
          <button type="button" data-sample="moss">Sample: Moss</button>
          <button type="button" data-sample="orchid">Sample: Orchid</button>
          <button type="button" id="mc-force-refuse">Test Refusal</button>
        </div>
      `;
      this.enrichmentEl.querySelectorAll<HTMLButtonElement>('[data-sample]').forEach((b) => {
        b.addEventListener('click', () => {
          this.triggerEnrichment({ kind: 'botanical-sample', sampleKind: b.dataset.sample as 'fern' | 'moss' | 'orchid' });
        });
      });
      this.enrichmentEl.querySelector('#mc-force-refuse')!.addEventListener('click', () => {
        this.triggerEnrichment({ kind: 'botanical-sample', sampleKind: 'fern', forceRefusal: true });
      });
    } else if (this.activeId === 'cradle-exe') {
      this.enrichmentEl.innerHTML = `
        <div class="mc-row">
          <button type="button" id="mc-wind-box">Wind Music Box</button>
          <button type="button" id="mc-force-refuse">Test Refusal</button>
        </div>
      `;
      this.enrichmentEl.querySelector('#mc-wind-box')!.addEventListener('click', () => {
        this.triggerEnrichment({ kind: 'music-box' });
      });
      this.enrichmentEl.querySelector('#mc-force-refuse')!.addEventListener('click', () => {
        this.triggerEnrichment({ kind: 'music-box', forceRefusal: true });
      });
    } else {
      const rec = MENAGERIE_BY_ID.get(this.activeId)!;
      this.enrichmentEl.innerHTML = `<div class="mc-sub">${rec.displayName} is ${rec.qualificationStatus}. Scheduled for later phase after Phase 1 owner approval.</div>`;
    }
  }

  selectSpecimen(id: MenagerieSpecimenId): boolean {
    if (this.disposed) return false;
    this.activeId = id;
    const sel = this.overlayEl.querySelector<HTMLSelectElement>('#mc-specimen');
    if (sel) sel.value = id;

    this.controller?.dispose();
    this.controller = null;
    this.specimenMount.clear();

    if (id === 'lyriboris') {
      this.controller = new LyriborisSpecimen();
    } else if (id === 'skymourn') {
      this.controller = new SkymournSpecimen();
    } else if (id === 'gridsaint') {
      this.controller = new GridsaintSpecimen();
    } else if (id === 'foldhowl') {
      this.controller = new FoldhowlSpecimen();
    } else if (id === 'magma-pleuron') {
      this.controller = new MagmaPleuronSpecimen();
    } else if (id === 'feralseed') {
      this.controller = new FeralseedSpecimen();
    } else if (id === 'cradle-exe') {
      this.controller = new CradleExeSpecimen();
    }

    if (this.controller) {
      this.controller.setEffectsEnabled(this.effectsEnabled);
      this.controller.setQualityTier(this.qualityTier());
      this.specimenMount.add(this.controller.root);
      this.transcriptEl.textContent = MENAGERIE_BY_ID.get(id)!.interpretive.enrichmentPrompt;
    } else {
      const rec = MENAGERIE_BY_ID.get(id)!;
      this.transcriptEl.textContent = `${rec.displayName} (${rec.folioId}): ${rec.qualificationStatus}`;
    }

    this.renderEnrichmentControls();
    this.setPreset(this.preset);
    this.refreshDiagnostics();
    return true;
  }

  private qualityTier(): SpecimenQualityTier {
    const q = this.app.renderer.quality.tier;
    if (q === 'low' || q === 'medium' || q === 'high') return q;
    return 'medium';
  }

  setPreset(preset: ChamberPreset): void {
    this.preset = preset;
    this.overlayEl.querySelectorAll<HTMLButtonElement>('#mc-presets button').forEach((btn) => {
      btn.setAttribute('aria-pressed', String(btn.dataset.preset === preset));
    });

    const isSky = this.activeId === 'skymourn';
    const targetY = isSky ? CHAMBER_ORIGIN.y + 0.6 : CHAMBER_ORIGIN.y + 0.2;
    const targetX = CHAMBER_ORIGIN.x - 1.4;
    const dist = isSky ? 18.5 : 14.5;

    if (preset === 'front') {
      this.chamberCamPos.set(targetX, targetY, CHAMBER_ORIGIN.z + dist);
      this.controls.target.set(targetX, targetY, CHAMBER_ORIGIN.z);
    } else if (preset === 'side') {
      this.chamberCamPos.set(CHAMBER_ORIGIN.x + dist, targetY, CHAMBER_ORIGIN.z + 1.4);
      this.controls.target.set(CHAMBER_ORIGIN.x, targetY, CHAMBER_ORIGIN.z + 1.4);
    } else if (preset === 'rear') {
      this.chamberCamPos.set(targetX, targetY, CHAMBER_ORIGIN.z - dist);
      this.controls.target.set(targetX, targetY, CHAMBER_ORIGIN.z);
    } else if (preset === 'three-quarter') {
      this.chamberCamPos.set(targetX + dist * 0.66, targetY + 2.2, CHAMBER_ORIGIN.z + dist * 0.78);
      this.controls.target.set(targetX, targetY, CHAMBER_ORIGIN.z);
    } else if (preset === 'visitor-distance') {
      this.chamberCamPos.set(targetX + 2.2, targetY - 1.2, CHAMBER_ORIGIN.z + (isSky ? 24.0 : 17.0));
      this.controls.target.set(targetX, targetY, CHAMBER_ORIGIN.z);
    } else if (preset === 'detail') {
      if (isSky) {
        this.chamberCamPos.set(CHAMBER_ORIGIN.x + 0.8, CHAMBER_ORIGIN.y + 5.0, CHAMBER_ORIGIN.z + 5.8);
        this.controls.target.set(CHAMBER_ORIGIN.x - 0.3, CHAMBER_ORIGIN.y + 4.8, CHAMBER_ORIGIN.z + 0.4);
      } else {
        this.chamberCamPos.set(CHAMBER_ORIGIN.x - 1.4, CHAMBER_ORIGIN.y + 2.2, CHAMBER_ORIGIN.z + 5.4);
        this.controls.target.set(CHAMBER_ORIGIN.x - 2.1, CHAMBER_ORIGIN.y + 1.0, CHAMBER_ORIGIN.z);
      }
    }
    this.app.camera.position.copy(this.chamberCamPos);
    this.controls.update();
    this.chamberCamPos.copy(this.app.camera.position);
  }

  setLighting(mode: ChamberLighting): void {
    this.lighting = mode;
    this.overlayEl.querySelector('#mc-light-day')?.setAttribute('aria-pressed', String(mode === 'day'));
    this.overlayEl.querySelector('#mc-light-night')?.setAttribute('aria-pressed', String(mode === 'night'));
    if (mode === 'day') {
      this.chamberBg.set('#89a4bc');
      this.hemiLight.intensity = 1.65;
      this.keyLight.intensity = 2.8;
      this.fillLight.intensity = 1.2;
      this.app.setDevSkyTimeOfDay(14);
    } else {
      this.chamberBg.set('#0c121a');
      this.hemiLight.intensity = 0.85;
      this.keyLight.intensity = 2.1;
      this.fillLight.intensity = 1.1;
      this.app.setDevSkyTimeOfDay(22);
    }
  }

  setEffectsEnabled(enabled: boolean): void {
    this.effectsEnabled = enabled;
    const btn = this.overlayEl.querySelector('#mc-effects');
    if (btn) {
      btn.setAttribute('aria-pressed', String(enabled));
      btn.textContent = enabled ? 'Effects ON' : 'Effects OFF';
    }
    this.controller?.setEffectsEnabled(enabled);
    this.refreshDiagnostics();
  }

  setPlaying(playing: boolean): void {
    this.playing = playing;
    const btn = this.overlayEl.querySelector('#mc-play');
    if (btn) {
      btn.setAttribute('aria-pressed', String(playing));
      btn.textContent = playing ? 'Playing' : 'Paused';
    }
  }

  setReducedMotion(reduced: boolean): void {
    this.reducedMotion = reduced;
    const btn = this.overlayEl.querySelector('#mc-reduced');
    if (btn) btn.setAttribute('aria-pressed', String(reduced));
  }

  triggerEnrichment(input: EnrichmentInput): EnrichmentOutcome | null {
    if (!this.controller) return null;
    const outcome = this.controller.triggerEnrichment(input);
    this.transcriptEl.textContent = outcome.nonAuditoryTranscript;
    this.refreshDiagnostics();
    return outcome;
  }

  reset(): void {
    this.elapsed = 0;
    this.controller?.reset();
    this.setEffectsEnabled(true);
    this.setPlaying(true);
    this.setPreset('three-quarter');
    this.transcriptEl.textContent = MENAGERIE_BY_ID.get(this.activeId)!.interpretive.enrichmentPrompt;
    this.refreshDiagnostics();
  }

  update(dt: number): void {
    if (this.disposed) return;
    if (this.playing) this.elapsed += Math.min(dt, 0.1);
    if (this.controller) {
      const ctx = this.updateCtx as {
        elapsed: number;
        reducedMotion: boolean;
        qualityTier: SpecimenQualityTier;
        visitorDistance: number;
        observerPosition: [number, number, number];
      };
      this.observerLocalPos[0] = this.app.camera.position.x - CHAMBER_ORIGIN.x;
      this.observerLocalPos[1] = this.app.camera.position.y - CHAMBER_ORIGIN.y;
      this.observerLocalPos[2] = this.app.camera.position.z - CHAMBER_ORIGIN.z;
      ctx.elapsed = this.elapsed;
      ctx.reducedMotion = this.reducedMotion;
      ctx.qualityTier = this.qualityTier();
      ctx.visitorDistance = this.app.camera.position.distanceTo(CHAMBER_ORIGIN);
      ctx.observerPosition = this.observerLocalPos;
      this.controller.update(this.playing ? dt : 0, this.updateCtx);
    }
    this.refreshDiagnostics();
  }

  private refreshDiagnostics(): void {
    const rec = MENAGERIE_BY_ID.get(this.activeId)!;
    const diag = this.controller?.getDiagnostics() ?? null;
    const info = this.app.renderer.renderer.info;
    const lines = [
      `ID: ${rec.specimenId} (${rec.folioId})`,
      `Alias: ${rec.fieldGuideAlias ?? 'none'}`,
      `Qualification: ${rec.qualificationStatus} · Owner: ${rec.ownerApprovalStatus}`,
      `Hash: ${rec.runtimeAssetHash.slice(0, 16)}…`,
      diag
        ? `State: ${diag.state} · Tris: ${diag.triangles} · Meshes: ${diag.meshes} · Mats: ${diag.materials} · Tex: ${diag.textures}`
        : 'State: PLANNED (no mesh mounted)',
      diag ? `Size (m): ${diag.bounds.size.join(' × ')}` : 'Size: pending',
      `DrawCalls: ${info.render.calls} · GeoMem: ${info.memory.geometries} · TexMem: ${info.memory.textures}`,
    ];
    this.diagEl.textContent = lines.join('\n');
  }

  getDiagnostics() {
    const info = this.app.renderer.renderer.info;
    return {
      activeSpecimen: this.activeId,
      preset: this.preset,
      lighting: this.lighting,
      playing: this.playing,
      effectsEnabled: this.effectsEnabled,
      reducedMotion: this.reducedMotion,
      drawCalls: info.render.calls,
      geometries: info.memory.geometries,
      textures: info.memory.textures,
      specimen: this.controller?.getDiagnostics() ?? null,
    };
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.controller?.dispose();
    this.controller = null;
    this.app.setWorkshopCameraOverride(null);
    this.controls.dispose();
    this.root.removeFromParent();
    this.scope.dispose();
    this.app.exteriorWorld.root.visible = this.prevExteriorVisible;
    this.app.uiRoot.style.visibility = this.prevUiVisibility;
    this.app.renderer.scene.background = this.prevSceneBg;
    this.app.renderer.scene.fog = this.prevSceneFog;
    this.app.setDevSkyTimeOfDay(null);
    this.app.player.setFrozen(false);
    this.overlayEl.remove();
    if (import.meta.env.DEV && window.__museumMenagerie === this) {
      delete window.__museumMenagerie;
    }
  }
}
