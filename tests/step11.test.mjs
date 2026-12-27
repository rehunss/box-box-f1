import test from 'node:test';
import assert from 'node:assert/strict';

import { DEFAULT_SETTINGS, normalizeSettings } from '../src/game/sim/settings.js';
import { createInputController } from '../src/game/sim/input.js';
import {
  DARK_PANEL,
  SETTINGS_THEME,
  getRelativeLuminance,
  getContrastRatio,
  getContrastTextColor,
  getSafeColorOnDark,
} from '../src/game/hud/hudTheme.js';
import { TEAMS_2026, getTeamPalette } from '../src/borrowed/vehicle/liveries2026.js';

test('Step 11 Suite 1 — Mid-race KeyT team switch removed & showRacingLine setting defaults/round-trips', () => {
  // 1. showRacingLine setting defaults to true and normalizes cleanly.
  assert.equal(DEFAULT_SETTINGS.showRacingLine, true);
  assert.equal(normalizeSettings({}).showRacingLine, true);
  assert.equal(normalizeSettings({ showRacingLine: false }).showRacingLine, false);
  assert.equal(normalizeSettings({ showRacingLine: true }).showRacingLine, true);

  // 2. KeyT must NEVER fire onTeamCycle in createInputController!
  const listeners = new Map();
  const prevWindow = globalThis.window;
  globalThis.window = {
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      listeners.get(type)?.delete(fn);
    },
  };

  let teamCycleCalls = 0;
  let cameraCycleCalls = 0;
  try {
    const ctrl = createInputController({
      onTeamCycle: () => { teamCycleCalls += 1; },
      onCameraCycle: () => { cameraCycleCalls += 1; },
    });

    for (const fn of listeners.get('keydown') || []) {
      fn({ code: 'KeyT', repeat: false, preventDefault() {} });
      fn({ code: 'KeyC', repeat: false, preventDefault() {} });
    }
    ctrl.dispose();
  } finally {
    if (prevWindow === undefined) delete globalThis.window;
    else globalThis.window = prevWindow;
  }

  assert.equal(teamCycleCalls, 0, 'KeyT must NOT trigger mid-race team switching');
  assert.equal(cameraCycleCalls, 1, 'KeyC must still trigger camera cycle');
});

test('Step 11 Suite 2 — WCAG 2.1 AA Contrast System across ALL 11 2026 teams & neutral SETTINGS_THEME', () => {
  assert.ok(getRelativeLuminance('#ffffff') > 0.99);
  assert.ok(getRelativeLuminance('#000000') < 0.01);
  assert.ok(getContrastRatio('#ffffff', '#000000') >= 20.9);

  // Verify every single 2026 team (including light Haas/Racing Bulls/Mercedes/Audi & dark Red Bull/Cadillac) passes >= 4.5:1 AA!
  const teamIds = Object.keys(TEAMS_2026);
  assert.equal(teamIds.length, 11);

  for (const id of teamIds) {
    const palette = getTeamPalette(id);
    const fgOnPrimary = getContrastTextColor(palette.primary);
    const primaryRatio = getContrastRatio(fgOnPrimary, palette.primary);
    assert.ok(
      primaryRatio >= 4.5,
      `Team ${id} primary (${palette.primary}) with text (${fgOnPrimary}) failed WCAG AA: ${primaryRatio.toFixed(2)}:1`,
    );

    const safePrimaryOnDark = getSafeColorOnDark(palette.primary, DARK_PANEL, 4.6);
    const safePrimaryRatio = getContrastRatio(safePrimaryOnDark, DARK_PANEL);
    assert.ok(
      safePrimaryRatio >= 4.5,
      `Team ${id} getSafeColorOnDark(primary) failed WCAG AA on DARK_PANEL: ${safePrimaryRatio.toFixed(2)}:1`,
    );

    if (palette.accent) {
      const fgOnAccent = getContrastTextColor(palette.accent);
      const accentRatio = getContrastRatio(fgOnAccent, palette.accent);
      assert.ok(
        accentRatio >= 4.5,
        `Team ${id} accent (${palette.accent}) with text (${fgOnAccent}) failed WCAG AA: ${accentRatio.toFixed(2)}:1`,
      );
    }
  }

  // Explicitly assert Haas white primary gets dark INK text (never white-on-white!).
  const haas = getTeamPalette('haas');
  assert.equal(getContrastTextColor(haas.primary), '#12171e', 'Haas light primary must use dark INK text');

  // Verify neutral SETTINGS_THEME contrast.
  assert.ok(SETTINGS_THEME.surface && SETTINGS_THEME.card && SETTINGS_THEME.textPrimary && SETTINGS_THEME.textMuted);
  assert.ok(getContrastRatio(SETTINGS_THEME.textPrimary, SETTINGS_THEME.surface) >= 10.0);
  assert.ok(getContrastRatio(SETTINGS_THEME.textMuted, SETTINGS_THEME.card) >= 4.5);
});
