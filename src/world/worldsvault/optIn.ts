/**
 * WorldsVault opt-in on Museum Pages (`pages-preview`).
 *
 * WorldsVault is LIVE by default alongside the rooftop Drakken Menagerie.
 * Append `?worldsvault=0` or `?worldsvault=off` to disable it.
 */
export function worldsVaultOptIn(search: string, _dev: boolean = import.meta.env.DEV): boolean {
  const value = new URLSearchParams(search).get('worldsvault');
  if (value === '0' || value === 'off') return false;
  return true;
}
