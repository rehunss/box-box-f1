import { SILVERSTONE_PIT_LANE, PIT_LANE_CONSTANTS } from '../tracks/silverstonePitLane.js';
import { PIT_GARAGE_TEAM_ORDER } from './roster.js';
import { setCarCompound } from './arcadePhysics.js';
import { repairDamageInPit } from './damageModel.js';

export const PIT_CORNERS = Object.freeze(['fl', 'fr', 'rl', 'rr']);
export const PIT_INPUT_BUFFER_S = 0.08;
export const PIT_COYOTE_TIME_S = 0.055;

const SWEET_MIN = 0.38;
const SWEET_MAX = 0.62;
const GOOD_MIN = 0.24;
const GOOD_MAX = 0.76;
const CORNER_AUTO_TIMEOUT = 2.2;
const RELEASE_CLEAR_DURATION = 0.42;
const WHEELBASE_M = 3.40;
const FAST_LANE_REL = 0;
const STOP_LANE_REL =
  PIT_LANE_CONSTANTS.PIT_BOX_STOP_OFFSET - PIT_LANE_CONSTANTS.FAST_LANE_CENTER_OFFSET; // -5.55m

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function wrapAngle(angle) {
  let a = Number.isFinite(angle) ? angle : 0;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function smoothstep01(u) {
  const t = clamp(u, 0, 1);
  return t * t * (3 - 2 * t);
}

/** Computes analytical curve pose, tangent heading, and Ackermann front-wheel steer angle. */
function sampleSteeredSCurve(along, laneFn) {
  const ds = 0.6;
  const pBack = SILVERSTONE_PIT_LANE.samplePit(along - ds, laneFn(along - ds));
  const pCurr = SILVERSTONE_PIT_LANE.samplePit(along, laneFn(along));
  const pFwd = SILVERSTONE_PIT_LANE.samplePit(along + ds, laneFn(along + ds));

  const heading = Math.atan2(pFwd.x - pBack.x, pFwd.z - pBack.z);
  const h1 = Math.atan2(pCurr.x - pBack.x, pCurr.z - pBack.z);
  const h2 = Math.atan2(pFwd.x - pCurr.x, pFwd.z - pCurr.z);
  const kappa = wrapAngle(h2 - h1) / ds;
  const steerAngle = clamp(Math.atan(WHEELBASE_M * kappa), -0.42, 0.42);

  return {
    x: pCurr.x,
    y: 0,
    z: pCurr.z,
    heading,
    steerAngle,
  };
}

export function createCarPitState(defaultNextCompound = 'medium') {
  return {
    phase: 'none', // 'none' | 'pit_lane_in' | 'entering_box' | 'servicing' | 'releasing' | 'pit_lane_out'
    pitRequested: false,
    nextCompound: defaultNextCompound,
    limiterOn: false,
    pitStopsCompleted: 0,
    lastStopTime: null,
    along: 0,
    laneOffset: 0,
    speed: 0,
    stopTimer: 0,
    speedingChecked: false,
    lapCrossedThisStop: false,
    activeCornerIndex: 0,
    cornerTimer: 0,
    cornerResults: ['pending', 'pending', 'pending', 'pending'],
    cursor: 0.1,
    cursorDir: 1,
    cursorSpeed: 2.15,
    extraHoldTimer: 0,
    releaseLight: 'red', // 'red' | 'amber' | 'green'
    releaseClearTimer: 0,
    releaseClearProgress: 0,
    unsafeReleaseHold: false,
    pitExitMergeTimer: 0,
    repairingWing: false,
    repairingBodywork: false,
    unplannedEntry: false,
    unplannedPassBoxEmitted: false,
    unplannedScrambleTimer: 0,
    unplannedScrambleDuration: 0,
    lateBoxCalled: false,
    canLateBox: false,
    jackLift: 0,
    fumbleSparks: 0,
    waitingForBox: false,
    aiServiceDuration: 2.6,
    releasingTimer: 0,
    hitLockout: 0,
    lastActionForgiven: null,
  };
}

export function createPitBoxOccupancy() {
  const map = {};
  for (let i = 0; i < PIT_GARAGE_TEAM_ORDER.length; i += 1) {
    map[PIT_GARAGE_TEAM_ORDER[i]] = null;
  }
  return map;
}

function applyCornerResult(pitState, result, eventBus, raceTime, teamId, isPlayer = false) {
  const idx = clamp(pitState.activeCornerIndex, 0, 3);
  const corner = PIT_CORNERS[idx];
  pitState.cornerResults[idx] = result;
  pitState.cornerTimer = 0;
  pitState.hitLockout = 0.12;

  if (result === 'perfect') {
    pitState.extraHoldTimer += 0.24;
  } else if (result === 'good') {
    pitState.extraHoldTimer += 0.52;
  } else {
    pitState.extraHoldTimer += 1.45;
    pitState.fumbleSparks = 1.0;
    eventBus?.emit(
      'pitStopFumble',
      {
        isPlayer: Boolean(isPlayer),
        corner,
        teamId,
        penaltyTime: 1.45,
      },
      raceTime,
    );
  }

  pitState.activeCornerIndex += 1;
  pitState.cursor = idx % 2 === 0 ? 0.14 : 0.86;
  pitState.cursorDir = idx % 2 === 0 ? 1 : -1;
}

export function triggerPitWheelAction(pitState, eventBus = null, raceTime = 0, teamId = 'ferrari') {
  if (!pitState || pitState.phase !== 'servicing') return null;
  if ((pitState.unplannedScrambleTimer || 0) > 0) return null;
  if (pitState.activeCornerIndex >= 4 || pitState.hitLockout > 0) return null;

  const c = pitState.cursor;
  const dir = pitState.cursorDir >= 0 ? 1 : -1;
  const speed = Math.max(0.5, Number.isFinite(pitState.cursorSpeed) ? pitState.cursorSpeed : 2.15);
  const bufferDist = PIT_INPUT_BUFFER_S * speed;
  const coyoteDist = PIT_COYOTE_TIME_S * speed;

  let result = 'fumble';
  let forgiven = null;

  if (c >= SWEET_MIN && c <= SWEET_MAX) {
    result = 'perfect';
  } else if (
    (dir > 0 && c > SWEET_MAX && c <= SWEET_MAX + coyoteDist) ||
    (dir < 0 && c < SWEET_MIN && c >= SWEET_MIN - coyoteDist)
  ) {
    // Coyote time: cursor exited green zone within 0.055s
    result = 'good';
    forgiven = 'coyote';
  } else if (
    (dir > 0 && c < SWEET_MIN && c >= SWEET_MIN - bufferDist) ||
    (dir < 0 && c > SWEET_MAX && c <= SWEET_MAX + bufferDist)
  ) {
    // Input buffer: action queued up to 0.08s before entering green zone
    result = 'good';
    forgiven = 'buffer';
  } else if (c >= GOOD_MIN && c <= GOOD_MAX) {
    result = 'good';
  }

  pitState.lastActionForgiven = forgiven;
  applyCornerResult(pitState, result, eventBus, raceTime, teamId, true);
  return result;
}

function resolveAiNextCompound(entry, raceState) {
  const lapsLeft = Math.max(1, raceState.totalLaps - entry.state.lap + 1);
  if (lapsLeft <= 2) return 'soft';
  if (entry.state.compound === 'soft') return 'medium';
  return 'soft';
}

function syncCarToPitPose(state, pose, speed, dt, steerAngle = 0) {
  // Snapshot previous pose BEFORE mutating for smooth sub-frame interpolation
  state.prevX = state.x;
  state.prevZ = state.z;
  state.prevHeading = state.heading;
  state.prevPitch = state.pitch;
  state.prevRoll = state.roll;

  state.x = pose.x;
  state.y = 0;
  state.z = pose.z;
  state.heading = wrapAngle(pose.heading);
  state.speed = speed;
  state.vx = Math.sin(state.heading) * speed;
  state.vz = Math.cos(state.heading) * speed;
  state.steerAngle = steerAngle;
  state.wheelRad += (speed * dt) / 0.355;
  state.activeAero = 0;
  state.ersMode = 'idle';
  state.wallScraping = false;
  state.slipAngle = 0;
  state.lateralG = 0;
  state.longG = 0;
  state.pitch = 0;
  state.roll = 0;
  state.gear = speed < 1 ? 1 : speed < 16 ? 1 : 2;
  state.rpm = speed < 1 ? 0.24 : clamp(0.28 + (speed / 28) * 0.45, 0.28, 0.78);
  state.surface = 'asphalt';

  state.renderX = state.x;
  state.renderZ = state.z;
  state.renderHeading = state.heading;
  state.renderPitch = 0;
  state.renderRoll = 0;
}

/** Kinematic queue cap (38m lookahead) preventing mid-pit-stop car-to-car clipping. */
function applyPitLaneQueueCap(entry, raceState, desiredSpeed, dt) {
  const pit = entry.pitState;
  const cars = raceState?.cars;
  if (!Array.isArray(cars)) return desiredSpeed;

  let capped = desiredSpeed;
  let closestGap = Infinity;
  for (let i = 0; i < cars.length; i += 1) {
    const other = cars[i];
    if (!other || other.id === entry.id) continue;
    const oPit = other.pitState;
    if (!oPit || oPit.phase === 'none') continue;
    if (Math.abs(oPit.laneOffset - pit.laneOffset) >= 2.65) continue;

    const gap = oPit.along - pit.along;
    if (gap > 0 && gap < 38.0) {
      if (gap < closestGap) closestGap = gap;
      if (gap <= 7.4) {
        capped = 0;
      } else {
        const vSafe = Math.sqrt(Math.max(0, 2 * 22 * (gap - 7.8)));
        const matchSpeed = Math.max(0, oPit.speed * 0.92 + Math.max(0, (gap - 9.0) * 1.1));
        capped = Math.min(capped, Math.max(vSafe * 0.9, Math.min(vSafe, matchSpeed)));
      }
    }
  }
  if (capped < pit.speed) {
    const maxBrake = closestGap < 10 ? 38 : 28;
    return Math.max(0, pit.speed + Math.max(-maxBrake * dt, capped - pit.speed));
  }
  return capped;
}

/** Hard longitudinal anti-clipping floor + pit-wall lateral clamp for every moving pit phase. */
function enforcePitSeparation(entry, raceState, prevAlong, nextAlong, nextLaneOffset) {
  const pit = entry.pitState;
  let safeAlong = nextAlong;
  let safeLane = SILVERSTONE_PIT_LANE.clampPitLaneOffset(safeAlong, nextLaneOffset);
  const cars = raceState?.cars;

  if (Array.isArray(cars)) {
    for (let i = 0; i < cars.length; i += 1) {
      const other = cars[i];
      if (!other || other.id === entry.id) continue;
      const oPit = other.pitState;
      if (!oPit || oPit.phase === 'none') continue;
      if (Math.abs(oPit.laneOffset - safeLane) >= 2.45) continue;

      const dAlong = oPit.along - safeAlong;
      if (dAlong > -0.6 && dAlong < 6.8) {
        const clamped = oPit.along - 6.85;
        safeAlong = Math.min(safeAlong, Math.max(prevAlong - 0.1, clamped));
        pit.speed = Math.min(pit.speed, Math.max(0, oPit.speed));
      }
    }
  }

  safeLane = SILVERSTONE_PIT_LANE.clampPitLaneOffset(safeAlong, safeLane);
  return { along: safeAlong, laneOffset: safeLane };
}

function isFastLaneBlockedForRelease(entry, raceState, box) {
  const cars = raceState?.cars;
  if (!Array.isArray(cars)) return false;
  for (let i = 0; i < cars.length; i += 1) {
    const other = cars[i];
    if (!other || other.id === entry.id) continue;
    const oPit = other.pitState;
    if (!oPit || oPit.phase === 'none') continue;

    // Never deadlock waiting for a stopped teammate queued behind us for our own box!
    if (
      other.teamId === entry.teamId &&
      oPit.phase === 'pit_lane_in' &&
      oPit.waitingForBox &&
      oPit.along < box.along
    ) {
      continue;
    }

    // Expanded upstream/downstream fast-lane check (skip stationary queued cars far upstream)
    if (
      Math.abs(oPit.laneOffset) < 2.8 &&
      oPit.along >= box.along - 36 &&
      oPit.along <= box.along + 18 &&
      !(oPit.phase === 'pit_lane_in' && oPit.waitingForBox && oPit.speed < 1 && oPit.along < box.along - 6)
    ) {
      return true;
    }

    // Adjacent downstream S-curve crossing check (avoid releasing into an incoming car)
    if (
      oPit.phase === 'entering_box' &&
      oPit.along >= box.along - 4 &&
      oPit.along <= box.along + 25 &&
      oPit.laneOffset < -0.5
    ) {
      return true;
    }
  }
  return false;
}

function updatePitLapProgress(entry, prevAlong, prevProgress, raceState, track, dt, eventBus) {
  const pit = entry.pitState;
  const state = entry.state;
  state.lapTime = Math.max(0, (state.lapTime || 0) + dt);
  state.raceTime = Math.max(0, (state.raceTime || 0) + dt);

  const proj = track.projectPoint(state.x, state.z, state.trackIndex);
  state.progress = proj.progress;
  state.trackIndex = proj.index;
  state.lateralOffset = proj.lateralOffset;
  state.cornerName = proj.cornerName;

  const sfAlong = SILVERSTONE_PIT_LANE.startFinishAlong;
  const crossedByAlong = prevAlong < sfAlong && pit.along >= sfAlong;
  const crossedByProgress = prevProgress > 0.85 && proj.progress < 0.15;

  if (!pit.lapCrossedThisStop && (crossedByAlong || crossedByProgress)) {
    pit.lapCrossedThisStop = true;
    if (state.lap < 1) {
      state.lap = 1;
      state.lapTime = 0;
    } else {
      const completedLap = state.lap;
      const valid = !state.trackLimits?.lapInvalid;
      state.lastLapTime = state.lapTime;
      let isBest = false;
      if (
        valid &&
        (state.bestLapTime === null || state.lapTime < state.bestLapTime)
      ) {
        state.bestLapTime = state.lapTime;
        isBest = true;
      }
      state.lap += 1;
      state.lapTime = 0;
      if (state.trackLimits) state.trackLimits.lapInvalid = false;

      eventBus?.emit(
        'lapComplete',
        {
          lap: completedLap,
          lapTime: state.lastLapTime,
          bestLapTime: state.bestLapTime,
          isBest,
          valid,
          inPit: true,
        },
        raceState.raceTime,
      );
    }
  }
}

export function stepCarPitStop(entry, raceState, dt, track, eventBus = null) {
  const pit = entry.pitState;
  const state = entry.state;
  if (!pit || pit.phase === 'none') {
    state.inPit = false;
    state.pitPhase = 'none';
    state.pitJackLift = 0;
    return false;
  }

  const box = SILVERSTONE_PIT_LANE.getTeamPitBox(entry.teamId);
  const occupied = raceState.occupiedBoxes || (raceState.occupiedBoxes = createPitBoxOccupancy());
  const limitMs = PIT_LANE_CONSTANTS.PIT_SPEED_LIMIT_MS;
  const penaltyMs = PIT_LANE_CONSTANTS.PIT_SPEED_PENALTY_THRESHOLD_MS;

  const prevAlong = pit.along;
  const prevProgress = state.progress;

  pit.fumbleSparks = Math.max(0, pit.fumbleSparks - dt * 2.2);
  pit.hitLockout = Math.max(0, pit.hitLockout - dt);
  pit.waitingForBox = false;
  pit.unsafeReleaseHold = false;
  state.inPit = true;
  state.pitPhase = pit.phase;

  if (pit.phase === 'pit_lane_in') {
    if (pit.along === 0 && Number.isFinite(pit.pitAlong) && pit.pitAlong > 0) {
      pit.along = pit.pitAlong;
    }
    if (pit.speed === 0 && Math.abs(state.speed) > 1) {
      pit.speed = Math.abs(state.speed);
    }

    pit.releaseLight = 'red';
    const preStepAlong = pit.along;
    const isPlayerSpeedingIn =
      entry.isPlayer &&
      !pit.limiterOn &&
      !pit.speedingChecked &&
      pit.along <= SILVERSTONE_PIT_LANE.speedLimitStart &&
      pit.speed > penaltyMs;

    const distToLimit = SILVERSTONE_PIT_LANE.speedLimitStart - pit.along;
    let targetSpeed = isPlayerSpeedingIn
      ? pit.speed
      : distToLimit > 35
        ? 36
        : limitMs;
    const maxAccel = targetSpeed < pit.speed ? 24 : 16;
    targetSpeed = pit.speed + clamp(targetSpeed - pit.speed, -maxAccel * dt, maxAccel * dt);

    // Teammate double-stack hold strictly centered on straight so Bay 0 never backs into Vale wall
    const holder = occupied[entry.teamId];
    const holdAlong = Math.max(SILVERSTONE_PIT_LANE.speedLimitStart + 4, box.enterAlong - 9);
    if (holder && holder !== entry.id && pit.along >= holdAlong - 12) {
      pit.waitingForBox = true;
      const desiredSpd = pit.along >= holdAlong ? 0 : Math.min(targetSpeed, (holdAlong - pit.along) * 1.8);
      targetSpeed = Math.max(0, pit.speed + clamp(desiredSpd - pit.speed, -26 * dt, 10 * dt));
    }

    pit.speed = applyPitLaneQueueCap(entry, raceState, targetSpeed, dt);
    const nextAlong = pit.along + pit.speed * dt;
    const nextLaneOffset = pit.laneOffset + (FAST_LANE_REL - pit.laneOffset) * Math.min(1, dt * 6);
    const sep = enforcePitSeparation(entry, raceState, prevAlong, nextAlong, nextLaneOffset);
    pit.along = sep.along;
    pit.pitAlong = sep.along;
    pit.laneOffset = sep.laneOffset;

    if (
      !pit.speedingChecked &&
      preStepAlong < SILVERSTONE_PIT_LANE.speedLimitStart + 2 &&
      pit.along >= SILVERSTONE_PIT_LANE.speedLimitStart
    ) {
      pit.speedingChecked = true;
      if (entry.isPlayer && pit.speed > penaltyMs && !pit.limiterOn) {
        state.trackLimits.penaltySeconds += 5;
        eventBus?.emit(
          'pitSpeeding',
          {
            isPlayer: Boolean(entry.isPlayer),
            speedKmh: Math.round(pit.speed * 3.6),
            penaltyAdded: 5,
            totalPenalty: state.trackLimits.penaltySeconds,
          },
          raceState.raceTime,
        );
      }
    }

    if (pit.unplannedEntry) {
      pit.canLateBox = pit.along < box.enterAlong - 12;
    }

    if (
      (!occupied[entry.teamId] || occupied[entry.teamId] === entry.id) &&
      pit.along >= box.enterAlong
    ) {
      occupied[entry.teamId] = entry.id;
      pit.phase = 'entering_box';
      pit.canLateBox = false;
    }

    const pose = SILVERSTONE_PIT_LANE.samplePit(pit.along, pit.laneOffset);
    syncCarToPitPose(state, pose, pit.speed, dt, 0);
    state.pitJackLift = 0;
    updatePitLapProgress(entry, prevAlong, prevProgress, raceState, track, dt, eventBus);
    return true;
  }

  if (pit.phase === 'entering_box') {
    occupied[entry.teamId] = entry.id;
    pit.releaseLight = 'amber';
    const remaining = Math.max(0, box.along - pit.along);
    const rawTarget = clamp(remaining * 1.35, 2.0, 14.0);
    const rampedSpeed = pit.speed + clamp(rawTarget - pit.speed, -22 * dt, 10 * dt);
    pit.speed = applyPitLaneQueueCap(entry, raceState, rampedSpeed, dt);

    const entryLaneFn = (a) => {
      const u = clamp((a - box.enterAlong) / Math.max(1, box.along - box.enterAlong), 0, 1);
      return FAST_LANE_REL + (STOP_LANE_REL - FAST_LANE_REL) * smoothstep01(u);
    };
    const nextAlong = pit.along + pit.speed * dt;
    const sep = enforcePitSeparation(entry, raceState, prevAlong, nextAlong, entryLaneFn(nextAlong));
    pit.along = sep.along;
    pit.pitAlong = sep.along;
    pit.laneOffset = sep.laneOffset;

    const steeredPose = sampleSteeredSCurve(pit.along, entryLaneFn);

    if (pit.along >= box.along - 0.15) {
      pit.along = box.along;
      pit.pitAlong = box.along;
      pit.laneOffset = STOP_LANE_REL;
      pit.speed = 0;
      pit.phase = 'servicing';
      pit.stopTimer = 0;
      pit.activeCornerIndex = 0;
      pit.cornerTimer = 0;
      pit.cornerResults = ['pending', 'pending', 'pending', 'pending'];
      pit.extraHoldTimer = 0;
      pit.cursor = 0.12;
      pit.cursorDir = 1;
      pit.releaseLight = 'red';
      pit.releaseClearTimer = 0;
      pit.releaseClearProgress = 0;
      // Realistic mode: wing / bodywork repair hold when any part >= 30%
      const dmg = state.damage;
      const isReal = raceState.physicsMode === 'realistic';
      const needsWingRepair = isReal && (dmg?.frontWing ?? 0) >= 30;
      const needsBodyRepair =
        isReal &&
        ((dmg?.rearWing ?? 0) >= 30 ||
          (dmg?.sidepods ?? 0) >= 30 ||
          (dmg?.body ?? 0) >= 30 ||
          (dmg?.floor ?? 0) >= 30);
      pit.repairingWing = needsWingRepair;
      pit.repairingBodywork = needsBodyRepair;
      const repairHold =
        needsWingRepair && needsBodyRepair
          ? 7.5
          : needsWingRepair || needsBodyRepair
            ? 5.5
            : 0;
      pit.extraHoldTimer = repairHold;

      if (pit.unplannedEntry) {
        pit.unplannedScrambleDuration = 4.2;
        pit.unplannedScrambleTimer = 4.2;
        eventBus?.emit(
          'unplannedPitPanic',
          {
            isPlayer: Boolean(entry.isPlayer),
            teamId: entry.teamId,
            delaySeconds: 4.2,
          },
          raceState.raceTime,
        );
      } else if (pit.lateBoxCalled) {
        pit.unplannedScrambleDuration = 1.8;
        pit.unplannedScrambleTimer = 1.8;
        eventBus?.emit(
          'unplannedPitPanic',
          {
            isPlayer: Boolean(entry.isPlayer),
            teamId: entry.teamId,
            delaySeconds: 1.8,
            lateCall: true,
          },
          raceState.raceTime,
        );
      } else {
        pit.unplannedScrambleDuration = 0;
        pit.unplannedScrambleTimer = 0;
      }

      pit.aiServiceDuration =
        2.2 + ((entry.number * 17) % 12) * 0.09 + repairHold;
    }

    syncCarToPitPose(state, steeredPose, pit.speed, dt, steeredPose.steerAngle);
    state.pitJackLift = 0;
    updatePitLapProgress(entry, prevAlong, prevProgress, raceState, track, dt, eventBus);
    return true;
  }

  if (pit.phase === 'servicing') {
    occupied[entry.teamId] = entry.id;
    pit.stopTimer += dt;
    pit.speed = 0;

    // Comedic crew panic scramble pause: car stays on the deck, jack lowered, wheel gun locked!
    if ((pit.unplannedScrambleTimer || 0) > 0) {
      pit.unplannedScrambleTimer = Math.max(0, pit.unplannedScrambleTimer - dt);
      pit.jackLift = 0;
      pit.releaseLight = 'red';
      const pose = SILVERSTONE_PIT_LANE.samplePit(box.along, STOP_LANE_REL);
      syncCarToPitPose(state, pose, 0, dt, 0);
      state.pitJackLift = 0;
      updatePitLapProgress(entry, prevAlong, prevProgress, raceState, track, dt, eventBus);
      return true;
    }

    pit.jackLift = clamp(pit.jackLift + dt * 5.2, 0, 1);

    let doneServicing = false;

    if (entry.isPlayer) {
      if (pit.activeCornerIndex < 4) {
        pit.cornerTimer += dt;
        pit.cursor += pit.cursorDir * pit.cursorSpeed * dt;
        if (pit.cursor >= 1) {
          pit.cursor = 1;
          pit.cursorDir = -1;
        } else if (pit.cursor <= 0) {
          pit.cursor = 0;
          pit.cursorDir = 1;
        }

        if (pit.cornerTimer >= CORNER_AUTO_TIMEOUT) {
          applyCornerResult(pit, 'good', eventBus, raceState.raceTime, entry.teamId, entry.isPlayer);
        }
      } else {
        pit.extraHoldTimer = Math.max(0, pit.extraHoldTimer - dt);
        if (pit.extraHoldTimer <= 0.25) pit.releaseLight = 'amber';
        if (pit.extraHoldTimer <= 0) doneServicing = true;
      }
    } else {
      const doneCount = Math.min(4, Math.floor((pit.stopTimer / pit.aiServiceDuration) * 4));
      for (let i = 0; i < doneCount; i += 1) pit.cornerResults[i] = 'good';
      pit.activeCornerIndex = doneCount;
      if (pit.stopTimer >= pit.aiServiceDuration - 0.3) pit.releaseLight = 'amber';
      if (pit.stopTimer >= pit.aiServiceDuration) doneServicing = true;
    }

    // Pre-lock front wheels slightly left right before launch!
    const preSteer =
      pit.activeCornerIndex >= 3 && pit.extraHoldTimer <= 0.28 ? 0.30 : 0;

    if (doneServicing) {
      const resolvedCompound = entry.isPlayer
        ? pit.nextCompound
        : resolveAiNextCompound(entry, raceState);
      setCarCompound(state, resolvedCompound, { freshFromBlankets: true });
      if (state.damage) {
        repairDamageInPit(state.damage, {
          repairFrontWing: true,
          repairAllBodywork: raceState.physicsMode === 'realistic',
        });
      }
      pit.repairingWing = false;
      pit.repairingBodywork = false;
      pit.unplannedEntry = false;
      pit.unplannedScrambleTimer = 0;
      pit.unplannedScrambleDuration = 0;
      pit.lateBoxCalled = false;
      pit.canLateBox = false;
      pit.nextCompound = resolvedCompound;
      pit.pitStopsCompleted += 1;
      pit.lastStopTime = pit.stopTimer;
      pit.pitRequested = false;

      // Choreographed 0.42s front-jack exit clearance beat BEFORE turning green!
      pit.releaseLight = 'amber';
      pit.phase = 'releasing';
      pit.releaseClearTimer = RELEASE_CLEAR_DURATION;
      pit.releaseClearProgress = 0;
      pit.releasingTimer = RELEASE_CLEAR_DURATION;

      eventBus?.emit(
        'pitStopComplete',
        {
          isPlayer: Boolean(entry.isPlayer),
          teamId: entry.teamId,
          code: entry.code,
          duration: pit.stopTimer,
          compound: resolvedCompound,
        },
        raceState.raceTime,
      );

      if (entry.isPlayer && pit.stopTimer < 2.2) {
        eventBus?.emit(
          'pitStopRecord',
          {
            isPlayer: true,
            teamId: entry.teamId,
            duration: pit.stopTimer,
            compound: resolvedCompound,
          },
          raceState.raceTime,
        );
      }
    }

    const pose = SILVERSTONE_PIT_LANE.samplePit(box.along, STOP_LANE_REL);
    syncCarToPitPose(state, pose, 0, dt, preSteer);
    state.pitJackLift = pit.jackLift;
    updatePitLapProgress(entry, prevAlong, prevProgress, raceState, track, dt, eventBus);
    return true;
  }

  if (pit.phase === 'releasing') {
    const blocked =
      pit.along < box.along + 1.0 &&
      isFastLaneBlockedForRelease(entry, raceState, box);
    pit.unsafeReleaseHold = blocked;

    // 0.42s pre-launch clearance beat: car stays 100% stationary while jack drops & crew clears!
    if (pit.releaseClearTimer > 0 || blocked) {
      pit.releaseClearTimer = Math.max(0, pit.releaseClearTimer - dt);
      pit.releaseClearProgress = clamp(
        1 - pit.releaseClearTimer / RELEASE_CLEAR_DURATION,
        0,
        1,
      );
      pit.jackLift = clamp(pit.jackLift - dt * 6.5, 0, 1);
      pit.releaseLight = 'amber';
      pit.speed = 0;

      const pose = SILVERSTONE_PIT_LANE.samplePit(box.along, STOP_LANE_REL);
      syncCarToPitPose(state, pose, 0, dt, 0.34);
      state.pitJackLift = pit.jackLift;
      updatePitLapProgress(entry, prevAlong, prevProgress, raceState, track, dt, eventBus);
      return true;
    }

    // Crew completely clear + fast lane safe -> GREEN LIGHT LAUNCH!
    pit.releaseClearProgress = 1;
    pit.releaseLight = 'green';
    pit.jackLift = 0;
    pit.releasingTimer = 0;

    const targetSpeed = limitMs;
    const rampedSpeed = pit.speed + clamp(targetSpeed - pit.speed, -10 * dt, 18 * dt);
    pit.speed = applyPitLaneQueueCap(entry, raceState, rampedSpeed, dt);

    const exitLaneFn = (a) => {
      const u = clamp((a - box.along) / Math.max(1, box.exitAlong - box.along), 0, 1);
      return STOP_LANE_REL + (FAST_LANE_REL - STOP_LANE_REL) * smoothstep01(u);
    };
    const nextAlong = pit.along + pit.speed * dt;
    const sep = enforcePitSeparation(entry, raceState, prevAlong, nextAlong, exitLaneFn(nextAlong));
    pit.along = sep.along;
    pit.pitAlong = sep.along;
    pit.laneOffset = sep.laneOffset;

    const steeredPose = sampleSteeredSCurve(pit.along, exitLaneFn);

    if (pit.along >= box.exitAlong) {
      if (occupied[entry.teamId] === entry.id) occupied[entry.teamId] = null;
      pit.phase = 'pit_lane_out';
      pit.laneOffset = FAST_LANE_REL;
    }

    syncCarToPitPose(state, steeredPose, pit.speed, dt, steeredPose.steerAngle);
    state.pitJackLift = 0;
    updatePitLapProgress(entry, prevAlong, prevProgress, raceState, track, dt, eventBus);
    return true;
  }

  if (pit.phase === 'pit_lane_out') {
    pit.jackLift = 0;
    pit.releaseLight = 'red';
    const pastSpeedLimit = pit.along >= SILVERSTONE_PIT_LANE.speedLimitEnd;
    // Match main-track Abbey approach speed (~245 km/h) after passing speed-limit end line
    const rawTarget = pastSpeedLimit ? 68 : limitMs;
    const accelRate = pastSpeedLimit ? 22 : 18;
    const rampedTarget = pit.speed + clamp(rawTarget - pit.speed, -12 * dt, accelRate * dt);
    pit.speed = applyPitLaneQueueCap(entry, raceState, rampedTarget, dt);
    const nextAlong = pit.along + pit.speed * dt;
    const nextLaneOffset = pit.laneOffset + (FAST_LANE_REL - pit.laneOffset) * Math.min(1, dt * 6);
    const sep = enforcePitSeparation(entry, raceState, prevAlong, nextAlong, nextLaneOffset);
    pit.along = sep.along;
    pit.pitAlong = sep.along;
    pit.laneOffset = sep.laneOffset;

    const pose = SILVERSTONE_PIT_LANE.samplePit(pit.along, pit.laneOffset);
    syncCarToPitPose(state, pose, pit.speed, dt, 0);
    state.pitJackLift = 0;
    updatePitLapProgress(entry, prevAlong, prevProgress, raceState, track, dt, eventBus);

    if (pit.along >= SILVERSTONE_PIT_LANE.totalLength - 0.5) {
      pit.phase = 'none';
      pit.speedingChecked = false;
      pit.lapCrossedThisStop = false;
      pit.releaseClearTimer = 0;
      pit.releaseClearProgress = 0;
      pit.unsafeReleaseHold = false;
      pit.unplannedEntry = false;
      pit.unplannedPassBoxEmitted = false;
      pit.unplannedScrambleTimer = 0;
      pit.unplannedScrambleDuration = 0;
      pit.lateBoxCalled = false;
      pit.canLateBox = false;
      pit.repairingWing = false;
      pit.repairingBodywork = false;
      pit.pitExitMergeTimer = 2.2;
      state.inPit = false;
      state.pitPhase = 'none';
      state.pitJackLift = 0;
      // Align velocity smoothly along track merge heading
      const mergeProj = track.projectPoint(state.x, state.z, state.trackIndex);
      const mergeSpeed = Math.max(24, state.speed);
      state.heading = mergeProj.heading;
      state.vx = Math.sin(mergeProj.heading) * mergeSpeed;
      state.vz = Math.cos(mergeProj.heading) * mergeSpeed;
      state.speed = mergeSpeed;
    }

    return true;
  }

  return false;
}
