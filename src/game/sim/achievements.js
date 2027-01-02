// Pure Node-safe F1 comedy achievements & driver badge registry (Step 26).

export const ACHIEVEMENTS_STORAGE_KEY = 'boxbox_achievements_v1';

export const ACHIEVEMENT_CATEGORIES = Object.freeze([
  'all',
  'pace',
  'pitwall',
  'chaos',
  'mastery',
]);

export const ACHIEVEMENTS = Object.freeze([
  Object.freeze({
    id: 'simply-lovely',
    category: 'pace',
    icon: '🏆',
    title: 'Simply Lovely',
    subtitle: 'Win any Grand Prix (P1).',
    hint: 'Take the checkered flag in P1 in any non-Time-Trial race.',
  }),
  Object.freeze({
    id: 'lights-out-legend',
    category: 'pace',
    icon: '🚀',
    title: 'Lights Out Legend',
    subtitle: 'Gain 5+ positions before Lap 1 ends.',
    hint: 'Nail the launch and carve past 5+ cars on the opening lap.',
  }),
  Object.freeze({
    id: 'pole-to-flag',
    category: 'pace',
    icon: '👑',
    title: 'Grand Chelem Vibes',
    subtitle: 'Start P1 and win with Fastest Lap.',
    hint: 'Start from Pole Position (P1), win the race, and hold Fastest Lap.',
  }),
  Object.freeze({
    id: 'ghost-buster',
    category: 'pace',
    icon: '👻',
    title: 'Ghost Buster',
    subtitle: 'Beat your own PB Ghost in Time Trial.',
    hint: 'Set a new Personal Best lap against your saved ghost in Time Trial.',
  }),
  Object.freeze({
    id: 'rival-crusher',
    category: 'pace',
    icon: '⚔️',
    title: 'Rival Crusher',
    subtitle: 'Beat a Rival Challenge link lap time.',
    hint: 'Open a Rival Challenge link and post a faster lap time.',
  }),
  Object.freeze({
    id: 'sub-2s-royalty',
    category: 'pitwall',
    icon: '⚡',
    title: 'Sub-2s Pit Royalty',
    subtitle: 'Complete a pit stop under 2.00s.',
    hint: 'Hit perfect wheel-gun timings in the pit box to go sub-2.00s.',
  }),
  Object.freeze({
    id: 'plan-g-survivor',
    category: 'pitwall',
    icon: '🔧',
    title: 'Plan G Survivor',
    subtitle: 'Finish a race after 2+ wheel-gun fumbles.',
    hint: 'Survive at least two pit-box wheel-gun fumbles and still cross the line.',
  }),
  Object.freeze({
    id: 'unplanned-chaos',
    category: 'pitwall',
    icon: '🚨',
    title: 'We Forgot the Tyres!',
    subtitle: 'Complete an unplanned panic pit stop.',
    hint: 'Dive into the pits without boxing ahead of time so the crew scrambles.',
  }),
  Object.freeze({
    id: 'no-pit-rebel',
    category: 'pitwall',
    icon: '🏴',
    title: 'Rules Are Optional',
    subtitle: 'Trigger the +30s missed mandatory pit penalty.',
    hint: 'Finish a Grand Prix without ever completing the mandatory pit stop.',
  }),
  Object.freeze({
    id: 'wingless-wonder',
    category: 'chaos',
    icon: '🪽',
    title: 'Wingless Wonder',
    subtitle: 'Complete a lap in Realistic Sim with a detached front wing.',
    hint: 'In Realistic Sim mode, lose your front wing and still complete a lap.',
  }),
  Object.freeze({
    id: 'lawn-care-ceo',
    category: 'chaos',
    icon: '🌿',
    title: 'Chief Groundsman',
    subtitle: 'Rack up 10+ lifetime off-track excursions.',
    hint: 'Explore the grass and gravel traps 10 times across your career.',
  }),
  Object.freeze({
    id: 'stewards-vip',
    category: 'chaos',
    icon: '📋',
    title: "Stewards' Frequent Flyer",
    subtitle: 'Collect 3+ track limits warnings in one race.',
    hint: 'Push past the white lines enough to earn 3+ track limits strikes.',
  }),
  Object.freeze({
    id: 'radio-menace',
    category: 'chaos',
    icon: '📻',
    title: 'Engineer Needs Tea',
    subtitle: 'Trigger 8+ radio comms in a single race.',
    hint: 'Keep your Race Engineer busy with 8+ radio calls in one race.',
  }),
  Object.freeze({
    id: 'barrier-tester',
    category: 'chaos',
    icon: '💥',
    title: 'Tecpro Quality Control',
    subtitle: 'Hit track walls 5+ times in one race and still finish.',
    hint: 'Inspect the barriers 5+ times in a single race and still reach the flag.',
  }),
  Object.freeze({
    id: 'realistic-podium',
    category: 'mastery',
    icon: '🎯',
    title: 'Sim Racer Certified',
    subtitle: 'Score a Podium (P1–P3) in Realistic Sim mode.',
    hint: 'Switch handling to Realistic Sim and finish P1, P2, or P3.',
  }),
  Object.freeze({
    id: 'multiplayer-pioneer',
    category: 'mastery',
    icon: '🌐',
    title: 'Grid Connected',
    subtitle: 'Complete a live Multiplayer race.',
    hint: 'Join or host a live Multiplayer lobby and finish the race.',
  }),
  Object.freeze({
    id: 'rain-master',
    category: 'mastery',
    icon: '🌧️',
    title: 'British Summer Specialist',
    subtitle: 'Win a race in Wet or Dynamic Rain.',
    hint: 'Take P1 when weather is set to Wet or Dynamic Rain.',
  }),
  Object.freeze({
    id: 'temple-of-speed',
    category: 'mastery',
    icon: '🇮🇹',
    title: 'Temple of Speed',
    subtitle: 'Exceed 340 km/h at Monza.',
    hint: 'Deploy ERS and active aero down the Monza straights past 340 km/h.',
  }),
]);

const ACHIEVEMENT_BY_ID = new Map(ACHIEVEMENTS.map((a) => [a.id, a]));

const DEFAULT_COUNTERS = Object.freeze({
  totalRaces: 0,
  totalWins: 0,
  totalOffTrack: 0,
  totalRadioCalls: 0,
  totalPitStops: 0,
  totalGhostBeats: 0,
});

function createDefaultState() {
  return {
    version: 1,
    unlocked: {},
    counters: { ...DEFAULT_COUNTERS },
    equippedBadgeId: null,
  };
}

function getSafeStorage() {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
    if (typeof globalThis !== 'undefined' && globalThis.localStorage) {
      return globalThis.localStorage;
    }
  } catch {
    // Ignore storage access errors in restricted/headless contexts
  }
  return null;
}

function toNonNegInt(value, fallback = 0) {
  return Number.isFinite(value) && value >= 0 ? Math.floor(value) : fallback;
}

function normalizeState(raw) {
  const base = createDefaultState();
  if (!raw || typeof raw !== 'object') return base;

  const unlocked = {};
  if (raw.unlocked && typeof raw.unlocked === 'object') {
    for (const [id, entry] of Object.entries(raw.unlocked)) {
      if (!ACHIEVEMENT_BY_ID.has(id) || !entry) continue;
      if (typeof entry === 'object') {
        unlocked[id] = {
          unlockedAt:
            typeof entry.unlockedAt === 'string' && entry.unlockedAt
              ? entry.unlockedAt
              : new Date().toISOString(),
        };
      } else if (entry === true) {
        unlocked[id] = { unlockedAt: new Date().toISOString() };
      }
    }
  }

  const rawCounters =
    raw.counters && typeof raw.counters === 'object' ? raw.counters : {};
  const counters = {
    totalRaces: toNonNegInt(rawCounters.totalRaces, 0),
    totalWins: toNonNegInt(rawCounters.totalWins, 0),
    totalOffTrack: toNonNegInt(rawCounters.totalOffTrack, 0),
    totalRadioCalls: toNonNegInt(rawCounters.totalRadioCalls, 0),
    totalPitStops: toNonNegInt(rawCounters.totalPitStops, 0),
    totalGhostBeats: toNonNegInt(rawCounters.totalGhostBeats, 0),
  };

  const candidateBadge =
    typeof raw.equippedBadgeId === 'string' ? raw.equippedBadgeId : null;
  const equippedBadgeId =
    candidateBadge && ACHIEVEMENT_BY_ID.has(candidateBadge) && unlocked[candidateBadge]
      ? candidateBadge
      : null;

  return {
    version: 1,
    unlocked,
    counters,
    equippedBadgeId,
  };
}

export function getAchievementById(id) {
  if (typeof id !== 'string') return null;
  return ACHIEVEMENT_BY_ID.get(id) ?? null;
}

export function loadAchievementState() {
  const storage = getSafeStorage();
  if (!storage) return createDefaultState();
  try {
    const raw = storage.getItem(ACHIEVEMENTS_STORAGE_KEY);
    if (!raw) return createDefaultState();
    return normalizeState(JSON.parse(raw));
  } catch {
    return createDefaultState();
  }
}

export function saveAchievementState(state) {
  const normalized = normalizeState(state);
  const storage = getSafeStorage();
  if (storage) {
    try {
      storage.setItem(ACHIEVEMENTS_STORAGE_KEY, JSON.stringify(normalized));
    } catch {
      // Ignore quota/storage errors
    }
  }
  return normalized;
}

export function resetAchievements() {
  const storage = getSafeStorage();
  if (storage) {
    try {
      storage.removeItem(ACHIEVEMENTS_STORAGE_KEY);
    } catch {
      // Ignore errors
    }
  }
  return createDefaultState();
}

export function equipDriverBadge(id, state = null) {
  const current = normalizeState(state ?? loadAchievementState());
  if (id === null || id === '') {
    const next = { ...current, equippedBadgeId: null };
    return saveAchievementState(next);
  }
  if (typeof id !== 'string' || !ACHIEVEMENT_BY_ID.has(id) || !current.unlocked[id]) {
    return current;
  }
  const next = { ...current, equippedBadgeId: id };
  return saveAchievementState(next);
}

export function getEquippedBadge(state = null) {
  const current = normalizeState(state ?? loadAchievementState());
  const id = current.equippedBadgeId;
  if (!id || !current.unlocked[id]) return null;
  const ach = ACHIEVEMENT_BY_ID.get(id);
  if (!ach) return null;
  return {
    id: ach.id,
    icon: ach.icon,
    title: ach.title,
  };
}

export function evaluateRaceAchievements({
  snapshot = null,
  events = [],
  raceMode = 'race',
  trackId = 'silverstone',
  weatherMode = 'dry',
  rivalBeaten = false,
  ghostBeaten = false,
  isRaceFinish = false,
  radioCount = 0,
  state = null,
} = {}) {
  const shouldAutoPersist = state === null || state === undefined;
  const current = normalizeState(shouldAutoPersist ? loadAchievementState() : state);

  const next = {
    version: 1,
    unlocked: { ...current.unlocked },
    counters: { ...current.counters },
    equippedBadgeId: current.equippedBadgeId,
  };

  const newlyUnlocked = [];
  let countersChanged = false;

  function unlock(id) {
    const ach = ACHIEVEMENT_BY_ID.get(id);
    if (!ach || next.unlocked[id]) return false;
    const unlockedAt = new Date().toISOString();
    next.unlocked[id] = { unlockedAt };
    newlyUnlocked.push({ ...ach, unlockedAt });
    return true;
  }

  const allEvents =
    Array.isArray(events) && events.length > 0
      ? events
      : Array.isArray(snapshot?.events)
        ? snapshot.events
        : [];

  const standings = Array.isArray(snapshot?.standings) ? snapshot.standings : [];
  const playerRow = standings.find((r) => r?.isPlayer) ?? null;

  const position = Number.isFinite(snapshot?.playerPosition)
    ? snapshot.playerPosition
    : Number.isFinite(playerRow?.position)
      ? playerRow.position
      : null;

  const gridPosition = Number.isFinite(snapshot?.gridPosition)
    ? snapshot.gridPosition
    : Number.isFinite(playerRow?.gridPosition)
      ? playerRow.gridPosition
      : null;

  const lap = Number.isFinite(snapshot?.lap) ? snapshot.lap : 1;

  const speedKmh = Number.isFinite(snapshot?.speedKmh)
    ? snapshot.speedKmh
    : Number.isFinite(snapshot?.speed)
      ? Math.abs(snapshot.speed) * 3.6
      : 0;

  const physicsMode =
    snapshot?.physicsMode === 'realistic' ? 'realistic' : 'arcade';
  const resolvedTrackId = String(
    trackId || snapshot?.trackId || 'silverstone',
  ).toLowerCase();
  const resolvedRaceMode = String(
    raceMode || snapshot?.mode || 'race',
  ).toLowerCase();
  const resolvedWeatherMode = String(
    weatherMode || snapshot?.weatherMode || 'dry',
  ).toLowerCase();
  const isTimeTrial = resolvedRaceMode === 'timetrial';

  const playerStats =
    snapshot?.playerStats && typeof snapshot.playerStats === 'object'
      ? snapshot.playerStats
      : {};

  const effectiveRadioCount = Math.max(
    Number.isFinite(radioCount) ? radioCount : 0,
    Number.isFinite(playerStats.radioCount) ? playerStats.radioCount : 0,
  );
  const strikes = Number.isFinite(snapshot?.trackLimits?.strikes)
    ? snapshot.trackLimits.strikes
    : 0;
  const wallHits = Number.isFinite(playerStats.wallHitCount)
    ? playerStats.wallHitCount
    : 0;
  const pitFumbles = Number.isFinite(playerStats.pitFumbles)
    ? playerStats.pitFumbles
    : 0;
  const offTrackInRace = Number.isFinite(playerStats.offTrackCount)
    ? playerStats.offTrackCount
    : 0;
  const pitStopsCompleted = Number.isFinite(snapshot?.pitStopsCompleted)
    ? snapshot.pitStopsCompleted
    : Number.isFinite(snapshot?.pitState?.pitStopsCompleted)
      ? snapshot.pitState.pitStopsCompleted
      : 0;

  const isPlayerEvent = (e) => e && typeof e === 'object' && e.isPlayer !== false;

  const offTrackEventCount = allEvents.filter(
    (e) => isPlayerEvent(e) && e.type === 'offTrackExcursion',
  ).length;
  const pitCompleteEventCount = allEvents.filter(
    (e) => isPlayerEvent(e) && e.type === 'pitStopComplete',
  ).length;

  // Update lifetime counters
  if (offTrackEventCount > 0) {
    next.counters.totalOffTrack += offTrackEventCount;
    countersChanged = true;
  } else if (isRaceFinish && offTrackInRace > 0) {
    next.counters.totalOffTrack += offTrackInRace;
    countersChanged = true;
  }

  if (pitCompleteEventCount > 0) {
    next.counters.totalPitStops += pitCompleteEventCount;
    countersChanged = true;
  } else if (isRaceFinish && pitStopsCompleted > 0) {
    next.counters.totalPitStops += pitStopsCompleted;
    countersChanged = true;
  }

  if (ghostBeaten) {
    next.counters.totalGhostBeats += 1;
    countersChanged = true;
  }

  if (isRaceFinish) {
    next.counters.totalRaces += 1;
    if (!isTimeTrial && position === 1) {
      next.counters.totalWins += 1;
    }
    if (effectiveRadioCount > 0) {
      next.counters.totalRadioCalls += effectiveRadioCount;
    }
    countersChanged = true;
  }

  // --- Mid-race & always-active checks ---

  // 2. lights-out-legend: Gain 5+ positions before Lap 1 ends
  const lap1CompletedEvent = allEvents.some(
    (e) =>
      isPlayerEvent(e) &&
      e.type === 'lapComplete' &&
      (e.lap === 1 || e.completedLap === 1),
  );
  if (
    !isTimeTrial &&
    gridPosition !== null &&
    position !== null &&
    gridPosition - position >= 5 &&
    (lap === 1 || lap1CompletedEvent)
  ) {
    unlock('lights-out-legend');
  }

  // 4. ghost-buster: Beat your own PB Ghost in Time Trial
  if (ghostBeaten) {
    unlock('ghost-buster');
  }

  // 5. rival-crusher: Beat a Rival Challenge link lap time
  if (rivalBeaten) {
    unlock('rival-crusher');
  }

  // 6. sub-2s-royalty: Complete a pit stop under 2.00s
  const hasSub2PitEvent = allEvents.some(
    (e) =>
      isPlayerEvent(e) &&
      (e.type === 'pitStopRecord' || e.type === 'pitStopComplete') &&
      Number.isFinite(e.duration) &&
      e.duration > 0 &&
      e.duration < 2.0,
  );
  const fastestPitStat = Number.isFinite(playerStats.fastestPitStop)
    ? playerStats.fastestPitStop
    : Number.isFinite(snapshot?.pitState?.lastStopTime)
      ? snapshot.pitState.lastStopTime
      : null;
  if (
    hasSub2PitEvent ||
    (fastestPitStat !== null && fastestPitStat > 0 && fastestPitStat < 2.0)
  ) {
    unlock('sub-2s-royalty');
  }

  // 8. unplanned-chaos: Complete an unplanned panic pit stop
  if (allEvents.some((e) => isPlayerEvent(e) && e.type === 'unplannedPitPanic')) {
    unlock('unplanned-chaos');
  }

  // 9. no-pit-rebel: Trigger the +30s missed mandatory pit penalty
  const missedMandatoryPit = Boolean(
    snapshot?.missedMandatoryPit ||
      playerRow?.missedMandatoryPit ||
      allEvents.some((e) => isPlayerEvent(e) && e.type === 'mandatoryPitPenalty'),
  );
  if (missedMandatoryPit) {
    unlock('no-pit-rebel');
  }

  // 10. wingless-wonder: Complete a lap in Realistic Sim with a detached front wing
  const frontWingDetached = Boolean(
    snapshot?.damage?.detached?.frontWing ||
      snapshot?.damage?.frontWingDetached,
  );
  const completedLapEvent = allEvents.some(
    (e) => isPlayerEvent(e) && e.type === 'lapComplete',
  );
  if (physicsMode === 'realistic' && frontWingDetached && completedLapEvent) {
    unlock('wingless-wonder');
  }

  // 11. lawn-care-ceo: Rack up 10+ lifetime off-track excursions
  if (next.counters.totalOffTrack >= 10 || offTrackInRace >= 10) {
    unlock('lawn-care-ceo');
  }

  // 12. stewards-vip: Collect 3+ track limits warnings in one race
  const strikesEventHit = allEvents.some(
    (e) =>
      isPlayerEvent(e) &&
      e.type === 'trackLimitsWarning' &&
      Number(e.strikes || 0) >= 3,
  );
  if (strikes >= 3 || strikesEventHit) {
    unlock('stewards-vip');
  }

  // 13. radio-menace: Trigger 8+ radio comms in a single race
  if (effectiveRadioCount >= 8) {
    unlock('radio-menace');
  }

  // 18. temple-of-speed: Exceed 340 km/h at Monza
  if (resolvedTrackId === 'monza' && speedKmh >= 340) {
    unlock('temple-of-speed');
  }

  // --- Finish-race checks ---
  if (isRaceFinish) {
    // 1. simply-lovely: Win any Grand Prix (P1)
    if (!isTimeTrial && position === 1) {
      unlock('simply-lovely');
    }

    // 3. pole-to-flag: Start P1 and win with Fastest Lap
    const isFastestLap = Boolean(
      playerRow?.isFastestLap ||
        snapshot?.fastestLap?.isPlayer ||
        (playerRow?.code && snapshot?.fastestLap?.code === playerRow.code),
    );
    if (!isTimeTrial && gridPosition === 1 && position === 1 && isFastestLap) {
      unlock('pole-to-flag');
    }

    // 7. plan-g-survivor: Finish a race after 2+ wheel-gun fumbles
    if (pitFumbles >= 2) {
      unlock('plan-g-survivor');
    }

    // 14. barrier-tester: Hit track walls 5+ times in one race and still finish
    if (wallHits >= 5) {
      unlock('barrier-tester');
    }

    // 15. realistic-podium: Score a Podium (P1–P3) in Realistic Sim mode
    if (
      !isTimeTrial &&
      physicsMode === 'realistic' &&
      position !== null &&
      position >= 1 &&
      position <= 3
    ) {
      unlock('realistic-podium');
    }

    // 16. multiplayer-pioneer: Complete a live Multiplayer race
    if (resolvedRaceMode === 'multiplayer') {
      unlock('multiplayer-pioneer');
    }

    // 17. rain-master: Win a race in Wet or Dynamic Rain
    if (
      !isTimeTrial &&
      position === 1 &&
      (resolvedWeatherMode === 'wet' ||
        resolvedWeatherMode === 'dynamic' ||
        resolvedWeatherMode === 'rain')
    ) {
      unlock('rain-master');
    }
  }

  if (shouldAutoPersist && (newlyUnlocked.length > 0 || countersChanged)) {
    saveAchievementState(next);
  }

  return {
    newlyUnlocked,
    state: next,
  };
}
