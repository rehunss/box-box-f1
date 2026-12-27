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
    body: 0,
    suspension: { fl: 0, fr: 0, rl: 0, rr: 0 },
    punctures: { fl: false, fr: false, rl: false, rr: false },
    detached: {
      frontWing: false,
      rearWing: false,
      sidepodLeft: false,
      sidepodRight: false,
    },
    lastImpactEvent: null,
    totalDamage: 0,
    emittedFlags: {
      frontWing: false,
      rearWing: false,
      sidepods: false,
      frontWingDetached: false,
      rearWingDetached: false,
      bodyworkDestruction: false,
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
    body: d.body ?? 0,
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
    detached: {
      frontWing: Boolean(d.detached?.frontWing),
      rearWing: Boolean(d.detached?.rearWing),
      sidepodLeft: Boolean(d.detached?.sidepodLeft),
      sidepodRight: Boolean(d.detached?.sidepodRight),
    },
    lastImpactEvent: d.lastImpactEvent ? { ...d.lastImpactEvent } : null,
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
    damage.frontWing * 0.26 +
      damage.rearWing * 0.22 +
      damage.sidepods * 0.16 +
      damage.floor * 0.10 +
      (damage.body || 0) * 0.12 +
      suspAvg * 0.14 +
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

  if (!damage.detached) {
    damage.detached = {
      frontWing: false,
      rearWing: false,
      sidepodLeft: false,
      sidepodRight: false,
    };
  }
  if (!damage.emittedFlags) {
    damage.emittedFlags = {
      frontWing: false,
      rearWing: false,
      sidepods: false,
      frontWingDetached: false,
      rearWingDetached: false,
      bodyworkDestruction: false,
    };
  }

  const baseSeverity = clamp((impactSpeed - 3.0) * (type === 'wall' ? 2.2 : 1.7), 0, 58);
  const absF = Math.abs(localForward);
  const absL = Math.abs(localLateral);
  const norm = Math.max(0.01, Math.hypot(absF, absL));
  const fFrac = absF / norm;
  const lFrac = absL / norm;

  const isFront = localForward >= 0;
  const isLeft = localLateral >= 0;
  const zone = fFrac >= lFrac ? (isFront ? 'front' : 'rear') : 'side';

  damage.lastImpactEvent = {
    seq: (damage.lastImpactEvent?.seq || 0) + 1,
    zone,
    side: isLeft ? 'left' : 'right',
    severity: Math.round(baseSeverity),
    time: raceTime,
  };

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

  if (impactSpeed > 11) {
    damage.body = clamp((damage.body || 0) + baseSeverity * 0.32, 0, 100);
  }

  // Detach thresholds
  if (damage.frontWing >= 78 && !damage.detached.frontWing) {
    damage.detached.frontWing = true;
    if (isPlayer && !damage.emittedFlags.frontWingDetached) {
      damage.emittedFlags.frontWingDetached = true;
      eventBus?.emit('wingDetached', { part: 'frontWing', isPlayer: true }, raceTime);
    }
  }
  if (damage.rearWing >= 82 && !damage.detached.rearWing) {
    damage.detached.rearWing = true;
    if (isPlayer && !damage.emittedFlags.rearWingDetached) {
      damage.emittedFlags.rearWingDetached = true;
      eventBus?.emit('wingDetached', { part: 'rearWing', isPlayer: true }, raceTime);
    }
  }
  if (damage.sidepods >= 65 && lFrac >= 0.35) {
    if (isLeft) damage.detached.sidepodLeft = true;
    else damage.detached.sidepodRight = true;
    if (isPlayer && !damage.emittedFlags.bodyworkDestruction) {
      damage.emittedFlags.bodyworkDestruction = true;
      eventBus?.emit(
        'bodyworkDestruction',
        { part: 'sidepods', amount: Math.round(damage.sidepods), isPlayer: true },
        raceTime,
      );
    }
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

export function repairDamageInPit(
  damage,
  { repairFrontWing = true, repairAllBodywork = false } = {},
) {
  if (!damage) {
    return { wingRepaired: false, bodyworkRepaired: false, extraRepairSeconds: 0 };
  }

  let wingRepaired = false;
  let bodyworkRepaired = false;
  let heavyParts = 0;

  if ((repairFrontWing && damage.frontWing >= 30) || (repairAllBodywork && damage.frontWing > 0)) {
    if (damage.frontWing >= 30) {
      wingRepaired = true;
      heavyParts += 1;
    }
    damage.frontWing = 0;
  }

  if (repairAllBodywork) {
    if (damage.rearWing >= 30) {
      bodyworkRepaired = true;
      heavyParts += 1;
    }
    if (damage.sidepods >= 30 || (damage.body || 0) >= 30 || damage.floor >= 30) {
      bodyworkRepaired = true;
      heavyParts += 1;
    }
    damage.rearWing = 0;
    damage.sidepods = 0;
    damage.floor = 0;
    damage.body = 0;
    for (let i = 0; i < SUSPENSION_KEYS.length; i += 1) {
      damage.suspension[SUSPENSION_KEYS[i]] = 0;
    }
  }

  for (let i = 0; i < SUSPENSION_KEYS.length; i += 1) {
    damage.punctures[SUSPENSION_KEYS[i]] = false;
  }

  if (damage.detached) {
    damage.detached.frontWing = false;
    damage.detached.rearWing = false;
    damage.detached.sidepodLeft = false;
    damage.detached.sidepodRight = false;
  }
  if (damage.emittedFlags) {
    damage.emittedFlags.frontWing = false;
    damage.emittedFlags.rearWing = false;
    damage.emittedFlags.sidepods = false;
    damage.emittedFlags.frontWingDetached = false;
    damage.emittedFlags.rearWingDetached = false;
    damage.emittedFlags.bodyworkDestruction = false;
  }

  damage.punctureCooldown = 2.0;
  recomputeTotalDamage(damage);

  const extraRepairSeconds =
    heavyParts === 0 ? 0 : heavyParts === 1 ? 5.5 : 7.5;

  return {
    wingRepaired,
    bodyworkRepaired,
    extraRepairSeconds,
  };
}
