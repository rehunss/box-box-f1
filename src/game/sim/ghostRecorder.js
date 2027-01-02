// Pure, Node-safe 10 Hz quantized ghost keyframe recorder, localStorage persistence,
// and zero-allocation pose interpolation for Time Trial mode.

export const GHOST_STORAGE_PREFIX = 'boxbox_ghost_v1:';
export const GHOST_SAMPLE_HZ = 10;
export const GHOST_SAMPLE_DT = 0.1;

const MAX_GHOST_LAP_TIME = 360;
const MAX_GHOST_FRAMES = 3600;
const MIN_VALID_GHOST_LAP_TIME = 10;
const GHOST_SAMPLE_EPS = 1e-6;

function clamp01(value) {
  return Math.max(0, Math.min(1, value));
}

function wrapAngle(angle) {
  let a = Number.isFinite(angle) ? angle : 0;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function getSafeStorage() {
  try {
    if (typeof window !== 'undefined' && window.localStorage) return window.localStorage;
    if (typeof globalThis !== 'undefined' && globalThis.localStorage) return globalThis.localStorage;
  } catch {
    // Ignore storage access errors in restricted/private contexts.
  }
  return null;
}

function isValidGhostFrame(frame) {
  if (!Array.isArray(frame) || frame.length < 6) return false;
  for (let i = 0; i < 6; i += 1) {
    if (!Number.isFinite(frame[i])) return false;
  }
  return true;
}

function isValidGhostPayload(payload) {
  if (!payload || typeof payload !== 'object') return false;
  if (payload.version !== 1) return false;
  if (!Number.isFinite(payload.lapTime) || payload.lapTime <= 0) return false;
  if (!Array.isArray(payload.frames) || payload.frames.length < 2) return false;
  for (let i = 0; i < payload.frames.length; i += 1) {
    if (!isValidGhostFrame(payload.frames[i])) return false;
  }
  return true;
}

export function getGhostStorageKey(trackId = 'silverstone', physicsMode = 'arcade') {
  const safeTrack = trackId || 'silverstone';
  const safeMode = physicsMode || 'arcade';
  return `${GHOST_STORAGE_PREFIX}${safeTrack}:${safeMode}`;
}

export function createGhostRecorder() {
  return {
    frames: [],
    lastT: -1,
  };
}

export function resetGhostRecorder(recorder) {
  if (!recorder) return recorder;
  if (Array.isArray(recorder.frames)) {
    recorder.frames.length = 0;
  } else {
    recorder.frames = [];
  }
  recorder.lastT = -1;
  return recorder;
}

export function recordGhostSample(recorder, carState, lapTime) {
  if (!recorder || !carState) return;
  if (!Number.isFinite(lapTime) || lapTime < 0 || lapTime > MAX_GHOST_LAP_TIME) return;
  if (!Array.isArray(recorder.frames)) recorder.frames = [];
  if (recorder.frames.length >= MAX_GHOST_FRAMES) return;

  if (recorder.lastT >= 0 && lapTime - recorder.lastT < GHOST_SAMPLE_DT - GHOST_SAMPLE_EPS) {
    return;
  }

  const x = carState.x;
  const z = carState.z;
  const heading = carState.heading;
  if (!Number.isFinite(x) || !Number.isFinite(z) || !Number.isFinite(heading)) return;

  const steerAngle = Number.isFinite(carState.steerAngle) ? carState.steerAngle : 0;
  const activeAero = Number.isFinite(carState.activeAero) ? carState.activeAero : 0;

  recorder.frames.push([
    Math.round(lapTime * 1000),
    Math.round(x * 100),
    Math.round(z * 100),
    Math.round(heading * 1000),
    Math.round(steerAngle * 100),
    Math.round(activeAero * 100),
  ]);
  recorder.lastT = lapTime;
}

export function loadBestGhost(trackId = 'silverstone', physicsMode = 'arcade') {
  const storage = getSafeStorage();
  if (!storage) return null;
  try {
    const raw = storage.getItem(getGhostStorageKey(trackId, physicsMode));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!isValidGhostPayload(parsed)) return null;
    return {
      version: 1,
      trackId: parsed.trackId || trackId || 'silverstone',
      physicsMode: parsed.physicsMode || physicsMode || 'arcade',
      lapTime: parsed.lapTime,
      teamId: parsed.teamId || 'ferrari',
      compound: parsed.compound || 'soft',
      driverName: parsed.driverName || 'Driver',
      frames: parsed.frames,
    };
  } catch {
    // Ignore malformed persisted data.
  }
  return null;
}

export function saveBestGhost(ghost) {
  if (!ghost || !isValidGhostPayload({ version: 1, ...ghost })) return false;
  const storage = getSafeStorage();
  if (!storage) return false;
  const trackId = ghost.trackId || 'silverstone';
  const physicsMode = ghost.physicsMode || 'arcade';
  const payload = {
    version: 1,
    trackId,
    physicsMode,
    lapTime: Math.round(ghost.lapTime * 1000) / 1000,
    teamId: ghost.teamId || 'ferrari',
    compound: ghost.compound || 'soft',
    driverName: ghost.driverName || 'Driver',
    frames: ghost.frames,
  };
  try {
    storage.setItem(getGhostStorageKey(trackId, physicsMode), JSON.stringify(payload));
    return true;
  } catch {
    // Ignore quota or storage errors.
  }
  return false;
}

export function commitGhostLap(
  recorder,
  {
    lapTime,
    isValid = true,
    trackId = 'silverstone',
    physicsMode = 'arcade',
    teamId = 'ferrari',
    compound = 'soft',
    driverName = 'Driver',
  } = {},
) {
  const existing = loadBestGhost(trackId, physicsMode);
  const frameCount = Array.isArray(recorder?.frames) ? recorder.frames.length : 0;

  if (
    Boolean(isValid) &&
    Number.isFinite(lapTime) &&
    lapTime > MIN_VALID_GHOST_LAP_TIME &&
    frameCount >= 2 &&
    (!existing || lapTime < existing.lapTime)
  ) {
    const newGhost = {
      version: 1,
      trackId,
      physicsMode,
      lapTime: Math.round(lapTime * 1000) / 1000,
      teamId,
      compound,
      driverName,
      frames: recorder.frames.slice(),
    };
    saveBestGhost(newGhost);
    resetGhostRecorder(recorder);
    return {
      saved: true,
      beatenPrevious: Boolean(existing),
      ghost: newGhost,
    };
  }

  resetGhostRecorder(recorder);
  return {
    saved: false,
    beatenPrevious: false,
    ghost: existing,
  };
}

export function clearAllGhosts() {
  const storage = getSafeStorage();
  if (!storage) return 0;
  const keysToRemove = [];
  try {
    if (typeof storage.key === 'function' && Number.isFinite(storage.length)) {
      for (let i = 0; i < storage.length; i += 1) {
        const key = storage.key(i);
        if (typeof key === 'string' && key.startsWith(GHOST_STORAGE_PREFIX)) {
          keysToRemove.push(key);
        }
      }
    } else {
      const keys = Object.keys(storage);
      for (let i = 0; i < keys.length; i += 1) {
        if (keys[i].startsWith(GHOST_STORAGE_PREFIX)) {
          keysToRemove.push(keys[i]);
        }
      }
    }
    for (let i = 0; i < keysToRemove.length; i += 1) {
      storage.removeItem(keysToRemove[i]);
    }
  } catch {
    // Ignore storage errors.
  }
  return keysToRemove.length;
}

export function sampleGhostPoseAtTime(ghost, lapTime, outPose = {}) {
  if (!ghost?.frames?.length || !Number.isFinite(lapTime) || lapTime < 0) {
    return false;
  }
  if (Number.isFinite(ghost.lapTime) && lapTime > ghost.lapTime + 0.5) {
    return false;
  }

  const frames = ghost.frames;
  const n = frames.length;
  const tMs = lapTime * 1000;

  let i0 = 0;
  let i1 = 0;
  if (n === 1 || tMs <= frames[0][0]) {
    i0 = 0;
    i1 = 0;
  } else if (tMs >= frames[n - 1][0]) {
    i0 = n - 1;
    i1 = n - 1;
  } else {
    let lo = 0;
    let hi = n - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (frames[mid][0] <= tMs) {
        lo = mid;
      } else {
        hi = mid;
      }
    }
    i0 = lo;
    i1 = hi;
  }

  const f0 = frames[i0];
  const f1 = frames[i1];
  const dtMs = f1[0] - f0[0];
  const alpha = dtMs > 0 ? clamp01((tMs - f0[0]) / dtMs) : 0;

  const x0 = f0[1] / 100;
  const x1 = f1[1] / 100;
  const z0 = f0[2] / 100;
  const z1 = f1[2] / 100;
  const h0 = f0[3] / 1000;
  const h1 = f1[3] / 1000;
  const st0 = (f0[4] || 0) / 100;
  const st1 = (f1[4] || 0) / 100;
  const ae0 = (f0[5] || 0) / 100;
  const ae1 = (f1[5] || 0) / 100;

  let speed = 0;
  if (dtMs > 0) {
    speed = Math.hypot(x1 - x0, z1 - z0) / (dtMs / 1000);
  } else if (n >= 2) {
    const s0 = i0 === 0 ? frames[0] : frames[n - 2];
    const s1 = i0 === 0 ? frames[1] : frames[n - 1];
    const segDtMs = s1[0] - s0[0];
    if (segDtMs > 0) {
      speed = Math.hypot((s1[1] - s0[1]) / 100, (s1[2] - s0[2]) / 100) / (segDtMs / 1000);
    }
  }

  outPose.x = x0 + (x1 - x0) * alpha;
  outPose.y = 0;
  outPose.z = z0 + (z1 - z0) * alpha;
  outPose.heading = wrapAngle(h0 + wrapAngle(h1 - h0) * alpha);
  outPose.steerAngle = st0 + (st1 - st0) * alpha;
  outPose.activeAero = ae0 + (ae1 - ae0) * alpha;
  outPose.speed = speed;
  outPose.visible = true;
  return true;
}
