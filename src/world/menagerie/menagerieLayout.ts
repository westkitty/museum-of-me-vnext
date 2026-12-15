import type { Vec3 } from '../layout';
import {
  DOME_CENTER,
  DOME_OUTER_RADIUS,
  PROTECTED_CINEMA_ENVELOPE,
  ROOF_DECK_Y,
  ROOF_RAIL_COLLIDER_HEIGHT,
  ROOF_RAIL_HEIGHT,
  ROOF_RAIL_THICKNESS,
  ROOF_SLAB_THICKNESS,
  WEST_UPPER_BRIDGE_LANDING,
  WEST_UPPER_RAMP,
  WEST_UPPER_WALKWAY_LINK,
  type DeckRect,
} from '../exterior/rooftopLayout';
import type { EnclosureClass, MenagerieSpecimenId } from './types';

/**
 * Authoritative pure-data layout for the Drakken Menagerie rooftop extension.
 * Zero Three.js imports so unit tests and runtime share one spatial truth.
 */

export const MENAGERIE_DECK_Y = ROOF_DECK_Y;
export const MENAGERIE_SLAB_THICKNESS = ROOF_SLAB_THICKNESS;
export const MENAGERIE_RAIL_HEIGHT = ROOF_RAIL_HEIGHT;
export const MENAGERIE_RAIL_COLLIDER_HEIGHT = ROOF_RAIL_COLLIDER_HEIGHT;
export const MENAGERIE_RAIL_THICKNESS = ROOF_RAIL_THICKNESS;

/** 4.5 m threshold gate opening along Z = -10.0 connecting Upper Bridge/Walkway to the Menagerie. */
export const MENAGERIE_NORTH_GATE = {
  minX: WEST_UPPER_RAMP.maxX, // -39.5
  maxX: WEST_UPPER_WALKWAY_LINK.maxX, // -35.0
  z: WEST_UPPER_BRIDGE_LANDING.minZ, // -10.0
} as const;

/** Arrival Threshold Neck linking the Upper Bridge to the Main Menagerie Terrace. */
export const MENAGERIE_ARRIVAL_DECK: DeckRect = {
  minX: -39.5,
  maxX: -16.5,
  minZ: -20.0,
  maxZ: -10.0,
  y: MENAGERIE_DECK_Y,
};

/** Main Menagerie Terrace (strictly west of X=14.0, north of Dome R=15.22, south of North Cornice Z=-105). */
export const MENAGERIE_MAIN_DECK: DeckRect = {
  minX: -39.5,
  maxX: 12.0,
  minZ: -97.0,
  maxZ: -20.0,
  y: MENAGERIE_DECK_Y,
};

export const ALL_MENAGERIE_DECKS: readonly DeckRect[] = [
  MENAGERIE_ARRIVAL_DECK,
  MENAGERIE_MAIN_DECK,
];

/** Panoramic observation bay overlooking all seven habitats as a single skyline. */
export const MENAGERIE_BELVEDERE = {
  center: [-13.0, MENAGERIE_DECK_Y, -22.5] as Vec3,
  viewTarget: [-13.0, MENAGERIE_DECK_Y + 3.5, -72.0] as Vec3,
  size: [7.0, 4.0] as const,
} as const;

export interface MenagerieHabitatSpec {
  readonly specimenId: MenagerieSpecimenId;
  readonly habitatTitle: string;
  readonly enclosureClass: EnclosureClass;
  readonly center: Vec3;
  readonly size: readonly [number, number, number]; // [widthX, heightY, depthZ]
  readonly modelOffsetY: number;
  readonly modelScale: number;
  readonly facingYaw: number;
  readonly apparatusPos: Vec3;
  readonly apparatusLabel: string;
  readonly plaquePos: Vec3;
  readonly visitorSpot: Vec3;
}

export const MENAGERIE_HABITATS: readonly MenagerieHabitatSpec[] = [
  {
    specimenId: 'feralseed',
    habitatTitle: 'The Countergarden',
    enclosureClass: 'small',
    center: [-28.0, MENAGERIE_DECK_Y, -27.0],
    size: [10.0, 6.8, 10.0],
    modelOffsetY: 2.65,
    modelScale: 1.30,
    facingYaw: Math.PI * 0.5,
    apparatusPos: [-21.8, MENAGERIE_DECK_Y, -27.0],
    apparatusLabel: 'Countergarden Sample Tray',
    plaquePos: [-21.8, MENAGERIE_DECK_Y, -24.2],
    visitorSpot: [-19.6, MENAGERIE_DECK_Y, -27.0],
  },
  {
    specimenId: 'magma-pleuron',
    habitatTitle: 'The Tectonic Nursery',
    enclosureClass: 'small',
    center: [-28.0, MENAGERIE_DECK_Y, -46.0],
    size: [11.0, 4.6, 11.0],
    modelOffsetY: 2.48,
    modelScale: 1.18,
    facingYaw: Math.PI * 0.5,
    apparatusPos: [-21.3, MENAGERIE_DECK_Y, -46.0],
    apparatusLabel: 'Brass Thermal Valve',
    plaquePos: [-21.3, MENAGERIE_DECK_Y, -43.2],
    visitorSpot: [-19.1, MENAGERIE_DECK_Y, -46.0],
  },
  {
    specimenId: 'foldhowl',
    habitatTitle: 'The Impossible Kennel',
    enclosureClass: 'small',
    center: [-28.0, MENAGERIE_DECK_Y, -66.0],
    size: [9.6, 6.0, 9.6],
    modelOffsetY: 2.55,
    modelScale: 1.32,
    facingYaw: Math.PI * 0.42,
    apparatusPos: [-22.0, MENAGERIE_DECK_Y, -66.0],
    apparatusLabel: 'Geometric Twist Toy',
    plaquePos: [-22.0, MENAGERIE_DECK_Y, -63.2],
    visitorSpot: [-19.8, MENAGERIE_DECK_Y, -66.0],
  },
  {
    specimenId: 'lyriboris',
    habitatTitle: 'The Resonance Pavilion',
    enclosureClass: 'small',
    center: [2.0, MENAGERIE_DECK_Y, -30.0],
    size: [13.5, 7.0, 11.4],
    modelOffsetY: 3.55,
    modelScale: 1.06,
    facingYaw: -Math.PI * 0.5,
    apparatusPos: [-5.9, MENAGERIE_DECK_Y, -30.0],
    apparatusLabel: 'Miniature Chamber Keyboard',
    plaquePos: [-5.9, MENAGERIE_DECK_Y, -27.2],
    visitorSpot: [-8.1, MENAGERIE_DECK_Y, -30.0],
  },
  {
    specimenId: 'gridsaint',
    habitatTitle: 'The City of Good Behavior',
    enclosureClass: 'medium',
    center: [2.0, MENAGERIE_DECK_Y, -50.0],
    size: [12.0, 11.2, 11.5],
    modelOffsetY: 4.25,
    modelScale: 1.34,
    facingYaw: -Math.PI * 0.5,
    apparatusPos: [-5.2, MENAGERIE_DECK_Y, -50.0],
    apparatusLabel: 'Hand-Crank Generator',
    plaquePos: [-5.2, MENAGERIE_DECK_Y, -47.2],
    visitorSpot: [-7.4, MENAGERIE_DECK_Y, -50.0],
  },
  {
    specimenId: 'cradle-exe',
    habitatTitle: 'The Safe Little Place',
    enclosureClass: 'medium',
    center: [2.0, MENAGERIE_DECK_Y, -68.5],
    size: [11.5, 8.4, 11.0],
    modelOffsetY: 3.65,
    modelScale: 1.42,
    facingYaw: -Math.PI * 0.5,
    apparatusPos: [-4.9, MENAGERIE_DECK_Y, -68.5],
    apparatusLabel: 'Mechanical Music Box',
    plaquePos: [-4.9, MENAGERIE_DECK_Y, -65.7],
    visitorSpot: [-7.1, MENAGERIE_DECK_Y, -68.5],
  },
  {
    specimenId: 'skymourn',
    habitatTitle: 'The Monument to Contained Grief',
    enclosureClass: 'monumental',
    center: [-13.0, MENAGERIE_DECK_Y, -86.5],
    size: [15.0, 18.0, 15.0],
    modelOffsetY: 8.75,
    modelScale: 1.24,
    facingYaw: 0,
    apparatusPos: [-13.0, MENAGERIE_DECK_Y, -77.6],
    apparatusLabel: 'Institutional Thermal Dial',
    plaquePos: [-10.0, MENAGERIE_DECK_Y, -77.6],
    visitorSpot: [-13.0, MENAGERIE_DECK_Y, -75.4],
  },
];

export const MENAGERIE_HABITAT_BY_ID = new Map<MenagerieSpecimenId, MenagerieHabitatSpec>(
  MENAGERIE_HABITATS.map((h) => [h.specimenId, h]),
);

export const MENAGERIE_WAYPOINTS = {
  thresholdGate: [-37.25, MENAGERIE_DECK_Y, -10.0] as Vec3,
  arrivalPlaza: [-28.0, MENAGERIE_DECK_Y, -16.0] as Vec3,
  belvedere: MENAGERIE_BELVEDERE.center,
  centralPromenadeMid: [-13.0, MENAGERIE_DECK_Y, -48.0] as Vec3,
  centralPromenadeNorth: [-13.0, MENAGERIE_DECK_Y, -72.0] as Vec3,
  foldhowlWalkWest: [-35.5, MENAGERIE_DECK_Y, -66.0] as Vec3,
  foldhowlWalkNorth: [-28.0, MENAGERIE_DECK_Y, -73.5] as Vec3,
  foldhowlWalkEast: [-20.5, MENAGERIE_DECK_Y, -66.0] as Vec3,
  foldhowlWalkSouth: [-28.0, MENAGERIE_DECK_Y, -58.5] as Vec3,
} as const;

export function isMenagerieClearOfProtectedStructures(): boolean {
  for (const deck of ALL_MENAGERIE_DECKS) {
    if (deck.maxX >= PROTECTED_CINEMA_ENVELOPE.minX) return false;
    // Check corners & closest point to Dome center (0, 0) in XZ
    const cx = Math.max(deck.minX, Math.min(DOME_CENTER[0], deck.maxX));
    const cz = Math.max(deck.minZ, Math.min(DOME_CENTER[2], deck.maxZ));
    if (Math.hypot(cx - DOME_CENTER[0], cz - DOME_CENTER[2]) <= DOME_OUTER_RADIUS) return false;
    if (deck.minZ <= -105.0) return false;
  }
  return true;
}
