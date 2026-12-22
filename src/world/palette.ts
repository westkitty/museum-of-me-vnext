import * as THREE from 'three';
import type { ResourceScope } from '../assets/ResourceScope';
import type { ZoneId } from './layout';
import { sparkPbrMaps } from './SparkFinish';
import { applyArchitecturalFinish, type FinishZone } from '../render/ArchitecturalShading';

/**
 * Museum-wide colour grammar. The Rotunda and balcony are the bright neutral
 * baseline; every wing then owns a distinct family so visitors can understand
 * where they are before reading a sign.
 */
export interface Palette {
  readonly floor: THREE.Material;
  readonly wall: THREE.Material;
  readonly trim: THREE.Material;
  readonly ceiling: THREE.Material;
  readonly accent: THREE.Material;
}

const HEX: Record<ZoneId | 'shell' | 'sanctuaryZone', { floor: number; wall: number; trim: number; ceiling: number; accent: number }> = {
  // Baseline zero: luminous museum white with restrained warm metal.
  rotunda:   { floor: 0xf2f1ed, wall: 0xf8f7f2, trim: 0xc8ad72, ceiling: 0xffffff, accent: 0xd8c18d },
  balcony:   { floor: 0xe9e8e3, wall: 0xf5f4ef, trim: 0xbfa66f, ceiling: 0xffffff, accent: 0xd3bc87 },

  // Starsilk & Drakken: near-black, deep blue, and an azure signal.
  north:     { floor: 0x061521, wall: 0x0b2334, trim: 0x1a789f, ceiling: 0x020914, accent: 0x45c8ff },

  // Dex systems / technical systems: cool teal, cyan, slate.
  east:      { floor: 0x244248, wall: 0x31575d, trim: 0x52a9a4, ceiling: 0x172d32, accent: 0x72d2cc },

  // Games & play: coral, amber, orange with warm depth.
  south:     { floor: 0x6d3f32, wall: 0x8f5741, trim: 0xd26a46, ceiling: 0x44281f, accent: 0xf1a35d },

  // Archive & canon: plum, ink-violet, muted rose.
  west:      { floor: 0x3d304d, wall: 0x554064, trim: 0xa978ae, ceiling: 0x261e31, accent: 0xd0a0cc },

  // Music / promptcraft / media: ochre, amber, warm gold.
  media:     { floor: 0x5b4329, wall: 0x765538, trim: 0xd1a04c, ceiling: 0x352717, accent: 0xf0c36d },

  // Local systems: moss, forest, restrained mint.
  infra:     { floor: 0x314334, wall: 0x405946, trim: 0x78a86b, ceiling: 0x202d22, accent: 0xa8d696 },

  // Museum Cinema: midnight blue and bronze (its own materials live in Cinema.ts).
  cinema:    { floor: 0x22283c, wall: 0x141a2e, trim: 0xb08a4a, ceiling: 0x0c1020, accent: 0x4f9ad0 },
  // WorldsVault graybox: excavated rock to obsidian, with an azure thread.
  worldsvault: { floor: 0x3b3936, wall: 0x2c2a28, trim: 0x5e6670, ceiling: 0x1a1918, accent: 0x3fb4ff },

  // Exterior stays pale so garden colour and the building silhouette dominate.
  plaza:     { floor: 0xd8d4ca, wall: 0xe4e0d7, trim: 0xb8a47a, ceiling: 0xf0ede6, accent: 0xd7bd83 },

  sanctuary: { floor: 0x3a342d, wall: 0x453e35, trim: 0x9c8b68, ceiling: 0x24201b, accent: 0xd9c69a },
  shell:     { floor: 0xd1cdc4, wall: 0xe2ded5, trim: 0xb8a47a, ceiling: 0xbdb8ad, accent: 0xd7bd83 },
  sanctuaryZone: { floor: 0x2a2622, wall: 0x35302a, trim: 0x8a7a5c, ceiling: 0x1c1916, accent: 0xd9c69a },
};

/** Builds and caches one palette per zone. All materials belong to `scope`. */
export class PaletteSet {
  private readonly cache = new Map<string, Palette>();

  constructor(private readonly scope: ResourceScope) {}

  get(zone: ZoneId | 'shell'): Palette {
    const cached = this.cache.get(zone);
    if (cached) return cached;
    const hex = HEX[zone] ?? HEX.shell;
    const isHub = zone === 'rotunda' || zone === 'balcony';
    const isExterior = zone === 'plaza' || zone === 'shell';
    const isDark = zone === 'north' || zone === 'cinema' || zone === 'worldsvault';
    const floorFinish = isHub ? 'MUSEUM_terrazzo_floor'
      : isExterior ? 'MUSEUM_warm_limestone'
        : isDark ? 'MUSEUM_dark_basalt'
          : zone === 'sanctuary' ? 'MUSEUM_oiled_cedar'
            : 'MUSEUM_veined_neutral_stone';
    const wallFinish = isHub ? 'MUSEUM_painted_plaster'
      : isExterior ? 'MUSEUM_warm_limestone'
        : isDark ? 'MUSEUM_dark_basalt'
          : 'MUSEUM_veined_neutral_stone';
    const trimFinish = (isHub || isExterior || zone === 'media' || zone === 'cinema' || zone === 'sanctuary')
      ? 'MUSEUM_brushed_brass'
      : 'MUSEUM_patinated_bronze';
    const floorRoughness = isHub ? 0.24 : isExterior ? 0.48 : zone === 'sanctuary' ? 0.44 : 0.30;
    const p: Palette = {
      floor: this.mineral(hex.floor, floorRoughness, zone, hex.accent, floorFinish, 1.65),
      wall: this.mineral(hex.wall, 0.72, zone, hex.accent, wallFinish, 1.2),
      trim: this.metal(hex.trim, 0.22, 0.90, trimFinish, 2.0),
      ceiling: this.mineral(hex.ceiling, 0.84, zone, hex.accent, wallFinish, 1.0),
      accent: this.metal(hex.accent, 0.24, 0.78, 'MUSEUM_brushed_brass', 1.85, 0.16),
    };
    this.cache.set(zone, p);
    return p;
  }

  private metal(
    color: number,
    roughness: number,
    metalness: number,
    finishName: string,
    envMapIntensity: number,
    emissiveBoost = 0,
  ): THREE.Material {
    const pbr = sparkPbrMaps(this.scope, finishName);
    return this.scope.track(new THREE.MeshStandardMaterial({
      color,
      roughness,
      metalness,
      map: pbr.map,
      ...(pbr.normalMap ? { normalMap: pbr.normalMap, normalScale: new THREE.Vector2(0.6, 0.6) } : {}),
      ...(pbr.roughnessMap ? { roughnessMap: pbr.roughnessMap } : {}),
      envMapIntensity,
      ...(emissiveBoost > 0 ? { emissive: new THREE.Color(color), emissiveIntensity: emissiveBoost } : {}),
    }));
  }

  /** Stone surfaces share Spark PBR finishes and one world-space architectural shader. */
  private mineral(
    color: number,
    roughness: number,
    zone: FinishZone,
    accent: number,
    finishName: string,
    envMapIntensity: number,
  ): THREE.Material {
    const pbr = sparkPbrMaps(this.scope, finishName);
    const material = this.scope.track(new THREE.MeshStandardMaterial({
      color,
      roughness,
      map: pbr.map,
      ...(pbr.normalMap ? { normalMap: pbr.normalMap, normalScale: new THREE.Vector2(0.9, 0.9) } : {}),
      ...(pbr.roughnessMap ? { roughnessMap: pbr.roughnessMap } : {}),
      envMapIntensity,
    }));
    return applyArchitecturalFinish(material, zone, new THREE.Color(accent));
  }

  /** Glass for the dome and clerestories. */
  glass(): THREE.Material {
    const cached = this.cache.get('__glass');
    if (cached) return cached.floor;
    const m = this.scope.track(
      new THREE.MeshStandardMaterial({
        color: 0x3a5a6a,
        roughness: 0.06,
        metalness: 0,
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    this.cache.set('__glass', { floor: m, wall: m, trim: m, ceiling: m, accent: m });
    return m;
  }
}
