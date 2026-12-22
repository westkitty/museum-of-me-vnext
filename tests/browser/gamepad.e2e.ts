import { expect, test, type Page } from '@playwright/test';

async function bootWithSimulatedGamepad(page: Page): Promise<void> {
  await page.goto('/?qa=1', { waitUntil: 'commit' });
  await page.waitForFunction(() => Boolean(window.__museum?.renderer.renderer.info.render.frame));
  await page.evaluate(() => {
    const app = window.__museum!;
    app.stop();
    app.dismissArrival();
    app.ui.hud.completeArrival();

    const state = {
      connected: true,
      axes: [0, 0, 0, 0],
      pressed: {} as Record<number, boolean>,
    };
    const makePad = () => ({
      id: 'Simulated Standard Gamepad',
      index: 0,
      connected: state.connected,
      mapping: 'standard',
      timestamp: performance.now(),
      axes: [...state.axes],
      buttons: Array.from({ length: 17 }, (_, i) => ({
        pressed: Boolean(state.pressed[i]),
        touched: Boolean(state.pressed[i]),
        value: state.pressed[i] ? 1 : 0,
      })),
    });
    Object.defineProperty(navigator, 'getGamepads', {
      configurable: true,
      value: () => (state.connected ? [makePad()] : []),
    });
    (window as unknown as { __simPad: typeof state }).__simPad = state;
  });
}

test('simulated gamepad drives movement, look without pointer lock, menu/back, keyboard coexistence, and pocket world round trip', async ({ page }) => {
  await bootWithSimulatedGamepad(page);

  // 1. Left stick movement + Right stick look without pointer lock.
  const moveAndLook = await page.evaluate(() => {
    const app = window.__museum!;
    const pad = (window as unknown as { __simPad: { axes: number[]; pressed: Record<number, boolean> } }).__simPad;
    const startPos = app.player.position.toArray();
    const startYaw = app.player.yaw;
    const startPitch = app.player.pitch;

    pad.axes = [0, -0.95, 0.85, -0.45];
    for (let i = 0; i < 10; i++) {
      app.variableUpdate(1 / 60);
      app.fixedUpdate(1 / 60);
    }
    pad.axes = [0, 0, 0, 0];
    app.variableUpdate(1 / 60);

    return {
      pointerLockElement: document.pointerLockElement,
      startPos,
      endPos: app.player.position.toArray(),
      startYaw,
      endYaw: app.player.yaw,
      startPitch,
      endPitch: app.player.pitch,
    };
  });
  expect(moveAndLook.pointerLockElement).toBeNull();
  expect(Math.hypot(
    moveAndLook.endPos[0] - moveAndLook.startPos[0],
    moveAndLook.endPos[2] - moveAndLook.startPos[2],
  )).toBeGreaterThan(0.1);
  expect(moveAndLook.endYaw).toBeLessThan(moveAndLook.startYaw);
  expect(moveAndLook.endPitch).toBeGreaterThan(moveAndLook.startPitch);

  // 2. Options (button 9) opens Museum menu, holding doesn't toggle repeatedly, Circle (button 1) closes.
  await page.evaluate(() => {
    const app = window.__museum!;
    const pad = (window as unknown as { __simPad: { pressed: Record<number, boolean> } }).__simPad;
    pad.pressed[9] = true;
    app.variableUpdate(1 / 60);
    app.variableUpdate(1 / 60);
    app.variableUpdate(1 / 60);
    pad.pressed[9] = false;
    app.variableUpdate(1 / 60);
  });
  await expect(page.locator('#panel-visitor-menu')).toBeVisible();

  await page.evaluate(() => {
    const app = window.__museum!;
    const pad = (window as unknown as { __simPad: { pressed: Record<number, boolean> } }).__simPad;
    pad.pressed[1] = true;
    app.variableUpdate(1 / 60);
    pad.pressed[1] = false;
    app.variableUpdate(1 / 60);
  });
  await expect(page.locator('#panel-visitor-menu')).toBeHidden();

  // 3. Keyboard WASD still moves the visitor.
  const kbStart = await page.evaluate(() => window.__museum!.player.position.toArray());
  await page.keyboard.down('KeyW');
  await page.evaluate(() => {
    const app = window.__museum!;
    for (let i = 0; i < 8; i++) {
      app.variableUpdate(1 / 60);
      app.fixedUpdate(1 / 60);
    }
  });
  await page.keyboard.up('KeyW');
  const kbEnd = await page.evaluate(() => window.__museum!.player.position.toArray());
  expect(Math.hypot(kbEnd[0] - kbStart[0], kbEnd[2] - kbStart[2])).toBeGreaterThan(0.05);

  // 4. Enter and return from a pocket world through normal visitor controls (confirm Cross -> R1 back).
  await page.evaluate(async () => {
    const url = '/tests/fixtures/pocket-world-browser.ts';
    const mod = await import(/* @vite-ignore */ url) as typeof import('../fixtures/pocket-world-browser');
    mod.installPocketFixture(window.__museum!);
    void window.__museum!.pocketHost.requestEntry('W05');
    window.__museum!.variableUpdate(0.2);
  });
  const dialog = page.getByRole('dialog', { name: 'Impossible Greenhouse' });
  await expect(dialog).toBeVisible();

  await page.evaluate(() => {
    const app = window.__museum!;
    const pad = (window as unknown as { __simPad: { pressed: Record<number, boolean> } }).__simPad;
    pad.pressed[0] = true;
    app.variableUpdate(1 / 60);
    pad.pressed[0] = false;
    app.variableUpdate(1 / 60);
  });
  await expect.poll(() => page.evaluate(() => window.__museum!.activeWorld)).toBe('pocket:W05');

  // Move inside the pocket world with the left stick.
  const pocketMoved = await page.evaluate(() => {
    const app = window.__museum!;
    const pad = (window as unknown as { __simPad: { axes: number[] } }).__simPad;
    const before = app.player.position.toArray();
    pad.axes = [0, -0.9, 0, 0];
    for (let i = 0; i < 10; i++) {
      app.variableUpdate(1 / 60);
      app.fixedUpdate(1 / 60);
    }
    pad.axes = [0, 0, 0, 0];
    app.variableUpdate(1 / 60);
    const after = app.player.position.toArray();
    return Math.hypot(after[0] - before[0], after[2] - before[2]);
  });
  expect(pocketMoved).toBeGreaterThan(0.05);

  // Press R1 (button 5) to exit back to the museum.
  await page.evaluate(() => {
    const app = window.__museum!;
    const pad = (window as unknown as { __simPad: { pressed: Record<number, boolean> } }).__simPad;
    pad.pressed[5] = true;
    app.variableUpdate(1 / 60);
    pad.pressed[5] = false;
    app.variableUpdate(1 / 60);
  });
  await expect.poll(() => page.evaluate(() => window.__museum!.activeWorld)).toBe('exterior');
});

test('controller settings remap immediately, persist across visits and reset independently', async ({ page }) => {
  await bootWithSimulatedGamepad(page);
  const openLayout = async () => {
    await page.keyboard.press('KeyO');
    await page.locator('#panel-settings summary').click();
  };
  await openLayout();
  const cross = page.getByRole('combobox', { name: 'X (Cross)' });
  await expect(cross).toHaveValue('jump');
  for (const name of ['Circle', 'Square', 'Triangle']) {
    await expect(page.getByRole('combobox', { name, exact: true })).toHaveValue('interact');
  }
  for (const name of ['L2', 'R2']) {
    await expect(page.getByRole('combobox', { name, exact: true })).toHaveValue('run');
  }
  await cross.selectOption('run');
  await page.keyboard.press('Escape');
  expect(await page.evaluate(() => {
    const app = window.__museum!;
    const pad = (window as unknown as { __simPad: { pressed: Record<number, boolean> } }).__simPad;
    pad.pressed[0] = true;
    app.variableUpdate(1 / 60);
    return app.input.isDown('run');
  })).toBe(true);
  await bootWithSimulatedGamepad(page);
  await openLayout();
  await expect(cross).toHaveValue('run');
  await page.getByRole('button', { name: 'Reset controller buttons' }).click();
  await expect(cross).toHaveValue('jump');
});
