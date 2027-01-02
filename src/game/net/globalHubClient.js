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

const HOST_TOKEN_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

/**
 * Generates a 20-character URL-safe random token used to authenticate lobby host heartbeats/deletes.
 */
export function createLobbyHostToken() {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID().replace(/-/g, '').slice(0, 20);
  }
  const len = HOST_TOKEN_ALPHABET.length;
  let token = '';
  if (typeof globalThis.crypto?.getRandomValues === 'function') {
    const bytes = new Uint8Array(20);
    globalThis.crypto.getRandomValues(bytes);
    for (let i = 0; i < bytes.length; i += 1) {
      token += HOST_TOKEN_ALPHABET[bytes[i] % len];
    }
    return token;
  }
  for (let i = 0; i < 20; i += 1) {
    token += HOST_TOKEN_ALPHABET[Math.floor(Math.random() * len)];
  }
  return token;
}

/**
 * Pure Quick Match selector: picks the best joinable public lobby.
 */
export function pickQuickMatchLobby(
  lobbies,
  { preferredMode = null, excludeRoomCode = null } = {},
) {
  if (!Array.isArray(lobbies) || lobbies.length === 0) return null;

  const normalizedExclude =
    typeof excludeRoomCode === 'string' ? excludeRoomCode.trim().toUpperCase() : '';
  const normalizedPreferredMode =
    typeof preferredMode === 'string' ? preferredMode.trim().toLowerCase() : '';

  const joinable = lobbies.filter((lobby) => {
    if (!lobby || typeof lobby !== 'object') return false;
    if (lobby.status !== 'lobby') return false;
    const playerCount = Number(lobby.playerCount);
    const maxPlayers = Number(lobby.maxPlayers);
    if (!Number.isFinite(playerCount) || !Number.isFinite(maxPlayers)) return false;
    if (playerCount >= maxPlayers) return false;
    const code = typeof lobby.roomCode === 'string' ? lobby.roomCode.trim().toUpperCase() : '';
    if (!code) return false;
    if (normalizedExclude && code === normalizedExclude) return false;
    return true;
  });

  if (joinable.length === 0) return null;

  let pool = joinable;
  if (normalizedPreferredMode) {
    const matching = joinable.filter(
      (lobby) =>
        typeof lobby.physicsMode === 'string' &&
        lobby.physicsMode.trim().toLowerCase() === normalizedPreferredMode,
    );
    if (matching.length > 0) {
      pool = matching;
    }
  }

  const sorted = [...pool].sort((a, b) => {
    const countDiff = Number(b.playerCount) - Number(a.playerCount);
    if (countDiff !== 0) return countDiff;
    return Number(b.updatedAt || 0) - Number(a.updatedAt || 0);
  });

  return sorted[0] || null;
}

/**
 * Fetches active public lobbies from the Global Hub directory.
 */
export async function fetchPublicLobbies({
  track = 'silverstone',
  mode = null,
  includeFull = true,
  config = SITE_CONFIG,
  fetchImpl = globalThis.fetch,
} = {}) {
  if (typeof fetchImpl !== 'function') {
    return {
      ok: false,
      lobbies: [],
      count: 0,
      serverTime: 0,
      error: 'Fetch API unavailable.',
    };
  }

  const base = getGlobalHubHttpUrl(config);
  const params = new URLSearchParams();
  if (track) params.set('track', String(track));
  if (mode) params.set('mode', String(mode));
  params.set('includeFull', includeFull ? 'true' : 'false');
  const url = `${base}/lobbies?${params.toString()}`;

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
        lobbies: [],
        count: 0,
        serverTime: 0,
        error: data?.error || `HTTP ${response.status}`,
      };
    }

    const lobbies = Array.isArray(data.lobbies) ? data.lobbies : [];
    return {
      ok: true,
      lobbies,
      count: Number.isFinite(Number(data.count)) ? Number(data.count) : lobbies.length,
      serverTime: Number.isFinite(Number(data.serverTime)) ? Number(data.serverTime) : 0,
    };
  } catch (err) {
    const isTimeout = err?.name === 'AbortError';
    return {
      ok: false,
      lobbies: [],
      count: 0,
      serverTime: 0,
      error: isTimeout ? 'Public lobbies request timed out.' : (err?.message || 'Network error.'),
    };
  }
}

/**
 * Registers or refreshes a public lobby heartbeat in the Global Hub directory.
 */
export async function heartbeatPublicLobby({
  roomCode,
  hostName,
  hostTeamId = 'ferrari',
  hostToken = '',
  track = 'silverstone',
  physicsMode = 'arcade',
  difficulty = 'pro',
  totalLaps = 5,
  fillWithAi = true,
  playerCount = 1,
  maxPlayers = 8,
  status = 'lobby',
  config = SITE_CONFIG,
  fetchImpl = globalThis.fetch,
} = {}) {
  const normalizedRoomCode = typeof roomCode === 'string' ? roomCode.trim().toUpperCase() : '';
  if (!normalizedRoomCode) {
    return {
      ok: false,
      listed: false,
      roomCode: '',
      ttlMs: 0,
      expiresAt: 0,
      code: 'INVALID_ROOM_CODE',
      error: 'Room code is required.',
    };
  }

  if (typeof fetchImpl !== 'function') {
    return {
      ok: false,
      listed: false,
      roomCode: normalizedRoomCode,
      ttlMs: 0,
      expiresAt: 0,
      status: 0,
      error: 'Fetch API unavailable.',
    };
  }

  const base = getGlobalHubHttpUrl(config);
  const url = `${base}/lobbies/heartbeat`;

  try {
    const response = await fetchWithTimeout(fetchImpl, url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        roomCode: normalizedRoomCode,
        hostName,
        hostTeamId,
        hostToken,
        track,
        physicsMode,
        difficulty,
        totalLaps,
        fillWithAi,
        playerCount,
        maxPlayers,
        status,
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
        listed: false,
        roomCode: normalizedRoomCode,
        ttlMs: 0,
        expiresAt: 0,
        status: response.status,
        ...(data?.code ? { code: data.code } : {}),
        error: data?.error || `HTTP ${response.status}`,
      };
    }

    return {
      ok: true,
      listed: Boolean(data.listed),
      roomCode: data.roomCode || normalizedRoomCode,
      ttlMs: Number.isFinite(Number(data.ttlMs)) ? Number(data.ttlMs) : 0,
      expiresAt: Number.isFinite(Number(data.expiresAt)) ? Number(data.expiresAt) : 0,
    };
  } catch (err) {
    const isTimeout = err?.name === 'AbortError';
    return {
      ok: false,
      listed: false,
      roomCode: normalizedRoomCode,
      ttlMs: 0,
      expiresAt: 0,
      status: 0,
      error: isTimeout ? 'Lobby heartbeat timed out.' : (err?.message || 'Network error.'),
    };
  }
}

/**
 * Unregisters a public lobby from the Global Hub directory.
 */
export async function unregisterPublicLobby(
  roomCode,
  { hostToken = '', keepalive = false, config = SITE_CONFIG, fetchImpl = globalThis.fetch } = {},
) {
  const normalizedRoomCode = typeof roomCode === 'string' ? roomCode.trim().toUpperCase() : '';
  if (!normalizedRoomCode) {
    return {
      ok: false,
      deleted: false,
      roomCode: '',
      error: 'Room code is required.',
    };
  }

  if (typeof fetchImpl !== 'function') {
    return {
      ok: false,
      deleted: false,
      roomCode: normalizedRoomCode,
      status: 0,
      error: 'Fetch API unavailable.',
    };
  }

  const base = getGlobalHubHttpUrl(config);
  const query = hostToken ? `?hostToken=${encodeURIComponent(hostToken)}` : '';
  const url = `${base}/lobbies/${encodeURIComponent(normalizedRoomCode)}${query}`;

  try {
    const response = await fetchWithTimeout(fetchImpl, url, {
      method: 'DELETE',
      keepalive: Boolean(keepalive),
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
        deleted: false,
        roomCode: normalizedRoomCode,
        status: response.status,
        error: data?.error || `HTTP ${response.status}`,
      };
    }

    return {
      ok: true,
      deleted: Boolean(data.deleted),
      roomCode: data.roomCode || normalizedRoomCode,
    };
  } catch (err) {
    const isTimeout = err?.name === 'AbortError';
    return {
      ok: false,
      deleted: false,
      roomCode: normalizedRoomCode,
      status: 0,
      error: isTimeout ? 'Unregister request timed out.' : (err?.message || 'Network error.'),
    };
  }
}
