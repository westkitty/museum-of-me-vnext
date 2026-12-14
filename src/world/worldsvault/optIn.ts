/**
 * WorldsVault development opt-in.
 *
 * OFF by default, and always OFF in production builds: `import.meta.env.DEV`
 * is a build-time constant, so a production bundle never enables it and its
 * lazy chunk is never requested. In `npm run dev`, add `?worldsvault=1` to
 * the museum URL (combine with `qa=1` to start holding a ticket).
 */
export function worldsVaultOptIn(search: string, dev: boolean = import.meta.env.DEV): boolean {
  if (!dev) return false;
  return new URLSearchParams(search).get('worldsvault') === '1';
}
