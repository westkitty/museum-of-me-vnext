import type * as THREE from 'three';

/** Most attributions kept per session; the count itself is never capped. */
export const MAX_COMPILE_ATTRIBUTIONS = 16;
/** Most compile-time program IDs kept per session. */
export const MAX_COMPILED_PROGRAM_IDS = 256;

/**
 * A three.js WebGLProgram as compiled. Its `id` comes from a counter that only
 * increases, so it identifies one program within one page/renderer run and
 * means nothing across runs.
 */
export interface CompiledProgram { readonly id: number; readonly name?: string; readonly type?: string }
interface PropertiesLike { get(material: object): unknown }

/** Highest program ID currently held; -1 when there is none. Allocation-free. */
export function highestProgramId(programs: readonly CompiledProgram[]): number {
  let highest = -1;
  for (let i = 0; i < programs.length; i++) if (programs[i].id > highest) highest = programs[i].id;
  return highest;
}

/**
 * The programs created since `highestBefore` was read. three.js refills a
 * released program's slot with its last entry, so array position says nothing
 * about age; the ever-increasing ID does.
 */
export function programsCreatedSince(programs: readonly CompiledProgram[], highestBefore: number): CompiledProgram[] {
  return programs.filter((program) => program.id > highestBefore);
}

/**
 * Names the drawables whose shader program was created inside a visible frame,
 * as `object path > material type "name" (shader #programId)`. Runs only after
 * such a compile, which has already stalled that frame, so the scene walk adds
 * no cost to a clean frame.
 *
 * Deduplication is by program identity, never by display text: two programs
 * with the same label both appear (their IDs differ), and a program already in
 * `attributed` (or repeated in `programs`) appears once. Programs no drawable
 * claims (released in the same frame) are reported by shader name alone.
 */
export function attributeCompiles(
  scene: THREE.Object3D,
  properties: PropertiesLike,
  programs: readonly CompiledProgram[],
  limit: number,
  attributed: Set<number> = new Set(),
): string[] {
  const wanted = new Map<unknown, CompiledProgram>();
  for (const program of programs) if (!attributed.has(program.id)) wanted.set(program, program);
  if (limit <= 0 || wanted.size === 0) return [];
  const found: string[] = [];
  const add = (program: CompiledProgram, label: string): void => {
    attributed.add(program.id);
    wanted.delete(program);
    found.push(`${label}(${program.name || program.type || '?'} #${program.id})`);
  };
  scene.traverse((object) => {
    if (found.length >= limit || wanted.size === 0) return;
    const raw = (object as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
    for (const material of Array.isArray(raw) ? raw : raw ? [raw] : []) {
      if (found.length >= limit) return;
      const current = (properties.get(material) as { currentProgram?: unknown } | undefined)?.currentProgram;
      const program = current === undefined ? undefined : wanted.get(current);
      // The first drawable using a new program names it.
      if (program) add(program, `${objectPath(object)} > ${material.type} "${material.name}" `);
    }
  });
  for (const program of [...wanted.values()]) {
    if (found.length >= limit) break;
    add(program, 'unclaimed program ');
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
