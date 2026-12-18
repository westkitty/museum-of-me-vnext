import { expect, test } from '@playwright/test';

test.describe('Next-50 seeded Passport reload fixture', () => {
  test('persists API-seeded W01 and L01 separately across a real app reload', async ({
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

    // Media emulation is only the fixture setup, not a test of Museum animation.
    const prefersReduced = await page.evaluate(
      () => window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    );
    expect(prefersReduced).toBe(true);

    // Seed through the development API to exercise storage only; no world was entered or completed by walking.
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

    expect(pageErrors).toEqual([]);
  });
});
