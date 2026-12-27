// Unified Input Controller: Keyboard + Universal Gamepad + DualSense WebHID + Touch virtual controls.
// 100% Node-safe with zero external dependencies.

import { createGamepadManager } from './gamepadManager.js';
import { createDualSenseController } from './dualsenseWebHid.js';

const PREVENT_DEFAULT_CODES = new Set([
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'Space',
]);

const COMPOUND_ORDER = ['soft', 'medium', 'hard'];

function clamp(value, min, max) {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

function isEditableTarget(target) {
  if (!target) return false;
  const tagName = target.tagName;
  if (tagName === 'INPUT' || tagName === 'TEXTAREA' || tagName === 'SELECT') {
    return true;
  }
  return Boolean(target.isContentEditable);
}

export function createInputController({
  onCameraCycle,
  onReset,
  onTeamCycle,
  onCompoundSelect,
  onCompoundCycle,
  onAeroModeToggle,
  onGapModeToggle,
  onPauseToggle,
  onPitRequestToggle,
  onPitLimiterToggle,
  onPitAction,
  onManualRadio,
  onMuteToggle,
} = {}) {
  const pressed = new Set();
  const touchState = {
    throttle: 0,
    brake: 0,
    steer: 0,
    boost: false,
    manualAero: false,
    lookBack: false,
  };

  let compoundCursor = 0;
  let activeSource = 'keyboard';
  let activeDevice = 'keyboard';
  let glyphFamily = 'xbox';
  let raceKeysEnabled = true;
  let adaptiveTriggersEnabled = true;
  let adaptiveTriggerStrength = 0.8;
  let lastRumbleMs = 0;

  const gamepadManager = createGamepadManager();
  const dualSense = createDualSenseController();

  function handleCompoundCycle() {
    if (typeof onCompoundCycle === 'function') {
      onCompoundCycle();
      return;
    }
    compoundCursor = (compoundCursor + 1) % COMPOUND_ORDER.length;
    onCompoundSelect?.(COMPOUND_ORDER[compoundCursor]);
  }

  function selectCompound(compound) {
    const idx = COMPOUND_ORDER.indexOf(compound);
    if (idx >= 0) compoundCursor = idx;
    onCompoundSelect?.(compound);
  }

  const gamepadCallbacks = {
    onCameraCycle: () => onCameraCycle?.(),
    onPitRequestToggle: () => onPitRequestToggle?.(),
    onPitLimiterToggle: () => onPitLimiterToggle?.(),
    onPitAction: () => onPitAction?.(),
    onManualRadio: () => onManualRadio?.(),
    onPauseToggle: () => onPauseToggle?.(),
    onCompoundCycle: handleCompoundCycle,
    onCompoundSelect: selectCompound,
    onAeroModeToggle: () => onAeroModeToggle?.(),
    onReset: () => onReset?.(),
    onGapModeToggle: () => onGapModeToggle?.(),
  };

  function handleKeyDown(event) {
    if (!raceKeysEnabled || isEditableTarget(event.target)) return;

    const { code } = event;
    if (PREVENT_DEFAULT_CODES.has(code)) {
      event.preventDefault();
    }

    pressed.add(code);

    if (event.repeat) return;

    if (code === 'KeyC') {
      onCameraCycle?.();
    } else if (code === 'KeyR') {
      onReset?.();
    } else if (code === 'Digit1') {
      selectCompound('soft');
    } else if (code === 'Digit2') {
      selectCompound('medium');
    } else if (code === 'Digit3') {
      selectCompound('hard');
    } else if (code === 'KeyE') {
      onAeroModeToggle?.();
    } else if (code === 'KeyG') {
      onGapModeToggle?.();
    } else if (code === 'Escape') {
      onPauseToggle?.();
    } else if (code === 'KeyB') {
      onPitRequestToggle?.();
    } else if (code === 'KeyL') {
      onPitLimiterToggle?.();
    } else if (code === 'Space') {
      onPitAction?.();
    } else if (code === 'KeyQ') {
      onManualRadio?.();
    } else if (code === 'KeyM') {
      onMuteToggle?.();
    }
  }

  function handleKeyUp(event) {
    pressed.delete(event.code);
  }

  function handleBlur() {
    pressed.clear();
  }

  const hasWindow = typeof window !== 'undefined';
  if (hasWindow) {
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);
  }

  function setTouchInput(patch = {}) {
    if (!patch || typeof patch !== 'object') return;
    if ('throttle' in patch) touchState.throttle = clamp(Number(patch.throttle), 0, 1);
    if ('brake' in patch) touchState.brake = clamp(Number(patch.brake), 0, 1);
    if ('steer' in patch) touchState.steer = clamp(Number(patch.steer), -1, 1);
    if ('boost' in patch) touchState.boost = Boolean(patch.boost);
    if ('manualAero' in patch) touchState.manualAero = Boolean(patch.manualAero);
    if ('lookBack' in patch) touchState.lookBack = Boolean(patch.lookBack);
  }

  function clearTouchInput() {
    touchState.throttle = 0;
    touchState.brake = 0;
    touchState.steer = 0;
    touchState.boost = false;
    touchState.manualAero = false;
    touchState.lookBack = false;
  }

  function triggerVirtualAction(actionName) {
    const name = String(actionName || '');
    if (name === 'camera') onCameraCycle?.();
    else if (name === 'reset') onReset?.();
    else if (name === 'team') onTeamCycle?.();
    else if (name === 'soft' || name === 'medium' || name === 'hard') selectCompound(name);
    else if (name === 'nextTyre' || name === 'compoundCycle') handleCompoundCycle();
    else if (name === 'aeroMode') onAeroModeToggle?.();
    else if (name === 'gapMode') onGapModeToggle?.();
    else if (name === 'pause') onPauseToggle?.();
    else if (name === 'box' || name === 'pitRequest') onPitRequestToggle?.();
    else if (name === 'limiter' || name === 'pitLimiter') onPitLimiterToggle?.();
    else if (name === 'pitAction') onPitAction?.();
    else if (name === 'radio' || name === 'manualRadio') onManualRadio?.();
    else if (name === 'mute') onMuteToggle?.();
  }

  function setSettings(settings = {}) {
    if (!settings || typeof settings !== 'object') return;
    gamepadManager.setOptions({
      triggerCurve: settings.triggerCurve,
      gamepadDeadzone: settings.gamepadDeadzone,
      steerLinearity: settings.steerLinearity,
      rumbleStrength: settings.rumbleStrength,
    });
    if (typeof settings.adaptiveTriggersEnabled === 'boolean') {
      adaptiveTriggersEnabled = settings.adaptiveTriggersEnabled;
      if (!adaptiveTriggersEnabled) {
        dualSense.resetTriggers();
      }
    }
    if (Number.isFinite(settings.adaptiveTriggerStrength)) {
      adaptiveTriggerStrength = clamp(settings.adaptiveTriggerStrength, 0, 1);
    }
  }

  function getKeyboardState() {
    const throttle = pressed.has('KeyW') || pressed.has('ArrowUp') ? 1 : 0;
    const brake = pressed.has('KeyS') || pressed.has('ArrowDown') ? 1 : 0;
    const steerLeft = pressed.has('KeyA') || pressed.has('ArrowLeft') ? 1 : 0;
    const steerRight = pressed.has('KeyD') || pressed.has('ArrowRight') ? 1 : 0;
    const steer = steerLeft - steerRight;
    const boost =
      pressed.has('Space') ||
      pressed.has('ShiftLeft') ||
      pressed.has('ShiftRight');
    const manualAero = pressed.has('KeyX');
    const lookBack = pressed.has('KeyV');
    const active = throttle > 0 || brake > 0 || steer !== 0 || boost || manualAero || lookBack;
    return { throttle, brake, steer, boost, manualAero, lookBack, active };
  }

  function getInput() {
    const kb = getKeyboardState();
    const gp = gamepadManager.poll(gamepadCallbacks);
    if (gp.connected && gp.glyphFamily) {
      glyphFamily = gp.glyphFamily;
    }

    const touchActive =
      touchState.throttle > 0.01 ||
      touchState.brake > 0.01 ||
      Math.abs(touchState.steer) > 0.01 ||
      touchState.boost ||
      touchState.manualAero ||
      touchState.lookBack;

    // Highest analog magnitude wins per channel
    const throttle = clamp(Math.max(kb.throttle, gp.throttle, touchState.throttle), 0, 1);
    const brake = clamp(Math.max(kb.brake, gp.brake, touchState.brake), 0, 1);

    let steer = kb.steer;
    if (Math.abs(gp.steer) > Math.abs(steer)) steer = gp.steer;
    if (Math.abs(touchState.steer) > Math.abs(steer)) steer = touchState.steer;
    steer = clamp(steer, -1, 1);

    const boost = Boolean(kb.boost || gp.boost || touchState.boost);
    const manualAero = Boolean(kb.manualAero || gp.manualAero || touchState.manualAero);
    const lookX = gp.lookX || 0;
    const lookY = gp.lookY || 0;
    const lookBack = Boolean(kb.lookBack || gp.lookBack || touchState.lookBack);

    if (touchActive) {
      activeSource = 'touch';
      activeDevice = 'touch';
    } else if (gp.active) {
      activeSource = 'gamepad';
      activeDevice = gp.glyphFamily || 'generic';
    } else if (kb.active) {
      activeSource = 'keyboard';
      activeDevice = 'keyboard';
    }

    return {
      throttle,
      brake,
      steer,
      boost,
      manualAero,
      lookX,
      lookY,
      lookBack,
      activeSource,
      activeDevice,
      glyphFamily,
    };
  }

  function updateHaptics(telemetrySnapshot = {}) {
    if (!telemetrySnapshot || typeof telemetrySnapshot !== 'object') return;
    const {
      speedKmh = 0,
      throttle = 0,
      brake = 0,
      surface = 'asphalt',
      slipAngle = 0,
      wheelspin = 0,
      wallScraping = false,
      impactIntensity = 0,
      flagSignal = 'green',
      teamColorHex = '#dc0000',
      paused = false,
      active = true,
    } = telemetrySnapshot;

    if (paused || !active) {
      dualSense.updateTelemetry({
        enabled: false,
        strength: 0,
      });
      return;
    }

    // Forward telemetry to DualSense WebHID adaptive triggers & lightbar
    dualSense.updateTelemetry({
      speedKmh,
      throttle,
      brake,
      surface,
      slipAngle,
      wheelspin,
      flagSignal,
      teamColorHex,
      enabled: adaptiveTriggersEnabled,
      strength: adaptiveTriggerStrength,
    });

    // Throttled dual-rumble for standard W3C gamepads
    const now = typeof performance !== 'undefined' && typeof performance.now === 'function'
      ? performance.now()
      : Date.now();
    if (now - lastRumbleMs < 90) return;

    let weak = 0;
    let strong = 0;
    let durationMs = 100;
    const speedNorm = clamp(Math.abs(speedKmh) / 300, 0, 1);
    const absSlip = Math.abs(Number.isFinite(slipAngle) ? slipAngle : 0);

    if (impactIntensity > 0.15) {
      strong = clamp(impactIntensity, 0.2, 1);
      weak = clamp(impactIntensity * 0.8, 0.15, 1);
      durationMs = 160;
    } else if (wallScraping && speedKmh > 6) {
      strong = 0.45 * speedNorm + 0.15;
      weak = 0.55 * speedNorm + 0.15;
    } else if (surface === 'gravel' && speedKmh > 10) {
      strong = 0.35 + speedNorm * 0.35;
      weak = 0.25 + speedNorm * 0.25;
    } else if (surface === 'kerb' && speedKmh > 12) {
      strong = 0.22 + speedNorm * 0.2;
      weak = 0.28 + speedNorm * 0.22;
    } else if (brake > 0.7 && absSlip > 0.26 && speedKmh > 55) {
      strong = 0.4 + speedNorm * 0.3;
      weak = 0.3;
    } else if (wheelspin > 0.3 && throttle > 0.3) {
      weak = clamp(wheelspin * 0.5, 0, 0.6);
    }

    if (weak > 0.02 || strong > 0.02) {
      lastRumbleMs = now;
      gamepadManager.playRumble(weak, strong, durationMs);
    }
  }

  function getGamepadManager() {
    return gamepadManager;
  }

  function getDualSense() {
    return dualSense;
  }

  function getInputDiagnostics() {
    return {
      activeSource,
      activeDevice,
      glyphFamily,
      keyboard: getKeyboardState(),
      gamepad: gamepadManager.getDiagnostics(),
      dualsense: dualSense.getStatus(),
      touch: { ...touchState },
    };
  }

  function pollMenuInput(nowMs) {
    const menu = gamepadManager.pollMenuInput(nowMs);
    if (menu.connected && menu.glyphFamily) {
      glyphFamily = menu.glyphFamily;
      if (menu.active) {
        activeSource = 'gamepad';
        activeDevice = menu.glyphFamily;
      }
    }
    return menu;
  }

  function getActiveDevice() {
    return { activeSource, activeDevice, glyphFamily };
  }

  function setRaceKeysEnabled(enabled) {
    raceKeysEnabled = Boolean(enabled);
    if (!raceKeysEnabled) {
      pressed.clear();
    }
  }

  function pollDiagnosticsOnly() {
    return gamepadManager.pollDiagnosticsOnly();
  }

  function dispose() {
    pressed.clear();
    clearTouchInput();
    gamepadManager.dispose();
    dualSense.resetTriggers();
    if (hasWindow) {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
    }
  }

  return {
    getInput,
    setTouchInput,
    clearTouchInput,
    triggerVirtualAction,
    setSettings,
    setRaceKeysEnabled,
    pollMenuInput,
    getActiveDevice,
    pollDiagnosticsOnly,
    getGamepadManager,
    getDualSense,
    getInputDiagnostics,
    updateHaptics,
    dispose,
  };
}
