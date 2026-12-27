import { SILVERSTONE_TRACK, isOffTrackSurface } from '../tracks/silverstone.js';
import {
  createTyreState,
  getTyreGripMultiplier,
  stepTyres,
} from './tyreModel.js';
import { createTrackLimitsState, stepTrackLimits } from './trackLimits.js';
import {
  createDamageState,
  applyImpactDamage,
  applyTyreWearPunctureCheck,
  getDamagePhysicsModifiers,
} from './damageModel.js';

export const FIXED_DT = 1 / 60;

const WHEEL_RADIUS = 0.355;
const MAX_REVERSE_SPEED = -12;

const SURFACE_GRIP = {
  asphalt: 1.0,
  kerb: 0.94,
  runoff: 0.88,
  verge: 0.72,
  grass: 0.50,
  gravel: 0.34,
  offtrack: 0.48,
};

const SURFACE_DRAG = {
  asphalt: 0.0,
  kerb: 0.14,
  runoff: 0.28,
  verge: 1.15,
  grass: 2.6,
  gravel: 6.2,
  offtrack: 2.8,
};

// 8-speed F1 gear upper speed thresholds (m/s)
const GEAR_THRESHOLDS = [24, 36, 48, 59, 70, 80, 89, 100];

// Internal per-car tracking (no extra keys polluted onto carState)
const simMetaMap = new WeakMap();

function getSimMeta(state) {
  let meta = simMetaMap.get(state);
  if (!meta) {
    meta = {
      reverseCrossingDebt: 0,
      wallHitCooldown: 0,
      offTrackCooldown: 0,
      wasOffTrack: false,
    };
    simMetaMap.set(state, meta);
  }
  return meta;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function safeFinite(value, fallback = 0) {
  return Number.isFinite(value) ? value : fallback;
}

function wrapAngle(angle) {
  let a = safeFinite(angle, 0);
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function computeGearAndRpm(speed) {
  const absSpeed = Math.abs(safeFinite(speed, 0));
  let gear = 8;
  for (let i = 0; i < GEAR_THRESHOLDS.length; i += 1) {
    if (absSpeed < GEAR_THRESHOLDS[i]) {
      gear = i + 1;
      break;
    }
  }

  let rpm;
  if (gear === 1) {
    rpm = 0.18 + (absSpeed / GEAR_THRESHOLDS[0]) * 0.78;
  } else {
    const prevMax = GEAR_THRESHOLDS[gear - 2];
    const currMax = GEAR_THRESHOLDS[gear - 1];
    const ratio = clamp(
      (absSpeed - prevMax) / Math.max(1, currMax - prevMax),
      0,
      1,
    );
    rpm = 0.62 + ratio * 0.34;
  }

  return {
    gear,
    rpm: clamp(rpm, 0.18, 0.98),
  };
}

export function interpolateCarPose(state, alpha = 1) {
  if (!state) return state;
  const t = clamp(safeFinite(alpha, 1), 0, 1);
  const prevX = safeFinite(state.prevX, safeFinite(state.x, 0));
  const prevZ = safeFinite(state.prevZ, safeFinite(state.z, 0));
  const prevHeading = safeFinite(state.prevHeading, safeFinite(state.heading, 0));
  const prevPitch = safeFinite(state.prevPitch, safeFinite(state.pitch, 0));
  const prevRoll = safeFinite(state.prevRoll, safeFinite(state.roll, 0));

  const currX = safeFinite(state.x, prevX);
  const currZ = safeFinite(state.z, prevZ);
  const currHeading = safeFinite(state.heading, prevHeading);
  const currPitch = safeFinite(state.pitch, prevPitch);
  const currRoll = safeFinite(state.roll, prevRoll);

  const dHeading = wrapAngle(currHeading - prevHeading);

  state.renderX = prevX + (currX - prevX) * t;
  state.renderZ = prevZ + (currZ - prevZ) * t;
  state.renderHeading = wrapAngle(prevHeading + dHeading * t);
  state.renderPitch = prevPitch + (currPitch - prevPitch) * t;
  state.renderRoll = prevRoll + (currRoll - prevRoll) * t;
  return state;
}

export function createInitialCarState(
  track = SILVERSTONE_TRACK,
  { team = 'ferrari', progress = 0.002, compound = 'soft', aeroAuto = true } = {},
) {
  const pose = track.getStartPose(progress, 0);
  const proj = track.projectPoint(pose.x, pose.z, -1);
  const tyres = createTyreState(compound);
  const x = safeFinite(pose.x, 0);
  const z = safeFinite(pose.z, 0);
  const heading = wrapAngle(pose.heading);

  const state = {
    x,
    y: 0,
    z,
    heading,
    prevX: x,
    prevZ: z,
    prevHeading: heading,
    prevPitch: 0,
    prevRoll: 0,
    renderX: x,
    renderZ: z,
    renderHeading: heading,
    renderPitch: 0,
    renderRoll: 0,
    speed: 0,
    vx: 0,
    vz: 0,
    steerAngle: 0,
    wheelRad: 0,
    gear: 1,
    rpm: 0.18,
    activeAero: 0,
    aeroAuto: Boolean(aeroAuto),
    inAeroZone: Boolean(proj?.inAeroZone),
    ers: 1.0,
    ersMode: 'idle',
    surface: proj?.surface || 'asphalt',
    lateralOffset:
      Math.abs(proj?.lateralOffset || 0) < 1e-4 ? 0 : proj.lateralOffset,
    progress: safeFinite(pose.progress, 0.002),
    trackIndex: -1,
    cornerName: proj?.cornerName || 'Hamilton Straight',
    lap: 1,
    lapTime: 0,
    bestLapTime: null,
    lastLapTime: null,
    wallScraping: false,
    team,
    compound: tyres.compound,
    tyres,
    damage: createDamageState(),
    slipstream: 0,
    dirtyAir: 0,
    aeroState: 'clean',
    physicsMode: 'arcade',
    wheelspin: 0,
    brakeLockup: 0,
    trackLimits: createTrackLimitsState(),
    slipAngle: 0,
    lateralG: 0,
    longG: 0,
    pitch: 0,
    roll: 0,
    brakeHeat: 0,
    raceTime: 0,
  };

  simMetaMap.set(state, {
    reverseCrossingDebt: 0,
    wallHitCooldown: 0,
    offTrackCooldown: 0,
    wasOffTrack: false,
  });

  return state;
}

export function setCarCompound(state, compound = 'soft', { freshFromBlankets = false } = {}) {
  if (!state) return state;
  const freshTyres = createTyreState(compound, { freshFromBlankets });
  state.tyres = freshTyres;
  state.compound = freshTyres.compound;
  if (freshFromBlankets && state.damage?.punctures) {
    state.damage.punctures.fl = false;
    state.damage.punctures.fr = false;
    state.damage.punctures.rl = false;
    state.damage.punctures.rr = false;
  }
  return state;
}

export function resetCarToTrack(
  state,
  track = SILVERSTONE_TRACK,
  progress = null,
) {
  const targetProgress = progress ?? state.progress ?? 0.002;
  const pose = track.getStartPose(targetProgress, 0);
  const proj = track.projectPoint(pose.x, pose.z, -1);

  state.x = safeFinite(pose.x, 0);
  state.y = 0;
  state.z = safeFinite(pose.z, 0);
  state.heading = wrapAngle(pose.heading);
  state.prevX = state.x;
  state.prevZ = state.z;
  state.prevHeading = state.heading;
  state.prevPitch = 0;
  state.prevRoll = 0;
  state.renderX = state.x;
  state.renderZ = state.z;
  state.renderHeading = state.heading;
  state.renderPitch = 0;
  state.renderRoll = 0;
  state.speed = 0;
  state.vx = 0;
  state.vz = 0;
  state.steerAngle = 0;
  state.gear = 1;
  state.rpm = 0.18;
  state.activeAero = 0;
  state.inAeroZone = Boolean(proj?.inAeroZone);
  state.ersMode = 'idle';
  state.surface = proj?.surface || 'asphalt';
  state.lateralOffset = 0;
  state.progress = safeFinite(pose.progress, targetProgress);
  state.trackIndex = Number.isInteger(proj?.index) ? proj.index : -1;
  state.cornerName = proj?.cornerName || 'Hamilton Straight';
  state.wallScraping = false;
  state.slipAngle = 0;
  state.lateralG = 0;
  state.longG = 0;
  state.pitch = 0;
  state.roll = 0;
  state.brakeHeat = 0;

  if (state.trackLimits) {
    state.trackLimits.isOutside = false;
  }

  const meta = getSimMeta(state);
  meta.reverseCrossingDebt = 0;
  meta.wasOffTrack = false;

  return state;
}

export function stepArcadeCar(
  state,
  input = {},
  dt = FIXED_DT,
  track = SILVERSTONE_TRACK,
  eventBus = null,
  options = {},
) {
  const stepDt = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.05) : FIXED_DT;
  const holdOnGrid = Boolean(options?.holdOnGrid);
  const skipTrackLimits = Boolean(options?.skipTrackLimits);

  const throttle = clamp(safeFinite(input?.throttle, 0), 0, 1);
  const brake = clamp(safeFinite(input?.brake, 0), 0, 1);
  const steerInput = clamp(safeFinite(input?.steer, 0), -1, 1);
  const boostInput = Boolean(input?.boost);
  const manualAeroInput = Boolean(input?.manualAero);

  // Ensure incoming state is finite and Step 2 sub-objects exist
  state.x = safeFinite(state.x, 0);
  state.y = 0;
  state.z = safeFinite(state.z, 0);
  state.heading = wrapAngle(state.heading);
  state.vx = safeFinite(state.vx, 0);
  state.vz = safeFinite(state.vz, 0);
  state.steerAngle = safeFinite(state.steerAngle, 0);
  state.wheelRad = safeFinite(state.wheelRad, 0);
  state.activeAero = clamp(safeFinite(state.activeAero, 0), 0, 1);
  state.ers = clamp(safeFinite(state.ers, 1), 0, 1);
  state.lapTime = Math.max(0, safeFinite(state.lapTime, 0));
  state.raceTime = Math.max(0, safeFinite(state.raceTime, 0));
  state.pitch = safeFinite(state.pitch, 0);
  state.roll = safeFinite(state.roll, 0);
  state.brakeHeat = clamp(safeFinite(state.brakeHeat, 0), 0, 1);
  state.lateralG = safeFinite(state.lateralG, 0);
  state.longG = safeFinite(state.longG, 0);
  state.slipAngle = safeFinite(state.slipAngle, 0);
  if (typeof state.aeroAuto !== 'boolean') state.aeroAuto = true;
  if (!state.tyres) state.tyres = createTyreState(state.compound || 'soft');
  if (!state.compound) state.compound = state.tyres.compound;
  if (!state.trackLimits) state.trackLimits = createTrackLimitsState();
  if (!state.damage) state.damage = createDamageState();

  const physicsMode = options?.physicsMode === 'realistic' ? 'realistic' : 'arcade';
  const isRealistic = physicsMode === 'realistic';
  state.physicsMode = physicsMode;

  const wake = options?.aeroWake || null;
  const slipstream = clamp(safeFinite(wake?.slipstream, 0), 0, 1);
  const dirtyAir = clamp(safeFinite(wake?.dirtyAir, 0), 0, 1);
  const aeroState =
    wake?.aeroState === 'slipstream' || wake?.aeroState === 'dirty'
      ? wake.aeroState
      : slipstream > 0.25
        ? 'slipstream'
        : dirtyAir > 0.25
          ? 'dirty'
          : 'clean';
  state.slipstream = slipstream;
  state.dirtyAir = dirtyAir;
  state.aeroState = aeroState;

  const dmgMods = isRealistic
    ? getDamagePhysicsModifiers(state.damage)
    : {
        frontGripMult: 1,
        rearGripMult: 1,
        dragAdd: 0,
        topSpeedCapMult: 1,
        steerPull: 0,
        aeroDisabled: false,
        hasPuncture: false,
        coolingPenalty: 0,
      };

  // Snapshot previous pose for smooth frame interpolation
  state.prevX = state.x;
  state.prevZ = state.z;
  state.prevHeading = state.heading;
  state.prevPitch = state.pitch;
  state.prevRoll = state.roll;

  if (holdOnGrid) {
    state.vx = 0;
    state.vz = 0;
    state.speed = 0;
    state.gear = 1;
    state.activeAero = 0;
    state.ersMode = 'idle';
    state.wallScraping = false;
    state.slipAngle = 0;
    state.lateralG = 0;
    state.longG = 0;

    const targetRpm = throttle > 0.05 ? 0.18 + throttle * 0.76 : 0.18;
    const rpmRate = throttle > 0.05 ? 5.2 : 6.5;
    state.rpm = clamp(
      safeFinite(state.rpm, 0.18) + (targetRpm - safeFinite(state.rpm, 0.18)) * Math.min(1, stepDt * rpmRate),
      0.18,
      0.94,
    );

    const maxVisualSteer = 0.42;
    const targetSteerAngle = steerInput * maxVisualSteer;
    state.steerAngle += (targetSteerAngle - state.steerAngle) * Math.min(1, stepDt * 12);

    const targetPitch = throttle > 0.3 ? -0.008 * throttle : 0;
    state.pitch += (targetPitch - state.pitch) * Math.min(1, stepDt * 8);
    state.roll += (0 - state.roll) * Math.min(1, stepDt * 8);

    state.renderX = state.x;
    state.renderZ = state.z;
    state.renderHeading = state.heading;
    state.renderPitch = state.pitch;
    state.renderRoll = state.roll;
    return state;
  }

  const meta = getSimMeta(state);
  meta.wallHitCooldown = Math.max(0, meta.wallHitCooldown - stepDt);
  meta.offTrackCooldown = Math.max(0, meta.offTrackCooldown - stepDt);

  const prevProgress = safeFinite(state.progress, 0);
  const currentProj = track.projectPoint(state.x, state.z, state.trackIndex);

  const surface = currentProj.surface || 'asphalt';
  const rawSurfaceGrip = SURFACE_GRIP[surface] ?? SURFACE_GRIP.asphalt;
  const surfaceGrip =
    isRealistic && (surface === 'grass' || surface === 'gravel')
      ? rawSurfaceGrip * 0.78
      : rawSurfaceGrip;
  const surfaceDrag = SURFACE_DRAG[surface] ?? 0;
  const tyreGrip = getTyreGripMultiplier(state.tyres, physicsMode);
  const avgDmgGrip = (dmgMods.frontGripMult + dmgMods.rearGripMult) * 0.5;
  const combinedGrip = clamp(surfaceGrip * tyreGrip * avgDmgGrip, 0.22, 1.15);

  // Car basis vectors before steering update
  const fx = Math.sin(state.heading);
  const fz = Math.cos(state.heading);
  const lx = fz;
  const lz = -fx;

  const prevForwardSpeed = state.vx * fx + state.vz * fz;
  let forwardSpeed = prevForwardSpeed;
  const lateralSpeed = state.vx * lx + state.vz * lz;
  const absSpeed = Math.abs(forwardSpeed);

  // Active Aero: auto uses Aero Zones / straight curvature; manual uses input.manualAero (auto-closes on brake)
  const inAeroZone = Boolean(currentProj.inAeroZone);
  const lowCurvature = Math.abs(currentProj.curvature || 0) < 0.0028;
  let wantXMode = 0;
  if (dmgMods.aeroDisabled) {
    wantXMode = 0;
  } else if (state.aeroAuto) {
    wantXMode =
      forwardSpeed > 62 && (inAeroZone || lowCurvature) && brake < 0.1 ? 1 : 0;
  } else {
    wantXMode = manualAeroInput && brake < 0.1 && forwardSpeed > 15 ? 1 : 0;
  }
  state.activeAero +=
    (wantXMode - state.activeAero) * Math.min(1, stepDt * 6.5);
  state.activeAero = clamp(state.activeAero, 0, 1);

  // ERS deploy vs MGU-K braking harvest vs idle
  const usingBoost =
    boostInput && throttle > 0.1 && state.ers > 0.02 && forwardSpeed >= -0.2;
  const isHarvesting = !usingBoost && brake > 0.1 && forwardSpeed > 8;

  if (usingBoost) {
    state.ers = clamp(state.ers - 0.18 * stepDt, 0, 1);
    state.ersMode = 'deploy';
  } else if (isHarvesting) {
    const harvest = 0.24 * brake;
    state.ers = clamp(state.ers + (0.02 + harvest) * stepDt, 0, 1);
    state.ersMode = 'harvest';
  } else {
    state.ers = clamp(state.ers + 0.02 * stepDt, 0, 1);
    state.ersMode = 'idle';
  }

  // Longitudinal forces: slipstream cuts drag -26%, realistic damage adds drag & puncture speed cap
  const tractionFactor = 0.52 + 0.48 * combinedGrip;
  const baseAeroDrag = 0.0009302 - (0.0009302 - 0.000732) * state.activeAero;
  const aeroDragCoeff = (baseAeroDrag * (1 - 0.26 * slipstream)) + dmgMods.dragAdd;
  const aeroDrag = aeroDragCoeff * forwardSpeed * absSpeed;
  const rollingResist = absSpeed > 0.05 ? Math.sign(forwardSpeed) * 0.35 : 0;
  const offtrackDrag = surfaceDrag * forwardSpeed;

  // Realistic low-gear wheelspin & heavy braking lockup
  const wheelspin =
    isRealistic && throttle > 0.85 && forwardSpeed > 2 && forwardSpeed < 44
      ? clamp((throttle - 0.72) * (1 - forwardSpeed / 52) * 2.2, 0, 1)
      : 0;
  const brakeLockup =
    isRealistic && brake > 0.80 && forwardSpeed > 22
      ? clamp((brake - 0.72) * (1.1 - 0.35 * clamp(forwardSpeed / 80, 0, 1)) * 2.5, 0, 1)
      : 0;
  state.wheelspin = wheelspin;
  state.brakeLockup = brakeLockup;

  let longAccel = -(aeroDrag + rollingResist + offtrackDrag);

  if (throttle > 0.01) {
    if (forwardSpeed < -0.1) {
      longAccel += 22 * throttle * tractionFactor;
    } else {
      const speedNorm = clamp(forwardSpeed / 96, 0, 1);
      // Punchier mid-range F1 power curve (vanishes at speedNorm=1 so top speeds stay ~86/94/98 m/s)
      const midRangePunch = 5.0 * speedNorm * (1 - speedNorm);
      const engineAccel =
        (12.6 * (1 - 0.46 * speedNorm) + midRangePunch) * throttle * tractionFactor;
      const boostAccel = usingBoost
        ? (3.6 *
            (1 - 0.50 * clamp(forwardSpeed / 98, 0, 1)) *
            clamp((98.4 - forwardSpeed) / 3.8, 0, 1) +
            0.95 * clamp((98.6 - forwardSpeed) / 1.6, 0, 1)) *
          tractionFactor
        : 0;
      longAccel += engineAccel + boostAccel;
    }
  }

  if (brake > 0.01) {
    if (forwardSpeed > 0.4) {
      const speedRatio = clamp(forwardSpeed / 85, 0, 1.15);
      const brakeDownforce = 1 + 0.55 * speedRatio * speedRatio * (1 - 0.15 * state.activeAero);
      const brakePower =
        27 * brakeDownforce * (0.42 + 0.58 * combinedGrip);
      const decel = brakePower * brake;
      const maxStopAccel = forwardSpeed / stepDt;
      longAccel -= Math.min(decel, maxStopAccel);
    } else if (throttle < 0.05) {
      if (forwardSpeed > MAX_REVERSE_SPEED) {
        longAccel -= 6.5 * brake * tractionFactor;
      }
    }
  }

  forwardSpeed += longAccel * stepDt;

  if (forwardSpeed < MAX_REVERSE_SPEED) {
    forwardSpeed = MAX_REVERSE_SPEED;
  }
  if (throttle < 0.01 && brake < 0.01 && Math.abs(forwardSpeed) < 0.2) {
    forwardSpeed = 0;
  }

  // Recombine pre-turn world velocity
  let vx = fx * forwardSpeed + lx * lateralSpeed;
  let vz = fz * forwardSpeed + lz * lateralSpeed;

  // Steering & speed-scaled yaw rate with quadratic downforce + tyre grip + drift stabilization
  const handling = options?.handling || null;
  const steerSens = handling ? clamp(safeFinite(handling.steerSensitivity, 1.0), 0.5, 2.0) : 1.0;
  const steerLin = handling ? clamp(safeFinite(handling.steerLinearity, 1.0), 1.0, 2.2) : 1.0;
  const speedDamp = handling ? clamp(safeFinite(handling.speedSteerDamping, 1.0), 0.5, 1.6) : 1.0;
  const counterAssist = handling ? clamp(safeFinite(handling.counterSteerAssist, 0.55), 0.0, 1.0) / 0.55 : 1.0;

  const shapedSteer =
    steerLin > 1.001
      ? Math.sign(steerInput) * Math.pow(Math.abs(steerInput), steerLin)
      : steerInput;

  const dampFactor = clamp((absSpeed / 90) * speedDamp, 0, 1);
  const maxVisualSteer = 0.42 - 0.24 * dampFactor;
  const targetSteerAngle =
    clamp(shapedSteer * steerSens + dmgMods.steerPull, -1, 1) * maxVisualSteer;
  const steerResponse = steerInput !== 0 ? 11 : 14;
  state.steerAngle +=
    (targetSteerAngle - state.steerAngle) * Math.min(1, stepDt * steerResponse);

  const steerNorm = clamp(
    state.steerAngle / Math.max(0.05, maxVisualSteer),
    -1,
    1,
  );
  const speedTurnRamp = clamp(Math.abs(forwardSpeed) / 6, 0, 1);
  const speedRatio = clamp(absSpeed / 85, 0, 1.15);
  const xModeGripLoss = state.activeAero * (isRealistic ? 0.45 : 0.28);
  const dirtyAirGripLoss = dirtyAir * (isRealistic ? 0.30 : 0.18);
  const aeroDownforce =
    1 + 0.85 * speedRatio * speedRatio * clamp(1 - xModeGripLoss - dirtyAirGripLoss, 0.35, 1.0);

  const baseYawRate = 1.68 - 0.62 * clamp((absSpeed - 18) / 72, 0, 1);
  const gripYawScale = 0.52 + 0.48 * combinedGrip;
  const aeroYawScale = 1 - 0.12 * state.activeAero;
  const dirSign = forwardSpeed >= -0.05 ? 1 : -1;

  // Low-gear realistic wheelspin kick / brake lockup understeer
  const spinKick = wheelspin > 0.1 ? steerNorm * wheelspin * 0.32 : 0;
  const lockupScale = 1 - 0.28 * brakeLockup;

  // Gentle arcade counter-steer stabilization (less forgiving in realistic mode)
  const effectiveAssist = isRealistic ? counterAssist * 0.55 : counterAssist;
  const slipStabilize =
    Math.abs(state.slipAngle) > 0.26
      ? -Math.sign(state.slipAngle) *
        clamp((Math.abs(state.slipAngle) - 0.26) * 2.4 * effectiveAssist, 0, 0.7 * Math.max(0.4, effectiveAssist))
      : 0;

  const yawRate =
    (steerNorm * baseYawRate * speedTurnRamp * gripYawScale * aeroYawScale * lockupScale + spinKick) * dirSign +
    slipStabilize * speedTurnRamp;
  state.heading = wrapAngle(state.heading + yawRate * stepDt);

  // Project velocity into post-turn car frame and apply quadratic downforce + tyre lateral grip
  const fx2 = Math.sin(state.heading);
  const fz2 = Math.cos(state.heading);
  const lx2 = fz2;
  const lz2 = -fx2;

  let nextForward = vx * fx2 + vz * fz2;
  let nextLateral = vx * lx2 + vz * lz2;

  // Lateral grip scales with surface, tyre compound/wear/temp, and quadratic downforce
  const lateralDecayRate = 10.2 * combinedGrip * aeroDownforce;
  nextLateral *= Math.exp(-lateralDecayRate * stepDt);

  // Cap max lateral slip velocity relative to forward speed so arcade drift stays controllable
  const maxLateralSpeed = Math.max(6, Math.abs(nextForward) * 0.48);
  nextLateral = clamp(nextLateral, -maxLateralSpeed, maxLateralSpeed);

  // Cornering scrub from residual slip
  const slipScrub = Math.abs(nextLateral) * 0.24 * stepDt;
  if (Math.abs(nextForward) > slipScrub) {
    nextForward -= Math.sign(nextForward) * slipScrub;
  }

  vx = fx2 * nextForward + lx2 * nextLateral;
  vz = fz2 * nextForward + lz2 * nextLateral;

  // Integrate position
  state.x += vx * stepDt;
  state.z += vz * stepDt;
  state.vx = vx;
  state.vz = vz;

  // Project onto track & handle soft barrier deflection
  let nextProj = track.projectPoint(state.x, state.z, currentProj.index);
  let wallScraping = false;

  if (
    nextProj.lateralOffset > nextProj.barrierLeft ||
    nextProj.lateralOffset < nextProj.barrierRight
  ) {
    const hitLeft = nextProj.lateralOffset > nextProj.barrierLeft;
    const clampedLat = hitLeft ? nextProj.barrierLeft : nextProj.barrierRight;

    state.x = nextProj.x + nextProj.forwardZ * clampedLat;
    state.z = nextProj.z - nextProj.forwardX * clampedLat;

    const tfx = nextProj.forwardX;
    const tfz = nextProj.forwardZ;
    const tlx = tfz;
    const tlz = -tfx;

    let vTan = state.vx * tfx + state.vz * tfz;
    let vNorm = state.vx * tlx + state.vz * tlz;

    if (hitLeft && vNorm > 0) {
      if (isRealistic && !options?.skipDamage) {
        applyImpactDamage(
          state.damage,
          {
            type: 'wall',
            impactSpeed: Math.abs(vNorm) + Math.abs(vTan) * 0.12,
            localForward: vTan * 0.25,
            localLateral: vNorm,
          },
          eventBus,
          state.raceTime,
          Boolean(options?.isPlayer),
        );
      }
      vNorm = -vNorm * 0.22;
    } else if (!hitLeft && vNorm < 0) {
      if (isRealistic && !options?.skipDamage) {
        applyImpactDamage(
          state.damage,
          {
            type: 'wall',
            impactSpeed: Math.abs(vNorm) + Math.abs(vTan) * 0.12,
            localForward: vTan * 0.25,
            localLateral: vNorm,
          },
          eventBus,
          state.raceTime,
          Boolean(options?.isPlayer),
        );
      }
      vNorm = -vNorm * 0.22;
    }

    // Bleed ~25% speed on barrier contact
    vTan *= 0.75;

    state.vx = tfx * vTan + tlx * vNorm;
    state.vz = tfz * vTan + tlz * vNorm;
    wallScraping = true;

    nextProj = track.projectPoint(state.x, state.z, nextProj.index);
  }

  let finalForwardSpeed = state.vx * fx2 + state.vz * fz2;
  const maxAllowedSpeed = 99.0 * dmgMods.topSpeedCapMult;
  if (dmgMods.hasPuncture && finalForwardSpeed > maxAllowedSpeed) {
    finalForwardSpeed = Math.max(maxAllowedSpeed, finalForwardSpeed - 18 * stepDt);
    const scale = finalForwardSpeed / Math.max(0.01, Math.hypot(state.vx, state.vz));
    state.vx *= scale;
    state.vz *= scale;
  }
  const finalLateralSpeed = state.vx * lx2 + state.vz * lz2;
  state.speed = safeFinite(finalForwardSpeed, 0);
  state.wheelRad = safeFinite(
    state.wheelRad + (state.speed * stepDt) / WHEEL_RADIUS,
    0,
  );

  // Slip angle, G-forces, chassis pitch/roll, brake heat
  const rawSlipAngle =
    Math.abs(finalForwardSpeed) > 2.5
      ? clamp(
          Math.atan2(finalLateralSpeed, Math.abs(finalForwardSpeed)),
          -0.55,
          0.55,
        )
      : 0;
  state.slipAngle += (rawSlipAngle - state.slipAngle) * Math.min(1, stepDt * 14);

  const rawLongG = clamp(
    (finalForwardSpeed - prevForwardSpeed) / (stepDt * 9.81),
    -6.0,
    6.0,
  );
  // Positive lateralG = right-hand turn (centrifugal load onto left tyres FL/RL)
  const rawLateralG = clamp((-yawRate * finalForwardSpeed) / 9.81, -6.5, 6.5);
  state.longG += (rawLongG - state.longG) * Math.min(1, stepDt * 12);
  state.lateralG += (rawLateralG - state.lateralG) * Math.min(1, stepDt * 12);

  // Chassis pitch (+ = nose dive under braking, - = rear squat under accel/ERS)
  const targetPitch = clamp(
    -state.longG * 0.011 +
      brake * 0.018 * clamp(absSpeed / 40, 0, 1) -
      (usingBoost ? 0.012 : 0),
    -0.06,
    0.075,
  );
  state.pitch += (targetPitch - state.pitch) * Math.min(1, stepDt * 10);

  // Chassis roll (- around +Z = lean left in right-hand turn)
  const targetRoll = clamp(-state.lateralG * 0.014, -0.085, 0.085);
  state.roll += (targetRoll - state.roll) * Math.min(1, stepDt * 10);

  // Brake disc heat (0..1)
  const heatGain = brake * 1.65 * clamp(absSpeed / 55, 0, 1);
  const heatCool = (0.32 + 0.004 * absSpeed) * state.brakeHeat;
  state.brakeHeat = clamp(state.brakeHeat + (heatGain - heatCool) * stepDt, 0, 1);

  const { gear, rpm } = computeGearAndRpm(state.speed);
  state.gear = gear;
  state.rpm = rpm;

  state.surface = nextProj.surface || 'asphalt';
  state.lateralOffset = safeFinite(nextProj.lateralOffset, 0);
  state.progress = safeFinite(nextProj.progress, prevProgress);
  state.trackIndex = Number.isInteger(nextProj.index) ? nextProj.index : -1;
  state.cornerName = nextProj.cornerName || 'Silverstone GP';
  state.cornerNumber = nextProj.cornerNumber ?? null;
  state.straightName = nextProj.straightName ?? null;
  state.inAeroZone = Boolean(nextProj.inAeroZone);
  state.wallScraping = wallScraping;

  // Advance race & lap timers
  state.raceTime += stepDt;
  state.lapTime += stepDt;

  // Step tyres & track limits
  stepTyres(
    state.tyres,
    {
      speed: state.speed,
      lateralG: state.lateralG,
      slipAngle: state.slipAngle,
      brake,
      surface: state.surface,
      dirtyAir,
      coolingPenalty: dmgMods.coolingPenalty,
      physicsMode,
    },
    stepDt,
    eventBus,
    state.raceTime,
  );

  if (isRealistic && !options?.skipDamage) {
    applyTyreWearPunctureCheck(
      state.damage,
      state.tyres,
      stepDt,
      eventBus,
      state.raceTime,
      Boolean(options?.isPlayer),
    );
  }

  if (!skipTrackLimits) {
    stepTrackLimits(
      state.trackLimits,
      nextProj,
      state,
      stepDt,
      eventBus,
      state.raceTime,
    );
  }

  // Wall hit event (with cooldown)
  if (wallScraping && meta.wallHitCooldown <= 0) {
    meta.wallHitCooldown = 1.2;
    eventBus?.emit(
      'wallHit',
      {
        speed: Math.abs(state.speed),
        cornerName: state.cornerName,
        lateralOffset: state.lateralOffset,
      },
      state.raceTime,
    );
  }

  // Off-track excursion event when entering grass/gravel at speed
  const nowOffTrack = isOffTrackSurface(state.surface);
  if (
    nowOffTrack &&
    !meta.wasOffTrack &&
    Math.abs(state.speed) > 15 &&
    meta.offTrackCooldown <= 0
  ) {
    meta.offTrackCooldown = 2.0;
    eventBus?.emit(
      'offTrackExcursion',
      {
        surface: state.surface,
        cornerName: state.cornerName,
        speed: Math.abs(state.speed),
      },
      state.raceTime,
    );
  }
  meta.wasOffTrack = nowOffTrack;

  // Finish-line crossing (guarded against reverse crossing; invalid laps don't set bestLapTime)
  if (prevProgress < 0.15 && state.progress > 0.85 && state.speed < -0.2) {
    meta.reverseCrossingDebt += 1;
  } else if (
    prevProgress > 0.85 &&
    state.progress < 0.15 &&
    state.speed > 0.5
  ) {
    if (meta.reverseCrossingDebt > 0) {
      meta.reverseCrossingDebt -= 1;
    } else if (state.lap < 1) {
      // Starting grid slots P15..P22 begin behind the start/finish line at lap 0.
      // Rolling forward across the line starts Lap 1 cleanly with no fake lap time!
      state.lap = 1;
      state.lapTime = 0;
    } else {
      const completedLap = state.lap;
      const valid = !state.trackLimits.lapInvalid;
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
      state.trackLimits.lapInvalid = false;

      eventBus?.emit(
        'lapComplete',
        {
          lap: completedLap,
          lapTime: state.lastLapTime,
          bestLapTime: state.bestLapTime,
          isBest,
          valid,
        },
        state.raceTime,
      );
    }
  }

  // Final finiteness guard
  state.x = safeFinite(state.x, 0);
  state.y = 0;
  state.z = safeFinite(state.z, 0);
  state.heading = wrapAngle(state.heading);
  state.vx = safeFinite(state.vx, 0);
  state.vz = safeFinite(state.vz, 0);
  state.speed = safeFinite(state.speed, 0);
  state.steerAngle = safeFinite(state.steerAngle, 0);
  state.wheelRad = safeFinite(state.wheelRad, 0);
  state.slipAngle = clamp(safeFinite(state.slipAngle, 0), -0.6, 0.6);
  state.lateralG = clamp(safeFinite(state.lateralG, 0), -7, 7);
  state.longG = clamp(safeFinite(state.longG, 0), -7, 7);
  state.pitch = clamp(safeFinite(state.pitch, 0), -0.1, 0.1);
  state.roll = clamp(safeFinite(state.roll, 0), -0.12, 0.12);
  state.brakeHeat = clamp(safeFinite(state.brakeHeat, 0), 0, 1);
  state.renderX = state.x;
  state.renderZ = state.z;
  state.renderHeading = state.heading;
  state.renderPitch = state.pitch;
  state.renderRoll = state.roll;

  return state;
}
