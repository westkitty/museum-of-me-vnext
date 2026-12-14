/**
 * Drakken Menagerie development opt-in.
 *
 * OFF by default, and always OFF in production builds (`import.meta.env.DEV === false`).
 * In `npm run dev`:
 * - `?menagerie=chamber` opens the standalone Qualification Chamber.
 * - `?menagerie=1`, `?menagerie=terrace`, or `?menagerie=rooftop` mounts the
 *   complete seven-specimen rooftop Menagerie terrace beyond the conservatory.
 */
export type MenagerieMode = 'off' | 'chamber' | 'terrace';

export function menagerieOptIn(search: string, dev: boolean = import.meta.env.DEV): MenagerieMode {
  if (!dev) return 'off';
  const value = new URLSearchParams(search).get('menagerie');
  if (value === 'chamber') return 'chamber';
  if (value === '1' || value === 'terrace' || value === 'rooftop') return 'terrace';
  return 'off';
}
