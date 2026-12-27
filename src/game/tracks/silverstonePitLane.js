import { CatmullRomCurve3, Vector3 } from 'three';
import { SILVERSTONE_TRACK } from './silverstone.js';
import { PIT_GARAGE_TEAM_ORDER, getTeamDrivers } from '../sim/roster.js';

export const PIT_LANE_CONSTANTS = Object.freeze({
  PIT_SPEED_LIMIT_MS: 80 / 3.6,
  PIT_SPEED_PENALTY_THRESHOLD_MS: 88 / 3.6,
  PIT_WALL_OFFSET: -10.5,
  FAST_LANE_CENTER_OFFSET: -13.65,
  FAST_LANE_WIDTH: 4.5,
  WORKING_LANE_WIDTH: 6.5,
  PIT_BOX_STOP_OFFSET: -19.2,
  GARAGE_FRONT_OFFSET: -23.6,
  BAY_SPACING: 27.5,
  BAY_WIDTH: 24.0,
  GARAGE_DEPTH: 10.0,
});

const PIT_ENTRY_PROGRESS = 0.906;
const PIT_EXIT_MERGE_PROGRESS = 0.110;

// Smooth Silverstone pit-lane fast-lane centerline (matches silverstone.js left-normal convention)
// Negative lateral offset is RIGHT (inside Vale/Club/Hamilton Straight/Abbey).
const FAST_LANE_ANCHORS = [
  [0.906, -6.8],
  [0.916, -9.5],
  [0.932, -26.0],
  [0.962, -78.0],
  [0.980, -34.0],
  [0.992, -16.5],
  [0.996, PIT_LANE_CONSTANTS.FAST_LANE_CENTER_OFFSET],
  [0.008, PIT_LANE_CONSTANTS.FAST_LANE_CENTER_OFFSET],
  [0.024, PIT_LANE_CONSTANTS.FAST_LANE_CENTER_OFFSET],
  [0.040, PIT_LANE_CONSTANTS.FAST_LANE_CENTER_OFFSET],
  [0.056, PIT_LANE_CONSTANTS.FAST_LANE_CENTER_OFFSET],
  [0.068, -13.0],
  [0.084, -10.6],
  [0.098, -7.2],
  [0.110, -2.5],
];

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function trackOffsetToWorld(progress, lateralOffset) {
  const p = ((progress % 1) + 1) % 1;
  const road = SILVERSTONE_TRACK.sampleTrack(p);
  return new Vector3(
    road.x + road.forwardZ * lateralOffset,
    0,
    road.z - road.forwardX * lateralOffset,
  );
}

const curvePoints = FAST_LANE_ANCHORS.map(([progress, offset]) =>
  trackOffsetToWorld(progress, offset),
);

const pitCurve = new CatmullRomCurve3(curvePoints, false, 'centripetal', 0.5);
pitCurve.arcLengthDivisions = 2400;
const totalLength = pitCurve.getLength();

function findClosestAlong(worldPt) {
  const samples = 500;
  let bestU = 0;
  let bestDistSq = Infinity;
  const tmp = new Vector3();
  for (let i = 0; i <= samples; i += 1) {
    const u = i / samples;
    pitCurve.getPointAt(u, tmp);
    const dSq = tmp.distanceToSquared(worldPt);
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      bestU = u;
    }
  }
  return bestU * totalLength;
}

const _pt = new Vector3();
const _tan = new Vector3();

function samplePit(along, laneOffset = 0) {
  const clampedAlong = clamp(Number.isFinite(along) ? along : 0, 0, totalLength);
  const u = totalLength > 1e-6 ? clampedAlong / totalLength : 0;
  pitCurve.getPointAt(u, _pt);
  pitCurve.getTangentAt(u, _tan);

  const fLen = Math.hypot(_tan.x, _tan.z);
  const forwardX = fLen > 1e-8 ? _tan.x / fLen : 0;
  const forwardZ = fLen > 1e-8 ? _tan.z / fLen : 1;
  const heading = Math.atan2(forwardX, forwardZ);
  const off = Number.isFinite(laneOffset) ? laneOffset : 0;

  // Match silverstone.js: +laneOffset is LEFT (forwardZ, -forwardX), -laneOffset is RIGHT
  return {
    x: _pt.x + forwardZ * off,
    y: 0,
    z: _pt.z - forwardX * off,
    forwardX,
    forwardZ,
    heading,
    along: clampedAlong,
  };
}

// Compute speed-limit straight markers and center the 11 team bays (10 * 27.5m = 275m span) cleanly
const rawSpeedLimitStart = findClosestAlong(
  trackOffsetToWorld(0.996, PIT_LANE_CONSTANTS.FAST_LANE_CENTER_OFFSET),
);
const rawSpeedLimitEnd = findClosestAlong(
  trackOffsetToWorld(0.056, PIT_LANE_CONSTANTS.FAST_LANE_CENTER_OFFSET),
);

const speedLimitStart = Math.min(rawSpeedLimitStart, rawSpeedLimitEnd - 300);
const speedLimitEnd = Math.max(rawSpeedLimitEnd, speedLimitStart + 315);
const startFinishAlong = findClosestAlong(
  trackOffsetToWorld(0.0, PIT_LANE_CONSTANTS.FAST_LANE_CENTER_OFFSET),
);

const baysSpan = (PIT_GARAGE_TEAM_ORDER.length - 1) * PIT_LANE_CONSTANTS.BAY_SPACING;
const straightMidAlong = (speedLimitStart + speedLimitEnd) * 0.5;
const firstBayAlong = straightMidAlong - baysSpan * 0.5;

const stopLaneRel =
  PIT_LANE_CONSTANTS.PIT_BOX_STOP_OFFSET - PIT_LANE_CONSTANTS.FAST_LANE_CENTER_OFFSET; // -5.55m
const garageFrontRel =
  PIT_LANE_CONSTANTS.GARAGE_FRONT_OFFSET - PIT_LANE_CONSTANTS.FAST_LANE_CENTER_OFFSET; // -9.95m
const pitWallRel =
  PIT_LANE_CONSTANTS.PIT_WALL_OFFSET - PIT_LANE_CONSTANTS.FAST_LANE_CENTER_OFFSET; // +3.15m

const teamBoxes = {};
const teamBoxList = [];

for (let i = 0; i < PIT_GARAGE_TEAM_ORDER.length; i += 1) {
  const teamId = PIT_GARAGE_TEAM_ORDER[i];
  const along = firstBayAlong + i * PIT_LANE_CONSTANTS.BAY_SPACING;
  const stopS = samplePit(along, stopLaneRel);
  const bayS = samplePit(along, garageFrontRel);
  const wallS = samplePit(along, pitWallRel);

  const box = Object.freeze({
    teamId,
    index: i,
    along,
    enterAlong: along - 22,
    exitAlong: along + 22,
    stopPose: Object.freeze({
      x: stopS.x,
      y: 0,
      z: stopS.z,
      heading: stopS.heading,
    }),
    bayPose: Object.freeze({
      x: bayS.x,
      y: 0,
      z: bayS.z,
      heading: bayS.heading,
    }),
    pitWallPose: Object.freeze({
      x: wallS.x,
      y: 0,
      z: wallS.z,
      heading: wallS.heading,
    }),
    drivers: getTeamDrivers(teamId),
  });

  teamBoxes[teamId] = box;
  teamBoxList.push(box);
}

// Precompute 240 points for fast pit-lane projection
const PROJ_SAMPLES = 240;
const projPts = new Array(PROJ_SAMPLES + 1);
for (let i = 0; i <= PROJ_SAMPLES; i += 1) {
  const along = (i / PROJ_SAMPLES) * totalLength;
  projPts[i] = samplePit(along, 0);
}

function projectToPitLane(x, z) {
  const px = Number.isFinite(x) ? x : 0;
  const pz = Number.isFinite(z) ? z : 0;
  let bestIdx = 0;
  let bestDistSq = Infinity;
  for (let i = 0; i <= PROJ_SAMPLES; i += 1) {
    const s = projPts[i];
    const dx = px - s.x;
    const dz = pz - s.z;
    const dSq = dx * dx + dz * dz;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      bestIdx = i;
    }
  }
  const s = projPts[bestIdx];
  const lateralOffset = (px - s.x) * s.forwardZ - (pz - s.z) * s.forwardX;
  return {
    along: s.along,
    distance: Math.sqrt(bestDistSq),
    lateralOffset,
    x: s.x,
    z: s.z,
    forwardX: s.forwardX,
    forwardZ: s.forwardZ,
    heading: s.heading,
  };
}

function clampPitLaneOffset(along, laneOffset) {
  const a = Number.isFinite(along) ? along : 0;
  const off = Number.isFinite(laneOffset) ? laneOffset : 0;
  // Concrete pit wall sits at +3.15m (inner face +2.84m, bollard +3.05m); car half-width is 0.95m
  const maxLeft = 1.65;
  const inWingStraight = a >= speedLimitStart - 16 && a <= speedLimitEnd + 16;
  const minRight = inWingStraight ? -5.85 : -1.65;
  return clamp(off, minRight, maxLeft);
}

function isInPitEntryZone(proj, carState) {
  if (!proj || !carState) return false;
  const p = proj.progress;
  const pitRequested = Boolean(carState.pitRequested);

  if (pitRequested) {
    // Allow slow traffic-queued entries (> 2.5 m/s) while ignoring stopped cars (<= 2 m/s)
    if (p < 0.908 || p > 0.938) return false;
    if (!(Number.isFinite(carState.speed) && carState.speed > 2.5)) return false;
    const pitProj = projectToPitLane(carState.x, carState.z);
    if (pitProj.distance >= 6.5) return false;
    return proj.lateralOffset < -(proj.widthRight - 0.3);
  }

  // Strict Vale pit-entry chute (0.910..0.932) — normal racing lines on asphalt NEVER trigger pits!
  if (p < 0.910 || p > 0.932) return false;
  if (!(Number.isFinite(carState.speed) && carState.speed > 5)) return false;
  const pitProj = projectToPitLane(carState.x, carState.z);
  if (pitProj.distance >= 5.5) return false;
  return proj.lateralOffset < -(proj.widthRight + 0.7);
}

function getTeamPitBox(teamId) {
  return teamBoxes[teamId] || teamBoxes.ferrari || teamBoxList[0];
}

export const SILVERSTONE_PIT_LANE = Object.freeze({
  curve: pitCurve,
  totalLength,
  speedLimitStart,
  speedLimitEnd,
  startFinishAlong,
  pitEntryProgress: PIT_ENTRY_PROGRESS,
  pitExitMergeProgress: PIT_EXIT_MERGE_PROGRESS,
  teamBoxes: Object.freeze(teamBoxes),
  teamBoxList: Object.freeze(teamBoxList),
  samplePit,
  projectToPitLane,
  clampPitLaneOffset,
  isInPitEntryZone,
  getTeamPitBox,
});
