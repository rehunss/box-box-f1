import test from 'node:test';
import assert from 'node:assert/strict';

import {
  buildChallengeUrl,
  parseChallengeFromSearch,
  evaluateRivalChallenge,
  formatChallengeTime,
} from '../src/game/share/challengeLink.js';
import {
  SHARE_CARD_WIDTH,
  SHARE_CARD_HEIGHT,
  buildShareCardModel,
  wrapCanvasText,
} from '../src/game/share/shareCardRenderer.js';
import { computeRaceAwards } from '../src/game/sim/awards.js';

test('challengeLink: buildChallengeUrl builds valid URL, rejects out-of-bounds times, sanitizes rival, normalizes team/track/mode', () => {
  const url = buildChallengeUrl({
    origin: 'https://box-box-f1.pages.dev/',
    pathname: 'play',
    timeSec: 82.415,
    rivalName: '  <b>MaxV</b>  ',
    teamId: 'REDBULL',
    track: 'SILVERSTONE',
    mode: 'REALISTIC',
  });
  assert.equal(
    url,
    'https://box-box-f1.pages.dev/play?challenge=82.415&rival=MaxV&team=redbull&track=silverstone&mode=realistic',
  );

  // Default origin/pathname + fallback normalization for unknown team/track/mode + empty/XSS rival
  const fallbackUrl = buildChallengeUrl({
    timeSec: 84.5,
    rivalName: '<script></script>',
    teamId: 'unknown_squad',
    track: 'monza',
    mode: 'turbo',
  });
  assert.equal(
    fallbackUrl,
    'https://box-box-f1.pages.dev/?challenge=84.500&rival=Driver&team=ferrari&track=silverstone&mode=arcade',
  );

  // Boundary times: 52.000 and 300.000 are accepted
  assert.ok(buildChallengeUrl({ timeSec: 52.0 }).includes('?challenge=52.000'));
  assert.ok(buildChallengeUrl({ timeSec: 300.0 }).includes('?challenge=300.000'));

  // Out-of-bounds / invalid times return ''
  assert.equal(buildChallengeUrl({ timeSec: 51.999 }), '');
  assert.equal(buildChallengeUrl({ timeSec: 12.0 }), '');
  assert.equal(buildChallengeUrl({ timeSec: 300.001 }), '');
  assert.equal(buildChallengeUrl({ timeSec: 999 }), '');
  assert.equal(buildChallengeUrl({ timeSec: Number.NaN }), '');
  assert.equal(buildChallengeUrl({ timeSec: Number.POSITIVE_INFINITY }), '');
  assert.equal(buildChallengeUrl({ timeSec: null }), '');
  assert.equal(buildChallengeUrl({}), '');
});

test('challengeLink: parseChallengeFromSearch round-trips cleanly, rejects tampered/out-of-bounds/missing params, and falls back safely', () => {
  const built = buildChallengeUrl({
    origin: 'http://127.0.0.1:4173',
    pathname: '/',
    timeSec: 82.415,
    rivalName: 'Lewis_44',
    teamId: 'ferrari',
    track: 'silverstone',
    mode: 'arcade',
  });
  const search = new URL(built).search;
  const parsed = parseChallengeFromSearch(search);
  assert.deepEqual(parsed, {
    timeSec: 82.415,
    rivalName: 'Lewis_44',
    teamId: 'ferrari',
    track: 'silverstone',
    mode: 'arcade',
  });

  // XSS in rival + unknown team/track/mode -> sanitized & safe fallbacks
  const xssParsed = parseChallengeFromSearch(
    '?challenge=83.1234&rival=%3Cscript%3Ealert(1)%3C/script%3EMax&team=hacker&track=spa&mode=godmode',
  );
  assert.deepEqual(xssParsed, {
    timeSec: 83.123,
    rivalName: 'alert1Max',
    teamId: 'ferrari',
    track: 'silverstone',
    mode: 'arcade',
  });

  // Empty rival after sanitization falls back to 'Rival'
  const emptyRival = parseChallengeFromSearch('?challenge=85.0&rival=%3C%3E!%40%23');
  assert.equal(emptyRival?.rivalName, 'Rival');

  // Rejects missing / tampered / out-of-bounds challenge params
  assert.equal(parseChallengeFromSearch(''), null);
  assert.equal(parseChallengeFromSearch('   '), null);
  assert.equal(parseChallengeFromSearch('?rival=MaxV&team=redbull'), null);
  assert.equal(parseChallengeFromSearch('?challenge='), null);
  assert.equal(parseChallengeFromSearch('?challenge=not-a-number'), null);
  assert.equal(parseChallengeFromSearch('?challenge=NaN'), null);
  assert.equal(parseChallengeFromSearch('?challenge=Infinity'), null);
  assert.equal(parseChallengeFromSearch('?challenge=51.999'), null);
  assert.equal(parseChallengeFromSearch('?challenge=300.001'), null);
  assert.equal(parseChallengeFromSearch('?challenge=-82.4'), null);
  assert.equal(parseChallengeFromSearch(null), null);

  // formatChallengeTime helper
  assert.equal(formatChallengeTime(82.415), '1:22.415');
});

test('challengeLink: evaluateRivalChallenge returns beaten, short, pending, or null for invalid challenge', () => {
  const challenge = { timeSec: 82.415, rivalName: 'MaxV', teamId: 'redbull' };

  // Beaten (negative delta)
  assert.deepEqual(evaluateRivalChallenge(challenge, 81.425), {
    status: 'beaten',
    deltaSec: -0.99,
    targetSec: 82.415,
  });

  // Short (positive delta)
  assert.deepEqual(evaluateRivalChallenge(challenge, 83.0), {
    status: 'short',
    deltaSec: 0.585,
    targetSec: 82.415,
  });

  // Short (exact tie: 0 delta is not strictly beaten)
  assert.deepEqual(evaluateRivalChallenge(challenge, 82.415), {
    status: 'short',
    deltaSec: 0,
    targetSec: 82.415,
  });

  // Pending (null / invalid / non-positive lap)
  assert.deepEqual(evaluateRivalChallenge(challenge, null), {
    status: 'pending',
    deltaSec: null,
    targetSec: 82.415,
  });
  assert.deepEqual(evaluateRivalChallenge(challenge, undefined), {
    status: 'pending',
    deltaSec: null,
    targetSec: 82.415,
  });
  assert.deepEqual(evaluateRivalChallenge(challenge, 0), {
    status: 'pending',
    deltaSec: null,
    targetSec: 82.415,
  });
  assert.deepEqual(evaluateRivalChallenge(challenge, Number.NaN), {
    status: 'pending',
    deltaSec: null,
    targetSec: 82.415,
  });

  // Invalid challenge -> null
  assert.equal(evaluateRivalChallenge(null, 81.5), null);
  assert.equal(evaluateRivalChallenge({}, 81.5), null);
  assert.equal(evaluateRivalChallenge({ timeSec: Number.NaN }, 81.5), null);
});

test('shareCardRenderer: buildShareCardModel formats headlines, stats, radio fallbacks, rival outcome, and penalty flag', () => {
  assert.equal(SHARE_CARD_WIDTH, 1080);
  assert.equal(SHARE_CARD_HEIGHT, 1350);

  // P1 Victory with rich telemetry, radio history, award, and beaten rival
  const p1 = buildShareCardModel({
    hud: {
      playerPosition: 1,
      totalCars: 22,
      gridPosition: 11,
      bestLapTime: 81.425,
      raceTime: 418.21,
      missedMandatoryPit: false,
      playerStats: { fastestPitStop: 1.94 },
    },
    teamId: 'ferrari',
    driverName: 'Charles16',
    physicsMode: 'arcade',
    trackId: 'silverstone',
    awards: [
      { icon: '🏆', title: 'Smooth Operator', subtitle: 'Simply lovely drive.', tone: 'gold' },
    ],
    radioHistory: [
      { speaker: 'Engineer', role: 'engineer', mood: 'deadpan', text: 'First line dropped.' },
      { speaker: 'Engineer', role: 'engineer', mood: 'hype', text: 'P1! Simply lovely!' },
      { speaker: 'Driver', role: 'driver', mood: 'smug', text: 'Plan A actually worked!' },
    ],
    rivalChallenge: { timeSec: 82.415, rivalName: 'MaxV', teamId: 'redbull' },
    equippedBadge: { icon: '🏁', label: 'Founding Driver' },
  });

  assert.equal(p1.headline, 'P1 VICTORY!');
  assert.equal(p1.stats.bestLapText, '1:21.425');
  assert.equal(p1.stats.fastestPitText, '1.94s');
  assert.equal(p1.stats.raceTimeText, '6:58.210');
  assert.equal(p1.stats.gridToFinishText, 'P11 → P1');
  assert.equal(p1.missedMandatoryPit, false);
  assert.equal(p1.radioLines.length, 2);
  assert.equal(p1.radioLines[0].text, 'P1! Simply lovely!');
  assert.equal(p1.radioLines[1].text, 'Plan A actually worked!');
  assert.equal(p1.topAward?.title, 'Smooth Operator');
  assert.equal(p1.rivalOutcome?.status, 'beaten');
  assert.equal(p1.rivalName, 'MaxV');
  assert.equal(p1.equippedBadge, '🏁 Founding Driver');
  assert.match(p1.challengeCta, /1:21\.425/);

  // P3 Podium
  const p3 = buildShareCardModel({
    hud: { playerPosition: 3, gridPosition: 8, bestLapTime: 84.0 },
    physicsMode: 'realistic',
  });
  assert.equal(p3.headline, 'P3 PODIUM!');
  assert.equal(p3.modeLabel, 'REALISTIC SIM');

  // P11 Finish with empty radioHistory + missedMandatoryPit penalty + missing lap
  const p11 = buildShareCardModel({
    hud: {
      playerPosition: 11,
      gridPosition: 11,
      bestLapTime: null,
      raceTime: 0,
      missedMandatoryPit: true,
    },
    teamId: 'haas',
    radioHistory: [],
  });
  assert.equal(p11.headline, 'P11 FINISH');
  assert.equal(p11.missedMandatoryPit, true);
  assert.equal(p11.stats.bestLapText, '--:--.---');
  assert.equal(p11.stats.fastestPitText, 'NO PIT');
  assert.equal(p11.stats.raceTimeText, '--:--.---');
  assert.equal(p11.radioLines.length, 2);
  assert.ok(p11.radioLines[0].text.length > 0);
  assert.match(p11.challengeCta, /SURVIVE SILVERSTONE/i);
});

test('shareCardRenderer: wrapCanvasText wraps cleanly within maxLines and appends ellipsis on overflow', () => {
  // Deterministic mock ctx: each character is 10px wide
  const mockCtx = {
    measureText(str) {
      return { width: String(str).length * 10 };
    },
  };

  // Fits on 1 line without wrapping
  assert.deepEqual(wrapCanvasText(mockCtx, 'Box box now', 200, 2), ['Box box now']);

  // Wraps across 2 lines cleanly without ellipsis
  const wrapped = wrapCanvasText(mockCtx, 'Stay out stay out wait box now', 180, 2);
  assert.equal(wrapped.length, 2);
  assert.equal(wrapped[0], 'Stay out stay out');
  assert.equal(wrapped[1], 'wait box now');
  assert.ok(wrapped.every((line) => mockCtx.measureText(line).width <= 180));

  // Overflow beyond maxLines appends '…' and stays within maxWidth
  const overflow = wrapCanvasText(
    mockCtx,
    'We are checking question we are checking telemetry and maybe Plan G plus extra tyres',
    160,
    2,
  );
  assert.equal(overflow.length, 2);
  assert.ok(overflow[1].endsWith('…'));
  assert.ok(overflow.every((line) => mockCtx.measureText(line).width <= 160));

  // Single ultra-long word truncated with '…'
  const singleLong = wrapCanvasText(mockCtx, 'SUPERLONGUNBROKENRADIOSTRING', 100, 1);
  assert.equal(singleLong.length, 1);
  assert.ok(singleLong[0].endsWith('…'));
  assert.ok(mockCtx.measureText(singleLong[0]).width <= 100);

  // Edge cases
  assert.deepEqual(wrapCanvasText(mockCtx, '   ', 100, 2), []);
  assert.deepEqual(wrapCanvasText(mockCtx, 'Hello', 100, 0), []);
  assert.deepEqual(wrapCanvasText(mockCtx, 'Hello', 0, 2), []);
});

test('awards: computeRaceAwards prepends rival-crusher when rivalChallenge beaten and omits when slower', () => {
  const rivalChallenge = { timeSec: 82.415, rivalName: 'MaxV', teamId: 'redbull' };

  const beatenAwards = computeRaceAwards({
    playerRow: {
      isPlayer: true,
      position: 1,
      gridPosition: 11,
      bestLapTime: 81.425,
      missedMandatoryPit: false,
    },
    playerStats: { fastestPitStop: 1.94 },
    rivalChallenge,
  });

  assert.ok(beatenAwards.length >= 2 && beatenAwards.length <= 3);
  assert.equal(beatenAwards[0].id, 'rival-crusher');
  assert.equal(beatenAwards[0].title, 'Rival Crusher');
  assert.match(beatenAwards[0].subtitle, /MaxV/);
  assert.match(beatenAwards[0].subtitle, /0\.990s/);

  // Slower than rival -> no rival-crusher
  const slowerAwards = computeRaceAwards({
    playerRow: {
      isPlayer: true,
      position: 2,
      gridPosition: 5,
      bestLapTime: 83.1,
      missedMandatoryPit: false,
    },
    playerStats: { fastestPitStop: 2.5 },
    rivalChallenge,
  });
  assert.equal(slowerAwards.some((a) => a.id === 'rival-crusher'), false);

  // Exact tie -> no rival-crusher
  const tiedAwards = computeRaceAwards({
    playerRow: {
      isPlayer: true,
      position: 3,
      gridPosition: 6,
      bestLapTime: 82.415,
    },
    rivalChallenge,
  });
  assert.equal(tiedAwards.some((a) => a.id === 'rival-crusher'), false);
});
