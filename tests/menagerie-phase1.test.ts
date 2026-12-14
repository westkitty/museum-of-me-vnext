import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { menagerieOptIn } from '../src/world/menagerie/optIn';
import {
  MENAGERIE_BY_ID,
  MENAGERIE_SPECIMEN_REGISTRY,
  resolveFieldGuideAlias,
} from '../src/world/menagerie/specimenRegistry';
import {
  LyriborisSpecimen,
  transformLyriborisMotif,
} from '../src/world/menagerie/specimens/LyriborisSpecimen';
import { SkymournSpecimen } from '../src/world/menagerie/specimens/SkymournSpecimen';

const APPROVED_IDS = [
  'magma-pleuron',
  'lyriboris',
  'feralseed',
  'foldhowl',
  'gridsaint',
  'cradle-exe',
  'skymourn',
];

describe('Drakken Menagerie — Phase 0/1 Registry & Gate', () => {
  it('contains exactly the seven owner-approved specimens and excludes superseded/E02 strains', () => {
    expect(MENAGERIE_SPECIMEN_REGISTRY).toHaveLength(7);
    const ids = MENAGERIE_SPECIMEN_REGISTRY.map((r) => r.specimenId);
    expect(ids).toEqual(APPROVED_IDS);
    for (const excluded of ['archivore', 'memorialvein', 'nullthorn', 'gorevault', 'ringthroat']) {
      expect(ids).not.toContain(excluded);
      expect(resolveFieldGuideAlias(excluded)).toBeNull();
    }
  });

  it('resolves canonical Field Guide aliases and folio anchors accurately', () => {
    expect(resolveFieldGuideAlias('deepsong-carrier')).toBe('lyriboris');
    expect(resolveFieldGuideAlias('power-lattice-regulator')).toBe('gridsaint');
    expect(resolveFieldGuideAlias('skymourn')).toBe('skymourn');
    expect(MENAGERIE_BY_ID.get('lyriboris')?.folioId).toBe('drk-032');
    expect(MENAGERIE_BY_ID.get('skymourn')?.folioId).toBe('drk-014');
    expect(MENAGERIE_BY_ID.get('feralseed')?.fieldGuideAlias).toBeNull();
  });

  it('activates Menagerie terrace by default on Pages and supports ?menagerie=chamber and ?menagerie=0', () => {
    expect(menagerieOptIn('', true)).toBe('terrace');
    expect(menagerieOptIn('?qa=1', true)).toBe('terrace');
    expect(menagerieOptIn('?menagerie=chamber', true)).toBe('chamber');
    expect(menagerieOptIn('?menagerie=1', true)).toBe('terrace');
    expect(menagerieOptIn('?menagerie=0', true)).toBe('off');
    expect(menagerieOptIn('?menagerie=off', false)).toBe('off');
    expect(menagerieOptIn('', false)).toBe('terrace');
  });

  it('matches runtimeAssetHash in registry to actual LyriborisModel.ts and SkymournModel.ts SHA-256', () => {
    const hashFile = (rel: string) =>
      createHash('sha256').update(readFileSync(resolve(process.cwd(), rel))).digest('hex');
    expect(MENAGERIE_BY_ID.get('lyriboris')?.runtimeAssetHash).toBe(
      hashFile('src/world/menagerie/specimens/LyriborisModel.ts'),
    );
    expect(MENAGERIE_BY_ID.get('skymourn')?.runtimeAssetHash).toBe(
      hashFile('src/world/menagerie/specimens/SkymournModel.ts'),
    );
  });
});

describe('Drakken Menagerie — Phase 1 Specimens & Lifecycle', () => {
  it('Lyriboris produces distinct motif answers, deforms continuously, supports refusal, and preserves anatomy without effects', () => {
    const a1 = transformLyriborisMotif([0, 2, 4], 1);
    const a2 = transformLyriborisMotif([1, 5, 7], 1);
    expect(a1).not.toEqual(a2);

    const lyri = new LyriborisSpecimen();
    const ribbon = lyri.root.getObjectByName('lyriboris-ribbon-body') as THREE.Mesh;
    expect(ribbon).toBeDefined();
    const posAttr = ribbon.geometry.getAttribute('position') as THREE.BufferAttribute;
    const before = Float32Array.from(posAttr.array as Float32Array);

    lyri.update(0.016, { elapsed: 1.2, reducedMotion: false, qualityTier: 'medium', visitorDistance: 8 });
    const after = Float32Array.from(posAttr.array as Float32Array);
    let maxDiff = 0;
    for (let i = 0; i < before.length; i++) {
      maxDiff = Math.max(maxDiff, Math.abs(after[i] - before[i]));
    }
    expect(maxDiff).toBeGreaterThan(0.05);

    // Enrichment response & refusal
    lyri.setDiagnosticSeed(42);
    const ok = lyri.triggerEnrichment({ kind: 'musical-motif', notes: [0, 3, 5] });
    expect(ok.apparatusWorked).toBe(true);
    expect(['responded', 'refused']).toContain(ok.decision);
    expect(ok.nonAuditoryTranscript.length).toBeGreaterThan(10);

    // Advance past cooldown and force refusal
    for (let s = 0; s < 20; s++) {
      lyri.update(0.1, { elapsed: 1.3 + s * 0.1, reducedMotion: false, qualityTier: 'medium', visitorDistance: 8 });
    }
    const refused = lyri.triggerEnrichment({ kind: 'musical-motif', notes: [2, 4, 6], forceRefusal: true });
    expect(refused.apparatusWorked).toBe(true);
    expect(refused.decision).toBe('refused');

    // Effects-disabled preserves anatomy
    lyri.setEffectsEnabled(false);
    const fx = lyri.root.getObjectByName('lyriboris-effects')!;
    const anat = lyri.root.getObjectByName('lyriboris-anatomy')!;
    expect(fx.visible).toBe(false);
    expect(anat.visible).toBe(true);
    expect(lyri.measureBounds().size[0]).toBeGreaterThan(5);

    lyri.dispose();
    expect(lyri.scope.size).toBe(0);
  });

  it('Skymourn preserves mask/blades/frost without effects, responds or refuses thermal dial, and recovers', () => {
    const sky = new SkymournSpecimen();
    const mask = sky.root.getObjectByName('skymourn-white-mask');
    const blades = sky.root.getObjectByName('skymourn-obsidian-blades');
    const frost = sky.root.getObjectByName('skymourn-frost-ridges');
    expect(mask).toBeDefined();
    expect(blades).toBeDefined();
    expect(frost).toBeDefined();

    sky.setEffectsEnabled(false);
    expect(sky.root.getObjectByName('skymourn-effects')!.visible).toBe(false);
    expect(sky.root.getObjectByName('skymourn-anatomy')!.visible).toBe(true);
    const bounds = sky.measureBounds();
    expect(bounds.size[1]).toBeGreaterThan(8);

    sky.setEffectsEnabled(true);
    const cool = sky.triggerEnrichment({ kind: 'thermal-dial', thermalDelta: -0.9 });
    expect(cool.apparatusWorked).toBe(true);
    expect(['responded', 'refused']).toContain(cool.decision);

    // Step through recovery
    for (let s = 0; s < 80; s++) {
      sky.update(0.1, { elapsed: s * 0.1, reducedMotion: false, qualityTier: 'medium', visitorDistance: 12 });
    }
    expect(['autonomous', 'acknowledging']).toContain(sky.getDiagnostics().state);

    const refused = sky.triggerEnrichment({ kind: 'thermal-dial', thermalDelta: 0.8, forceRefusal: true });
    expect(refused.apparatusWorked).toBe(true);
    expect(refused.decision).toBe('refused');

    sky.dispose();
    expect(sky.scope.size).toBe(0);
  });

  it('survives 10x construct/reset/dispose cycles with zero leaked ResourceScope entries', () => {
    for (let i = 0; i < 10; i++) {
      const l = new LyriborisSpecimen();
      l.update(0.05, { elapsed: 0.5, reducedMotion: false, qualityTier: 'low', visitorDistance: 8 });
      l.reset();
      l.dispose();
      expect(l.scope.size).toBe(0);

      const s = new SkymournSpecimen();
      s.update(0.05, { elapsed: 0.5, reducedMotion: false, qualityTier: 'low', visitorDistance: 10 });
      s.reset();
      s.dispose();
      expect(s.scope.size).toBe(0);
    }
  });
});
