import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { ResourceScope } from '../src/assets/ResourceScope';
import { ExteriorLagoonEcology } from '../src/world/exterior/ExteriorLagoonEcology';
import { isSiteLand } from '../src/world/exterior/IslandSiteLayout';
import {
  isLoopbackReviewHost,
  isSquirtleReviewEnabled,
  SQUIRTLE_EXPECTED_HEIGHT_M,
  SQUIRTLE_REVIEW_ASSET_PATH,
  SQUIRTLE_ROCK_POSITION,
  SquirtleReview,
} from '../src/world/exterior/SquirtleReview';

function makeSyntheticSquirtleRig(): THREE.Group {
  const root = new THREE.Group();
  for (const name of ['joint1', 'joint3', 'joint13', 'joint23', 'joint24', 'joint25']) {
    const bone = new THREE.Bone();
    bone.name = name;
    root.add(bone);
  }
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, SQUIRTLE_EXPECTED_HEIGHT_M, 0.58),
    new THREE.MeshStandardMaterial({ color: 0x5aaad6 }),
  );
  mesh.position.y = SQUIRTLE_EXPECTED_HEIGHT_M * 0.5;
  root.add(mesh);
  return root;
}

describe('SquirtleReview private local-review Easter egg', () => {
  it('defaults off and only enables when flag=1 on a loopback host', () => {
    expect(isLoopbackReviewHost('127.0.0.1')).toBe(true);
    expect(isLoopbackReviewHost('localhost')).toBe(true);
    expect(isLoopbackReviewHost('museum.example.com')).toBe(false);

    expect(isSquirtleReviewEnabled(undefined, '127.0.0.1')).toBe(false);
    expect(isSquirtleReviewEnabled('0', '127.0.0.1')).toBe(false);
    expect(isSquirtleReviewEnabled('1', 'museum.example.com')).toBe(false);
    expect(isSquirtleReviewEnabled('1', '127.0.0.1')).toBe(true);
    expect(isSquirtleReviewEnabled('1', 'localhost')).toBe(true);
  });

  it('keeps the normal production ExteriorLagoonEcology path free of Squirtle', () => {
    const scope = new ResourceScope('squirtle-prod-disabled-test');
    const loadSpy = vi.fn(async (id: string) => ({
      id,
      object: new THREE.Group(),
      animations: [],
      bytes: 0,
      loadMs: 0,
    }));
    const ecology = new ExteriorLagoonEcology(scope, 'high', { load: loadSpy });
    try {
      expect(ecology.group.getObjectByName('squirtle-review-easter-egg')).toBeUndefined();
      ecology.update(0.016, false, [0, 1.2, 204]);
      const requestedIds = loadSpy.mock.calls.map((c) => c[0]);
      expect(requestedIds.some((id) => String(id).toLowerCase().includes('squirtle'))).toBe(false);
    } finally {
      ecology.dispose();
      scope.dispose();
    }
  });

  it('places the rock beside the south pier, off the island land/path, and clear of the W01 pearl', () => {
    const [x, y, z] = SQUIRTLE_ROCK_POSITION;
    expect(isSiteLand(x, z)).toBe(false);
    expect(x).toBeGreaterThan(6.5);
    expect(y).toBeLessThan(-0.5);

    // Visible from ordinary pier walk [0, 1.2, 204]
    const distFromPier = Math.hypot(x - 0, z - 204);
    expect(distFromPier).toBeGreaterThan(6);
    expect(distFromPier).toBeLessThan(15);

    // Well clear of W01 pearl at [56.5, -0.5, 4]
    const distFromPearl = Math.hypot(x - 56.5, z - 4);
    expect(distFromPearl).toBeGreaterThan(150);
  });

  it('loads local-review/squirtle.glb, turns head toward pier visitors, sleeps at range, and disposes cleanly', async () => {
    const scope = new ResourceScope('squirtle-review-rig-test');
    const requestedUrls: string[] = [];
    const rig = makeSyntheticSquirtleRig();
    const review = new SquirtleReview(scope, {
      baseUrl: '/preview/',
      skipHostCheck: true,
      loadGltf: async (url) => {
        requestedUrls.push(url);
        return rig;
      },
    });

    await Promise.resolve();
    await Promise.resolve();

    expect(requestedUrls).toEqual([`/preview/${SQUIRTLE_REVIEW_ASSET_PATH}`]);
    const snap0 = review.getSnapshot();
    expect(snap0.loaded).toBe(true);
    expect(snap0.boneCount).toBe(6);

    // Visitor approaching along the south pier turns the head toward them
    for (let i = 0; i < 12; i++) {
      review.update(0.08, [0, 1.2, 210]);
    }
    const snapNear = review.getSnapshot();
    expect(Math.abs(snapNear.headYaw)).toBeGreaterThan(0.05);

    // Distant visitor (> 55 m) puts update to sleep
    const yawBeforeSleep = snapNear.headYaw;
    review.update(0.1, [0, 1.2, 100]);
    expect(review.getSnapshot().headYaw).toBe(yawBeforeSleep);

    review.dispose();
    scope.dispose();
    expect(review.getSnapshot().loaded).toBe(false);
    expect(review.getSnapshot().boneCount).toBe(0);
  });
});
