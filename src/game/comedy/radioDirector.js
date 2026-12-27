import {
  CORNER_RADIO_SCRIPTS,
  RADIO_SCRIPTS,
  SITUATION_RADIO_SCRIPTS,
  TEAM_RADIO_BONUS,
} from './radioScripts.js';

const BASE_CATEGORY_COOLDOWN_S = 14.0;
const BASE_GLOBAL_COOLDOWN_S = 4.5;
const LINE1_DURATION = 2.8;
const BEAT_GAP = 0.3;
const LINE2_DURATION = 3.0;
const RECENT_KEYS_MAX = 40;

const FREQUENCY_SCALE = Object.freeze({
  quiet: Object.freeze({ category: 1.75, global: 1.65 }),
  normal: Object.freeze({ category: 1.0, global: 1.0 }),
  chatty: Object.freeze({ category: 0.55, global: 0.55 }),
});

const PRIORITY_RANK = {
  normal: 1,
  high: 2,
  critical: 3,
};

const EVENT_PRIORITY = {
  raceFinish: 'critical',
  tyrePuncture: 'critical',
  wingDetached: 'critical',
  unplannedPitPanic: 'critical',
  jumpStart: 'critical',
  pitStopFumble: 'critical',
  mandatoryPitPenalty: 'critical',
  bodyworkDestruction: 'high',
  unplannedPitEntry: 'high',
  latePitCall: 'high',
  frontWingDamage: 'high',
  rearWingDamage: 'high',
  checkeredFlagWait: 'high',
  checkeredFlag: 'high',
  mandatoryPitReminder: 'high',
  pitStopRecord: 'high',
  pitSpeeding: 'high',
  trackLimitsPenalty: 'high',
  finalLap: 'high',
  wallHit: 'high',
  sidepodDamage: 'normal',
  unplannedPitPassBox: 'normal',
  pitBoxConfirmed: 'normal',
  pitStopComplete: 'normal',
  tyreCliff: 'normal',
  tyreOverheat: 'normal',
  trackLimitsWarning: 'normal',
  offTrackExcursion: 'normal',
  carContact: 'normal',
  fastestLap: 'normal',
  positionChange: 'normal',
};

const EVENT_CONTEXT_TAGS = Object.freeze({
  tyreCliff: 'TYRE CRISIS',
  tyreOverheat: 'TYRE TEMP',
  tyrePuncture: 'PUNCTURE!',
  wingDetached: 'WING GONE!',
  bodyworkDestruction: 'CARBON FLYING',
  unplannedPitEntry: 'NO BOX CALL!',
  unplannedPitPanic: 'CREW PANIC!',
  unplannedPitPassBox: 'EMPTY BOX',
  latePitCall: 'LATE BOX!',
  frontWingDamage: 'FRONT WING',
  rearWingDamage: 'REAR WING',
  sidepodDamage: 'SIDEPOD HIT',
  checkeredFlagWait: 'STEWARDS WAIT',
  pitBoxConfirmed: 'BOX CONFIRMED',
  pitSpeeding: 'PIT PENALTY',
  pitStopFumble: 'PIT FUMBLE',
  pitStopRecord: 'PIT RECORD',
  pitStopComplete: 'PIT EXIT',
  mandatoryPitReminder: 'MANDATORY PIT',
  mandatoryPitPenalty: 'NO-PIT PENALTY',
  trackLimitsWarning: 'TRACK LIMITS',
  trackLimitsPenalty: 'FIA PENALTY',
  offTrackExcursion: 'OFF TRACK',
  wallHit: 'WALL HIT',
  carContact: 'CONTACT',
  jumpStart: 'JUMP START',
  overtakeLead: 'P1 LEAD',
  fastestLap: 'FASTEST LAP',
  finalLap: 'FINAL LAP',
  raceFinish: 'CHECKERED FLAG',
  manualComplain: 'TEAM RADIO',
});

const CORNER_TAG_BY_NUMBER = Object.freeze({
  1: 'T1 ABBEY',
  2: 'T2 FARM',
  3: 'T3 VILLAGE',
  4: 'T4 THE LOOP',
  5: 'T5 AINTREE',
  6: 'T6 BROOKLANDS',
  7: 'T7 LUFFIELD',
  8: 'T8 WOODCOTE',
  9: 'T9 COPSE',
  10: 'T10 MAGGOTTS',
  11: 'T11 MAGGOTTS',
  12: 'T12 BECKETTS',
  13: 'T13 BECKETTS',
  14: 'T14 CHAPEL',
  15: 'T15 STOWE',
  16: 'T16 VALE',
  17: 'T17 CLUB',
  18: 'T18 CLUB',
});

const CORNER_NUMBERS_BY_NAME = Object.freeze({
  abbey: [1],
  farm: [2],
  'farm curve': [2],
  village: [3],
  loop: [4],
  'the loop': [4],
  aintree: [5],
  brooklands: [6],
  luffield: [7],
  woodcote: [8],
  copse: [9],
  maggotts: [10, 11],
  becketts: [12, 13],
  chapel: [14],
  stowe: [15],
  vale: [16],
  club: [17, 18],
});

const STRAIGHT_META = Object.freeze({
  hamilton_straight: Object.freeze({ key: 'hamilton_straight', tag: 'HAMILTON STR' }),
  'hamilton straight': Object.freeze({ key: 'hamilton_straight', tag: 'HAMILTON STR' }),
  wellington_straight: Object.freeze({ key: 'wellington_straight', tag: 'WELLINGTON STR' }),
  'wellington straight': Object.freeze({ key: 'wellington_straight', tag: 'WELLINGTON STR' }),
  hangar_straight: Object.freeze({ key: 'hangar_straight', tag: 'HANGAR STR' }),
  'hangar straight': Object.freeze({ key: 'hangar_straight', tag: 'HANGAR STR' }),
});

function normalizeFrequency(freq) {
  const key = typeof freq === 'string' ? freq.toLowerCase().trim() : 'normal';
  return FREQUENCY_SCALE[key] ? key : 'normal';
}

function normalizeLabel(value) {
  if (typeof value !== 'string') return '';
  return value.toLowerCase().trim().replace(/\s+/g, ' ');
}

function resolveSpeakerLabel(role, driverName, driverCode) {
  if (role === 'engineer') return 'RACE ENGINEER';
  if (role === 'stewards') return 'FIA STEWARDS';
  if (driverName) return driverName.toUpperCase();
  if (driverCode) return driverCode.toUpperCase();
  return 'DRIVER';
}

function pushUniqueBucket(buckets, seenKeys, key, pool, contextTag) {
  if (!Array.isArray(pool) || pool.length === 0 || seenKeys.has(key)) return;
  seenKeys.add(key);
  buckets.push({ key, pool, contextTag });
}

function resolveCornerOrStraightBuckets(context) {
  const results = [];
  const rawCornerNum = Number(context.cornerNumber);
  const cornerNameNorm = normalizeLabel(context.cornerName);
  const straightNameNorm = normalizeLabel(context.straightName);

  // Explicit straightName takes precedence if supplied alongside generic cornerName
  if (straightNameNorm && STRAIGHT_META[straightNameNorm]) {
    const meta = STRAIGHT_META[straightNameNorm];
    results.push({
      key: `straight:${meta.key}`,
      pool: CORNER_RADIO_SCRIPTS[meta.key],
      contextTag: meta.tag,
    });
  }

  // Exact cornerNumber (1..18)
  if (Number.isInteger(rawCornerNum) && rawCornerNum >= 1 && rawCornerNum <= 18) {
    results.push({
      key: `corner:${rawCornerNum}`,
      pool: CORNER_RADIO_SCRIPTS[rawCornerNum],
      contextTag: CORNER_TAG_BY_NUMBER[rawCornerNum],
    });
  }

  // Resolve cornerName -> either straight or corner(s)
  if (cornerNameNorm) {
    if (STRAIGHT_META[cornerNameNorm]) {
      const meta = STRAIGHT_META[cornerNameNorm];
      results.push({
        key: `straight:${meta.key}`,
        pool: CORNER_RADIO_SCRIPTS[meta.key],
        contextTag: meta.tag,
      });
    } else if (CORNER_NUMBERS_BY_NAME[cornerNameNorm]) {
      const nums = CORNER_NUMBERS_BY_NAME[cornerNameNorm];
      for (let i = 0; i < nums.length; i += 1) {
        const n = nums[i];
        results.push({
          key: `corner:${n}`,
          pool: CORNER_RADIO_SCRIPTS[n],
          contextTag: CORNER_TAG_BY_NUMBER[n],
        });
      }
    } else {
      // Handle strings like "Turn 9 Copse" or "T12 Becketts"
      const match = cornerNameNorm.match(/(?:turn|t)\s*(\d{1,2})\b/);
      if (match) {
        const parsed = Number(match[1]);
        if (parsed >= 1 && parsed <= 18) {
          results.push({
            key: `corner:${parsed}`,
            pool: CORNER_RADIO_SCRIPTS[parsed],
            contextTag: CORNER_TAG_BY_NUMBER[parsed],
          });
        }
      }
    }
  }

  return results;
}

/**
 * Inspects live telemetry / race context and returns prioritized candidate
 * comedy radio buckets: `[{ key, pool, contextTag }, ...]`.
 */
export function resolveManualRadioContext(context = {}) {
  const ctx = context && typeof context === 'object' ? context : {};
  const buckets = [];
  const seenKeys = new Set();

  const pitPhase = typeof ctx.pitPhase === 'string' ? ctx.pitPhase : 'none';
  const pitRequested = Boolean(ctx.pitRequested);
  const pitStopsCompleted = Number.isFinite(ctx.pitStopsCompleted) ? ctx.pitStopsCompleted : null;
  const lap = Number.isFinite(ctx.lap) ? ctx.lap : null;
  const totalLaps = Number.isFinite(ctx.totalLaps) ? ctx.totalLaps : null;
  const position = Number.isFinite(ctx.position) ? ctx.position : null;
  const totalCars = Number.isFinite(ctx.totalCars) ? ctx.totalCars : null;
  const gridPosition = Number.isFinite(ctx.gridPosition) ? ctx.gridPosition : null;
  const gapToLeader = Number.isFinite(ctx.gapToLeader) ? ctx.gapToLeader : null;
  const gapBehind = Number.isFinite(ctx.gapBehind) ? ctx.gapBehind : null;
  const speedKmh = Number.isFinite(ctx.speedKmh) ? ctx.speedKmh : null;
  const ers = Number.isFinite(ctx.ers) ? ctx.ers : null;
  const ersMode = typeof ctx.ersMode === 'string' ? ctx.ersMode.toLowerCase() : '';
  const tyreLife = Number.isFinite(ctx.tyreLife) ? ctx.tyreLife : null;
  const tyreTemp = Number.isFinite(ctx.tyreTemp) ? ctx.tyreTemp : null;
  const penaltySeconds = Number.isFinite(ctx.penaltySeconds) ? ctx.penaltySeconds : 0;
  const teamId = typeof ctx.teamId === 'string' ? ctx.teamId.toLowerCase().trim() : '';

  // 1. Active Pit Lane / Pit Box status
  if (pitPhase === 'servicing') {
    pushUniqueBucket(buckets, seenKeys, 'sit:pit_servicing', SITUATION_RADIO_SCRIPTS.pit_servicing, 'PIT BOX');
  } else if (pitPhase === 'pit_lane_in' || pitPhase === 'entering_box') {
    pushUniqueBucket(buckets, seenKeys, 'sit:pit_lane_in', SITUATION_RADIO_SCRIPTS.pit_lane_in, 'PIT LANE');
  } else if (pitPhase === 'pit_lane_out' || pitPhase === 'releasing') {
    pushUniqueBucket(buckets, seenKeys, 'sit:pit_lane_out', SITUATION_RADIO_SCRIPTS.pit_lane_out, 'PIT EXIT');
  }

  // 2. Urgent Mandatory Pit Reminder
  if (
    pitPhase === 'none' &&
    !pitRequested &&
    pitStopsCompleted === 0 &&
    totalLaps !== null &&
    totalLaps > 1 &&
    lap !== null &&
    lap >= totalLaps - 1
  ) {
    pushUniqueBucket(
      buckets,
      seenKeys,
      'sit:mandatory_pit_urgent',
      SITUATION_RADIO_SCRIPTS.mandatory_pit_urgent,
      'MANDATORY PIT',
    );
  }

  // 3. Pit Requested Call
  if (pitPhase === 'none' && pitRequested) {
    pushUniqueBucket(buckets, seenKeys, 'sit:pit_requested', SITUATION_RADIO_SCRIPTS.pit_requested, 'BOX THIS LAP');
  }

  // 4. High-priority Damage & Aero Wake Contexts (Step 9)
  const dmg = ctx.damage && typeof ctx.damage === 'object' ? ctx.damage : null;
  const hasPuncture = Boolean(
    dmg?.hasPuncture ||
      (dmg?.punctures && Object.values(dmg.punctures).some(Boolean)),
  );
  const frontWingDmg = Number.isFinite(dmg?.frontWing) ? dmg.frontWing : 0;
  const rearWingDmg = Number.isFinite(dmg?.rearWing) ? dmg.rearWing : 0;
  const aeroState = typeof ctx.aeroState === 'string' ? ctx.aeroState.toLowerCase() : '';

  if (hasPuncture) {
    pushUniqueBucket(buckets, seenKeys, 'event:tyrePuncture', RADIO_SCRIPTS.tyrePuncture, 'PUNCTURE!');
    pushUniqueBucket(buckets, seenKeys, 'sit:damage_crisis', SITUATION_RADIO_SCRIPTS.damage_crisis, 'PUNCTURE!');
  } else if (frontWingDmg >= 35 || rearWingDmg >= 35) {
    pushUniqueBucket(buckets, seenKeys, 'sit:damage_crisis', SITUATION_RADIO_SCRIPTS.damage_crisis, 'WING DAMAGE');
    if (frontWingDmg >= 35) {
      pushUniqueBucket(buckets, seenKeys, 'event:frontWingDamage', RADIO_SCRIPTS.frontWingDamage, 'WING DAMAGE');
    } else {
      pushUniqueBucket(buckets, seenKeys, 'event:rearWingDamage', RADIO_SCRIPTS.rearWingDamage, 'WING DAMAGE');
    }
  }

  if (aeroState === 'slipstream') {
    pushUniqueBucket(buckets, seenKeys, 'sit:slipstream_tow', SITUATION_RADIO_SCRIPTS.slipstream_tow, 'SLIPSTREAM');
  } else if (aeroState === 'dirty') {
    pushUniqueBucket(buckets, seenKeys, 'sit:dirty_air_wake', SITUATION_RADIO_SCRIPTS.dirty_air_wake, 'DIRTY AIR');
  }

  // 4b. Stationary Quirk (stopped on track outside pit servicing)
  if (pitPhase !== 'servicing' && speedKmh !== null && speedKmh < 8) {
    pushUniqueBucket(buckets, seenKeys, 'sit:stationary_quirk', SITUATION_RADIO_SCRIPTS.stationary_quirk, 'STOPPED');
  }

  // 5. Exact Silverstone Corner / Straight Lore
  const locBuckets = resolveCornerOrStraightBuckets(ctx);
  for (let i = 0; i < locBuckets.length; i += 1) {
    const b = locBuckets[i];
    pushUniqueBucket(buckets, seenKeys, b.key, b.pool, b.contextTag);
  }

  // 6. Final Lap Push
  if (totalLaps !== null && totalLaps > 0 && lap !== null && lap >= totalLaps) {
    pushUniqueBucket(buckets, seenKeys, 'sit:final_lap_push', SITUATION_RADIO_SCRIPTS.final_lap_push, 'FINAL LAP');
  }

  // 7. Telemetry Crises (Tyres / ERS / Penalties)
  if (tyreLife !== null && tyreLife <= 0.30) {
    pushUniqueBucket(buckets, seenKeys, 'sit:tyres_dead', SITUATION_RADIO_SCRIPTS.tyres_dead, 'TYRE CRISIS');
  }
  if (tyreTemp !== null && tyreTemp < 72) {
    pushUniqueBucket(buckets, seenKeys, 'sit:tyres_cold', SITUATION_RADIO_SCRIPTS.tyres_cold, 'COLD TYRES');
  }
  if (ers !== null && ers <= 0.12) {
    pushUniqueBucket(buckets, seenKeys, 'sit:ers_empty', SITUATION_RADIO_SCRIPTS.ers_empty, 'ERS EMPTY');
  } else if (ersMode === 'deploy' || ersMode === 'hotlap' || ersMode === 'overtake') {
    pushUniqueBucket(buckets, seenKeys, 'sit:ers_deploying', SITUATION_RADIO_SCRIPTS.ers_deploying, 'ERS DEPLOY');
  }
  if (penaltySeconds >= 5) {
    pushUniqueBucket(buckets, seenKeys, 'sit:heavy_penalties', SITUATION_RADIO_SCRIPTS.heavy_penalties, 'STEWARDS');
  }

  // 8. Live Race Position Situation
  if (position === 1) {
    if (gapBehind !== null && gapBehind <= 3.0) {
      pushUniqueBucket(buckets, seenKeys, 'sit:leading_pressure', SITUATION_RADIO_SCRIPTS.leading_pressure, 'P1 PRESSURE');
    } else {
      pushUniqueBucket(buckets, seenKeys, 'sit:leading_clear', SITUATION_RADIO_SCRIPTS.leading_clear, 'LEADING P1');
    }
  } else if (position === 2 && (gapToLeader === null || gapToLeader <= 4.0)) {
    pushUniqueBucket(buckets, seenKeys, 'sit:chasing_leader', SITUATION_RADIO_SCRIPTS.chasing_leader, 'CHASING P1');
  } else if (position !== null && position >= 2 && position <= 4) {
    pushUniqueBucket(buckets, seenKeys, 'sit:podium_battle', SITUATION_RADIO_SCRIPTS.podium_battle, 'PODIUM FIGHT');
  }

  if (gridPosition !== null && position !== null && gridPosition - position >= 4) {
    pushUniqueBucket(buckets, seenKeys, 'sit:recovery_charge', SITUATION_RADIO_SCRIPTS.recovery_charge, 'RECOVERY');
  }

  if (position !== null && totalCars !== null && totalCars >= 10 && position >= Math.max(5, totalCars - 4)) {
    pushUniqueBucket(buckets, seenKeys, 'sit:backmarker', SITUATION_RADIO_SCRIPTS.backmarker, 'BACKMARKER');
  } else if (position !== null && position >= 5) {
    pushUniqueBucket(buckets, seenKeys, 'sit:midfield_train', SITUATION_RADIO_SCRIPTS.midfield_train, 'MIDFIELD TRAIN');
  }

  // 9. Team Lore Bonus
  if (teamId && TEAM_RADIO_BONUS[teamId]) {
    pushUniqueBucket(buckets, seenKeys, `team:${teamId}`, TEAM_RADIO_BONUS[teamId], 'TEAM LORE');
  }

  // 10. Cockpit Absurdity & Classic Fallback Pool
  pushUniqueBucket(
    buckets,
    seenKeys,
    'sit:cockpit_absurdity',
    SITUATION_RADIO_SCRIPTS.cockpit_absurdity,
    'PIT WALL',
  );
  pushUniqueBucket(
    buckets,
    seenKeys,
    'event:manualComplain',
    RADIO_SCRIPTS.manualComplain,
    'TEAM RADIO',
  );

  return buckets;
}

export function createRadioDirector({
  teamId = 'ferrari',
  driverName = 'Charles Le-Check',
  driverCode = 'LEC',
  frequency = 'normal',
} = {}) {
  let driverInfo = { teamId, driverName, driverCode };
  let currentFrequency = normalizeFrequency(frequency);
  let nextId = 1;
  let globalCooldown = 0;
  let clock = 0;
  const categoryCooldowns = new Map();
  const categoryCursors = new Map();
  const recentScriptKeys = [];
  const history = [];

  // Active 2-beat sequence state
  let activeSeq = null; // { priority, category, contextTag, beats, beatIdx, beatElapsed, inGap, gapElapsed }

  function recordRecentKey(scriptKey) {
    if (!scriptKey) return;
    const existingIdx = recentScriptKeys.indexOf(scriptKey);
    if (existingIdx !== -1) {
      recentScriptKeys.splice(existingIdx, 1);
    }
    recentScriptKeys.push(scriptKey);
    if (recentScriptKeys.length > RECENT_KEYS_MAX) {
      recentScriptKeys.splice(0, recentScriptKeys.length - RECENT_KEYS_MAX);
    }
  }

  function getCooldowns() {
    const scale = FREQUENCY_SCALE[currentFrequency] || FREQUENCY_SCALE.normal;
    return {
      categoryCooldownS: BASE_CATEGORY_COOLDOWN_S * scale.category,
      globalCooldownS: BASE_GLOBAL_COOLDOWN_S * scale.global,
    };
  }

  function pickScript(category) {
    const basePool = RADIO_SCRIPTS[category] || [];
    const teamPool =
      category === 'manualComplain' || category === 'pitBoxConfirmed'
        ? TEAM_RADIO_BONUS[driverInfo.teamId] || []
        : [];
    const entries = [];
    for (let i = 0; i < teamPool.length; i += 1) {
      entries.push({ key: `team:${driverInfo.teamId}#${i}`, script: teamPool[i] });
    }
    for (let i = 0; i < basePool.length; i += 1) {
      entries.push({ key: `event:${category}#${i}`, script: basePool[i] });
    }
    if (entries.length === 0) return null;

    const startCursor = categoryCursors.get(category) || 0;
    for (let offset = 0; offset < entries.length; offset += 1) {
      const idx = (startCursor + offset) % entries.length;
      const entry = entries[idx];
      if (!recentScriptKeys.includes(entry.key)) {
        categoryCursors.set(category, (idx + 1) % entries.length);
        recordRecentKey(entry.key);
        return entry.script;
      }
    }

    const fallbackIdx = startCursor % entries.length;
    categoryCursors.set(category, (fallbackIdx + 1) % entries.length);
    recordRecentKey(entries[fallbackIdx].key);
    return entries[fallbackIdx].script;
  }

  function pickContextualManualScript(context) {
    const buckets = resolveManualRadioContext({
      teamId: driverInfo.teamId,
      ...(context && typeof context === 'object' ? context : {}),
    });
    if (buckets.length === 0) return null;

    // Pass 1: pick first prioritized bucket that has an entry not in recentScriptKeys
    for (let b = 0; b < buckets.length; b += 1) {
      const bucket = buckets[b];
      const pool = bucket.pool;
      const startCursor = categoryCursors.get(bucket.key) || 0;
      for (let offset = 0; offset < pool.length; offset += 1) {
        const idx = (startCursor + offset) % pool.length;
        const scriptKey = `${bucket.key}#${idx}`;
        if (!recentScriptKeys.includes(scriptKey)) {
          categoryCursors.set(bucket.key, (idx + 1) % pool.length);
          recordRecentKey(scriptKey);
          return {
            script: pool[idx],
            contextTag: bucket.contextTag,
            bucketKey: bucket.key,
          };
        }
      }
    }

    // Pass 2: everything in all candidate buckets was seen recently; pick least-recently used
    let best = null;
    let bestAge = Infinity; // lower index in recentScriptKeys = older
    for (let b = 0; b < buckets.length; b += 1) {
      const bucket = buckets[b];
      const pool = bucket.pool;
      for (let idx = 0; idx < pool.length; idx += 1) {
        const scriptKey = `${bucket.key}#${idx}`;
        const pos = recentScriptKeys.indexOf(scriptKey);
        if (pos === -1 || pos < bestAge) {
          bestAge = pos;
          best = {
            script: pool[idx],
            contextTag: bucket.contextTag,
            bucketKey: bucket.key,
            poolLength: pool.length,
            scriptKey,
            idx,
          };
        }
      }
    }

    if (!best) return null;
    categoryCursors.set(best.bucketKey, (best.idx + 1) % Math.max(1, best.poolLength));
    recordRecentKey(best.scriptKey);
    return {
      script: best.script,
      contextTag: best.contextTag,
      bucketKey: best.bucketKey,
    };
  }

  function resolveEventContextTag(category, context) {
    if (category === 'offTrackExcursion' || category === 'wallHit') {
      const loc = resolveCornerOrStraightBuckets(context || {});
      if (loc.length > 0) return loc[0].contextTag;
    }
    return EVENT_CONTEXT_TAGS[category] || 'TEAM RADIO';
  }

  function startSequence(category, priority, lines, raceTime, contextTag = 'TEAM RADIO') {
    const { categoryCooldownS, globalCooldownS } = getCooldowns();
    const beats = lines.map((line, idx) => ({
      id: nextId++,
      speaker: resolveSpeakerLabel(line.role, driverInfo.driverName, driverInfo.driverCode),
      role: line.role,
      teamId: driverInfo.teamId,
      text: line.text,
      mood: line.mood || 'DEADPAN',
      expression: line.expression || 'focus',
      sweat: Number.isFinite(line.sweat) ? line.sweat : 0,
      cueType: line.cueType || 'radio',
      contextTag,
      duration: idx === 0 ? LINE1_DURATION : LINE2_DURATION,
      category,
      raceTime,
    }));

    activeSeq = {
      priority,
      category,
      contextTag,
      beats,
      beatIdx: 0,
      beatElapsed: 0,
      inGap: false,
      gapElapsed: 0,
    };

    const first = beats[0];
    history.push({ ...first });
    if (history.length > 24) history.shift();
    globalCooldown = globalCooldownS;
    categoryCooldowns.set(category, clock + categoryCooldownS);
    return getActiveTransmission();
  }

  function canStart(category, priority, bypassCooldowns = false) {
    if (bypassCooldowns) return true;
    const catUntil = categoryCooldowns.get(category) || 0;
    if (clock < catUntil) return false;
    if (priority !== 'critical' && globalCooldown > 0) return false;
    if (activeSeq) {
      return PRIORITY_RANK[priority] > PRIORITY_RANK[activeSeq.priority];
    }
    return true;
  }

  function ingestEvents(events, context = {}, raceTime = clock) {
    if (!Array.isArray(events) || events.length === 0) return null;
    if (Number.isFinite(raceTime)) clock = Math.max(clock, raceTime);

    let triggered = null;
    for (let i = 0; i < events.length; i += 1) {
      const ev = events[i];
      if (!ev?.type) continue;

      let category = ev.type;
      if (ev.type === 'checkeredFlag') {
        category = 'checkeredFlagWait';
      } else if (ev.type === 'positionChange') {
        const to = ev.to ?? ev.payload?.to;
        if (to === 1) category = 'overtakeLead';
        else continue;
      }
      if (ev.type === 'pitStopComplete' && ev.isPlayer === false) continue;
      if (ev.type === 'fastestLap' && ev.isPlayer === false && ev.payload?.isPlayer === false) continue;

      if (!RADIO_SCRIPTS[category]) continue;
      const priority = EVENT_PRIORITY[ev.type] || 'normal';
      if (!canStart(category, priority, false)) continue;

      const script = pickScript(category);
      if (script) {
        const eventCtx = {
          ...(context && typeof context === 'object' ? context : {}),
          ...(ev.payload && typeof ev.payload === 'object' ? ev.payload : {}),
        };
        const contextTag = resolveEventContextTag(category, eventCtx);
        triggered = startSequence(category, priority, script, clock, contextTag);
        if (priority === 'critical') break;
      }
    }
    return triggered;
  }

  function triggerManualRadio(context = {}, raceTime = clock) {
    if (Number.isFinite(raceTime)) clock = Math.max(clock, raceTime);
    const chosen = pickContextualManualScript(context);
    if (!chosen || !chosen.script) return null;
    // Manual Q bypasses global & category cooldowns for instant comic relief!
    return startSequence('manualComplain', 'high', chosen.script, clock, chosen.contextTag);
  }

  function step(dt = 1 / 60) {
    const stepDt = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.25) : 0;
    clock += stepDt;
    globalCooldown = Math.max(0, globalCooldown - stepDt);

    if (!activeSeq) return null;

    if (activeSeq.inGap) {
      activeSeq.gapElapsed += stepDt;
      if (activeSeq.gapElapsed >= BEAT_GAP) {
        activeSeq.inGap = false;
        activeSeq.beatIdx += 1;
        activeSeq.beatElapsed = 0;
        const beat = activeSeq.beats[activeSeq.beatIdx];
        if (beat) {
          history.push({ ...beat });
          if (history.length > 24) history.shift();
        }
      }
      return getActiveTransmission();
    }

    const currentBeat = activeSeq.beats[activeSeq.beatIdx];
    if (!currentBeat) {
      activeSeq = null;
      return null;
    }

    activeSeq.beatElapsed += stepDt;
    if (activeSeq.beatElapsed >= currentBeat.duration) {
      if (activeSeq.beatIdx + 1 < activeSeq.beats.length) {
        activeSeq.inGap = true;
        activeSeq.gapElapsed = 0;
      } else {
        activeSeq = null;
      }
    }

    return getActiveTransmission();
  }

  function getActiveTransmission() {
    if (!activeSeq || activeSeq.inGap) return null;
    const beat = activeSeq.beats[activeSeq.beatIdx];
    if (!beat) return null;
    return {
      id: beat.id,
      speaker: beat.speaker,
      role: beat.role,
      teamId: beat.teamId,
      text: beat.text,
      mood: beat.mood,
      expression: beat.expression || 'focus',
      sweat: Number.isFinite(beat.sweat) ? beat.sweat : 0,
      cueType: beat.cueType,
      contextTag: beat.contextTag || 'TEAM RADIO',
      elapsed: activeSeq.beatElapsed,
      duration: beat.duration,
      progress: Math.max(0, Math.min(1, activeSeq.beatElapsed / Math.max(0.01, beat.duration))),
    };
  }

  function getHistory() {
    return history.slice();
  }

  function setDriver({ teamId: nextTeam, driverName: nextName, driverCode: nextCode } = {}) {
    driverInfo = {
      teamId: nextTeam ?? driverInfo.teamId,
      driverName: nextName ?? driverInfo.driverName,
      driverCode: nextCode ?? driverInfo.driverCode,
    };
  }

  function setFrequency(freq) {
    currentFrequency = normalizeFrequency(freq);
    return currentFrequency;
  }

  function reset() {
    activeSeq = null;
    globalCooldown = 0;
    clock = 0;
    categoryCooldowns.clear();
    recentScriptKeys.length = 0;
  }

  return {
    ingestEvents,
    triggerManualRadio,
    step,
    getActiveTransmission,
    getHistory,
    setDriver,
    setFrequency,
    reset,
  };
}
