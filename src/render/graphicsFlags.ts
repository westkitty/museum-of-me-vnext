export type GraphicsSlice = 'p2' | 'p3' | 'p4' | 'p5' | 'p6';

/**
 * Reversible per-packet runtime flags (`?gfxP2=0` .. `?gfxP6=0` disable a slice).
 * Defaults to true so the local candidate renders all active packets.
 */
export function isGraphicsSliceEnabled(slice: GraphicsSlice, search?: string): boolean {
  const query = search ?? (typeof window !== 'undefined' ? (window.location?.search ?? '') : '');
  if (!query) return true;
  const key = `gfx${slice.toUpperCase()}`;
  return new URLSearchParams(query).get(key) !== '0';
}
