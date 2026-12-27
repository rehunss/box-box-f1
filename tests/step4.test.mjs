import test from 'node:test';
import assert from 'node:assert/strict';

import { SILVERSTONE_TRACK } from '../src/game/tracks/silverstone.js';
import { createSimEventBus } from '../src/game/sim/events.js';
import { FIXED_DT } from '../src/game/sim/arcadePhysics.js';
import { DIFFICULTY_PRESETS } from '../src/game/sim/aiDriver.js';
import {
  createRaceState,
  stepRace,
  getRaceClassification,
  getMiniMapCars,
} from '../src/game/sim/raceControl.js';
import {
  createCar2026,
  setCar2026Motion,
} from '../src/borrowed/vehicle/model2026.js';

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

test('Steering wheel direction fix: turning RIGHT rotates clockwise (z > 0), LEFT counter-clockwise (z < 0)', () => {
  const car = createCar2026({ team: 'ferrari', number: 16, compound: 'soft', enableSteeringOled: true });
  const steeringWheel = car.getObjectByName('cockpit-steering');
  assert.ok(steeringWheel, 'Expected cockpit-steering mesh group on 2026 car');

  // steerRadians < 0 is turning RIGHT -> rotation.z must be positive (clockwise from driver eye looking along +Z).
  setCar2026Motion(car, 0, -0.3, { updateOled: false });
  assert.ok(
    steeringWheel.rotation.z > 0.5,
    `Expected turning RIGHT (steer=-0.3) to set rotation.z > 0, got ${steeringWheel.rotation.z}`,
  );

  // steerRadians > 0 is turning LEFT -> rotation.z must be negative (counter-clockwise from driver eye).
  setCar2026Motion(car, 0, 0.3, { updateOled: false });
  assert.ok(
    steeringWheel.rotation.z < -0.5,
    `Expected turning LEFT (steer=+0.3) to set rotation.z < 0, got ${steeringWheel.rotation.z}`,
  );

  // Neutral steering centers wheel.
  setCar2026Motion(car, 0, 0, { updateOled: false });
  assert.ok(Math.abs(steeringWheel.rotation.z) < 1e-6, `Expected centered wheel near 0, got ${steeringWheel.rotation.z}`);
});

test('Difficulty presets: rookie < pro < chaos paceScale and chaos AI outpaces rookie AI over 25s', () => {
  assert.ok(DIFFICULTY_PRESETS.rookie && DIFFICULTY_PRESETS.pro && DIFFICULTY_PRESETS.chaos);
  assert.ok(
    DIFFICULTY_PRESETS.rookie.paceScale < DIFFICULTY_PRESETS.pro.paceScale
    && DIFFICULTY_PRESETS.pro.paceScale < DIFFICULTY_PRESETS.chaos.paceScale,
    `Expected rookie < pro < chaos paceScale, got ${DIFFICULTY_PRESETS.rookie.paceScale}, ${DIFFICULTY_PRESETS.pro.paceScale}, ${DIFFICULTY_PRESETS.chaos.paceScale}`,
  );

  function simulateDifficulty(difficulty) {
    const race = createRaceState({
      track: SILVERSTONE_TRACK,
      playerTeamId: 'ferrari',
      playerGridPosition: 11,
      difficulty,
      seed: 42,
    });
    assert.equal(race.difficulty, difficulty);

    // Advance through countdown.
    for (let i = 0; i < 450 && race.phase === 'countdown'; i += 1) {
      stepRace(race, { throttle: 0.5, brake: 0, steer: 0, boost: false }, FIXED_DT, SILVERSTONE_TRACK);
    }
    assert.equal(race.phase, 'racing');

    // Run 25 seconds (1500 fixed steps).
    const player = race.cars[race.playerIndex];
    for (let i = 0; i < 1500; i += 1) {
      stepRace(
        race,
        { throttle: 0.85, brake: 0, steer: computeCenterlineSteer(player.state), boost: false },
        FIXED_DT,
        SILVERSTONE_TRACK,
      );
    }

    const aiProgresses = race.cars.filter((c) => !c.isPlayer).map((c) => c.totalProgress);
    const avg = aiProgresses.reduce((a, b) => a + b, 0) / aiProgresses.length;
    const max = Math.max(...aiProgresses);
    return { avg, max };
  }

  const rookie = simulateDifficulty('rookie');
  const chaos = simulateDifficulty('chaos');

  assert.ok(
    chaos.avg > rookie.avg,
    `Expected chaos AI avg progress (${chaos.avg.toFixed(4)}) > rookie (${rookie.avg.toFixed(4)})`,
  );
  assert.ok(
    chaos.max > rookie.max,
    `Expected chaos AI leader progress (${chaos.max.toFixed(4)}) > rookie (${rookie.max.toFixed(4)})`,
  );
});

test('3-sector split timing (S1/S2/S3 purple/green/yellow), positionDelta, and getMiniMapCars', () => {
  const race = createRaceState({
    track: SILVERSTONE_TRACK,
    playerTeamId: 'ferrari',
    playerGridPosition: 1,
    totalLaps: 3,
    seed: 42,
  });
  const bus = createSimEventBus();

  // Advance past countdown.
  for (let i = 0; i < 450 && race.phase === 'countdown'; i += 1) {
    stepRace(race, { throttle: 0.5, brake: 0, steer: 0, boost: false }, FIXED_DT, SILVERSTONE_TRACK, bus);
  }
  assert.equal(race.phase, 'racing');

  const player = race.cars[race.playerIndex];
  const validStatuses = new Set(['purple', 'green', 'yellow']);

  // Helper to drive player cleanly across a target progress threshold after >2.5s elapsed.
  function driveAcross(startProgress, targetCheck) {
    setCarPoseFromTrack(player.state, startProgress, 0, 50);
    for (let i = 0; i < 240; i += 1) {
      stepRace(
        race,
        { throttle: 0.9, brake: 0, steer: computeCenterlineSteer(player.state), boost: false },
        FIXED_DT,
        SILVERSTONE_TRACK,
        bus,
      );
      if (targetCheck()) break;
    }
  }

  // S1 crossing: progress crosses 0.333 (make sure >2.2s elapsed first).
  for (let i = 0; i < 150; i += 1) {
    stepRace(race, { throttle: 0.7, brake: 0, steer: computeCenterlineSteer(player.state), boost: false }, FIXED_DT, SILVERSTONE_TRACK, bus);
  }
  driveAcross(0.325, () => player.sectors[0].time !== null);
  assert.ok(player.sectors[0].time !== null && player.sectors[0].time > 2.0, `Expected valid S1 time, got ${player.sectors[0].time}`);
  assert.ok(validStatuses.has(player.sectors[0].status), `Invalid S1 status: ${player.sectors[0].status}`);

  // S2 crossing: progress crosses 0.667 after >2.2s.
  for (let i = 0; i < 140; i += 1) {
    stepRace(race, { throttle: 0.5, brake: 0, steer: computeCenterlineSteer(player.state), boost: false }, FIXED_DT, SILVERSTONE_TRACK, bus);
  }
  driveAcross(0.658, () => player.sectors[1].time !== null);
  assert.ok(player.sectors[1].time !== null && player.sectors[1].time > 2.0, `Expected valid S2 time, got ${player.sectors[1].time}`);
  assert.ok(validStatuses.has(player.sectors[1].status), `Invalid S2 status: ${player.sectors[1].status}`);

  // S3 crossing: finish line (0.99 -> 0.01) after >2.2s.
  for (let i = 0; i < 140; i += 1) {
    stepRace(race, { throttle: 0.5, brake: 0, steer: computeCenterlineSteer(player.state), boost: false }, FIXED_DT, SILVERSTONE_TRACK, bus);
  }
  driveAcross(0.990, () => player.sectors[2].time !== null);
  assert.ok(player.sectors[2].time !== null && player.sectors[2].time > 2.0, `Expected valid S3 time, got ${player.sectors[2].time}`);
  assert.ok(validStatuses.has(player.sectors[2].status), `Invalid S3 status: ${player.sectors[2].status}`);

  // Verify getMiniMapCars returns 22 cars with finite coordinates and exactly 1 player.
  const miniCars = getMiniMapCars(race);
  assert.equal(miniCars.length, 22, 'Expected 22 cars from getMiniMapCars');
  assert.equal(miniCars.filter((c) => c.isPlayer).length, 1, 'Expected exactly 1 player in getMiniMapCars');
  for (const mc of miniCars) {
    assert.ok(typeof mc.id === 'string' && mc.id.length > 0);
    assert.ok(typeof mc.teamId === 'string' && mc.teamId.length > 0);
    assert.ok(Number.isFinite(mc.x) && Number.isFinite(mc.z) && Number.isFinite(mc.heading), `Non-finite minimap coords on ${mc.id}`);
    assert.ok(Number.isInteger(mc.position) && mc.position >= 1 && mc.position <= 22, `Invalid position ${mc.position}`);
  }

  // Verify classification rows include numeric positionDelta.
  const standings = getRaceClassification(race);
  for (const row of standings) {
    assert.ok(Number.isFinite(row.positionDelta), `Expected numeric positionDelta on ${row.code}`);
  }
});

test('Grid slot selection: P1, P11, and P22 place player accurately with zero car overlap', () => {
  const configs = [
    { slot: 1, difficulty: 'rookie' },
    { slot: 11, difficulty: 'pro' },
    { slot: 22, difficulty: 'chaos' },
  ];

  for (const { slot, difficulty } of configs) {
    const race = createRaceState({
      track: SILVERSTONE_TRACK,
      playerTeamId: 'mclaren',
      playerGridPosition: slot,
      difficulty,
      seed: 42,
    });

    assert.equal(race.difficulty, difficulty);
    assert.equal(race.cars.length, 22);
    const player = race.cars[race.playerIndex];
    assert.equal(player.isPlayer, true);
    assert.equal(player.teamId, 'mclaren');
    assert.equal(player.gridPosition, slot, `Expected player at grid slot ${slot}, got ${player.gridPosition}`);

    for (let i = 0; i < race.cars.length; i += 1) {
      for (let j = i + 1; j < race.cars.length; j += 1) {
        const a = race.cars[i].state;
        const b = race.cars[j].state;
        const dist = Math.hypot(a.x - b.x, a.z - b.z);
        assert.ok(dist > 4.5, `Grid overlap at slot=${slot}: cars ${i + 1} & ${j + 1} dist=${dist.toFixed(2)}m`);
      }
    }
  }
});
