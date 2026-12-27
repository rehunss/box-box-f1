import test from 'node:test';
import assert from 'node:assert/strict';

import { SILVERSTONE_TRACK, isOffTrackSurface } from '../src/game/tracks/silverstone.js';
import {
  FIXED_DT,
  createInitialCarState,
  resetCarToTrack,
  stepArcadeCar,
} from '../src/game/sim/arcadePhysics.js';
import {
  createCar2026,
  setCar2026Motion,
} from '../src/borrowed/vehicle/model2026.js';

function wrapAngle(a) {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

function assertFiniteCarState(state, label = 'carState') {
  const numericKeys = [
    'x', 'y', 'z', 'heading', 'speed', 'vx', 'vz',
    'steerAngle', 'wheelRad', 'gear', 'rpm', 'activeAero',
    'ers', 'lateralOffset', 'progress', 'lap', 'lapTime',
  ];
  for (const key of numericKeys) {
    assert.ok(
      Number.isFinite(state[key]),
      `${label}.${key} must be finite, got ${state[key]}`,
    );
  }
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
  // lateralOffset > 0 is LEFT; steer < 0 turns RIGHT back to centerline.
  const raw = headingErr * 2.2 - proj.lateralOffset * 0.06;
  return Math.max(-1, Math.min(1, raw));
}

test('SILVERSTONE_TRACK.projectPoint accurately maps start/finish and key corners', () => {
  const start = SILVERSTONE_TRACK.sampleTrack(0);
  const startProj = SILVERSTONE_TRACK.projectPoint(start.x, start.z);

  const startErr = Math.hypot(startProj.x - start.x, startProj.z - start.z);
  assert.ok(startErr < 2.0, `Start/finish projection error ${startErr.toFixed(3)}m >= 2.0m`);
  assert.ok(Math.abs(startProj.lateralOffset) < 2.0, `Start lateralOffset ${startProj.lateralOffset} >= 2.0m`);
  assert.equal(startProj.surface, 'asphalt');
  assert.ok(Number.isFinite(startProj.heading), 'Start heading should be finite');
  assert.ok(typeof startProj.cornerName === 'string' && startProj.cornerName.length > 0);
  assert.ok(
    Number.isFinite(startProj.barrierLeft) && startProj.barrierLeft > startProj.widthLeft,
    `Expected barrierLeft (${startProj.barrierLeft}) > widthLeft (${startProj.widthLeft})`,
  );
  assert.ok(
    Number.isFinite(startProj.barrierRight) && startProj.barrierRight < -startProj.widthRight,
    `Expected barrierRight (${startProj.barrierRight}) < -widthRight (${-startProj.widthRight})`,
  );

  const targetCorners = ['Abbey', 'Copse', 'Maggotts', 'Stowe', 'Club'];
  for (const name of targetCorners) {
    const corner = SILVERSTONE_TRACK.corners.find((c) => c.name === name);
    assert.ok(corner, `Corner "${name}" not found in SILVERSTONE_TRACK.corners`);

    const sample = SILVERSTONE_TRACK.sampleTrack(corner.progress);
    const proj = SILVERSTONE_TRACK.projectPoint(sample.x, sample.z);
    const posErr = Math.hypot(proj.x - sample.x, proj.z - sample.z);
    const headingErr = Math.abs(wrapAngle(proj.heading - sample.heading));

    assert.ok(posErr < 2.0, `${name}: projection error ${posErr.toFixed(3)}m >= 2.0m`);
    assert.ok(Math.abs(proj.lateralOffset) < 2.0, `${name}: lateralOffset ${proj.lateralOffset} >= 2.0m`);
    assert.equal(proj.surface, 'asphalt', `${name}: centerline should be asphalt`);
    assert.ok(Number.isFinite(proj.heading) && headingErr < 0.2, `${name}: heading mismatch ${headingErr}`);
    assert.ok(
      typeof proj.cornerName === 'string' && proj.cornerName.toLowerCase().includes(name.toLowerCase()),
      `${name}: expected cornerName to mention ${name}, got "${proj.cornerName}"`,
    );
    assert.ok(proj.barrierLeft > proj.widthLeft, `${name}: invalid barrierLeft ${proj.barrierLeft}`);
    assert.ok(proj.barrierRight < -proj.widthRight, `${name}: invalid barrierRight ${proj.barrierRight}`);

    // Verify hinted projection agrees with full scan.
    const hinted = SILVERSTONE_TRACK.projectPoint(sample.x, sample.z, proj.index);
    const hintDiff = Math.hypot(hinted.x - proj.x, hinted.z - proj.z);
    assert.ok(hintDiff < 0.5, `${name}: hinted projection diverged by ${hintDiff}m`);
  }

  // Verify surface bands across lateral offsets on Hangar Straight.
  const straight = SILVERSTONE_TRACK.sampleTrack(0.77);
  const kerbProj = SILVERSTONE_TRACK.projectPoint(
    straight.x + straight.forwardZ * (straight.widthLeft + 0.6),
    straight.z - straight.forwardX * (straight.widthLeft + 0.6),
  );
  assert.equal(kerbProj.surface, 'kerb');

  const offtrackProj = SILVERSTONE_TRACK.projectPoint(
    straight.x + straight.forwardZ * (straight.widthLeft + 6.0),
    straight.z - straight.forwardX * (straight.widthLeft + 6.0),
  );
  assert.ok(isOffTrackSurface(offtrackProj.surface), `Expected off-track surface, got "${offtrackProj.surface}"`);
});

test('stepArcadeCar accelerates cleanly to high F1 speed, stays bounded, and never produces NaN', () => {
  const state = createInitialCarState(SILVERSTONE_TRACK, { progress: 0.73 });
  assertFiniteCarState(state, 'initial');
  assert.equal(state.speed, 0);

  let maxSpeed = 0;
  // Accelerate along Hangar Straight & beyond with gentle centerline tracking to stay on asphalt.
  for (let i = 0; i < 600; i += 1) {
    const steer = computeCenterlineSteer(state);
    stepArcadeCar(state, { throttle: 1, brake: 0, steer, boost: i > 300 }, FIXED_DT, SILVERSTONE_TRACK);
    assertFiniteCarState(state, `step ${i}`);
    if (state.speed > maxSpeed) maxSpeed = state.speed;
    assert.ok(state.speed < 115, `Speed ${state.speed} m/s exceeded 115 m/s bound at step ${i}`);
  }

  assert.ok(maxSpeed > 70, `Expected max speed > 70 m/s under full throttle, got ${maxSpeed.toFixed(2)} m/s`);
});

test('stepArcadeCar steers LEFT for steer=+1 (heading increases) and RIGHT for steer=-1', () => {
  const leftCar = createInitialCarState(SILVERSTONE_TRACK, { progress: 0.76 });
  setCarPoseFromTrack(leftCar, 0.76, 0, 30, 0);
  const startHeading = leftCar.heading;

  for (let i = 0; i < 30; i += 1) {
    stepArcadeCar(leftCar, { throttle: 0.4, brake: 0, steer: 1, boost: false }, FIXED_DT, SILVERSTONE_TRACK);
    assertFiniteCarState(leftCar, `left ${i}`);
  }
  const leftDelta = wrapAngle(leftCar.heading - startHeading);
  assert.ok(leftDelta > 0.05, `Expected steer=+1 to increase heading (turn LEFT), delta=${leftDelta.toFixed(4)}`);

  const rightCar = createInitialCarState(SILVERSTONE_TRACK, { progress: 0.76 });
  setCarPoseFromTrack(rightCar, 0.76, 0, 30, 0);

  for (let i = 0; i < 30; i += 1) {
    stepArcadeCar(rightCar, { throttle: 0.4, brake: 0, steer: -1, boost: false }, FIXED_DT, SILVERSTONE_TRACK);
    assertFiniteCarState(rightCar, `right ${i}`);
  }
  const rightDelta = wrapAngle(rightCar.heading - startHeading);
  assert.ok(rightDelta < -0.05, `Expected steer=-1 to decrease heading (turn RIGHT), delta=${rightDelta.toFixed(4)}`);
});

test('stepArcadeCar decelerates faster on offtrack than on asphalt', () => {
  const asphaltCar = createInitialCarState(SILVERSTONE_TRACK, { progress: 0.76 });
  const road = setCarPoseFromTrack(asphaltCar, 0.76, 0, 50, 0);

  const offtrackCar = createInitialCarState(SILVERSTONE_TRACK, { progress: 0.76 });
  // Place clearly on offtrack (> widthLeft + 3.8) but well inside barrierLeft (widthLeft + 14).
  setCarPoseFromTrack(offtrackCar, 0.76, road.widthLeft + 6.5, 50, 0);

  for (let i = 0; i < 60; i += 1) {
    stepArcadeCar(asphaltCar, { throttle: 0, brake: 0, steer: 0, boost: false }, FIXED_DT, SILVERSTONE_TRACK);
    stepArcadeCar(offtrackCar, { throttle: 0, brake: 0, steer: 0, boost: false }, FIXED_DT, SILVERSTONE_TRACK);
    assertFiniteCarState(asphaltCar, `asphalt ${i}`);
    assertFiniteCarState(offtrackCar, `offtrack ${i}`);
  }

  assert.equal(asphaltCar.surface, 'asphalt');
  assert.ok(isOffTrackSurface(offtrackCar.surface), `Expected off-track surface, got "${offtrackCar.surface}"`);
  assert.ok(
    offtrackCar.speed < asphaltCar.speed - 0.5,
    `Expected offtrack speed (${offtrackCar.speed.toFixed(2)}) < asphalt speed (${asphaltCar.speed.toFixed(2)})`,
  );
});

test('stepArcadeCar deflects cleanly inside barriers with wallScraping=true when pushed wide', () => {
  const state = createInitialCarState(SILVERSTONE_TRACK, { progress: 0.76 });
  const road = setCarPoseFromTrack(state, 0.76, roadWidthPlus(0.76, 10), 45, 0.45);
  assert.ok(road);

  let scraped = false;
  for (let i = 0; i < 120; i += 1) {
    stepArcadeCar(state, { throttle: 0.6, brake: 0, steer: 0.3, boost: false }, FIXED_DT, SILVERSTONE_TRACK);
    assertFiniteCarState(state, `barrier ${i}`);
    if (state.wallScraping) scraped = true;

    const proj = SILVERSTONE_TRACK.projectPoint(state.x, state.z, state.trackIndex);
    assert.ok(
      proj.lateralOffset <= proj.barrierLeft + 0.5,
      `Car escaped left barrier: lateralOffset=${proj.lateralOffset.toFixed(2)}, barrierLeft=${proj.barrierLeft.toFixed(2)}`,
    );
    assert.ok(
      proj.lateralOffset >= proj.barrierRight - 0.5,
      `Car escaped right barrier: lateralOffset=${proj.lateralOffset.toFixed(2)}, barrierRight=${proj.barrierRight.toFixed(2)}`,
    );
  }

  assert.ok(scraped, 'Expected wallScraping=true when driven wide into the barrier');
});

function roadWidthPlus(progress, extra) {
  return SILVERSTONE_TRACK.sampleTrack(progress).widthLeft + extra;
}

test('stepArcadeCar activates activeAero on high-speed low-curvature straights', () => {
  // Find a low-curvature point on Hangar Straight (0.74..0.81).
  let bestP = 0.76;
  let bestCurv = Infinity;
  for (let p = 0.74; p <= 0.81; p += 0.002) {
    const s = SILVERSTONE_TRACK.sampleTrack(p);
    if (Math.abs(s.curvature) < bestCurv) {
      bestCurv = Math.abs(s.curvature);
      bestP = p;
    }
  }

  const state = createInitialCarState(SILVERSTONE_TRACK, { progress: bestP });
  setCarPoseFromTrack(state, bestP, 0, 75, 0);

  let peakAero = 0;
  for (let i = 0; i < 90; i += 1) {
    const steer = computeCenterlineSteer(state);
    stepArcadeCar(state, { throttle: 1, brake: 0, steer, boost: false }, FIXED_DT, SILVERSTONE_TRACK);
    assertFiniteCarState(state, `aero ${i}`);
    if (state.activeAero > peakAero) peakAero = state.activeAero;
  }

  assert.ok(peakAero > 0.5, `Expected activeAero > 0.5 on high-speed straight, got ${peakAero.toFixed(3)}`);

  // Braking should close active aero back down.
  for (let i = 0; i < 60; i += 1) {
    stepArcadeCar(state, { throttle: 0, brake: 1, steer: 0, boost: false }, FIXED_DT, SILVERSTONE_TRACK);
  }
  assert.ok(state.activeAero < peakAero, `Expected activeAero to decrease under braking (${state.activeAero} vs ${peakAero})`);
});

test('stepArcadeCar increments lap cleanly when crossing progress 0.99 -> 0.01 moving forward', () => {
  const state = createInitialCarState(SILVERSTONE_TRACK, { progress: 0.992 });
  setCarPoseFromTrack(state, 0.992, 0, 55, 0);
  state.lap = 1;
  state.lapTime = 42.0;

  let crossed = false;
  for (let i = 0; i < 180; i += 1) {
    const steer = computeCenterlineSteer(state);
    stepArcadeCar(state, { throttle: 1, brake: 0, steer, boost: false }, FIXED_DT, SILVERSTONE_TRACK);
    assertFiniteCarState(state, `lap ${i}`);
    if (state.progress > 0.005 && state.progress < 0.1) {
      crossed = true;
      break;
    }
  }

  assert.ok(crossed, `Expected car to cross start/finish line, final progress=${state.progress}`);
  assert.equal(state.lap, 2, `Expected lap to increment to 2, got ${state.lap}`);
  assert.ok(state.lastLapTime !== null && state.lastLapTime > 40, `Expected recorded lastLapTime > 40s, got ${state.lastLapTime}`);
  assert.equal(state.bestLapTime, state.lastLapTime);
  assert.ok(state.lapTime < 5, `Expected lapTime reset after crossing, got ${state.lapTime}`);

  // Verify reversing backwards across 0.002 -> 0.998 does NOT increment lap.
  const revCar = createInitialCarState(SILVERSTONE_TRACK, { progress: 0.002 });
  setCarPoseFromTrack(revCar, 0.002, 0, -10, 0);
  revCar.lap = 1;
  for (let i = 0; i < 120; i += 1) {
    stepArcadeCar(revCar, { throttle: 0, brake: 1, steer: 0, boost: false }, FIXED_DT, SILVERSTONE_TRACK);
  }
  assert.equal(revCar.lap, 1, `Reversing over start/finish must not increment lap, got ${revCar.lap}`);
});

test('resetCarToTrack restores zero velocity and places car on centerline', () => {
  const state = createInitialCarState(SILVERSTONE_TRACK, { progress: 0.4 });
  setCarPoseFromTrack(state, 0.4, 8.5, 42, 0.35);
  state.steerAngle = 0.25;
  state.wallScraping = true;

  resetCarToTrack(state, SILVERSTONE_TRACK);
  assertFiniteCarState(state, 'after reset');

  assert.equal(state.speed, 0);
  assert.equal(state.vx, 0);
  assert.equal(state.vz, 0);
  assert.equal(state.steerAngle, 0);
  assert.equal(state.wallScraping, false);

  const proj = SILVERSTONE_TRACK.projectPoint(state.x, state.z);
  assert.ok(
    Math.abs(proj.lateralOffset) < 0.5,
    `Expected |lateralOffset| < 0.5 after reset, got ${proj.lateralOffset.toFixed(3)}`,
  );
});

test('createCar2026 and setCar2026Motion run cleanly in Node with enableSteeringOled true and false', () => {
  assert.equal(typeof document, 'undefined', 'Test must run in Node without DOM document');

  for (const enableSteeringOled of [true, false]) {
    const car = createCar2026({ team: 'ferrari', number: 16, compound: 'soft', enableSteeringOled });
    assert.ok(car && car.isObject3D, `Expected Three.js Object3D when enableSteeringOled=${enableSteeringOled}`);

    assert.doesNotThrow(() => {
      setCar2026Motion(car, 1.25, 0.14, {
        activeAero: 1,
        ersFlash: 0.6,
        gear: 7,
        speed: 318,
        rpm: 0.91,
        ers: 0.82,
        updateOled: true,
      });
      setCar2026Motion(car, 2.5, -0.08, {
        activeAero: 0,
        ersFlash: 0,
        gear: 4,
        speed: 175,
        rpm: 0.64,
        ers: 0.5,
        updateOled: false,
      });
    }, `setCar2026Motion threw with enableSteeringOled=${enableSteeringOled}`);
  }
});
