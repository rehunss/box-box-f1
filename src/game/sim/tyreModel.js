export const COMPOUND_SPECS = Object.freeze({
  soft: Object.freeze({
    id: 'soft',
    label: 'SOFT',
    short: 'S',
    color: '#e12d39',
    peakGrip: 1.08,
    wearPerLap: 0.32,
    optimalMin: 88,
    optimalMax: 108,
    optimal: Object.freeze([88, 108]),
    overheat: 114,
    cliffLife: 0.30,
  }),
  medium: Object.freeze({
    id: 'medium',
    label: 'MEDIUM',
    short: 'M',
    color: '#f5c842',
    peakGrip: 1.00,
    wearPerLap: 0.21,
    optimalMin: 90,
    optimalMax: 110,
    optimal: Object.freeze([90, 110]),
    overheat: 116,
    cliffLife: 0.28,
  }),
  hard: Object.freeze({
    id: 'hard',
    label: 'HARD',
    short: 'H',
    color: '#f0f2f5',
    peakGrip: 0.94,
    wearPerLap: 0.13,
    optimalMin: 92,
    optimalMax: 112,
    optimal: Object.freeze([92, 112]),
    overheat: 118,
    cliffLife: 0.25,
  }),
});

const CORNER_KEYS = ['fl', 'fr', 'rl', 'rr'];

// Base Silverstone clockwise high-speed right-hander wear bias (front-left takes heaviest load)
const SILVERSTONE_BASE_BIAS = {
  fl: 1.32,
  fr: 0.96,
  rl: 1.12,
  rr: 0.92,
};

const SURFACE_WEAR_FACTOR = {
  asphalt: 1.0,
  kerb: 1.28,
  runoff: 1.15,
  grass: 1.20,
  gravel: 1.85,
  offtrack: 1.25,
};

const SURFACE_HEAT_FACTOR = {
  asphalt: 1.0,
  kerb: 1.18,
  runoff: 1.05,
  grass: 0.85,
  gravel: 1.10,
  offtrack: 0.85,
};

const AMBIENT_TEMP = 28;
const INITIAL_BLANKET_TEMP = 68;
const REFERENCE_LAP_SECONDS = 82;

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function getSpec(compound) {
  return COMPOUND_SPECS[compound] || COMPOUND_SPECS.soft;
}

export function createTyreState(compound = 'soft', { freshFromBlankets = false } = {}) {
  const spec = getSpec(compound);
  const startTemp = freshFromBlankets
    ? Math.round((spec.optimalMin + spec.optimalMax) * 0.5) - 4
    : INITIAL_BLANKET_TEMP;
  return {
    compound: spec.id,
    corners: {
      fl: { life: 1, temp: startTemp },
      fr: { life: 1, temp: startTemp },
      rl: { life: 1, temp: startTemp },
      rr: { life: 1, temp: startTemp },
    },
    avgLife: 1,
    maxTemp: startTemp,
    status: freshFromBlankets ? 'optimal' : 'cold',
    cliffEmitted: false,
    overheatEmitted: false,
    overheatCooldown: 0,
  };
}

export function getTyreGripMultiplier(tyreState, physicsMode = 'arcade') {
  if (!tyreState) return 1.0;
  const spec = getSpec(tyreState.compound);
  const isRealistic = physicsMode === 'realistic';
  const corners = tyreState.corners;

  let sumLife = 0;
  let sumTemp = 0;
  let maxTemp = 0;
  for (let i = 0; i < CORNER_KEYS.length; i += 1) {
    const c = corners[CORNER_KEYS[i]];
    sumLife += c.life;
    sumTemp += c.temp;
    if (c.temp > maxTemp) maxTemp = c.temp;
  }
  const avgLife = clamp(sumLife / 4, 0, 1);
  const avgTemp = sumTemp / 4;

  // Realistic mode sharpens compound grip delta (Soft 1.09, Med 1.00, Hard 0.93)
  const peakGrip = isRealistic
    ? spec.id === 'soft'
      ? 1.09
      : spec.id === 'hard'
        ? 0.93
        : 1.0
    : spec.peakGrip;

  // Cold warm-up penalty (<80°C arcade, sharper <75°C realistic)
  let tempFactor = 1.0;
  if (isRealistic && avgTemp < 75) {
    const coldFrac = clamp((75 - avgTemp) / 38, 0, 1);
    tempFactor *= 1 - 0.18 * coldFrac;
  } else if (avgTemp < 80) {
    const coldFrac = clamp((80 - avgTemp) / 40, 0, 1);
    tempFactor *= 1 - 0.08 * coldFrac;
  }

  // Overheat grease fade (>overheat; sharper in realistic >115°C)
  const overheatThreshold = isRealistic ? Math.min(spec.overheat, 115) : spec.overheat;
  if (maxTemp > overheatThreshold) {
    const hotExcess = maxTemp - overheatThreshold;
    tempFactor *= 1 - clamp(hotExcess / (isRealistic ? 24 : 32), 0, isRealistic ? 0.30 : 0.22);
  }

  // Wear curve with clear cliff drop below cliffLife
  let wearFactor;
  if (avgLife >= spec.cliffLife) {
    const span = Math.max(0.01, 1 - spec.cliffLife);
    const usedFrac = clamp((1 - avgLife) / span, 0, 1);
    wearFactor = 1 - (isRealistic ? 0.10 : 0.07) * usedFrac;
  } else {
    const cliffRatio = clamp(avgLife / Math.max(0.01, spec.cliffLife), 0, 1);
    wearFactor = (isRealistic ? 0.50 : 0.58) + (isRealistic ? 0.40 : 0.35) * Math.pow(cliffRatio, 1.35);
  }

  return clamp(peakGrip * tempFactor * wearFactor, 0.38, 1.15);
}

export function stepTyres(
  tyreState,
  {
    speed = 0,
    lateralG = 0,
    slipAngle = 0,
    brake = 0,
    surface = 'asphalt',
    dirtyAir = 0,
    coolingPenalty = 0,
    physicsMode = 'arcade',
  } = {},
  dt = 1 / 60,
  eventBus = null,
  raceTime = 0,
) {
  if (!tyreState) return tyreState;
  const stepDt = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.05) : 1 / 60;
  const spec = getSpec(tyreState.compound);
  const isRealistic = physicsMode === 'realistic';
  const safeDirtyAir = clamp(Number.isFinite(dirtyAir) ? dirtyAir : 0, 0, 1);
  const safeCoolPen = clamp(Number.isFinite(coolingPenalty) ? coolingPenalty : 0, 0, 0.5);

  const absSpeed = Math.abs(Number.isFinite(speed) ? speed : 0);
  const latG = Number.isFinite(lateralG) ? lateralG : 0;
  const absLatG = Math.abs(latG);
  const absSlip = Math.abs(Number.isFinite(slipAngle) ? slipAngle : 0);
  const brakeNorm = clamp(Number.isFinite(brake) ? brake : 0, 0, 1);

  const surfWear = SURFACE_WEAR_FACTOR[surface] ?? 1.0;
  const surfHeat = SURFACE_HEAT_FACTOR[surface] ?? 1.0;

  // Base wear rate scaled for a 5-lap Silverstone race, accelerating under cornering G & slip
  const speedNorm = clamp(absSpeed / 75, 0, 1.35);
  const baseRatePerSec = spec.wearPerLap / REFERENCE_LAP_SECONDS;
  const loadMultiplier =
    speedNorm *
    (0.35 + 0.42 * absLatG + 2.4 * absSlip + 0.45 * brakeNorm) *
    surfWear;

  // Lateral load transfer: positive lateralG = right-hand turn (loads FL/RL heavily).
  // Cap negative shift lightly so Silverstone's FL base bias (1.32 vs 0.96) always remains dominant overall.
  const rightTurnTransfer = clamp(latG / 4.0, -0.18, 0.45);
  const brakeFrontShift = 0.35 * brakeNorm;

  let sumLife = 0;
  let sumTemp = 0;
  let maxTemp = 0;

  for (let i = 0; i < CORNER_KEYS.length; i += 1) {
    const key = CORNER_KEYS[i];
    const corner = tyreState.corners[key];
    const isLeft = key === 'fl' || key === 'rl';
    const isFront = key === 'fl' || key === 'fr';

    const sideTransfer = isLeft
      ? 1 + 0.35 * rightTurnTransfer
      : 1 - 0.25 * rightTurnTransfer;
    const axleTransfer = isFront ? 1 + brakeFrontShift : 1 - 0.12 * brakeFrontShift;
    const cornerLoad = SILVERSTONE_BASE_BIAS[key] * sideTransfer * axleTransfer;

    // Overheating accelerates rubber degradation
    const overheatWearBoost =
      corner.temp > spec.overheat
        ? 1 + clamp((corner.temp - spec.overheat) / 14, 0, 1.2)
        : 1;

    const wearDelta =
      absSpeed > 1.0
        ? baseRatePerSec *
          loadMultiplier *
          cornerLoad *
          overheatWearBoost *
          (isRealistic ? 1.25 : 1.0) *
          stepDt
        : 0;
    corner.life = clamp(corner.life - wearDelta, 0, 1);

    // Dirty air heats front tyres up to +35% faster; sidepod damage lowers cooling efficiency
    const dirtyAirHeat = isFront ? 1 + 0.35 * safeDirtyAir : 1 + 0.12 * safeDirtyAir;
    const heatInput =
      (1.8 * speedNorm +
        2.35 * absLatG * cornerLoad +
        13.5 * absSlip * speedNorm * cornerLoad +
        (isFront ? 5.2 : 2.6) * brakeNorm * speedNorm) *
      surfHeat *
      dirtyAirHeat;

    const coolingRate = (0.042 + 0.00105 * absSpeed) * (1 - safeCoolPen);
    const heatLoss = coolingRate * (corner.temp - AMBIENT_TEMP);

    corner.temp = clamp(corner.temp + (heatInput - heatLoss) * stepDt, AMBIENT_TEMP, 145);

    sumLife += corner.life;
    sumTemp += corner.temp;
    if (corner.temp > maxTemp) maxTemp = corner.temp;
  }

  tyreState.avgLife = clamp(sumLife / 4, 0, 1);
  tyreState.maxTemp = maxTemp;
  const avgTemp = sumTemp / 4;

  if (tyreState.avgLife < spec.cliffLife) {
    tyreState.status = 'cliff';
  } else if (maxTemp > spec.overheat) {
    tyreState.status = 'overheat';
  } else if (avgTemp < 80) {
    tyreState.status = 'cold';
  } else {
    tyreState.status = 'optimal';
  }

  tyreState.overheatCooldown = Math.max(0, (tyreState.overheatCooldown || 0) - stepDt);

  if (!tyreState.cliffEmitted && tyreState.avgLife < spec.cliffLife) {
    tyreState.cliffEmitted = true;
    eventBus?.emit(
      'tyreCliff',
      {
        compound: tyreState.compound,
        avgLife: tyreState.avgLife,
        cliffLife: spec.cliffLife,
      },
      raceTime,
    );
  }

  if (maxTemp > spec.overheat && tyreState.overheatCooldown <= 0) {
    tyreState.overheatEmitted = true;
    tyreState.overheatCooldown = 6.0;
    eventBus?.emit(
      'tyreOverheat',
      {
        compound: tyreState.compound,
        maxTemp,
        overheat: spec.overheat,
      },
      raceTime,
    );
  }

  return tyreState;
}
