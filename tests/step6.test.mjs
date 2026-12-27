import test from 'node:test';
import assert from 'node:assert/strict';

import { SILVERSTONE_TRACK } from '../src/game/tracks/silverstone.js';
import { SILVERSTONE_PIT_LANE } from '../src/game/tracks/silverstonePitLane.js';
import { createSimEventBus } from '../src/game/sim/events.js';
import { FIXED_DT } from '../src/game/sim/arcadePhysics.js';
import {
  createRaceState,
  stepRace,
  selectNextPitCompound,
  triggerPlayerPitAction,
  forceEnterPlayerPitStop,
} from '../src/game/sim/raceControl.js';
import { createCar2026 } from '../src/borrowed/vehicle/model2026.js';
import { createRadioDirector } from '../src/game/comedy/radioDirector.js';
import { createSoundEngine } from '../src/game/audio/soundEngine.js';

function wrapAngle(a) {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

function advancePastCountdown(race, bus = null) {
  for (let i = 0; i < 450 && race.phase === 'countdown'; i += 1) {
    stepRace(race, { throttle: 0.6, brake: 0, steer: 0, boost: false }, FIXED_DT, SILVERSTONE_TRACK, bus);
  }
  assert.equal(race.phase, 'racing');
  if (bus) bus.drain();
}

test('Fix #1 (Pit Stop Lap Counting): pitting from Lap 2 -> Abbey exit increments lap 2->3 monotonically', () => {
  const race = createRaceState({
    playerTeamId: 'ferrari',
    playerCompound: 'soft',
    playerGridPosition: 1,
    totalLaps: 5,
    seed: 42,
  });
  const bus = createSimEventBus();
  advancePastCountdown(race, bus);

  const player = race.cars[race.playerIndex];
  const road = SILVERSTONE_TRACK.sampleTrack(0.918);
  const lat = -(road.widthRight + 1.2);
  player.state.lap = 2;
  player.state.lapTime = 64.0;
  player.state.x = road.x + road.forwardZ * lat;
  player.state.z = road.z - road.forwardX * lat;
  player.state.heading = road.heading;
  player.state.speed = 20;
  player.state.vx = Math.sin(road.heading) * 20;
  player.state.vz = Math.cos(road.heading) * 20;
  player.state.progress = 0.918;
  player.state.trackIndex = -1;
  player.totalProgress = 1.918;
  player.pitState.pitRequested = true;
  selectNextPitCompound(race, 'medium');

  let enteredPit = false;
  let sawLapComplete = false;
  let lastTriggeredCorner = -1;
  let prevTotalProgress = player.totalProgress;

  for (let i = 0; i < 3600; i += 1) {
    stepRace(race, { throttle: 0.9, brake: 0, steer: 0, boost: false }, FIXED_DT, SILVERSTONE_TRACK, bus);

    if (player.pitState.phase !== 'none') enteredPit = true;
    if (player.pitState.phase === 'servicing') {
      const idx = player.pitState.activeCornerIndex;
      const cur = player.pitState.cursor;
      if (idx !== lastTriggeredCorner && idx < 4 && cur >= 0.40 && cur <= 0.60) {
        triggerPlayerPitAction(race, bus);
        lastTriggeredCorner = idx;
      }
    }

    for (const ev of bus.drain()) {
      if (ev.type === 'lapComplete') sawLapComplete = true;
    }

    // totalProgress must never drop back a lap during pit lane transit!
    assert.ok(
      player.totalProgress >= prevTotalProgress - 0.02,
      `totalProgress dropped backwards in pit lane: ${prevTotalProgress.toFixed(4)} -> ${player.totalProgress.toFixed(4)} (phase=${player.pitState.phase}, lap=${player.state.lap})`,
    );
    prevTotalProgress = Math.max(prevTotalProgress, player.totalProgress);

    if (enteredPit && player.pitState.phase === 'none' && player.pitState.pitStopsCompleted >= 1) {
      break;
    }
  }

  assert.equal(enteredPit, true, 'Player should have entered pit lane at Vale');
  assert.equal(player.pitState.phase, 'none', 'Player should have exited pit lane cleanly at Abbey');
  assert.equal(player.pitState.pitStopsCompleted, 1);
  assert.equal(player.state.lap, 3, `Expected lap to increment 2 -> 3 through pit lane, got ${player.state.lap}`);
  assert.ok(player.state.lastLapTime !== null && player.state.lastLapTime > 60, `Expected recorded lastLapTime > 60s, got ${player.state.lastLapTime}`);
  assert.equal(sawLapComplete, true, 'Expected lapComplete event when crossing S/F inside pit lane');
  assert.ok(player.totalProgress > 2.05, `Expected totalProgress > 2.05 on exit, got ${player.totalProgress}`);
});

test('Fix #2 (Strict Vale Pit Entry Trigger): normal right asphalt ignores pit, pit chute triggers pit', () => {
  const road = SILVERSTONE_TRACK.sampleTrack(0.918);

  // Normal racing line on right asphalt (inside white line) with pitRequested=false -> MUST NOT trigger!
  const racingLat = -(road.widthRight - 1.5);
  const rx = road.x + road.forwardZ * racingLat;
  const rz = road.z - road.forwardX * racingLat;
  const racingProj = SILVERSTONE_TRACK.projectPoint(rx, rz);
  assert.equal(
    SILVERSTONE_PIT_LANE.isInPitEntryZone(racingProj, { x: rx, z: rz, speed: 35, pitRequested: false }),
    false,
    'Normal right-side racing asphalt at Vale must NOT trigger pit entry',
  );

  // Physically crossed right white line into pit entry chute -> MUST trigger!
  const chuteLat = -(road.widthRight + 1.2);
  const cx = road.x + road.forwardZ * chuteLat;
  const cz = road.z - road.forwardX * chuteLat;
  const chuteProj = SILVERSTONE_TRACK.projectPoint(cx, cz);
  assert.equal(
    SILVERSTONE_PIT_LANE.isInPitEntryZone(chuteProj, { x: cx, z: cz, speed: 25, pitRequested: false }),
    true,
    'Crossing past right track edge into Vale pit chute MUST trigger pit entry',
  );

  // Stopped/very slow car does not trigger.
  assert.equal(
    SILVERSTONE_PIT_LANE.isInPitEntryZone(chuteProj, { x: cx, z: cz, speed: 2, pitRequested: true }),
    false,
  );
});

test('Fix #3 (22m Steered Pit Entry/Exit + 0.42s Pre-Launch Front-Jack Clearance Beat)', () => {
  assert.ok(Number.isFinite(SILVERSTONE_PIT_LANE.startFinishAlong), 'startFinishAlong must be finite');
  for (const box of SILVERSTONE_PIT_LANE.teamBoxList) {
    assert.ok(Math.abs((box.along - box.enterAlong) - 22) < 1e-6, `${box.teamId}: enterAlong should be along - 22`);
    assert.ok(Math.abs((box.exitAlong - box.along) - 22) < 1e-6, `${box.teamId}: exitAlong should be along + 22`);
  }

  const race = createRaceState({ playerTeamId: 'redbull', playerCompound: 'soft', seed: 42 });
  const bus = createSimEventBus();
  advancePastCountdown(race, bus);

  const player = race.cars[race.playerIndex];
  const box = SILVERSTONE_PIT_LANE.getTeamPitBox('redbull');
  const straightHeading = SILVERSTONE_PIT_LANE.samplePit(box.along, 0).heading;

  // Start entering_box from full 22m enterAlong to observe Ackermann steered turn-in.
  forceEnterPlayerPitStop(race, bus);
  player.pitState.along = box.enterAlong;
  player.pitState.laneOffset = 0;

  let maxEntrySteer = 0;
  let maxEntryYawDiff = 0;
  for (let i = 0; i < 600 && player.pitState.phase === 'entering_box'; i += 1) {
    stepRace(race, { throttle: 0.5, brake: 0, steer: 0, boost: false }, FIXED_DT, SILVERSTONE_TRACK, bus);
    maxEntrySteer = Math.max(maxEntrySteer, Math.abs(player.state.steerAngle));
    maxEntryYawDiff = Math.max(maxEntryYawDiff, Math.abs(wrapAngle(player.state.heading - straightHeading)));
  }

  assert.equal(player.pitState.phase, 'servicing', 'Car should reach servicing phase');
  assert.ok(maxEntrySteer > 0.05, `Expected non-zero Ackermann steerAngle during entering_box, got ${maxEntrySteer}`);
  assert.ok(maxEntryYawDiff > 0.04, `Expected nose-in heading rotation during entering_box, got ${maxEntryYawDiff}`);

  // Complete all 4 wheels cleanly.
  let lastTriggered = -1;
  for (let i = 0; i < 600 && player.pitState.phase === 'servicing'; i += 1) {
    stepRace(race, { throttle: 0, brake: 0, steer: 0, boost: false }, FIXED_DT, SILVERSTONE_TRACK, bus);
    const idx = player.pitState.activeCornerIndex;
    const cur = player.pitState.cursor;
    if (idx !== lastTriggered && idx < 4 && cur >= 0.40 && cur <= 0.60) {
      triggerPlayerPitAction(race, bus);
      lastTriggered = idx;
    }
  }

  // Immediately upon transitioning to releasing: car MUST hold stationary on amber for ~0.42s front-jack clearance!
  assert.equal(player.pitState.phase, 'releasing');
  assert.ok(player.pitState.releaseClearTimer > 0.30, `Expected ~0.42s releaseClearTimer, got ${player.pitState.releaseClearTimer}`);
  assert.equal(player.pitState.releaseLight, 'amber', 'Release light should hold AMBER while front jack clears');
  assert.equal(player.state.speed, 0, 'Car must stay stationary (speed=0) during front-jack clearance beat');

  let stationaryClearSteps = 0;
  let maxExitSteer = 0;
  let sawGreenLaunch = false;
  for (let i = 0; i < 360 && player.pitState.phase === 'releasing'; i += 1) {
    stepRace(race, { throttle: 1, brake: 0, steer: 0, boost: false }, FIXED_DT, SILVERSTONE_TRACK, bus);
    if (player.pitState.releaseClearTimer > 0) {
      assert.equal(player.state.speed, 0, 'Car moved before front-jack clearance finished!');
      stationaryClearSteps += 1;
    } else if (player.pitState.releaseLight === 'green' && player.state.speed > 1.5) {
      sawGreenLaunch = true;
    }
    maxExitSteer = Math.max(maxExitSteer, Math.abs(player.state.steerAngle));
  }

  assert.ok(stationaryClearSteps >= 18, `Expected >=18 frames (~0.3s+) of stationary front-jack clearance, got ${stationaryClearSteps}`);
  assert.equal(sawGreenLaunch, true, 'Car should accelerate cleanly once releaseLight turns GREEN');
  assert.ok(maxExitSteer > 0.05, `Expected non-zero Ackermann steerAngle during releasing, got ${maxExitSteer}`);
});

test('Fix #4 (Pit-Lane Anti-Overlap Queue & Unsafe-Release Hold)', () => {
  // 1. Two cars in pit_lane_in close together maintain >= 6.5m longitudinal clearance.
  const race = createRaceState({ playerTeamId: 'ferrari', seed: 42 });
  advancePastCountdown(race);

  const carAhead = race.cars[0];
  const carBehind = race.cars[1];
  const baseAlong = SILVERSTONE_PIT_LANE.speedLimitStart + 25;

  const placeInPitLaneIn = (entry, along, speed) => {
    const pose = SILVERSTONE_PIT_LANE.samplePit(along, 0);
    entry.pitState.phase = 'pit_lane_in';
    entry.pitState.along = along;
    entry.pitState.laneOffset = 0;
    entry.pitState.speed = speed;
    entry.pitState.speedingChecked = true;
    entry.pitState.pitRequested = true;
    entry.state.x = pose.x;
    entry.state.z = pose.z;
    entry.state.heading = pose.heading;
    entry.state.speed = speed;
    entry.state.inPit = true;
    entry.state.pitPhase = 'pit_lane_in';
  };

  placeInPitLaneIn(carAhead, baseAlong + 9.0, 12);
  placeInPitLaneIn(carBehind, baseAlong, 22);

  let minGap = Infinity;
  for (let i = 0; i < 90; i += 1) {
    // Keep carAhead moving slower than pit speed limit so carBehind must queue cleanly behind it.
    carAhead.pitState.speed = Math.min(carAhead.pitState.speed, 11);
    stepRace(race, { throttle: 0.5, brake: 0, steer: 0, boost: false }, FIXED_DT, SILVERSTONE_TRACK);
    if (carAhead.pitState.phase === 'pit_lane_in' && carBehind.pitState.phase === 'pit_lane_in') {
      const gap = carAhead.pitState.along - carBehind.pitState.along;
      if (gap < minGap) minGap = gap;
    }
  }
  assert.ok(minGap >= 6.5, `Pit-lane queue cars clipped too closely: minGap=${minGap.toFixed(2)}m (< 6.5m)`);

  // 2. Unsafe-release hold: releasing car holds stationary while another car passes in the fast lane.
  const urRace = createRaceState({ playerTeamId: 'mclaren', seed: 42 });
  advancePastCountdown(urRace);

  const player = urRace.cars[urRace.playerIndex];
  const passer = urRace.cars.find((c) => !c.isPlayer && c.teamId !== 'mclaren');
  const box = SILVERSTONE_PIT_LANE.getTeamPitBox('mclaren');

  forceEnterPlayerPitStop(urRace);
  player.pitState.phase = 'releasing';
  player.pitState.along = box.along;
  player.pitState.laneOffset = -5.55;
  player.pitState.speed = 0;
  player.pitState.releaseClearTimer = 0;
  player.pitState.releaseClearProgress = 1;
  player.state.speed = 0;

  // Put passing car right approaching the box in the fast lane.
  placeInPitLaneIn(passer, box.along - 6.0, 20);

  let sawUnsafeHold = false;
  let releasedAfterClear = false;
  for (let i = 0; i < 180; i += 1) {
    stepRace(urRace, { throttle: 1, brake: 0, steer: 0, boost: false }, FIXED_DT, SILVERSTONE_TRACK);
    if (player.pitState.unsafeReleaseHold) {
      sawUnsafeHold = true;
      assert.equal(player.state.speed, 0, 'Car must hold stationary during unsafeReleaseHold');
    } else if (sawUnsafeHold && player.state.speed > 1.5) {
      releasedAfterClear = true;
      break;
    }
  }
  assert.equal(sawUnsafeHold, true, 'Expected unsafeReleaseHold=true while rival passes in fast lane');
  assert.equal(releasedAfterClear, true, 'Car should release cleanly once fast lane clears');
});

test('Fix #6 (First-Person Halo Pillar Split): distinct halo-front-pillar child under halo-assembly', () => {
  const car = createCar2026({ team: 'ferrari', enableSteeringOled: false });
  const halo = car.getObjectByName('halo-assembly');
  const pillar = car.getObjectByName('halo-front-pillar');

  assert.ok(halo, 'Expected halo-assembly on 2026 car');
  assert.ok(pillar, 'Expected distinct halo-front-pillar on 2026 car');
  assert.notEqual(pillar, halo);
  assert.equal(halo.getObjectByName('halo-front-pillar'), pillar, 'halo-front-pillar must be a child of halo-assembly');
  assert.equal(pillar.scale.x, 1);

  pillar.scale.set(0.32, 1, 0.55);
  assert.equal(halo.scale.x, 1, 'Scaling halo-front-pillar must not mutate halo-assembly scale');
});

test('Comedy Radio Director (priority, cooldowns, 2-beat sequencing, Q manual) & Node-safe SoundEngine', () => {
  const radio = createRadioDirector({
    teamId: 'ferrari',
    driverName: 'Charles Le-Check',
    driverCode: 'LEC',
  });
  assert.equal(radio.getActiveTransmission(), null);

  // Manual Q trigger produces immediate transmission.
  const manual = radio.triggerManualRadio({ cornerName: 'Copse', position: 6 }, 5.0);
  assert.ok(manual && typeof manual.text === 'string' && manual.text.length > 0);
  assert.ok(['driver', 'engineer', 'stewards'].includes(manual.role));
  assert.ok(['exclaim', 'question', 'steam', 'radio'].includes(manual.cueType));

  // Step until transmission finishes (and check if 2-beat advances cleanly).
  for (let i = 0; i < 200 && radio.getActiveTransmission() !== null; i += 1) {
    radio.step(0.05);
  }
  assert.equal(radio.getActiveTransmission(), null, 'Transmission should clear after completing its beats');

  // Verify 2-beat Driver -> Engineer sequencing on tyreCliff / pitBoxConfirmed.
  radio.reset();
  radio.ingestEvents(
    [{ type: 'tyreCliff', payload: { compound: 'soft' }, time: 30.0 }],
    { teamId: 'ferrari', cornerName: 'Maggotts' },
    30.0,
  );
  const beat1 = radio.getActiveTransmission();
  assert.ok(beat1, 'Expected tyreCliff to trigger radio transmission');
  const firstText = beat1.text;

  let sawSecondBeat = false;
  for (let i = 0; i < 160; i += 1) {
    radio.step(0.05);
    const cur = radio.getActiveTransmission();
    if (cur && cur.text !== firstText) {
      sawSecondBeat = true;
      break;
    }
  }
  assert.equal(sawSecondBeat, true, 'Expected 2-beat Driver -> Engineer radio exchange on tyreCliff');

  // Verify priority preemption: critical event preempts a normal transmission!
  radio.reset();
  radio.ingestEvents(
    [{ type: 'offTrackExcursion', payload: { surface: 'grass', cornerName: 'Stowe' }, time: 50.0 }],
    { teamId: 'ferrari' },
    50.0,
  );
  const normalLine = radio.getActiveTransmission();
  assert.ok(normalLine);

  radio.ingestEvents(
    [{ type: 'pitStopFumble', payload: { corner: 'fl' }, time: 50.5 }],
    { teamId: 'ferrari' },
    50.5,
  );
  const criticalLine = radio.getActiveTransmission();
  assert.ok(criticalLine && criticalLine.id !== normalLine.id, 'Critical event should preempt normal radio line');

  // Verify category anti-spam cooldown: repeating offTrackExcursion shortly after is ignored.
  for (let i = 0; i < 200 && radio.getActiveTransmission() !== null; i += 1) radio.step(0.05);
  radio.ingestEvents(
    [{ type: 'offTrackExcursion', payload: { surface: 'grass', cornerName: 'Stowe' }, time: 55.0 }],
    { teamId: 'ferrari' },
    55.0,
  );
  assert.equal(radio.getActiveTransmission(), null, 'Repeated offTrackExcursion within cooldown should be suppressed');

  // Node-safe procedural SoundEngine must never crash when window/AudioContext are undefined.
  assert.equal(typeof window, 'undefined');
  const sfx = createSoundEngine({ muted: false, volume: 0.5 });
  assert.doesNotThrow(() => {
    sfx.unlock();
    sfx.updateTelemetry({
      rpm: 0.72, speedKmh: 240, gear: 6, throttle: 1,
      surface: 'asphalt', wallScraping: false, slipAngle: 0.05,
      ersMode: 'deploy', paused: false, active: true,
    });
    sfx.playStartBeep(false);
    sfx.playStartBeep(true);
    sfx.playWheelGun('perfect');
    sfx.playWheelGun('fumble');
    sfx.playImpact(0.75);
    sfx.playRadioSquelch('engineer', 'deadpan');
    sfx.setMuted(true);
    assert.equal(sfx.isMuted(), true);
    sfx.setVolume(0.3);
    sfx.dispose();
  });
});
