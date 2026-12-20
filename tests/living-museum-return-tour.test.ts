import { afterAll, describe, expect, it } from 'vitest';
import { ResourceScope } from '../src/assets/ResourceScope';
import { Wayfinding } from '../src/world/Wayfinding';
import { ExteriorWorld } from '../src/world/exterior/ExteriorWorld';
import { LAND_SUPPORT_Y } from '../src/world/exterior/IslandSiteLayout';
import {
  exteriorReturnTourDestination, planExteriorReturnTourRoute, planVisitorRoute, MUSEUM_ENTRANCE_TARGET,
} from '../src/world/visitorRoute';
import { Passport } from '../src/state/Passport';
import { completedGroundReturnStops } from '../src/world/pocket/MuseumReturnTour';

describe('Museum return tour', () => {
  const world = new ExteriorWorld('low');
  afterAll(() => world.dispose());

  it('links four authored trail viewpoints over the real exterior collision graph', () => {
    for (const from of ['W01', 'W02', 'W03', 'W10']) {
      for (const to of ['W01', 'W02', 'W03', 'W10']) {
        if (from === to) continue;
        const origin = exteriorReturnTourDestination(from)!;
        const route = planExteriorReturnTourRoute(origin, to, world.collision);
        expect(route.length, `${from} to ${to}`).toBeGreaterThan(3);
        expect(route[0]).toEqual(origin);
        expect(route.at(-1)).toEqual(exteriorReturnTourDestination(to));
      }
    }
  });

  it('shows native markers, uses a static reduced-motion line, and preserves ordinary destinations', () => {
    const scope = new ResourceScope('test-return-tour');
    const markers = new Wayfinding(scope);
    try {
      const origin = exteriorReturnTourDestination('W03')!;
      const finish = exteriorReturnTourDestination('W02')!;
      const route = planExteriorReturnTourRoute(origin, 'W02', world.collision);
      expect(markers.followExteriorTour('W02', route)).toBe(true);
      markers.update(0.1, origin, true, 'exterior', world.collision);
      expect(markers.currentTarget).toBe('return-tour:W02');
      expect(markers.group.visible).toBe(true);
      const first = markers.group.children.map(mark => mark.position.toArray());
      markers.update(1, origin, true, 'exterior', world.collision);
      expect(markers.group.children.map(mark => mark.position.toArray())).toEqual(first);
      markers.update(0.1, [0, 1, 120], true, 'interior', world.collision);
      expect(markers.group.visible).toBe(false);
      expect(markers.currentTarget).toBe('return-tour:W02');
      markers.update(0.1, finish, true, 'exterior', world.collision);
      expect(markers.currentTarget).toBeNull();
      expect(markers.followExteriorTour('W02', route)).toBe(true);
      markers.setTarget(MUSEUM_ENTRANCE_TARGET);
      expect(markers.currentTarget).toBe(MUSEUM_ENTRANCE_TARGET);
    } finally {
      markers.dispose();
      scope.dispose();
    }
  });

  it('keeps the original entrance guide unchanged and will not guide off the terrain', () => {
    const entrance = planVisitorRoute('exterior', [0, LAND_SUPPORT_Y, 184], MUSEUM_ENTRANCE_TARGET, world.collision);
    expect(entrance.length).toBeGreaterThan(1);
    expect(planExteriorReturnTourRoute([100, 30, 100], 'W01', world.collision)).toEqual([]);
    expect(planExteriorReturnTourRoute([93, LAND_SUPPORT_Y, 0], 'W01', world.collision)).toEqual([]);
    expect(planExteriorReturnTourRoute([0, LAND_SUPPORT_Y, 184], 'W05', world.collision)).toEqual([]);
  });

  it('excludes visits, absent mounts and elevated destinations and waits for two completed stops', () => {
    const passport = new Passport(null);
    passport.recordExit('W01', true);
    passport.recordExit('W02', false);
    passport.recordExit('W05', true);
    expect(completedGroundReturnStops(passport, ['W01', 'W02', 'W03', 'W05'])).toEqual([]);
    passport.recordExit('W02', true);
    expect(completedGroundReturnStops(passport, ['W01', 'W03', 'W05'])).toEqual([]);
    expect(completedGroundReturnStops(passport, ['W01', 'W02', 'W03', 'W05']).map(stop => stop.id)).toEqual(['W01', 'W02']);
  });
});
