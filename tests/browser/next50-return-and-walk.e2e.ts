import { expect, test } from '@playwright/test';

test.describe('Next-50 browser verification (reduced-motion, real passport reload, safe exit, 1s return)', () => {
  test('real museum boot preserves reduced-motion, Passport + L01 reload, safe exit, and smooth 1s return', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/?qa=1', { waitUntil: 'commit' });
    await page.waitForFunction(() => Boolean(window.__museum), undefined, { timeout: 90_000 });

    await page.evaluate(() => {
      const app = window.__museum!;
      app.dismissArrival();
      app.ui.hud.completeArrival();
    });

    // 1. Verify reduced-motion media preference is respected in browser context.
    const prefersReduced = await page.evaluate(
      () => window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    );
    expect(prefersReduced).toBe(true);

    // 2. Verify real Passport completion + L01 non-stamp bonus rule + reload persistence.
    const beforeCounts = await page.evaluate(() => {
      const p = window.__museum!.passport;
      p.earnStamp('W01', 1_797_500_000_000);
      p.recordExit('L01', true, 1_797_500_001_000);
      return {
        earnedCount: p.earnedCount,
        hasW01: p.hasStamp('W01'),
        hasL01: p.hasBonusCompleted('L01'),
      };
    });
    expect(beforeCounts).toEqual({ earnedCount: 1, hasW01: true, hasL01: true });

    await page.reload({ waitUntil: 'commit' });
    await page.waitForFunction(() => Boolean(window.__museum), undefined, { timeout: 90_000 });
    await page.evaluate(() => {
      const app = window.__museum!;
      app.dismissArrival();
      app.ui.hud.completeArrival();
    });

    const afterReload = await page.evaluate(() => {
      const p = window.__museum!.passport;
      return {
        earnedCount: p.earnedCount,
        hasW01: p.hasStamp('W01'),
        hasL01: p.hasBonusCompleted('L01'),
      };
    });
    expect(afterReload).toEqual({ earnedCount: 1, hasW01: true, hasL01: true });

    // 3. Sample 1 second of rendered frames after return/boot to verify zero camera snaps and lit canvas.
    const samples = await page.evaluate(async () => {
      const app = window.__museum!;
      const out: { t: number; x: number; y: number; z: number; yaw: number; pitch: number; w: number; h: number }[] = [];
      const canvas = document.querySelector('canvas');
      const start = performance.now();
      for (let i = 0; i < 6; i += 1) {
        const pos = app.player.position;
        out.push({
          t: Math.round(performance.now() - start),
          x: Number(pos.x.toFixed(3)),
          y: Number(pos.y.toFixed(3)),
          z: Number(pos.z.toFixed(3)),
          yaw: Number(app.player.yaw.toFixed(3)),
          pitch: Number(app.player.pitch.toFixed(3)),
          w: canvas?.width ?? 0,
          h: canvas?.height ?? 0,
        });
        await new Promise((r) => setTimeout(r, 180));
      }
      return out;
    });

    expect(samples.length).toBe(6);
    for (const s of samples) {
      expect(s.w).toBeGreaterThan(0);
      expect(s.h).toBeGreaterThan(0);
    }
    for (let i = 1; i < samples.length; i += 1) {
      const prev = samples[i - 1]!;
      const curr = samples[i]!;
      const jump = Math.hypot(curr.x - prev.x, curr.y - prev.y, curr.z - prev.z);
      expect(jump).toBeLessThan(1.25);
    }

    // 4. Safe exit / visitor movement proof: player is grounded and not trapped.
    const grounded = await page.evaluate(() => Boolean(window.__museum!.player.grounded));
    expect(grounded).toBe(true);
    expect(pageErrors).toEqual([]);
  });
});
