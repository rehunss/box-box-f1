import { SILVERSTONE_TRACK } from '../tracks/silverstone.js';
import { SILVERSTONE_PIT_LANE, PIT_LANE_CONSTANTS } from '../tracks/silverstonePitLane.js';
import {
  FIXED_DT,
  createInitialCarState,
  interpolateCarPose,
  setCarCompound,
  stepArcadeCar,
} from './arcadePhysics.js';
import { buildRaceGridRoster } from './roster.js';
import { createAiController, computeAiInput } from './aiDriver.js';
import {
  createCarPitState,
  createPitBoxOccupancy,
  triggerPitWheelAction,
  stepCarPitStop,
} from './pitStop.js';
import { createDamageState, applyImpactDamage } from './damageModel.js';
import { createTrackLimitsState } from './trackLimits.js';

export const DEFAULT_TOTAL_LAPS = 5;
export const START_GANTRY_DISTANCE = 184;
export const GRID_BOX_FRONT_BASE = 178;
export const GRID_ROW_STAGGER = 8.0;
export const GRID_CAR_CENTER_BACKSET = 2.68;
export const MANDATORY_PIT_STOPS = 1;
export const NO_PIT_PENALTY_SECONDS = 30;

const LIGHT_INTERVAL_S = 0.70;
const LIGHTS_OUT_FLASH_DURATION = 1.4;
const JUMP_START_PENALTY_S = 5;
const AVERAGE_LAP_SECONDS = 78;

const CAR_COLLISION_WIDTH = 2.4;
const CAR_COLLISION_LENGTH = 5.0;
const CONTACT_EVENT_COOLDOWN = 0.8;
const POSITION_DELTA_DURATION = 2.2;
const MIN_VALID_SECTOR_TIME = 2.0;

const collisionMetaMap = new WeakMap();

function getCollisionMeta(raceState) {
  let meta = collisionMetaMap.get(raceState);
  if (!meta) {
    meta = { contactCooldown: 0 };
    collisionMetaMap.set(raceState, meta);
  }
  return meta;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function createEmptySectors() {
  return [
    { time: null, status: 'none' },
    { time: null, status: 'none' },
    { time: null, status: 'none' },
  ];
}

function recordSectorSplit(carEntry, sectorIdx, raceState) {
  const sectorTime = raceState.raceTime - carEntry.sectorStartTime;
  carEntry.sectorStartTime = raceState.raceTime;
  if (!Number.isFinite(sectorTime) || sectorTime <= MIN_VALID_SECTOR_TIME) return;

  const overallBest = raceState.bestSectors[sectorIdx];
  const personalBest = carEntry.personalBestSectors[sectorIdx];

  let status = 'yellow';
  if (overallBest === null || sectorTime < overallBest) {
    status = 'purple';
    raceState.bestSectors[sectorIdx] = sectorTime;
    carEntry.personalBestSectors[sectorIdx] = sectorTime;
  } else if (personalBest === null || sectorTime < personalBest) {
    status = 'green';
    carEntry.personalBestSectors[sectorIdx] = sectorTime;
  }

  carEntry.sectors[sectorIdx] = { time: sectorTime, status };
}

function computeLightsOutHold(seed = 42) {
  const s = Number.isFinite(seed) ? Math.abs(seed) : 42;
  const frac = ((Math.imul(s + 17, 1664525) + 1013904223) >>> 0) / 4294967296;
  return 0.75 + frac * 0.50;
}

function computeSector(progress) {
  if (progress < 0.333) return 1;
  if (progress < 0.667) return 2;
  return 3;
}

function placeCarOnGridSlot(carState, track, gridPosition) {
  const i = Math.max(0, gridPosition - 1);
  // 22 FIA-spec starting grid slots matching SilverstoneCircuitV2 painted boxes.
  // Backset car center by 2.15m so front axle (+1.70m) aligns with yellow FIA mark
  // and front tyre leading edge (+2.05m) sits strictly behind the front white line!
  const boxFrontDist = GRID_BOX_FRONT_BASE - i * GRID_ROW_STAGGER;
  const distance = boxFrontDist - GRID_CAR_CENTER_BACKSET;
  const length = Number.isFinite(track?.length) && track.length > 0 ? track.length : 5887;
  const progress = ((distance / length) % 1 + 1) % 1;
  const lateralOffset = i % 2 === 1 ? -3.2 : 3.2;

  const pose = track.getStartPose(progress, lateralOffset);
  const proj = track.projectPoint(pose.x, pose.z, -1);

  carState.x = pose.x;
  carState.y = 0;
  carState.z = pose.z;
  carState.heading = pose.heading;
  carState.prevX = pose.x;
  carState.prevZ = pose.z;
  carState.prevHeading = pose.heading;
  carState.prevPitch = 0;
  carState.prevRoll = 0;
  carState.renderX = pose.x;
  carState.renderZ = pose.z;
  carState.renderHeading = pose.heading;
  carState.renderPitch = 0;
  carState.renderRoll = 0;
  carState.speed = 0;
  carState.vx = 0;
  carState.vz = 0;
  carState.lateralOffset = proj.lateralOffset;
  carState.progress = proj.progress;
  carState.trackIndex = proj.index;
  carState.surface = proj.surface || 'asphalt';
  carState.cornerName = proj.cornerName || 'Hamilton Straight';
  carState.inAeroZone = Boolean(proj.inAeroZone);
  carState.inPit = false;
  carState.pitPhase = 'none';
  carState.pitJackLift = 0;
  // Grid slots P15..P22 sit behind the start/finish line (distance < 0);
  // start them on lap 0 so totalProgress stays strictly ordered P1 > ... > P22!
  carState.lap = distance < 0 ? 0 : 1;
  return carState;
}

export function placeCarForTimeTrialRollingStart(carState, track = SILVERSTONE_TRACK) {
  const progress = 0.945;
  const speed = 62;
  const pose = track.getStartPose(progress, 0);
  const proj = track.projectPoint(pose.x, pose.z, -1);

  carState.x = pose.x;
  carState.y = 0;
  carState.z = pose.z;
  carState.heading = pose.heading;
  carState.prevX = pose.x;
  carState.prevZ = pose.z;
  carState.prevHeading = pose.heading;
  carState.prevPitch = 0;
  carState.prevRoll = 0;
  carState.renderX = pose.x;
  carState.renderZ = pose.z;
  carState.renderHeading = pose.heading;
  carState.renderPitch = 0;
  carState.renderRoll = 0;
  carState.speed = speed;
  carState.vx = Math.sin(pose.heading) * speed;
  carState.vz = Math.cos(pose.heading) * speed;
  carState.steerAngle = 0;
  carState.gear = 6;
  carState.rpm = 0.78;
  carState.activeAero = 0;
  carState.ers = 1.0;
  carState.ersMode = 'idle';
  carState.lateralOffset = proj.lateralOffset;
  carState.progress = proj.progress;
  carState.trackIndex = proj.index;
  carState.surface = proj.surface || 'asphalt';
  carState.cornerName = proj.cornerName || 'Hamilton Straight';
  carState.inAeroZone = Boolean(proj.inAeroZone);
  carState.inPit = false;
  carState.pitPhase = 'none';
  carState.pitJackLift = 0;
  carState.wallScraping = false;
  carState.slipAngle = 0;
  carState.lateralG = 0;
  carState.longG = 0;
  carState.pitch = 0;
  carState.roll = 0;
  carState.brakeHeat = 0;
  carState.lap = 0;
  carState.lapTime = 0;
  carState.currentLapValid = true;
  carState.pitStopsCompleted = 0;
  return carState;
}

function computeAeroWake(carEntry, allCars, track) {
  const s = carEntry?.state;
  if (!s || (carEntry.pitState?.phase ?? 'none') !== 'none' || Math.abs(s.speed) < 12) {
    return { slipstream: 0, dirtyAir: 0, aeroState: 'clean' };
  }

  const length = Number.isFinite(track?.length) && track.length > 0 ? track.length : 5887;
  const proj = track.projectPoint(s.x, s.z, s.trackIndex);
  const absCurv = Math.abs(proj?.curvature || 0);
  const speed = Math.abs(s.speed);

  let slipstream = 0;
  let dirtyAir = 0;

  for (let i = 0; i < allCars.length; i += 1) {
    const other = allCars[i];
    if (!other || other.id === carEntry.id) continue;
    if ((other.pitState?.phase ?? 'none') !== 'none') continue;
    const os = other.state;
    if (!os) continue;

    let dProg = os.progress - s.progress;
    if (dProg < -0.5) dProg += 1;
    if (dProg > 0.5) dProg -= 1;
    const distAhead = dProg * length;
    if (distAhead < 3.0 || distAhead > 32.0) continue;

    const latDiff = Math.abs(os.lateralOffset - s.lateralOffset);
    if (latDiff >= 3.2) continue;

    const latFactor = clamp(1 - latDiff / 3.2, 0, 1);

    if (distAhead >= 3.5 && distAhead <= 32.0 && latDiff < 2.2) {
      const distFactor =
        distAhead <= 16
          ? clamp((distAhead - 3.0) / 8.0, 0.3, 1)
          : clamp(1 - (distAhead - 16) / 16.0, 0, 1);
      slipstream = Math.max(slipstream, clamp(distFactor * clamp(1 - latDiff / 2.2, 0, 1), 0, 1));
    }

    if (distAhead >= 3.0 && distAhead <= 24.0 && speed > 32 && absCurv > 0.0025) {
      const distFactor = clamp(1 - (distAhead - 3.0) / 21.0, 0, 1);
      dirtyAir = Math.max(dirtyAir, clamp(distFactor * latFactor * 1.15, 0, 1));
    }
  }

  const aeroState =
    dirtyAir > 0.25 && absCurv > 0.0025
      ? 'dirty'
      : slipstream > 0.25
        ? 'slipstream'
        : 'clean';

  return { slipstream, dirtyAir, aeroState };
}

function resolveCarCollisions(cars, eventBus, raceTime, meta, physicsMode = 'arcade') {
  const halfW = CAR_COLLISION_WIDTH;
  const halfL = CAR_COLLISION_LENGTH;
  const maxCheckSq = (halfL + 1.0) * (halfL + 1.0);

  for (let i = 0; i < cars.length; i += 1) {
    const aEntry = cars[i];
    const aPitPhase = aEntry.pitState?.phase ?? 'none';
    if (aPitPhase === 'entering_box' || aPitPhase === 'servicing' || aPitPhase === 'releasing') continue;
    const a = aEntry.state;

    for (let j = i + 1; j < cars.length; j += 1) {
      const bEntry = cars[j];
      const bPitPhase = bEntry.pitState?.phase ?? 'none';
      if (bPitPhase === 'entering_box' || bPitPhase === 'servicing' || bPitPhase === 'releasing') continue;
      // Both cars inside pit lane use longitudinal anti-overlap queue — never collide/jitter
      if (aPitPhase !== 'none' && bPitPhase !== 'none') continue;
      if (aPitPhase !== 'none' || bPitPhase !== 'none') continue;
      const b = bEntry.state;

      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const distSq = dx * dx + dz * dz;
      if (distSq > maxCheckSq) continue;

      const avgHeading = Math.atan2(
        Math.sin(a.heading) + Math.sin(b.heading),
        Math.cos(a.heading) + Math.cos(b.heading),
      );
      const fx = Math.sin(avgHeading);
      const fz = Math.cos(avgHeading);
      const lx = fz;
      const lz = -fx;

      const localF = dx * fx + dz * fz;
      const localL = dx * lx + dz * lz;

      const normF = localF / halfL;
      const normL = localL / halfW;
      const ellipDistSq = normF * normF + normL * normL;
      if (ellipDistSq >= 1.0) continue;

      const ellipDist = Math.sqrt(Math.max(1e-6, ellipDistSq));
      let sepLocalF = 0;
      let sepLocalL = 0;

      if (ellipDist < 1e-3) {
        sepLocalL = (i % 2 === 0 ? 1 : -1) * halfW * 0.5;
      } else {
        const pushScale = (1 - ellipDist) / ellipDist;
        sepLocalF = localF * pushScale;
        sepLocalL = localL * pushScale;
      }

      const pushLen = Math.hypot(sepLocalF, sepLocalL);
      const maxPush = 0.55;
      if (pushLen > maxPush) {
        const s = maxPush / pushLen;
        sepLocalF *= s;
        sepLocalL *= s;
      }

      // Soft damped separation (0.38 per step) eliminates side-by-side AI pack ping-pong jitter!
      const rawSepF = fx * sepLocalF + lx * sepLocalL;
      const rawSepZ = fz * sepLocalF + lz * sepLocalL;
      let sepWorldX = rawSepF * 0.38;
      let sepWorldZ = rawSepZ * 0.38;

      // Pass 2: Hard anti-penetration floor prevents hulls clipping inside ellipDist < 0.86
      if (ellipDist < 0.86) {
        const floorPushScale = (0.90 - ellipDist) / Math.max(0.05, ellipDist);
        const floorX = fx * (localF * floorPushScale) + lx * (localL * floorPushScale);
        const floorZ = fz * (localF * floorPushScale) + lz * (localL * floorPushScale);
        const floorLen = Math.hypot(floorX, floorZ);
        if (floorLen > Math.hypot(sepWorldX, sepWorldZ)) {
          const clampFloor = Math.min(floorLen, 0.95) / Math.max(1e-6, floorLen);
          sepWorldX = floorX * clampFloor;
          sepWorldZ = floorZ * clampFloor;
        }
      }

      // If one car is freshly merging from Abbey pit exit, yield gently away from the racing line
      const aMerging = (aEntry.pitState?.pitExitMergeTimer ?? 0) > 1.6;
      const bMerging = (bEntry.pitState?.pitExitMergeTimer ?? 0) > 1.6;
      const aShare = aMerging && !bMerging ? 0.72 : bMerging && !aMerging ? 0.28 : 0.5;
      const bShare = 1 - aShare;

      a.x -= sepWorldX * aShare;
      a.z -= sepWorldZ * aShare;
      b.x += sepWorldX * bShare;
      b.z += sepWorldZ * bShare;

      const nx = pushLen > 1e-6 ? rawSepF / pushLen : lx;
      const nz = pushLen > 1e-6 ? rawSepZ / pushLen : lz;

      const rvx = b.vx - a.vx;
      const rvz = b.vz - a.vz;
      const relAlongN = rvx * nx + rvz * nz;

      if (relAlongN < 0) {
        const impulse = clamp(-relAlongN * 0.36, 0, 12);
        a.vx -= nx * impulse;
        a.vz -= nz * impulse;
        b.vx += nx * impulse;
        b.vz += nz * impulse;

        // Very gentle scrub per tick (0.992) so multi-tick wheel rubs never murder pack speed
        a.vx *= 0.992;
        a.vz *= 0.992;
        b.vx *= 0.992;
        b.vz *= 0.992;

        a.speed = a.vx * Math.sin(a.heading) + a.vz * Math.cos(a.heading);
        b.speed = b.vx * Math.sin(b.heading) + b.vz * Math.cos(b.heading);
      }

        const impactSpeed = Math.abs(relAlongN);
        if (physicsMode === 'realistic' && impactSpeed >= 3.5) {
          applyImpactDamage(
            a.damage,
            { type: 'car', impactSpeed, localForward: localF, localLateral: localL },
            eventBus,
            raceTime,
            aEntry.isPlayer,
          );
          applyImpactDamage(
            b.damage,
            { type: 'car', impactSpeed, localForward: -localF, localLateral: -localL },
            eventBus,
            raceTime,
            bEntry.isPlayer,
          );
        }

        if (
          eventBus &&
          (aEntry.isPlayer || bEntry.isPlayer) &&
          meta.contactCooldown <= 0
        ) {
          meta.contactCooldown = CONTACT_EVENT_COOLDOWN;
          const other = aEntry.isPlayer ? bEntry : aEntry;
          eventBus.emit(
            'carContact',
            {
              otherCode: other.code,
              otherTeamId: other.teamId,
              impactSpeed,
            },
            raceTime,
          );
        }
    }
  }
}

export function getMiniMapCars(raceState) {
  if (!raceState?.cars?.length) return [];
  const posById = new Map();
  if (Array.isArray(raceState.standings)) {
    for (let i = 0; i < raceState.standings.length; i += 1) {
      posById.set(raceState.standings[i].id, raceState.standings[i].position);
    }
  }

  return raceState.cars.map((entry, idx) => {
    const s = entry.state;
    return {
      id: entry.id,
      teamId: entry.teamId,
      isPlayer: Boolean(entry.isPlayer),
      x: Number.isFinite(s.renderX) ? s.renderX : s.x,
      z: Number.isFinite(s.renderZ) ? s.renderZ : s.z,
      heading: Number.isFinite(s.renderHeading) ? s.renderHeading : s.heading,
      position: posById.get(entry.id) ?? idx + 1,
    };
  });
}

function getAdjustedFinishTime(entry) {
  const totalPen = entry.state.trackLimits?.penaltySeconds || 0;
  // finishTime already includes NO_PIT_PENALTY_SECONDS when missedMandatoryPit is true
  const extraPen = entry.missedMandatoryPit
    ? Math.max(0, totalPen - NO_PIT_PENALTY_SECONDS)
    : totalPen;
  return (entry.finishTime ?? 0) + extraPen;
}

export function getRaceClassification(raceState) {
  if (!raceState?.cars?.length) return [];
  if (raceState.classificationLocked && Array.isArray(raceState.standings) && raceState.standings.length > 0) {
    return raceState.standings;
  }

  const sorted = [...raceState.cars].sort((a, b) => {
    if (a.finished && b.finished) {
      return getAdjustedFinishTime(a) - getAdjustedFinishTime(b);
    }
    if (a.finished !== b.finished) return a.finished ? -1 : 1;
    return b.totalProgress - a.totalProgress;
  });

  const leader = sorted[0];
  const fastestTime = raceState.fastestLap?.time ?? null;
  const fastestCode = raceState.fastestLap?.code ?? null;

  return sorted.map((entry, idx) => {
    const prev = idx > 0 ? sorted[idx - 1] : null;
    const penaltySeconds = entry.state.trackLimits?.penaltySeconds || 0;
    const nextBehind = idx < sorted.length - 1 ? sorted[idx + 1] : null;

    let gapToLeader = 0;
    let interval = 0;
    let gapBehind = 0;
    if (idx > 0) {
      if (entry.finished && leader.finished) {
        gapToLeader = Math.max(
          0,
          getAdjustedFinishTime(entry) - getAdjustedFinishTime(leader),
        );
        interval = Math.max(
          0,
          getAdjustedFinishTime(entry) - getAdjustedFinishTime(prev),
        );
      } else {
        const lapGapLeader = Math.max(0, leader.totalProgress - entry.totalProgress);
        const lapGapPrev = Math.max(0, prev.totalProgress - entry.totalProgress);
        gapToLeader = lapGapLeader * AVERAGE_LAP_SECONDS;
        interval = lapGapPrev * AVERAGE_LAP_SECONDS;
      }
    }
    if (nextBehind) {
      if (entry.finished && nextBehind.finished) {
        gapBehind = Math.max(0, getAdjustedFinishTime(nextBehind) - getAdjustedFinishTime(entry));
      } else {
        gapBehind = Math.max(0, entry.totalProgress - nextBehind.totalProgress) * AVERAGE_LAP_SECONDS;
      }
    }

    const bestLapTime = entry.state.bestLapTime;
    const isFastestLap =
      fastestTime !== null &&
      bestLapTime !== null &&
      entry.code === fastestCode &&
      Math.abs(bestLapTime - fastestTime) < 1e-4;

    return {
      position: idx + 1,
      id: entry.id,
      isPlayer: entry.isPlayer,
      teamId: entry.teamId,
      code: entry.code,
      driverName: entry.driverName,
      number: entry.number,
      carSlot: entry.carSlot,
      tCamColor: entry.tCamColor,
      compound: entry.state.compound,
      lap: Math.max(1, Math.min(entry.state.lap, raceState.totalLaps)),
      totalProgress: entry.totalProgress,
      gapToLeader,
      interval,
      gapAhead: interval,
      gapBehind,
      bestLapTime,
      isFastestLap,
      penaltySeconds,
      finished: entry.finished,
      finishTime: entry.finishTime,
      positionDelta: entry.deltaTimer > 0 ? entry.positionDelta : 0,
      inPit: Boolean(entry.pitState && entry.pitState.phase !== 'none'),
      pitStops: entry.pitState?.pitStopsCompleted ?? 0,
      gridPosition: entry.gridPosition,
      mandatoryPitCompleted: (entry.pitState?.pitStopsCompleted ?? 0) >= MANDATORY_PIT_STOPS,
      missedMandatoryPit: Boolean(entry.missedMandatoryPit),
    };
  });
}

// --- Player Pit Strategy & Control Exports ---

export function togglePitRequest(raceState, eventBus = null) {
  const player = raceState?.cars?.[raceState.playerIndex];
  if (!player?.pitState) return false;
  const pit = player.pitState;

  if (pit.phase === 'pit_lane_in' && pit.unplannedEntry) {
    const box = SILVERSTONE_PIT_LANE.getTeamPitBox(player.teamId);
    if (pit.along < box.enterAlong - 12) {
      pit.unplannedEntry = false;
      pit.pitRequested = true;
      pit.lateBoxCalled = true;
      pit.canLateBox = false;
      eventBus?.emit(
        'latePitCall',
        {
          isPlayer: true,
          team: player.teamId.toUpperCase(),
          teamId: player.teamId,
          nextCompound: pit.nextCompound,
        },
        raceState.raceTime,
      );
      return true;
    }
    pit.unplannedEntry = true;
    pit.canLateBox = false;
    return false;
  }

  pit.pitRequested = !pit.pitRequested;
  if (pit.pitRequested) {
    eventBus?.emit(
      'pitBoxConfirmed',
      {
        isPlayer: true,
        team: player.teamId.toUpperCase(),
        teamId: player.teamId,
        nextCompound: pit.nextCompound,
      },
      raceState.raceTime,
    );
  }
  return pit.pitRequested;
}

export function selectNextPitCompound(raceState, compound = 'medium') {
  const player = raceState?.cars?.[raceState.playerIndex];
  if (!player?.pitState) return null;
  const safe = ['soft', 'medium', 'hard'].includes(compound) ? compound : 'medium';
  // Strictly sets NEXT pit compound — NEVER touches active fitted tyres!
  player.pitState.nextCompound = safe;
  return safe;
}

export function togglePitLimiter(raceState) {
  const player = raceState?.cars?.[raceState.playerIndex];
  if (!player?.pitState) return false;
  player.pitState.limiterOn = !player.pitState.limiterOn;
  return player.pitState.limiterOn;
}

export function triggerPlayerPitAction(raceState, eventBus = null) {
  const player = raceState?.cars?.[raceState.playerIndex];
  if (!player?.pitState) return null;
  const res = triggerPitWheelAction(
    player.pitState,
    eventBus,
    raceState.raceTime,
    player.teamId,
  );
  if (res === 'fumble' && raceState.playerStats) {
    raceState.playerStats.pitFumbles += 1;
  }
  return res;
}

export function forceEnterPlayerPitStop(raceState, eventBus = null) {
  const player = raceState?.cars?.[raceState.playerIndex];
  if (!player?.pitState) return null;

  if (raceState.phase === 'countdown') {
    raceState.phase = 'racing';
    raceState.lightsOn = 0;
  }

  const box = SILVERSTONE_PIT_LANE.getTeamPitBox(player.teamId);
  const pit = player.pitState;
  const occupied = raceState.occupiedBoxes || (raceState.occupiedBoxes = createPitBoxOccupancy());

  occupied[player.teamId] = player.id;
  pit.phase = 'entering_box';
  pit.pitRequested = true;
  pit.speedingChecked = true;
  pit.lapCrossedThisStop = false;
  pit.releaseClearTimer = 0;
  pit.releaseClearProgress = 0;
  pit.unsafeReleaseHold = false;
  pit.along = Math.max(SILVERSTONE_PIT_LANE.speedLimitStart, box.along - 3.5);
  pit.pitAlong = pit.along;
  pit.laneOffset = -2.2;
  pit.speed = 10;
  pit.stopTimer = 0;
  pit.activeCornerIndex = 0;
  pit.cornerTimer = 0;
  pit.cornerResults = ['pending', 'pending', 'pending', 'pending'];
  pit.releaseLight = 'amber';
  pit.jackLift = 0;

  const pose = SILVERSTONE_PIT_LANE.samplePit(pit.along, pit.laneOffset);
  player.state.x = pose.x;
  player.state.z = pose.z;
  player.state.heading = pose.heading;
  player.state.renderX = pose.x;
  player.state.renderZ = pose.z;
  player.state.renderHeading = pose.heading;
  player.state.inPit = true;
  player.state.pitPhase = 'entering_box';

  eventBus?.emit(
    'pitBoxConfirmed',
    {
      team: player.teamId.toUpperCase(),
      teamId: player.teamId,
      nextCompound: pit.nextCompound,
    },
    raceState.raceTime,
  );
  return pit;
}

export function createRaceState({
  track = SILVERSTONE_TRACK,
  playerTeamId = 'ferrari',
  playerCompound = 'soft',
  playerDriverSlot = 1,
  playerGridPosition = 11,
  totalLaps = DEFAULT_TOTAL_LAPS,
  aeroAuto = true,
  difficulty = 'pro',
  physicsMode = 'arcade',
  seed = 42,
  humanSlots = null,
  fillWithAi = true,
  mode = 'race',
} = {}) {
  const isTimeTrial = mode === 'time_trial';
  const resolvedMode = isTimeTrial ? 'time_trial' : (mode || 'race');
  const resolvedTotalLaps = isTimeTrial ? 999 : Math.max(1, Math.round(totalLaps));
  const roster = buildRaceGridRoster(
    playerTeamId,
    isTimeTrial ? 1 : playerGridPosition,
    playerDriverSlot,
  );
  const cars = [];
  let playerIndex = 0;

  if (isTimeTrial) {
    const entry = roster.find((r) => r.isPlayer) || roster[0];
    const defaultNextCompound = playerCompound === 'soft' ? 'medium' : 'soft';
    const state = createInitialCarState(track, {
      team: entry.teamId,
      progress: 0.945,
      compound: playerCompound,
      aeroAuto,
    });
    setCarCompound(state, playerCompound, { freshFromBlankets: true });
    state.ers = 1.0;
    placeCarForTimeTrialRollingStart(state, track);

    const pitState = createCarPitState(defaultNextCompound);
    pitState.pitStopsCompleted = 0;

    cars.push({
      id: entry.id,
      isPlayer: true,
      isHuman: true,
      peerId: null,
      teamId: entry.teamId,
      code: entry.code,
      driverName: entry.driverName,
      number: entry.number,
      carSlot: entry.carSlot,
      tCamColor: entry.tCamColor,
      gridPosition: 1,
      state,
      pitState,
      mandatoryPitLap: null,
      missedMandatoryPit: false,
      ai: null,
      totalProgress: (state.lap - 1) + state.progress,
      sector: 1,
      sectorStartTime: 0,
      personalBestSectors: [null, null, null],
      sectors: createEmptySectors(),
      sectorsPendingReset: false,
      prevPosition: 1,
      positionDelta: 0,
      deltaTimer: 0,
      finished: false,
      finishTime: null,
      jumpStartPenaltyApplied: false,
    });
    playerIndex = 0;
  } else {
    const humanByTeamSlot = new Map();
    if (Array.isArray(humanSlots) && humanSlots.length > 0) {
      for (let h = 0; h < humanSlots.length; h += 1) {
        const hs = humanSlots[h];
        if (!hs) continue;
        humanByTeamSlot.set(`${hs.teamId}:${hs.driverSlot === 2 ? 2 : 1}`, hs);
      }
    }

    const pitWindowSpan = Math.max(1, resolvedTotalLaps - 2);
    for (let i = 0; i < roster.length; i += 1) {
      const entry = roster[i];
      const matchedHuman = humanByTeamSlot.get(`${entry.teamId}:${entry.carSlot}`) || null;
      if (!fillWithAi && !matchedHuman && !entry.isPlayer) continue;

      const isHuman = Boolean(matchedHuman) || entry.isPlayer;
      const isPlayer = matchedHuman ? Boolean(matchedHuman.isLocal) : entry.isPlayer;
      const compound = matchedHuman?.compound || (entry.isPlayer ? playerCompound : entry.preferredCompound);
      const defaultNextCompound = compound === 'soft' ? 'medium' : 'soft';
      const gridPos = Number.isInteger(matchedHuman?.gridPosition)
        ? matchedHuman.gridPosition
        : entry.gridPosition;

      const state = createInitialCarState(track, {
        team: entry.teamId,
        progress: 0.015,
        compound,
        aeroAuto: isHuman ? aeroAuto : true,
      });
      placeCarOnGridSlot(state, track, gridPos);

      const carWrapper = {
        id: matchedHuman?.id || entry.id,
        isPlayer,
        isHuman,
        peerId: matchedHuman?.peerId || null,
        teamId: entry.teamId,
        code: entry.code,
        driverName: matchedHuman?.name || entry.driverName,
        number: entry.number,
        carSlot: entry.carSlot,
        tCamColor: entry.tCamColor,
        gridPosition: gridPos,
        state,
        pitState: createCarPitState(defaultNextCompound),
        mandatoryPitLap: isHuman ? null : 2 + (i % pitWindowSpan),
        missedMandatoryPit: false,
        ai: isHuman ? null : createAiController(entry, i),
        totalProgress: (state.lap - 1) + state.progress,
        sector: state.lap < 1 ? 1 : computeSector(state.progress),
        sectorStartTime: 0,
        personalBestSectors: [null, null, null],
        sectors: createEmptySectors(),
        sectorsPendingReset: false,
        prevPosition: entry.gridPosition,
        positionDelta: 0,
        deltaTimer: 0,
        finished: false,
        finishTime: null,
        jumpStartPenaltyApplied: false,
      };
      if (entry.isPlayer) playerIndex = cars.length;
      cars.push(carWrapper);
    }
  }

  const raceState = {
    mode: resolvedMode,
    phase: isTimeTrial ? 'racing' : 'countdown',
    lightsOn: 0,
    countdownTimer: 0,
    lightsOutHold: computeLightsOutHold(seed),
    lightsOutFlashTimer: 0,
    raceTime: 0,
    totalLaps: resolvedTotalLaps,
    difficulty,
    physicsMode: physicsMode === 'realistic' ? 'realistic' : 'arcade',
    finishingTimer: 0,
    finishedCount: 0,
    classificationLocked: false,
    bestSectors: [null, null, null],
    occupiedBoxes: createPitBoxOccupancy(),
    mandatoryPitReminderSent: false,
    playerStats: {
      offTrackCount: 0,
      wallHitCount: 0,
      overtakesCount: 0,
      pitFumbles: 0,
      fastestPitStop: null,
      radioCount: 0,
    },
    flagSignal: 'GREEN',
    cars,
    playerIndex,
    standings: [],
    fastestLap: null,
    lastPlayerPosition: cars[playerIndex]?.gridPosition || (isTimeTrial ? 1 : playerGridPosition),
    config: {
      playerTeamId,
      playerCompound,
      playerDriverSlot,
      playerGridPosition: isTimeTrial ? 1 : playerGridPosition,
      totalLaps: resolvedTotalLaps,
      aeroAuto,
      difficulty,
      physicsMode: physicsMode === 'realistic' ? 'realistic' : 'arcade',
      seed,
      mode: resolvedMode,
    },
  };

  raceState.standings = getRaceClassification(raceState);
  collisionMetaMap.set(raceState, { contactCooldown: 0 });
  return raceState;
}

export function finalizeRaceClassification(raceState, eventBus = null) {
  if (!raceState?.cars?.length) return null;
  if (raceState.classificationLocked) {
    return raceState.standings.find((r) => r.isPlayer) || raceState.standings[0];
  }

  const baseTime = Math.max(raceState.raceTime, 60);
  const trackLen = SILVERSTONE_TRACK.length || 5887;
  const player = raceState.cars[raceState.playerIndex] || raceState.cars[0];

  for (let i = 0; i < raceState.cars.length; i += 1) {
    const car = raceState.cars[i];
    if (!car.finished) {
      const remainingLaps = Math.max(0.01, raceState.totalLaps - car.totalProgress);
      const remainingMeters = remainingLaps * trackLen;
      const avgSpeed = Math.max(46, Math.abs(car.state.speed || 0) * 0.85 + 24);
      car.finished = true;
      car.finishTime = baseTime + remainingMeters / avgSpeed;
      car.state.lap = raceState.totalLaps + 1;
    }

    if ((car.pitState?.pitStopsCompleted ?? 0) < MANDATORY_PIT_STOPS && !car.missedMandatoryPit) {
      car.missedMandatoryPit = true;
      car.state.trackLimits.penaltySeconds += NO_PIT_PENALTY_SECONDS;
      car.finishTime += NO_PIT_PENALTY_SECONDS;
      if (car.isPlayer) {
        eventBus?.emit(
          'mandatoryPitPenalty',
          {
            isPlayer: true,
            penaltyAdded: NO_PIT_PENALTY_SECONDS,
            totalPenalty: car.state.trackLimits.penaltySeconds,
          },
          raceState.raceTime,
        );
      }
    }
  }

  raceState.finishedCount = raceState.cars.length;
  // Temporarily ensure unlocked while sorting final official classification
  raceState.classificationLocked = false;
  const officialStandings = getRaceClassification(raceState);
  raceState.standings = officialStandings;
  raceState.classificationLocked = true;
  raceState.phase = 'finished';

  const playerStanding = officialStandings.find((r) => r.isPlayer) || officialStandings[0];
  eventBus?.emit(
    'raceFinish',
    {
      position: playerStanding?.position || 1,
      finishTime: player.finishTime,
      penaltySeconds: player.state.trackLimits?.penaltySeconds || 0,
      bestLapTime: player.state.bestLapTime,
      missedMandatoryPit: Boolean(player.missedMandatoryPit),
    },
    raceState.raceTime,
  );
  return playerStanding;
}

export function skipToPodium(raceState, eventBus = null) {
  return finalizeRaceClassification(raceState, eventBus);
}

export function forceFinishPlayerRace(raceState, eventBus = null) {
  if (!raceState?.cars?.length) return null;
  const baseFinishTime = Math.max(raceState.raceTime, 412.5);
  const sortedByProgress = [...raceState.cars].sort((a, b) => b.totalProgress - a.totalProgress);
  for (let idx = 0; idx < sortedByProgress.length; idx += 1) {
    const car = sortedByProgress[idx];
    if (!car.finished) {
      car.finished = true;
      car.finishTime = baseFinishTime + idx * 1.45;
      car.state.lap = raceState.totalLaps + 1;
    }
  }
  return finalizeRaceClassification(raceState, eventBus);
}

export function restartRace(raceState, overrides = {}) {
  const cfg = raceState?.config || {};
  const next = createRaceState({
    track: overrides.track || SILVERSTONE_TRACK,
    playerTeamId: overrides.playerTeamId ?? cfg.playerTeamId ?? 'ferrari',
    playerCompound: overrides.playerCompound ?? cfg.playerCompound ?? 'soft',
    playerDriverSlot: overrides.playerDriverSlot ?? cfg.playerDriverSlot ?? 1,
    playerGridPosition: overrides.playerGridPosition ?? cfg.playerGridPosition ?? 11,
    totalLaps: overrides.totalLaps ?? cfg.totalLaps ?? DEFAULT_TOTAL_LAPS,
    aeroAuto: overrides.aeroAuto ?? cfg.aeroAuto ?? true,
    difficulty: overrides.difficulty ?? cfg.difficulty ?? 'pro',
    physicsMode: overrides.physicsMode ?? cfg.physicsMode ?? 'arcade',
    seed: overrides.seed ?? (cfg.seed ?? 42) + 1,
    mode: overrides.mode ?? cfg.mode ?? raceState?.mode ?? 'race',
  });

  if (raceState && typeof raceState === 'object') {
    Object.assign(raceState, next);
    collisionMetaMap.set(raceState, { contactCooldown: 0 });
    return raceState;
  }
  return next;
}

export function resetTimeTrialLap(raceState, track = SILVERSTONE_TRACK) {
  if (!raceState?.cars?.length) return raceState;
  const player = raceState.cars[raceState.playerIndex] || raceState.cars[0];
  if (!player?.state) return raceState;

  const compound = player.state.compound || raceState.config?.playerCompound || 'soft';
  setCarCompound(player.state, compound, { freshFromBlankets: true });
  player.state.damage = createDamageState();
  player.state.trackLimits = createTrackLimitsState();
  placeCarForTimeTrialRollingStart(player.state, track);

  const nextCompound = player.pitState?.nextCompound || (compound === 'soft' ? 'medium' : 'soft');
  player.pitState = createCarPitState(nextCompound);
  player.pitState.pitStopsCompleted = 0;

  player.totalProgress = (player.state.lap - 1) + player.state.progress;
  player.sector = 1;
  player.sectorStartTime = raceState.raceTime;
  player.sectorsPendingReset = false;
  player.finished = false;
  player.finishTime = null;

  raceState.phase = 'racing';
  raceState.standings = getRaceClassification(raceState);
  return raceState;
}

export function interpolateRacePoses(raceState, alpha = 1) {
  if (!raceState?.cars) return raceState;
  for (let i = 0; i < raceState.cars.length; i += 1) {
    interpolateCarPose(raceState.cars[i].state, alpha);
  }
  return raceState;
}

function assignSafePitEntrySlot(entry, raceState, pitProj, rawInitSpeed, speedingChecked) {
  let spawnAlong = pitProj.along;
  let initSpeed = rawInitSpeed;

  for (let k = 0; k < raceState.cars.length; k += 1) {
    const other = raceState.cars[k];
    if (!other || other.id === entry.id) continue;
    const oPit = other.pitState;
    if (!oPit || oPit.phase !== 'pit_lane_in') continue;
    if (Math.abs(oPit.along - spawnAlong) < 7.4) {
      spawnAlong = Math.min(spawnAlong, Math.max(0, oPit.along - 7.4));
      initSpeed = Math.min(initSpeed, Math.max(0, oPit.speed) + 6);
    }
  }

  entry.pitState.phase = 'pit_lane_in';
  entry.pitState.along = spawnAlong;
  entry.pitState.pitAlong = spawnAlong;
  entry.pitState.laneOffset = SILVERSTONE_PIT_LANE.clampPitLaneOffset(spawnAlong, pitProj.lateralOffset);
  entry.pitState.speed = Math.max(0, initSpeed);
  entry.pitState.speedingChecked = speedingChecked;
  entry.pitState.lapCrossedThisStop = false;
}

export function stepRace(
  raceState,
  playerInput = {},
  dt = FIXED_DT,
  track = SILVERSTONE_TRACK,
  eventBus = null,
  options = {},
) {
  if (!raceState?.cars?.length) return raceState;
  const stepDt = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.05) : FIXED_DT;
  const humanInputsById = options?.humanInputsById || null;
  const playerHandling = options?.handling || null;
  const meta = getCollisionMeta(raceState);
  meta.contactCooldown = Math.max(0, meta.contactCooldown - stepDt);

  const playerEntry = raceState.cars[raceState.playerIndex] || raceState.cars[0];

  if (raceState.phase === 'countdown') {
    raceState.countdownTimer += stepDt;

    const targetLights = Math.min(
      5,
      Math.floor(raceState.countdownTimer / LIGHT_INTERVAL_S),
    );
    raceState.lightsOn = targetLights;

    if (
      playerInput?.boost &&
      raceState.lightsOn >= 1 &&
      !playerEntry.jumpStartPenaltyApplied
    ) {
      playerEntry.jumpStartPenaltyApplied = true;
      playerEntry.state.trackLimits.penaltySeconds += JUMP_START_PENALTY_S;
      eventBus?.emit(
        'jumpStart',
        {
          penaltyAdded: JUMP_START_PENALTY_S,
          totalPenalty: playerEntry.state.trackLimits.penaltySeconds,
        },
        0,
      );
    }

    for (let i = 0; i < raceState.cars.length; i += 1) {
      const carEntry = raceState.cars[i];
      const inp = carEntry.isPlayer
        ? playerInput
        : {
            throttle: 0.45 + 0.15 * Math.sin(raceState.countdownTimer * 7 + i),
            brake: 0,
            steer: 0,
            boost: false,
          };
      stepArcadeCar(carEntry.state, inp, stepDt, track, null, {
        holdOnGrid: true,
        skipTrackLimits: !carEntry.isPlayer,
      });
    }

    const totalCountdown = LIGHT_INTERVAL_S * 5 + raceState.lightsOutHold;
    if (raceState.countdownTimer >= totalCountdown) {
      raceState.lightsOn = 0;
      raceState.phase = 'racing';
      raceState.lightsOutFlashTimer = LIGHTS_OUT_FLASH_DURATION;

      const pState = playerEntry.state;
      if (pState.rpm >= 0.55 && pState.rpm <= 0.85 && playerInput?.throttle > 0.3) {
        const launchBoost = 6.5;
        pState.vx = Math.sin(pState.heading) * launchBoost;
        pState.vz = Math.cos(pState.heading) * launchBoost;
        pState.speed = launchBoost;
      }

      eventBus?.emit(
        'lightsOut',
        {
          gridPosition: playerEntry.gridPosition,
          totalLaps: raceState.totalLaps,
        },
        0,
      );
    }

    raceState.standings = getRaceClassification(raceState);
    return raceState;
  }

  raceState.raceTime += stepDt;
  if (raceState.lightsOutFlashTimer > 0) {
    raceState.lightsOutFlashTimer = Math.max(
      0,
      raceState.lightsOutFlashTimer - stepDt,
    );
  }

  const playerTotalProgress = playerEntry.totalProgress;
  const isTimeTrial = raceState.mode === 'time_trial';
  let anyOffTrackYellow = false;

  for (let i = 0; i < raceState.cars.length; i += 1) {
    const carEntry = raceState.cars[i];
    const prevLap = carEntry.state.lap;

    // Ensure pitState exists if resuming an older mock
    if (!carEntry.pitState) {
      carEntry.pitState = createCarPitState(carEntry.state.compound === 'soft' ? 'medium' : 'soft');
    }
    if ((carEntry.pitState.pitExitMergeTimer ?? 0) > 0) {
      carEntry.pitState.pitExitMergeTimer = Math.max(0, carEntry.pitState.pitExitMergeTimer - stepDt);
    }

    const remoteInput =
      carEntry.isHuman && !carEntry.isPlayer && humanInputsById
        ? humanInputsById[carEntry.id] || null
        : null;

    // Check if car is currently managed by the pit stop state machine
    if (carEntry.pitState.phase !== 'none') {
      stepCarPitStop(carEntry, raceState, stepDt, track, eventBus);
    } else if (carEntry.isPlayer || (carEntry.isHuman && remoteInput)) {
      const cooldownDone = carEntry.finished || raceState.phase === 'finished' || raceState.phase === 'finishing';
      let inp;
      if (cooldownDone && carEntry.isPlayer) {
        // Smooth cooldown autopilot (~38 m/s) along track centerline while awaiting official classification
        const proj = track.projectPoint(carEntry.state.x, carEntry.state.z, carEntry.state.trackIndex);
        const hErr = Math.atan2(Math.sin(proj.heading - carEntry.state.heading), Math.cos(proj.heading - carEntry.state.heading));
        const steerAuto = clamp(hErr * 2.2 - proj.lateralOffset * 0.08, -1, 1);
        inp = {
          throttle: carEntry.state.speed < 36 ? 0.55 : carEntry.state.speed < 39 ? 0.25 : 0,
          brake: carEntry.state.speed > 44 ? 0.35 : 0,
          steer: steerAuto,
          boost: false,
          manualAero: false,
        };
      } else {
        inp = raceState.phase === 'finished'
          ? { throttle: 0.25, brake: 0.15, steer: 0, boost: false, manualAero: false }
          : carEntry.isPlayer
            ? playerInput
            : remoteInput;
      }

      const aeroWake = computeAeroWake(carEntry, raceState.cars, track);
      stepArcadeCar(carEntry.state, inp, stepDt, track, carEntry.isPlayer ? eventBus : null, {
        holdOnGrid: false,
        skipTrackLimits: cooldownDone,
        skipDamage: cooldownDone,
        isPlayer: carEntry.isPlayer,
        physicsMode: raceState.physicsMode || 'arcade',
        aeroWake,
        handling: carEntry.isPlayer ? playerHandling : null,
      });

      // Softly cap speed to 80 km/h when player manually toggles pit limiter on track
      if (carEntry.pitState.limiterOn && carEntry.state.speed > PIT_LANE_CONSTANTS.PIT_SPEED_LIMIT_MS) {
        const cap = PIT_LANE_CONSTANTS.PIT_SPEED_LIMIT_MS;
        const ratio = cap / Math.max(0.001, carEntry.state.speed);
        carEntry.state.vx *= ratio;
        carEntry.state.vz *= ratio;
        carEntry.state.speed = cap;
      }

      // Check Vale pit-entry fork (strict chute — requires speed > 5 & crossing edge)
      const proj = track.projectPoint(carEntry.state.x, carEntry.state.z, carEntry.state.trackIndex);
      if (
        SILVERSTONE_PIT_LANE.isInPitEntryZone(proj, {
          pitRequested: carEntry.pitState.pitRequested,
          speed: carEntry.state.speed,
          x: carEntry.state.x,
          z: carEntry.state.z,
        })
      ) {
        const wasRequested = Boolean(carEntry.pitState.pitRequested);
        const pitProj = SILVERSTONE_PIT_LANE.projectToPitLane(carEntry.state.x, carEntry.state.z);
        assignSafePitEntrySlot(
          carEntry,
          raceState,
          pitProj,
          Math.max(8, Math.abs(carEntry.state.speed)),
          false,
        );
        if (!wasRequested) {
          carEntry.pitState.unplannedEntry = true;
          carEntry.pitState.unplannedPassBoxEmitted = false;
          carEntry.pitState.lateBoxCalled = false;
          carEntry.pitState.canLateBox = true;
          eventBus?.emit(
            'unplannedPitEntry',
            {
              isPlayer: true,
              team: carEntry.teamId.toUpperCase(),
              teamId: carEntry.teamId,
            },
            raceState.raceTime,
          );
        }
      }
    } else {
      // AI pit strategy: staggered mandatory 1-pit-stop lap (even on Hard tyres) OR worn tyres
      const aiPitTarget = carEntry.mandatoryPitLap ?? 2;
      if (
        carEntry.pitState.pitStopsCompleted < MANDATORY_PIT_STOPS &&
        carEntry.state.lap < raceState.totalLaps &&
        (carEntry.state.lap >= aiPitTarget ||
          (carEntry.state.lap >= 2 && (carEntry.state.tyres?.avgLife ?? 1) < 0.36))
      ) {
        carEntry.pitState.pitRequested = true;
      }

      const aiInput = computeAiInput(
        carEntry,
        carEntry.ai,
        raceState.cars,
        track,
        stepDt,
        playerTotalProgress,
        raceState.difficulty || 'pro',
      );
      const aeroWake = computeAeroWake(carEntry, raceState.cars, track);
      stepArcadeCar(carEntry.state, aiInput, stepDt, track, null, {
        holdOnGrid: false,
        skipTrackLimits: true,
        skipDamage: raceState.phase !== 'racing',
        isPlayer: false,
        physicsMode: raceState.physicsMode || 'arcade',
        aeroWake,
      });

      if (carEntry.pitState.pitRequested) {
        const proj = track.projectPoint(carEntry.state.x, carEntry.state.z, carEntry.state.trackIndex);
        if (proj.progress >= 0.908 && proj.progress <= 0.932) {
          const pitProj = SILVERSTONE_PIT_LANE.projectToPitLane(carEntry.state.x, carEntry.state.z);
          if (pitProj.distance < 8.5) {
            assignSafePitEntrySlot(
              carEntry,
              raceState,
              pitProj,
              Math.min(36, Math.max(12, Math.abs(carEntry.state.speed))),
              true,
            );
          }
        }
      }
    }

    if (carEntry.state.surface === 'gravel' || carEntry.state.wallScraping) {
      anyOffTrackYellow = true;
    }

    const lapTime = carEntry.state.bestLapTime;
    if (
      lapTime !== null &&
      Number.isFinite(lapTime) &&
      (raceState.fastestLap === null || lapTime < raceState.fastestLap.time)
    ) {
      raceState.fastestLap = {
        code: carEntry.code,
        teamId: carEntry.teamId,
        time: lapTime,
      };
      if (raceState.phase === 'racing') {
        eventBus?.emit(
          'fastestLap',
          {
            code: carEntry.code,
            teamId: carEntry.teamId,
            time: lapTime,
            isPlayer: carEntry.isPlayer,
          },
          raceState.raceTime,
        );
      }
    }

    if (isTimeTrial && carEntry.isPlayer) {
      if (carEntry.state.lap > prevLap) {
        carEntry.state.currentLapValid = true;
        if (carEntry.state.trackLimits) {
          carEntry.state.trackLimits.lapInvalid = false;
        }
      } else if (carEntry.state.trackLimits?.lapInvalid) {
        carEntry.state.currentLapValid = false;
      }
    }

    if (
      !isTimeTrial &&
      carEntry.isPlayer &&
      !raceState.mandatoryPitReminderSent &&
      carEntry.state.lap >= Math.max(2, raceState.totalLaps - 1) &&
      (carEntry.pitState?.pitStopsCompleted ?? 0) < MANDATORY_PIT_STOPS &&
      raceState.phase === 'racing'
    ) {
      raceState.mandatoryPitReminderSent = true;
      eventBus?.emit(
        'mandatoryPitReminder',
        {
          lap: carEntry.state.lap,
          totalLaps: raceState.totalLaps,
          penaltySeconds: NO_PIT_PENALTY_SECONDS,
        },
        raceState.raceTime,
      );
    }

    if (
      !isTimeTrial &&
      carEntry.isPlayer &&
      prevLap < raceState.totalLaps &&
      carEntry.state.lap === raceState.totalLaps &&
      raceState.phase === 'racing'
    ) {
      eventBus?.emit(
        'finalLap',
        { lap: raceState.totalLaps },
        raceState.raceTime,
      );
    }

    if (!isTimeTrial && !carEntry.finished && carEntry.state.lap > raceState.totalLaps) {
      carEntry.finished = true;
      carEntry.finishTime = raceState.raceTime;
      if ((carEntry.pitState?.pitStopsCompleted ?? 0) < MANDATORY_PIT_STOPS && !carEntry.missedMandatoryPit) {
        carEntry.missedMandatoryPit = true;
        carEntry.state.trackLimits.penaltySeconds += NO_PIT_PENALTY_SECONDS;
        carEntry.finishTime += NO_PIT_PENALTY_SECONDS;
        if (carEntry.isPlayer) {
          eventBus?.emit(
            'mandatoryPitPenalty',
            {
              penaltyAdded: NO_PIT_PENALTY_SECONDS,
              totalPenalty: carEntry.state.trackLimits.penaltySeconds,
            },
            raceState.raceTime,
          );
        }
      }
    }

    // Track basic player race telemetry stats for funny post-race awards
    if (carEntry.isPlayer && raceState.playerStats) {
      if (carEntry.pitState?.lastStopTime !== null) {
        const stopT = carEntry.pitState.lastStopTime;
        if (
          raceState.playerStats.fastestPitStop === null ||
          stopT < raceState.playerStats.fastestPitStop
        ) {
          raceState.playerStats.fastestPitStop = stopT;
        }
      }
      if (carEntry.state.wallScraping && !carEntry._wasWallScraping) {
        raceState.playerStats.wallHitCount += 1;
      }
      carEntry._wasWallScraping = Boolean(carEntry.state.wallScraping);
      const isOff =
        (carEntry.state.surface === 'grass' || carEntry.state.surface === 'gravel') &&
        Math.abs(carEntry.state.speed) > 15;
      if (isOff && !carEntry._wasOffTrack) {
        raceState.playerStats.offTrackCount += 1;
      }
      carEntry._wasOffTrack = isOff;
    }
  }

  resolveCarCollisions(raceState.cars, eventBus, raceState.raceTime, meta, raceState.physicsMode || 'arcade');

  for (let i = 0; i < raceState.cars.length; i += 1) {
    const carEntry = raceState.cars[i];
    const p = carEntry.state.progress;
    const prevSector = carEntry.sector;
    const prevLapForSector = Math.floor(carEntry.totalProgress);
    const nextSector = carEntry.state.lap < 1 ? 1 : computeSector(p);

    carEntry.totalProgress = (carEntry.state.lap - 1) + p;
    const nextLapForSector = carEntry.state.lap - 1;

    if (!Array.isArray(carEntry.sectors)) {
      carEntry.sectors = createEmptySectors();
      carEntry.personalBestSectors = [null, null, null];
      carEntry.sectorStartTime = raceState.raceTime;
    }

    if (prevLapForSector >= 0 && nextLapForSector >= 0) {
      if (prevSector === 1 && nextSector === 2) {
        recordSectorSplit(carEntry, 0, raceState);
      } else if (prevSector === 2 && nextSector === 3) {
        recordSectorSplit(carEntry, 1, raceState);
      } else if (nextLapForSector > prevLapForSector && prevSector === 3 && nextSector === 1) {
        recordSectorSplit(carEntry, 2, raceState);
        carEntry.sectorsPendingReset = true;
      } else if (carEntry.sectorsPendingReset && p > 0.05) {
        carEntry.sectors = createEmptySectors();
        carEntry.sectorsPendingReset = false;
      }
    }

    carEntry.sector = nextSector;

    if (carEntry.deltaTimer > 0) {
      carEntry.deltaTimer = Math.max(0, carEntry.deltaTimer - stepDt);
      if (carEntry.deltaTimer === 0) carEntry.positionDelta = 0;
    }
  }

  raceState.flagSignal = anyOffTrackYellow ? 'YELLOW' : 'GREEN';
  raceState.finishedCount = raceState.cars.filter((c) => c.finished).length;

  // NEVER mutate or re-sort official standings once locked!
  if (!raceState.classificationLocked) {
    const updatedStandings = getRaceClassification(raceState);

    for (let i = 0; i < updatedStandings.length; i += 1) {
      const row = updatedStandings[i];
      const carEntry = raceState.cars.find((c) => c.id === row.id);
      if (!carEntry) continue;
      const prevPos = Number.isInteger(carEntry.prevPosition) ? carEntry.prevPosition : row.position;
      if (prevPos !== row.position) {
        carEntry.positionDelta = prevPos - row.position;
        carEntry.deltaTimer = POSITION_DELTA_DURATION;
        carEntry.prevPosition = row.position;
      }
      row.positionDelta = carEntry.deltaTimer > 0 ? carEntry.positionDelta : 0;
    }

    raceState.standings = updatedStandings;
  }

  const playerStanding = raceState.standings.find((row) => row.isPlayer);
  const currentPos = playerStanding?.position || raceState.lastPlayerPosition;

  if (
    raceState.phase === 'racing' &&
    currentPos !== raceState.lastPlayerPosition
  ) {
    if (currentPos < raceState.lastPlayerPosition && raceState.playerStats) {
      raceState.playerStats.overtakesCount += raceState.lastPlayerPosition - currentPos;
    }
    eventBus?.emit(
      'positionChange',
      {
        from: raceState.lastPlayerPosition,
        to: currentPos,
      },
      raceState.raceTime,
    );
    raceState.lastPlayerPosition = currentPos;
  }

  // Checkered flag cooldown -> official locked podium!
  if (!isTimeTrial && playerEntry.finished && raceState.phase === 'racing') {
    const anyLeadLapUnfinished = raceState.cars.some(
      (c) => !c.finished && c.totalProgress >= raceState.totalLaps - 1.0,
    );
    if (!anyLeadLapUnfinished) {
      finalizeRaceClassification(raceState, eventBus);
    } else {
      raceState.phase = 'finishing';
      raceState.finishingTimer = 0;
      eventBus?.emit(
        'checkeredFlag',
        {
          provisionalPosition: currentPos,
          finishedCount: raceState.finishedCount,
          totalCars: raceState.cars.length,
          penaltySeconds: playerEntry.state.trackLimits?.penaltySeconds || 0,
        },
        raceState.raceTime,
      );
    }
  } else if (raceState.phase === 'finishing') {
    raceState.finishingTimer += stepDt;
    const anyLeadLapUnfinished = raceState.cars.some(
      (c) => !c.finished && c.totalProgress >= raceState.totalLaps - 1.0,
    );
    const playerPenalty = playerEntry.state.trackLimits?.penaltySeconds || 0;
    const waitCap = clamp(playerPenalty + 6, 20, 38);
    if (!anyLeadLapUnfinished || raceState.finishingTimer >= waitCap) {
      finalizeRaceClassification(raceState, eventBus);
    }
  }

  return raceState;
}
