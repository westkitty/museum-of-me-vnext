import { expect, test } from '@playwright/test';

test('disposing an exhibit while its shader is linking cancels warm-up without a page error', async ({ page }) => {
  test.setTimeout(240_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.stack ?? error.message));
  await page.goto('/?qa=1', { waitUntil: 'commit' });
  await page.waitForFunction(() => Boolean(window.__museum), null, { timeout: 90_000 });
  const proof = await page.evaluate(async () => {
    const app = window.__museum!;
    const host = app.renderer;
    const renderer = host.renderer;
    // Use the actual renderer and a fresh material variant not shared by exhibits.
    // This deliberately disposes the resource in the same scheduling window as unloading.
    await (host as unknown as { warmEnvironment(): Promise<void> }).warmEnvironment();
    const moduleUrl = '/node_modules/three/build/three.module.js';
    const three = await import(/* @vite-ignore */ moduleUrl) as typeof import('three');
    const geometry = new three.BoxGeometry(1, 1, 1);
    let materialDisposed = false;
    const material = new three.MeshBasicMaterial();
    material.customProgramCacheKey = () => 'warm-up-disposal-visitor-fixture';
    material.addEventListener('dispose', () => { materialDisposed = true; });
    const exhibit = new three.Mesh(geometry, material);
    const compile = renderer.compile;
    const getExtension = renderer.extensions.get;
    let intercepted = false;
    renderer.compile = function (...args: Parameters<typeof compile>) {
      const result = compile.apply(this, args);
      if (args[0] === exhibit) {
        const { currentProgram: program } = renderer.properties.get(material) as { currentProgram?: { isReady(): boolean } };
        if (!program) throw new Error('expected a compiled fixture shader');
        intercepted = true;
        program.isReady = () => false;
        queueMicrotask(() => material.dispose());
      }
      return result;
    };
    renderer.extensions.get = function (key: string) {
      return key === 'KHR_parallel_shader_compile' ? null : getExtension.call(this, key);
    };
    try {
      const outcome = await Promise.race([
        host.prewarmObject(exhibit).then((ready) => ready ? 'ready' : 'cancelled'),
        new Promise<'timed-out'>((resolve) => setTimeout(() => resolve('timed-out'), 7_000)),
      ]);
      return { outcome, intercepted, materialDisposed };
    } finally {
      renderer.extensions.get = getExtension;
      renderer.compile = compile;
      if (!materialDisposed) material.dispose();
      geometry.dispose();
    }
  });
  expect({ proof, errors }).toEqual({
    proof: { outcome: 'cancelled', intercepted: true, materialDisposed: true },
    errors: [],
  });
});
