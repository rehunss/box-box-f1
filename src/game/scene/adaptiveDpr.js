/**
 * Pure, Node-testable Adaptive DPR controller with hysteresis.
 * Steps down when smoothed frame time stays above 23ms for >= 1.5s,
 * and steps back up slowly when smoothed frame time stays below 15ms for >= 4.0s.
 */

const EMA_WINDOW = 60;
const EMA_ALPHA = 2 / (EMA_WINDOW + 1);
const DOWN_THRESHOLD_MS = 23;
const UP_THRESHOLD_MS = 15;
const DOWN_HOLD_SEC = 1.5;
const UP_HOLD_SEC = 4.0;
const MAX_SAMPLE_DT_SEC = 0.25;

function buildDprLevels(maxDpr, minDpr) {
  const hi = Math.max(0.5, Number.isFinite(maxDpr) ? maxDpr : 1.5);
  const lo = Math.max(0.5, Math.min(hi, Number.isFinite(minDpr) ? minDpr : 0.85));
  const raw = [hi];
  if (hi > 1.0 && lo < 1.0) {
    raw.push(1.0);
  }
  if (lo < raw[raw.length - 1]) {
    raw.push(lo);
  }
  return raw;
}

export function createAdaptiveDprState({ maxDpr = 1.5, minDpr = 0.85 } = {}) {
  const levels = buildDprLevels(maxDpr, minDpr);
  return {
    levels,
    levelIndex: 0,
    dpr: levels[0],
    emaMs: 16.67,
    initialized: false,
    slowTimer: 0,
    fastTimer: 0,
    maxDpr: levels[0],
    minDpr: levels[levels.length - 1],
  };
}

export function stepAdaptiveDpr(state, dtSec) {
  if (!state) {
    return { dpr: 1, fps: 60, emaMs: 16.67, changed: false };
  }

  if (!Number.isFinite(dtSec) || dtSec <= 0 || dtSec > MAX_SAMPLE_DT_SEC) {
    const fps = state.emaMs > 0 ? 1000 / state.emaMs : 60;
    return { dpr: state.dpr, fps, emaMs: state.emaMs, changed: false };
  }

  const dtMs = dtSec * 1000;
  if (!state.initialized) {
    state.emaMs = dtMs;
    state.initialized = true;
  } else {
    state.emaMs += (dtMs - state.emaMs) * EMA_ALPHA;
  }

  let changed = false;

  if (state.emaMs > DOWN_THRESHOLD_MS) {
    state.slowTimer += dtSec;
    state.fastTimer = 0;
    if (state.slowTimer >= DOWN_HOLD_SEC && state.levelIndex < state.levels.length - 1) {
      state.levelIndex += 1;
      state.dpr = state.levels[state.levelIndex];
      state.slowTimer = 0;
      changed = true;
    }
  } else if (state.emaMs < UP_THRESHOLD_MS) {
    state.fastTimer += dtSec;
    state.slowTimer = 0;
    if (state.fastTimer >= UP_HOLD_SEC && state.levelIndex > 0) {
      state.levelIndex -= 1;
      state.dpr = state.levels[state.levelIndex];
      state.fastTimer = 0;
      changed = true;
    }
  } else {
    state.slowTimer = 0;
    state.fastTimer = 0;
  }

  const fps = state.emaMs > 0 ? 1000 / state.emaMs : 60;
  return {
    dpr: state.dpr,
    fps,
    emaMs: state.emaMs,
    changed,
  };
}
