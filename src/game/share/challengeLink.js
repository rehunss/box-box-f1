import {
  LEADERBOARD_BOUNDS,
  VALID_MODES,
  VALID_TRACKS,
  formatLeaderboardTime,
  sanitizeDriverName,
} from '../net/leaderboardValidation.js';
import { TEAMS_2026 } from '../../borrowed/vehicle/liveries2026.js';

const DEFAULT_ORIGIN = 'https://box-box-f1.pages.dev';
const DEFAULT_TEAM_ID = 'ferrari';
const DEFAULT_TRACK = 'silverstone';
const DEFAULT_MODE = 'arcade';

const VALID_TEAM_ID_SET = new Set(TEAMS_2026.map((team) => team.id));
const VALID_TRACK_SET = new Set(VALID_TRACKS);
const VALID_MODE_SET = new Set(VALID_MODES);

function normalizeTeamId(teamId) {
  if (typeof teamId !== 'string') return DEFAULT_TEAM_ID;
  const cleaned = teamId.trim().toLowerCase();
  return VALID_TEAM_ID_SET.has(cleaned) ? cleaned : DEFAULT_TEAM_ID;
}

function normalizeTrack(track) {
  if (typeof track !== 'string') return DEFAULT_TRACK;
  const cleaned = track.trim().toLowerCase();
  return VALID_TRACK_SET.has(cleaned) ? cleaned : DEFAULT_TRACK;
}

function normalizeMode(mode) {
  if (typeof mode !== 'string') return DEFAULT_MODE;
  const cleaned = mode.trim().toLowerCase();
  return VALID_MODE_SET.has(cleaned) && cleaned === 'realistic' ? 'realistic' : DEFAULT_MODE;
}

function isValidLapTime(timeSec) {
  return (
    typeof timeSec === 'number' &&
    Number.isFinite(timeSec) &&
    timeSec >= LEADERBOARD_BOUNDS.lap.min &&
    timeSec <= LEADERBOARD_BOUNDS.lap.max
  );
}

/**
 * Builds a shareable BOX BOX rival challenge URL.
 * Returns '' if timeSec is missing, non-finite, or outside LEADERBOARD_BOUNDS.lap.
 */
export function buildChallengeUrl({
  origin = DEFAULT_ORIGIN,
  pathname = '/',
  timeSec,
  rivalName = 'Driver',
  teamId = DEFAULT_TEAM_ID,
  track = DEFAULT_TRACK,
  mode = DEFAULT_MODE,
} = {}) {
  if (!isValidLapTime(timeSec)) {
    return '';
  }

  const cleanOrigin = (typeof origin === 'string' && origin.trim() ? origin.trim() : DEFAULT_ORIGIN)
    .replace(/\/+$/, '');
  const rawPath = typeof pathname === 'string' && pathname.trim() ? pathname.trim() : '/';
  const cleanPath = rawPath.startsWith('/') ? rawPath : `/${rawPath}`;

  const safeName = sanitizeDriverName(rivalName) || 'Driver';
  const safeTeam = normalizeTeamId(teamId);
  const safeTrack = normalizeTrack(track);
  const safeMode = normalizeMode(mode);

  return (
    `${cleanOrigin}${cleanPath}` +
    `?challenge=${timeSec.toFixed(3)}` +
    `&rival=${encodeURIComponent(safeName)}` +
    `&team=${safeTeam}` +
    `&track=${safeTrack}` +
    `&mode=${safeMode}`
  );
}

/**
 * Parses a `?challenge=...&rival=...&team=...&track=...&mode=...` query string.
 * Returns null when the challenge time is missing, NaN, or outside valid lap bounds.
 */
export function parseChallengeFromSearch(search = '') {
  if (typeof search !== 'string' || !search.trim()) {
    return null;
  }

  const params = new URLSearchParams(search);
  const rawChallenge = params.get('challenge');
  if (rawChallenge === null || !rawChallenge.trim()) {
    return null;
  }

  const parsedTime = Number(rawChallenge);
  if (!isValidLapTime(parsedTime)) {
    return null;
  }

  const timeSec = Math.round(parsedTime * 1000) / 1000;
  const rivalName = sanitizeDriverName(params.get('rival') || '') || 'Rival';
  const teamId = normalizeTeamId(params.get('team'));
  const track = normalizeTrack(params.get('track'));
  const mode = normalizeMode(params.get('mode'));

  return {
    timeSec,
    rivalName,
    teamId,
    track,
    mode,
  };
}

/**
 * Evaluates a player's best lap time against an active rival challenge.
 */
export function evaluateRivalChallenge(challenge, playerBestLapSec) {
  if (!challenge || typeof challenge.timeSec !== 'number' || !Number.isFinite(challenge.timeSec)) {
    return null;
  }

  if (typeof playerBestLapSec !== 'number' || !Number.isFinite(playerBestLapSec) || playerBestLapSec <= 0) {
    return {
      status: 'pending',
      deltaSec: null,
      targetSec: challenge.timeSec,
    };
  }

  const deltaSec = Math.round((playerBestLapSec - challenge.timeSec) * 1000) / 1000;
  return {
    status: deltaSec < 0 ? 'beaten' : 'short',
    deltaSec,
    targetSec: challenge.timeSec,
  };
}

/**
 * Convenience formatter for challenge target times (M:SS.mmm).
 */
export function formatChallengeTime(timeSec) {
  return formatLeaderboardTime(timeSec, 'lap');
}
