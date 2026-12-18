import type { Passport } from '../../state/Passport';
import type { PocketWorldId } from './types';
import { EXTERIOR_RETURN_STOPS } from '../visitorRoute';

export type GroundReturnStop = typeof EXTERIOR_RETURN_STOPS[number];

/** Only already-earned scenery proven to exist in the host scene may be routed. */
export function completedGroundReturnStops(
  passport: Passport,
  mounted: readonly PocketWorldId[],
): readonly GroundReturnStop[] {
  const stops = EXTERIOR_RETURN_STOPS.filter(({ id }) => mounted.includes(id) && passport.hasStamp(id));
  return stops.length >= 2 ? stops : [];
}
