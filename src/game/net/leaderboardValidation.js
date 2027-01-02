import { TEAMS_2026 } from '../../borrowed/vehicle/liveries2026.js';

export const LEADERBOARD_BOUNDS = Object.freeze({
  lap: Object.freeze({ min: 52.0, max: 300.0 }),
  pit: Object.freeze({ min: 1.5, max: 15.0 }),
});

export const VALID_TRACKS = Object.freeze(['silverstone']);
export const VALID_MODES = Object.freeze(['arcade', 'realistic']);
export const VALID_TYPES = Object.freeze(['lap', 'pit']);

const VALID_TEAM_ID_SET = new Set(TEAMS_2026.map((team) => team.id));
const VALID_TRACK_SET = new Set(VALID_TRACKS);
const VALID_MODE_SET = new Set(VALID_MODES);
const VALID_TYPE_SET = new Set(VALID_TYPES);

const PROFANITY_RE = /\b(fuck(?:ing|ed|er|s)?|shit(?:ty|s)?|bitch(?:es)?|asshole|bastard|cunt|dick(?:head)?|pussy|whore|slut|faggot|fag|nigger|nigga|retard(?:ed)?|kike|chink|spic|tranny|nazi|hitler|porn|cock|twat|wanker|anjing|bangsat|kontol|memek|ngentot|jancok|bajingan|tolol|goblok)\b/gi;

/**
 * Sanitizes a driver name for global leaderboard display.
 * Strips HTML tags and control characters, restricts to [A-Za-z0-9 _.-],
 * collapses whitespace, replaces profanity/slur tokens with 'DRIVER',
 * clamps to 16 chars, and returns '' if shorter than 2 chars.
 */
export function sanitizeDriverName(raw) {
  if (typeof raw !== 'string') return '';

  const cleaned = raw
    .replace(/<[^>]*>/g, '')
    .replace(/[\x00-\x1f\x7f]/g, '')
    .replace(/[^A-Za-z0-9 _.-]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(PROFANITY_RE, 'DRIVER')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 16)
    .trim();

  if (cleaned.length < 2) return '';
  return cleaned;
}

/**
 * Validates and normalizes a leaderboard submission payload.
 */
export function validateLeaderboardSubmission({
  driverName,
  teamId,
  track = 'silverstone',
  mode = 'arcade',
  type = 'lap',
  timeSec,
} = {}) {
  const cleanedName = sanitizeDriverName(driverName);
  if (!cleanedName) {
    return {
      ok: false,
      code: 'INVALID_DRIVER_NAME',
      error: 'Driver name must be 2 to 16 valid characters.',
    };
  }

  const normalizedTeamId = typeof teamId === 'string' ? teamId.trim().toLowerCase() : '';
  if (!VALID_TEAM_ID_SET.has(normalizedTeamId)) {
    return {
      ok: false,
      code: 'INVALID_TEAM',
      error: 'Invalid 2026 team ID.',
    };
  }

  const normalizedTrack = typeof track === 'string' ? track.trim().toLowerCase() : '';
  if (!VALID_TRACK_SET.has(normalizedTrack)) {
    return {
      ok: false,
      code: 'INVALID_TRACK',
      error: 'Unsupported track.',
    };
  }

  const normalizedMode = typeof mode === 'string' ? mode.trim().toLowerCase() : '';
  if (!VALID_MODE_SET.has(normalizedMode)) {
    return {
      ok: false,
      code: 'INVALID_MODE',
      error: 'Unsupported physics mode.',
    };
  }

  const normalizedType = typeof type === 'string' ? type.trim().toLowerCase() : '';
  if (!VALID_TYPE_SET.has(normalizedType)) {
    return {
      ok: false,
      code: 'INVALID_TYPE',
      error: 'Unsupported leaderboard category.',
    };
  }

  if (typeof timeSec !== 'number' || !Number.isFinite(timeSec)) {
    return {
      ok: false,
      code: 'INVALID_TIME',
      error: 'Time must be a finite number.',
    };
  }

  const bounds = LEADERBOARD_BOUNDS[normalizedType];
  if (timeSec < bounds.min || timeSec > bounds.max) {
    return {
      ok: false,
      code: 'OUT_OF_BOUNDS_TIME',
      error: `Time must be between ${bounds.min}s and ${bounds.max}s.`,
    };
  }

  const timeMs = Math.round(timeSec * 1000);
  const roundedTimeSec = timeMs / 1000;

  return {
    ok: true,
    entry: {
      driverName: cleanedName,
      driverKey: cleanedName.toLowerCase(),
      teamId: normalizedTeamId,
      track: normalizedTrack,
      mode: normalizedMode,
      type: normalizedType,
      timeSec: roundedTimeSec,
      timeMs,
    },
  };
}

/**
 * Formats a leaderboard time in seconds for display.
 * - 'lap': M:SS.mmm (e.g. 1:24.812)
 * - 'pit': S.SSs (e.g. 1.94s)
 * - invalid: '--'
 */
export function formatLeaderboardTime(timeSec, type = 'lap') {
  if (typeof timeSec !== 'number' || !Number.isFinite(timeSec) || timeSec < 0) {
    return '--';
  }

  if (type === 'pit') {
    return `${timeSec.toFixed(2)}s`;
  }

  const totalMs = Math.round(timeSec * 1000);
  const minutes = Math.floor(totalMs / 60000);
  const seconds = Math.floor((totalMs % 60000) / 1000);
  const millis = totalMs % 1000;

  return `${minutes}:${String(seconds).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
}
