import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { ResourceScope } from '../src/assets/ResourceScope';
import {
  DEXTER_ASSET_CONTRACT, DEXTER_POSES, W10_DEXTER_APPROVAL, chooseDexterPose, createApprovedDexter, createTestOnlyDexterRig,
  describeDexterAsset, selectDexterCharacter, validateDexterAsset,
  type DexterAssetDescription,
} from '../src/world/pocket/w10/dexterCharacter';
import { DexterSanctuary } from '../src/exhibits/sanctuary/DexterSanctuary';
import { W10_DEXTER_ASSET_ID, W10_DEXTER_BYTES, W10_DEXTER_SHA256 } from '../src/world/pocket/w10/dexterW10Asset';
import { createW10WorldFactory, type W10PreviewHandle } from '../src/world/pocket/w10/createW10World';
import { PlayerController } from '../src/player/PlayerController';
import { QUALITY } from '../src/render/QualityTiers';
import { CollisionWorld } from '../src/world/CollisionWorld';
import type { PocketWorldContext } from '../src/world/pocket/types';

const still = { grounded: true, climbing: false, hasGlider: false, speed: 0, verticalSpeed: 0 };
/** A description that meets the contract. It describes no real asset. */
const meets: DexterAssetDescription = {
  bytes: 1_200_000, triangles: 12_000, bones: 40, maxTextureSize: 1024,
  clips: [...DEXTER_POSES], size: [0.45, 0.9, 1.25], minY: 0, facesNegativeZ: true,
};

describe('W10 Dexter character seam', () => {
  it('chooses one pose per movement state, climbing first', () => {
    expect(chooseDexterPose(still)).toBe('idle');
    expect(chooseDexterPose({ ...still, speed: 2 })).toBe('walk');
    expect(chooseDexterPose({ ...still, speed: 6 })).toBe('run');
    expect(chooseDexterPose({ ...still, grounded: false })).toBe('fall');
    expect(chooseDexterPose({ ...still, grounded: false, hasGlider: true })).toBe('glide');
    expect(chooseDexterPose({ ...still, grounded: false, climbing: true, hasGlider: true })).toBe('climb');
  });

  it('accepts a description that meets the technical contract', () => {
    expect(validateDexterAsset(meets)).toEqual([]);
  });

  it('names every technical problem in a candidate', () => {
    const problems = validateDexterAsset({
      bytes: 5 * 1024 * 1024, triangles: 90_000, bones: 120, maxTextureSize: 4096,
      clips: ['idle', 'walk'], size: [1.3, 2.4, 0.5], minY: 0.4, facesNegativeZ: false,
    });
    expect(problems).toEqual(expect.arrayContaining([
      expect.stringContaining('MB; the limit'), expect.stringContaining('triangles'), expect.stringContaining('bones'),
      expect.stringContaining('4096px'), expect.stringContaining('height 2.40'), expect.stringContaining('from the ground'),
      expect.stringContaining('along X'), expect.stringContaining('face -Z'),
      'missing animation clip "run"', 'missing animation clip "glide"', 'missing animation clip "climb"', 'missing animation clip "fall"',
    ]));
  });

  it('the temporary rig is labelled test-only, fits the contract scale and frees everything it made', () => {
    const scope = new ResourceScope('w10-dexter-test');
    const rig = createTestOnlyDexterRig(scope);
    expect(rig.status).toBe('TEST_ONLY_NOT_APPROVED_DEXTER');
    expect(rig.object.name).toMatch(/TEST-ONLY RIG — NOT APPROVED DEXTER/);
    const box = new THREE.Box3().setFromObject(rig.object);
    const size = box.getSize(new THREE.Vector3());
    expect(size.y).toBeGreaterThanOrEqual(DEXTER_ASSET_CONTRACT.heightM[0]);
    expect(size.y).toBeLessThanOrEqual(DEXTER_ASSET_CONTRACT.heightM[1]);
    expect(Math.abs(box.min.y)).toBeLessThan(0.03);
    expect(box.max.z - 0).toBeGreaterThan(0); // tail behind (+Z)
    expect(box.min.z).toBeLessThan(-0.6); // nose ahead (-Z)
    const parent = new THREE.Group(); parent.add(rig.object);
    rig.update(new THREE.Vector3(1, 2, 3), 0.5, 'walk', 1 / 60, false);
    expect(rig.object.position.toArray()).toEqual([1, 2, 3]);
    expect(rig.object.rotation.y).toBe(0.5);
    rig.dispose();
    expect(rig.object.parent).toBeNull();
    expect(scope.size).toBeGreaterThan(0);
    scope.dispose();
    expect(scope.size).toBe(0);
  });

  it('reads a loaded scene into the contract description (V7): the rig fails only on its missing clips', () => {
    const scope = new ResourceScope('w10-dexter-describe');
    const rig = createTestOnlyDexterRig(scope);
    const d = describeDexterAsset(rig.object, [], 0, true);
    expect(d.triangles).toBeGreaterThan(0);
    expect(d.bones).toBe(0);
    expect(d.maxTextureSize).toBe(0);
    expect(validateDexterAsset(d)).toEqual(DEXTER_POSES.map((p) => `missing animation clip "${p}"`));
    // Textures, bones and clips are read from what is actually loaded.
    const big = new THREE.DataTexture(new Uint8Array(4), 4096, 4096);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.8, 1.2), new THREE.MeshStandardMaterial({ map: big }));
    mesh.position.y = 0.4;
    const root = new THREE.Group(); root.add(mesh, new THREE.Bone(), new THREE.Bone());
    const read = describeDexterAsset(root, DEXTER_POSES.map((p) => new THREE.AnimationClip(p, 1, [])), 1000, true);
    expect(read).toMatchObject({ triangles: 12, bones: 2, maxTextureSize: 4096, clips: [...DEXTER_POSES] });
    expect(read.minY).toBeCloseTo(0, 5);
    expect(validateDexterAsset(read)).toEqual(['a 4096px texture; the limit is 2048px']);
    rig.dispose(); scope.dispose();
  });

  it('the seam keeps the identity gate closed: only an approved, conforming candidate replaces the test-only rig (V7)', () => {
    const scope = new ResourceScope('w10-dexter-select');
    // A synthetic stand-in for the seam's plumbing only: an empty group, no geometry, no likeness, not an asset.
    const fixture = (status: 'TEST_ONLY_NOT_APPROVED_DEXTER' | 'OWNER_APPROVED_DEXTER') => {
      let disposed = 0;
      const character = { object: new THREE.Group(), status, update: () => undefined, dispose: () => { disposed++; } };
      return { character, disposed: () => disposed };
    };

    const none = selectDexterCharacter(scope);
    expect(none.character.status).toBe('TEST_ONLY_NOT_APPROVED_DEXTER');
    expect(none.rejected).toEqual([]);

    const unapproved = fixture('OWNER_APPROVED_DEXTER');
    const a = selectDexterCharacter(scope, { character: unapproved.character, description: meets });
    expect(a.character.status).toBe('TEST_ONLY_NOT_APPROVED_DEXTER');
    expect(a.rejected).toEqual(['no owner approval with provenance']);
    expect(unapproved.disposed()).toBe(1);

    const blankProvenance = fixture('OWNER_APPROVED_DEXTER');
    expect(selectDexterCharacter(scope, { character: blankProvenance.character, description: meets, approval: { status: 'OWNER_APPROVED_DEXTER', provenance: ' ' } }).rejected)
      .toEqual(['no owner approval with provenance']);

    const selfLabelledTest = fixture('TEST_ONLY_NOT_APPROVED_DEXTER');
    const b = selectDexterCharacter(scope, { character: selfLabelledTest.character, description: meets, approval: { status: 'OWNER_APPROVED_DEXTER', provenance: 'unit-test fixture, not an asset' } });
    expect(b.rejected).toEqual(['character reports TEST_ONLY_NOT_APPROVED_DEXTER']);
    expect(b.character).not.toBe(selfLabelledTest.character);

    const nonconforming = fixture('OWNER_APPROVED_DEXTER');
    const c = selectDexterCharacter(scope, {
      character: nonconforming.character, description: { ...meets, triangles: 90_000, clips: ['idle'] },
      approval: { status: 'OWNER_APPROVED_DEXTER', provenance: 'unit-test fixture, not an asset' },
    });
    expect(c.character.status).toBe('TEST_ONLY_NOT_APPROVED_DEXTER');
    expect(c.rejected).toEqual(expect.arrayContaining([expect.stringContaining('triangles'), 'missing animation clip "walk"']));
    expect(nonconforming.disposed()).toBe(1);

    const accepted = fixture('OWNER_APPROVED_DEXTER');
    const d = selectDexterCharacter(scope, { character: accepted.character, description: meets, approval: { status: 'OWNER_APPROVED_DEXTER', provenance: 'unit-test fixture, not an asset' } });
    expect(d.character).toBe(accepted.character);
    expect(d.rejected).toEqual([]);
    expect(accepted.disposed()).toBe(0);
    scope.dispose();
    expect(scope.size).toBe(0);
  });

  it('W10 builds its character only through the seam, and today that is the labelled test-only rig', async () => {
    const { readFileSync } = await import('node:fs');
    const source = readFileSync(new URL('../src/world/pocket/w10/createW10World.ts', import.meta.url), 'utf8');
    expect(source).toMatch(/selectDexterCharacter\(scope, candidate\)/);
    expect(source).not.toMatch(/createTestOnlyDexterRig\(/);
  });
});

/** Width and height from a JPEG's start-of-frame marker, so texture size is read from the real bytes. */
function jpegSize(bytes: Uint8Array): { width: number; height: number } {
  let i = 2;
  while (i + 9 < bytes.length && bytes[i] === 0xff) {
    const marker = bytes[i + 1];
    const length = (bytes[i + 2] << 8) | bytes[i + 3];
    if (marker === 0xc0 || marker === 0xc2) return { height: (bytes[i + 5] << 8) | bytes[i + 6], width: (bytes[i + 7] << 8) | bytes[i + 8] };
    i += 2 + length;
  }
  throw new Error('not a baseline or progressive JPEG');
}

describe('W10 shipped Dexter file (owner-chosen Dexter2_Rigged, 2026-12-20)', () => {
  const file = new URL('../src/world/pocket/w10/dexter-w10.glb', import.meta.url);
  const bytes = readFileSync(file);
  let gltf: { scene: THREE.Group; animations: THREE.AnimationClip[] };
  const hadBitmap = 'createImageBitmap' in globalThis;
  const hadSelf = 'self' in globalThis;
  beforeAll(async () => {
    if (!hadSelf) (globalThis as Record<string, unknown>).self = globalThis;
    // Node has no image decoder; read each embedded texture's real size from its JPEG header.
    (globalThis as Record<string, unknown>).createImageBitmap = async (blob: Blob) => {
      const size = jpegSize(new Uint8Array(await blob.arrayBuffer()));
      return { ...size, close: () => undefined };
    };
    gltf = await new Promise((resolve, reject) =>
      new GLTFLoader().parse(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '', resolve as never, reject));
  });
  afterAll(() => {
    if (!hadBitmap) delete (globalThis as Record<string, unknown>).createImageBitmap;
    if (!hadSelf) delete (globalThis as Record<string, unknown>).self;
  });

  it('is the exact file recorded in the asset record', () => {
    expect(bytes.byteLength).toBe(W10_DEXTER_BYTES);
    expect(createHash('sha256').update(bytes).digest('hex')).toBe(W10_DEXTER_SHA256);
  });

  it('meets the technical contract: size, ground origin, facing -Z, budgets and all six clips', () => {
    const d = describeDexterAsset(gltf.scene, gltf.animations, bytes.byteLength, true);
    expect(validateDexterAsset(d)).toEqual([]);
    expect(d.maxTextureSize).toBe(2048);
    expect(d.bones).toBe(33);
    // The six pose clips, plus the lying-down `rest` clip used by the Dexter Sanctuary.
    expect([...d.clips].sort()).toEqual([...DEXTER_POSES, 'rest'].sort());
    // Facing is measured, not only stated: the head is ahead (-Z) of the tail.
    gltf.scene.updateMatrixWorld(true);
    const head = gltf.scene.getObjectByName('Head')!.getWorldPosition(new THREE.Vector3());
    const tail = gltf.scene.getObjectByName('Tail3')!.getWorldPosition(new THREE.Vector3());
    expect(head.z).toBeLessThan(tail.z);
    expect(gltf.scene.getObjectByName('glider_mount')).toBeDefined();
  });

  it('every clip loops cleanly and keeps the paws within 1 cm of the ground plane (2 cm lying down)', () => {
    const mixer = new THREE.AnimationMixer(gltf.scene);
    for (const clip of gltf.animations) {
      mixer.stopAllAction();
      mixer.clipAction(clip).play();
      let lowest = Infinity;
      const at = (t: number) => { mixer.setTime(t); gltf.scene.updateMatrixWorld(true); return new THREE.Box3().setFromObject(gltf.scene, true); };
      for (let i = 0; i <= 24; i++) lowest = Math.min(lowest, at(clip.duration * i / 24).min.y);
      expect(lowest, clip.name).toBeGreaterThan(clip.name === 'rest' ? -0.025 : -0.01);
      const start = at(0), end = at(clip.duration);
      expect(start.min.distanceTo(end.min) + start.max.distanceTo(end.max), clip.name).toBeLessThan(1e-4);
    }
    mixer.stopAllAction(); mixer.uncacheRoot(gltf.scene);
  });

  it('plays a clip per pose, holds still under reduced motion, and passes the seam with the owner approval', () => {
    const scope = new ResourceScope('w10-dexter-approved');
    // Described as loaded, before W10 moves it, exactly as the world does.
    const description = describeDexterAsset(gltf.scene, gltf.animations, bytes.byteLength, true);
    const dexter = createApprovedDexter(gltf.scene, gltf.animations);
    expect(dexter.status).toBe('OWNER_APPROVED_DEXTER');
    const parent = new THREE.Group(); parent.add(dexter.object);
    const tail = gltf.scene.getObjectByName('Tail3')!;
    const pos = new THREE.Vector3(1, 2, 3);
    dexter.update(pos, 0.5, 'walk', 0.1, false);
    expect(dexter.object.position.toArray()).toEqual([1, 2, 3]);
    expect(dexter.object.rotation.y).toBe(0.5);
    const a = tail.quaternion.clone();
    dexter.update(pos, 0.5, 'walk', 0.2, false);
    expect(tail.quaternion.angleTo(a)).toBeGreaterThan(0.01);
    const held = tail.quaternion.clone();
    dexter.update(pos, 0.5, 'walk', 0.2, true);
    expect(tail.quaternion.angleTo(held)).toBeLessThan(1e-6);

    const picked = selectDexterCharacter(scope, { character: dexter, description, approval: W10_DEXTER_APPROVAL });
    expect(picked.rejected).toEqual([]);
    expect(picked.character).toBe(dexter);
    dexter.dispose();
    expect(dexter.object.parent).toBeNull();
    scope.dispose();
  });
  it('W10 loads the shipped Dexter through its asset manager and the seam picks it; a failed load keeps the test-only rig', async () => {
    const build = async (load: (id: string) => Promise<unknown>) => {
      const scope = new ResourceScope('w10-world-dexter');
      const collision = new CollisionWorld();
      const root = new THREE.Group();
      const input = { isDown: () => false, uiCaptured: false, touchMoveX: 0, touchMoveY: 0, on: () => () => undefined };
      const player = new PlayerController(collision, input as never);
      player.teleport([0, 12, 36], 0);
      const requested: string[] = [];
      const ctx = {
        scope, collision, root, player, input, quality: QUALITY.low, reducedMotion: () => false, announce: () => undefined,
        saveCheckpoint: () => true, resetToCheckpoint: () => true, markCompletionEligible: () => undefined, requestComplete: () => undefined,
        assets: { load: (id: string) => { requested.push(id); return load(id); } },
      } as unknown as PocketWorldContext;
      let handle: W10PreviewHandle | undefined;
      const warn = console.warn; console.warn = () => undefined;
      const instance = await createW10WorldFactory((h) => { handle = h; })(ctx, new AbortController().signal);
      console.warn = warn;
      return { scope, root, instance, requested, status: () => handle!.getSnapshot().rigStatus };
    };
    // A fresh load arrives untransformed; undo the previous test's placement.
    gltf.scene.position.set(0, 0, 0); gltf.scene.rotation.set(0, 0, 0);
    const ok = await build(async () => ({ id: W10_DEXTER_ASSET_ID, object: gltf.scene, animations: gltf.animations, bytes: bytes.byteLength, loadMs: 0 }));
    expect(ok.requested).toEqual([W10_DEXTER_ASSET_ID]);
    expect(ok.status()).toBe('OWNER_APPROVED_DEXTER');
    expect(ok.root.getObjectByName('W10 Dexter')).toBeDefined();
    expect(ok.root.getObjectByName('W10 TEST-ONLY RIG — NOT APPROVED DEXTER')).toBeUndefined();
    ok.instance.dispose?.();
    expect(gltf.scene.parent).toBeNull();
    ok.scope.dispose();

    const failed = await build(async () => { throw new Error('network'); });
    expect(failed.status()).toBe('TEST_ONLY_NOT_APPROVED_DEXTER');
    expect(failed.root.getObjectByName('W10 TEST-ONLY RIG — NOT APPROVED DEXTER')).toBeDefined();
    failed.instance.dispose?.(); failed.scope.dispose();
  });
  it('rests on the Sanctuary cushion in place of the built figure, moving only to breathe', () => {
    gltf.scene.position.set(0, 0, 0); gltf.scene.rotation.set(0, 0, 0); gltf.scene.scale.setScalar(1);
    const scope = new ResourceScope('sanctuary-model');
    const sanctuary = new DexterSanctuary(scope);
    const figure = sanctuary.group.getObjectByName('dexter')!;
    expect(sanctuary.useModel(gltf.scene, gltf.animations)).toBe(true);
    expect(figure.visible).toBe(false);
    const model = sanctuary.group.getObjectByName('dexter-model')!;
    expect(model).toBe(gltf.scene);
    const box = () => { sanctuary.group.updateMatrixWorld(true); return new THREE.Box3().setFromObject(model, true).applyMatrix4(sanctuary.group.matrixWorld.clone().invert()); };
    const b = box();
    // Lying on the cushion (top at y 0.61), about the built figure's height, longer than tall.
    expect(b.min.y).toBeGreaterThan(0.58);
    expect(b.max.y - b.min.y).toBeCloseTo(0.54, 1);
    expect(Math.max(b.max.x - b.min.x, b.max.z - b.min.z)).toBeGreaterThan(b.max.y - b.min.y);
    // The head stays still while the chest breathes; reduced motion holds everything.
    const head = gltf.scene.getObjectByName('Head')!;
    const spine = gltf.scene.getObjectByName('Spine1')!;
    const h0 = head.quaternion.clone(), s0 = spine.quaternion.clone();
    sanctuary.update(1, false);
    expect(head.quaternion.angleTo(h0)).toBeLessThan(1e-4);
    expect(spine.quaternion.angleTo(s0)).toBeGreaterThan(1e-4);
    const s1 = spine.quaternion.clone();
    sanctuary.update(1, true);
    expect(spine.quaternion.angleTo(s1)).toBeLessThan(1e-9);
    sanctuary.dispose();
    expect(gltf.scene.parent).toBeNull();
    scope.dispose();
    expect(scope.size).toBe(0);
  });

  it('the Sanctuary keeps its built figure for a file without a rest clip', () => {
    const scope = new ResourceScope('sanctuary-no-rest');
    const sanctuary = new DexterSanctuary(scope);
    expect(sanctuary.useModel(new THREE.Group(), gltf.animations.filter((c) => c.name !== 'rest'))).toBe(false);
    expect(sanctuary.group.getObjectByName('dexter')!.visible).toBe(true);
    sanctuary.dispose(); scope.dispose();
  });

  it('the museum compiles the Sanctuary model before it shows it, and only once the interior is active', () => {
    const source = readFileSync(new URL('../src/world/InteriorWorld.ts', import.meta.url), 'utf8');
    const install = source.slice(source.indexOf('private installSanctuaryModel'));
    const warm = install.indexOf('this.app.renderer.prewarmObject(loaded.object)');
    const show = install.indexOf('this.sanctuary.useModel(loaded.object, loaded.animations)');
    expect(warm).toBeGreaterThan(-1);
    expect(show).toBeGreaterThan(warm);
    // Cold preparation never warms per object (tests/browser/predictive-interior.e2e.ts).
    expect(source).toMatch(/if \(this\.runtimeState === 'active'\) this\.installSanctuaryModel\(\);/);
    expect(source).toMatch(/if \(active\) this\.installSanctuaryModel\(\);/);
    expect(source.match(/prewarmObject\(loaded\.object\)/g)).toHaveLength(1);
  });
});
