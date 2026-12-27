import test from 'node:test';
import assert from 'node:assert/strict';

import { SILVERSTONE_TRACK } from '../src/game/tracks/silverstone.js';
import { createSimEventBus } from '../src/game/sim/events.js';
import { FIXED_DT } from '../src/game/sim/arcadePhysics.js';
import {
  GRID_BOX_FRONT_BASE,
  GRID_ROW_STAGGER,
  GRID_CAR_CENTER_BACKSET,
  MANDATORY_PIT_STOPS,
  NO_PIT_PENALTY_SECONDS,
  createRaceState,
  stepRace,
  getRaceClassification,
  forceFinishPlayerRace,
} from '../src/game/sim/raceControl.js';
import * as radioScriptsModule from '../src/game/comedy/radioScripts.js';
import { createRadioDirector } from '../src/game/comedy/radioDirector.js';
import { computeRaceAwards } from '../src/game/sim/awards.js';
import {
  loadRecords,
  saveRaceResult,
  loadPreferences,
  savePreferences,
  resetRecords,
} from '../src/game/sim/records.js';

function wrapAngle(a) {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

function computeCenterlineSteer(state) {
  const proj = SILVERSTONE_TRACK.projectPoint(state.x, state.z, state.trackIndex);
  const headingErr = wrapAngle(proj.heading - state.heading);
  const raw = headingErr * 2.2 - proj.lateralOffset * 0.06;
  return Math.max(-1, Math.min(1, raw));
}

function advancePastCountdown(race, bus = null) {
  for (let i = 0; i < 450 && race.phase === 'countdown'; i += 1) {
    stepRace(race, { throttle: 0.6, brake: 0, steer: 0, boost: false }, FIXED_DT, SILVERSTONE_TRACK, bus);
  }
  assert.equal(race.phase, 'racing');
  if (bus) bus.drain();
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
}

test('Starting grid line alignment fix: all 22 cars sit behind white front bars with strict P1..P22 order', () => {
  assert.equal(GRID_BOX_FRONT_BASE, 178);
  assert.equal(GRID_ROW_STAGGER, 8.0);
  assert.equal(GRID_CAR_CENTER_BACKSET, 2.68);

  const race = createRaceState({
    track: SILVERSTONE_TRACK,
    playerTeamId: 'ferrari',
    playerGridPosition: 11,
    totalLaps: 5,
    seed: 42,
  });

  assert.equal(race.cars.length, 22);
  const trackLen = SILVERSTONE_TRACK.length;

  for (let i = 0; i < race.cars.length; i += 1) {
    const car = race.cars[i];
    const gridIdx = car.gridPosition - 1;
    const boxFrontDist = GRID_BOX_FRONT_BASE - gridIdx * GRID_ROW_STAGGER;
    const expectedCenterDist = boxFrontDist - GRID_CAR_CENTER_BACKSET;

    const actualCenterDist = car.state.lap === 0
      ? (car.state.progress - 1) * trackLen
      : car.state.progress * trackLen;

    assert.ok(
      Math.abs(actualCenterDist - expectedCenterDist) < 0.75,
      `Grid P${car.gridPosition}: expected center at ${expectedCenterDist.toFixed(2)}m, got ${actualCenterDist.toFixed(2)}m`,
    );

    // Front axle (+1.70m) and front tyre leading edge (+2.05m) must stay behind painted front white bar!
    assert.ok(
      actualCenterDist + 1.70 < boxFrontDist,
      `Grid P${car.gridPosition}: front axle (${(actualCenterDist + 1.70).toFixed(2)}m) crossed front line (${boxFrontDist}m)`,
    );
    assert.ok(
      actualCenterDist + 2.05 < boxFrontDist + 0.15,
      `Grid P${car.gridPosition}: front tyre (${(actualCenterDist + 2.05).toFixed(2)}m) ahead of front line (${boxFrontDist}m)`,
    );

    // Zero overlap with all other cars.
    for (let j = i + 1; j < race.cars.length; j += 1) {
      const other = race.cars[j];
      const dist = Math.hypot(car.state.x - other.state.x, car.state.z - other.state.z);
      assert.ok(dist > 4.5, `Grid overlap between P${car.gridPosition} and P${other.gridPosition}: ${dist.toFixed(2)}m`);
    }
  }

  // Strict P1..P22 classification ordering on the starting grid!
  const standings = getRaceClassification(race);
  assert.equal(standings.length, 22);
  const playerRow = standings.find((r) => r.isPlayer);
  assert.equal(playerRow.position, 11);
  for (let k = 0; k < 22; k += 1) {
    const entry = race.cars.find((c) => c.id === standings[k].id);
    assert.equal(entry.gridPosition, k + 1, `Expected grid slot ${k + 1} at P${k + 1}, got slot ${entry.gridPosition}`);
  }
});

test('Mandatory 1-pit-stop rule: AI staggered mandatoryPitLap, +30s penalty if skipped, 0 penalty if completed', () => {
  assert.equal(MANDATORY_PIT_STOPS, 1);
  assert.equal(NO_PIT_PENALTY_SECONDS, 30);

  // Check all 21 AI cars have staggered mandatoryPitLap in 2..totalLaps-1 on a 5-lap race.
  const race5 = createRaceState({ totalLaps: 5, playerGridPosition: 11, seed: 42 });
  const aiCars = race5.cars.filter((c) => !c.isPlayer);
  assert.equal(aiCars.length, 21);
  const pitLaps = new Set();
  for (const ai of aiCars) {
    assert.ok(
      Number.isInteger(ai.mandatoryPitLap) && ai.mandatoryPitLap >= 2 && ai.mandatoryPitLap <= 4,
      `AI ${ai.code} mandatoryPitLap=${ai.mandatoryPitLap} must be in 2..4`,
    );
    pitLaps.add(ai.mandatoryPitLap);
  }
  assert.ok(pitLaps.size >= 2, `Expected AI mandatory pit laps staggered across multiple laps, got ${[...pitLaps]}`);

  // Case A: Finishing with 0 pit stops triggers +30s penalty and mandatoryPitPenalty event.
  const noPitRace = createRaceState({ totalLaps: 2, playerGridPosition: 1, seed: 42 });
  const noPitBus = createSimEventBus();
  advancePastCountdown(noPitRace, noPitBus);

  const pNoPit = noPitRace.cars[noPitRace.playerIndex];
  setCarPoseFromTrack(pNoPit.state, 0.992, 0, 58);
  pNoPit.state.lap = 2;
  pNoPit.state.lapTime = 75.0;
  pNoPit.totalProgress = 1.992;
  pNoPit.pitState.pitStopsCompleted = 0;

  let sawMandatoryPenalty = false;
  for (let i = 0; i < 180 && noPitRace.phase !== 'finished'; i += 1) {
    stepRace(
      noPitRace,
      { throttle: 1, brake: 0, steer: computeCenterlineSteer(pNoPit.state), boost: false },
      FIXED_DT,
      SILVERSTONE_TRACK,
      noPitBus,
    );
    for (const ev of noPitBus.drain()) {
      if (ev.type === 'mandatoryPitPenalty') sawMandatoryPenalty = true;
    }
  }

  assert.equal(noPitRace.phase, 'finished');
  assert.equal(pNoPit.missedMandatoryPit, true, 'missedMandatoryPit must be true with 0 stops');
  assert.ok(pNoPit.state.trackLimits.penaltySeconds >= 30, `Expected >=30s penalty, got ${pNoPit.state.trackLimits.penaltySeconds}`);
  assert.equal(sawMandatoryPenalty, true, 'Expected mandatoryPitPenalty event');
  const noPitRow = getRaceClassification(noPitRace).find((r) => r.isPlayer);
  assert.equal(noPitRow.mandatoryPitCompleted, false);
  assert.equal(noPitRow.missedMandatoryPit, true);

  // Case B: Finishing with 1 pit stop incurs 0 no-pit penalty and mandatoryPitCompleted === true.
  const pitOkRace = createRaceState({ totalLaps: 2, playerGridPosition: 1, seed: 42 });
  const pitOkBus = createSimEventBus();
  advancePastCountdown(pitOkRace, pitOkBus);

  const pOk = pitOkRace.cars[pitOkRace.playerIndex];
  setCarPoseFromTrack(pOk.state, 0.992, 0, 58);
  pOk.state.lap = 2;
  pOk.state.lapTime = 75.0;
  pOk.totalProgress = 1.992;
  pOk.pitState.pitStopsCompleted = 1;

  let sawUnexpectedPenalty = false;
  for (let i = 0; i < 180 && pitOkRace.phase !== 'finished'; i += 1) {
    stepRace(
      pitOkRace,
      { throttle: 1, brake: 0, steer: computeCenterlineSteer(pOk.state), boost: false },
      FIXED_DT,
      SILVERSTONE_TRACK,
      pitOkBus,
    );
    for (const ev of pitOkBus.drain()) {
      if (ev.type === 'mandatoryPitPenalty') sawUnexpectedPenalty = true;
    }
  }

  assert.equal(pitOkRace.phase, 'finished');
  assert.equal(pOk.missedMandatoryPit, false);
  assert.equal(pOk.state.trackLimits.penaltySeconds, 0);
  assert.equal(sawUnexpectedPenalty, false);
  const okRow = getRaceClassification(pitOkRace).find((r) => r.isPlayer);
  assert.equal(okRow.mandatoryPitCompleted, true);
  assert.equal(okRow.missedMandatoryPit, false);

  // Verify forceFinishPlayerRace works deterministically for podium QA.
  const qaRace = createRaceState({ totalLaps: 5, playerGridPosition: 6, seed: 7 });
  const qaBus = createSimEventBus();
  forceFinishPlayerRace(qaRace, qaBus);
  assert.equal(qaRace.phase, 'finished');
  assert.equal(qaRace.cars[qaRace.playerIndex].finished, true);
});

test('80+ Real-F1 inside-joke radio library & valid DriverV2 expressions/sweat propagation', () => {
  const validExpressions = new Set(['grin', 'keen', 'shock', 'fear', 'focus', 'strain', 'tired', 'relief']);
  const validRoles = new Set(['driver', 'engineer', 'stewards']);

  const allLines = [];
  function collectLines(node) {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      for (const item of node) collectLines(item);
      return;
    }
    if (typeof node.text === 'string' && typeof node.role === 'string') {
      allLines.push(node);
      return;
    }
    for (const val of Object.values(node)) collectLines(val);
  }
  collectLines(radioScriptsModule);

  const uniqueTexts = new Set(allLines.map((l) => l.text));
  assert.ok(
    uniqueTexts.size >= 75,
    `Expected >= 75 distinct F1 radio lines in radioScripts.js, found ${uniqueTexts.size}`,
  );

  for (const line of allLines) {
    assert.ok(validRoles.has(line.role), `Invalid radio role "${line.role}" on "${line.text}"`);
    assert.ok(
      validExpressions.has(line.expression),
      `Invalid DriverV2 expression "${line.expression}" on "${line.text}"`,
    );
    assert.ok(typeof line.sweat === 'number' && Number.isFinite(line.sweat), `Invalid sweat on "${line.text}"`);
  }

  // Verify radioDirector propagates expression & sweat across both driver and engineer beats.
  const radio = createRadioDirector({
    teamId: 'ferrari',
    driverName: 'Charles Le-Check',
    driverCode: 'LEC',
  });
  radio.ingestEvents(
    [{ type: 'tyreCliff', payload: { compound: 'soft' }, time: 15.0 }],
    { teamId: 'ferrari', cornerName: 'Copse' },
    15.0,
  );
  const beat1 = radio.getActiveTransmission();
  assert.ok(beat1 && validExpressions.has(beat1.expression), `Beat 1 missing valid expression: ${JSON.stringify(beat1)}`);
  assert.ok(typeof beat1.sweat === 'number');

  let beat2 = null;
  for (let i = 0; i < 160; i += 1) {
    radio.step(0.05);
    const cur = radio.getActiveTransmission();
    if (cur && cur.text !== beat1.text) {
      beat2 = cur;
      break;
    }
  }
  assert.ok(beat2, 'Expected 2nd beat (engineer reply)');
  assert.ok(validExpressions.has(beat2.expression), `Beat 2 missing valid expression: ${JSON.stringify(beat2)}`);
  assert.ok(typeof beat2.sweat === 'number');
});

test('Comedy Race Awards (awards.js) & Node-safe localStorage Records (records.js)', () => {
  // Clean P1 win with fast pit stop.
  const winAwards = computeRaceAwards({
    standings: [{ position: 1, isPlayer: true, pitStops: 1, missedMandatoryPit: false }],
    playerRow: { position: 1, isPlayer: true, pitStops: 1, penaltySeconds: 0, missedMandatoryPit: false },
    playerStats: { offTrackCount: 0, wallHitCount: 0, overtakesCount: 8, pitFumbles: 0, fastestPitStop: 1.95, radioCount: 2 },
    radioHistory: [],
  });
  assert.ok(Array.isArray(winAwards) && winAwards.length >= 2 && winAwards.length <= 4);
  for (const a of winAwards) {
    assert.ok(a.id && a.icon && a.title && a.subtitle && a.tone, `Invalid award shape: ${JSON.stringify(a)}`);
  }

  // Chaotic race: heavy lawn mowing + skipped mandatory pit stop.
  const chaosAwards = computeRaceAwards({
    standings: [{ position: 18, isPlayer: true, pitStops: 0, missedMandatoryPit: true }],
    playerRow: { position: 18, isPlayer: true, pitStops: 0, penaltySeconds: 35, missedMandatoryPit: true },
    playerStats: { offTrackCount: 12, wallHitCount: 4, overtakesCount: 1, pitFumbles: 0, fastestPitStop: null, radioCount: 9 },
    radioHistory: [{ text: 'GP2 engine!' }],
  });
  assert.ok(chaosAwards.length >= 2);
  assert.ok(
    chaosAwards.some((a) => /pit|rebel|\+30/i.test(`${a.title} ${a.subtitle}`)),
    `Expected skipped-pit award in chaosAwards: ${JSON.stringify(chaosAwards)}`,
  );

  // Node-safe records & preferences (no crash when localStorage is undefined).
  assert.equal(typeof localStorage, 'undefined');
  assert.doesNotThrow(() => {
    const initial = loadRecords();
    assert.ok(initial && typeof initial === 'object');
    const saved = saveRaceResult({
      bestLapTime: 78.42,
      fastestPitStop: 2.05,
      finishPosition: 1,
      teamId: 'ferrari',
      driverSlot: 1,
      difficulty: 'pro',
    });
    assert.ok(saved && saved.records && saved.newRecords);
    const prefs = loadPreferences();
    assert.ok(prefs && typeof prefs === 'object');
    savePreferences({ volume: 0.65, muted: false, graphicsDetail: 'preview' });
    resetRecords();
  });
});
