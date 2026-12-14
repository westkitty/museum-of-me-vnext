/**
 * Drakken Menagerie opt-in on Museum Pages (`pages-preview`).
 *
 * The complete seven-specimen rooftop exhibition (`terrace`) is LIVE by default
 * on Pages. Append `?menagerie=0` or `?menagerie=off` to disable it, or
 * `?menagerie=chamber` to open the standalone Qualification Chamber.
 */
export type MenagerieMode = 'off' | 'chamber' | 'terrace';

export function menagerieOptIn(search: string, _dev: boolean = import.meta.env.DEV): MenagerieMode {
  const value = new URLSearchParams(search).get('menagerie');
  if (value === '0' || value === 'off') return 'off';
  if (value === 'chamber') return 'chamber';
  return 'terrace';
}
