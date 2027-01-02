import test from 'node:test';
import assert from 'node:assert/strict';

import {
  GHOST_STORAGE_PREFIX,
  GHOST_SAMPLE_DT,
  getGhostStorageKey,
  createGhostRecorder,
  resetGhostRecorder,
  recordGhostSample,
  loadBestGhost,
  saveBestGhost,
  commitGhostLap,
  clearAllGhosts,
  sampleGhostPoseAtTime,
} from '../src/game/sim/ghostRecorder.js';
import {
  LAP_DELTA_STORAGE_KEY,
  LAP_DELTA_BINS,
  createLapDeltaTracker,
  recordLapSample,
  commitCompletedLap,
  getLiveDeltaSeconds,
  clearAllLapDeltaTraces,
} from '../src/game/sim/lapDelta.js';
import {
  createRaceState,
  stepRace,
  resetTimeTrialLap,
} from '../src/game/sim/raceControl.js';
import { createSimEventBus } from '../src/game/sim/events.js';
import { SILVERSTONE_TRACK } from '../src/game/tracks/silverstone.js';
import { FIXED_DT } from '../src/game/sim/arcadePhysics.js';

function createMemoryStorage() {
  const map = new Map();
  return {
    get length() {
      return map.size;
    },
    key(i) {
      return Array.from(map.keys())[i] ?? null;
    },
    getItem(k) {
      return map.has(k) ? map.get(k) : null;
    },
    setItem(k, v) {
      map.set(String(k), String(v));
    },
    removeItem(k) {
      map.delete(String(k));
    },
    clear() {
      map.clear();
    },
    _map: map,
  };
}

function withMockStorage(fn) {
  const prev = globalThis.localStorage;
  const storage = createMemoryStorage();
  Object.defineProperty(globalThis, 'localStorage', {
    value: storage,
    configurable: true,
    writable: true,
  });
  try {
    return fn(storage);
  } finally {
    if (prev === undefined) {
      delete globalThis.localStorage;
    } else {
      Object.defineProperty(globalThis, 'localStorage', {
        value: prev,
        configurable: true,
        writable: true,
      });
    }
  }
}

// ============================================================================
// 1. ghostRecorder.js
// ============================================================================

test('ghostRecorder: getGhostStorageKey formats keys and falls back to defaults', () => {
  assert.equal(getGhostStorageKey(), `${GHOST_STORAGE_PREFIX}silverstone:arcade`);
  assert.equal(
    getGhostStorageKey('silverstone', 'realistic'),
    `${GHOST_STORAGE_PREFIX}silverstone:realistic`,
  );
  assert.equal(
    getGhostStorageKey('monza', 'arcade'),
    `${GHOST_STORAGE_PREFIX}monza:arcade`,
  );
  assert.equal(getGhostStorageKey('', ''), `${GHOST_STORAGE_PREFIX}silverstone:arcade`);
});

test('ghostRecorder: recordGhostSample throttles to 10 Hz and quantizes fields', () => {
  const rec = createGhostRecorder();
  assert.equal(GHOST_SAMPLE_DT, 0.1);

  recordGhostSample(
    rec,
    { x: 12.346, z: -45.674, heading: 1.2346, steerAngle: -0.256, activeAero: 0.854 },
    0.0,
  );
  assert.equal(rec.frames.length, 1);
  assert.deepEqual(rec.frames[0], [0, 1235, -4567, 1235, -26, 85]);

  // Sub-10Hz samples (< 0.1s after lastT) must be throttled
  recordGhostSample(rec, { x: 20, z: 0, heading: 0, steerAngle: 0, activeAero: 0 }, 0.03);
  recordGhostSample(rec, { x: 21, z: 0, heading: 0, steerAngle: 0, activeAero: 0 }, 0.099);
  assert.equal(rec.frames.length, 1);

  // Sample at 0.1s is accepted
  recordGhostSample(
    rec,
    { x: 25.5, z: 10.25, heading: -0.5, steerAngle: 0.12, activeAero: 1.0 },
    0.1,
  );
  assert.equal(rec.frames.length, 2);
  assert.deepEqual(rec.frames[1], [100, 2550, 1025, -500, 12, 100]);

  // Invalid inputs are ignored
  recordGhostSample(rec, { x: Number.NaN, z: 0, heading: 0 }, 0.2);
  recordGhostSample(rec, { x: 0, z: 0, heading: 0 }, -0.5);
  assert.equal(rec.frames.length, 2);

  resetGhostRecorder(rec);
  assert.equal(rec.frames.length, 0);
  assert.equal(rec.lastT, -1);
});

test('ghostRecorder: commitGhostLap saves faster valid lap, rejects invalid/slower laps, and loadBestGhost/clearAllGhosts work', () => {
  withMockStorage((storage) => {
    storage.setItem('unrelated_key', 'keep-me');

    const fillRecorder = (rec, xEnd) => {
      recordGhostSample(rec, { x: 0, z: 0, heading: 0, steerAngle: 0, activeAero: 0 }, 0);
      recordGhostSample(rec, { x: xEnd, z: 10, heading: 0.2, steerAngle: 0.1, activeAero: 1 }, 0.1);
    };

    // Invalid lap is rejected
    const recInvalid = createGhostRecorder();
    fillRecorder(recInvalid, 5);
    const resInvalid = commitGhostLap(recInvalid, {
      lapTime: 72.5,
      isValid: false,
      trackId: 'silverstone',
      physicsMode: 'arcade',
    });
    assert.equal(resInvalid.saved, false);
    assert.equal(resInvalid.beatenPrevious, false);
    assert.equal(resInvalid.ghost, null);
    assert.equal(recInvalid.frames.length, 0);
    assert.equal(loadBestGhost('silverstone', 'arcade'), null);

    // Too-short lap (<= 10s) is rejected
    const recShort = createGhostRecorder();
    fillRecorder(recShort, 5);
    const resShort = commitGhostLap(recShort, {
      lapTime: 9.5,
      isValid: true,
      trackId: 'silverstone',
      physicsMode: 'arcade',
    });
    assert.equal(resShort.saved, false);

    // First valid lap is saved
    const rec1 = createGhostRecorder();
    fillRecorder(rec1, 10);
    const res1 = commitGhostLap(rec1, {
      lapTime: 75.432,
      isValid: true,
      trackId: 'silverstone',
      physicsMode: 'arcade',
      teamId: 'ferrari',
      compound: 'soft',
      driverName: 'LEC',
    });
    assert.equal(res1.saved, true);
    assert.equal(res1.beatenPrevious, false);
    assert.equal(res1.ghost.lapTime, 75.432);
    assert.equal(rec1.frames.length, 0);

    const loaded1 = loadBestGhost('silverstone', 'arcade');
    assert.ok(loaded1);
    assert.equal(loaded1.lapTime, 75.432);
    assert.equal(loaded1.teamId, 'ferrari');
    assert.equal(loaded1.driverName, 'LEC');
    assert.equal(loaded1.frames.length, 2);

    // Slower valid lap is rejected
    const recSlow = createGhostRecorder();
    fillRecorder(recSlow, 20);
    const resSlow = commitGhostLap(recSlow, {
      lapTime: 76.1,
      isValid: true,
      trackId: 'silverstone',
      physicsMode: 'arcade',
    });
    assert.equal(resSlow.saved, false);
    assert.equal(resSlow.beatenPrevious, false);
    assert.equal(resSlow.ghost.lapTime, 75.432);
    assert.equal(loadBestGhost('silverstone', 'arcade').lapTime, 75.432);

    // Faster valid lap overwrites and marks beatenPrevious = true
    const recFast = createGhostRecorder();
    fillRecorder(recFast, 30);
    const resFast = commitGhostLap(recFast, {
      lapTime: 73.125,
      isValid: true,
      trackId: 'silverstone',
      physicsMode: 'arcade',
      teamId: 'mercedes',
      driverName: 'RUS',
    });
    assert.equal(resFast.saved, true);
    assert.equal(resFast.beatenPrevious, true);
    assert.equal(resFast.ghost.lapTime, 73.125);
    assert.equal(loadBestGhost('silverstone', 'arcade').lapTime, 73.125);
    assert.equal(loadBestGhost('silverstone', 'arcade').frames[1][1], 3000);

    // Separate namespace (realistic) is independent
    assert.equal(loadBestGhost('silverstone', 'realistic'), null);
    const recReal = createGhostRecorder();
    fillRecorder(recReal, 40);
    commitGhostLap(recReal, {
      lapTime: 78.0,
      isValid: true,
      trackId: 'silverstone',
      physicsMode: 'realistic',
    });
    assert.equal(loadBestGhost('silverstone', 'realistic').lapTime, 78.0);
    assert.equal(loadBestGhost('silverstone', 'arcade').lapTime, 73.125);

    // clearAllGhosts removes only ghost keys
    const removed = clearAllGhosts();
    assert.equal(removed, 2);
    assert.equal(loadBestGhost('silverstone', 'arcade'), null);
    assert.equal(loadBestGhost('silverstone', 'realistic'), null);
    assert.equal(storage.getItem('unrelated_key'), 'keep-me');
  });
});

test('ghostRecorder: sampleGhostPoseAtTime interpolates via binary search, wraps heading across ±PI seam, and returns false past lap end', () => {
  // Build a multi-frame ghost that crosses the +PI / -PI seam between t=0.1s and t=0.2s
  const hBefore = Math.PI - 0.1; // ~ +3.042
  const hAfter = -Math.PI + 0.1; // ~ -3.042 (shortest arc is +0.2 rad through PI)
  const ghost = {
    version: 1,
    lapTime: 1.0,
    frames: [
      [0, 0, 0, 0, 0, 0],
      [100, 1000, 2000, Math.round(hBefore * 1000), -50, 0],
      [200, 2000, 4000, Math.round(hAfter * 1000), 50, 100],
      [500, 5000, 4000, 0, 0, 100],
      [1000, 10000, 4000, 0, 0, 0],
    ],
  };

  const out = {};
  // Midpoint between frame 1 (0.1s) and frame 2 (0.2s) -> t = 0.15s
  const okMid = sampleGhostPoseAtTime(ghost, 0.15, out);
  assert.equal(okMid, true);
  assert.equal(out.visible, true);
  assert.ok(Math.abs(out.x - 15.0) < 1e-3, `expected x=15, got ${out.x}`);
  assert.ok(Math.abs(out.z - 30.0) < 1e-3, `expected z=30, got ${out.z}`);
  assert.ok(Math.abs(out.steerAngle - 0) < 1e-3, `expected steerAngle=0, got ${out.steerAngle}`);
  assert.ok(Math.abs(out.activeAero - 0.5) < 1e-3, `expected activeAero=0.5, got ${out.activeAero}`);
  // Shortest arc across ±PI seam must be near ±PI (|heading| > 3.1), NOT 0!
  assert.ok(
    Math.abs(Math.abs(out.heading) - Math.PI) < 0.02,
    `expected heading near ±PI across seam, got ${out.heading}`,
  );

  // Quarter way between frame 3 (0.5s, x=50) and frame 4 (1.0s, x=100) -> t=0.625s -> x=62.5
  const okLater = sampleGhostPoseAtTime(ghost, 0.625, out);
  assert.equal(okLater, true);
  assert.ok(Math.abs(out.x - 62.5) < 1e-3, `expected x=62.5, got ${out.x}`);

  // Just within lapTime + 0.5 grace window still returns true
  assert.equal(sampleGhostPoseAtTime(ghost, 1.49, out), true);
  // Past lapTime + 0.5 returns false
  assert.equal(sampleGhostPoseAtTime(ghost, 1.51, out), false);
  // Negative time or missing frames returns false
  assert.equal(sampleGhostPoseAtTime(ghost, -0.01, out), false);
  assert.equal(sampleGhostPoseAtTime(null, 0.5, out), false);
});

// ============================================================================
// 2. lapDelta.js
// ============================================================================

test('lapDelta: namespaced persistence isolates track/mode pairs, supports legacy fallback, and clearAllLapDeltaTraces cleans up', () => {
  withMockStorage((storage) => {
    storage.setItem('keep_other_setting', '1');

    // Seed legacy key only -> silverstone:arcade should load it as fallback, others must NOT
    const legacyTrace = Array.from({ length: LAP_DELTA_BINS }, (_, i) => (80 * i) / LAP_DELTA_BINS);
    storage.setItem(
      LAP_DELTA_STORAGE_KEY,
      JSON.stringify({ version: 1, bestLapTime: 80.0, bestTrace: legacyTrace }),
    );

    const tArcadeLegacy = createLapDeltaTracker({ trackId: 'silverstone', physicsMode: 'arcade' });
    assert.equal(tArcadeLegacy.bestLapTime, 80.0);
    assert.ok(Array.isArray(tArcadeLegacy.bestTrace));

    const tRealEmpty = createLapDeltaTracker({ trackId: 'silverstone', physicsMode: 'realistic' });
    assert.equal(tRealEmpty.bestLapTime, null);

    const tMonzaEmpty = createLapDeltaTracker({ trackId: 'monza', physicsMode: 'arcade' });
    assert.equal(tMonzaEmpty.bestLapTime, null);

    // Commit distinct best laps in each namespace
    recordLapSample(tArcadeLegacy, 0.5, 36.0);
    assert.equal(commitCompletedLap(tArcadeLegacy, 72.0, true), true);

    recordLapSample(tRealEmpty, 0.5, 39.0);
    assert.equal(commitCompletedLap(tRealEmpty, 78.5, true), true);

    recordLapSample(tMonzaEmpty, 0.5, 31.0);
    assert.equal(commitCompletedLap(tMonzaEmpty, 62.25, true), true);

    // Reload fresh trackers and verify strict namespace isolation
    const reloadArcade = createLapDeltaTracker({ trackId: 'silverstone', physicsMode: 'arcade' });
    const reloadReal = createLapDeltaTracker({ trackId: 'silverstone', physicsMode: 'realistic' });
    const reloadMonza = createLapDeltaTracker({ trackId: 'monza', physicsMode: 'arcade' });

    assert.equal(reloadArcade.bestLapTime, 72.0);
    assert.equal(reloadReal.bestLapTime, 78.5);
    assert.equal(reloadMonza.bestLapTime, 62.25);

    // Verify live delta works against namespaced trace
    const delta = getLiveDeltaSeconds(reloadArcade, 0.5, 35.5);
    assert.ok(Number.isFinite(delta) && delta < 0, `expected negative delta, got ${delta}`);

    // clearAllLapDeltaTraces removes legacy + all 3 namespaced keys, leaves unrelated intact
    const cleared = clearAllLapDeltaTraces();
    assert.equal(cleared, 4);
    assert.equal(
      createLapDeltaTracker({ trackId: 'silverstone', physicsMode: 'arcade' }).bestLapTime,
      null,
    );
    assert.equal(
      createLapDeltaTracker({ trackId: 'silverstone', physicsMode: 'realistic' }).bestLapTime,
      null,
    );
    assert.equal(
      createLapDeltaTracker({ trackId: 'monza', physicsMode: 'arcade' }).bestLapTime,
      null,
    );
    assert.equal(storage.getItem('keep_other_setting'), '1');
  });
});

// ============================================================================
// 3. raceControl.js Time Trial mode
// ============================================================================

test('raceControl: Time Trial spawns 1 car with warm tyres, rolling start, and zero mandatory pit penalty', () => {
  const race = createRaceState({
    track: SILVERSTONE_TRACK,
    mode: 'time_trial',
    playerTeamId: 'ferrari',
    playerCompound: 'soft',
  });

  assert.equal(race.mode, 'time_trial');
  assert.equal(race.cars.length, 1);
  assert.equal(race.phase, 'racing');
  assert.ok(race.totalLaps >= 999, `expected totalLaps >= 999, got ${race.totalLaps}`);

  const player = race.cars[0];
  assert.equal(player.isPlayer, true);
  assert.equal(player.mandatoryPitLap, null);
  assert.equal(player.missedMandatoryPit, false);

  const s = player.state;
  assert.ok(s.speed > 55, `expected rolling start speed > 55 m/s, got ${s.speed}`);
  assert.equal(s.lap, 0);
  assert.equal(s.currentLapValid, true);
  assert.ok(s.tyres.maxTemp >= 70, `expected warm tyres from blankets (>=70C), got ${s.tyres.maxTemp}`);
  assert.ok(s.tyres.corners.fl.temp >= 70, `expected warm FL tyre (>=70C), got ${s.tyres.corners.fl.temp}`);
  assert.ok(s.tyres.avgLife >= 0.99, `expected fresh tyres, got ${s.tyres.avgLife}`);

  // Even on high lap numbers, stepping Time Trial never emits mandatoryPitReminder or mandatoryPitPenalty
  const bus = createSimEventBus();
  s.lap = 5;
  for (let i = 0; i < 10; i += 1) {
    stepRace(
      race,
      { throttle: 0.6, brake: 0, steer: 0, boost: false, manualAero: false },
      FIXED_DT,
      SILVERSTONE_TRACK,
      bus,
    );
  }
  const evts = bus.drain();
  assert.equal(
    evts.some((e) => e.type === 'mandatoryPitReminder' || e.type === 'mandatoryPitPenalty'),
    false,
  );
  assert.equal(player.missedMandatoryPit, false);
  assert.equal(player.state.trackLimits.penaltySeconds, 0);
});

test('raceControl: Time Trial currentLapValid flips false on track limits warning and resets true on lap crossing', () => {
  const race = createRaceState({
    track: SILVERSTONE_TRACK,
    mode: 'time_trial',
    playerTeamId: 'ferrari',
    playerCompound: 'soft',
  });
  const bus = createSimEventBus();
  const player = race.cars[0];
  const s = player.state;

  // Move player onto lap 1 at progress 0.25, far outside track edge (> widthLeft + 1.5m) at high speed
  const sample = SILVERSTONE_TRACK.sampleTrack(0.25);
  const offLat = (sample.widthLeft ?? 7.5) + 2.5;
  const offPose = SILVERSTONE_TRACK.getStartPose(0.25, offLat);
  const offProj = SILVERSTONE_TRACK.projectPoint(offPose.x, offPose.z, -1);
  s.lap = 1;
  s.lapTime = 20.0;
  s.x = offPose.x;
  s.z = offPose.z;
  s.heading = offPose.heading;
  s.speed = 45;
  s.vx = Math.sin(offPose.heading) * 45;
  s.vz = Math.cos(offPose.heading) * 45;
  s.progress = offProj.progress;
  s.trackIndex = offProj.index;
  s.lateralOffset = offProj.lateralOffset;
  s.currentLapValid = true;
  s.trackLimits.lapInvalid = false;

  stepRace(
    race,
    { throttle: 0.5, brake: 0, steer: 0, boost: false, manualAero: false },
    FIXED_DT,
    SILVERSTONE_TRACK,
    bus,
  );

  const warningEvts = bus.drain();
  assert.ok(
    warningEvts.some((e) => e.type === 'trackLimitsWarning'),
    'expected trackLimitsWarning event when driving off track',
  );
  assert.equal(s.trackLimits.lapInvalid, true);
  assert.equal(s.currentLapValid, false);

  // Now position player just before start/finish line on track centerline and cross into lap 2
  const preLinePose = SILVERSTONE_TRACK.getStartPose(0.9992, 0);
  const preProj = SILVERSTONE_TRACK.projectPoint(preLinePose.x, preLinePose.z, -1);
  s.x = preLinePose.x;
  s.z = preLinePose.z;
  s.heading = preLinePose.heading;
  s.speed = 70;
  s.vx = Math.sin(preLinePose.heading) * 70;
  s.vz = Math.cos(preLinePose.heading) * 70;
  s.progress = preProj.progress;
  s.trackIndex = preProj.index;
  s.lateralOffset = preProj.lateralOffset;
  s.trackLimits.isOutside = false;

  let crossed = false;
  for (let i = 0; i < 15; i += 1) {
    stepRace(
      race,
      { throttle: 1, brake: 0, steer: 0, boost: false, manualAero: false },
      FIXED_DT,
      SILVERSTONE_TRACK,
      bus,
    );
    if (s.lap >= 2) {
      crossed = true;
      break;
    }
  }
  assert.equal(crossed, true, 'expected player to cross start/finish line into lap 2');
  assert.equal(s.currentLapValid, true);
  assert.equal(s.trackLimits.lapInvalid, false);
});

test('raceControl: resetTimeTrialLap restores rolling start while preserving bestLapTime', () => {
  const race = createRaceState({
    track: SILVERSTONE_TRACK,
    mode: 'time_trial',
    playerTeamId: 'mclaren',
    playerCompound: 'medium',
  });
  const player = race.cars[0];
  const s = player.state;

  // Simulate mid-lap dirty state with an established personal best
  s.bestLapTime = 71.482;
  s.lap = 3;
  s.lapTime = 42.7;
  s.speed = 12;
  s.currentLapValid = false;
  s.trackLimits.lapInvalid = true;
  s.trackLimits.strikes = 2;
  s.tyres.avgLife = 0.45;
  s.damage.frontWing = 50;

  resetTimeTrialLap(race, SILVERSTONE_TRACK);

  assert.equal(race.phase, 'racing');
  assert.equal(s.bestLapTime, 71.482, 'resetTimeTrialLap must preserve bestLapTime');
  assert.equal(s.lap, 0);
  assert.equal(s.lapTime, 0);
  assert.ok(s.speed > 55, `expected rolling start speed > 55, got ${s.speed}`);
  assert.equal(s.currentLapValid, true);
  assert.equal(s.trackLimits.lapInvalid, false);
  assert.equal(s.trackLimits.strikes, 0);
  assert.ok(s.tyres.avgLife >= 0.99, `expected fresh tyres after reset, got ${s.tyres.avgLife}`);
  assert.ok(s.tyres.maxTemp >= 70, `expected warm tyres after reset, got ${s.tyres.maxTemp}`);
  assert.ok(s.tyres.corners.fl.temp >= 70, `expected warm FL tyre after reset, got ${s.tyres.corners.fl.temp}`);
  assert.equal(s.damage.frontWing, 0);
});
