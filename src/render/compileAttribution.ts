import type * as THREE from 'three';

/** Most attributions kept per session; the count itself is never capped. */
export const MAX_COMPILE_ATTRIBUTIONS = 16;

interface ProgramLike { readonly name?: string; readonly type?: string }
interface PropertiesLike { get(material: object): unknown }

/**
 * Names the drawables whose shader program was created inside a visible frame,
 * as `object path > material type "name" (shader)`. Runs only after such a
 * compile, which has already stalled that frame, so the scene walk adds no
 * cost to a clean frame. Programs no drawable claims (released in the same
 * frame) are reported by shader name alone.
 */
export function attributeCompiles(
  scene: THREE.Object3D,
  properties: PropertiesLike,
  programs: readonly ProgramLike[],
  limit: number,
): string[] {
  if (limit <= 0 || programs.length === 0) return [];
  const wanted = new Set<unknown>(programs);
  const claimed = new Set<unknown>();
  const found: string[] = [];
  scene.traverse((object) => {
    if (found.length >= limit) return;
    const raw = (object as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
    for (const material of Array.isArray(raw) ? raw : raw ? [raw] : []) {
      const program = (properties.get(material) as { currentProgram?: unknown } | undefined)?.currentProgram;
      // One line per new program: the first drawable using it names it.
      if (!program || !wanted.has(program) || claimed.has(program) || found.length >= limit) continue;
      claimed.add(program);
      const shader = (program as ProgramLike).name || (program as ProgramLike).type || '?';
      found.push(`${objectPath(object)} > ${material.type} "${material.name}" (${shader})`);
    }
  });
  for (const program of programs) {
    if (found.length >= limit) break;
    if (!claimed.has(program)) found.push(`unclaimed program (${program.name || program.type || '?'})`);
  }
  return found;
}

function objectPath(object: THREE.Object3D): string {
  const names: string[] = [];
  for (let node: THREE.Object3D | null = object; node && names.length < 4; node = node.parent) {
    names.push(node.name || node.type);
  }
  return names.reverse().join('/');
}
