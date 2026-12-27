import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { SILVERSTONE_TRACK } from '../src/game/tracks/silverstone.js';
import { SILVERSTONE_PIT_LANE } from '../src/game/tracks/silverstonePitLane.js';
import { FIXED_DT } from '../src/game/sim/arcadePhysics.js';
import { createSimEventBus } from '../src/game/sim/events.js';
import {
  createDamageState,
  applyImpactDamage,
  repairDamageInPit,
} from '../src/game/sim/damageModel.js';
import {
  createRaceState,
  stepRace,
  selectNextPitCompound,
  togglePitRequest,
  forceEnterPlayerPitStop,
  triggerPlayerPitAction,
} from '../src/game/sim/raceControl.js';
import {
  AD_SLOT_SPECS,
  shouldRenderAdSlot,
  needsAdConsentBanner,
  loadAdConsent,
  saveAdConsent,
} from '../src/game/ads/adService.js';
import { createSiteConfig } from '../src/game/config/siteConfig.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

test('Step 17 — fresh green tyres from blankets & puncture cleared on realistic pit stop', () => {
  const race = createRaceState({
    playerTeamId: 'ferrari',
    playerCompound: 'soft',
    physicsMode: 'realistic',
    seed: 17,
  });
  const bus = createSimEventBus();
  race.phase = 'racing';

  const player = race.cars[race.playerIndex];
  for (const k of ['fl', 'fr', 'rl', 'rr']) {
    player.state.tyres.corners[k].life = 0.22;
    player.state.tyres.corners[k].temp = 122;
  }
  player.state.tyres.avgLife = 0.22;
  player.state.tyres.status = 'cliff';
  player.state.damage.punctures.fl = true;

  selectNextPitCompound(race, 'medium');
  forceEnterPlayerPitStop(race, bus);

  for (let i = 0; i < 1200; i += 1) {
    if (
      player.pitState.phase === 'servicing' &&
      player.pitState.activeCornerIndex < 4 &&
      player.pitState.cursor >= 0.40 &&
      player.pitState.cursor <= 0.60 &&
      player.pitState.hitLockout <= 0
    ) {
      triggerPlayerPitAction(race, bus);
    }
    stepRace(race, { throttle: 0 }, FIXED_DT, SILVERSTONE_TRACK, bus);
    if (player.pitState.pitStopsCompleted >= 1) break;
  }

  assert.equal(player.pitState.pitStopsCompleted, 1);
  assert.equal(player.state.compound, 'medium');
  assert.equal(player.state.tyres.avgLife, 1);
  assert.equal(player.state.tyres.status, 'optimal');
  assert.equal(player.state.tyres.cliffEmitted, false);
  assert.equal(player.state.tyres.overheatEmitted, false);
  assert.equal(player.state.damage.punctures.fl, false);
  assert.ok(
    player.state.tyres.corners.fl.temp >= 90 && player.state.tyres.corners.fl.temp <= 105,
    `Expected fresh blanket temp near optimal, got ${player.state.tyres.corners.fl.temp}`,
  );
});

test('Step 17 — full body/sidepod/wing destruction, detached flags, lastImpactEvent.seq & pit repair', () => {
  const dmg = createDamageState();
  const bus = createSimEventBus();

  // Heavy front impacts detach front wing
  applyImpactDamage(dmg, { type: 'wall', impactSpeed: 30, localForward: 28, localLateral: 2 }, bus, 10, true);
  applyImpactDamage(dmg, { type: 'wall', impactSpeed: 30, localForward: 28, localLateral: 2 }, bus, 11, true);
  assert.equal(dmg.detached.frontWing, true);
  assert.ok(dmg.body > 0);
  assert.equal(dmg.lastImpactEvent.zone, 'front');
  assert.equal(dmg.lastImpactEvent.seq, 2);

  // Heavy side impacts detach left sidepod
  applyImpactDamage(dmg, { type: 'wall', impactSpeed: 28, localForward: 1, localLateral: 26 }, bus, 12, true);
  applyImpactDamage(dmg, { type: 'wall', impactSpeed: 28, localForward: 1, localLateral: 26 }, bus, 13, true);
  assert.equal(dmg.detached.sidepodLeft, true);
  assert.equal(dmg.lastImpactEvent.zone, 'side');
  assert.equal(dmg.lastImpactEvent.side, 'left');
  assert.equal(dmg.lastImpactEvent.seq, 4);

  const events = bus.drain();
  assert.ok(events.some((e) => e.type === 'wingDetached' && e.part === 'frontWing'));
  assert.ok(events.some((e) => e.type === 'bodyworkDestruction' && e.part === 'sidepods'));

  const rep = repairDamageInPit(dmg, { repairFrontWing: true, repairAllBodywork: true });
  assert.equal(rep.wingRepaired, true);
  assert.equal(rep.bodyworkRepaired, true);
  assert.equal(rep.extraRepairSeconds, 7.5);
  assert.equal(dmg.frontWing, 0);
  assert.equal(dmg.rearWing, 0);
  assert.equal(dmg.sidepods, 0);
  assert.equal(dmg.body, 0);
  assert.equal(dmg.floor, 0);
  assert.equal(dmg.detached.frontWing, false);
  assert.equal(dmg.detached.sidepodLeft, false);
  assert.equal(dmg.totalDamage, 0);
});

test('Step 17 — unplanned pit entry STILL pits with 4.2s crew panic scramble & fresh green tyres', () => {
  const race = createRaceState({ playerTeamId: 'ferrari', playerCompound: 'soft', seed: 18 });
  const bus = createSimEventBus();
  race.phase = 'racing';

  const player = race.cars[race.playerIndex];
  const box = SILVERSTONE_PIT_LANE.getTeamPitBox('ferrari');
  for (const k of ['fl', 'fr', 'rl', 'rr']) player.state.tyres.corners[k].life = 0.25;
  player.state.tyres.avgLife = 0.25;

  selectNextPitCompound(race, 'hard');
  player.pitState.phase = 'pit_lane_in';
  player.pitState.unplannedEntry = true;
  player.pitState.pitRequested = false;
  player.pitState.along = Math.max(20, box.enterAlong - 30);
  player.pitState.pitAlong = player.pitState.along;
  player.pitState.speed = 20;
  player.pitState.speedingChecked = true;

  let sawPanicEvent = false;
  let sawBlockedGun = false;
  let sawJackDownDuringPanic = false;

  for (let i = 0; i < 2000; i += 1) {
    stepRace(race, { throttle: 0 }, FIXED_DT, SILVERSTONE_TRACK, bus);
    for (const ev of bus.drain()) {
      if (ev.type === 'unplannedPitPanic') {
        sawPanicEvent = true;
        assert.equal(ev.delaySeconds, 4.2);
      }
    }
    if (player.pitState.phase === 'servicing' && player.pitState.unplannedScrambleTimer > 0) {
      if (player.pitState.jackLift === 0) sawJackDownDuringPanic = true;
      const blocked = triggerPlayerPitAction(race, bus);
      if (blocked === null) sawBlockedGun = true;
    } else if (
      player.pitState.phase === 'servicing' &&
      player.pitState.activeCornerIndex < 4 &&
      player.pitState.cursor >= 0.40 &&
      player.pitState.cursor <= 0.60 &&
      player.pitState.hitLockout <= 0
    ) {
      triggerPlayerPitAction(race, bus);
    }
    if (player.pitState.pitStopsCompleted >= 1) break;
  }

  assert.equal(sawPanicEvent, true, 'must emit unplannedPitPanic when stopping unprepared');
  assert.equal(sawJackDownDuringPanic, true, 'jack must stay lowered during panic scramble');
  assert.equal(sawBlockedGun, true, 'wheel gun must be locked during panic scramble');
  assert.equal(player.pitState.pitStopsCompleted, 1);
  assert.equal(player.state.compound, 'hard');
  assert.equal(player.state.tyres.status, 'optimal');
  assert.ok(player.pitState.lastStopTime > 4.2, `Expected stop time > 4.2s, got ${player.pitState.lastStopTime}`);
  assert.equal(player.pitState.unplannedEntry, false);
});

test('Step 17 — late panic [B] call reduces scramble from 4.2s to 1.8s & fails after cutoff', () => {
  const race = createRaceState({ playerTeamId: 'ferrari', seed: 19 });
  const bus = createSimEventBus();
  race.phase = 'racing';

  const player = race.cars[race.playerIndex];
  const box = SILVERSTONE_PIT_LANE.getTeamPitBox('ferrari');

  // Early enough -> converts to late panic box (1.8s scramble instead of 4.2s)
  player.pitState.phase = 'pit_lane_in';
  player.pitState.unplannedEntry = true;
  player.pitState.along = box.enterAlong - 30;
  player.pitState.pitAlong = player.pitState.along;

  const okLate = togglePitRequest(race, bus);
  assert.equal(okLate, true);
  assert.equal(player.pitState.unplannedEntry, false);
  assert.equal(player.pitState.lateBoxCalled, true);
  assert.equal(player.pitState.pitRequested, true);
  assert.ok(bus.drain().some((e) => e.type === 'latePitCall'));

  // Roll into servicing and confirm 1.8s panic delay
  let panicDelay = null;
  for (let i = 0; i < 600; i += 1) {
    stepRace(race, { throttle: 0 }, FIXED_DT, SILVERSTONE_TRACK, bus);
    for (const ev of bus.drain()) {
      if (ev.type === 'unplannedPitPanic') panicDelay = ev.delaySeconds;
    }
    if (panicDelay !== null) break;
  }
  assert.equal(panicDelay, 1.8, 'late [B] call must reduce panic scramble to 1.8s');

  // Too late -> rejected
  const race2 = createRaceState({ playerTeamId: 'ferrari', seed: 20 });
  const bus2 = createSimEventBus();
  race2.phase = 'racing';
  const p2 = race2.cars[race2.playerIndex];
  p2.pitState.phase = 'pit_lane_in';
  p2.pitState.unplannedEntry = true;
  p2.pitState.along = box.enterAlong - 5;
  p2.pitState.pitAlong = p2.pitState.along;

  const tooLate = togglePitRequest(race2, bus2);
  assert.equal(tooLate, false);
  assert.equal(p2.pitState.unplannedEntry, true);
  assert.equal(p2.pitState.canLateBox, false);
});

test('Step 17 — adService blocks race/tutorial screens & enforces consent rules', () => {
  assert.ok(AD_SLOT_SPECS['landing-footer']);
  assert.ok(AD_SLOT_SPECS['lobby-banner']);
  assert.ok(AD_SLOT_SPECS['finish-banner']);

  const offCfg = createSiteConfig({ VITE_ADS_MODE: 'off' });
  assert.equal(shouldRenderAdSlot('landing-footer', { config: offCfg, screen: 'landing', consent: 'accepted' }), false);

  const phCfg = createSiteConfig({ VITE_ADS_MODE: 'placeholder' });
  assert.equal(shouldRenderAdSlot('landing-footer', { config: phCfg, screen: 'landing' }), true);
  assert.equal(shouldRenderAdSlot('landing-footer', { config: phCfg, screen: 'race' }), false);
  assert.equal(shouldRenderAdSlot('landing-footer', { config: phCfg, screen: 'tutorial' }), false);

  const adsCfg = createSiteConfig({
    VITE_ADS_MODE: 'adsense',
    VITE_ADSENSE_CLIENT: 'ca-pub-999999',
    VITE_ADSENSE_SLOT_LANDING: 'slot-1',
  });
  assert.equal(needsAdConsentBanner(adsCfg, 'unset'), true);
  assert.equal(needsAdConsentBanner(adsCfg, 'accepted'), false);
  assert.equal(shouldRenderAdSlot('landing-footer', { config: adsCfg, screen: 'landing', consent: 'unset' }), false);
  assert.equal(shouldRenderAdSlot('landing-footer', { config: adsCfg, screen: 'landing', consent: 'declined' }), false);
  assert.equal(shouldRenderAdSlot('landing-footer', { config: adsCfg, screen: 'landing', consent: 'accepted' }), true);
  assert.equal(shouldRenderAdSlot('landing-footer', { config: adsCfg, screen: 'race', consent: 'accepted' }), false);

  assert.equal(loadAdConsent(), 'unset');
  assert.equal(saveAdConsent('accepted'), 'accepted');
});

test('Step 17 — public/ads.txt template exists', () => {
  const adsTxtPath = path.join(ROOT, 'public', 'ads.txt');
  assert.equal(fs.existsSync(adsTxtPath), true, 'public/ads.txt must exist');
  const content = fs.readFileSync(adsTxtPath, 'utf8');
  assert.ok(content.length > 0, 'public/ads.txt must not be empty');
});
