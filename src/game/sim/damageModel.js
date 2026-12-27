const SUSPENSION_KEYS = ['fl', 'fr', 'rl', 'rr'];

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

export function createDamageState() {
  return {
    frontWing: 0,
    rearWing: 0,
    sidepods: 0,
    floor: 0,
    suspension: { fl: 0, fr: 0, rl: 0, rr: 0 },
    punctures: { fl: false, fr: false, rl: false, rr: false },
    totalDamage: 0,
    emittedFlags: {
      frontWing: false,
      rearWing: false,
      sidepods: false,
    },
    punctureCooldown: 0,
  };
}

export function cloneDamageState(d) {
  if (!d) return createDamageState();
  return {
    frontWing: d.frontWing ?? 0,
    rearWing: d.rearWing ?? 0,
    sidepods: d.sidepods ?? 0,
    floor: d.floor ?? 0,
    suspension: {
      fl: d.suspension?.fl ?? 0,
      fr: d.suspension?.fr ?? 0,
      rl: d.suspension?.rl ?? 0,
      rr: d.suspension?.rr ?? 0,
    },
    punctures: {
      fl: Boolean(d.punctures?.fl),
      fr: Boolean(d.punctures?.fr),
      rl: Boolean(d.punctures?.rl),
      rr: Boolean(d.punctures?.rr),
    },
    totalDamage: d.totalDamage ?? 0,
  };
}

function recomputeTotalDamage(damage) {
  const suspAvg =
    (damage.suspension.fl +
      damage.suspension.fr +
      damage.suspension.rl +
      damage.suspension.rr) *
    0.25;
  const puncCount = SUSPENSION_KEYS.filter((k) => damage.punctures[k]).length;
  damage.totalDamage = clamp(
    damage.frontWing * 0.30 +
      damage.rearWing * 0.25 +
      damage.sidepods * 0.18 +
      damage.floor * 0.12 +
      suspAvg * 0.15 +
      puncCount * 18,
    0,
    100,
  );
  return damage.totalDamage;
}

export function applyImpactDamage(
  damage,
  { type = 'wall', impactSpeed = 0, localForward = 0, localLateral = 0 } = {},
  eventBus = null,
  raceTime = 0,
  isPlayer = false,
) {
  if (!damage || !Number.isFinite(impactSpeed) || impactSpeed < 3.5) {
    return damage;
  }

  const baseSeverity = clamp((impactSpeed - 3.0) * (type === 'wall' ? 2.2 : 1.7), 0, 58);
  const absF = Math.abs(localForward);
  const absL = Math.abs(localLateral);
  const norm = Math.max(0.01, Math.hypot(absF, absL));
  const fFrac = absF / norm;
  const lFrac = absL / norm;

  const isFront = localForward >= 0;
  const isLeft = localLateral >= 0;

  if (fFrac >= 0.35 && isFront) {
    damage.frontWing = clamp(damage.frontWing + baseSeverity * (0.65 + 0.65 * fFrac), 0, 100);
    damage.floor = clamp(damage.floor + baseSeverity * 0.18, 0, 100);
    const key = isLeft ? 'fl' : 'fr';
    damage.suspension[key] = clamp(damage.suspension[key] + baseSeverity * 0.45, 0, 100);
  } else if (fFrac >= 0.35 && !isFront) {
    damage.rearWing = clamp(damage.rearWing + baseSeverity * (0.6 + 0.6 * fFrac), 0, 100);
    damage.floor = clamp(damage.floor + baseSeverity * 0.25, 0, 100);
    const key = isLeft ? 'rl' : 'rr';
    damage.suspension[key] = clamp(damage.suspension[key] + baseSeverity * 0.35, 0, 100);
  }

  if (lFrac >= 0.35) {
    damage.sidepods = clamp(damage.sidepods + baseSeverity * (0.55 + 0.5 * lFrac), 0, 100);
    damage.floor = clamp(damage.floor + baseSeverity * 0.35, 0, 100);
    const fKey = isLeft ? 'fl' : 'fr';
    const rKey = isLeft ? 'rl' : 'rr';
    damage.suspension[fKey] = clamp(damage.suspension[fKey] + baseSeverity * 0.42, 0, 100);
    damage.suspension[rKey] = clamp(damage.suspension[rKey] + baseSeverity * 0.32, 0, 100);
  }

  // Severe impact puncture risk (> 18 m/s)
  if (impactSpeed > 18 && (damage.punctureCooldown || 0) <= 0) {
    const corner = isFront ? (isLeft ? 'fl' : 'fr') : (isLeft ? 'rl' : 'rr');
    if (!damage.punctures[corner]) {
      damage.punctures[corner] = true;
      damage.punctureCooldown = 8.0;
      if (isPlayer) {
        eventBus?.emit('tyrePuncture', { corner, isPlayer: true, cause: type }, raceTime);
      }
    }
  }

  recomputeTotalDamage(damage);

  if (isPlayer && damage.emittedFlags) {
    if (damage.frontWing >= 30 && !damage.emittedFlags.frontWing) {
      damage.emittedFlags.frontWing = true;
      eventBus?.emit('frontWingDamage', { amount: Math.round(damage.frontWing), isPlayer: true }, raceTime);
    }
    if (damage.rearWing >= 30 && !damage.emittedFlags.rearWing) {
      damage.emittedFlags.rearWing = true;
      eventBus?.emit('rearWingDamage', { amount: Math.round(damage.rearWing), isPlayer: true }, raceTime);
    }
    if (damage.sidepods >= 30 && !damage.emittedFlags.sidepods) {
      damage.emittedFlags.sidepods = true;
      eventBus?.emit('sidepodDamage', { amount: Math.round(damage.sidepods), isPlayer: true }, raceTime);
    }
  }

  return damage;
}

export function applyTyreWearPunctureCheck(
  damage,
  tyres,
  dt = 1 / 60,
  eventBus = null,
  raceTime = 0,
  isPlayer = false,
) {
  if (!damage || !tyres?.corners) return damage;
  damage.punctureCooldown = Math.max(0, (damage.punctureCooldown || 0) - dt);
  if (damage.punctureCooldown > 0) return damage;

  for (let i = 0; i < SUSPENSION_KEYS.length; i += 1) {
    const key = SUSPENSION_KEYS[i];
    const life = tyres.corners[key]?.life ?? 1;
    if (life <= 0.02 && !damage.punctures[key]) {
      damage.punctures[key] = true;
      damage.punctureCooldown = 10.0;
      recomputeTotalDamage(damage);
      if (isPlayer) {
        eventBus?.emit('tyrePuncture', { corner: key, isPlayer: true, cause: 'wear' }, raceTime);
      }
      break;
    }
  }
  return damage;
}

export function getDamagePhysicsModifiers(damage) {
  if (!damage) {
    return {
      frontGripMult: 1,
      rearGripMult: 1,
      dragAdd: 0,
      topSpeedCapMult: 1,
      steerPull: 0,
      aeroDisabled: false,
      hasPuncture: false,
      coolingPenalty: 0,
    };
  }

  const fw = clamp(damage.frontWing || 0, 0, 100) / 100;
  const rw = clamp(damage.rearWing || 0, 0, 100) / 100;
  const sp = clamp(damage.sidepods || 0, 0, 100) / 100;
  const flr = clamp(damage.floor || 0, 0, 100) / 100;

  const puncFl = Boolean(damage.punctures?.fl);
  const puncFr = Boolean(damage.punctures?.fr);
  const puncRl = Boolean(damage.punctures?.rl);
  const puncRr = Boolean(damage.punctures?.rr);
  const hasPuncture = puncFl || puncFr || puncRl || puncRr;

  const leftSusp = ((damage.suspension?.fl || 0) + (damage.suspension?.rl || 0)) * 0.5 / 100;
  const rightSusp = ((damage.suspension?.fr || 0) + (damage.suspension?.rr || 0)) * 0.5 / 100;

  // Positive steerPull pulls LEFT, negative pulls RIGHT
  const puncturePull = (puncFl || puncRl ? 0.08 : 0) - (puncFr || puncRr ? 0.08 : 0);
  const steerPull = clamp((leftSusp - rightSusp) * 0.14 + puncturePull, -0.18, 0.18);

  const frontGripMult = clamp(1 - fw * 0.34 - flr * 0.18 - (puncFl || puncFr ? 0.25 : 0), 0.42, 1);
  const rearGripMult = clamp(1 - rw * 0.34 - flr * 0.22 - (puncRl || puncRr ? 0.25 : 0), 0.42, 1);
  const dragAdd = fw * 0.00018 + rw * 0.00022 + sp * 0.00016 + (hasPuncture ? 0.00045 : 0);
  const topSpeedCapMult = hasPuncture ? 0.47 : clamp(1 - sp * 0.08 - rw * 0.06, 0.84, 1);

  return {
    frontGripMult,
    rearGripMult,
    dragAdd,
    topSpeedCapMult,
    steerPull,
    aeroDisabled: (damage.rearWing || 0) >= 50,
    hasPuncture,
    coolingPenalty: clamp(sp * 0.45, 0, 0.45),
  };
}

export function repairDamageInPit(damage, { repairFrontWing = true } = {}) {
  if (!damage) return { wingRepaired: false, extraRepairSeconds: 0 };

  let wingRepaired = false;
  if (repairFrontWing && damage.frontWing >= 35) {
    damage.frontWing = 0;
    if (damage.emittedFlags) damage.emittedFlags.frontWing = false;
    wingRepaired = true;
  }

  for (let i = 0; i < SUSPENSION_KEYS.length; i += 1) {
    damage.punctures[SUSPENSION_KEYS[i]] = false;
  }
  damage.punctureCooldown = 2.0;
  recomputeTotalDamage(damage);

  return {
    wingRepaired,
    extraRepairSeconds: wingRepaired ? 5.5 : 0,
  };
}
