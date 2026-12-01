import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Plugin } from 'vite';

const ORDER = ['W01', 'W02', 'W03', 'W04', 'W05', 'W06', 'W07', 'W08', 'W09', 'L01', 'W10'];

function activePrefix(): string[] {
  const active: unknown = JSON.parse(readFileSync(resolve('src/world/pocket/activeWorlds.json'), 'utf8'));
  if (!Array.isArray(active) || active.some((id, index) => id !== ORDER[index])) {
    throw new Error('activeWorlds.json must be an ordered prefix of the canonical world roster');
  }
  return active;
}

/** Keep inactive factory imports out of normal bundles, including standalone. */
export function pocketProductionGate(): Plugin {
  return {
    name: 'museum-pocket-production-gate',
    enforce: 'pre',
    async resolveId(source, importer, options) {
      if (!source.includes('pocketProduction')) return null;
      const active = activePrefix();
      if (active.length > 0 && process.env.VITE_POCKET_REHEARSAL !== '1') return null;
      const resolved = await this.resolve(source, importer, { ...options, skipSelf: true });
      return resolved?.id.endsWith('/src/world/pocket/pocketProduction.ts')
        ? resolved.id.replace(/pocketProduction\.ts$/, 'pocketProduction.off.ts')
        : null;
    },
    transform(code, id) {
      if (!id.endsWith('/src/world/pocket/productionWorlds.ts') || process.env.VITE_POCKET_REHEARSAL === '1') return null;
      const active = activePrefix();
      let found = 0;
      const transformed = code.replace(/^  (W\d\d|L01): \(\) => import\([^\n]+$/gm, (line, id: string) => {
        found += 1;
        return active.includes(id) ? line : `  ${id}: () => Promise.reject(new Error('${id} is not active')) as Promise<PocketWorldFactory>,`;
      });
      if (found !== ORDER.length) this.error(`Expected ${ORDER.length} pocket factory imports; found ${found}`);
      return transformed;
    },
  };
}
