// Sony DualSense / DualSense Edge WebHID Adaptive Triggers + Lightbar Controller.
// 100% Node-safe with zero external dependencies.

export const DUALSENSE_FILTERS = Object.freeze([
  Object.freeze({ vendorId: 0x054c, productId: 0x0ce6 }), // DualSense
  Object.freeze({ vendorId: 0x054c, productId: 0x0df2 }), // DualSense Edge
]);

export const DUALSENSE_TRIGGER_MODES = Object.freeze({
  OFF: 0x00,
  CONTINUOUS: 0x01,
  SECTION: 0x02,
  VIBRATION: 0x06,
});

function clampByte(value) {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(255, Math.round(value)));
}

function clamp01(value) {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

function parseHexColor(hex) {
  if (typeof hex !== 'string') return [220, 0, 0];
  const cleaned = hex.trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]{6}$/.test(cleaned)) return [220, 0, 0];
  return [
    parseInt(cleaned.slice(0, 2), 16),
    parseInt(cleaned.slice(2, 4), 16),
    parseInt(cleaned.slice(4, 6), 16),
  ];
}

export function isWebHidSupported() {
  return (
    typeof navigator !== 'undefined' &&
    Boolean(navigator.hid) &&
    typeof navigator.hid.requestDevice === 'function'
  );
}

/**
 * Builds the 63-byte DualSense USB Output Report 0x02 payload (sent via device.sendReport(0x02, payload)).
 * Payload index 0 corresponds to report byte 1:
 *  - payload[0] = Flag0 (0x0F: vibration + R2 + L2 effect enables)
 *  - payload[1] = Flag1 (0x04 | 0x40: lightbar control)
 *  - payload[2] = rumbleRight (high-freq / weak motor)
 *  - payload[3] = rumbleLeft (low-freq / strong motor)
 *  - payload[10..20] (report bytes 11..21) = R2 trigger effect mode + params
 *  - payload[21..31] (report bytes 22..32) = L2 trigger effect mode + params
 *  - payload[44..46] (report bytes 45..47) = RGB lightbar
 */
export function buildDualSenseReport0x02({
  r2Mode = 0x00,
  r2Params = [],
  l2Mode = 0x00,
  l2Params = [],
  rumbleRight = 0,
  rumbleLeft = 0,
  ledR = 0,
  ledG = 0,
  ledB = 0,
} = {}) {
  const payload = new Uint8Array(63);

  // Valid flags
  payload[0] = 0x0f; // Enable compatible vibration + haptics select + R2 + L2 effects
  payload[1] = 0x04 | 0x40; // Lightbar control enable + lightbar setup

  // Dual rumble motors
  payload[2] = clampByte(rumbleRight);
  payload[3] = clampByte(rumbleLeft);

  // R2 adaptive trigger block: payload indices 10..20 (report bytes 11..21)
  payload[10] = clampByte(r2Mode);
  if (Array.isArray(r2Params) || ArrayBuffer.isView(r2Params)) {
    const count = Math.min(10, r2Params.length);
    for (let i = 0; i < count; i += 1) {
      payload[11 + i] = clampByte(r2Params[i]);
    }
  }

  // L2 adaptive trigger block: payload indices 21..31 (report bytes 22..32)
  payload[21] = clampByte(l2Mode);
  if (Array.isArray(l2Params) || ArrayBuffer.isView(l2Params)) {
    const count = Math.min(10, l2Params.length);
    for (let i = 0; i < count; i += 1) {
      payload[22 + i] = clampByte(l2Params[i]);
    }
  }

  // RGB lightbar: payload indices 44..46
  payload[44] = clampByte(ledR);
  payload[45] = clampByte(ledG);
  payload[46] = clampByte(ledB);

  return payload;
}

export function createDualSenseController() {
  let device = null;
  let error = null;
  let lastSendMs = 0;
  let triggersActive = false;

  const supported = isWebHidSupported();

  function getStatus() {
    return {
      supported: isWebHidSupported(),
      connected: Boolean(device && device.opened),
      deviceName: device?.productName || (device ? 'DualSense Wireless Controller' : ''),
      error,
    };
  }

  function handleDisconnect(event) {
    if (event?.device === device) {
      device = null;
      triggersActive = false;
    }
  }

  async function sendPayload(payload) {
    if (!device || !device.opened) return false;
    try {
      await device.sendReport(0x02, payload);
      return true;
    } catch (err) {
      error = err?.message || 'DualSense HID send failed';
      return false;
    }
  }

  async function resetTriggers() {
    triggersActive = false;
    if (!device || !device.opened) return false;
    const payload = buildDualSenseReport0x02({
      r2Mode: DUALSENSE_TRIGGER_MODES.OFF,
      r2Params: [],
      l2Mode: DUALSENSE_TRIGGER_MODES.OFF,
      l2Params: [],
      rumbleRight: 0,
      rumbleLeft: 0,
      ledR: 25,
      ledG: 90,
      ledB: 255,
    });
    return sendPayload(payload);
  }

  async function connect() {
    error = null;
    if (!isWebHidSupported()) {
      error = 'WebHID is not supported in this browser (use Chrome or Edge over HTTPS/localhost).';
      return { ok: false, status: getStatus() };
    }
    try {
      const devices = await navigator.hid.requestDevice({ filters: DUALSENSE_FILTERS });
      if (!devices || devices.length === 0) {
        error = 'No DualSense controller selected.';
        return { ok: false, status: getStatus() };
      }
      const selected = devices[0];
      if (!selected.opened) {
        await selected.open();
      }
      device = selected;
      if (typeof navigator.hid.addEventListener === 'function') {
        navigator.hid.removeEventListener('disconnect', handleDisconnect);
        navigator.hid.addEventListener('disconnect', handleDisconnect);
      }
      await resetTriggers();
      return { ok: true, status: getStatus() };
    } catch (err) {
      error = err?.message || 'Failed to connect DualSense controller.';
      return { ok: false, status: getStatus() };
    }
  }

  async function disconnect() {
    error = null;
    if (device) {
      try {
        await resetTriggers();
      } catch {
        // Ignore reset failure on disconnect.
      }
      try {
        if (device.opened) await device.close();
      } catch {
        // Ignore close failure.
      }
      if (typeof navigator !== 'undefined' && navigator.hid?.removeEventListener) {
        navigator.hid.removeEventListener('disconnect', handleDisconnect);
      }
    }
    device = null;
    triggersActive = false;
    return getStatus();
  }

  function updateTelemetry({
    speedKmh = 0,
    throttle = 0,
    brake = 0,
    surface = 'asphalt',
    slipAngle = 0,
    wheelspin = 0,
    flagSignal = 'green',
    teamColorHex = '#dc0000',
    enabled = true,
    strength = 0.8,
  } = {}) {
    if (!device || !device.opened) return false;

    const scale = clamp01(strength);
    if (!enabled || scale <= 0) {
      if (triggersActive) {
        resetTriggers();
      }
      return false;
    }

    // Throttle output reports to ~20 Hz (50ms) to avoid saturating USB HID
    const now = typeof performance !== 'undefined' && typeof performance.now === 'function'
      ? performance.now()
      : Date.now();
    if (now - lastSendMs < 50) return false;
    lastSendMs = now;

    const speed = Math.max(0, Number.isFinite(speedKmh) ? speedKmh : 0);
    const speedNorm = clamp01(speed / 320);
    const thr = clamp01(throttle);
    const brk = clamp01(brake);
    const slip = Math.abs(Number.isFinite(slipAngle) ? slipAngle : 0);
    const spin = clamp01(wheelspin);

    // R2 (Throttle): progressive pedal weight + wheelspin/gravel/kerb vibration
    let r2Mode = DUALSENSE_TRIGGER_MODES.CONTINUOUS;
    let r2Params = [0x14, Math.round((45 + speedNorm * 95) * scale)];
    let rumbleRight = 0;
    let rumbleLeft = 0;

    if (surface === 'gravel' && speed > 10) {
      r2Mode = DUALSENSE_TRIGGER_MODES.VIBRATION;
      r2Params = [0x10, Math.round((70 + speedNorm * 140) * scale), Math.round(18 + speedNorm * 26)];
      rumbleLeft = Math.round((80 + speedNorm * 130) * scale);
      rumbleRight = Math.round((60 + speedNorm * 90) * scale);
    } else if (surface === 'kerb' && speed > 12) {
      r2Mode = DUALSENSE_TRIGGER_MODES.VIBRATION;
      r2Params = [0x12, Math.round((60 + speedNorm * 120) * scale), Math.round(14 + speedNorm * 18)];
      rumbleLeft = Math.round((50 + speedNorm * 80) * scale);
      rumbleRight = Math.round((45 + speedNorm * 70) * scale);
    } else if (spin > 0.25 && thr > 0.25) {
      r2Mode = DUALSENSE_TRIGGER_MODES.VIBRATION;
      r2Params = [0x12, Math.round((55 + spin * 155) * scale), Math.round(20 + spin * 38)];
      rumbleRight = Math.round((40 + spin * 120) * scale);
    }

    // L2 (Brake): hydraulic resistance scaling with speed + lockup pulse
    let l2Mode = DUALSENSE_TRIGGER_MODES.CONTINUOUS;
    let l2Params = [0x18, Math.round((50 + speedNorm * 175) * scale)];
    if (brk > 0.68 && slip > 0.26 && speed > 55) {
      l2Mode = DUALSENSE_TRIGGER_MODES.VIBRATION;
      l2Params = [0x14, Math.round((130 + speedNorm * 115) * scale), 30];
      rumbleLeft = Math.max(rumbleLeft, Math.round((95 + speedNorm * 110) * scale));
    }

    // RGB Lightbar: FIA flag overrides team livery color
    let [ledR, ledG, ledB] = parseHexColor(teamColorHex);
    const flag = String(flagSignal || 'green').toLowerCase();
    if (flag.includes('red')) {
      [ledR, ledG, ledB] = [255, 16, 16];
    } else if (flag.includes('yellow') || flag.includes('sc') || flag.includes('vsc')) {
      [ledR, ledG, ledB] = [255, 196, 0];
    } else if (flag.includes('blue')) {
      [ledR, ledG, ledB] = [20, 110, 255];
    } else if (flag.includes('checkered') || flag.includes('chequered') || flag.includes('white')) {
      [ledR, ledG, ledB] = [255, 255, 255];
    }

    triggersActive = true;
    const payload = buildDualSenseReport0x02({
      r2Mode,
      r2Params,
      l2Mode,
      l2Params,
      rumbleRight,
      rumbleLeft,
      ledR,
      ledG,
      ledB,
    });
    sendPayload(payload);
    return true;
  }

  return {
    connect,
    disconnect,
    getStatus,
    updateTelemetry,
    resetTriggers,
  };
}
