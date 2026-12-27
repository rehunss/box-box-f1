import { DEFAULT_SETTINGS, normalizeSettings } from './settings.js';

export const RECORDS_STORAGE_KEY = 'boxbox_silverstone_records_v1';
export const PREFS_STORAGE_KEY = 'boxbox_silverstone_prefs_v1';
export const SETTINGS_STORAGE_KEY = 'boxbox_silverstone_settings_v2';

const DEFAULT_RECORDS = {
  bestLapTime: null,
  fastestPitStop: null,
  bestFinish: null,
  racesCompleted: 0,
  racesWon: 0,
  lastTeamId: 'ferrari',
};

const DEFAULT_PREFS = {
  volume: 0.55,
  muted: false,
  graphicsDetail: 'preview',
  teamId: 'ferrari',
  driverSlot: 1,
  difficulty: 'pro',
  gridPosition: 11,
  startingCompound: 'soft',
};

function getSafeStorage() {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
    if (typeof globalThis !== 'undefined' && globalThis.localStorage) {
      return globalThis.localStorage;
    }
  } catch {
    // Ignore storage access errors in restricted/headless contexts
  }
  return null;
}

export function loadRecords() {
  const storage = getSafeStorage();
  if (!storage) return { ...DEFAULT_RECORDS };
  try {
    const raw = storage.getItem(RECORDS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_RECORDS };
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_RECORDS,
      ...(parsed && typeof parsed === 'object' ? parsed : {}),
    };
  } catch {
    return { ...DEFAULT_RECORDS };
  }
}

export function saveRaceResult({
  bestLapTime = null,
  fastestPitStop = null,
  finishPosition = null,
  teamId = 'ferrari',
  driverSlot = 1,
  difficulty = 'pro',
} = {}) {
  const current = loadRecords();
  const next = {
    ...current,
    racesCompleted: (current.racesCompleted || 0) + 1,
    racesWon: (current.racesWon || 0) + (finishPosition === 1 ? 1 : 0),
    lastTeamId: teamId || current.lastTeamId,
    lastDriverSlot: driverSlot === 2 ? 2 : 1,
    lastDifficulty: difficulty || 'pro',
  };

  const newRecords = {
    bestLap: false,
    fastestPit: false,
    bestFinish: false,
  };

  if (
    Number.isFinite(bestLapTime) &&
    bestLapTime > 10 &&
    (current.bestLapTime === null || bestLapTime < current.bestLapTime)
  ) {
    next.bestLapTime = bestLapTime;
    newRecords.bestLap = true;
  }

  if (
    Number.isFinite(fastestPitStop) &&
    fastestPitStop > 0.5 &&
    (current.fastestPitStop === null || fastestPitStop < current.fastestPitStop)
  ) {
    next.fastestPitStop = fastestPitStop;
    newRecords.fastestPit = true;
  }

  if (
    Number.isInteger(finishPosition) &&
    finishPosition >= 1 &&
    (current.bestFinish === null || finishPosition < current.bestFinish)
  ) {
    next.bestFinish = finishPosition;
    newRecords.bestFinish = true;
  }

  const storage = getSafeStorage();
  if (storage) {
    try {
      storage.setItem(RECORDS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore quota errors
    }
  }

  return { records: next, newRecords };
}

export function loadPreferences() {
  const storage = getSafeStorage();
  if (!storage) return { ...DEFAULT_PREFS };
  try {
    const raw = storage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PREFS };
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_PREFS,
      ...(parsed && typeof parsed === 'object' ? parsed : {}),
    };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

export function savePreferences(prefs = {}) {
  const merged = {
    ...loadPreferences(),
    ...(prefs && typeof prefs === 'object' ? prefs : {}),
  };
  const storage = getSafeStorage();
  if (storage) {
    try {
      storage.setItem(PREFS_STORAGE_KEY, JSON.stringify(merged));
    } catch {
      // Ignore quota errors
    }
  }
  return merged;
}

export function resetRecords() {
  const storage = getSafeStorage();
  if (storage) {
    try {
      storage.removeItem(RECORDS_STORAGE_KEY);
    } catch {
      // Ignore errors
    }
  }
  return { ...DEFAULT_RECORDS };
}

export function loadSettings() {
  const storage = getSafeStorage();
  if (!storage) return normalizeSettings(DEFAULT_SETTINGS);
  try {
    const rawV2 = storage.getItem(SETTINGS_STORAGE_KEY);
    if (rawV2) {
      return normalizeSettings(JSON.parse(rawV2));
    }
    // Migrate legacy volume/muted/graphicsDetail from PREFS_STORAGE_KEY
    const rawPrefs = storage.getItem(PREFS_STORAGE_KEY);
    if (rawPrefs) {
      const legacy = JSON.parse(rawPrefs);
      if (legacy && typeof legacy === 'object') {
        return normalizeSettings({
          ...DEFAULT_SETTINGS,
          masterVolume: legacy.volume ?? DEFAULT_SETTINGS.masterVolume,
          muted: legacy.muted ?? DEFAULT_SETTINGS.muted,
          graphicsDetail: legacy.graphicsDetail ?? DEFAULT_SETTINGS.graphicsDetail,
          graphicsPreset: legacy.graphicsDetail === 'high' ? 'high' : DEFAULT_SETTINGS.graphicsPreset,
        });
      }
    }
  } catch {
    // Ignore storage parse/access errors
  }
  return normalizeSettings(DEFAULT_SETTINGS);
}

export function saveSettings(partial = {}) {
  const current = loadSettings();
  const merged = normalizeSettings({
    ...current,
    ...(partial && typeof partial === 'object' ? partial : {}),
  });
  const storage = getSafeStorage();
  if (storage) {
    try {
      storage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(merged));
    } catch {
      // Ignore quota errors
    }
  }
  return merged;
}

export function resetSettings() {
  const defaults = normalizeSettings(DEFAULT_SETTINGS);
  const storage = getSafeStorage();
  if (storage) {
    try {
      storage.removeItem(SETTINGS_STORAGE_KEY);
    } catch {
      // Ignore errors
    }
  }
  return defaults;
}
