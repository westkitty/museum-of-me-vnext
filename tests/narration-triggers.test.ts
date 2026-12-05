import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { NarrationTriggers, islandPlaces, nearestFirefly, wingProgress, type NarrationHost } from '../src/app/NarrationTriggers';
import { WAYMARKER_POSTS } from '../src/world/exterior/ExteriorWaymarkers';
import { ZONES } from '../src/world/layout';
import type { NarrationMemoryState } from '../src/audio/NarrationDirector';
import { NARRATION_SCRIPT, type NarrationEvent } from '../src/content/narrationScript';
import {
  ANCIENT_TREE_CENTER, ISLAND_OUTLINE, LIGHTHOUSE_PENINSULA_CENTER, OBSERVATORY_CENTER, PIER_JUNCTION, PIER_JUNCTION_TO_DOORS, ROOTBOUND_HOLLOW_CENTER, isSiteLand,
} from '../src/world/exterior/IslandSiteLayout';
import { LIGHTHOUSE_GALLERY_Y } from '../src/world/exterior/ExteriorLighthouse';
import { HOT_DOG_STAND_CENTER, ROOF_CAFE_DECK, ROOF_CAFE_TABLES, ROOF_DECK_Y } from '../src/world/exterior/rooftopLayout';

describe('island places come from the island layout', () => {
  it('finds each place at its own coordinates', () => {
    const [lx, , lz] = LIGHTHOUSE_PENINSULA_CENTER;
    expect(islandPlaces(lx + 5, 1.6, lz)).toEqual(expect.arrayContaining(['outside', 'lighthouse']));
    expect(islandPlaces(lx + 5, 1.6, lz)).not.toContain('lighthouse-climb');
    expect(islandPlaces(lx + 3, 7.5, lz)).toEqual(expect.arrayContaining(['lighthouse-climb', 'lighthouse-half']));
    expect(islandPlaces(lx + 5, LIGHTHOUSE_GALLERY_Y, lz)).toContain('lighthouse-gallery');
    expect(islandPlaces(lx + 3, LIGHTHOUSE_GALLERY_Y, lz)).toContain('lighthouse-lens');
    expect(islandPlaces(lx + 6, LIGHTHOUSE_GALLERY_Y, lz)).not.toContain('lighthouse-lens');
    expect(islandPlaces(OBSERVATORY_CENTER[0] + 10, OBSERVATORY_CENTER[1], OBSERVATORY_CENTER[2])).toContain('observatory');
    expect(islandPlaces(OBSERVATORY_CENTER[0] + 2, OBSERVATORY_CENTER[1], OBSERVATORY_CENTER[2])).toContain('observatory-inside');
    expect(islandPlaces(ANCIENT_TREE_CENTER[0] + 5, 0, ANCIENT_TREE_CENTER[2])).toContain('ancient-tree');
    expect(islandPlaces(ROOTBOUND_HOLLOW_CENTER[0], -0.38, ROOTBOUND_HOLLOW_CENTER[2])).toEqual(expect.arrayContaining(['rootbound-hollow', 'rootbound-inside']));
    const [tx, , tz] = ROOF_CAFE_TABLES[0];
    expect(islandPlaces(tx + 1, ROOF_DECK_Y, tz)).toEqual(expect.arrayContaining(['rooftop-cafe', 'cafe-tables']));
    expect(islandPlaces(HOT_DOG_STAND_CENTER[0], ROOF_DECK_Y, HOT_DOG_STAND_CENTER[2])).toContain('hot-dog-cart');
    expect(islandPlaces(HOT_DOG_STAND_CENTER[0], 0, HOT_DOG_STAND_CENTER[2])).not.toContain('hot-dog-cart'); // under the roof
    expect(islandPlaces(0, 0, PIER_JUNCTION[1] - PIER_JUNCTION_TO_DOORS + 10)).toContain('plaza');
    expect(islandPlaces(0, 0, PIER_JUNCTION[1] + 30)).not.toContain('plaza');
    expect(islandPlaces(WAYMARKER_POSTS[0].x + 2, 0, WAYMARKER_POSTS[0].z)).toContain('waymarkers');
    expect(islandPlaces(ROOF_CAFE_DECK.minX + 0.5, ROOF_DECK_Y, (ROOF_CAFE_DECK.minZ + ROOF_CAFE_DECK.maxZ) / 2)).toContain('cafe-edge');
    expect(islandPlaces((ROOF_CAFE_DECK.minX + ROOF_CAFE_DECK.maxX) / 2, ROOF_DECK_Y, (ROOF_CAFE_DECK.minZ + ROOF_CAFE_DECK.maxZ) / 2)).not.toContain('cafe-edge');
  });

  it('finds the coast and the water\'s edge from the island outline, not the lagoon', () => {
    // Step inward from the midpoint of a coast edge, toward the island's middle.
    const [ax, az] = ISLAND_OUTLINE[0];
    const [bx, bz] = ISLAND_OUTLINE[1];
    const mx = (ax + bx) / 2, mz = (az + bz) / 2;
    const len = Math.hypot(mx, mz);
    const at = (d: number) => islandPlaces(mx - (mx / len) * d, 0, mz - (mz / len) * d);
    const firstLand = [1, 1.5, 2, 3, 4, 5].find((d) => isSiteLand(mx - (mx / len) * d, mz - (mz / len) * d))!;
    expect(at(firstLand)).toEqual(expect.arrayContaining(['shore']));
    expect(at(30)).not.toContain('shore');
    expect(islandPlaces(OBSERVATORY_CENTER[0], 2.5, OBSERVATORY_CENTER[2])).not.toContain('shore');
  });

  it('reads the south wing from its entrance toward the rotunda', () => {
    const zone = ZONES.find((z) => z.id === 'south')!;
    const slab = zone.shapes.find((shape) => shape.kind === 'slab');
    if (!slab || slab.kind !== 'slab') throw new Error('south wing has no slab');
    const at = (f: number) => { const along = slab.alongMin + f * (slab.alongMax - slab.alongMin); return wingProgress('south', slab.dir[0] * along, slab.dir[2] * along)!; };
    expect(at(0.95)).toBeCloseTo(0.05, 5);   // by the entrance: just begun
    expect(at(0.05)).toBeCloseTo(0.95, 5);   // by the rotunda: the end
  });

  it('measures how far along a wing the visitor is, from the rotunda end', () => {
    for (const id of ['north', 'east', 'west', 'media', 'infra']) { // (south is read the other way: see above)
      const zone = ZONES.find((z) => z.id === id)!;
      const slab = zone.shapes.find((shape) => shape.kind === 'slab');
      if (!slab || slab.kind !== 'slab') continue;
      const at = (f: number) => {
        const along = slab.alongMin + f * (slab.alongMax - slab.alongMin);
        return wingProgress(id, slab.dir[0] * along, slab.dir[2] * along)!;
      };
      expect(at(0.1), id).toBeCloseTo(0.1, 5);
      expect(at(0.95), id).toBeCloseTo(0.95, 5);
    }
  });
});

function fakeHost() {
  const said: string[] = [];
  const keys = new Set<string>();
  const host = {
    narration: {
      has: () => true,
      isSpeaking: false,
      play: (id: string) => { said.push(id); return Promise.resolve({ id, audio: 'played', captioned: true, durationSeconds: 3, error: null }); },
    },
    isOutside: true,
    currentZone: 'plaza',
    player: { position: { x: 0, y: 0, z: 400 }, pitch: 0, airJumpsInUse: 0 },
    input: { isDown: (a: string) => keys.has(a) },
    cameraForwardXZ: () => [0, 1] as const,       // facing away from the museum
    interactionExhibitId: null,
    hotDogServes: 0,
    filmState: null as string | null,
    resolutionAtFloor: false,
    shootingStar: null as readonly [number, number, number] | null,
    cameraForward: () => [0, 0, 1] as const,
    reducedMotion: false,
    fishCentres: [] as readonly (readonly [number, number])[],
    beamPoints: () => [[0, 0, 0], [0, 0, 0]] as readonly (readonly [number, number, number])[],
    uiOpen: false,
    inputMode: 'keyboard' as 'keyboard' | 'touch',
  };
  return { host, said, keys };
}

describe('NarrationTriggers feeds the director from live museum state', () => {
  it('reports starting to move, sprinting, a double jump, a hot dog served and being stuck', async () => {
    let t = 0;
    const { host, said, keys } = fakeHost();
    let mem: NarrationMemoryState | null = null;
    const triggers = new NarrationTriggers(host as unknown as NarrationHost, { load: () => mem, save: (s) => { mem = s; } }, () => t);
    let walls = false;                                // true: pressing forward goes nowhere
    const tick = async (seconds: number) => {
      for (let i = 0; i < seconds * 4; i++) {
        t += 0.25;
        if (keys.has('forward') && !walls) host.player.position.z += 0.5;
        triggers.update(0.25);
        await Promise.resolve();
      }
    };
    triggers.arrive();
    await tick(1);
    expect(said).toEqual(['arr-01']);
    await tick(45);                                   // arr-02 and arr-03
    keys.add('forward'); await tick(9);               // first movement: arr-11
    keys.add('run'); await tick(9);                   // sprint: ctl-04
    keys.clear(); host.player.airJumpsInUse = 1; await tick(9); host.player.airJumpsInUse = 0;
    host.hotDogServes = 1; await tick(9);
    walls = true; keys.add('forward'); await tick(12); // pressing to move without moving: ctl-06 (saf-04 needs 10 s more after the gap)
    // Standing still for 20 s during the arrival lines is its own line (ctl-05); hot-02 follows hot-01.
    expect(said).toEqual(['arr-01', 'arr-02', 'arr-10', 'ctl-05', 'arr-03', 'arr-11', 'ctl-04', 'ctl-02', 'hot-01', 'hot-02', 'ctl-06']);
    expect(mem!.visits).toBe(1);
  });
});

describe('the night sky', () => {
  it('counts a shooting star once, and only when it crosses near where the visitor is looking', async () => {
    let t = 0;
    const { host, said } = fakeHost();
    let mem: NarrationMemoryState | null = null;
    const triggers = new NarrationTriggers(host as unknown as NarrationHost, { load: () => mem, save: (m) => { mem = m; } }, () => t);
    const tick = async (seconds: number) => { for (let i = 0; i < seconds * 4; i++) { t += 0.25; triggers.update(0.25); await Promise.resolve(); } };
    triggers.arrive();
    await tick(60);
    said.length = 0;
    const { x, y, z } = host.player.position;
    host.shootingStar = [x, y + 300, z - 300];                // behind the visitor (who faces +z): not seen
    await tick(1); host.shootingStar = null; await tick(9);
    expect(said).not.toContain('sky-01');
    host.shootingStar = [x, y + 200, z + 300];                // ahead and up: seen
    await tick(1); host.shootingStar = null; await tick(9);
    expect(said.filter((id) => id === 'sky-01')).toHaveLength(1);
  });

  it('lgt-05 fires when looking toward the beam from the gallery, and not when looking away', async () => {
    for (const [forward, expected] of [[[1, 0], true], [[-1, 0], false]] as const) {
      let t = 0;
      const { host, said } = fakeHost();
      const [lx, , lz] = LIGHTHOUSE_PENINSULA_CENTER;
      Object.assign(host, { player: { position: { x: lx + 5, y: LIGHTHOUSE_GALLERY_Y, z: lz }, pitch: 0, airJumpsInUse: 0 },
        cameraForwardXZ: () => forward, beamPoints: () => [[lx + 13, 12, lz], [lx + 5, 12, lz + 8]] }); // fore ahead (+x), aft to the side
      let mem: NarrationMemoryState | null = { visits: 1, lastActiveAt: 0, seen: ['lighthouse', 'lighthouse-climb', 'lighthouse-half', 'lighthouse-gallery', 'lighthouse-lens', 'outside'], lastLeft: {} };
      const triggers = new NarrationTriggers(host as unknown as NarrationHost, { load: () => mem, save: (m) => { mem = m; } }, () => t);
      triggers.arrive();
      for (let i = 0; i < 160; i++) { t += 0.25; triggers.update(0.25); await Promise.resolve(); }
      expect(said.includes('lgt-05'), `facing ${forward}`).toBe(expected);
    }
  });

  it('finds fireflies at the lagoon banks and the Ancient Tree', () => {
    const near = nearestFirefly(ANCIENT_TREE_CENTER[0] + 8, ANCIENT_TREE_CENTER[2]);
    expect(near.distance).toBeLessThan(6);
  });
});

describe('the cinema', () => {
  it('pre-show on opening the programme, silence during the film, a line when it ends, quiet time, and leaving partway', async () => {
    let t = 0;
    const { host, said } = fakeHost();
    Object.assign(host, { isOutside: false, currentZone: 'plaza' });
    let mem: NarrationMemoryState | null = null;
    const triggers = new NarrationTriggers(host as unknown as NarrationHost, { load: () => mem, save: (m) => { mem = m; } }, () => t);
    const tick = async (seconds: number) => { for (let i = 0; i < seconds * 4; i++) { t += 0.25; triggers.update(0.25); await Promise.resolve(); } };
    triggers.arrive();
    await tick(60);                                    // arrival lines (and standing still) done
    said.length = 0;
    host.currentZone = 'cinema';
    await tick(9);                                     // cin-01 entering
    triggers.programmeOpened(); await tick(9);         // cin-02 pre-show
    host.filmState = 'playing';
    triggers.report('open:map'); await tick(40);       // nothing is said over the film, not even a new event
    host.filmState = 'ended'; await tick(9);           // cin-04
    host.filmState = 'ready'; await tick(40);          // quiet, no film: cin-07
    host.filmState = 'playing'; await tick(2);
    host.currentZone = 'rotunda'; await tick(3);       // left partway: cin-05 (the film still plays, so the narrator waits)
    expect(said).toEqual(['cin-01', 'cin-02', 'cin-04', 'cin-07']);
    host.filmState = 'paused'; host.currentZone = 'cinema'; await tick(1); host.currentZone = 'rotunda'; await tick(2);
    expect(said.at(-1)).toBe('cin-05');
  });
});

describe('every event the script waits for is reported by the museum', () => {
  it('has a reporter in the app code for each event', () => {
    const source = ['src/app/NarrationTriggers.ts', 'src/app/UILayer.ts', 'src/app/App.ts'].map((f) => readFileSync(f, 'utf8')).join('\n');
    const events = new Set<NarrationEvent>();
    for (const e of NARRATION_SCRIPT) if ('trigger' in e && e.trigger?.kind === 'event') events.add(e.trigger.event);
    const unreported = [...events].filter((ev) => ev !== 'arrival' && !source.includes(`'${ev}'`));
    expect(unreported).toEqual([]);
  });
});
