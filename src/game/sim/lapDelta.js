// Pure, Node-safe live lap-delta tracker with 100-bin monotonic trace persistence.

export const LAP_DELTA_STORAGE_KEY = 'boxbox_best_lap_trace_v1';
export const LAP_DELTA_BINS = 100;

function clamp01(value) {
  return Math.max(0, Math.min(1, value));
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

function isValidTrace(trace) {
  if (!Array.isArray(trace) || trace.length !== LAP_DELTA_BINS) return false;
  for (let i = 0; i < LAP_DELTA_BINS; i += 1) {
    if (!Number.isFinite(trace[i]) || trace[i] < 0) return false;
  }
  return true;
}

function getNamespacedKey(trackId = 'silverstone', physicsMode = 'arcade') {
  const safeTrack = trackId || 'silverstone';
  const safeMode = physicsMode || 'arcade';
  return `${LAP_DELTA_STORAGE_KEY}:${safeTrack}:${safeMode}`;
}

function isLegacyDefaultPair(trackId, physicsMode) {
  return (trackId || 'silverstone') === 'silverstone' && (physicsMode || 'arcade') === 'arcade';
}

function loadPersistedBest(trackId = 'silverstone', physicsMode = 'arcade') {
  const storage = getSafeStorage();
  if (!storage) return { bestLapTime: null, bestTrace: null };
  try {
    let raw = storage.getItem(getNamespacedKey(trackId, physicsMode));
    if (!raw && isLegacyDefaultPair(trackId, physicsMode)) {
      raw = storage.getItem(LAP_DELTA_STORAGE_KEY);
    }
    if (!raw) return { bestLapTime: null, bestTrace: null };
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      Number.isFinite(parsed.bestLapTime) &&
      parsed.bestLapTime > 0 &&
      isValidTrace(parsed.bestTrace)
    ) {
      return {
        bestLapTime: parsed.bestLapTime,
        bestTrace: parsed.bestTrace.slice(),
      };
    }
  } catch {
    // Ignore malformed persisted data.
  }
  return { bestLapTime: null, bestTrace: null };
}

function savePersistedBest(bestLapTime, bestTrace, trackId = 'silverstone', physicsMode = 'arcade') {
  const storage = getSafeStorage();
  if (!storage) return;
  const serialized = JSON.stringify({
    version: 1,
    bestLapTime: Math.round(bestLapTime * 1000) / 1000,
    bestTrace,
  });
  try {
    storage.setItem(getNamespacedKey(trackId, physicsMode), serialized);
    if (isLegacyDefaultPair(trackId, physicsMode)) {
      storage.setItem(LAP_DELTA_STORAGE_KEY, serialized);
    }
  } catch {
    // Ignore quota or storage errors.
  }
}

export function clearAllLapDeltaTraces() {
  const storage = getSafeStorage();
  if (!storage) return 0;
  const prefix = `${LAP_DELTA_STORAGE_KEY}:`;
  const keysToRemove = [];
  try {
    if (typeof storage.key === 'function' && Number.isFinite(storage.length)) {
      for (let i = 0; i < storage.length; i += 1) {
        const key = storage.key(i);
        if (typeof key === 'string' && (key === LAP_DELTA_STORAGE_KEY || key.startsWith(prefix))) {
          keysToRemove.push(key);
        }
      }
    } else {
      const keys = Object.keys(storage);
      for (let i = 0; i < keys.length; i += 1) {
        if (keys[i] === LAP_DELTA_STORAGE_KEY || keys[i].startsWith(prefix)) {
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

function createEmptyCurrentTrace() {
  return new Array(LAP_DELTA_BINS).fill(null);
}

export function createLapDeltaTracker({
  trackId = 'silverstone',
  physicsMode = 'arcade',
  loadPersisted = true,
} = {}) {
  const safeTrack = trackId || 'silverstone';
  const safeMode = physicsMode || 'arcade';
  const persisted = loadPersisted
    ? loadPersistedBest(safeTrack, safeMode)
    : { bestLapTime: null, bestTrace: null };

  return {
    trackId: safeTrack,
    physicsMode: safeMode,
    bestLapTime: persisted.bestLapTime,
    bestTrace: persisted.bestTrace,
    currentTrace: createEmptyCurrentTrace(),
    lastBin: -1,
    lastTime: 0,
  };
}

export function resetCurrentLapTrace(tracker) {
  if (!tracker) return tracker;
  tracker.currentTrace = createEmptyCurrentTrace();
  tracker.lastBin = -1;
  tracker.lastTime = 0;
  return tracker;
}

export function recordLapSample(tracker, progress, lapTime) {
  if (!tracker || !Number.isFinite(progress) || !Number.isFinite(lapTime) || lapTime < 0) {
    return;
  }
  if (!Array.isArray(tracker.currentTrace) || tracker.currentTrace.length !== LAP_DELTA_BINS) {
    resetCurrentLapTrace(tracker);
  }

  const p = clamp01(progress);
  const bin = Math.min(LAP_DELTA_BINS - 1, Math.max(0, Math.floor(p * LAP_DELTA_BINS)));

  // Enforce monotonic progression; ignore backward bin regressions.
  if (bin < tracker.lastBin) return;

  const t = Math.max(tracker.lastTime, lapTime);

  if (tracker.currentTrace[bin] === null) {
    // Linearly backfill skipped bins between lastBin and bin.
    if (tracker.lastBin < 0) {
      if (bin > 0) {
        for (let i = 0; i < bin; i += 1) {
          tracker.currentTrace[i] = (t * i) / bin;
        }
      }
    } else if (bin > tracker.lastBin + 1) {
      const span = bin - tracker.lastBin;
      const startT = tracker.lastTime;
      for (let i = tracker.lastBin + 1; i < bin; i += 1) {
        const u = (i - tracker.lastBin) / span;
        tracker.currentTrace[i] = startT + (t - startT) * u;
      }
    }
    tracker.currentTrace[bin] = t;
    tracker.lastBin = bin;
    tracker.lastTime = t;
  }
}

export function commitCompletedLap(tracker, lapTime, isValid = true) {
  if (!tracker) return false;

  const isNewBest =
    Boolean(isValid) &&
    Number.isFinite(lapTime) &&
    lapTime > 0 &&
    (tracker.bestLapTime === null || lapTime < tracker.bestLapTime);

  if (isNewBest) {
    const raw = Array.isArray(tracker.currentTrace) && tracker.currentTrace.length === LAP_DELTA_BINS
      ? tracker.currentTrace
      : createEmptyCurrentTrace();
    const finalized = new Array(LAP_DELTA_BINS);

    // Find first and last populated bins for smooth backfill.
    let firstIdx = -1;
    let lastIdx = -1;
    for (let i = 0; i < LAP_DELTA_BINS; i += 1) {
      if (Number.isFinite(raw[i])) {
        if (firstIdx < 0) firstIdx = i;
        lastIdx = i;
      }
    }

    if (firstIdx < 0) {
      // No samples recorded: fall back to a uniform linear pace trace.
      for (let i = 0; i < LAP_DELTA_BINS; i += 1) {
        finalized[i] = (lapTime * i) / LAP_DELTA_BINS;
      }
    } else {
      const firstVal = Math.max(0, Math.min(lapTime, raw[firstIdx]));
      for (let i = 0; i < firstIdx; i += 1) {
        finalized[i] = (firstVal * i) / firstIdx;
      }
      let prevIdx = firstIdx;
      let prevVal = firstVal;
      finalized[firstIdx] = firstVal;
      for (let i = firstIdx + 1; i <= lastIdx; i += 1) {
        if (Number.isFinite(raw[i])) {
          const val = Math.max(prevVal, Math.min(lapTime, raw[i]));
          if (i > prevIdx + 1) {
            const span = i - prevIdx;
            for (let j = prevIdx + 1; j < i; j += 1) {
              const u = (j - prevIdx) / span;
              finalized[j] = prevVal + (val - prevVal) * u;
            }
          }
          finalized[i] = val;
          prevIdx = i;
          prevVal = val;
        }
      }
      const tailSpan = LAP_DELTA_BINS - lastIdx;
      for (let i = lastIdx + 1; i < LAP_DELTA_BINS; i += 1) {
        const u = (i - lastIdx) / tailSpan;
        finalized[i] = prevVal + (lapTime - prevVal) * u;
      }
    }

    // Round to milliseconds for compact persistence and strict monotonicity.
    let runningMax = 0;
    for (let i = 0; i < LAP_DELTA_BINS; i += 1) {
      const rounded = Math.round(finalized[i] * 1000) / 1000;
      runningMax = Math.max(runningMax, Math.min(lapTime, rounded));
      finalized[i] = runningMax;
    }

    tracker.bestLapTime = lapTime;
    tracker.bestTrace = finalized;
    savePersistedBest(
      tracker.bestLapTime,
      tracker.bestTrace,
      tracker.trackId || 'silverstone',
      tracker.physicsMode || 'arcade',
    );
    resetCurrentLapTrace(tracker);
    return true;
  }

  resetCurrentLapTrace(tracker);
  return false;
}

export function getLiveDeltaSeconds(tracker, progress, lapTime) {
  if (
    !tracker ||
    !Array.isArray(tracker.bestTrace) ||
    tracker.bestTrace.length !== LAP_DELTA_BINS ||
    !Number.isFinite(tracker.bestLapTime) ||
    !Number.isFinite(progress) ||
    !Number.isFinite(lapTime)
  ) {
    return null;
  }

  const f = clamp01(progress) * LAP_DELTA_BINS;
  const i0 = Math.floor(f);
  const i1 = Math.min(LAP_DELTA_BINS, i0 + 1);
  const t = f - i0;

  const v0 = i0 >= LAP_DELTA_BINS ? tracker.bestLapTime : tracker.bestTrace[i0];
  const v1 = i1 >= LAP_DELTA_BINS ? tracker.bestLapTime : tracker.bestTrace[i1];
  if (!Number.isFinite(v0) || !Number.isFinite(v1)) return null;

  const bestAtProgress = v0 + (v1 - v0) * t;
  return lapTime - bestAtProgress;
}
