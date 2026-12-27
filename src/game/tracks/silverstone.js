import {
  CORNERS,
  sampleTrack,
  TRACK_BOUNDS,
  TRACK_LENGTH,
  trackCurve,
} from '../../borrowed/circuit/path.js';
import { PIT_LANE_ANCHORS } from '../../borrowed/circuit/environment.js';

const SAMPLE_COUNT = 1500;
const LOCAL_SEARCH_WINDOW = 25;
const FALLBACK_DIST_SQ = 45 * 45;
const CORNER_PROXIMITY_M = 115;
const DEFAULT_HALF_WIDTH = 7.5;

export const AERO_ZONES = Object.freeze([
  Object.freeze({ name: 'Hamilton Straight', start: 0.985, end: 1.0 }),
  Object.freeze({ name: 'Hamilton Straight', start: 0.0, end: 0.055 }),
  Object.freeze({ name: 'Wellington Straight', start: 0.235, end: 0.355 }),
  Object.freeze({ name: 'Hangar Straight', start: 0.720, end: 0.860 }),
]);

export function isOffTrackSurface(surface) {
  return surface === 'grass' || surface === 'gravel' || surface === 'offtrack';
}

function wrap01(value) {
  if (!Number.isFinite(value)) return 0;
  const wrapped = value % 1;
  return wrapped < 0 ? wrapped + 1 : wrapped;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function signedTrackDelta(distance, anchorDistance) {
  let rel = distance - anchorDistance;
  const half = TRACK_LENGTH * 0.5;
  if (rel > half) rel -= TRACK_LENGTH;
  if (rel < -half) rel += TRACK_LENGTH;
  return rel;
}

function isInAeroZone(progress) {
  const p = wrap01(progress);
  for (let i = 0; i < AERO_ZONES.length; i += 1) {
    const zone = AERO_ZONES[i];
    if (p >= zone.start && p <= zone.end) return true;
  }
  return false;
}

// Ported from src/borrowed/circuit/surfaces.js (Turns 1,3,4,6,7,9,13,15,16,17,18)
const RUNOFF_ZONES = Object.freeze(
  [
    { turn: 1, side: 1, before: 70, after: 110, width: 41, gravel: false },
    { turn: 3, side: 1, before: 58, after: 59, width: 27, gravel: false },
    { turn: 4, side: -1, before: 40, after: 66, width: 15, gravel: false },
    { turn: 6, side: -1, before: 73, after: 52, width: 28, gravel: false },
    { turn: 7, side: 1, before: 38, after: 113, width: 37, gravel: true },
    { turn: 9, side: 1, before: 90, after: 136, width: 56, gravel: false },
    { turn: 13, side: 1, before: 58, after: 84, width: 30, gravel: false },
    { turn: 15, side: 1, before: 99, after: 144, width: 53, gravel: true },
    { turn: 16, side: -1, before: 58, after: 16, width: 26, gravel: false },
    { turn: 17, side: 1, before: 15, after: 74, width: 25, gravel: true },
    { turn: 18, side: 1, before: 40, after: 80, width: 25, gravel: false },
  ].map((zone) =>
    Object.freeze({
      ...zone,
      distance: CORNERS[zone.turn - 1].progress * TRACK_LENGTH,
    }),
  ),
);

// Ported from src/borrowed/circuit/surfaces.js
const KERB_ZONES = Object.freeze(
  [
    [1, -1, 30, 61],
    [1, 1, -64, 100],
    [2, 1, 39, 37],
    [3, -1, 27, 47],
    [4, 1, 35, 46],
    [5, 1, 34, 37],
    [5, -1, -36, 75],
    [6, 1, 35, 37],
    [7, -1, 42, 52],
    [8, -1, 27, 39],
    [9, -1, 42, 56],
    [9, 1, -32, 104],
    [10, 1, 20, 25],
    [11, -1, 26, 45],
    [12, 1, 22, 30],
    [13, -1, 29, 45],
    [14, 1, 22, 48],
    [15, -1, 46, 73],
    [15, 1, -34, 115],
    [16, 1, 22, 27],
    [17, -1, 15, 45],
    [18, -1, 43, 42],
  ].map(([turn, side, before, after]) =>
    Object.freeze({
      turn,
      side,
      before,
      after,
      distance: CORNERS[turn - 1].progress * TRACK_LENGTH,
    }),
  ),
);

function normalizeSample(raw, progress) {
  const x = Number.isFinite(raw?.x) ? raw.x : 0;
  const z = Number.isFinite(raw?.z) ? raw.z : 0;

  let fx = Number.isFinite(raw?.forwardX)
    ? raw.forwardX
    : Number.isFinite(raw?.tangent?.x)
      ? raw.tangent.x
      : Number.isFinite(raw?.heading)
        ? Math.sin(raw.heading)
        : 0;

  let fz = Number.isFinite(raw?.forwardZ)
    ? raw.forwardZ
    : Number.isFinite(raw?.tangent?.z)
      ? raw.tangent.z
      : Number.isFinite(raw?.heading)
        ? Math.cos(raw.heading)
        : 1;

  const len = Math.hypot(fx, fz);
  if (len > 1e-8) {
    fx /= len;
    fz /= len;
  } else {
    fx = 0;
    fz = 1;
  }

  const heading = Number.isFinite(raw?.heading)
    ? raw.heading
    : Math.atan2(fx, fz);

  const fallbackHalfWidth = Number.isFinite(raw?.halfWidth)
    ? raw.halfWidth
    : Number.isFinite(raw?.width)
      ? raw.width * 0.5
      : DEFAULT_HALF_WIDTH;

  const widthLeft = Number.isFinite(raw?.widthLeft)
    ? raw.widthLeft
    : fallbackHalfWidth;
  const widthRight = Number.isFinite(raw?.widthRight)
    ? raw.widthRight
    : fallbackHalfWidth;

  const curvature = Number.isFinite(raw?.curvature) ? raw.curvature : 0;

  return {
    progress: wrap01(progress),
    x,
    z,
    forwardX: fx,
    forwardZ: fz,
    heading,
    curvature,
    widthLeft,
    widthRight,
  };
}

function buildLookupTable() {
  const samples = new Array(SAMPLE_COUNT);
  for (let i = 0; i < SAMPLE_COUNT; i += 1) {
    const progress = i / SAMPLE_COUNT;
    samples[i] = normalizeSample(sampleTrack(progress), progress);
  }
  return samples;
}

function buildCornerPoints() {
  if (!Array.isArray(CORNERS)) return [];
  const points = [];
  for (let i = 0; i < CORNERS.length; i += 1) {
    const corner = CORNERS[i];
    if (!corner) continue;
    const name = corner.name || corner.label || `Turn ${i + 1}`;
    let x = null;
    let z = null;
    let progress = null;

    if (Number.isFinite(corner.progress)) {
      progress = wrap01(corner.progress);
    } else if (Number.isFinite(corner.t)) {
      progress = wrap01(corner.t);
    } else if (Number.isFinite(corner.u)) {
      progress = wrap01(corner.u);
    } else if (Number.isFinite(corner.s) && TRACK_LENGTH > 0) {
      progress = wrap01(corner.s / TRACK_LENGTH);
    } else if (Number.isFinite(corner.distance) && TRACK_LENGTH > 0) {
      progress = wrap01(corner.distance / TRACK_LENGTH);
    }

    if (Number.isFinite(corner.x) && Number.isFinite(corner.z)) {
      x = corner.x;
      z = corner.z;
    } else if (Array.isArray(corner.position) && corner.position.length >= 3) {
      x = corner.position[0];
      z = corner.position[2];
    } else if (
      corner.position &&
      Number.isFinite(corner.position.x) &&
      Number.isFinite(corner.position.z)
    ) {
      x = corner.position.x;
      z = corner.position.z;
    } else if (progress !== null) {
      const sampled = normalizeSample(sampleTrack(progress), progress);
      x = sampled.x;
      z = sampled.z;
    }

    if (Number.isFinite(x) && Number.isFinite(z)) {
      points.push({ name, number: Number.isFinite(corner.number) ? corner.number : i + 1, x, z, progress });
    }
  }
  return points;
}

const TRACK_SAMPLES = buildLookupTable();
const CORNER_POINTS = buildCornerPoints();

function isInsideKerbZone(trackDist, side) {
  for (let i = 0; i < KERB_ZONES.length; i += 1) {
    const zone = KERB_ZONES[i];
    if (zone.side !== side) continue;
    const rel = signedTrackDelta(trackDist, zone.distance);
    if (rel >= -zone.before && rel <= zone.after) {
      return true;
    }
  }
  return false;
}

function classifyRunoffSurface(trackDist, side, outsideDistance) {
  let matchedRunoff = null;
  for (let i = 0; i < RUNOFF_ZONES.length; i += 1) {
    const zone = RUNOFF_ZONES[i];
    if (zone.side !== side) continue;
    const rel = signedTrackDelta(trackDist, zone.distance);
    if (rel < -zone.before || rel > zone.after) continue;
    const spread = rel < 0 ? zone.before : zone.after;
    const taper =
      Math.cos((Math.min(1, Math.abs(rel) / Math.max(1, spread)) * Math.PI) / 2) **
      1.6;
    const zoneWidth = 0.15 + taper * zone.width;
    if (outsideDistance <= zoneWidth) {
      if (zone.gravel) return 'gravel';
      matchedRunoff = 'runoff';
    }
  }
  return matchedRunoff;
}

function classifySurface(lateralOffset, widthLeft, widthRight, progress) {
  const outsideLeft = lateralOffset - widthLeft;
  const outsideRight = -widthRight - lateralOffset;
  const outsideDistance = Math.max(0, outsideLeft, outsideRight);

  if (outsideDistance <= 0) {
    return { surface: 'asphalt', outsideDistance: 0 };
  }

  const side = outsideLeft >= outsideRight ? 1 : -1;
  const trackDist = progress * TRACK_LENGTH;

  // Kerb zone or immediate 0..1.1m white-line/kerb shoulder
  if (outsideDistance <= 1.1 || (outsideDistance <= 1.55 && isInsideKerbZone(trackDist, side))) {
    return { surface: 'kerb', outsideDistance };
  }

  // Check Silverstone gravel & paved runoff zones from surfaces.js
  const runoffSurface = classifyRunoffSurface(trackDist, side, outsideDistance);
  if (runoffSurface) {
    return { surface: runoffSurface, outsideDistance };
  }

  return { surface: 'grass', outsideDistance };
}

function computeBarrierClearance(trackDist, side, baseClearance) {
  let clearance = baseClearance;
  for (let i = 0; i < RUNOFF_ZONES.length; i += 1) {
    const zone = RUNOFF_ZONES[i];
    if (zone.side !== side) continue;
    const rel = signedTrackDelta(trackDist, zone.distance);
    if (rel < -zone.before || rel > zone.after) continue;
    const spread = rel < 0 ? zone.before : zone.after;
    const fade =
      Math.cos((Math.min(1, Math.abs(rel) / Math.max(1, spread)) * Math.PI) / 2) **
      1.2;
    clearance = Math.max(clearance, 8 + zone.width * fade);
  }
  return clearance;
}

function computePitComplexRightBarrier(progress, widthRight, trackDist) {
  // Vale pit-entry chute (0.905..0.945): open for entry
  if (progress >= 0.905 && progress <= 0.945) {
    return -(widthRight + computeBarrierClearance(trackDist, -1, 28));
  }
  // Concrete pit wall along Hamilton Straight & Start/Finish (0.988..1.0 and 0.0..0.064)
  const solidWall = Math.min(-(widthRight + 1.2), -9.25);
  if (progress >= 0.988 || progress <= 0.064) {
    return solidWall;
  }
  // Taper 0.945..0.988 from -24m clearance down to solid pit wall
  if (progress > 0.945 && progress < 0.988) {
    const u = (progress - 0.945) / (0.988 - 0.945);
    const openEdge = -(widthRight + computeBarrierClearance(trackDist, -1, 24));
    return Math.min(-(widthRight + 1.2), openEdge + (solidWall - openEdge) * u);
  }
  // Taper 0.064..0.110 from solid pit wall back out to -14m Abbey pit-exit clearance
  if (progress > 0.064 && progress <= 0.110) {
    const u = (progress - 0.064) / (0.110 - 0.064);
    const exitEdge = -(widthRight + computeBarrierClearance(trackDist, -1, 14));
    return Math.min(-(widthRight + 1.2), solidWall + (exitEdge - solidWall) * u);
  }
  return -(widthRight + computeBarrierClearance(trackDist, -1, 14));
}

function resolveStraightName(progress) {
  if (progress >= 0.985 || progress <= 0.055) return 'Hamilton Straight';
  if (progress >= 0.235 && progress <= 0.355) return 'Wellington Straight';
  if (progress >= 0.720 && progress <= 0.860) return 'Hangar Straight';
  return null;
}

function resolveCornerInfo(roadX, roadZ, progress) {
  const straightName = resolveStraightName(progress);

  // Keep start/finish grid & Hamilton Straight clean from Club (0.9813)
  if (progress >= 0.985 || progress <= 0.055) {
    return { cornerName: 'Hamilton Straight', cornerNumber: null, straightName: 'Hamilton Straight' };
  }

  let nearestName = null;
  let nearestNumber = null;
  let nearestDist = CORNER_PROXIMITY_M;

  for (let i = 0; i < CORNER_POINTS.length; i += 1) {
    const corner = CORNER_POINTS[i];
    let dist;
    if (corner.progress !== null && TRACK_LENGTH > 0) {
      const rawDiff = Math.abs(progress - corner.progress);
      const circularDiff = Math.min(rawDiff, 1 - rawDiff);
      dist = circularDiff * TRACK_LENGTH;
    } else {
      dist = Math.hypot(roadX - corner.x, roadZ - corner.z);
    }
    if (dist <= nearestDist) {
      nearestDist = dist;
      nearestName = corner.name;
      nearestNumber = corner.number;
    }
  }

  if (nearestName) {
    return { cornerName: nearestName, cornerNumber: nearestNumber, straightName };
  }
  if (progress >= 0.25 && progress <= 0.37) {
    return { cornerName: 'Wellington Straight', cornerNumber: null, straightName: 'Wellington Straight' };
  }
  if (progress >= 0.73 && progress <= 0.85) {
    return { cornerName: 'Hangar Straight', cornerNumber: null, straightName: 'Hangar Straight' };
  }
  return { cornerName: 'Silverstone GP', cornerNumber: null, straightName };
}

function projectOntoSegment(x, z, startIdx, endIdx) {
  const a = TRACK_SAMPLES[startIdx];
  const b = TRACK_SAMPLES[endIdx];
  const abx = b.x - a.x;
  const abz = b.z - a.z;
  const abLenSq = abx * abx + abz * abz;
  const frac =
    abLenSq > 1e-9
      ? clamp(((x - a.x) * abx + (z - a.z) * abz) / abLenSq, 0, 1)
      : 0;

  const px = a.x + abx * frac;
  const pz = a.z + abz * frac;
  const dx = x - px;
  const dz = z - pz;
  return {
    startIdx,
    endIdx,
    frac,
    px,
    pz,
    distSq: dx * dx + dz * dz,
  };
}

function projectPoint(x, z, hintIndex = -1) {
  const px = Number.isFinite(x) ? x : 0;
  const pz = Number.isFinite(z) ? z : 0;

  let bestIdx = 0;
  let bestDistSq = Infinity;

  if (Number.isInteger(hintIndex) && hintIndex >= 0 && hintIndex < SAMPLE_COUNT) {
    for (
      let offset = -LOCAL_SEARCH_WINDOW;
      offset <= LOCAL_SEARCH_WINDOW;
      offset += 1
    ) {
      const idx = (hintIndex + offset + SAMPLE_COUNT) % SAMPLE_COUNT;
      const s = TRACK_SAMPLES[idx];
      const dx = px - s.x;
      const dz = pz - s.z;
      const distSq = dx * dx + dz * dz;
      if (distSq < bestDistSq) {
        bestDistSq = distSq;
        bestIdx = idx;
      }
    }
  }

  if (bestDistSq > FALLBACK_DIST_SQ) {
    bestDistSq = Infinity;
    for (let i = 0; i < SAMPLE_COUNT; i += 1) {
      const s = TRACK_SAMPLES[i];
      const dx = px - s.x;
      const dz = pz - s.z;
      const distSq = dx * dx + dz * dz;
      if (distSq < bestDistSq) {
        bestDistSq = distSq;
        bestIdx = i;
      }
    }
  }

  const prevIdx = (bestIdx - 1 + SAMPLE_COUNT) % SAMPLE_COUNT;
  const nextIdx = (bestIdx + 1) % SAMPLE_COUNT;

  const prevSeg = projectOntoSegment(px, pz, prevIdx, bestIdx);
  const nextSeg = projectOntoSegment(px, pz, bestIdx, nextIdx);
  const seg = prevSeg.distSq <= nextSeg.distSq ? prevSeg : nextSeg;

  const a = TRACK_SAMPLES[seg.startIdx];
  const b = TRACK_SAMPLES[seg.endIdx];
  const frac = seg.frac;

  let forwardX = a.forwardX + (b.forwardX - a.forwardX) * frac;
  let forwardZ = a.forwardZ + (b.forwardZ - a.forwardZ) * frac;
  const fLen = Math.hypot(forwardX, forwardZ);
  if (fLen > 1e-8) {
    forwardX /= fLen;
    forwardZ /= fLen;
  } else {
    forwardX = a.forwardX;
    forwardZ = a.forwardZ;
  }

  const heading = Math.atan2(forwardX, forwardZ);
  const curvature = a.curvature + (b.curvature - a.curvature) * frac;
  const widthLeft = a.widthLeft + (b.widthLeft - a.widthLeft) * frac;
  const widthRight = a.widthRight + (b.widthRight - a.widthRight) * frac;
  const progress = wrap01((seg.startIdx + frac) / SAMPLE_COUNT);

  const roadX = seg.px;
  const roadZ = seg.pz;
  const distance = Math.sqrt(seg.distSq);
  // Left normal is (forwardZ, -forwardX)
  const lateralOffset = (px - roadX) * forwardZ - (pz - roadZ) * forwardX;
  const { surface, outsideDistance } = classifySurface(
    lateralOffset,
    widthLeft,
    widthRight,
    progress,
  );

  const trackDist = progress * TRACK_LENGTH;
  const barrierLeft = widthLeft + computeBarrierClearance(trackDist, 1, 14);
  const barrierRight = computePitComplexRightBarrier(progress, widthRight, trackDist);
  const { cornerName, cornerNumber, straightName } = resolveCornerInfo(roadX, roadZ, progress);
  const inAeroZone = isInAeroZone(progress);
  const inPitCorridor =
    (progress >= 0.905 || progress <= 0.11) && lateralOffset < -widthRight;

  const resolvedIndex = frac >= 0.5 ? seg.endIdx : seg.startIdx;

  return {
    index: resolvedIndex,
    progress,
    distance,
    x: roadX,
    z: roadZ,
    forwardX,
    forwardZ,
    heading,
    curvature,
    widthLeft,
    widthRight,
    lateralOffset,
    outsideDistance,
    surface,
    barrierLeft,
    barrierRight,
    cornerName,
    cornerNumber,
    straightName,
    inAeroZone,
    inPitCorridor,
  };
}

function getStartPose(progress = 0.002, lateralOffset = 0) {
  const p = wrap01(progress);
  const lat = Number.isFinite(lateralOffset) ? lateralOffset : 0;
  const road = normalizeSample(sampleTrack(p), p);
  return {
    x: road.x + road.forwardZ * lat,
    y: 0,
    z: road.z - road.forwardX * lat,
    heading: road.heading,
    progress: p,
  };
}

export const SILVERSTONE_TRACK = {
  id: 'silverstone',
  name: 'Silverstone GP',
  length: TRACK_LENGTH,
  corners: CORNERS,
  bounds: TRACK_BOUNDS,
  pitAnchors: PIT_LANE_ANCHORS,
  aeroZones: AERO_ZONES,
  runoffZones: RUNOFF_ZONES,
  kerbZones: KERB_ZONES,
  curve: trackCurve,
  sampleTrack,
  projectPoint,
  getStartPose,
  isOffTrackSurface,
};
