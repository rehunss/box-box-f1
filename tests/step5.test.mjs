import test from 'node:test';
import assert from 'node:assert/strict';

import { SILVERSTONE_TRACK } from '../src/game/tracks/silverstone.js';
import {
  PIT_LANE_CONSTANTS,
  SILVERSTONE_PIT_LANE,
} from '../src/game/tracks/silverstonePitLane.js';
import { createSimEventBus } from '../src/game/sim/events.js';
import { FIXED_DT } from '../src/game/sim/arcadePhysics.js';
import {
  TOTAL_GRID_CARS,
  PIT_GARAGE_TEAM_ORDER,
  ROSTER_2026,
  getRosterEntry,
  getTeamDrivers,
  buildRaceGridRoster,
} from '../src/game/sim/roster.js';
import {
  createRaceState,
  stepRace,
  getRaceClassification,
  selectNextPitCompound,
  triggerPlayerPitAction,
  forceEnterPlayerPitStop,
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

function advancePastCountdown(race, bus = null) {
  for (let i = 0; i < 450 && race.phase === 'countdown'; i += 1) {
    stepRace(race, { throttle: 0.6, brake: 0, steer: 0, boost: false }, FIXED_DT, SILVERSTONE_TRACK, bus);
  }
  assert.equal(race.phase, 'racing');
  if (bus) bus.drain();
}

test('Official 2026 22-Driver Roster: 11 teams x 2 drivers, exact numbers, T-Cam colors, zero grid overlap', () => {
  assert.equal(TOTAL_GRID_CARS, 22);
  assert.equal(ROSTER_2026.length, 22);
  assert.equal(PIT_GARAGE_TEAM_ORDER.length, 11);

  const expectedPairs = [
    ['mclaren', 1, 'NOR', 81, 'PIA'],
    ['mercedes', 63, 'RUS', 12, 'ANT'],
    ['ferrari', 16, 'LEC', 44, 'HAM'],
    ['redbull', 3, 'VER', 6, 'HAD'],
    ['williams', 55, 'SAI', 23, 'ALB'],
    ['astonmartin', 14, 'ALO', 18, 'STR'],
    ['racingbulls', 30, 'LAW', 41, 'LIN'],
    ['alpine', 10, 'GAS', 43, 'COL'],
    ['haas', 31, 'OCO', 87, 'BEA'],
    ['audi', 27, 'HUL', 5, 'BOR'],
    ['cadillac', 11, 'PER', 77, 'BOT'],
  ];

  for (const [teamId, n1, c1, n2, c2] of expectedPairs) {
    const drivers = getTeamDrivers(teamId);
    assert.equal(drivers.length, 2, `Expected 2 drivers for ${teamId}`);
    const d1 = getRosterEntry(teamId, 1);
    const d2 = getRosterEntry(teamId, 2);
    assert.equal(d1.number, n1, `${teamId} slot 1 number mismatch`);
    assert.equal(d1.code, c1, `${teamId} slot 1 code mismatch`);
    assert.equal(d1.carSlot, 1);
    assert.equal(d1.tCamColor, '#1a2028', `${teamId} slot 1 should have black T-Cam`);

    assert.equal(d2.number, n2, `${teamId} slot 2 number mismatch`);
    assert.equal(d2.code, c2, `${teamId} slot 2 code mismatch`);
    assert.equal(d2.carSlot, 2);
    assert.equal(d2.tCamColor, '#f5e628', `${teamId} slot 2 should have yellow T-Cam`);
  }

  // Player picking Red Bull Driver #2 (#6 HAD) at P11 keeps teammate #3 VER as AI rival.
  const grid = buildRaceGridRoster('redbull', 11, 2);
  assert.equal(grid.length, 22);
  const player = grid.find((g) => g.isPlayer);
  assert.equal(player.teamId, 'redbull');
  assert.equal(player.code, 'HAD');
  assert.equal(player.number, 6);
  assert.equal(player.gridPosition, 11);
  const teammate = grid.find((g) => g.teamId === 'redbull' && !g.isPlayer);
  assert.ok(teammate && teammate.code === 'VER' && teammate.number === 3);

  const race = createRaceState({
    playerTeamId: 'redbull',
    playerDriverSlot: 2,
    playerGridPosition: 11,
    seed: 42,
  });
  assert.equal(race.cars.length, 22);
  assert.equal(race.cars[race.playerIndex].code, 'HAD');
  assert.equal(race.cars[race.playerIndex].number, 6);

  // Verify initial classification strictly matches starting grid P1..P22 (no wrap-around bug on P15..P22!).
  const startStandings = getRaceClassification(race);
  assert.equal(startStandings.length, 22);
  const playerStartRow = startStandings.find((r) => r.isPlayer);
  assert.equal(playerStartRow.position, 11, `Player starting P11 must classify as P11 on grid, got P${playerStartRow.position}`);
  assert.equal(startStandings[0].position, 1);
  assert.equal(startStandings[21].position, 22);

  for (let i = 0; i < race.cars.length; i += 1) {
    for (let j = i + 1; j < race.cars.length; j += 1) {
      const a = race.cars[i].state;
      const b = race.cars[j].state;
      const dist = Math.hypot(a.x - b.x, a.z - b.z);
      assert.ok(dist > 4.5, `22-car grid overlap between ${i + 1} and ${j + 1}: ${dist.toFixed(2)}m`);
    }
  }
});

test('Mid-race tyre exploit fixed: selectNextPitCompound never swaps fitted tyres until pit stop completes', () => {
  const race = createRaceState({
    playerTeamId: 'ferrari',
    playerCompound: 'soft',
    playerGridPosition: 11,
    seed: 42,
  });
  advancePastCountdown(race);

  const player = race.cars[race.playerIndex];
  assert.equal(player.state.compound, 'soft');
  assert.equal(player.state.tyres.compound, 'soft');

  // Wear tyres slightly so we confirm life is NOT reset either.
  for (const c of ['fl', 'fr', 'rl', 'rr']) player.state.tyres.corners[c].life = 0.65;
  player.state.tyres.avgLife = 0.65;

  selectNextPitCompound(race, 'hard');
  assert.equal(player.pitState.nextCompound, 'hard', 'nextCompound should update to hard');
  assert.equal(player.state.compound, 'soft', 'Fitted compound MUST remain soft');
  assert.equal(player.state.tyres.compound, 'soft', 'Fitted tyre model compound MUST remain soft');
  assert.ok(player.state.tyres.avgLife <= 0.66, 'Fitted tyre life MUST NOT reset outside a pit stop');

  for (let i = 0; i < 60; i += 1) {
    stepRace(
      race,
      { throttle: 0.7, brake: 0, steer: computeCenterlineSteer(player.state), boost: false },
      FIXED_DT,
      SILVERSTONE_TRACK,
    );
  }
  assert.equal(player.state.compound, 'soft', 'Fitted compound must stay soft during normal driving');
  assert.equal(player.pitState.nextCompound, 'hard', 'Planned nextCompound must remain hard');
});

test('Scratch-built Silverstone pit lane & 11 team boxes in championship order', () => {
  assert.ok(SILVERSTONE_PIT_LANE.totalLength > 450, `Pit lane too short: ${SILVERSTONE_PIT_LANE.totalLength}`);
  assert.ok(
    SILVERSTONE_PIT_LANE.speedLimitStart > 0
    && SILVERSTONE_PIT_LANE.speedLimitEnd > SILVERSTONE_PIT_LANE.speedLimitStart
    && SILVERSTONE_PIT_LANE.speedLimitEnd < SILVERSTONE_PIT_LANE.totalLength,
    'Invalid speedLimitStart / speedLimitEnd bounds',
  );
  assert.equal(SILVERSTONE_PIT_LANE.pitEntryProgress, 0.906);
  assert.equal(SILVERSTONE_PIT_LANE.pitExitMergeProgress, 0.110);

  // Sample entire pit lane curve cleanly.
  for (let along = 0; along <= SILVERSTONE_PIT_LANE.totalLength; along += 25) {
    const p = SILVERSTONE_PIT_LANE.samplePit(along, 0);
    assert.ok(
      Number.isFinite(p.x) && Number.isFinite(p.z) && Number.isFinite(p.heading),
      `Non-finite pit sample at along=${along}`,
    );
  }

  // Verify 11 team boxes in exact championship order spaced ~27.5m inside speed limit zone.
  const boxes = SILVERSTONE_PIT_LANE.teamBoxList;
  assert.equal(boxes.length, 11);
  for (let i = 0; i < boxes.length; i += 1) {
    const box = boxes[i];
    assert.equal(box.teamId, PIT_GARAGE_TEAM_ORDER[i], `Box ${i} team order mismatch`);
    assert.ok(
      box.along > SILVERSTONE_PIT_LANE.speedLimitStart && box.along < SILVERSTONE_PIT_LANE.speedLimitEnd,
      `Box ${box.teamId} along=${box.along} outside speed limit zone [${SILVERSTONE_PIT_LANE.speedLimitStart}, ${SILVERSTONE_PIT_LANE.speedLimitEnd}]`,
    );
    for (const poseKey of ['stopPose', 'bayPose', 'pitWallPose']) {
      const pose = box[poseKey];
      assert.ok(
        pose && Number.isFinite(pose.x) && Number.isFinite(pose.z) && Number.isFinite(pose.heading),
        `Invalid ${poseKey} on ${box.teamId}`,
      );
    }

    if (i > 0) {
      const prev = boxes[i - 1];
      const alongGap = box.along - prev.along;
      assert.ok(
        Math.abs(alongGap - PIT_LANE_CONSTANTS.BAY_SPACING) < 1.5,
        `Box spacing ${prev.teamId}->${box.teamId} = ${alongGap.toFixed(2)}m (expected ~${PIT_LANE_CONSTANTS.BAY_SPACING}m)`,
      );
      const worldGap = Math.hypot(box.stopPose.x - prev.stopPose.x, box.stopPose.z - prev.stopPose.z);
      assert.ok(worldGap > 24, `Overlapping team pit boxes ${prev.teamId} & ${box.teamId}: ${worldGap.toFixed(2)}m`);
    }
  }
});

test('Pit stop mini-game (perfect <2.3s + tyre swap, fumble penalty) and pit lane speeding +5s', () => {
  // 1. Speeding across speedLimitStart (> 88 km/h) -> +5s penalty & pitSpeeding event.
  const speedRace = createRaceState({ playerTeamId: 'ferrari', playerCompound: 'soft', seed: 42 });
  const speedBus = createSimEventBus();
  advancePastCountdown(speedRace, speedBus);

  const sp = speedRace.cars[speedRace.playerIndex];
  const preLineAlong = Math.max(5, SILVERSTONE_PIT_LANE.speedLimitStart - 6);
  const prePose = SILVERSTONE_PIT_LANE.samplePit(preLineAlong, 0);
  sp.pitState.phase = 'pit_lane_in';
  sp.pitState.pitAlong = preLineAlong;
  sp.pitState.pitLaneOffset = 0;
  sp.pitState.speedChecked = false;
  sp.state.x = prePose.x;
  sp.state.z = prePose.z;
  sp.state.heading = prePose.heading;
  sp.state.speed = 32; // 115.2 km/h > 88 km/h!
  sp.state.vx = Math.sin(prePose.heading) * 32;
  sp.state.vz = Math.cos(prePose.heading) * 32;

  let sawSpeeding = false;
  for (let i = 0; i < 60; i += 1) {
    stepRace(speedRace, { throttle: 1, brake: 0, steer: 0, boost: false }, FIXED_DT, SILVERSTONE_TRACK, speedBus);
    for (const ev of speedBus.drain()) {
      if (ev.type === 'pitSpeeding') sawSpeeding = true;
    }
    if (sawSpeeding) break;
  }
  assert.equal(sawSpeeding, true, 'Expected pitSpeeding event when crossing entry line > 88 km/h');
  assert.ok(sp.state.trackLimits.penaltySeconds >= 5, `Expected +5s pit speeding penalty, got ${sp.state.trackLimits.penaltySeconds}`);

  // 2. Perfect 4/4 green wheel-gun pit stop: < 2.3s, swaps fitted tyres to Hard 100%, emits pitStopComplete & pitStopRecord.
  const perfRace = createRaceState({ playerTeamId: 'redbull', playerDriverSlot: 2, playerCompound: 'soft', seed: 42 });
  const perfBus = createSimEventBus();
  advancePastCountdown(perfRace, perfBus);

  const p = perfRace.cars[perfRace.playerIndex];
  for (const c of ['fl', 'fr', 'rl', 'rr']) p.state.tyres.corners[c].life = 0.25;
  p.state.tyres.avgLife = 0.25;
  selectNextPitCompound(perfRace, 'hard');
  forceEnterPlayerPitStop(perfRace, perfBus);

  let sawComplete = false;
  let sawRecord = false;
  let lastTriggeredCorner = -1;

  for (let i = 0; i < 900; i += 1) {
    stepRace(perfRace, { throttle: 0.8, brake: 0, steer: 0, boost: false }, FIXED_DT, SILVERSTONE_TRACK, perfBus);

    if (p.pitState.phase === 'servicing') {
      const idx = p.pitState.activeCornerIndex;
      const cur = p.pitState.cursor;
      if (idx !== lastTriggeredCorner && idx < 4 && cur >= 0.42 && cur <= 0.58) {
        triggerPlayerPitAction(perfRace, perfBus);
        lastTriggeredCorner = idx;
      }
    }

    for (const ev of perfBus.drain()) {
      if (ev.type === 'pitStopComplete') sawComplete = true;
      if (ev.type === 'pitStopRecord') sawRecord = true;
    }

    if (p.pitState.pitStopsCompleted >= 1) break;
  }

  assert.equal(p.pitState.pitStopsCompleted, 1, 'Expected pit stop to complete');
  assert.ok(
    p.pitState.lastStopTime !== null && p.pitState.lastStopTime < 2.3,
    `Expected 4/4 green pit stop < 2.3s, got ${p.pitState.lastStopTime}`,
  );
  assert.equal(p.state.compound, 'hard', 'Fitted compound should now be hard after pit stop');
  assert.equal(p.state.tyres.compound, 'hard');
  assert.ok(p.state.tyres.avgLife > 0.98, `Expected fresh 100% tyres after pit stop, got ${p.state.tyres.avgLife}`);
  assert.equal(sawComplete, true, 'Expected pitStopComplete event');
  assert.equal(sawRecord, true, 'Expected pitStopRecord event for sub-2.2s stop');

  // 3. Fumble on red zone emits pitStopFumble and adds fumble delay.
  const fumRace = createRaceState({ playerTeamId: 'mclaren', playerCompound: 'soft', seed: 42 });
  const fumBus = createSimEventBus();
  advancePastCountdown(fumRace, fumBus);

  const fp = fumRace.cars[fumRace.playerIndex];
  forceEnterPlayerPitStop(fumRace, fumBus);

  let sawFumble = false;
  let fumbled = false;
  for (let i = 0; i < 600; i += 1) {
    stepRace(fumRace, { throttle: 0, brake: 0, steer: 0, boost: false }, FIXED_DT, SILVERSTONE_TRACK, fumBus);
    if (!fumbled && fp.pitState.phase === 'servicing' && (fp.pitState.cursor < 0.14 || fp.pitState.cursor > 0.86)) {
      triggerPlayerPitAction(fumRace, fumBus);
      fumbled = true;
    }
    for (const ev of fumBus.drain()) {
      if (ev.type === 'pitStopFumble') sawFumble = true;
    }
    if (sawFumble) break;
  }

  assert.equal(sawFumble, true, 'Expected pitStopFumble event when hitting red zone');
  assert.ok(fp.pitState.cornerResults.includes('fumble'), 'Expected fumble recorded in cornerResults');
});

test('22-car AI simulation & same-team AI double-stack pit stop with zero NaNs and fresh exit tyres', () => {
  const race = createRaceState({
    playerTeamId: 'ferrari',
    playerDriverSlot: 1,
    playerGridPosition: 11,
    totalLaps: 5,
    seed: 42,
  });
  const bus = createSimEventBus();
  advancePastCountdown(race, bus);

  // Pick both McLaren AI cars (neither is player since player is Ferrari) and place them on Lap 2 with worn tyres near Vale pit entry.
  const [ai1, ai2] = race.cars.filter((c) => c.teamId === 'mclaren');
  assert.ok(ai1 && ai2 && !ai1.isPlayer && !ai2.isPlayer);

  const setupForPit = (entry, progress) => {
    const road = SILVERSTONE_TRACK.sampleTrack(progress);
    const lat = -(road.widthRight - 1.5);
    entry.state.lap = 2;
    entry.state.x = road.x + road.forwardZ * lat;
    entry.state.z = road.z - road.forwardX * lat;
    entry.state.heading = road.heading;
    entry.state.speed = 35;
    entry.state.vx = Math.sin(road.heading) * 35;
    entry.state.vz = Math.cos(road.heading) * 35;
    entry.state.progress = progress;
    entry.state.trackIndex = -1;
    entry.totalProgress = 1 + progress;
    for (const c of ['fl', 'fr', 'rl', 'rr']) entry.state.tyres.corners[c].life = 0.20;
    entry.state.tyres.avgLife = 0.20;
  };

  setupForPit(ai1, 0.902);
  setupForPit(ai2, 0.896);

  const player = race.cars[race.playerIndex];
  let sawDoubleStackWait = false;

  for (let step = 0; step < 2600; step += 1) {
    stepRace(
      race,
      { throttle: 0.8, brake: 0, steer: computeCenterlineSteer(player.state), boost: false },
      FIXED_DT,
      SILVERSTONE_TRACK,
      bus,
    );

    if (ai1.pitState.waitingForBox || ai2.pitState.waitingForBox) {
      sawDoubleStackWait = true;
    }

    for (const car of race.cars) {
      assert.ok(
        Number.isFinite(car.state.x) && Number.isFinite(car.state.z) && Number.isFinite(car.state.speed),
        `NaN on ${car.code} at step ${step}`,
      );
    }

    if (ai1.pitState.pitStopsCompleted >= 1 && ai2.pitState.pitStopsCompleted >= 1
      && ai1.pitState.phase === 'none' && ai2.pitState.phase === 'none') {
      break;
    }
  }

  assert.ok(ai1.pitState.pitStopsCompleted >= 1, `Expected AI1 (${ai1.code}) to complete pit stop, phase=${ai1.pitState.phase}`);
  assert.ok(ai2.pitState.pitStopsCompleted >= 1, `Expected AI2 (${ai2.code}) to complete pit stop, phase=${ai2.pitState.phase}`);
  assert.ok(ai1.state.tyres.avgLife > 0.80, `Expected AI1 fresh tyres after pit stop, got ${ai1.state.tyres.avgLife}`);
  assert.ok(ai2.state.tyres.avgLife > 0.80, `Expected AI2 fresh tyres after pit stop, got ${ai2.state.tyres.avgLife}`);
  assert.equal(sawDoubleStackWait, true, 'Expected second same-team AI car to queue via double-stack (waitingForBox)');

  const standings = getRaceClassification(race);
  assert.equal(standings.length, 22);
  assert.ok(standings.every((row) => typeof row.inPit === 'boolean' && typeof row.pitStops === 'number'));
});
