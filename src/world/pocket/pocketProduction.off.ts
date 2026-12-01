import type { PocketWorldRegistry } from './PocketWorldRegistry';

/** Empty-list build: no factory imports or world assets enter the bundle. */
export function startPocketProduction(_registry: PocketWorldRegistry): void {}
