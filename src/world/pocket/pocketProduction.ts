import type { PocketWorldRegistry } from './PocketWorldRegistry';
import { activateProductionWorlds } from './productionWorlds';

/** Register the accepted prefix before the first visitor frame. */
export function startPocketProduction(registry: PocketWorldRegistry): void {
  activateProductionWorlds(registry);
}
