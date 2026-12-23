// Standard Gamepad API indices, labelled for DualShock 4. Share and Options
// stay reserved. Menu navigation is independent of gameplay assignments.
export const PAD_BUTTONS = [
  'X (Cross)', 'Circle', 'Square', 'Triangle', 'L1', 'R1', 'L2', 'R2',
  '', '', 'L3', 'R3', 'D-pad up', 'D-pad down', 'D-pad left', 'D-pad right',
] as const;

export const PAD_ACTIONS = {
  jump: 'Jump', interact: 'Interact', run: 'Run (hold)', descend: 'Descend (hold)',
  uiBack: 'Leave world / stand up', map: 'Map', journal: 'Journal', passport: 'Passport', replay: 'Replay narration',
  settings: 'Settings', none: 'Unassigned',
} as const;

export type PadAction = keyof typeof PAD_ACTIONS;
export const DEFAULT_PAD: readonly PadAction[] = Object.freeze<PadAction[]>([
  'jump', 'interact', 'interact', 'interact', 'none', 'uiBack', 'run', 'run',
  'none', 'none', 'run', 'none', 'none', 'none', 'none', 'none',
]);

export function sanitizePad(value: unknown): readonly PadAction[] {
  if (!Array.isArray(value)) return DEFAULT_PAD;
  return DEFAULT_PAD.map((fallback, i) => {
    const action = value[i];
    return PAD_BUTTONS[i] && typeof action === 'string' && Object.hasOwn(PAD_ACTIONS, action)
      ? action as PadAction : fallback;
  });
}
