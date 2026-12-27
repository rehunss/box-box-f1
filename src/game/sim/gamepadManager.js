// Universal Gamepad Manager (XInput/Standard W3C + DirectInput/HID fallback, 0-100% analog triggers).
// 100% Node-safe with zero external dependencies.

const CUSTOM_MAPPING_STORAGE_KEY = 'boxbox_gamepad_mapping_v1';
const AXIS_CAPTURE_THRESHOLD = 0.45;
const BUTTON_PRESS_THRESHOLD = 0.5;
const TRIGGER_NOISE_FLOOR = 0.02;
const RIGHT_STICK_DEADZONE = 0.14;
const MENU_STICK_THRESHOLD = 0.55;
const MENU_REPEAT_DELAY_MS = 240;
const MENU_REPEAT_INTERVAL_MS = 100;

export function detectControllerGlyphFamily(pad) {
  if (!pad) return 'generic';
  const id = String(pad.id || '');
  if (/(054c|dualsense|dualshock|playstation|ps4|ps5)/i.test(id)) {
    return 'playstation';
  }
  if (/(057e|switch|pro controller|joy-con|nintendo)/i.test(id)) {
    return 'nintendo';
  }
  if (/(045e|xbox|xinput|microsoft)/i.test(id)) {
    return 'xbox';
  }
  if (/wireless controller/i.test(id)) {
    return 'playstation';
  }
  if (pad.mapping === 'standard') {
    const plat = typeof navigator !== 'undefined'
      ? String(navigator.platform || navigator.userAgent || '')
      : '';
    if (/win/i.test(plat)) {
      return 'xbox';
    }
  }
  return 'generic';
}

function clamp(value, min, max) {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

function getStorage() {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
    if (typeof globalThis !== 'undefined' && globalThis.localStorage) {
      return globalThis.localStorage;
    }
  } catch {
    // Restricted storage context.
  }
  return null;
}

export const KNOWN_CONTROLLER_PROFILES = Object.freeze([
  Object.freeze({
    id: 'standard',
    label: 'Standard W3C / XInput',
    match: null,
    isStandardOnly: true,
    steerAxis: 0,
    rightStickX: 2,
    rightStickY: 3,
    throttleAxes: Object.freeze([]),
    brakeAxes: Object.freeze([]),
    throttleButtons: Object.freeze([7]),
    brakeButtons: Object.freeze([6]),
    buttons: Object.freeze({
      boost: 0,
      pitAction: 0,
      box: 1,
      limiter: 2,
      camera: 3,
      manualAero: 4,
      radio: 5,
      aeroMode: 8,
      pause: 9,
      resetCar: 10,
      lookBack: 11,
      tyreSoft: 12,
      tyreHard: 13,
      gapMode: 14,
      tyreMedium: 15,
    }),
  }),
  Object.freeze({
    id: 'sony_hid',
    label: 'Sony PlayStation (DirectInput / HID)',
    match: /(054c|dualsense|dualshock|wireless controller|playstation|ps4|ps5)/i,
    steerAxis: 0,
    rightStickX: 2,
    rightStickY: 3,
    // Common Linux/Windows DirectInput layouts for DS4 / DualSense triggers (auto-guarded by resting baseline check)
    throttleAxes: Object.freeze([4, 5]),
    brakeAxes: Object.freeze([3, 2]),
    throttleButtons: Object.freeze([7]),
    brakeButtons: Object.freeze([6]),
    buttons: Object.freeze({
      boost: 0,
      pitAction: 0,
      box: 1,
      limiter: 2,
      camera: 3,
      manualAero: 4,
      radio: 5,
      aeroMode: 8,
      pause: 9,
      resetCar: 10,
      lookBack: 11,
      tyreSoft: 12,
      tyreHard: 13,
      gapMode: 14,
      tyreMedium: 15,
    }),
  }),
  Object.freeze({
    id: 'nintendo_hid',
    label: 'Nintendo Switch Pro / Joy-Con',
    match: /(057e|switch|pro controller|joy-con|nintendo)/i,
    steerAxis: 0,
    rightStickX: 2,
    rightStickY: 3,
    throttleAxes: Object.freeze([4, 5]),
    brakeAxes: Object.freeze([3, 2]),
    throttleButtons: Object.freeze([7]),
    brakeButtons: Object.freeze([6]),
    buttons: Object.freeze({
      boost: 1,      // Physical bottom (B)
      pitAction: 1,
      box: 0,        // Physical right (A)
      limiter: 3,    // Physical left (Y)
      camera: 2,     // Physical top (X)
      manualAero: 4,
      radio: 5,
      aeroMode: 8,
      pause: 9,
      resetCar: 10,
      lookBack: 11,
      tyreSoft: 12,
      tyreHard: 13,
      gapMode: 14,
      tyreMedium: 15,
    }),
  }),
  Object.freeze({
    id: 'logitech_hid',
    label: 'Logitech DirectInput / Wheel',
    match: /(046d|logitech|rumblepad|f310|f510|f710|g29|g920|g923)/i,
    steerAxis: 0,
    rightStickX: 2,
    rightStickY: 3,
    throttleAxes: Object.freeze([2, 5, 1]),
    brakeAxes: Object.freeze([5, 3, 2]),
    throttleButtons: Object.freeze([7, 5]),
    brakeButtons: Object.freeze([6, 4]),
    buttons: Object.freeze({
      boost: 0,
      pitAction: 0,
      box: 1,
      limiter: 2,
      camera: 3,
      manualAero: 4,
      radio: 5,
      aeroMode: 8,
      pause: 9,
      resetCar: 10,
      lookBack: 11,
      tyreSoft: 12,
      tyreHard: 13,
      gapMode: 14,
      tyreMedium: 15,
    }),
  }),
  Object.freeze({
    id: '8bitdo_hid',
    label: '8BitDo Controller',
    match: /(2dc8|8bitdo)/i,
    steerAxis: 0,
    rightStickX: 2,
    rightStickY: 3,
    throttleAxes: Object.freeze([5, 4]),
    brakeAxes: Object.freeze([2, 3]),
    throttleButtons: Object.freeze([7]),
    brakeButtons: Object.freeze([6]),
    buttons: Object.freeze({
      boost: 0,
      pitAction: 0,
      box: 1,
      limiter: 2,
      camera: 3,
      manualAero: 4,
      radio: 5,
      aeroMode: 8,
      pause: 9,
      resetCar: 10,
      lookBack: 11,
      tyreSoft: 12,
      tyreHard: 13,
      gapMode: 14,
      tyreMedium: 15,
    }),
  }),
  Object.freeze({
    id: 'generic_hid',
    label: 'Generic HID / DirectInput Pad',
    match: null,
    steerAxis: 0,
    rightStickX: 2,
    rightStickY: 3,
    throttleAxes: Object.freeze([5, 4, 2]),
    brakeAxes: Object.freeze([2, 3, 4]),
    throttleButtons: Object.freeze([7]),
    brakeButtons: Object.freeze([6]),
    buttons: Object.freeze({
      boost: 0,
      pitAction: 0,
      box: 1,
      limiter: 2,
      camera: 3,
      manualAero: 4,
      radio: 5,
      aeroMode: 8,
      pause: 9,
      resetCar: 10,
      lookBack: 11,
      tyreSoft: 12,
      tyreHard: 13,
      gapMode: 14,
      tyreMedium: 15,
    }),
  }),
]);

export function applyTriggerCurve(raw, curve = 'progressive') {
  const v = clamp(raw, 0, 1);
  if (v <= 0) return 0;
  if (v >= 1) return 1;
  if (curve === 'linear') return v;
  if (curve === 'precision') return v * v;
  // Default 'progressive': gentle low-end feathering, crisp full throttle at 100%
  return Math.pow(v, 1.5);
}

export function applyStickCurve(raw, deadzone = 0.08, linearity = 1.35) {
  const val = clamp(raw, -1, 1);
  const dz = clamp(deadzone, 0.02, 0.25);
  const exp = clamp(linearity, 1.0, 2.2);
  const mag = Math.abs(val);
  if (mag <= dz) return 0;
  const normalized = Math.min(1, (mag - dz) / (1 - dz));
  return Math.sign(val) * Math.pow(normalized, exp);
}

function normalizeBindingEntry(entry) {
  if (!entry || typeof entry !== 'object') return null;
  if (entry.type === 'button' && Number.isInteger(entry.index) && entry.index >= 0) {
    return { type: 'button', index: entry.index };
  }
  if (entry.type === 'axis' && Number.isInteger(entry.index) && entry.index >= 0) {
    const out = { type: 'axis', index: entry.index };
    if (typeof entry.rest === 'number' && Number.isFinite(entry.rest)) {
      out.rest = clamp(entry.rest, -1, 1);
    }
    if (entry.sign === -1 || entry.sign === 1) {
      out.sign = entry.sign;
    }
    if (entry.inverted) {
      out.inverted = true;
    }
    return out;
  }
  return null;
}

function normalizeCustomMapping(raw) {
  if (!raw || typeof raw !== 'object') return {};
  const allowedActions = [
    'steer',
    'throttle',
    'brake',
    'boost',
    'box',
    'limiter',
    'camera',
    'radio',
    'pause',
    'nextTyre',
    'manualAero',
    'aeroMode',
    'lookBack',
    'resetCar',
    'gapMode',
  ];
  const result = {};
  for (const key of allowedActions) {
    const cleaned = normalizeBindingEntry(raw[key]);
    if (cleaned) result[key] = cleaned;
  }
  return result;
}

export function loadCustomGamepadMapping() {
  const storage = getStorage();
  if (!storage) return {};
  try {
    const raw = storage.getItem(CUSTOM_MAPPING_STORAGE_KEY);
    if (!raw) return {};
    return normalizeCustomMapping(JSON.parse(raw));
  } catch {
    return {};
  }
}

export function saveCustomGamepadMapping(map) {
  const normalized = normalizeCustomMapping(map);
  const storage = getStorage();
  if (storage) {
    try {
      storage.setItem(CUSTOM_MAPPING_STORAGE_KEY, JSON.stringify(normalized));
    } catch {
      // Ignore quota / privacy errors.
    }
  }
  return normalized;
}

export function clearCustomGamepadMapping() {
  const storage = getStorage();
  if (storage) {
    try {
      storage.removeItem(CUSTOM_MAPPING_STORAGE_KEY);
    } catch {
      // Ignore storage errors.
    }
  }
  return {};
}

function resolveProfile(pad) {
  if (!pad) return KNOWN_CONTROLLER_PROFILES[KNOWN_CONTROLLER_PROFILES.length - 1];
  if (pad.mapping === 'standard') {
    return KNOWN_CONTROLLER_PROFILES[0];
  }
  const id = String(pad.id || '');
  for (const profile of KNOWN_CONTROLLER_PROFILES) {
    if (profile.match && profile.match.test(id)) {
      return profile;
    }
  }
  return KNOWN_CONTROLLER_PROFILES[KNOWN_CONTROLLER_PROFILES.length - 1];
}

function readButtonValue(pad, index) {
  if (!pad || !Array.isArray(pad.buttons) && !(pad.buttons && typeof pad.buttons.length === 'number')) {
    return 0;
  }
  const btn = pad.buttons[index];
  if (btn == null) return 0;
  if (typeof btn === 'number') return clamp(btn, 0, 1);
  if (typeof btn.value === 'number' && Number.isFinite(btn.value)) {
    return clamp(btn.value, 0, 1);
  }
  return btn.pressed ? 1 : 0;
}

function readAxisValue(pad, index) {
  if (!pad || !pad.axes || index < 0 || index >= pad.axes.length) return 0;
  const val = pad.axes[index];
  return Number.isFinite(val) ? clamp(val, -1, 1) : 0;
}

function normalizeTriggerAxis(val, rest = -1, sign = 1) {
  // Full-range trigger resting near -1 (standard DirectInput / Linux HID L2/R2)
  if (rest <= -0.5) {
    const span = Math.max(0.5, 1 - rest);
    const norm = clamp((val - rest) / span, 0, 1);
    return norm <= TRIGGER_NOISE_FLOOR ? 0 : norm;
  }
  // Inverted full-range trigger resting near +1
  if (rest >= 0.5) {
    const span = Math.max(0.5, rest + 1);
    const norm = clamp((rest - val) / span, 0, 1);
    return norm <= TRIGGER_NOISE_FLOOR ? 0 : norm;
  }
  // Split axis resting near 0
  const directed = (val - rest) * (sign === -1 ? -1 : 1);
  const norm = clamp(directed, 0, 1);
  return norm <= TRIGGER_NOISE_FLOOR ? 0 : norm;
}

function cleanPadName(pad) {
  if (!pad || !pad.id) return 'Unknown Controller';
  return String(pad.id).replace(/\s*\([^)]*\)\s*/g, ' ').replace(/\s+/g, ' ').trim() || String(pad.id);
}

function defaultGetGamepads() {
  if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') {
    return [];
  }
  try {
    return navigator.getGamepads() || [];
  } catch {
    return [];
  }
}

export function createGamepadManager(options = {}) {
  const getGamepadsFn = typeof options.getGamepads === 'function' ? options.getGamepads : defaultGetGamepads;

  let triggerCurve = options.triggerCurve || 'progressive';
  let gamepadDeadzone = clamp(options.gamepadDeadzone ?? 0.08, 0.02, 0.25);
  let steerLinearity = clamp(options.steerLinearity ?? 1.35, 1.0, 2.2);
  let rumbleStrength = clamp(options.rumbleStrength ?? 0.7, 0, 1);
  let customMapping = options.customMapping
    ? normalizeCustomMapping(options.customMapping)
    : loadCustomGamepadMapping();

  // Per-pad resting axis baselines keyed by `${pad.index}:${pad.id}`
  const baselinesByPad = new Map();
  // Previous edge states for digital actions
  const prevButtons = {
    pitAction: false,
    box: false,
    limiter: false,
    camera: false,
    radio: false,
    aeroMode: false,
    pause: false,
    resetCar: false,
    gapMode: false,
    tyreSoft: false,
    tyreMedium: false,
    tyreHard: false,
    nextTyre: false,
  };

  // Menu navigation edge & repeat tracking
  const menuState = {
    dirHeld: { up: false, down: false, left: false, right: false },
    dirNextMs: { up: 0, down: 0, left: 0, right: 0 },
    btnHeld: { confirm: false, back: false, tabPrev: false, tabNext: false },
  };

  // Interactive binding capture state
  let capturingAction = null;
  let captureCallback = null;
  let captureBaselineAxes = [];
  let captureBaselineButtons = [];

  // Last diagnostics snapshot
  let lastState = {
    connected: false,
    activePad: null,
    pads: [],
    name: '',
    id: '',
    mapping: '',
    glyphFamily: 'generic',
    throttle: 0,
    brake: 0,
    steer: 0,
    boost: false,
    manualAero: false,
    lookX: 0,
    lookY: 0,
    lookBack: false,
    active: false,
    rawAxes: [],
    rawButtons: [],
  };

  function ensureBaseline(pad) {
    const key = `${pad.index}:${pad.id || ''}`;
    if (!baselinesByPad.has(key)) {
      const axes = [];
      const len = pad.axes ? pad.axes.length : 0;
      for (let i = 0; i < len; i += 1) {
        axes.push(readAxisValue(pad, i));
      }
      baselinesByPad.set(key, axes);
    }
    return baselinesByPad.get(key);
  }

  function snapshotPads() {
    const rawList = getGamepadsFn() || [];
    const connected = [];
    for (let i = 0; i < rawList.length; i += 1) {
      const pad = rawList[i];
      if (!pad || pad.connected === false) continue;
      connected.push(pad);
    }
    return connected;
  }

  function readAnalogTrigger(pad, profile, baseline, actionName, candidateAxes, candidateButtons) {
    const custom = customMapping[actionName];
    if (custom) {
      if (custom.type === 'button') {
        return readButtonValue(pad, custom.index);
      }
      if (custom.type === 'axis') {
        const val = readAxisValue(pad, custom.index);
        const rest = typeof custom.rest === 'number'
          ? custom.rest
          : (baseline[custom.index] ?? -1);
        return normalizeTriggerAxis(val, rest, custom.sign ?? 1);
      }
    }

    let best = 0;
    for (let i = 0; i < candidateButtons.length; i += 1) {
      const val = readButtonValue(pad, candidateButtons[i]);
      if (val > best) best = val;
    }

    // For non-standard DirectInput/HID pads, also read any axis whose resting baseline
    // is clearly a trigger endpoint (<= -0.5 or >= 0.5) so centered sticks are never mistaken for triggers.
    if (pad.mapping !== 'standard' && candidateAxes.length > 0) {
      for (let i = 0; i < candidateAxes.length; i += 1) {
        const axisIdx = candidateAxes[i];
        if (!pad.axes || axisIdx >= pad.axes.length) continue;
        const rest = baseline[axisIdx];
        if (typeof rest !== 'number' || Math.abs(rest) < 0.5) continue;
        const val = normalizeTriggerAxis(readAxisValue(pad, axisIdx), rest, 1);
        if (val > best) best = val;
      }
    }

    return best <= TRIGGER_NOISE_FLOOR ? 0 : best;
  }

  function readDigitalAction(pad, profile, actionName) {
    const custom = customMapping[actionName];
    if (custom) {
      if (custom.type === 'button') {
        return readButtonValue(pad, custom.index) >= BUTTON_PRESS_THRESHOLD;
      }
      if (custom.type === 'axis') {
        const val = readAxisValue(pad, custom.index);
        const rest = typeof custom.rest === 'number' ? custom.rest : 0;
        return Math.abs(val - rest) >= AXIS_CAPTURE_THRESHOLD;
      }
    }
    const defaultBtn = profile.buttons[actionName];
    if (typeof defaultBtn === 'number') {
      return readButtonValue(pad, defaultBtn) >= BUTTON_PRESS_THRESHOLD;
    }
    return false;
  }

  function processCapture(pad) {
    if (!capturingAction || !pad) return false;
    const isAnalogAction =
      capturingAction === 'steer' ||
      capturingAction === 'throttle' ||
      capturingAction === 'brake';

    const axesLen = pad.axes ? pad.axes.length : 0;
    const btnsLen = pad.buttons ? pad.buttons.length : 0;

    // Check axes first for analog actions (steer, throttle, brake)
    if (isAnalogAction) {
      for (let i = 0; i < axesLen; i += 1) {
        const val = readAxisValue(pad, i);
        const base = captureBaselineAxes[i] ?? 0;
        if (Math.abs(val - base) >= AXIS_CAPTURE_THRESHOLD) {
          const binding = capturingAction === 'steer'
            ? { type: 'axis', index: i }
            : {
              type: 'axis',
              index: i,
              rest: base <= -0.5 ? -1 : base >= 0.5 ? 1 : 0,
              sign: val >= base ? 1 : -1,
            };
          customMapping = saveCustomGamepadMapping({
            ...customMapping,
            [capturingAction]: binding,
          });
          const doneAction = capturingAction;
          const cb = captureCallback;
          capturingAction = null;
          captureCallback = null;
          cb?.({ action: doneAction, binding, mapping: { ...customMapping } });
          return true;
        }
      }
    }

    // Check buttons (allowed for all digital actions and trigger buttons like LT/RT)
    if (capturingAction !== 'steer') {
      for (let i = 0; i < btnsLen; i += 1) {
        const val = readButtonValue(pad, i);
        const base = captureBaselineButtons[i] ?? 0;
        if (val >= BUTTON_PRESS_THRESHOLD && base < BUTTON_PRESS_THRESHOLD) {
          const binding = { type: 'button', index: i };
          customMapping = saveCustomGamepadMapping({
            ...customMapping,
            [capturingAction]: binding,
          });
          const doneAction = capturingAction;
          const cb = captureCallback;
          capturingAction = null;
          captureCallback = null;
          cb?.({ action: doneAction, binding, mapping: { ...customMapping } });
          return true;
        }
      }
    }

    return true;
  }

  function startBindingCapture(action, cb) {
    if (!action) return false;
    capturingAction = String(action);
    captureCallback = typeof cb === 'function' ? cb : null;

    const pads = snapshotPads();
    const pad = pads[0] || null;
    captureBaselineAxes = [];
    captureBaselineButtons = [];
    if (pad) {
      const axesLen = pad.axes ? pad.axes.length : 0;
      for (let i = 0; i < axesLen; i += 1) {
        captureBaselineAxes.push(readAxisValue(pad, i));
      }
      const btnsLen = pad.buttons ? pad.buttons.length : 0;
      for (let i = 0; i < btnsLen; i += 1) {
        captureBaselineButtons.push(readButtonValue(pad, i));
      }
    }
    return true;
  }

  function cancelBindingCapture() {
    capturingAction = null;
    captureCallback = null;
    captureBaselineAxes = [];
    captureBaselineButtons = [];
  }

  function setOptions(partial = {}) {
    if (!partial || typeof partial !== 'object') return;
    if (partial.triggerCurve === 'linear' || partial.triggerCurve === 'progressive' || partial.triggerCurve === 'precision') {
      triggerCurve = partial.triggerCurve;
    }
    if (Number.isFinite(partial.gamepadDeadzone)) {
      gamepadDeadzone = clamp(partial.gamepadDeadzone, 0.02, 0.25);
    }
    if (Number.isFinite(partial.steerLinearity)) {
      steerLinearity = clamp(partial.steerLinearity, 1.0, 2.2);
    }
    if (Number.isFinite(partial.rumbleStrength)) {
      rumbleStrength = clamp(partial.rumbleStrength, 0, 1);
    }
    if (partial.customMapping && typeof partial.customMapping === 'object') {
      customMapping = normalizeCustomMapping(partial.customMapping);
    }
  }

  function readActivePadSnapshot(pads) {
    const padInfos = pads.map((p) => ({
      index: p.index,
      id: String(p.id || ''),
      name: cleanPadName(p),
      mapping: String(p.mapping || ''),
      isStandard: p.mapping === 'standard',
    }));

    if (pads.length === 0) {
      return {
        pad: null,
        padInfos: [],
        baseline: null,
        profile: null,
        rawAxes: [],
        rawButtons: [],
      };
    }

    // Prefer first connected pad with standard mapping (XInput / W3C) if available, otherwise first connected pad.
    const pad = pads.find((p) => p.mapping === 'standard') || pads[0];
    const baseline = ensureBaseline(pad);
    const profile = resolveProfile(pad);

    const rawAxes = [];
    const axesLen = pad.axes ? pad.axes.length : 0;
    for (let i = 0; i < axesLen; i += 1) {
      rawAxes.push(Number(readAxisValue(pad, i).toFixed(4)));
    }
    const rawButtons = [];
    const btnsLen = pad.buttons ? pad.buttons.length : 0;
    for (let i = 0; i < btnsLen; i += 1) {
      rawButtons.push(Number(readButtonValue(pad, i).toFixed(4)));
    }

    return { pad, padInfos, baseline, profile, rawAxes, rawButtons };
  }

  function handleGamepadConnected(event) {
    const pad = event?.gamepad;
    if (pad) {
      ensureBaseline(pad);
    }
    pollDiagnosticsOnly();
  }

  function handleGamepadDisconnected(event) {
    const pad = event?.gamepad;
    if (pad) {
      const key = `${pad.index}:${pad.id || ''}`;
      baselinesByPad.delete(key);
    }
    pollDiagnosticsOnly();
  }

  const hasWindowEvents =
    typeof window !== 'undefined' &&
    typeof window.addEventListener === 'function';
  if (hasWindowEvents) {
    window.addEventListener('gamepadconnected', handleGamepadConnected);
    window.addEventListener('gamepaddisconnected', handleGamepadDisconnected);
  }

  function computePadControls(pad, profile, baseline) {
    const rawThrottle = readAnalogTrigger(
      pad,
      profile,
      baseline,
      'throttle',
      profile.throttleAxes,
      profile.throttleButtons
    );
    const rawBrake = readAnalogTrigger(
      pad,
      profile,
      baseline,
      'brake',
      profile.brakeAxes,
      profile.brakeButtons
    );
    const throttle = applyTriggerCurve(rawThrottle, triggerCurve);
    const brake = applyTriggerCurve(rawBrake, triggerCurve);

    // Steering: game convention is +1 LEFT, -1 RIGHT (invert standard stick X axis where -1=left, +1=right)
    const steerBinding = customMapping.steer;
    let rawSteerAxis = 0;
    if (steerBinding && steerBinding.type === 'axis') {
      rawSteerAxis = readAxisValue(pad, steerBinding.index);
      if (steerBinding.inverted) rawSteerAxis = -rawSteerAxis;
    } else {
      rawSteerAxis = readAxisValue(pad, profile.steerAxis);
    }
    let steer = -applyStickCurve(rawSteerAxis, gamepadDeadzone, steerLinearity);
    if (steer === 0) steer = 0; // Normalize -0 to +0

    // Right Stick look-around (deadzone 0.14)
    const rawLookX = readAxisValue(pad, profile.rightStickX ?? 2);
    const rawLookY = readAxisValue(pad, profile.rightStickY ?? 3);
    let lookX = applyStickCurve(rawLookX, RIGHT_STICK_DEADZONE, 1.0);
    let lookY = applyStickCurve(rawLookY, RIGHT_STICK_DEADZONE, 1.0);
    if (lookX === 0) lookX = 0;
    if (lookY === 0) lookY = 0;

    const lookBackBtn = readDigitalAction(pad, profile, 'lookBack');
    const lookBack = Boolean(lookBackBtn || lookY > 0.65);

    const boost = readDigitalAction(pad, profile, 'boost');
    const manualAero = readDigitalAction(pad, profile, 'manualAero');

    return { throttle, brake, steer, boost, manualAero, lookX, lookY, lookBack };
  }

  function pollMenuInput(nowMs) {
    const now = Number.isFinite(nowMs)
      ? nowMs
      : (typeof performance !== 'undefined' && typeof performance.now === 'function'
        ? performance.now()
        : Date.now());
    const pads = snapshotPads();
    const { pad, profile } = readActivePadSnapshot(pads);

    if (!pad) {
      menuState.dirHeld.up = false;
      menuState.dirHeld.down = false;
      menuState.dirHeld.left = false;
      menuState.dirHeld.right = false;
      menuState.btnHeld.confirm = false;
      menuState.btnHeld.back = false;
      menuState.btnHeld.tabPrev = false;
      menuState.btnHeld.tabNext = false;
      return {
        connected: false,
        glyphFamily: 'generic',
        active: false,
        up: false,
        down: false,
        left: false,
        right: false,
        confirm: false,
        back: false,
        tabPrev: false,
        tabNext: false,
      };
    }

    const glyphFamily = detectControllerGlyphFamily(pad);
    const lsX = readAxisValue(pad, profile.steerAxis);
    const lsY = readAxisValue(pad, 1);

    const rawDir = {
      up: readButtonValue(pad, 12) >= BUTTON_PRESS_THRESHOLD || lsY < -MENU_STICK_THRESHOLD,
      down: readButtonValue(pad, 13) >= BUTTON_PRESS_THRESHOLD || lsY > MENU_STICK_THRESHOLD,
      left: readButtonValue(pad, 14) >= BUTTON_PRESS_THRESHOLD || lsX < -MENU_STICK_THRESHOLD,
      right: readButtonValue(pad, 15) >= BUTTON_PRESS_THRESHOLD || lsX > MENU_STICK_THRESHOLD,
    };

    const rawBtn = {
      confirm: readDigitalAction(pad, profile, 'boost'),
      back: readDigitalAction(pad, profile, 'box'),
      tabPrev: readDigitalAction(pad, profile, 'manualAero'),
      tabNext: readDigitalAction(pad, profile, 'radio'),
    };

    const outDir = { up: false, down: false, left: false, right: false };
    for (const dir of ['up', 'down', 'left', 'right']) {
      if (rawDir[dir]) {
        if (!menuState.dirHeld[dir]) {
          outDir[dir] = true;
          menuState.dirHeld[dir] = true;
          menuState.dirNextMs[dir] = now + MENU_REPEAT_DELAY_MS;
        } else if (now >= menuState.dirNextMs[dir]) {
          outDir[dir] = true;
          menuState.dirNextMs[dir] = now + MENU_REPEAT_INTERVAL_MS;
        }
      } else {
        menuState.dirHeld[dir] = false;
        menuState.dirNextMs[dir] = 0;
      }
    }

    const outBtn = { confirm: false, back: false, tabPrev: false, tabNext: false };
    for (const key of ['confirm', 'back', 'tabPrev', 'tabNext']) {
      if (rawBtn[key] && !menuState.btnHeld[key]) {
        outBtn[key] = true;
      }
      menuState.btnHeld[key] = rawBtn[key];
    }

    const active =
      rawDir.up || rawDir.down || rawDir.left || rawDir.right ||
      rawBtn.confirm || rawBtn.back || rawBtn.tabPrev || rawBtn.tabNext;

    return {
      connected: true,
      glyphFamily,
      active,
      ...outDir,
      ...outBtn,
    };
  }

  function pollDiagnosticsOnly() {
    const pads = snapshotPads();
    const { pad, padInfos, baseline, profile, rawAxes, rawButtons } = readActivePadSnapshot(pads);

    if (!pad) {
      lastState = {
        connected: false,
        activePad: null,
        pads: [],
        name: '',
        id: '',
        mapping: '',
        glyphFamily: 'generic',
        throttle: 0,
        brake: 0,
        steer: 0,
        boost: false,
        manualAero: false,
        lookX: 0,
        lookY: 0,
        lookBack: false,
        active: false,
        rawAxes: [],
        rawButtons: [],
      };
      return {
        connected: false,
        pads: [],
        glyphFamily: 'generic',
        throttlePct: 0,
        brakePct: 0,
        steer: 0,
        lookX: 0,
        lookY: 0,
        lookBack: false,
        rawAxes: [],
        rawButtons: [],
        capturingAction,
        customMapping: { ...customMapping },
      };
    }

    if (capturingAction) {
      processCapture(pad);
    }

    const glyphFamily = detectControllerGlyphFamily(pad);
    const { throttle, brake, steer, boost, manualAero, lookX, lookY, lookBack } = computePadControls(pad, profile, baseline);
    const active =
      throttle > 0.01 ||
      brake > 0.01 ||
      Math.abs(steer) > 0.01 ||
      Math.abs(lookX) > 0.01 ||
      Math.abs(lookY) > 0.01 ||
      lookBack ||
      boost ||
      manualAero;

    lastState = {
      connected: true,
      activePad: pad,
      pads: padInfos,
      name: cleanPadName(pad),
      id: String(pad.id || ''),
      mapping: String(pad.mapping || ''),
      glyphFamily,
      throttle,
      brake,
      steer,
      boost,
      manualAero,
      lookX,
      lookY,
      lookBack,
      active,
      rawAxes,
      rawButtons,
    };

    return {
      connected: true,
      pads: padInfos.map((p) => ({ ...p })),
      glyphFamily,
      throttlePct: Math.round(throttle * 100),
      brakePct: Math.round(brake * 100),
      steer: Number(steer.toFixed(3)),
      lookX: Number(lookX.toFixed(3)),
      lookY: Number(lookY.toFixed(3)),
      lookBack,
      rawAxes: rawAxes.slice(),
      rawButtons: rawButtons.slice(),
      capturingAction,
      customMapping: { ...customMapping },
    };
  }

  function poll(callbacks = {}) {
    const pads = snapshotPads();
    const { pad, padInfos, baseline, profile, rawAxes, rawButtons } = readActivePadSnapshot(pads);

    if (!pad) {
      // Clear edge states when disconnected
      for (const k of Object.keys(prevButtons)) {
        prevButtons[k] = false;
      }
      lastState = {
        connected: false,
        activePad: null,
        pads: [],
        name: '',
        id: '',
        mapping: '',
        glyphFamily: 'generic',
        throttle: 0,
        brake: 0,
        steer: 0,
        boost: false,
        manualAero: false,
        lookX: 0,
        lookY: 0,
        lookBack: false,
        active: false,
        rawAxes: [],
        rawButtons: [],
      };
      return {
        connected: false,
        name: '',
        id: '',
        mapping: '',
        glyphFamily: 'generic',
        throttle: 0,
        brake: 0,
        steer: 0,
        boost: false,
        manualAero: false,
        lookX: 0,
        lookY: 0,
        lookBack: false,
        active: false,
      };
    }

    const glyphFamily = detectControllerGlyphFamily(pad);

    // If binding capture is active, consume inputs without triggering gameplay callbacks
    if (capturingAction) {
      processCapture(pad);
      lastState = {
        connected: true,
        activePad: pad,
        pads: padInfos,
        name: cleanPadName(pad),
        id: String(pad.id || ''),
        mapping: String(pad.mapping || ''),
        glyphFamily,
        throttle: 0,
        brake: 0,
        steer: 0,
        boost: false,
        manualAero: false,
        lookX: 0,
        lookY: 0,
        lookBack: false,
        active: false,
        rawAxes,
        rawButtons,
      };
      return {
        connected: true,
        name: lastState.name,
        id: lastState.id,
        mapping: lastState.mapping,
        glyphFamily,
        throttle: 0,
        brake: 0,
        steer: 0,
        boost: false,
        manualAero: false,
        lookX: 0,
        lookY: 0,
        lookBack: false,
        active: false,
      };
    }

    const { throttle, brake, steer, boost, manualAero, lookX, lookY, lookBack } = computePadControls(pad, profile, baseline);

    // Edge-triggered button callbacks
    const edges = {
      pitAction: customMapping.boost ? boost : readDigitalAction(pad, profile, 'pitAction'),
      box: readDigitalAction(pad, profile, 'box'),
      limiter: readDigitalAction(pad, profile, 'limiter'),
      camera: readDigitalAction(pad, profile, 'camera'),
      radio: readDigitalAction(pad, profile, 'radio'),
      aeroMode: readDigitalAction(pad, profile, 'aeroMode'),
      pause: readDigitalAction(pad, profile, 'pause'),
      resetCar: readDigitalAction(pad, profile, 'resetCar'),
      gapMode: readDigitalAction(pad, profile, 'gapMode'),
      tyreSoft: readDigitalAction(pad, profile, 'tyreSoft'),
      tyreMedium: readDigitalAction(pad, profile, 'tyreMedium'),
      tyreHard: readDigitalAction(pad, profile, 'tyreHard'),
      nextTyre: customMapping.nextTyre ? readDigitalAction(pad, profile, 'nextTyre') : false,
    };

    if (edges.camera && !prevButtons.camera) callbacks.onCameraCycle?.();
    if (edges.box && !prevButtons.box) callbacks.onPitRequestToggle?.();
    if (edges.limiter && !prevButtons.limiter) callbacks.onPitLimiterToggle?.();
    if (edges.pitAction && !prevButtons.pitAction) callbacks.onPitAction?.();
    if (edges.radio && !prevButtons.radio) callbacks.onManualRadio?.();
    if (edges.pause && !prevButtons.pause) callbacks.onPauseToggle?.();
    if (edges.aeroMode && !prevButtons.aeroMode) callbacks.onAeroModeToggle?.();
    if (edges.resetCar && !prevButtons.resetCar) callbacks.onReset?.();
    if (edges.gapMode && !prevButtons.gapMode) callbacks.onGapModeToggle?.();
    if (edges.tyreSoft && !prevButtons.tyreSoft) callbacks.onCompoundSelect?.('soft');
    if (edges.tyreMedium && !prevButtons.tyreMedium) callbacks.onCompoundSelect?.('medium');
    if (edges.tyreHard && !prevButtons.tyreHard) callbacks.onCompoundSelect?.('hard');
    if (edges.nextTyre && !prevButtons.nextTyre) callbacks.onCompoundCycle?.();

    Object.assign(prevButtons, edges);

    const active =
      throttle > 0.01 ||
      brake > 0.01 ||
      Math.abs(steer) > 0.01 ||
      Math.abs(lookX) > 0.01 ||
      Math.abs(lookY) > 0.01 ||
      lookBack ||
      boost ||
      manualAero ||
      Object.values(edges).some(Boolean);

    lastState = {
      connected: true,
      activePad: pad,
      pads: padInfos,
      name: cleanPadName(pad),
      id: String(pad.id || ''),
      mapping: String(pad.mapping || ''),
      glyphFamily,
      throttle,
      brake,
      steer,
      boost,
      manualAero,
      lookX,
      lookY,
      lookBack,
      active,
      rawAxes,
      rawButtons,
    };

    return {
      connected: true,
      name: lastState.name,
      id: lastState.id,
      mapping: lastState.mapping,
      glyphFamily,
      throttle,
      brake,
      steer,
      boost,
      manualAero,
      lookX,
      lookY,
      lookBack,
      active,
    };
  }

  function getDiagnostics() {
    if (typeof window !== 'undefined') {
      return pollDiagnosticsOnly();
    }
    return {
      connected: lastState.connected,
      pads: lastState.pads.map((p) => ({ ...p })),
      glyphFamily: lastState.glyphFamily,
      throttlePct: Math.round(lastState.throttle * 100),
      brakePct: Math.round(lastState.brake * 100),
      steer: Number(lastState.steer.toFixed(3)),
      lookX: Number(lastState.lookX.toFixed(3)),
      lookY: Number(lastState.lookY.toFixed(3)),
      lookBack: lastState.lookBack,
      rawAxes: lastState.rawAxes.slice(),
      rawButtons: lastState.rawButtons.slice(),
      capturingAction,
      customMapping: { ...customMapping },
    };
  }

  function playRumble(weak = 0.3, strong = 0.3, durationMs = 80) {
    if (rumbleStrength <= 0) return false;
    const pad = lastState.activePad;
    const actuator = pad?.vibrationActuator;
    if (!actuator || typeof actuator.playEffect !== 'function') return false;
    const weakMagnitude = clamp(weak * rumbleStrength, 0, 1);
    const strongMagnitude = clamp(strong * rumbleStrength, 0, 1);
    const duration = Math.max(16, Math.min(2000, Math.round(durationMs)));
    try {
      const result = actuator.playEffect('dual-rumble', {
        startDelay: 0,
        duration,
        weakMagnitude,
        strongMagnitude,
      });
      if (result && typeof result.catch === 'function') {
        result.catch(() => {});
      }
      return true;
    } catch {
      return false;
    }
  }

  function resetCustomMapping() {
    customMapping = clearCustomGamepadMapping();
    return customMapping;
  }

  function dispose() {
    cancelBindingCapture();
    if (hasWindowEvents && typeof window.removeEventListener === 'function') {
      window.removeEventListener('gamepadconnected', handleGamepadConnected);
      window.removeEventListener('gamepaddisconnected', handleGamepadDisconnected);
    }
  }

  return {
    poll,
    pollMenuInput,
    pollDiagnosticsOnly,
    getDiagnostics,
    startBindingCapture,
    cancelBindingCapture,
    setOptions,
    playRumble,
    resetCustomMapping,
    dispose,
  };
}
