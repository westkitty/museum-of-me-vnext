import { expect, test } from '@playwright/test';

// Desktop visitors reach the same Museum menu as touch visitors, by mouse and by keyboard.
test('desktop visitors open the Museum menu by keyboard and mouse; walking resumes after it closes', async ({ page }) => {
  await page.goto('/', { waitUntil: 'commit' });
  await page.waitForFunction(() => Boolean(window.__museum), null, { timeout: 60_000 });
  const tools = page.getByRole('button', { name: 'Museum', exact: true });
  await expect(tools).toBeVisible();
  expect(await page.evaluate(() => window.matchMedia('(pointer: coarse)').matches)).toBe(false);
  await page.evaluate(() => window.__museum!.stop());
  const menu = page.getByRole('dialog', { name: 'Museum', exact: true });

  // Keyboard: Tab reaches the control, Enter opens the one shared menu (and never fires interact).
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  let tabs = 0;
  while (tabs < 40 && !(await tools.evaluate((el) => el === document.activeElement))) {
    await page.keyboard.press('Tab');
    tabs++;
  }
  expect(await tools.evaluate((el) => el === document.activeElement), `Museum not reached in ${tabs} Tab presses`).toBe(true);
  await page.keyboard.press('Enter');
  await expect(menu).toBeVisible();
  await expect(menu.getByRole('button', { name: 'Settings', exact: true })).toBeVisible();

  // Escape closes it; focus returns to the control, and movement keys still walk.
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  expect(await tools.evaluate((el) => el === document.activeElement)).toBe(true);
  expect(await page.evaluate(() => window.__museum!.input.uiCaptured)).toBe(false);
  await page.keyboard.down('w');
  expect(await page.evaluate(() => window.__museum!.input.isDown('forward'))).toBe(true);
  await page.keyboard.up('w');
  expect(await page.evaluate(() => window.__museum!.input.isDown('forward'))).toBe(false);

  // Mouse: the same control and the same menu. (Its narration cue, ctl-07, is covered by the
  // narration director tests and the production smoke; this test is about the control.)
  await tools.click();
  await expect(menu).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  console.log(`Museum control reached with ${tabs} Tab press(es)`);
});
