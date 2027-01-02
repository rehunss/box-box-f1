import { SITE_CONFIG } from '../config/siteConfig.js';
import { validateLeaderboardSubmission } from './leaderboardValidation.js';

export const LEADERBOARD_NAME_STORAGE_KEY = 'boxbox_driver_name_v1';

const DEFAULT_GLOBAL_HUB_HTTP_URL = 'https://box-box-relay.mraihanr0511.workers.dev';
const REQUEST_TIMEOUT_MS = 6000;

/**
 * Derives the HTTPS/HTTP base URL for the Global Hub Worker from SITE_CONFIG.
 */
export function getGlobalHubHttpUrl(config = SITE_CONFIG) {
  const raw = config?.multiplayer?.relayUrl;
  if (typeof raw !== 'string' || !raw.trim()) {
    return DEFAULT_GLOBAL_HUB_HTTP_URL;
  }

  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol === 'wss:') {
      parsed.protocol = 'https:';
    } else if (parsed.protocol === 'ws:') {
      parsed.protocol = 'http:';
    } else if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return DEFAULT_GLOBAL_HUB_HTTP_URL;
    }
    return parsed.href.replace(/\/+$/, '');
  } catch {
    return DEFAULT_GLOBAL_HUB_HTTP_URL;
  }
}

/**
 * Reads the saved leaderboard driver name from localStorage safely.
 */
export function loadSavedLeaderboardName() {
  try {
    if (typeof globalThis.localStorage === 'undefined') return '';
    const stored = globalThis.localStorage.getItem(LEADERBOARD_NAME_STORAGE_KEY);
    return typeof stored === 'string' ? stored.trim() : '';
  } catch {
    return '';
  }
}

/**
 * Persists the leaderboard driver name to localStorage safely.
 */
export function saveLeaderboardName(name) {
  try {
    if (typeof globalThis.localStorage === 'undefined') return false;
    const normalized = typeof name === 'string' ? name.trim() : '';
    if (!normalized) {
      globalThis.localStorage.removeItem(LEADERBOARD_NAME_STORAGE_KEY);
      return true;
    }
    globalThis.localStorage.setItem(LEADERBOARD_NAME_STORAGE_KEY, normalized);
    return true;
  } catch {
    return false;
  }
}

async function fetchWithTimeout(fetchImpl, url, options = {}, timeoutMs = REQUEST_TIMEOUT_MS) {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;

  try {
    return await fetchImpl(url, {
      ...options,
      ...(controller ? { signal: controller.signal } : {}),
    });
  } finally {
    if (timer !== null) clearTimeout(timer);
  }
}

/**
 * Fetches the global leaderboard for the requested track, mode, and category.
 */
export async function fetchLeaderboard({
  track = 'silverstone',
  mode = 'arcade',
  type = 'lap',
  limit = 50,
  config = SITE_CONFIG,
  fetchImpl = globalThis.fetch,
} = {}) {
  if (typeof fetchImpl !== 'function') {
    return {
      ok: false,
      entries: [],
      totalCount: 0,
      track,
      mode,
      type,
      error: 'Fetch API unavailable.',
    };
  }

  const parsedLimit = Number.isFinite(Number(limit)) ? Math.floor(Number(limit)) : 50;
  const clampedLimit = Math.max(1, Math.min(50, parsedLimit));
  const base = getGlobalHubHttpUrl(config);
  const url = `${base}/leaderboard?track=${encodeURIComponent(track)}&mode=${encodeURIComponent(mode)}&type=${encodeURIComponent(type)}&limit=${clampedLimit}`;

  try {
    const response = await fetchWithTimeout(fetchImpl, url, { method: 'GET' });
    let data = null;
    try {
      data = await response.json();
    } catch {
      data = null;
    }

    if (!response.ok || !data || data.ok === false) {
      return {
        ok: false,
        entries: [],
        totalCount: 0,
        track,
        mode,
        type,
        error: data?.error || `HTTP ${response.status}`,
      };
    }

    return {
      ok: true,
      entries: Array.isArray(data.entries) ? data.entries : [],
      totalCount: Number.isFinite(Number(data.totalCount)) ? Number(data.totalCount) : 0,
      track: data.track || track,
      mode: data.mode || mode,
      type: data.type || type,
    };
  } catch (err) {
    const isTimeout = err?.name === 'AbortError';
    return {
      ok: false,
      entries: [],
      totalCount: 0,
      track,
      mode,
      type,
      error: isTimeout ? 'Leaderboard request timed out.' : (err?.message || 'Network error.'),
    };
  }
}

/**
 * Validates and submits a lap or pit stop time to the global leaderboard.
 */
export async function submitLeaderboardScore({
  driverName,
  teamId,
  track = 'silverstone',
  mode = 'arcade',
  type = 'lap',
  timeSec,
  config = SITE_CONFIG,
  fetchImpl = globalThis.fetch,
} = {}) {
  const validation = validateLeaderboardSubmission({
    driverName,
    teamId,
    track,
    mode,
    type,
    timeSec,
  });

  if (!validation.ok) {
    return {
      ok: false,
      code: validation.code,
      error: validation.error,
    };
  }

  if (typeof fetchImpl !== 'function') {
    return {
      ok: false,
      error: 'Fetch API unavailable.',
      status: 0,
    };
  }

  const base = getGlobalHubHttpUrl(config);
  const url = `${base}/leaderboard`;

  try {
    const response = await fetchWithTimeout(fetchImpl, url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        driverName: validation.entry.driverName,
        teamId: validation.entry.teamId,
        track: validation.entry.track,
        mode: validation.entry.mode,
        type: validation.entry.type,
        timeSec: validation.entry.timeSec,
      }),
    });

    let data = null;
    try {
      data = await response.json();
    } catch {
      data = null;
    }

    if (!response.ok || !data || data.ok === false) {
      return {
        ok: false,
        error: data?.error || `HTTP ${response.status}`,
        status: response.status,
      };
    }

    return {
      ok: true,
      rank: Number.isFinite(Number(data.rank)) ? Number(data.rank) : null,
      improved: Boolean(data.improved),
      entry: data.entry || validation.entry,
    };
  } catch (err) {
    const isTimeout = err?.name === 'AbortError';
    return {
      ok: false,
      error: isTimeout ? 'Submission timed out.' : (err?.message || 'Network error.'),
      status: 0,
    };
  }
}
