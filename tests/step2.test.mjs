import test from 'node:test';
import assert from 'node:assert/strict';

import {
  SILVERSTONE_TRACK,
  AERO_ZONES,
  isOffTrackSurface,
} from '../src/game/tracks/silverstone.js';
import { createSimEventBus } from '../src/game/sim/events.js';
import {
  COMPOUND_SPECS,
  createTyreState,
  getTyreGripMultiplier,
  stepTyres,
} from '../src/game/sim/tyreModel.js';
import {
  MAX_TRACK_LIMIT_STRIKES,
  TRACK_LIMIT_PENALTY_SECONDS,
  createTrackLimitsState,
  stepTrackLimits,
} from '../src/game/sim/trackLimits.js';
import {
  FIXED_DT,
  createInitialCarState,
  setCarCompound,
  stepArcadeCar,
} from '../src/game/sim/arcadePhysics.js';

function wrapAngle(a) {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

function setCarPoseFromTrack(state, progress, lateralOffset = 0, speed = 0, headingOffset = 0) {
  const road = SILVERSTONE_TRACK.sampleTrack(progress);
  const heading = road.heading + headingOffset;
  state.x = road.x + road.forwardZ * lateralOffset;
  state.y = 0;
  state.z = road.z - road.forwardX * lateralOffset;
  state.heading = heading;
  state.speed = speed;
  state.vx = Math.sin(heading) * speed;
  state.vz = Math.cos(heading) * speed;
  state.progress = progress;
  state.lateralOffset = lateralOffset;
  state.trackIndex = -1;
  state.wallScraping = false;
  return road;
}

function computeCenterlineSteer(state) {
  const proj = SILVERSTONE_TRACK.projectPoint(state.x, state.z, state.trackIndex);
  const headingErr = wrapAngle(proj.heading - state.heading);
  const raw = headingErr * 2.2 - proj.lateralOffset * 0.06;
  return Math.max(-1, Math.min(1, raw));
}

function assertAllFinite(state, label) {
  const keys = [
    'x', 'y', 'z', 'heading', 'speed', 'vx', 'vz',
    'steerAngle', 'wheelRad', 'gear', 'rpm', 'activeAero',
    'ers', 'lateralOffset', 'progress', 'lap', 'lapTime',
    'slipAngle', 'lateralG', 'longG', 'pitch', 'roll', 'brakeHeat', 'raceTime',
  ];
  for (const k of keys) {
    assert.ok(Number.isFinite(state[k]), `${label}.${k} must be finite, got ${state[k]}`);
  }
  assert.ok(Number.isFinite(state.tyres.avgLife), `${label}.tyres.avgLife must be finite`);
  assert.ok(Number.isFinite(state.tyres.maxTemp), `${label}.tyres.maxTemp must be finite`);
  for (const corner of ['fl', 'fr', 'rl', 'rr']) {
    assert.ok(Number.isFinite(state.tyres.corners[corner].life), `${label}.${corner}.life not finite`);
    assert.ok(Number.isFinite(state.tyres.corners[corner].temp), `${label}.${corner}.temp not finite`);
  }
}

test('Silverstone Step 2 zones: start grid, gravel traps, aero zones, and pit corridor', () => {
  // Start grid (0.002) resolves to Hamilton Straight.
  const startRoad = SILVERSTONE_TRACK.sampleTrack(0.002);
  const startProj = SILVERSTONE_TRACK.projectPoint(startRoad.x, startRoad.z);
  assert.equal(startProj.cornerName, 'Hamilton Straight', `Expected Hamilton Straight at start grid, got "${startProj.cornerName}"`);
  assert.equal(startProj.outsideDistance, 0);
  assert.equal(startProj.inAeroZone, true, 'Start grid on Hamilton Straight should be inAeroZone');
  assert.equal(startProj.inPitCorridor, false, 'Centerline on start grid should not be inPitCorridor');

  // Gravel runoff at Luffield (Turn 7), Stowe (Turn 15), and Club (Turn 17).
  const gravelTurns = [
    { turn: 7, name: 'Luffield', side: 1, extra: 8.0 },
    { turn: 15, name: 'Stowe', side: 1, extra: 10.0 },
    { turn: 17, name: 'Club', side: 1, extra: 8.0 },
  ];
  for (const { turn, name, side, extra } of gravelTurns) {
    const corner = SILVERSTONE_TRACK.corners[turn - 1];
    assert.ok(corner, `Corner #${turn} (${name}) missing`);
    const road = SILVERSTONE_TRACK.sampleTrack(corner.progress);
    const lat = side === 1 ? road.widthLeft + extra : -(road.widthRight + extra);
    const px = road.x + road.forwardZ * lat;
    const pz = road.z - road.forwardX * lat;
    const proj = SILVERSTONE_TRACK.projectPoint(px, pz);
    assert.equal(proj.surface, 'gravel', `Expected gravel runoff at Turn ${turn} (${name}), got "${proj.surface}"`);
    assert.ok(proj.outsideDistance >= extra - 1.0, `Expected outsideDistance near ${extra}m, got ${proj.outsideDistance}`);
  }

  // Aero zones on Hamilton, Wellington, and Hangar straights.
  assert.ok(Array.isArray(AERO_ZONES) && AERO_ZONES.length >= 3, 'AERO_ZONES should define Silverstone straights');
  for (const [label, progress] of [
    ['Hamilton Straight (post-line)', 0.015],
    ['Hamilton Straight (pre-line)', 0.992],
    ['Wellington Straight', 0.295],
    ['Hangar Straight', 0.790],
  ]) {
    const s = SILVERSTONE_TRACK.sampleTrack(progress);
    const p = SILVERSTONE_TRACK.projectPoint(s.x, s.z);
    assert.equal(p.inAeroZone, true, `${label} (${progress}) should have inAeroZone === true`);
  }

  // Tight corner (Luffield) should not be an aero zone.
  const luffield = SILVERSTONE_TRACK.sampleTrack(SILVERSTONE_TRACK.corners[6].progress);
  assert.equal(SILVERSTONE_TRACK.projectPoint(luffield.x, luffield.z).inAeroZone, false);

  // Pit corridor on right side near pit entry/lane.
  const pitRoad = SILVERSTONE_TRACK.sampleTrack(0.96);
  const pitLat = -(pitRoad.widthRight + 4.5);
  const pitProj = SILVERSTONE_TRACK.projectPoint(
    pitRoad.x + pitRoad.forwardZ * pitLat,
    pitRoad.z - pitRoad.forwardX * pitLat,
  );
  assert.equal(pitProj.inPitCorridor, true, 'Pit entry right side should report inPitCorridor === true');

  const leftPitLat = pitRoad.widthLeft + 4.5;
  const nonPitProj = SILVERSTONE_TRACK.projectPoint(
    pitRoad.x + pitRoad.forwardZ * leftPitLat,
    pitRoad.z - pitRoad.forwardX * leftPitLat,
  );
  assert.equal(nonPitProj.inPitCorridor, false, 'Left side near pit entry should not be inPitCorridor');

  assert.equal(isOffTrackSurface('grass'), true);
  assert.equal(isOffTrackSurface('gravel'), true);
  assert.equal(isOffTrackSurface('asphalt'), false);
  assert.equal(isOffTrackSurface('kerb'), false);
  assert.equal(isOffTrackSurface('runoff'), false);
});

test('Tyre compounds, Silverstone FL wear bias, and tyreCliff grip drop + event', () => {
  assert.ok(COMPOUND_SPECS.soft && COMPOUND_SPECS.medium && COMPOUND_SPECS.hard);

  const softFresh = createTyreState('soft');
  const medFresh = createTyreState('medium');
  const hardFresh = createTyreState('hard');

  // Fresh grip ordering: soft > medium > hard (cold and at optimal operating temp).
  assert.ok(
    getTyreGripMultiplier(softFresh) > getTyreGripMultiplier(medFresh)
    && getTyreGripMultiplier(medFresh) > getTyreGripMultiplier(hardFresh),
    'Expected fresh grip soft > medium > hard',
  );

  for (const t of [softFresh, medFresh, hardFresh]) {
    for (const c of ['fl', 'fr', 'rl', 'rr']) t.corners[c].temp = 98;
    t.maxTemp = 98;
  }
  const warmSoftGrip = getTyreGripMultiplier(softFresh);
  const warmMedGrip = getTyreGripMultiplier(medFresh);
  const warmHardGrip = getTyreGripMultiplier(hardFresh);
  assert.ok(warmSoftGrip > warmMedGrip && warmMedGrip > warmHardGrip, 'Expected warm grip soft > medium > hard');

  // Cornering wear: soft degrades faster than hard, and FL wears faster than FR.
  const softTest = createTyreState('soft');
  const hardTest = createTyreState('hard');
  const bus = createSimEventBus();

  const load = { speed: 68, lateralG: 3.2, slipAngle: 0.14, brake: 0, surface: 'asphalt' };
  for (let i = 0; i < 1200; i += 1) {
    stepTyres(softTest, load, FIXED_DT, bus, i * FIXED_DT);
    stepTyres(hardTest, load, FIXED_DT, null, i * FIXED_DT);
  }

  assert.ok(
    softTest.avgLife < hardTest.avgLife,
    `Expected soft avgLife (${softTest.avgLife.toFixed(3)}) < hard avgLife (${hardTest.avgLife.toFixed(3)})`,
  );
  assert.ok(
    softTest.corners.fl.life < softTest.corners.fr.life,
    `Expected FL life (${softTest.corners.fl.life.toFixed(3)}) < FR life (${softTest.corners.fr.life.toFixed(3)})`,
  );

  // Drive soft tyres down below 30% life -> grip drops significantly and tyreCliff event emits.
  let raceTime = 20;
  let sawCliffEvent = bus.drain().some((e) => e.type === 'tyreCliff');
  for (let i = 0; i < 9000 && softTest.avgLife >= 0.22; i += 1) {
    raceTime += FIXED_DT;
    stepTyres(softTest, { speed: 75, lateralG: 3.6, slipAngle: 0.16, brake: 0.1, surface: 'asphalt' }, FIXED_DT, bus, raceTime);
    const events = bus.drain();
    if (events.some((e) => e.type === 'tyreCliff')) sawCliffEvent = true;
  }

  assert.ok(softTest.avgLife < 0.30, `Expected soft tyre avgLife < 0.30, got ${softTest.avgLife}`);
  assert.equal(sawCliffEvent, true, 'Expected tyreCliff event to be emitted below 30% life');

  // Compare worn (<30%) grip against optimal warm grip at same temperature.
  for (const c of ['fl', 'fr', 'rl', 'rr']) softTest.corners[c].temp = 98;
  softTest.maxTemp = 98;
  const cliffGrip = getTyreGripMultiplier(softTest);
  assert.ok(
    cliffGrip < warmSoftGrip - 0.12,
    `Expected noticeable cliff grip drop: cliff=${cliffGrip.toFixed(3)} vs warm=${warmSoftGrip.toFixed(3)}`,
  );
});

test('ERS deploy/harvest and Active Aero X-Mode vs Z-Mode + manual override', () => {
  // 1. Boost deploys ERS and yields higher acceleration / speed than no-boost.
  const normalCar = createInitialCarState(SILVERSTONE_TRACK, { progress: 0.725 });
  const boostCar = createInitialCarState(SILVERSTONE_TRACK, { progress: 0.725 });
  setCarPoseFromTrack(normalCar, 0.725, 0, 55, 0);
  setCarPoseFromTrack(boostCar, 0.725, 0, 55, 0);

  let sawDeployMode = false;
  for (let i = 0; i < 240; i += 1) {
    stepArcadeCar(normalCar, { throttle: 1, brake: 0, steer: computeCenterlineSteer(normalCar), boost: false }, FIXED_DT, SILVERSTONE_TRACK);
    stepArcadeCar(boostCar, { throttle: 1, brake: 0, steer: computeCenterlineSteer(boostCar), boost: true }, FIXED_DT, SILVERSTONE_TRACK);
    if (boostCar.ersMode === 'deploy') sawDeployMode = true;
  }
  assert.equal(sawDeployMode, true, 'Expected ersMode === "deploy" under boost');
  assert.ok(boostCar.ers < 0.95, `Expected ERS to drain under boost, got ${boostCar.ers}`);
  assert.ok(
    boostCar.speed > normalCar.speed + 1.0,
    `Expected boost speed (${boostCar.speed.toFixed(2)}) > normal speed (${normalCar.speed.toFixed(2)})`,
  );

  // 2. Braking harvests ERS.
  const ersBeforeBrake = boostCar.ers;
  let sawHarvestMode = false;
  for (let i = 0; i < 90; i += 1) {
    stepArcadeCar(boostCar, { throttle: 0, brake: 1, steer: 0, boost: false }, FIXED_DT, SILVERSTONE_TRACK);
    if (boostCar.ersMode === 'harvest') sawHarvestMode = true;
  }
  assert.equal(sawHarvestMode, true, 'Expected ersMode === "harvest" under braking');
  assert.ok(boostCar.ers > ersBeforeBrake, `Expected ERS to increase under braking (${boostCar.ers} vs ${ersBeforeBrake})`);

  // 3. X-Mode yields higher top speed than Z-Mode, and manual aero override works.
  const xCar = createInitialCarState(SILVERSTONE_TRACK, { progress: 0.725 });
  const zCar = createInitialCarState(SILVERSTONE_TRACK, { progress: 0.725 });
  setCarPoseFromTrack(xCar, 0.725, 0, 74, 0);
  setCarPoseFromTrack(zCar, 0.725, 0, 74, 0);
  xCar.aeroAuto = false;
  zCar.aeroAuto = false;

  for (let i = 0; i < 300; i += 1) {
    stepArcadeCar(
      xCar,
      { throttle: 1, brake: 0, steer: computeCenterlineSteer(xCar), boost: false, manualAero: true },
      FIXED_DT,
      SILVERSTONE_TRACK,
    );
    stepArcadeCar(
      zCar,
      { throttle: 1, brake: 0, steer: computeCenterlineSteer(zCar), boost: false, manualAero: false },
      FIXED_DT,
      SILVERSTONE_TRACK,
    );
  }

  assert.ok(xCar.activeAero > 0.7, `Manual aero override should engage X-Mode (got ${xCar.activeAero})`);
  assert.ok(zCar.activeAero < 0.1, `Z-Mode should keep activeAero closed (got ${zCar.activeAero})`);
  assert.ok(
    xCar.speed > zCar.speed + 2.0,
    `Expected X-Mode top speed (${xCar.speed.toFixed(2)} m/s) > Z-Mode (${zCar.speed.toFixed(2)} m/s)`,
  );

  // Manual aero should auto-close when braking.
  for (let i = 0; i < 45; i += 1) {
    stepArcadeCar(xCar, { throttle: 0, brake: 1, steer: 0, boost: false, manualAero: true }, FIXED_DT, SILVERSTONE_TRACK);
  }
  assert.ok(xCar.activeAero < 0.3, `Expected manual X-Mode to close on braking, got ${xCar.activeAero}`);
});

test('Track limits strikes (1->2->3 B&W -> 4+ +5s), invalid lap protection, pit exemption, and SimEventBus', () => {
  const bus = createSimEventBus();
  const e1 = bus.emit('testEvent', { a: 1 }, 1.0);
  const e2 = bus.emit('testEvent', { a: 2 }, 2.0);
  assert.ok(e2.id > e1.id, 'Event bus IDs must increment');
  assert.equal(bus.peekRecent(10).length, 2);
  assert.equal(bus.drain().length, 2);
  assert.equal(bus.drain().length, 0);
  bus.clear();

  // Exercise track limits state machine directly through 4 excursions.
  const tl = createTrackLimitsState();
  assert.equal(tl.maxStrikes, MAX_TRACK_LIMIT_STRIKES);
  const carMock = { speed: 45 };
  const outsideProj = { outsideDistance: 1.8, inPitCorridor: false, cornerName: 'Copse' };
  const insideProj = { outsideDistance: 0, inPitCorridor: false, cornerName: 'Copse' };
  const pitProj = { outsideDistance: 3.5, inPitCorridor: true, cornerName: 'Hamilton Straight' };

  // Pit corridor must be ignored.
  stepTrackLimits(tl, pitProj, carMock, FIXED_DT, bus, 1.0);
  assert.equal(tl.strikes, 0, 'Pit corridor excursion must not count as strike');
  assert.equal(tl.lapInvalid, false);
  assert.equal(bus.drain().length, 0);

  let t = 2.0;
  for (let strikeNum = 1; strikeNum <= 4; strikeNum += 1) {
    stepTrackLimits(tl, outsideProj, carMock, FIXED_DT, bus, t);
    t += FIXED_DT;
    // Stay outside briefly — latch must prevent double counting.
    stepTrackLimits(tl, outsideProj, carMock, FIXED_DT, bus, t);
    t += FIXED_DT;

    const events = bus.drain();
    assert.equal(tl.strikes, strikeNum, `Expected strike ${strikeNum}`);
    assert.equal(tl.lapInvalid, true, 'Lap must be marked invalid after excursion');

    if (strikeNum <= 3) {
      assert.ok(events.some((e) => e.type === 'trackLimitsWarning'), `Expected trackLimitsWarning at strike ${strikeNum}`);
      assert.equal(tl.penaltySeconds, 0);
      assert.equal(tl.blackWhiteFlag, strikeNum === 3);
    } else {
      assert.ok(events.some((e) => e.type === 'trackLimitsPenalty'), 'Expected trackLimitsPenalty at strike 4');
      assert.equal(tl.penaltySeconds, TRACK_LIMIT_PENALTY_SECONDS);
    }

    // Return inside and let cooldown expire (>2.5s) before next excursion.
    for (let k = 0; k < 180; k += 1) {
      stepTrackLimits(tl, insideProj, carMock, FIXED_DT, bus, t);
      t += FIXED_DT;
    }
  }

  // Full car simulation: invalid lap must NOT set bestLapTime, and next valid lap MUST set bestLapTime.
  const simBus = createSimEventBus();
  const car = createInitialCarState(SILVERSTONE_TRACK, { progress: 0.985 });
  setCarPoseFromTrack(car, 0.985, 0, 55, 0);
  car.lap = 1;
  car.lapTime = 65.0;
  car.trackLimits.lapInvalid = true;

  for (let i = 0; i < 200; i += 1) {
    stepArcadeCar(
      car,
      { throttle: 1, brake: 0, steer: computeCenterlineSteer(car), boost: false },
      FIXED_DT,
      SILVERSTONE_TRACK,
      simBus,
    );
    if (car.lap === 2) break;
  }
  const lap1Events = simBus.drain();
  assert.equal(car.lap, 2, 'Car should advance to lap 2');
  assert.equal(car.bestLapTime, null, 'Invalid lap must NOT become bestLapTime');
  assert.equal(car.trackLimits.lapInvalid, false, 'lapInvalid must reset for new lap');
  assert.ok(
    lap1Events.some((e) => e.type === 'lapComplete' && e.payload?.valid === false),
    'Expected lapComplete event with valid=false for invalidated lap',
  );

  // Now complete a clean lap -> bestLapTime should be recorded.
  setCarPoseFromTrack(car, 0.990, 0, 55, 0);
  car.lapTime = 72.0;
  car.trackLimits.lapInvalid = false;
  for (let i = 0; i < 200; i += 1) {
    stepArcadeCar(
      car,
      { throttle: 1, brake: 0, steer: computeCenterlineSteer(car), boost: false },
      FIXED_DT,
      SILVERSTONE_TRACK,
      simBus,
    );
    if (car.lap === 3) break;
  }
  const lap2Events = simBus.drain();
  assert.equal(car.lap, 3);
  assert.ok(car.bestLapTime !== null && car.bestLapTime > 70, `Expected valid lap to set bestLapTime, got ${car.bestLapTime}`);
  assert.ok(
    lap2Events.some((e) => e.type === 'lapComplete' && e.payload?.valid === true && e.payload?.isBest === true),
    'Expected lapComplete event with valid=true and isBest=true',
  );
});

test('Step 2 physics stability: 600 steps of harsh driving, gravel, and wall scrapes stay finite & bounded', () => {
  const bus = createSimEventBus();
  const state = createInitialCarState(SILVERSTONE_TRACK, { progress: 0.84, compound: 'soft' });
  setCarCompound(state, 'medium');
  assert.equal(state.compound, 'medium');
  assert.equal(state.tyres.compound, 'medium');

  // Start near Stowe entry at high speed to hit gravel runoff, walls, hard braking, and boost.
  setCarPoseFromTrack(state, 0.84, 0, 78, 0.15);

  for (let i = 0; i < 600; i += 1) {
    const phase = i % 150;
    const input = {
      throttle: phase < 95 ? 1 : 0,
      brake: phase >= 95 && phase < 130 ? 1 : 0,
      steer: phase < 50 ? 1 : phase < 100 ? -1 : 0.4,
      boost: phase >= 20 && phase < 60,
      manualAero: phase < 40,
    };
    stepArcadeCar(state, input, FIXED_DT, SILVERSTONE_TRACK, bus);
    assertAllFinite(state, `stress step ${i}`);

    assert.ok(state.speed >= -20 && state.speed < 115, `Speed out of bounds: ${state.speed}`);
    assert.ok(Math.abs(state.pitch) < 0.4, `Pitch out of bounds: ${state.pitch}`);
    assert.ok(Math.abs(state.roll) < 0.4, `Roll out of bounds: ${state.roll}`);
    assert.ok(Math.abs(state.slipAngle) < 2.5, `SlipAngle out of bounds: ${state.slipAngle}`);
    assert.ok(state.ers >= -0.001 && state.ers <= 1.001, `ERS out of bounds: ${state.ers}`);
    assert.ok(state.brakeHeat >= -0.001 && state.brakeHeat <= 1.001, `brakeHeat out of bounds: ${state.brakeHeat}`);
  }
});
