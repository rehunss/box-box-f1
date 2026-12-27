import test from 'node:test';
import assert from 'node:assert/strict';
import { SILVERSTONE_TRACK } from '../src/game/tracks/silverstone.js';
import { SILVERSTONE_PIT_LANE, PIT_LANE_CONSTANTS } from '../src/game/tracks/silverstonePitLane.js';
import { createRaceState, stepRace } from '../src/game/sim/raceControl.js';
import { stepCarPitStop } from '../src/game/sim/pitStop.js';
import { FIXED_DT } from '../src/game/sim/arcadePhysics.js';

function placeCarAtPitEntry(entry, along = 12, laneOffset = 0.6, speed = 42) {
  const pose = SILVERSTONE_PIT_LANE.samplePit(along, laneOffset);
  const s = entry.state;
  s.x = pose.x;
  s.y = 0;
  s.z = pose.z;
  s.heading = pose.heading;
  s.speed = speed;
  s.vx = Math.sin(pose.heading) * speed;
  s.vz = Math.cos(pose.heading) * speed;
  s.lap = 2;
  const proj = SILVERSTONE_TRACK.projectPoint(s.x, s.z);
  s.progress = proj.progress;
  s.trackIndex = proj.index;
  s.lateralOffset = proj.lateralOffset;
  entry.pitState.pitRequested = true;
}

test('Step 12 Suite 1 — 6-car bumper-to-bumper pit entry & McLaren Bay 0 double-stack (zero overlaps, zero wall clips)', () => {
  const race = createRaceState({
    track: SILVERSTONE_TRACK,
    playerTeamId: 'ferrari',
    playerDriverSlot: 1,
    totalLaps: 5,
    difficulty: 'pro',
    seed: 1201,
  });
  race.phase = 'racing';
  race.lightsOn = 0;

  // Pick 6 cars including McLaren Bay 0 double-stack (NOR + PIA) plus RUS, LEC, VER, SAI
  const targetCodes = ['NOR', 'PIA', 'RUS', 'LEC', 'VER', 'SAI'];
  const pitEntries = targetCodes.map((code) => {
    const found = race.cars.find((c) => c.code === code);
    assert.ok(found, `Expected ${code} on 2026 grid`);
    return found;
  });

  // Park non-participating cars far away on Hamilton Straight so only our 6 cars pit
  const pitIdSet = new Set(pitEntries.map((c) => c.id));
  for (let i = 0; i < race.cars.length; i += 1) {
    const c = race.cars[i];
    if (pitIdSet.has(c.id)) continue;
    const sample = SILVERSTONE_TRACK.sampleTrack(0.35 + (i % 8) * 0.02);
    c.state.x = sample.x;
    c.state.z = sample.z;
    c.state.heading = sample.heading;
    c.state.speed = 0;
    c.state.vx = 0;
    c.state.vz = 0;
    c.pitState.pitRequested = false;
    c.mandatoryPitLap = 99;
  }

  // Schedule 6 cars entering Vale pit lane 0.25s apart at 35..50 m/s
  const entrySchedule = [
    { entry: pitEntries[0], enterAt: 0.0, speed: 50, laneOffset: 2.2 },  // NOR (McLaren Bay 0) — deliberately wide left near pit wall!
    { entry: pitEntries[1], enterAt: 0.25, speed: 48, laneOffset: 2.5 }, // PIA (McLaren Bay 0 double-stack!)
    { entry: pitEntries[2], enterAt: 0.50, speed: 44, laneOffset: -2.4 }, // RUS — wide right in chute!
    { entry: pitEntries[3], enterAt: 0.75, speed: 42, laneOffset: 1.9 },  // LEC
    { entry: pitEntries[4], enterAt: 1.00, speed: 38, laneOffset: -2.1 }, // VER
    { entry: pitEntries[5], enterAt: 1.25, speed: 35, laneOffset: 2.8 },  // SAI — inside concrete wall before clamp!
  ];
  const launched = new Set();

  let minSameLaneGap = Infinity;
  let maxLeftOffset = -Infinity;
  let minChuteRightOffset = Infinity;
  let minWingRightOffset = Infinity;
  let sawDoubleStackWait = false;
  let overlapViolation = null;
  let wallViolation = null;

  const totalSteps = 3600; // 60s at 60 Hz — plenty for all 6 stops incl. McLaren Bay 0 double-stack
  for (let step = 0; step < totalSteps; step += 1) {
    const simTime = step * FIXED_DT;

    // Trigger each scheduled car entering Vale pit lane
    for (let k = 0; k < entrySchedule.length; k += 1) {
      const item = entrySchedule[k];
      if (!launched.has(item.entry.id) && simTime >= item.enterAt) {
        launched.add(item.entry.id);
        // Enter pit_lane_in at start of Vale chute via clamped/spaced pit handoff
        const p = item.entry.pitState;
        let spawnAlong = 24;
        let spawnSpeed = item.speed;
        for (let m = 0; m < pitEntries.length; m += 1) {
          const other = pitEntries[m];
          if (other.id === item.entry.id || other.pitState.phase !== 'pit_lane_in') continue;
          if (Math.abs(other.pitState.along - spawnAlong) < 7.4) {
            spawnAlong = Math.min(spawnAlong, Math.max(0, other.pitState.along - 7.4));
            spawnSpeed = Math.min(spawnSpeed, Math.max(0, other.pitState.speed) + 6);
          }
        }
        p.phase = 'pit_lane_in';
        p.along = spawnAlong;
        p.pitAlong = spawnAlong;
        p.laneOffset = SILVERSTONE_PIT_LANE.clampPitLaneOffset(spawnAlong, item.laneOffset);
        p.speed = spawnSpeed;
        p.speedingChecked = true;
        p.lapCrossedThisStop = false;
        p.pitRequested = true;
        item.entry.state.lap = 2;
      }
    }

    // Step only active pit cars through stepCarPitStop (for player LEC, also auto-complete servicing if needed via timeout or direct AI-like stepping)
    for (let k = 0; k < pitEntries.length; k += 1) {
      const entry = pitEntries[k];
      if (entry.pitState.phase !== 'none') {
        // Keep LEC moving swiftly through servicing by letting player wheel timeout or simulating fast pit hits
        if (entry.isPlayer && entry.pitState.phase === 'servicing' && entry.pitState.activeCornerIndex < 4) {
          entry.pitState.cornerTimer = 2.5; // immediate good hit each corner
        }
        stepCarPitStop(entry, race, FIXED_DT, SILVERSTONE_TRACK, null);
      }
    }

    // Audit EVERY active pit car for wall bounds & EVERY active pair for zero overlap
    const active = pitEntries.filter((e) => e.pitState.phase !== 'none');
    for (let i = 0; i < active.length; i += 1) {
      const a = active[i];
      const ap = a.pitState;
      if (ap.waitingForBox) sawDoubleStackWait = true;

      if (ap.laneOffset > maxLeftOffset) maxLeftOffset = ap.laneOffset;
      const inWingStraight =
        ap.along >= SILVERSTONE_PIT_LANE.speedLimitStart - 16 &&
        ap.along <= SILVERSTONE_PIT_LANE.speedLimitEnd + 16;

      if (inWingStraight) {
        if (ap.laneOffset < minWingRightOffset) minWingRightOffset = ap.laneOffset;
        if (ap.laneOffset < -5.86 && !wallViolation) {
          wallViolation = `${a.code} Wing right clip: laneOffset=${ap.laneOffset.toFixed(3)} at along=${ap.along.toFixed(2)}`;
        }
      } else {
        if (ap.laneOffset < minChuteRightOffset) minChuteRightOffset = ap.laneOffset;
        if (ap.laneOffset < -1.66 && !wallViolation) {
          wallViolation = `${a.code} chute right clip: laneOffset=${ap.laneOffset.toFixed(3)} at along=${ap.along.toFixed(2)}`;
        }
      }

      if (ap.laneOffset > 1.66 && !wallViolation) {
        wallViolation = `${a.code} pit-wall left clip: laneOffset=${ap.laneOffset.toFixed(3)} at along=${ap.along.toFixed(2)}`;
      }

      for (let j = i + 1; j < active.length; j += 1) {
        const b = active[j];
        const bp = b.pitState;
        const dAlong = Math.abs(ap.along - bp.along);
        const dLat = Math.abs(ap.laneOffset - bp.laneOffset);
        if (dLat < 2.3) {
          if (dAlong < minSameLaneGap) minSameLaneGap = dAlong;
          if (dAlong < 6.5 && !overlapViolation) {
            overlapViolation = `${a.code}(${ap.phase}, along=${ap.along.toFixed(2)}, lat=${ap.laneOffset.toFixed(2)}) vs ${b.code}(${bp.phase}, along=${bp.along.toFixed(2)}, lat=${bp.laneOffset.toFixed(2)}): dAlong=${dAlong.toFixed(2)}m, dLat=${dLat.toFixed(2)}m at t=${simTime.toFixed(2)}s`;
          }
        }
      }
    }

    if (launched.size === 6 && pitEntries.every((e) => e.pitState.pitStopsCompleted >= 1 && e.pitState.phase === 'none')) {
      break;
    }
  }

  assert.equal(overlapViolation, null, `Detected pit-lane car overlap: ${overlapViolation}`);
  assert.equal(wallViolation, null, `Detected pit-wall / chute boundary clip: ${wallViolation}`);
  assert.ok(minSameLaneGap >= 6.5, `Expected minSameLaneGap >= 6.5m, got ${minSameLaneGap.toFixed(3)}m`);
  assert.ok(maxLeftOffset <= 1.66, `Expected maxLeftOffset <= +1.66m, got ${maxLeftOffset.toFixed(3)}m`);
  assert.ok(minChuteRightOffset >= -1.66, `Expected minChuteRightOffset >= -1.66m, got ${minChuteRightOffset.toFixed(3)}m`);
  assert.ok(minWingRightOffset >= -5.86, `Expected minWingRightOffset >= -5.86m, got ${minWingRightOffset.toFixed(3)}m`);
  assert.equal(sawDoubleStackWait, true, 'Expected McLaren Bay 0 double-stack teammate hold (waitingForBox)');

  for (const entry of pitEntries) {
    assert.equal(
      entry.pitState.pitStopsCompleted,
      1,
      `Expected ${entry.code} to complete 1 pit stop cleanly (phase=${entry.pitState.phase}, stops=${entry.pitState.pitStopsCompleted})`,
    );
    assert.equal(entry.pitState.phase, 'none', `Expected ${entry.code} to exit pit lane cleanly`);
  }
});

test('Step 12 Suite 2 — Slow-speed Vale traffic-queue handoff (3.2 m/s, pitRequested=true) clamps wall offset & spaces behind queued car', () => {
  const race = createRaceState({
    track: SILVERSTONE_TRACK,
    playerTeamId: 'ferrari',
    playerDriverSlot: 1,
    totalLaps: 5,
    difficulty: 'pro',
    seed: 1202,
  });
  race.phase = 'racing';
  race.lightsOn = 0;

  const player = race.cars[race.playerIndex];
  const queuedCar = race.cars.find((c) => !c.isPlayer);
  assert.ok(queuedCar, 'Expected an AI car for queued traffic check');

  // Find a main-track point right inside the Vale pit entry chute (along=75, progress ~0.919) near pit lane
  const entrySample = SILVERSTONE_PIT_LANE.samplePit(75, 2.4); // intentionally wide left (+2.4m > +1.65m pit wall limit)
  const mainProj = SILVERSTONE_TRACK.projectPoint(entrySample.x, entrySample.z);

  // Confirm isInPitEntryZone accepts 3.2 m/s when pitRequested=true, and rejects stopped cars (<=2.5 m/s) or non-requested slow cars
  assert.equal(
    SILVERSTONE_PIT_LANE.isInPitEntryZone(mainProj, {
      pitRequested: true,
      speed: 3.2,
      x: entrySample.x,
      z: entrySample.z,
    }),
    true,
    'Expected slow traffic-queued entry (3.2 m/s, pitRequested=true) to be accepted',
  );
  assert.equal(
    SILVERSTONE_PIT_LANE.isInPitEntryZone(mainProj, {
      pitRequested: false,
      speed: 3.2,
      x: entrySample.x,
      z: entrySample.z,
    }),
    false,
    'Expected slow non-requested car (3.2 m/s, pitRequested=false) to be rejected',
  );

  // Place queued AI car right at along=75 inside pit_lane_in at slow speed
  queuedCar.pitState.phase = 'pit_lane_in';
  queuedCar.pitState.along = 75;
  queuedCar.pitState.pitAlong = 75;
  queuedCar.pitState.laneOffset = 0;
  queuedCar.pitState.speed = 4.0;
  queuedCar.pitState.speedingChecked = true;

  // Place player approaching at 3.2 m/s with pitRequested=true near along=75, wide left (+2.4m)
  placeCarAtPitEntry(player, 75, 2.4, 3.2);

  // Step 1 race tick — player should hand off cleanly into pit_lane_in BEHIND queuedCar with clamped laneOffset!
  stepRace(race, { throttle: 0.2, brake: 0, steer: 0, boost: false }, FIXED_DT, SILVERSTONE_TRACK);

  assert.equal(player.pitState.phase, 'pit_lane_in', 'Expected player to transition cleanly into pit_lane_in at 3.2 m/s');
  assert.ok(
    player.pitState.laneOffset <= 1.65 + 1e-6 && player.pitState.laneOffset >= -1.65 - 1e-6,
    `Expected clamped chute laneOffset within [-1.65, +1.65], got ${player.pitState.laneOffset}`,
  );
  const gap = queuedCar.pitState.along - player.pitState.along;
  assert.ok(
    gap >= 6.8,
    `Expected safe spawn separation behind queued car (>= 6.8m), got ${gap.toFixed(3)}m (queued=${queuedCar.pitState.along.toFixed(2)}, player=${player.pitState.along.toFixed(2)})`,
  );
});

test('Step 12 Suite 3 — Safe-release fast-lane lookback (80 km/h car 26m upstream holds release until clear)', () => {
  const race = createRaceState({
    track: SILVERSTONE_TRACK,
    playerTeamId: 'ferrari',
    playerDriverSlot: 1,
    totalLaps: 5,
    difficulty: 'pro',
    seed: 1203,
  });
  race.phase = 'racing';
  race.lightsOn = 0;

  const servicingCar = race.cars.find((c) => c.teamId === 'ferrari');
  const oncomingCar = race.cars.find((c) => c.teamId === 'mercedes');
  assert.ok(servicingCar && oncomingCar);

  const ferrariBox = SILVERSTONE_PIT_LANE.getTeamPitBox('ferrari');
  const mercBox = SILVERSTONE_PIT_LANE.getTeamPitBox('mercedes');
  assert.ok(ferrariBox && mercBox);

  // Put Ferrari in 'releasing' right after crew clearance beat (releaseClearTimer = 0)
  const sp = servicingCar.pitState;
  sp.phase = 'releasing';
  sp.along = ferrariBox.along;
  sp.pitAlong = ferrariBox.along;
  sp.laneOffset = PIT_LANE_CONSTANTS.PIT_BOX_STOP_OFFSET - PIT_LANE_CONSTANTS.FAST_LANE_CENTER_OFFSET;
  sp.speed = 0;
  sp.releaseClearTimer = 0;
  sp.releaseClearProgress = 1;
  race.occupiedBoxes.ferrari = servicingCar.id;

  // Put Mercedes in fast lane 26m upstream of Ferrari box traveling at 80 km/h (22.22 m/s) in pit_lane_out
  const op = oncomingCar.pitState;
  op.phase = 'pit_lane_out';
  op.along = ferrariBox.along - 26;
  op.pitAlong = ferrariBox.along - 26;
  op.laneOffset = 0;
  op.speed = PIT_LANE_CONSTANTS.PIT_SPEED_LIMIT_MS; // 22.22 m/s (80 km/h)

  // Step 1 tick: Ferrari MUST hold with unsafeReleaseHold === true!
  stepCarPitStop(servicingCar, race, FIXED_DT, SILVERSTONE_TRACK, null);
  assert.equal(
    sp.unsafeReleaseHold,
    true,
    'Expected unsafeReleaseHold === true when 80 km/h fast-lane car is 26m upstream',
  );
  assert.equal(sp.speed, 0, 'Expected held car to stay stationary at 0 m/s during unsafeReleaseHold');

  // Step forward while oncoming Mercedes passes cleanly downstream of Ferrari's box
  let released = false;
  for (let i = 0; i < 360; i += 1) {
    stepCarPitStop(oncomingCar, race, FIXED_DT, SILVERSTONE_TRACK, null);
    stepCarPitStop(servicingCar, race, FIXED_DT, SILVERSTONE_TRACK, null);
    if (!sp.unsafeReleaseHold && sp.speed > 1.0) {
      released = true;
      // Confirm oncoming car is cleanly downstream (> 18m past box) before Ferrari launches
      assert.ok(
        op.along > ferrariBox.along + 17.5 || op.phase === 'none',
        `Expected oncoming car cleanly past box (+18m) before release, got delta=${(op.along - ferrariBox.along).toFixed(2)}m`,
      );
      break;
    }
  }
  assert.equal(released, true, 'Expected servicing car to launch cleanly once upstream fast-lane car passed');
});
