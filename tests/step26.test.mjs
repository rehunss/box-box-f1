import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ACHIEVEMENTS,
  ACHIEVEMENT_CATEGORIES,
  ACHIEVEMENTS_STORAGE_KEY,
  getAchievementById,
  loadAchievementState,
  saveAchievementState,
  resetAchievements,
  equipDriverBadge,
  getEquippedBadge,
  evaluateRaceAchievements,
} from '../src/game/sim/achievements.js';
import { createSoundEngine } from '../src/game/audio/soundEngine.js';

function installMockLocalStorage() {
  const store = new Map();
  const mockStorage = {
    getItem(key) {
      return store.has(key) ? store.get(key) : null;
    },
    setItem(key, value) {
      store.set(String(key), String(value));
    },
    removeItem(key) {
      store.delete(String(key));
    },
    clear() {
      store.clear();
    },
    get length() {
      return store.size;
    },
    key(index) {
      return Array.from(store.keys())[index] ?? null;
    },
  };
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    writable: true,
    value: mockStorage,
  });
  return {
    store,
    restore() {
      if (previous) {
        Object.defineProperty(globalThis, 'localStorage', previous);
      } else {
        delete globalThis.localStorage;
      }
    },
  };
}

test('Step 26: ACHIEVEMENTS registry has 18 unique entries across 4 categories with complete metadata', () => {
  assert.equal(ACHIEVEMENTS.length, 18, 'expected exactly 18 achievements');

  const expectedCategories = new Set(['pace', 'pitwall', 'chaos', 'mastery']);
  for (const cat of expectedCategories) {
    assert.ok(
      ACHIEVEMENT_CATEGORIES.includes(cat),
      `expected category "${cat}" in ACHIEVEMENT_CATEGORIES`,
    );
  }

  const seenIds = new Set();
  const seenCategories = new Set();
  for (const ach of ACHIEVEMENTS) {
    assert.equal(typeof ach.id, 'string');
    assert.ok(ach.id.trim().length > 0, 'id must be non-empty');
    assert.ok(!seenIds.has(ach.id), `duplicate achievement id: ${ach.id}`);
    seenIds.add(ach.id);

    assert.ok(
      expectedCategories.has(ach.category),
      `unexpected category "${ach.category}" on ${ach.id}`,
    );
    seenCategories.add(ach.category);

    for (const field of ['icon', 'title', 'subtitle', 'hint']) {
      assert.equal(typeof ach[field], 'string', `${ach.id}.${field} must be a string`);
      assert.ok(ach[field].trim().length > 0, `${ach.id}.${field} must be non-empty`);
    }

    assert.equal(getAchievementById(ach.id)?.id, ach.id);
  }

  assert.equal(seenIds.size, 18);
  assert.equal(seenCategories.size, 4, 'all 4 categories must be populated');
  assert.equal(getAchievementById('does-not-exist'), null);
  assert.equal(getAchievementById(null), null);
});

test('Step 26: evaluateRaceAchievements triggers every single one of the 18 rules cleanly', () => {
  const unlockedAll = new Set();
  const baseState = resetAchievements();

  function expectUnlock(expectedId, params, initialState = baseState) {
    const res = evaluateRaceAchievements({ ...params, state: initialState });
    const ids = res.newlyUnlocked.map((a) => a.id);
    assert.ok(
      ids.includes(expectedId),
      `expected "${expectedId}" to unlock, got [${ids.join(', ')}]`,
    );
    assert.ok(res.state.unlocked[expectedId]?.unlockedAt, `${expectedId} should have unlockedAt`);
    unlockedAll.add(expectedId);
    return res;
  }

  // 1. simply-lovely (P1 finish in non-Time-Trial)
  expectUnlock('simply-lovely', {
    snapshot: { playerPosition: 1 },
    raceMode: 'race',
    isRaceFinish: true,
  });
  // Verify Time Trial P1 does NOT trigger simply-lovely
  const ttRes = evaluateRaceAchievements({
    snapshot: { playerPosition: 1 },
    raceMode: 'timetrial',
    isRaceFinish: true,
    state: baseState,
  });
  assert.equal(
    ttRes.newlyUnlocked.some((a) => a.id === 'simply-lovely'),
    false,
    'Time Trial should not trigger simply-lovely',
  );

  // 2. lights-out-legend (gain 5+ positions before Lap 1 ends)
  expectUnlock('lights-out-legend', {
    snapshot: { gridPosition: 10, playerPosition: 5, lap: 1 },
    raceMode: 'race',
    isRaceFinish: false,
  });

  // 3. pole-to-flag (start P1, win P1, Fastest Lap)
  expectUnlock('pole-to-flag', {
    snapshot: {
      gridPosition: 1,
      playerPosition: 1,
      fastestLap: { isPlayer: true },
    },
    raceMode: 'race',
    isRaceFinish: true,
  });

  // 4. ghost-buster
  expectUnlock('ghost-buster', {
    snapshot: {},
    raceMode: 'timetrial',
    ghostBeaten: true,
  });

  // 5. rival-crusher
  expectUnlock('rival-crusher', {
    snapshot: {},
    raceMode: 'timetrial',
    rivalBeaten: true,
  });

  // 6. sub-2s-royalty (mid-race event < 2.00s)
  expectUnlock('sub-2s-royalty', {
    snapshot: {},
    events: [{ type: 'pitStopComplete', isPlayer: true, duration: 1.89 }],
  });

  // 7. plan-g-survivor (finish race after 2+ pit fumbles)
  expectUnlock('plan-g-survivor', {
    snapshot: { playerPosition: 6, playerStats: { pitFumbles: 2 } },
    isRaceFinish: true,
  });

  // 8. unplanned-chaos (unplannedPitPanic event)
  expectUnlock('unplanned-chaos', {
    snapshot: {},
    events: [{ type: 'unplannedPitPanic', isPlayer: true }],
  });

  // 9. no-pit-rebel (mandatory pit penalty)
  expectUnlock('no-pit-rebel', {
    snapshot: { missedMandatoryPit: true },
    isRaceFinish: true,
  });

  // 10. wingless-wonder (Realistic Sim + detached front wing + lapComplete)
  const arcadeWingless = evaluateRaceAchievements({
    snapshot: {
      physicsMode: 'arcade',
      damage: { detached: { frontWing: true } },
    },
    events: [{ type: 'lapComplete', isPlayer: true, lap: 2 }],
    state: baseState,
  });
  assert.equal(
    arcadeWingless.newlyUnlocked.some((a) => a.id === 'wingless-wonder'),
    false,
    'arcade mode should not unlock wingless-wonder',
  );
  expectUnlock('wingless-wonder', {
    snapshot: {
      physicsMode: 'realistic',
      damage: { detached: { frontWing: true } },
    },
    events: [{ type: 'lapComplete', isPlayer: true, lap: 2 }],
  });

  // 11. lawn-care-ceo (lifetime >= 10 off-track excursions across multiple evaluations)
  const offTrack6 = evaluateRaceAchievements({
    snapshot: {},
    events: Array.from({ length: 6 }, () => ({ type: 'offTrackExcursion', isPlayer: true })),
    state: baseState,
  });
  assert.equal(offTrack6.state.counters.totalOffTrack, 6);
  assert.equal(
    offTrack6.newlyUnlocked.some((a) => a.id === 'lawn-care-ceo'),
    false,
    '6 off-track excursions should not yet unlock lawn-care-ceo',
  );
  const offTrack10 = expectUnlock(
    'lawn-care-ceo',
    {
      snapshot: {},
      events: Array.from({ length: 4 }, () => ({ type: 'offTrackExcursion', isPlayer: true })),
    },
    offTrack6.state,
  );
  assert.equal(offTrack10.state.counters.totalOffTrack, 10);

  // 12. stewards-vip (3+ track limits warnings in one race)
  expectUnlock('stewards-vip', {
    snapshot: { trackLimits: { strikes: 3 } },
  });

  // 13. radio-menace (8+ radio comms in a single race)
  expectUnlock('radio-menace', {
    snapshot: {},
    radioCount: 8,
  });

  // 14. barrier-tester (5+ wall hits and finish)
  expectUnlock('barrier-tester', {
    snapshot: { playerPosition: 9, playerStats: { wallHitCount: 5 } },
    isRaceFinish: true,
  });

  // 15. realistic-podium (P1-P3 in Realistic Sim)
  expectUnlock('realistic-podium', {
    snapshot: { physicsMode: 'realistic', playerPosition: 3 },
    raceMode: 'race',
    isRaceFinish: true,
  });

  // 16. multiplayer-pioneer (finish live Multiplayer race)
  expectUnlock('multiplayer-pioneer', {
    snapshot: { playerPosition: 2 },
    raceMode: 'multiplayer',
    isRaceFinish: true,
  });

  // 17. rain-master (win in Wet or Dynamic Rain)
  expectUnlock('rain-master', {
    snapshot: { playerPosition: 1 },
    raceMode: 'race',
    weatherMode: 'dynamic',
    isRaceFinish: true,
  });

  // 18. temple-of-speed (> 340 km/h at Monza)
  const silverstoneFast = evaluateRaceAchievements({
    snapshot: { speedKmh: 355 },
    trackId: 'silverstone',
    state: baseState,
  });
  assert.equal(
    silverstoneFast.newlyUnlocked.some((a) => a.id === 'temple-of-speed'),
    false,
    'Silverstone 355 km/h should not unlock temple-of-speed',
  );
  expectUnlock('temple-of-speed', {
    snapshot: { speedKmh: 344 },
    trackId: 'monza',
  });

  assert.equal(
    unlockedAll.size,
    18,
    `expected all 18 achievements to be covered, covered ${unlockedAll.size}`,
  );
});

test('Step 26: evaluateRaceAchievements is strictly idempotent and updates counters accurately', () => {
  let state = resetAchievements();

  const first = evaluateRaceAchievements({
    snapshot: {
      playerPosition: 1,
      gridPosition: 1,
      fastestLap: { isPlayer: true },
      speedKmh: 345,
      playerStats: { offTrackCount: 2 },
      pitStopsCompleted: 1,
    },
    events: [
      { type: 'pitStopComplete', isPlayer: true, duration: 1.92 },
      { type: 'offTrackExcursion', isPlayer: true },
      { type: 'offTrackExcursion', isPlayer: true },
    ],
    trackId: 'monza',
    weatherMode: 'wet',
    raceMode: 'race',
    ghostBeaten: true,
    radioCount: 9,
    isRaceFinish: true,
    state,
  });

  const expectedIds = [
    'simply-lovely',
    'pole-to-flag',
    'ghost-buster',
    'sub-2s-royalty',
    'radio-menace',
    'rain-master',
    'temple-of-speed',
  ];
  for (const id of expectedIds) {
    assert.ok(first.state.unlocked[id], `expected ${id} unlocked`);
  }
  assert.equal(first.newlyUnlocked.length, expectedIds.length);
  assert.equal(first.state.counters.totalRaces, 1);
  assert.equal(first.state.counters.totalWins, 1);
  assert.equal(first.state.counters.totalOffTrack, 2);
  assert.equal(first.state.counters.totalPitStops, 1);
  assert.equal(first.state.counters.totalGhostBeats, 1);
  assert.equal(first.state.counters.totalRadioCalls, 9);

  const originalTimestamp = first.state.unlocked['simply-lovely'].unlockedAt;
  state = first.state;

  // Re-evaluate identical conditions -> 0 newlyUnlocked, timestamps preserved, counters incremented
  const second = evaluateRaceAchievements({
    snapshot: {
      playerPosition: 1,
      gridPosition: 1,
      fastestLap: { isPlayer: true },
      speedKmh: 345,
    },
    events: [{ type: 'pitStopComplete', isPlayer: true, duration: 1.92 }],
    trackId: 'monza',
    weatherMode: 'wet',
    raceMode: 'race',
    ghostBeaten: true,
    radioCount: 9,
    isRaceFinish: true,
    state,
  });

  assert.equal(second.newlyUnlocked.length, 0, 'already-unlocked IDs must never double-unlock');
  assert.equal(
    second.state.unlocked['simply-lovely'].unlockedAt,
    originalTimestamp,
    'original unlock timestamp must be preserved',
  );
  assert.equal(second.state.counters.totalRaces, 2);
  assert.equal(second.state.counters.totalWins, 2);
  assert.equal(second.state.counters.totalPitStops, 2);
  assert.equal(second.state.counters.totalGhostBeats, 2);
  assert.equal(second.state.counters.totalRadioCalls, 18);
});

test('Step 26: equipDriverBadge, getEquippedBadge, localStorage persistence, and resetAchievements', () => {
  const ls = installMockLocalStorage();
  try {
    resetAchievements();
    assert.equal(ls.store.get(ACHIEVEMENTS_STORAGE_KEY), undefined);
    assert.equal(getEquippedBadge(), null);

    // Refuses to equip a locked achievement
    const refusedLocked = equipDriverBadge('simply-lovely');
    assert.equal(refusedLocked.equippedBadgeId, null);
    assert.equal(getEquippedBadge(), null);

    // Refuses to equip an unknown achievement
    const refusedUnknown = equipDriverBadge('non-existent-badge');
    assert.equal(refusedUnknown.equippedBadgeId, null);
    assert.equal(getEquippedBadge(), null);

    // Unlock an achievement via auto-persisted evaluateRaceAchievements
    const res = evaluateRaceAchievements({
      snapshot: { speedKmh: 350 },
      trackId: 'monza',
    });
    assert.equal(res.newlyUnlocked.length, 1);
    assert.equal(res.newlyUnlocked[0].id, 'temple-of-speed');
    assert.ok(ls.store.has(ACHIEVEMENTS_STORAGE_KEY), 'state should persist to localStorage');

    // Equip unlocked achievement & verify persistence
    const equippedState = equipDriverBadge('temple-of-speed');
    assert.equal(equippedState.equippedBadgeId, 'temple-of-speed');

    const badge = getEquippedBadge();
    assert.deepEqual(badge, {
      id: 'temple-of-speed',
      icon: '🇮🇹',
      title: 'Temple of Speed',
    });

    const reloaded = loadAchievementState();
    assert.equal(reloaded.equippedBadgeId, 'temple-of-speed');
    assert.ok(reloaded.unlocked['temple-of-speed']);

    // Still refuses to equip a different locked achievement
    const stillLocked = equipDriverBadge('rain-master');
    assert.equal(stillLocked.equippedBadgeId, 'temple-of-speed');
    assert.equal(getEquippedBadge()?.id, 'temple-of-speed');

    // Supports null to unequip and persists
    const unequipped = equipDriverBadge(null);
    assert.equal(unequipped.equippedBadgeId, null);
    assert.equal(getEquippedBadge(), null);
    assert.equal(loadAchievementState().equippedBadgeId, null);

    // Re-equip then verify resetAchievements clears everything cleanly
    equipDriverBadge('temple-of-speed');
    assert.equal(getEquippedBadge()?.id, 'temple-of-speed');

    const cleared = resetAchievements();
    assert.deepEqual(cleared.unlocked, {});
    assert.equal(cleared.equippedBadgeId, null);
    assert.equal(cleared.counters.totalRaces, 0);
    assert.equal(ls.store.get(ACHIEVEMENTS_STORAGE_KEY), undefined);
    assert.equal(getEquippedBadge(), null);

    // Verify saveAchievementState strips invalid/locked equippedBadgeId
    const sanitized = saveAchievementState({
      unlocked: {},
      equippedBadgeId: 'temple-of-speed',
    });
    assert.equal(sanitized.equippedBadgeId, null);
  } finally {
    ls.restore();
  }
});

test('Step 26: soundEngine.playAchievementChime() is safely callable in Node', () => {
  const engine = createSoundEngine();
  assert.equal(typeof engine.playAchievementChime, 'function');
  assert.doesNotThrow(() => engine.playAchievementChime());
  engine.setMuted(true);
  assert.doesNotThrow(() => engine.playAchievementChime());
  engine.setMuted(false);
  engine.dispose();
  assert.doesNotThrow(() => engine.playAchievementChime());
});
