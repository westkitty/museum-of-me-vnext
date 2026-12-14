import type { Page } from '@playwright/test';

/**
 * In-page WorldsVault driving helpers. The route is read through the app's own
 * module pipeline (Vite dev), so it is the same data the running museum built.
 * Steering uses the same input the touch stick does (`touchMoveY = -1`) and
 * sets yaw toward a lookahead point on the route, in whichever frame the
 * visitor is in.
 */
export async function installWorldsVaultDriver(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const url = '/src/world/worldsvault/routeSpec.ts';
    const m = (await import(/* @vite-ignore */ url)) as typeof import('../../../src/world/worldsvault/routeSpec');
    const R = m.WORLDSVAULT_ROUTE;
    const progress = (x: number, y: number, z: number): number => {
      const L = m.toLogical(x, y, z);
      if (m.inFrameB(x, z)) {
        const p = R.portal;
        const along = (L[0] - p.x) * p.dirX + (L[2] - p.z) * p.dirZ;
        if (along > 0) return R.length + along;
      }
      const hit = m.nearestSampleXZ(L[0], L[2]);
      return hit.sample.s + hit.along;
    };
    const target = (s: number, inB: boolean): [number, number] => {
      if (s < 0) { const p0 = R.samples[0]; return [p0.x + p0.dirX * s, p0.z + p0.dirZ * s]; }
      if (s <= R.length) { const p = m.sampleAt(R.samples, s); const o = inB ? R.frameBOffset : [0, 0, 0]; return [p.x + o[0], p.z + o[2]]; }
      const p = R.portal; const d = s - R.length;
      return [p.x + p.dirX * d + R.frameBOffset[0], p.z + p.dirZ * d + R.frameBOffset[2]];
    };
    const w = window as unknown as Record<string, unknown>;
    w.__wv = {
      route: { length: R.length, seamS: R.seamS, causewayLength: R.causewayLength, offset: R.frameBOffset, portalY: R.portal.y, start: [R.samples[0].x, R.samples[0].z], dir: [R.samples[0].dirX, R.samples[0].dirZ] },
      progress: () => { const p = window.__museum!.player.position; return progress(p.x, p.y, p.z); },
      sampleAt: (s: number) => { const p = m.sampleAt(R.samples, s); return { x: p.x, y: p.y, z: p.z, dirX: p.dirX, dirZ: p.dirZ }; },
      walk: (toS: number) => new Promise<{ seconds: number; reached: boolean }>((resolve) => {
        const app = window.__museum!;
        const t0 = performance.now();
        const step = () => {
          const p = app.player.position;
          const s = progress(p.x, p.y, p.z);
          if (Math.abs(s - toS) < 0.8 || performance.now() - t0 > 400_000) {
            app.input.touchMoveY = 0;
            resolve({ seconds: (performance.now() - t0) / 1000, reached: Math.abs(s - toS) < 0.8 });
            return;
          }
          const dir = Math.sign(toS - s);
          const look = dir > 0 ? Math.min(s + 2.5, toS) : Math.max(s - 2.5, toS);
          const [tx, tz] = target(look, m.inFrameB(p.x, p.z));
          app.player.yaw = Math.atan2(-(tx - p.x), -(tz - p.z));
          app.input.touchMoveY = -1;
          requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      }),
    };
  });
}

export async function enterMuseumInterior(page: Page): Promise<void> {
  await page.waitForFunction(() => Boolean(window.__museum), null, { timeout: 120_000 });
  await page.evaluate(async () => {
    const app = window.__museum!;
    await app.worldDirector.prepareInterior();
    for (let i = 0; i < 1200 && !app.interiorWorld?.streaming.telemetry.prewarmReady; i++) {
      await new Promise<void>((resolve) => setTimeout(resolve, 50));
    }
    app.player.teleport([0, 0, 127]);
    app.worldDirector.commitToInterior();
  });
  await page.waitForFunction(() => window.__museum!.activeWorld === 'interior', null, { timeout: 60_000 });
}

/** Stand in the Rotunda facing the NE doorway and wait until the vault is ready. */
export async function standBeforeNeDoor(page: Page, along = 9, buildTimeoutMs = 60_000): Promise<void> {
  await page.evaluate((a) => {
    const app = window.__museum!;
    const d = Math.SQRT1_2;
    app.player.teleport([d * a, 0, -d * a], Math.atan2(-d, d));
  }, along);
  await page.waitForFunction(() => window.__museum!.worldsVault?.currentState === 'ready', null, { timeout: buildTimeoutMs, polling: 250 });
}

/** Capture the rendered scene only: hide every DOM overlay for the shot, then restore it. */
export async function sceneScreenshot(page: Page, path: string): Promise<void> {
  await page.evaluate(() => {
    const canvas = document.getElementById('museum-canvas')!;
    const hidden: HTMLElement[] = [];
    for (const el of Array.from(document.body.querySelectorAll<HTMLElement>('*'))) {
      if (el === canvas || el.contains(canvas)) continue;
      if (el.style.visibility !== 'hidden') { el.dataset.wvHidden = el.style.visibility || '-'; el.style.visibility = 'hidden'; hidden.push(el); }
    }
  });
  await page.locator('#museum-canvas').screenshot({ path });
  await page.evaluate(() => {
    for (const el of Array.from(document.querySelectorAll<HTMLElement>('[data-wv-hidden]'))) {
      el.style.visibility = el.dataset.wvHidden === '-' ? '' : el.dataset.wvHidden!;
      delete el.dataset.wvHidden;
    }
  });
}
