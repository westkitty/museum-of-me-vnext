import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { Passport } from '../src/state/Passport';
import { STAMPED_WORLD_IDS } from '../src/world/pocket/types';
import { MuseumReturnFinale } from '../src/world/pocket/MuseumReturnFinale';
import {
  CourtyardReturnFinale, canSeeCourtyardFinale, canStartCourtyardFinale,
} from '../src/world/exterior/CourtyardReturnFinale';

function lastLighthouse() {
  const passport = new Passport(null);
  STAMPED_WORLD_IDS.forEach(id => passport.recordExit(id, true));
  return { passport, ceremony: new MuseumReturnFinale(passport) };
}

const mounted = (root: THREE.Object3D) => root.getObjectByName('courtyard-return-finale');
const symbol = (root: THREE.Object3D, id: string) =>
  root.getObjectByName('courtyard-world-' + id) as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;

describe('physical Arrival Courtyard return finale', () => {
  it('keeps the existing eligibility and waits for the courtyard instead of spending the one-shot at a remote return', () => {
    const { passport, ceremony } = lastLighthouse();
    expect(ceremony.beginAfterReturn(passport.recordExit('L01', false), false, false)).toBeNull();
    expect(ceremony.beginAfterReturn(passport.recordExit('L01', true), false, false)?.phase).toBe('waiting');
    expect(ceremony.visualFrame).toBeNull();
    expect(ceremony.advance(90, false, false)).toBeNull();
    expect(ceremony.active).toBe(true);
    expect(ceremony.advance(.016, false, true)?.label).toBe('Ocean Procession');
    expect(ceremony.visualFrame).toEqual({ phase: 'cue', cueId: 'W01', strength: 0 });
    expect(ceremony.advance(3, false, true)?.label).toBe('Echoes of Prehistory');
    expect(ceremony.visualFrame?.cueId).toBe('W02');
    expect(passport.earnedCount).toBe(10);
  });

  it('starts on the visitor terrace at ground height, never in the doorway, on the roof or in a distant return', () => {
    expect(canStartCourtyardFinale(1, 0, 153)).toBe(true);
    expect(canStartCourtyardFinale(1, 0, 134)).toBe(true);
    expect(canStartCourtyardFinale(0, 30, 153)).toBe(false);
    expect(canStartCourtyardFinale(0, 0, 127)).toBe(false);
    expect(canStartCourtyardFinale(0, 0, 141.5)).toBe(false);
    expect(canStartCourtyardFinale(0, 0, 200)).toBe(false);
    expect(canSeeCourtyardFinale(13, 0, 144)).toBe(true);
    expect(canSeeCourtyardFinale(35, 0, 144)).toBe(false);
  });

  it('projects each of nine world motifs plus the lighthouse as actual position geometry, with one synchronized peak', () => {
    const { passport, ceremony } = lastLighthouse();
    const exterior = new THREE.Group();
    const scene = new CourtyardReturnFinale(exterior);
    ceremony.beginAfterReturn(passport.recordExit('L01', true), false);
    scene.show(ceremony.visualFrame);
    const root = mounted(exterior)!;
    expect(root.children).toHaveLength(11);
    const ids = STAMPED_WORLD_IDS.filter(id => id !== 'W10').concat([]);
    for (const id of [...ids, 'L01']) {
      expect(symbol(root, id).geometry.getAttribute('position').count).toBeGreaterThan(100);
      expect(symbol(root, id).geometry.index!.count).toBeGreaterThan(100);
    }
    expect(symbol(root, 'W10')).toBeUndefined();
    expect(symbol(root, 'W01').material.opacity).toBeGreaterThan(symbol(root, 'W02').material.opacity);
    const cues = new Set<string | null>();
    let climaxFrames = 0;
    for (let i = 0; i < 340; i++) {
      ceremony.advance(.1, false);
      const shot = ceremony.visualFrame;
      scene.show(shot);
      if (shot?.phase === 'cue') cues.add(shot.cueId);
      if (shot?.phase === 'climax') {
        climaxFrames++;
        expect(symbol(root, 'W01').material.opacity).toBe(symbol(root, 'L01').material.opacity);
      }
    }
    expect(cues.size).toBe(11); // Honor W10's existing text without manufacturing a Dexter rig/icon.
    expect(climaxFrames).toBeGreaterThan(40);
    expect(mounted(exterior)).toBeUndefined();
  });

  it('has a truly static reduced-motion display; detaching and disposal free every scoped mesh resource', () => {
    const { passport, ceremony } = lastLighthouse();
    const exterior = new THREE.Group();
    const scene = new CourtyardReturnFinale(exterior);
    ceremony.beginAfterReturn(passport.recordExit('L01', true), true, false);
    ceremony.advance(2, false, true);
    scene.show(ceremony.visualFrame);
    const root = mounted(exterior)!;
    const water = symbol(root, 'W01');
    const disposeGeometry = vi.spyOn(water.geometry, 'dispose');
    const disposeMaterial = vi.spyOn(water.material, 'dispose');
    const positions = root.children.map(child => [...child.position.toArray(), ...child.scale.toArray()]);
    expect(scene.resourceCount).toBe(22);
    scene.show(ceremony.visualFrame);
    ceremony.advance(2.5, false, true);
    scene.show(ceremony.visualFrame);
    expect(root.children.map(child => [...child.position.toArray(), ...child.scale.toArray()])).toEqual(positions);
    expect(water.material.opacity).toBe(.78);
    scene.show(null);
    expect(exterior.children).toEqual([]);
    expect(scene.resourceCount).toBe(0);
    expect(disposeGeometry).toHaveBeenCalledTimes(1);
    expect(disposeMaterial).toHaveBeenCalledTimes(1);
    scene.show(ceremony.visualFrame);
    expect(exterior.children).toHaveLength(1);
    scene.dispose();
    scene.show(ceremony.visualFrame);
    expect(exterior.children).toEqual([]);
    expect(scene.resourceCount).toBe(0);
  });

  it('never starts from reload/import; cancels a waiting ceremony when Passport progress is cleared', () => {
    const { passport, ceremony } = lastLighthouse();
    ceremony.beginAfterReturn(passport.recordExit('L01', true), false, false);
    const payload = passport.exportPayload();
    const reloaded = new Passport(null);
    expect(reloaded.reconcileExternal(JSON.stringify(payload))).toBe(true);
    const idle = new MuseumReturnFinale(reloaded);
    expect(idle.advance(20, false, true)).toBeNull();
    expect(idle.visualFrame).toBeNull();
    const off = passport.subscribe(() => ceremony.syncPassport());
    try {
      passport.clear();
      expect(ceremony.advance(1, false, true)).toBeNull();
      expect(ceremony.visualFrame).toBeNull();
    } finally {
      off();
    }
  });
});
