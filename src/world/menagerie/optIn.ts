/**
 * Drakken Menagerie development opt-in.
 *
 * OFF by default, and always OFF in production builds (`import.meta.env.DEV === false`).
 * In `npm run dev`, append `?menagerie=chamber` or `?menagerie=1` to open the
 * Phase 1 development qualification chamber.
 */
export type MenagerieMode = 'off' | 'chamber';

export function menagerieOptIn(search: string, dev: boolean = import.meta.env.DEV): MenagerieMode {
  if (!dev) return 'off';
  const value = new URLSearchParams(search).get('menagerie');
  if (value === '1' || value === 'chamber') return 'chamber';
  return 'off';
}
