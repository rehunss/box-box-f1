import { SILVERSTONE_TRACK } from '../tracks/silverstone.js';

export const DIFFICULTY_PRESETS = Object.freeze({
  rookie: Object.freeze({
    id: 'rookie',
    label: 'ROOKIE',
    paceScale: 0.91,
    aggressionScale: 0.65,
    rubberBand: 0.05,
  }),
  pro: Object.freeze({
    id: 'pro',
    label: 'PRO',
    paceScale: 0.98,
    aggressionScale: 1.0,
    rubberBand: 0.04,
  }),
  chaos: Object.freeze({
    id: 'chaos',
    label: 'CHAOS',
    paceScale: 1.03,
    aggressionScale: 1.35,
    rubberBand: 0.03,
  }),
});

const PROFILE_SAMPLES = 720;
const GRAVITY = 9.81;
const MIN_CORNER_SPEED = 36;
const MAX_STRAIGHT_SPEED = 94.0;

const speedProfileCache = new WeakMap();

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function wrap01(value) {
  const w = value % 1;
  return w < 0 ? w + 1 : w;
}

function wrapAngle(angle) {
  let a = Number.isFinite(angle) ? angle : 0;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function getSpeedProfile(track) {
  let cached = speedProfileCache.get(track);
  if (cached) return cached;

  const length = Number.isFinite(track?.length) && track.length > 0 ? track.length : 5887;
  const ds = length / PROFILE_SAMPLES;
  const speeds = new Float64Array(PROFILE_SAMPLES);

  // Step 1: Curvature-limited cornering speeds (tuned for fast arcade Silverstone F1 pace)
  for (let i = 0; i < PROFILE_SAMPLES; i += 1) {
    const p = i / PROFILE_SAMPLES;
    const s = track.sampleTrack(p);
    const absCurv = Math.abs(Number.isFinite(s?.curvature) ? s.curvature : 0);

    // Smoothly average local curvature to avoid tiny spline bumps causing premature lifts
    const sPrev = track.sampleTrack(wrap01(p - 0.003));
    const sNext = track.sampleTrack(wrap01(p + 0.003));
    const smoothCurv =
      (absCurv * 0.5 +
        Math.abs(sPrev?.curvature || 0) * 0.25 +
        Math.abs(sNext?.curvature || 0) * 0.25);

    if (smoothCurv < 0.0038) {
      speeds[i] = MAX_STRAIGHT_SPEED;
    } else {
      // High-speed sweepers flat-ish, sharp hairpins (Village/Loop/Luffield) planted on asphalt
      const vCorner =
        smoothCurv > 0.011
          ? Math.sqrt((3.65 * GRAVITY) / smoothCurv)
          : Math.sqrt(((5.4 + 2.0 * clamp(1 - smoothCurv * 48, 0, 1)) * GRAVITY) / smoothCurv);
      speeds[i] = clamp(vCorner, MIN_CORNER_SPEED, MAX_STRAIGHT_SPEED);
    }
  }

  // Step 2: Backward braking pass (two passes for wrap-around across start/finish)
  const maxBrakeDecel = 33.0;
  for (let pass = 0; pass < 2; pass += 1) {
    for (let i = PROFILE_SAMPLES - 1; i >= 0; i -= 1) {
      const nextIdx = (i + 1) % PROFILE_SAMPLES;
      const vNext = speeds[nextIdx];
      const vAllowed = Math.sqrt(vNext * vNext + 2 * maxBrakeDecel * ds);
      if (vAllowed < speeds[i]) {
        speeds[i] = vAllowed;
      }
    }
  }

  // Step 3: Forward gentle acceleration smoothing so target speeds rise realistically
  const maxAccel = 13.5;
  for (let pass = 0; pass < 2; pass += 1) {
    for (let i = 0; i < PROFILE_SAMPLES; i += 1) {
      const prevIdx = (i - 1 + PROFILE_SAMPLES) % PROFILE_SAMPLES;
      const vPrev = speeds[prevIdx];
      const vAllowed = Math.sqrt(vPrev * vPrev + 2 * maxAccel * ds);
      if (vAllowed < speeds[i]) {
        speeds[i] = vAllowed;
      }
    }
  }

  cached = { speeds, length, ds };
  speedProfileCache.set(track, cached);
  return cached;
}

function sampleTargetSpeed(profile, progress) {
  const fIdx = wrap01(progress) * PROFILE_SAMPLES;
  const i0 = Math.floor(fIdx) % PROFILE_SAMPLES;
  const i1 = (i0 + 1) % PROFILE_SAMPLES;
  const frac = fIdx - Math.floor(fIdx);
  return profile.speeds[i0] + (profile.speeds[i1] - profile.speeds[i0]) * frac;
}

export function createAiController(entry = {}, seedIndex = 0) {
  const baseOffset = Number.isFinite(entry.baseOffset)
    ? clamp(entry.baseOffset, -2.5, 2.5)
    : ((seedIndex % 5) - 2) * 0.7;

  return {
    paceTier: clamp(Number.isFinite(entry.paceTier) ? entry.paceTier : 0.96, 0.85, 1.05),
    aggression: clamp(Number.isFinite(entry.aggression) ? entry.aggression : 0.6, 0.2, 0.95),
    baseOffset,
    targetLateral: baseOffset,
    passSideBias: seedIndex % 2 === 0 ? 1 : -1,
    weavePhase: seedIndex * 1.37,
    ersCooldown: 2 + (seedIndex % 4) * 1.5,
    lastSteer: 0,
  };
}

export function computeAiInput(
  carEntry,
  aiCtrl,
  allCars,
  track = SILVERSTONE_TRACK,
  dt = 1 / 60,
  playerTotalProgress = null,
  difficulty = 'pro',
) {
  const state = carEntry?.state;
  if (!state || !aiCtrl) {
    return { throttle: 0, brake: 0, steer: 0, boost: false, manualAero: false };
  }

  const preset = DIFFICULTY_PRESETS[difficulty] || DIFFICULTY_PRESETS.pro;
  const stepDt = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.05) : 1 / 60;
  const profile = getSpeedProfile(track);
  const currentProj = track.projectPoint(state.x, state.z, state.trackIndex);
  const speed = Math.max(0, state.speed || 0);

  // Subtle arcade rubber-banding scaled by difficulty preset so packs stay lively
  // without dragging the field to a crawl when a player parks on the start line
  let rubberBand = 1.0;
  if (Number.isFinite(playerTotalProgress) && Number.isFinite(carEntry.totalProgress)) {
    const gapLaps = carEntry.totalProgress - playerTotalProgress;
    if (gapLaps > 0.25) {
      rubberBand = 0.99;
    } else {
      rubberBand = clamp(1.0 - gapLaps * 0.22, 1 - preset.rubberBand, 1 + preset.rubberBand);
    }
  }

  // Overtake & slipstream detection against cars ahead within 38m
  let desiredLateral = aiCtrl.baseOffset;
  let blockedFactor = 1.0;
  let inSlipstream = false;

  if (Array.isArray(allCars) && allCars.length > 1) {
    let closestAheadDist = 999;
    let blocker = null;
    let carMergingFromPit = false;

    const isInActivePitLane = (other) => {
      const ph = other?.pitState?.phase;
      if (!ph || ph === 'none') return false;
      if (ph === 'pit_lane_out' && other.state.progress >= 0.095 && other.state.progress <= 0.135) return false;
      return true;
    };

    const isLaneOccupied = (candidateLat) => {
      for (let k = 0; k < allCars.length; k += 1) {
        const other = allCars[k];
        if (!other || other.id === carEntry.id || !other.state) continue;
        if (isInActivePitLane(other)) continue;

        let dProg = other.state.progress - currentProj.progress;
        if (dProg < -0.5) dProg += 1;
        if (dProg > 0.5) dProg -= 1;
        const distLong = dProg * profile.length;
        if (Math.abs(distLong) <= 12 && Math.abs(other.state.lateralOffset - candidateLat) <= 3.0) {
          return true;
        }
      }
      return false;
    };

    for (let i = 0; i < allCars.length; i += 1) {
      const other = allCars[i];
      if (!other || other.id === carEntry.id || !other.state) continue;

      // Detect Abbey pit-exit merge car so non-pitting AI leaves room smoothly on the right
      if (
        currentProj.progress >= 0.085 &&
        currentProj.progress <= 0.135 &&
        ((other.pitState?.pitExitMergeTimer ?? 0) > 0 ||
          (other.pitState?.phase === 'pit_lane_out' && other.pitState.along >= 380))
      ) {
        carMergingFromPit = true;
      }

      // Ignore cars safely inside pit lane so main-track AI never phantom-swerves
      if (isInActivePitLane(other)) continue;

      let dProg = other.state.progress - currentProj.progress;
      if (dProg < -0.5) dProg += 1;
      if (dProg > 0.5) dProg -= 1;
      const distAhead = dProg * profile.length;

      if (distAhead > 1.5 && distAhead < 38) {
        const latDiff = other.state.lateralOffset - currentProj.lateralOffset;
        if (Math.abs(latDiff) < 3.4) {
          if (distAhead < closestAheadDist) {
            closestAheadDist = distAhead;
            blocker = other;
          }
          if (distAhead > 7 && distAhead < 28 && Math.abs(latDiff) < 2.2) {
            inSlipstream = true;
          }
        }
      }
    }

    if (carMergingFromPit && !carEntry?.pitState?.pitRequested && !isLaneOccupied(2.2)) {
      desiredLateral = Math.max(desiredLateral, 2.2);
    }

    if (blocker) {
      const otherLat = blocker.state.lateralOffset;
      const maxLeft = Math.max(2.0, currentProj.widthLeft - 2.0);
      const maxRight = Math.max(2.0, currentProj.widthRight - 2.0);
      const passOffset = 3.2;

      const aggrBias = 0.94 + 0.07 * preset.aggressionScale;
      const leftCandidate = clamp(otherLat + passOffset * aggrBias, -maxRight, maxLeft);
      const rightCandidate = clamp(otherLat - passOffset * aggrBias, -maxRight, maxLeft);
      const canGoLeft = otherLat + passOffset <= maxLeft && !isLaneOccupied(leftCandidate);
      const canGoRight = otherLat - passOffset >= -maxRight && !isLaneOccupied(rightCandidate);

      if (canGoLeft && canGoRight) {
        desiredLateral = otherLat >= 0 ? rightCandidate : leftCandidate;
      } else if (canGoLeft) {
        desiredLateral = leftCandidate;
      } else if (canGoRight) {
        desiredLateral = rightCandidate;
      } else {
        // 3rd car blocks both adjacent lanes -> hold lane and modulate throttle cleanly!
        desiredLateral = currentProj.lateralOffset;
        if (closestAheadDist < 14 && blocker.state.speed < speed + 3) {
          blockedFactor = clamp(closestAheadDist / 16, 0.45, 0.85);
        }
      }

      if (closestAheadDist < 10 && blocker.state.speed < speed + 2) {
        blockedFactor = Math.min(blockedFactor, clamp(closestAheadDist / 12, 0.55, 0.92));
      }
    }
  }

  // If AI intends to pit this lap, peel cleanly into the stricter Vale pit-entry chute (0.89..0.935)
  const isPeelingForPit =
    Boolean(carEntry?.pitState?.pitRequested) &&
    currentProj.progress >= 0.89 &&
    currentProj.progress <= 0.935;
  if (isPeelingForPit) {
    desiredLateral = -(currentProj.widthRight + 1.1);
  }

  // Clamp lane target safely inside asphalt shoulders (relaxed right when peeling into Vale pit chute)
  const cornerMargin = Math.abs(currentProj.curvature || 0) > 0.004 ? 2.9 : 1.9;
  const safeLeft = Math.max(0.8, currentProj.widthLeft - cornerMargin);
  const safeRight = isPeelingForPit
    ? currentProj.widthRight + 1.6
    : Math.max(0.8, currentProj.widthRight - cornerMargin);
  desiredLateral = clamp(desiredLateral, -safeRight, safeLeft);

  // Smoothly lerp targetLateral so overtaking never oscillates
  aiCtrl.targetLateral +=
    (desiredLateral - aiCtrl.targetLateral) * Math.min(1, stepDt * 3.2);

  // Lookahead point 18..34m ahead scaled by speed (slightly tighter in sharp corners)
  const lookAheadM = clamp(16 + speed * 0.20, 16, 34);
  const lookProgress = wrap01(currentProj.progress + lookAheadM / profile.length);
  const lookSample = track.sampleTrack(lookProgress);

  const targetX = lookSample.x + lookSample.forwardZ * aiCtrl.targetLateral;
  const targetZ = lookSample.z - lookSample.forwardX * aiCtrl.targetLateral;

  const dx = targetX - state.x;
  const dz = targetZ - state.z;
  const desiredHeading = Math.atan2(dx, dz);
  const headingErr = wrapAngle(desiredHeading - state.heading);

  // Strong emergency recovery toward centerline if a car ever drifts close to kerb/gravel
  const edgePull =
    currentProj.surface !== 'asphalt'
      ? -currentProj.lateralOffset * 0.14
      : Math.abs(currentProj.lateralOffset) > Math.min(currentProj.widthLeft, currentProj.widthRight) - 2.0
        ? -currentProj.lateralOffset * 0.06
        : 0;

  // Smooth steering command
  const steerGain = clamp(2.35 - speed * 0.004, 1.75, 2.45);
  const rawSteer = clamp(headingErr * steerGain + edgePull, -1, 1);
  aiCtrl.lastSteer += (rawSteer - aiCtrl.lastSteer) * Math.min(1, stepDt * 12);
  const steer = clamp(aiCtrl.lastSteer, -1, 1);

  // Target speed from precomputed profile + paceTier + rubberBand + slipstream
  const speedLookM = clamp(speed * 0.24, 10, 26);
  const pNow = currentProj.progress;
  const pAhead = wrap01(pNow + speedLookM / profile.length);
  const baseTarget = Math.min(
    sampleTargetSpeed(profile, pNow),
    sampleTargetSpeed(profile, pAhead) * 1.04,
  );

  // Trim slightly only on large heading corrections
  const errPenalty = clamp(1 - Math.abs(headingErr) * 0.14, 0.85, 1.0);
  const slipstreamBonus = inSlipstream ? 1.04 : 1.0;
  // Slightly gentler pace boost only when far offtrack isn't happening
  const targetSpeed =
    currentProj.surface === 'gravel'
      ? Math.max(30, baseTarget * preset.paceScale)
      : baseTarget *
        aiCtrl.paceTier *
        preset.paceScale *
        rubberBand *
        slipstreamBonus *
        errPenalty *
        blockedFactor;

  const speedErr = targetSpeed - speed;
  let throttle = 0;
  let brake = 0;

  if (speedErr >= 1.5) {
    throttle = 1;
    brake = 0;
  } else if (speedErr >= -1.2) {
    throttle = clamp(0.45 + speedErr * 0.28, 0.15, 0.92);
    brake = 0;
  } else if (speedErr >= -4.5) {
    throttle = 0.0;
    brake = clamp((-speedErr - 1.2) * 0.14, 0, 0.45);
  } else {
    throttle = 0.0;
    brake = clamp((-speedErr - 1.5) * 0.16, 0.35, 1.0);
  }

  // Smart ERS deployment on fast straights when overtaking or chasing (scaled by difficulty aggression)
  aiCtrl.ersCooldown = Math.max(0, aiCtrl.ersCooldown - stepDt * preset.aggressionScale);
  const ersThreshold = clamp(0.28 - 0.08 * preset.aggressionScale, 0.12, 0.35);
  const boost =
    Boolean(currentProj.inAeroZone) &&
    throttle > 0.85 &&
    speed > 45 &&
    state.ers > ersThreshold &&
    (inSlipstream || aiCtrl.ersCooldown <= 0);

  if (boost && state.ers < ersThreshold + 0.05) {
    aiCtrl.ersCooldown = 4.5 / Math.max(0.5, preset.aggressionScale);
  }

  return {
    throttle,
    brake,
    steer,
    boost,
    manualAero: false,
  };
}
