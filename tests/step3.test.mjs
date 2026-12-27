import test from 'node:test';
import assert from 'node:assert/strict';

import { SILVERSTONE_TRACK } from '../src/game/tracks/silverstone.js';
import { createSimEventBus } from '../src/game/sim/events.js';
import {
  FIXED_DT,
  createInitialCarState,
  interpolateCarPose,
} from '../src/game/sim/arcadePhysics.js';
import {
  ROSTER_2026,
  getRosterEntry,
  buildRaceGridRoster,
} from '../src/game/sim/roster.js';
import {
  DEFAULT_TOTAL_LAPS,
  START_GANTRY_DISTANCE,
  createRaceState,
  stepRace,
  getRaceClassification,
  restartRace,
  interpolateRacePoses,
} from '../src/game/sim/raceControl.js';

function wrapAngle(a) {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

function computeCenterlineSteer(state) {
  const proj = SILVERSTONE_TRACK.projectPoint(state.x, state.z, state.trackIndex);
  const headingErr = wrapAngle(proj.heading - state.heading);
  const raw = headingErr * 2.2 - proj.lateralOffset * 0.06;
  return Math.max(-1, Math.min(1, raw));
}

function setCarPoseFromTrack(state, progress, lateralOffset = 0, speed = 0) {
  const road = SILVERSTONE_TRACK.sampleTrack(progress);
  state.x = road.x + road.forwardZ * lateralOffset;
  state.y = 0;
  state.z = road.z - road.forwardX * lateralOffset;
  state.heading = road.heading;
  state.speed = speed;
  state.vx = Math.sin(road.heading) * speed;
  state.vz = Math.cos(road.heading) * speed;
  state.progress = progress;
  state.lateralOffset = lateralOffset;
  state.trackIndex = -1;
  state.prevX = state.x;
  state.prevZ = state.z;
  state.prevHeading = state.heading;
  state.renderX = state.x;
  state.renderZ = state.z;
  state.renderHeading = state.heading;
}

test('Step 3 roster & 22-car staggered Silverstone grid setup', () => {
  assert.equal(DEFAULT_TOTAL_LAPS, 5);
  assert.equal(START_GANTRY_DISTANCE, 184);
  assert.equal(ROSTER_2026.length, 22, 'Expected 22 drivers in ROSTER_2026');

  const teamIds = new Set(ROSTER_2026.map((r) => r.teamId));
  const codes = new Set(ROSTER_2026.map((r) => r.code));
  const numbers = new Set(ROSTER_2026.map((r) => r.number));
  assert.equal(teamIds.size, 11, 'Expected 11 unique teamIds');
  assert.equal(codes.size, 22, 'Expected 22 unique 3-letter codes');
  assert.equal(numbers.size, 22, 'Expected 22 unique driver numbers');

  const ferrari = getRosterEntry('ferrari');
  assert.equal(ferrari.code, 'LEC');
  assert.equal(ferrari.number, 16);

  const customGrid = buildRaceGridRoster('mclaren', 4);
  assert.equal(customGrid.length, 22);
  const players = customGrid.filter((g) => g.isPlayer);
  assert.equal(players.length, 1);
  assert.equal(players[0].teamId, 'mclaren');
  assert.equal(players[0].gridPosition, 4);

  const race = createRaceState({
    track: SILVERSTONE_TRACK,
    playerTeamId: 'ferrari',
    playerGridPosition: 6,
    totalLaps: 5,
    seed: 42,
  });

  assert.equal(race.phase, 'countdown');
  assert.equal(race.lightsOn, 0);
  assert.equal(race.cars.length, 22);
  assert.equal(race.cars[race.playerIndex].isPlayer, true);
  assert.equal(race.cars[race.playerIndex].gridPosition, 6);
  assert.equal(race.cars[race.playerIndex].teamId, 'ferrari');

  // Verify staggered grid spacing and zero overlapping cars.
  for (let i = 0; i < race.cars.length; i += 1) {
    const a = race.cars[i].state;
    const projA = SILVERSTONE_TRACK.projectPoint(a.x, a.z);
    assert.ok(
      Math.abs(Math.abs(projA.lateralOffset) - 3.2) < 1.0,
      `Grid slot ${i + 1} lateral offset should be near +/-3.2m, got ${projA.lateralOffset.toFixed(2)}m`,
    );

    for (let j = i + 1; j < race.cars.length; j += 1) {
      const b = race.cars[j].state;
      const dist = Math.hypot(a.x - b.x, a.z - b.z);
      assert.ok(dist > 4.5, `Grid cars ${i + 1} and ${j + 1} overlap or too close: ${dist.toFixed(2)}m`);
    }
  }
});

test('5-red-lights countdown sequence, safe revving, lightsOut, and jump-start penalty', () => {
  // 1. Safe revving during countdown holds car on grid with no penalty and transitions 0->1->2->3->4->5->0.
  const race = createRaceState({ playerGridPosition: 6, seed: 42 });
  const bus = createSimEventBus();
  const player = race.cars[race.playerIndex].state;
  const startX = player.x;
  const startZ = player.z;

  const seenLights = new Set([race.lightsOn]);
  let maxCountdownRpm = 0;
  let sawLightsOut = false;
  let sawJumpStart = false;

  for (let step = 0; step < 500; step += 1) {
    const wasCountdown = race.phase === 'countdown';
    stepRace(race, { throttle: 0.75, brake: 0, steer: 0, boost: false }, FIXED_DT, SILVERSTONE_TRACK, bus);
    seenLights.add(race.lightsOn);

    if (wasCountdown && race.phase === 'countdown') {
      assert.ok(Math.hypot(player.x - startX, player.z - startZ) < 0.05, 'Car must stay locked on grid during countdown');
      assert.equal(player.speed, 0, 'Car speed must stay 0 while held on grid');
      if (player.rpm > maxCountdownRpm) maxCountdownRpm = player.rpm;
    }

    for (const ev of bus.drain()) {
      if (ev.type === 'lightsOut') sawLightsOut = true;
      if (ev.type === 'jumpStart') sawJumpStart = true;
    }

    if (race.phase === 'racing') break;
  }

  assert.equal(race.phase, 'racing', 'Countdown must transition to racing');
  assert.equal(race.lightsOn, 0, 'lightsOn must reset to 0 at lights out');
  for (const n of [0, 1, 2, 3, 4, 5]) {
    assert.ok(seenLights.has(n), `Expected countdown to pass through lightsOn=${n}`);
  }
  assert.ok(maxCountdownRpm > 0.4, `Expected revving during countdown to raise rpm, got ${maxCountdownRpm}`);
  assert.equal(sawLightsOut, true, 'Expected lightsOut event on race start');
  assert.equal(sawJumpStart, false, 'Revving with throttle must NOT trigger jumpStart');
  assert.equal(player.trackLimits.penaltySeconds, 0, 'Safe revving must incur 0 penalty seconds');

  // 2. Pressing boost early during red lights triggers jumpStart + +5s penalty (once).
  const jumpRace = createRaceState({ playerGridPosition: 6, seed: 42 });
  const jumpBus = createSimEventBus();
  let jumpEvents = 0;

  // Step until at least 1 red light is illuminated.
  for (let step = 0; step < 120 && jumpRace.lightsOn < 1; step += 1) {
    stepRace(jumpRace, { throttle: 0, brake: 0, steer: 0, boost: false }, FIXED_DT, SILVERSTONE_TRACK, jumpBus);
  }
  assert.ok(jumpRace.lightsOn >= 1 && jumpRace.phase === 'countdown');

  // Press boost early for several frames.
  for (let step = 0; step < 20; step += 1) {
    stepRace(jumpRace, { throttle: 1, brake: 0, steer: 0, boost: true }, FIXED_DT, SILVERSTONE_TRACK, jumpBus);
    for (const ev of jumpBus.drain()) {
      if (ev.type === 'jumpStart') jumpEvents += 1;
    }
  }

  const jumpPlayer = jumpRace.cars[jumpRace.playerIndex].state;
  assert.equal(jumpEvents, 1, `Expected exactly 1 jumpStart event, got ${jumpEvents}`);
  assert.equal(jumpPlayer.trackLimits.penaltySeconds, 5, 'Expected +5s jump start penalty');
});

test('Headless 11-car AI race simulation (45+ seconds): zero NaNs, AI progress, safe collisions, valid standings', () => {
  const race = createRaceState({
    track: SILVERSTONE_TRACK,
    playerTeamId: 'ferrari',
    playerGridPosition: 6,
    totalLaps: 5,
    seed: 101,
  });
  const bus = createSimEventBus();

  // Advance past countdown.
  for (let i = 0; i < 450 && race.phase === 'countdown'; i += 1) {
    stepRace(race, { throttle: 0.65, brake: 0, steer: 0, boost: false }, FIXED_DT, SILVERSTONE_TRACK, bus);
  }
  assert.equal(race.phase, 'racing');
  bus.drain();

  // Simulate 55 seconds (3300 fixed steps) of 11-car racing from standing start.
  const playerCar = race.cars[race.playerIndex];
  for (let step = 0; step < 3300; step += 1) {
    const steer = computeCenterlineSteer(playerCar.state);
    stepRace(
      race,
      { throttle: 0.85, brake: 0, steer, boost: false },
      FIXED_DT,
      SILVERSTONE_TRACK,
      bus,
    );

    for (const car of race.cars) {
      const s = car.state;
      assert.ok(Number.isFinite(s.x) && Number.isFinite(s.z), `NaN position on ${car.code} at step ${step}`);
      assert.ok(Number.isFinite(s.heading) && Number.isFinite(s.speed), `NaN kinematics on ${car.code} at step ${step}`);
      assert.ok(Number.isFinite(car.totalProgress), `NaN totalProgress on ${car.code} at step ${step}`);
      assert.ok(s.speed >= -25 && s.speed < 115, `Speed explosion on ${car.code}: ${s.speed} m/s at step ${step}`);
    }
  }

  // Verify all 21 AI cars made substantial forward progress around Silverstone.
  for (const car of race.cars) {
    if (!car.isPlayer) {
      assert.ok(
        car.totalProgress > 0.36,
        `AI car ${car.code} stalled: totalProgress=${car.totalProgress.toFixed(3)}`,
      );
    }
  }

  // Verify classification is sorted P1..P22 with non-negative gaps and intervals.
  const standings = getRaceClassification(race);
  assert.equal(standings.length, 22);
  assert.equal(standings[0].position, 1);
  assert.equal(standings[0].gapToLeader, 0);

  for (let i = 0; i < standings.length; i += 1) {
    const row = standings[i];
    assert.equal(row.position, i + 1);
    assert.ok(Number.isFinite(row.gapToLeader) && row.gapToLeader >= 0, `Invalid gapToLeader on P${row.position}: ${row.gapToLeader}`);
    assert.ok(Number.isFinite(row.interval) && row.interval >= 0, `Invalid interval on P${row.position}: ${row.interval}`);
    if (i > 0) {
      assert.ok(
        row.totalProgress <= standings[i - 1].totalProgress + 1e-6,
        `Standings out of order at P${row.position}: ${row.totalProgress} > ${standings[i - 1].totalProgress}`,
      );
    }
  }
});

test('Render pose interpolation (interpolateCarPose & interpolateRacePoses) handles alpha 0, 0.5, 1 and +/-PI wrap', () => {
  const state = createInitialCarState(SILVERSTONE_TRACK, { progress: 0.1 });
  state.prevX = 10;
  state.prevZ = 20;
  state.prevHeading = Math.PI - 0.1;
  state.prevPitch = -0.04;
  state.prevRoll = 0.06;

  state.x = 20;
  state.z = 40;
  state.heading = -Math.PI + 0.1;
  state.pitch = 0.04;
  state.roll = -0.06;

  interpolateCarPose(state, 0);
  assert.equal(state.renderX, 10);
  assert.equal(state.renderZ, 20);
  assert.ok(Math.abs(wrapAngle(state.renderHeading - state.prevHeading)) < 1e-6);

  interpolateCarPose(state, 1);
  assert.equal(state.renderX, 20);
  assert.equal(state.renderZ, 40);
  assert.ok(Math.abs(wrapAngle(state.renderHeading - state.heading)) < 1e-6);

  interpolateCarPose(state, 0.5);
  assert.ok(Math.abs(state.renderX - 15) < 1e-6);
  assert.ok(Math.abs(state.renderZ - 30) < 1e-6);
  assert.ok(Math.abs(state.renderPitch) < 1e-6);
  assert.ok(Math.abs(state.renderRoll) < 1e-6);
  // Across +/-PI seam, midpoint between (PI - 0.1) and (-PI + 0.1) must be near +/-PI, NOT 0!
  assert.ok(
    Math.abs(Math.abs(wrapAngle(state.renderHeading)) - Math.PI) < 1e-5,
    `Expected heading wrap midpoint near +/-PI, got ${state.renderHeading}`,
  );

  // Verify interpolateRacePoses and restartRace work cleanly across all 11 cars.
  const race = createRaceState({ seed: 7 });
  interpolateRacePoses(race, 0.5);
  for (const car of race.cars) {
    assert.ok(Number.isFinite(car.state.renderX) && Number.isFinite(car.state.renderHeading));
  }

  race.phase = 'finished';
  race.lightsOn = 5;
  restartRace(race);
  assert.equal(race.phase, 'countdown');
  assert.equal(race.lightsOn, 0);
});

test('Race finish flow: crossing final lap transitions phase to finished and emits raceFinish', () => {
  const race = createRaceState({ totalLaps: 2, playerGridPosition: 1, seed: 42 });
  const bus = createSimEventBus();

  // Advance past countdown.
  for (let i = 0; i < 450 && race.phase === 'countdown'; i += 1) {
    stepRace(race, { throttle: 0.5, brake: 0, steer: 0, boost: false }, FIXED_DT, SILVERSTONE_TRACK, bus);
  }
  assert.equal(race.phase, 'racing');
  bus.drain();

  // Position player near finish line on final lap (lap 2 of 2).
  const player = race.cars[race.playerIndex];
  setCarPoseFromTrack(player.state, 0.992, 0, 58);
  player.state.lap = 2;
  player.state.lapTime = 60.0;
  player.totalProgress = 1.992;

  let sawRaceFinish = false;
  for (let step = 0; step < 180 && race.phase !== 'finished'; step += 1) {
    const steer = computeCenterlineSteer(player.state);
    stepRace(race, { throttle: 1, brake: 0, steer, boost: false }, FIXED_DT, SILVERSTONE_TRACK, bus);
    for (const ev of bus.drain()) {
      if (ev.type === 'raceFinish') sawRaceFinish = true;
    }
  }

  assert.equal(race.phase, 'finished', `Expected race.phase === "finished", got "${race.phase}"`);
  assert.equal(player.finished, true, 'Player car must be marked finished');
  assert.ok(player.finishTime !== null && player.finishTime > 0, `Expected positive finishTime, got ${player.finishTime}`);
  assert.equal(sawRaceFinish, true, 'Expected raceFinish event to be emitted');
});
