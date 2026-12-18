import * as THREE from 'three';
import type { ResourceScope } from '../../assets/ResourceScope';
import type { QualityTier } from '../../render/QualityTiers';
import { ANCIENT_TREE_CENTER, LAGOON_OUTLINE, isLagoon, isSiteLand } from './IslandSiteLayout';

/** Fireflies drawn per tier; one shared Points draw call reserved at high capacity. */
export const FIREFLY_COUNTS = { low: 40, medium: 90, high: 160 } as const;
/** Fireflies hover between these heights (m) above the -0.5 m land support. */
export const FIREFLY_MIN_Y = -0.1;
export const FIREFLY_MAX_Y = 2.2;
/** Seconds between shooting stars (uniformly chosen inside this range). */
export const SHOOTING_STAR_GAP: readonly [number, number] = [6, 20];
/** Seconds a single shooting star takes to cross. */
export const SHOOTING_STAR_DURATION = 1.1;

const LAGOON_CX = LAGOON_OUTLINE.reduce((s, [x]) => s + x, 0) / LAGOON_OUTLINE.length;
const LAGOON_CZ = LAGOON_OUTLINE.reduce((s, [, z]) => s + z, 0) / LAGOON_OUTLINE.length;

function seed01(n: number): number {
  const v = Math.sin(n * 12.9898) * 43758.5453;
  return v - Math.floor(v);
}

/** Deterministic firefly home positions on land around the lagoon and the Ancient Tree. */
export function fireflyHomes(count: number): Float32Array {
  const out = new Float32Array(count * 3);
  let placed = 0;
  for (let i = 0; i < 20000 && placed < count; i++) {
    // Two thirds around the lagoon banks, one third in the Ancient Tree clearing.
    const nearTree = placed % 3 === 2;
    const cx = nearTree ? ANCIENT_TREE_CENTER[0] : LAGOON_CX;
    const cz = nearTree ? ANCIENT_TREE_CENTER[2] : LAGOON_CZ;
    const rMin = nearTree ? 4 : 30;
    const rMax = nearTree ? 18 : 62;
    const a = seed01(i * 17 + 3) * Math.PI * 2;
    const r = rMin + seed01(i * 29 + 11) * (rMax - rMin);
    const x = cx + Math.cos(a) * r;
    const z = cz + Math.sin(a) * r;
    if (!isSiteLand(x, z) || isLagoon(x, z)) continue;
    out[placed * 3] = x;
    out[placed * 3 + 1] = FIREFLY_MIN_Y + seed01(i * 41 + 7) * (FIREFLY_MAX_Y - FIREFLY_MIN_Y);
    out[placed * 3 + 2] = z;
    placed++;
  }
  return placed === count ? out : out.slice(0, placed * 3);
}

/**
 * Night-only island life: drifting, pulsing fireflies (motion done on the GPU,
 * no per-frame CPU work) and an occasional shooting star high over the visitor.
 * Reduced motion: fireflies glow steadily in place; no shooting stars.
 */
export class NightSkyLife {
  readonly root = new THREE.Group();
  readonly fireflies: THREE.Points;
  readonly shootingStar: THREE.Mesh;
  private readonly fireflyMaterial: THREE.ShaderMaterial;
  private readonly starMaterial: THREE.ShaderMaterial;
  private readonly basis = new THREE.Matrix4();
  private readonly start = new THREE.Vector3();
  private readonly dir = new THREE.Vector3();
  private readonly side = new THREE.Vector3();
  private readonly normal = new THREE.Vector3();
  private readonly eye = new THREE.Vector3();
  private readonly centre = new THREE.Vector3();
  private time = 0;
  private nextStarIn: number;
  private starAge = -1;
  private starLength = 60;

  constructor(scope: ResourceScope, tier: QualityTier, private readonly random: () => number = Math.random) {
    this.root.name = 'island-night-sky-life';

    const homes = fireflyHomes(FIREFLY_COUNTS.high);
    const n = homes.length / 3;
    const phase = new Float32Array(n);
    for (let i = 0; i < n; i++) phase[i] = seed01(i * 53 + 19) * 100;
    const geometry = scope.track(new THREE.BufferGeometry());
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(homes, 3));
    geometry.setAttribute('phase', new THREE.Float32BufferAttribute(phase, 1));
    this.fireflyMaterial = scope.track(new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
      uniforms: { time: { value: 0 }, reduced: { value: 0 } },
      vertexShader: /* glsl */ `
        attribute float phase;
        uniform float time;
        uniform float reduced;
        varying float vGlow;
        void main() {
          float t = time + phase;
          float m = 1.0 - reduced;
          vec3 p = position + m * vec3(
            sin(t * 0.31) * 1.6 + sin(t * 0.83) * 0.4,
            sin(t * 0.47) * 0.35,
            cos(t * 0.27) * 1.6 + cos(t * 0.71) * 0.4);
          // Slow blink: mostly dim, brief bright pulse; steady half glow when reduced.
          float blink = pow(max(0.0, sin(t * 0.9)), 4.0);
          vGlow = mix(0.8, 0.35 + 0.65 * blink, m);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = clamp(260.0 / max(0.2, -mv.z), 2.5, 16.0);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        varying float vGlow;
        void main() {
          float d = length(gl_PointCoord - 0.5) * 2.0;
          float a = smoothstep(1.0, 0.0, d);
          a *= a;
          gl_FragColor = vec4(vec3(0.85, 1.0, 0.45) * vGlow, a * vGlow);
        }`,
    }));
    this.fireflies = new THREE.Points(geometry, this.fireflyMaterial);
    this.fireflies.name = 'island-fireflies';
    this.fireflies.frustumCulled = false;
    this.root.add(this.fireflies);

    const starGeometry = scope.track(new THREE.PlaneGeometry(1, 1));
    this.starMaterial = scope.track(new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
      side: THREE.DoubleSide,
      uniforms: { fade: { value: 0 } },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform float fade;
        varying vec2 vUv;
        void main() {
          // Head at uv.x = 1, tail fades toward 0; soft across the width.
          float along = pow(vUv.x, 1.6);
          float across = 1.0 - abs(vUv.y - 0.5) * 2.0;
          float a = along * across * fade;
          gl_FragColor = vec4(vec3(1.4, 1.45, 1.6) * a, a);
        }`,
    }));
    this.shootingStar = new THREE.Mesh(starGeometry, this.starMaterial);
    this.shootingStar.name = 'island-shooting-star';
    this.shootingStar.frustumCulled = false;
    this.shootingStar.matrixAutoUpdate = false;
    this.shootingStar.visible = false;
    this.root.add(this.shootingStar);

    this.nextStarIn = this.randomGap();
    this.setQuality(tier);
  }

  setQuality(tier: QualityTier): void {
    const available = this.fireflies.geometry.getAttribute('position').count;
    this.fireflies.geometry.setDrawRange(0, Math.min(FIREFLY_COUNTS[tier], available));
  }

  get fireflyCount(): number { return this.fireflies.geometry.drawRange.count; }
  get starActive(): boolean { return this.shootingStar.visible; }
  /** Where the current shooting star started, while one is crossing the sky (for the narrator's "seen" check). */
  get starPosition(): readonly [number, number, number] | null {
    return this.shootingStar.visible ? [this.start.x, this.start.y, this.start.z] : null;
  }

  update(dt: number, eye: readonly [number, number, number], reducedMotion: boolean): void {
    this.time += dt;
    this.fireflyMaterial.uniforms.time.value = this.time;
    this.fireflyMaterial.uniforms.reduced.value = reducedMotion ? 1 : 0;

    if (reducedMotion) {
      // Sudden flashes are exactly what reduced motion avoids.
      this.starAge = -1;
      this.shootingStar.visible = false;
      return;
    }
    if (this.starAge < 0) {
      this.nextStarIn -= dt;
      if (this.nextStarIn <= 0) this.launchStar(eye);
      return;
    }
    this.starAge += dt;
    const k = this.starAge / SHOOTING_STAR_DURATION;
    if (k >= 1) {
      this.starAge = -1;
      this.shootingStar.visible = false;
      this.nextStarIn = this.randomGap();
      return;
    }
    // Fade in fast, out slowly; streak lengthens as it travels.
    this.starMaterial.uniforms.fade.value = Math.min(1, k * 6) * (1 - k * k);
    const travel = 260 * k;
    const length = this.starLength * Math.min(1, 0.3 + k * 1.5);
    const centre = this.centre.copy(this.start).addScaledVector(this.dir, travel - length / 2);
    // Quad basis: local x along travel (scaled to length), local z toward the
    // visitor, local y across (streak width) so the streak always faces them.
    const toEye = this.eye.set(eye[0], eye[1], eye[2]).sub(centre).normalize();
    this.normal.crossVectors(toEye, this.dir).normalize();
    this.basis.makeBasis(
      this.side.copy(this.dir).multiplyScalar(length),
      this.normal.multiplyScalar(4.5),
      toEye,
    );
    this.basis.setPosition(centre);
    this.shootingStar.matrix.copy(this.basis);
    this.shootingStar.matrixWorldNeedsUpdate = true;
  }

  private launchStar(eye: readonly [number, number, number]): void {
    const bearing = this.random() * Math.PI * 2;
    const distance = 260 + this.random() * 220;
    const height = 170 + this.random() * 120;
    this.start.set(eye[0] + Math.cos(bearing) * distance, eye[1] + height, eye[2] + Math.sin(bearing) * distance);
    // Travel roughly sideways across the visitor's view and slightly downward.
    const heading = bearing + Math.PI / 2 + (this.random() - 0.5) * 0.9;
    this.dir.set(Math.cos(heading), -0.25 - this.random() * 0.25, Math.sin(heading)).normalize();
    this.starLength = 40 + this.random() * 40;
    this.starAge = 0;
    this.starMaterial.uniforms.fade.value = 0;
    this.shootingStar.visible = true;
  }

  private randomGap(): number {
    return SHOOTING_STAR_GAP[0] + this.random() * (SHOOTING_STAR_GAP[1] - SHOOTING_STAR_GAP[0]);
  }
}
