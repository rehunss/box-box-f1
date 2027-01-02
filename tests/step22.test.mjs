import test from 'node:test';
import assert from 'node:assert/strict';

import {
  LEADERBOARD_BOUNDS,
  VALID_TRACKS,
  VALID_MODES,
  VALID_TYPES,
  sanitizeDriverName,
  validateLeaderboardSubmission,
  formatLeaderboardTime,
} from '../src/game/net/leaderboardValidation.js';

import {
  LEADERBOARD_NAME_STORAGE_KEY,
  getGlobalHubHttpUrl,
  loadSavedLeaderboardName,
  saveLeaderboardName,
  fetchLeaderboard,
  submitLeaderboardScore,
} from '../src/game/net/globalHubClient.js';

import workerDefault, { GlobalHubDO, RoomRelayDO } from '../worker/relay/index.js';

test('leaderboardValidation: sanitizeDriverName strips HTML/XSS, replaces profanity, and enforces 2..16 length', () => {
  assert.equal(sanitizeDriverName('  <b>Max</b>   Verstappen  '), 'Max Verstappen');
  assert.equal(sanitizeDriverName('<script>alert(1)</script>Norris'), 'alert1Norris');
  assert.equal(sanitizeDriverName('Fast fuck Racer'), 'Fast DRIVER Race');
  assert.equal(sanitizeDriverName('SHIT'), 'DRIVER');
  assert.equal(sanitizeDriverName('anjing'), 'DRIVER');
  assert.equal(sanitizeDriverName('A'.repeat(24)), 'A'.repeat(16));
  assert.equal(sanitizeDriverName('X'), '');
  assert.equal(sanitizeDriverName('<>!@#$%'), '');
  assert.equal(sanitizeDriverName(null), '');
  assert.equal(sanitizeDriverName('Lewis_44.UK-1'), 'Lewis_44.UK-1');
});

test('leaderboardValidation: validateLeaderboardSubmission rejects hacked times and invalid fields', () => {
  // Hacked lap (< 52s) and too slow (> 300s)
  const hackedLap = validateLeaderboardSubmission({
    driverName: 'SpeedHack',
    teamId: 'ferrari',
    track: 'silverstone',
    mode: 'arcade',
    type: 'lap',
    timeSec: 12.0,
  });
  assert.equal(hackedLap.ok, false);
  assert.equal(hackedLap.code, 'OUT_OF_BOUNDS_TIME');

  const justUnderLap = validateLeaderboardSubmission({
    driverName: 'SpeedHack',
    teamId: 'ferrari',
    type: 'lap',
    timeSec: LEADERBOARD_BOUNDS.lap.min - 0.001,
  });
  assert.equal(justUnderLap.ok, false);
  assert.equal(justUnderLap.code, 'OUT_OF_BOUNDS_TIME');

  const tooSlowLap = validateLeaderboardSubmission({
    driverName: 'SlowCar',
    teamId: 'ferrari',
    type: 'lap',
    timeSec: 301.5,
  });
  assert.equal(tooSlowLap.ok, false);
  assert.equal(tooSlowLap.code, 'OUT_OF_BOUNDS_TIME');

  // Hacked pit (< 1.5s) and too slow (> 15s)
  const hackedPit = validateLeaderboardSubmission({
    driverName: 'PitHack',
    teamId: 'redbull',
    mode: 'realistic',
    type: 'pit',
    timeSec: 1.49,
  });
  assert.equal(hackedPit.ok, false);
  assert.equal(hackedPit.code, 'OUT_OF_BOUNDS_TIME');

  const tooSlowPit = validateLeaderboardSubmission({
    driverName: 'PitSlow',
    teamId: 'redbull',
    type: 'pit',
    timeSec: 15.1,
  });
  assert.equal(tooSlowPit.ok, false);
  assert.equal(tooSlowPit.code, 'OUT_OF_BOUNDS_TIME');

  // Invalid team, mode, type, track, driverName, non-finite time
  assert.equal(
    validateLeaderboardSubmission({ driverName: 'Max', teamId: 'unknown_team', timeSec: 84.5 }).code,
    'INVALID_TEAM',
  );
  assert.equal(
    validateLeaderboardSubmission({ driverName: 'Max', teamId: 'ferrari', mode: 'turbo', timeSec: 84.5 }).code,
    'INVALID_MODE',
  );
  assert.equal(
    validateLeaderboardSubmission({ driverName: 'Max', teamId: 'ferrari', type: 'sector', timeSec: 84.5 }).code,
    'INVALID_TYPE',
  );
  assert.equal(
    validateLeaderboardSubmission({ driverName: 'Max', teamId: 'ferrari', track: 'monza', timeSec: 84.5 }).code,
    'INVALID_TRACK',
  );
  assert.equal(
    validateLeaderboardSubmission({ driverName: 'A', teamId: 'ferrari', timeSec: 84.5 }).code,
    'INVALID_DRIVER_NAME',
  );
  assert.equal(
    validateLeaderboardSubmission({ driverName: 'Max', teamId: 'ferrari', timeSec: Number.NaN }).code,
    'INVALID_TIME',
  );
});

test('leaderboardValidation: validateLeaderboardSubmission accepts valid Silverstone lap and pit times', () => {
  assert.deepEqual(VALID_TRACKS, ['silverstone']);
  assert.deepEqual(VALID_MODES, ['arcade', 'realistic']);
  assert.deepEqual(VALID_TYPES, ['lap', 'pit']);

  const validLap = validateLeaderboardSubmission({
    driverName: '  Charles16  ',
    teamId: 'FERRARI',
    track: 'silverstone',
    mode: 'arcade',
    type: 'lap',
    timeSec: 84.8124,
  });
  assert.equal(validLap.ok, true);
  assert.deepEqual(validLap.entry, {
    driverName: 'Charles16',
    driverKey: 'charles16',
    teamId: 'ferrari',
    track: 'silverstone',
    mode: 'arcade',
    type: 'lap',
    timeSec: 84.812,
    timeMs: 84812,
  });

  const validPit = validateLeaderboardSubmission({
    driverName: 'RedBullCrew',
    teamId: 'redbull',
    track: 'silverstone',
    mode: 'realistic',
    type: 'pit',
    timeSec: 1.94,
  });
  assert.equal(validPit.ok, true);
  assert.equal(validPit.entry.timeMs, 1940);
  assert.equal(validPit.entry.timeSec, 1.94);
  assert.equal(validPit.entry.mode, 'realistic');
  assert.equal(validPit.entry.type, 'pit');
});

test('leaderboardValidation: formatLeaderboardTime formats lap, pit, and invalid values', () => {
  assert.equal(formatLeaderboardTime(84.812, 'lap'), '1:24.812');
  assert.equal(formatLeaderboardTime(60.005, 'lap'), '1:00.005');
  assert.equal(formatLeaderboardTime(1.94, 'pit'), '1.94s');
  assert.equal(formatLeaderboardTime(2.3, 'pit'), '2.30s');
  assert.equal(formatLeaderboardTime(-1, 'lap'), '--');
  assert.equal(formatLeaderboardTime(Number.NaN, 'pit'), '--');
  assert.equal(formatLeaderboardTime(null, 'lap'), '--');
});

test('globalHubClient: getGlobalHubHttpUrl converts wss/ws to https/http and falls back cleanly', () => {
  assert.equal(
    getGlobalHubHttpUrl({ multiplayer: { relayUrl: 'wss://box-box-relay.example.workers.dev/' } }),
    'https://box-box-relay.example.workers.dev',
  );
  assert.equal(
    getGlobalHubHttpUrl({ multiplayer: { relayUrl: 'ws://127.0.0.1:8787/' } }),
    'http://127.0.0.1:8787',
  );
  assert.equal(
    getGlobalHubHttpUrl({ multiplayer: { relayUrl: '' } }),
    'https://box-box-relay.mraihanr0511.workers.dev',
  );
  assert.equal(
    getGlobalHubHttpUrl({ multiplayer: { relayUrl: 'not-a-valid-url' } }),
    'https://box-box-relay.mraihanr0511.workers.dev',
  );
});

test('globalHubClient: fetchLeaderboard handles 200 response and offline error fallback', async () => {
  let calledUrl = '';
  const okFetch = async (url) => {
    calledUrl = url;
    return {
      ok: true,
      status: 200,
      async json() {
        return {
          ok: true,
          track: 'silverstone',
          mode: 'realistic',
          type: 'lap',
          totalCount: 2,
          entries: [
            { rank: 1, driverName: 'Max', teamId: 'redbull', timeSec: 82.123, updatedAt: 1700000000000 },
            { rank: 2, driverName: 'Lando', teamId: 'mclaren', timeSec: 82.456, updatedAt: 1700000001000 },
          ],
        };
      },
    };
  };

  const res = await fetchLeaderboard({
    track: 'silverstone',
    mode: 'realistic',
    type: 'lap',
    limit: 25,
    config: { multiplayer: { relayUrl: 'wss://relay.test.dev' } },
    fetchImpl: okFetch,
  });

  assert.equal(
    calledUrl,
    'https://relay.test.dev/leaderboard?track=silverstone&mode=realistic&type=lap&limit=25',
  );
  assert.equal(res.ok, true);
  assert.equal(res.totalCount, 2);
  assert.equal(res.entries.length, 2);
  assert.equal(res.entries[0].driverName, 'Max');

  const offlineFetch = async () => {
    throw new Error('Failed to fetch');
  };
  const errRes = await fetchLeaderboard({
    config: { multiplayer: { relayUrl: 'wss://relay.test.dev' } },
    fetchImpl: offlineFetch,
  });
  assert.equal(errRes.ok, false);
  assert.deepEqual(errRes.entries, []);
  assert.equal(errRes.totalCount, 0);
  assert.match(errRes.error, /Failed to fetch/);
});

test('globalHubClient: submitLeaderboardScore blocks invalid payloads client-side and handles 200 rank response', async () => {
  let fetchCalled = false;
  const guardFetch = async () => {
    fetchCalled = true;
    throw new Error('Should not be called');
  };

  const blocked = await submitLeaderboardScore({
    driverName: 'Cheater',
    teamId: 'ferrari',
    type: 'lap',
    timeSec: 12.0,
    fetchImpl: guardFetch,
  });
  assert.equal(blocked.ok, false);
  assert.equal(blocked.code, 'OUT_OF_BOUNDS_TIME');
  assert.equal(fetchCalled, false);

  let postedBody = null;
  let postedMethod = '';
  const okPostFetch = async (_url, opts) => {
    postedMethod = opts.method;
    postedBody = JSON.parse(opts.body);
    return {
      ok: true,
      status: 200,
      async json() {
        return {
          ok: true,
          rank: 3,
          improved: true,
          entry: {
            rank: 3,
            driverName: 'Oscar81',
            teamId: 'mclaren',
            track: 'silverstone',
            mode: 'arcade',
            type: 'lap',
            timeSec: 83.5,
          },
        };
      },
    };
  };

  const submitted = await submitLeaderboardScore({
    driverName: 'Oscar81',
    teamId: 'mclaren',
    mode: 'arcade',
    type: 'lap',
    timeSec: 83.5,
    config: { multiplayer: { relayUrl: 'wss://relay.test.dev' } },
    fetchImpl: okPostFetch,
  });

  assert.equal(postedMethod, 'POST');
  assert.equal(postedBody.driverName, 'Oscar81');
  assert.equal(postedBody.teamId, 'mclaren');
  assert.equal(postedBody.timeSec, 83.5);
  assert.equal(submitted.ok, true);
  assert.equal(submitted.rank, 3);
  assert.equal(submitted.improved, true);
});

test('globalHubClient: localStorage driver name persistence works safely', () => {
  const originalStorage = globalThis.localStorage;
  const store = new Map();
  globalThis.localStorage = {
    getItem(k) {
      return store.has(k) ? store.get(k) : null;
    },
    setItem(k, v) {
      store.set(k, String(v));
    },
    removeItem(k) {
      store.delete(k);
    },
  };

  try {
    assert.equal(loadSavedLeaderboardName(), '');
    assert.equal(saveLeaderboardName('  Lando4  '), true);
    assert.equal(store.get(LEADERBOARD_NAME_STORAGE_KEY), 'Lando4');
    assert.equal(loadSavedLeaderboardName(), 'Lando4');
    assert.equal(saveLeaderboardName('   '), true);
    assert.equal(loadSavedLeaderboardName(), '');
  } finally {
    if (originalStorage === undefined) {
      delete globalThis.localStorage;
    } else {
      globalThis.localStorage = originalStorage;
    }
  }
});

test('worker/relay/index.js: exports GlobalHubDO and RoomRelayDO and serves /health with leaderboard feature', async () => {
  assert.equal(typeof GlobalHubDO, 'function');
  assert.equal(typeof RoomRelayDO, 'function');
  assert.equal(typeof workerDefault?.fetch, 'function');

  const res = await workerDefault.fetch(new Request('https://box-box-relay.test/health'), {});
  assert.equal(res.status, 200);
  const json = await res.json();
  assert.equal(json.ok, true);
  assert.ok(Array.isArray(json.features));
  assert.ok(json.features.includes('relay'));
  assert.ok(json.features.includes('leaderboard'));
});
