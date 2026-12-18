import {
  LAND_SUPPORT_Y,
  LIGHTHOUSE_PENINSULA_CENTER,
  OBSERVATORY_CENTER,
  PIER_JUNCTION,
} from '../world/exterior/IslandSiteLayout';
import { ROOF_CAFE_DECK, ROOF_DECK_Y, ROOF_GREENHOUSE_DECK } from '../world/exterior/rooftopLayout';
import { GROUND_Y, type Vec3 } from '../world/layout';
import { CANONICAL_POCKET_WORLDS } from '../world/pocket/PocketWorldRegistry';
import {
  ALL_POCKET_WORLD_IDS,
  isStampedWorldId,
  type PocketWorldId,
} from '../world/pocket/types';
import type { Passport } from '../state/Passport';

export type AttentionChannel = 'water' | 'foliage' | 'architecture' | 'sky' | 'light' | 'memorial';

export interface ApprovedTransformationSpec {
  readonly workOrderId: string;
  readonly worldId: PocketWorldId;
  readonly approvedName: string;
  readonly siteLabel: string;
  readonly anchor: Vec3;
  readonly effectRadius: number;
  readonly lightBudgetWeight: number;
  readonly attentionChannel: AttentionChannel;
  readonly hostWorld: 'exterior' | 'interior';
  readonly returnAnchor: Vec3;
  readonly isBonus: boolean;
  readonly requiresFirstBatchSceneMount: boolean;
}

function returnAnchorFor(id: PocketWorldId): Vec3 {
  const def = CANONICAL_POCKET_WORLDS.find((entry) => entry.id === id);
  return def ? def.returnAnchor.position : [0, GROUND_Y, 145];
}

function hostWorldFor(id: PocketWorldId): 'exterior' | 'interior' {
  const def = CANONICAL_POCKET_WORLDS.find((entry) => entry.id === id);
  return def?.returnAnchor.hostWorld ?? 'exterior';
}

const GREENHOUSE_CENTER_X = (ROOF_GREENHOUSE_DECK.minX + ROOF_GREENHOUSE_DECK.maxX) / 2;
const GREENHOUSE_CENTER_Z = (ROOF_GREENHOUSE_DECK.minZ + ROOF_GREENHOUSE_DECK.maxZ) / 2;
const CAFE_CENTER_X = (ROOF_CAFE_DECK.minX + ROOF_CAFE_DECK.maxX) / 2;
const CAFE_CENTER_Z = (ROOF_CAFE_DECK.minZ + ROOF_CAFE_DECK.maxZ) / 2;

/**
 * Owner-approved Living Museum transformation specifications (Bible 2026-12-17,
 * commit 3bda1ce). Preserves all 10 stamped worlds (W01..W10) and treats L01
 * strictly as a separate non-stamp bonus world.
 */
export const APPROVED_TRANSFORMATIONS: readonly ApprovedTransformationSpec[] = Object.freeze([
  {
    workOrderId: '100-04',
    worldId: 'W01',
    approvedName: 'Ocean Procession',
    siteLabel: 'East Lagoon Fountain',
    anchor: [88, -0.2, 2],
    effectRadius: 18,
    lightBudgetWeight: 0.28,
    attentionChannel: 'water',
    hostWorld: hostWorldFor('W01'),
    returnAnchor: returnAnchorFor('W01'),
    isBonus: false,
    requiresFirstBatchSceneMount: true,
  },
  {
    workOrderId: '100-06',
    worldId: 'W02',
    approvedName: 'Echoes of Prehistory',
    siteLabel: 'Western Fern Ravine',
    anchor: [-136, LAND_SUPPORT_Y + 2.2, -6],
    effectRadius: 22,
    lightBudgetWeight: 0.14,
    attentionChannel: 'foliage',
    hostWorld: hostWorldFor('W02'),
    returnAnchor: returnAnchorFor('W02'),
    isBonus: false,
    requiresFirstBatchSceneMount: true,
  },
  {
    workOrderId: '100-07',
    worldId: 'W03',
    approvedName: 'Mechanical Heartbeat',
    siteLabel: 'Southwest Clockwork Sundial & Front Facade',
    anchor: [-38.5, LAND_SUPPORT_Y + 1.4, 134],
    effectRadius: 26,
    lightBudgetWeight: 0.3,
    attentionChannel: 'architecture',
    hostWorld: hostWorldFor('W03'),
    returnAnchor: returnAnchorFor('W03'),
    isBonus: false,
    requiresFirstBatchSceneMount: true,
  },
  {
    workOrderId: '100-08',
    worldId: 'W04',
    approvedName: 'Kinetic Symphony',
    siteLabel: 'E19 DexTilt Gallery & Rotunda Ceiling',
    anchor: [0, 8.5, 18],
    effectRadius: 14,
    lightBudgetWeight: 0.22,
    attentionChannel: 'light',
    hostWorld: hostWorldFor('W04'),
    returnAnchor: returnAnchorFor('W04'),
    isBonus: false,
    requiresFirstBatchSceneMount: false,
  },
  {
    workOrderId: '100-05',
    worldId: 'W05',
    approvedName: 'Impossible Bloom',
    siteLabel: 'Rooftop Glass Greenhouse',
    anchor: [GREENHOUSE_CENTER_X, ROOF_DECK_Y + 2.2, GREENHOUSE_CENTER_Z],
    effectRadius: 15,
    lightBudgetWeight: 0.18,
    attentionChannel: 'foliage',
    hostWorld: hostWorldFor('W05'),
    returnAnchor: returnAnchorFor('W05'),
    isBonus: false,
    requiresFirstBatchSceneMount: false,
  },
  {
    workOrderId: '100-09',
    worldId: 'W06',
    approvedName: 'Sky Procession',
    siteLabel: 'Museum Skyline & Rooftop Cafe Overlook',
    anchor: [CAFE_CENTER_X, ROOF_DECK_Y + 14.0, CAFE_CENTER_Z],
    effectRadius: 34,
    lightBudgetWeight: 0.2,
    attentionChannel: 'sky',
    hostWorld: hostWorldFor('W06'),
    returnAnchor: returnAnchorFor('W06'),
    isBonus: false,
    requiresFirstBatchSceneMount: false,
  },
  {
    workOrderId: '100-10',
    worldId: 'W07',
    approvedName: 'Impossible Delivery System',
    siteLabel: 'Testing Lab Calibration Portal Pair',
    anchor: [-22, 4.2, 62],
    effectRadius: 12,
    lightBudgetWeight: 0.16,
    attentionChannel: 'architecture',
    hostWorld: hostWorldFor('W07'),
    returnAnchor: returnAnchorFor('W07'),
    isBonus: false,
    requiresFirstBatchSceneMount: false,
  },
  {
    workOrderId: '100-11',
    worldId: 'W08',
    approvedName: 'Prismatic Courtyard',
    siteLabel: 'Reflecting Rill & Arrival Courtyard',
    anchor: [-2, LAND_SUPPORT_Y + 1.2, 146],
    effectRadius: 16,
    lightBudgetWeight: 0.24,
    attentionChannel: 'light',
    hostWorld: hostWorldFor('W08'),
    returnAnchor: returnAnchorFor('W08'),
    isBonus: false,
    requiresFirstBatchSceneMount: false,
  },
  {
    workOrderId: '100-12',
    worldId: 'W09',
    approvedName: 'Celestial Resurrection',
    siteLabel: 'Ruined Southern Observatory',
    anchor: [OBSERVATORY_CENTER[0], OBSERVATORY_CENTER[1] + 5.5, OBSERVATORY_CENTER[2]],
    effectRadius: 24,
    lightBudgetWeight: 0.32,
    attentionChannel: 'sky',
    hostWorld: hostWorldFor('W09'),
    returnAnchor: returnAnchorFor('W09'),
    isBonus: false,
    requiresFirstBatchSceneMount: false,
  },
  {
    workOrderId: '100-13',
    worldId: 'W10',
    approvedName: "Hero's Return",
    siteLabel: 'Southern Arrival Pier Memorial',
    anchor: [PIER_JUNCTION[0] + 6, LAND_SUPPORT_Y + 2.0, PIER_JUNCTION[1] + 8],
    effectRadius: 16,
    lightBudgetWeight: 0.15,
    attentionChannel: 'memorial',
    hostWorld: hostWorldFor('W10'),
    returnAnchor: returnAnchorFor('W10'),
    isBonus: false,
    requiresFirstBatchSceneMount: false,
  },
  {
    workOrderId: '100-14',
    worldId: 'L01',
    approvedName: 'Guardian of the Horizon',
    siteLabel: 'Southeast Lighthouse Peninsula & Offshore Horizon',
    anchor: [LIGHTHOUSE_PENINSULA_CENTER[0], 18.0, LIGHTHOUSE_PENINSULA_CENTER[2]],
    effectRadius: 42,
    lightBudgetWeight: 0.34,
    attentionChannel: 'light',
    hostWorld: hostWorldFor('L01'),
    returnAnchor: returnAnchorFor('L01'),
    isBonus: true,
    requiresFirstBatchSceneMount: false,
  },
]);

export const TRANSFORMATION_BY_WORLD: ReadonlyMap<PocketWorldId, ApprovedTransformationSpec> =
  new Map(APPROVED_TRANSFORMATIONS.map((spec) => [spec.worldId, spec]));

export const PROTECTED_QUIET_ZONES: readonly {
  readonly id: string;
  readonly label: string;
  readonly center: Vec3;
  readonly radius: number;
}[] = Object.freeze([
  {
    id: 'dexter-sanctuary',
    label: 'Dexter Sanctuary',
    center: [-34, 1.5, -24],
    radius: 14,
  },
  {
    id: 'worldsvault-quiet',
    label: 'Worldsvault Quiet Zone',
    center: [0, -8, -42],
    radius: 18,
  },
]);

/** Real Passport completion query: W01..W10 check stamps; L01 checks bonusCompleted. */
export function isWorldCompleted(passport: Passport, worldId: PocketWorldId): boolean {
  if (worldId === 'L01') return passport.hasBonusCompleted('L01');
  return isStampedWorldId(worldId) && passport.hasStamp(worldId);
}

/** Lists all completed worlds in canonical order (including non-stamp bonus L01). */
export function listCompletedWorlds(passport: Passport): PocketWorldId[] {
  return ALL_POCKET_WORLD_IDS.filter((id) => isWorldCompleted(passport, id));
}

/** True only when all 10 stamped worlds AND bonus L01 are completed. */
export function hasAllElevenCompleted(passport: Passport): boolean {
  return passport.earnedCount === 10 && passport.hasBonusCompleted('L01');
}

export function dist2D(ax: number, az: number, bx: number, bz: number): number {
  return Math.hypot(bx - ax, bz - az);
}

export function dist3D(a: Vec3, b: Vec3): number {
  return Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
}

export function segmentIntersectsCircle2D(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  cx: number,
  cz: number,
  radius: number,
): boolean {
  const dx = bx - ax;
  const dz = bz - az;
  const lenSq = dx * dx + dz * dz;
  if (lenSq < 1e-9) return Math.hypot(cx - ax, cz - az) <= radius;
  const t = Math.max(0, Math.min(1, ((cx - ax) * dx + (cz - az) * dz) / lenSq));
  const px = ax + t * dx;
  const pz = az + t * dz;
  return Math.hypot(cx - px, cz - pz) <= radius;
}

export function normalizeAngle(rad: number): number {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}
