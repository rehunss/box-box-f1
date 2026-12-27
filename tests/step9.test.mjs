import test from 'node:test';
import assert from 'node:assert/strict';

import { SILVERSTONE_TRACK } from '../src/game/tracks/silverstone.js';
import { createSimEventBus } from '../src/game/sim/events.js';
import {
  createDamageState,
  cloneDamageState,
  applyImpactDamage,
  applyTyreWearPunctureCheck,
  getDamagePhysicsModifiers,
  repairDamageInPit,
} from '../src/game/sim/damageModel.js';
import { createTyreState, stepTyres } from '../src/game/sim/tyreModel.js';
import {
  FIXED_DT,
  createInitialCarState,
  stepArcadeCar,
} from '../src/game/sim/arcadePhysics.js';
import {
  START_GANTRY_DISTANCE,
  GRID_BOX_FRONT_BASE,
  GRID_ROW_STAGGER,
  GRID_CAR_CENTER_BACKSET,
  createRaceState,
  stepRace,
  getRaceClassification,
  finalizeRaceClassification,
  skipToPodium,
  forceEnterPlayerPitStop,
  triggerPlayerPitAction,
} from '../src/game/sim/raceControl.js';
import { createGamepadManager } from '../src/game/sim/gamepadManager.js';
import { createInputController } from '../src/game/sim/input.js';
import { DEFAULT_SETTINGS, normalizeSettings } from '../src/game/sim/settings.js';
import { createCar2026 } from '../src/borrowed/vehicle/model2026.js';
import {
  VALID_EXPRESSIONS,
  RADIO_SCRIPTS,
  CORNER_RADIO_SCRIPTS,
  SITUATION_RADIO_SCRIPTS,
  TEAM_RADIO_BONUS,
} from '../src/game/comedy/radioScripts.js';
import {
  createRadioDirector,
  resolveManualRadioContext,
} from '../src/game/comedy/radioDirector.js';

function advancePastCountdown(race, bus = null) {
  for (let i = 0; i < 450 && race.phase === 'countdown'; i += 1) {
    stepRace(race, { throttle: 0.6, brake: 0, steer: 0, boost: false }, FIXED_DT, SILVERSTONE_TRACK, bus);
  }
  assert.equal(race.phase, 'racing');
  if (bus) bus.drain();
}

test('Step 9 Suite 1 — Solid concrete pit wall on Hamilton Straight & open Vale chute', () => {
  // Hamilton Straight (0.992..0.060): concrete pit wall blocks cars from entering pit lane (-13.65m)!
  for (const p of [0.992, 0.005, 0.030, 0.058]) {
    const road = SILVERSTONE_TRACK.sampleTrack(p);
    const proj = SILVERSTONE_TRACK.projectPoint(road.x, road.z);
    assert.ok(proj.barrierRight < -proj.widthRight, `p=${p}: barrierRight must be < -widthRight`);
    assert.ok(
      proj.barrierRight >= -11.0 && proj.barrierRight <= -9.2,
      `p=${p}: expected solid concrete pit wall near -9.25m, got ${proj.barrierRight.toFixed(2)}m`,
    );
  }

  // Vale pit-entry chute (0.915..0.935): wide open right clearance for pit entry.
  const valeRoad = SILVERSTONE_TRACK.sampleTrack(0.922);
  const valeProj = SILVERSTONE_TRACK.projectPoint(valeRoad.x, valeRoad.z);
  assert.ok(
    valeProj.barrierRight < -20,
    `Vale pit chute should be wide open (< -20m), got ${valeProj.barrierRight.toFixed(2)}m`,
  );

  // Physically steering right on Hamilton Straight MUST deflect off concrete pit wall and never cross into pit lane (-13.65m).
  const state = createInitialCarState(SILVERSTONE_TRACK, { progress: 0.025 });
  state.speed = 45;
  state.vx = Math.sin(state.heading - 0.35) * 45;
  state.vz = Math.cos(state.heading - 0.35) * 45;
  state.heading -= 0.35;

  let hitWall = false;
  for (let i = 0; i < 90; i += 1) {
    stepArcadeCar(state, { throttle: 0.7, brake: 0, steer: -0.4, boost: false }, FIXED_DT, SILVERSTONE_TRACK);
    if (state.wallScraping) hitWall = true;
    assert.ok(
      state.lateralOffset > -11.5,
      `Car clipped through concrete pit wall into pit lane! lateralOffset=${state.lateralOffset.toFixed(2)}m`,
    );
  }
  assert.equal(hitWall, true, 'Expected car to scrape/collide with concrete pit wall');
});

test('Step 9 Suite 2 — Full Component Damage Model (directional hits, punctures, modifiers, pit repair)', () => {
  const dmg = createDamageState();
  const bus = createSimEventBus();
  assert.equal(dmg.totalDamage, 0);

  // Nose hit damages frontWing and emits player-only frontWingDamage.
  applyImpactDamage(dmg, { type: 'wall', impactSpeed: 24, localForward: 1, localLateral: 0 }, bus, 10, true);
  assert.ok(dmg.frontWing >= 30, `Expected significant frontWing damage, got ${dmg.frontWing}`);
  const ev1 = bus.drain();
  assert.ok(ev1.some((e) => e.type === 'frontWingDamage'), 'Expected frontWingDamage event');

  // Rear hit damages rearWing; side hit damages sidepods/floor.
  applyImpactDamage(dmg, { type: 'car', impactSpeed: 22, localForward: -1, localLateral: 0 }, bus, 12, true);
  assert.ok(dmg.rearWing > 0, `Expected rearWing damage, got ${dmg.rearWing}`);

  applyImpactDamage(dmg, { type: 'wall', impactSpeed: 20, localForward: 0, localLateral: 1 }, bus, 14, true);
  assert.ok(dmg.sidepods > 0, `Expected sidepod damage, got ${dmg.sidepods}`);

  // Dead tyre triggers puncture on a fresh damage state and emits tyrePuncture.
  const wearDmg = createDamageState();
  const deadTyres = createTyreState('soft');
  deadTyres.corners.fl.life = 0.01;
  deadTyres.avgLife = 0.5;
  applyTyreWearPunctureCheck(wearDmg, deadTyres, 1.0, bus, 16, true);
  assert.equal(wearDmg.punctures.fl, true, 'Dead tyre <= 2% life must puncture');
  assert.ok(bus.drain().some((e) => e.type === 'tyrePuncture'));
  dmg.punctures.fl = true;

  // Modifiers degrade grip, add drag, cap speed under puncture.
  const mods = getDamagePhysicsModifiers(dmg);
  assert.ok(mods.frontGripMult < 0.95);
  assert.ok(mods.dragAdd > 0);
  assert.equal(mods.hasPuncture, true);
  assert.ok(mods.topSpeedCapMult < 0.8);

  // Cloning preserves nested fields cleanly.
  const cloned = cloneDamageState(dmg);
  assert.equal(cloned.frontWing, dmg.frontWing);
  assert.equal(cloned.punctures.fl, true);

  // Pit repair clears punctures and repairs front wing (+5.5s).
  const rep = repairDamageInPit(dmg, { repairFrontWing: true });
  assert.equal(rep.wingRepaired, true);
  assert.equal(rep.extraRepairSeconds, 5.5);
  assert.equal(dmg.frontWing, 0);
  assert.equal(dmg.punctures.fl, false);

  // Non-player damage emits ZERO HUD events.
  const aiDmg = createDamageState();
  applyImpactDamage(aiDmg, { type: 'wall', impactSpeed: 30, localForward: 1, localLateral: 0 }, bus, 20, false);
  assert.equal(bus.drain().length, 0, 'AI damage must not emit player HUD events');
});

test('Step 9 Suite 3 — Aero Wake (Slipstream & Dirty Air) + Separate ARCADE vs REALISTIC SIM physics', () => {
  // 1. Slipstream reduces drag and boosts straight-line speed vs clean air.
  const cleanCar = createInitialCarState(SILVERSTONE_TRACK, { progress: 0.74 });
  const towCar = createInitialCarState(SILVERSTONE_TRACK, { progress: 0.74 });
  for (const c of [cleanCar, towCar]) {
    c.speed = 70;
    c.vx = Math.sin(c.heading) * 70;
    c.vz = Math.cos(c.heading) * 70;
  }
  for (let i = 0; i < 180; i += 1) {
    stepArcadeCar(cleanCar, { throttle: 1, brake: 0, steer: 0, boost: false }, FIXED_DT, SILVERSTONE_TRACK, null, {
      aeroWake: { slipstream: 0, dirtyAir: 0, aeroState: 'clean' },
    });
    stepArcadeCar(towCar, { throttle: 1, brake: 0, steer: 0, boost: false }, FIXED_DT, SILVERSTONE_TRACK, null, {
      aeroWake: { slipstream: 1, dirtyAir: 0, aeroState: 'slipstream' },
    });
  }
  assert.ok(
    towCar.speed > cleanCar.speed + 2.0,
    `Slipstream tow (${towCar.speed.toFixed(2)} m/s) should significantly beat clean air (${cleanCar.speed.toFixed(2)} m/s)`,
  );

  // 2. Dirty air heats front tyres faster than clean air.
  const cleanTyres = createTyreState('soft');
  const dirtyTyres = createTyreState('soft');
  for (let i = 0; i < 180; i += 1) {
    stepTyres(cleanTyres, { speed: 60, lateralG: 2.8, slipAngle: 0.1, brake: 0, surface: 'asphalt', dirtyAir: 0 }, FIXED_DT);
    stepTyres(dirtyTyres, { speed: 60, lateralG: 2.8, slipAngle: 0.1, brake: 0, surface: 'asphalt', dirtyAir: 1.0 }, FIXED_DT);
  }
  assert.ok(
    dirtyTyres.corners.fl.temp > cleanTyres.corners.fl.temp + 0.5,
    `Dirty air FL temp (${dirtyTyres.corners.fl.temp.toFixed(1)}C) should exceed clean air (${cleanTyres.corners.fl.temp.toFixed(1)}C)`,
  );

  // 3. Arcade mode stays 100% indestructible on wall impact; Realistic mode takes damage.
  const arcadeCar = createInitialCarState(SILVERSTONE_TRACK, { progress: 0.025 });
  const realisticCar = createInitialCarState(SILVERSTONE_TRACK, { progress: 0.025 });
  for (const c of [arcadeCar, realisticCar]) {
    c.heading -= 0.45;
    c.speed = 55;
    c.vx = Math.sin(c.heading) * 55;
    c.vz = Math.cos(c.heading) * 55;
  }
  for (let i = 0; i < 60; i += 1) {
    stepArcadeCar(arcadeCar, { throttle: 0.8, brake: 0, steer: -0.3, boost: false }, FIXED_DT, SILVERSTONE_TRACK, null, { physicsMode: 'arcade' });
    stepArcadeCar(realisticCar, { throttle: 0.8, brake: 0, steer: -0.3, boost: false }, FIXED_DT, SILVERSTONE_TRACK, null, { physicsMode: 'realistic' });
  }
  assert.equal(arcadeCar.damage.totalDamage, 0, 'Arcade mode must remain 100% indestructible');
  assert.ok(realisticCar.damage.totalDamage > 0, `Realistic mode should take wall impact damage, got ${realisticCar.damage.totalDamage}`);

  // 4. Realistic mode pit stop repairs damaged front wing (+5.5s) and emits player-only isPlayer: true.
  const pitRace = createRaceState({ playerTeamId: 'ferrari', physicsMode: 'realistic', seed: 42 });
  const pitBus = createSimEventBus();
  advancePastCountdown(pitRace, pitBus);
  const player = pitRace.cars[pitRace.playerIndex];
  player.state.damage.frontWing = 65;
  forceEnterPlayerPitStop(pitRace, pitBus);

  let sawWingRepair = false;
  let lastCorner = -1;
  let sawPlayerComplete = false;
  for (let i = 0; i < 1200 && player.pitState.pitStopsCompleted < 1; i += 1) {
    stepRace(pitRace, { throttle: 0.5, brake: 0, steer: 0, boost: false }, FIXED_DT, SILVERSTONE_TRACK, pitBus);
    if (player.pitState.repairingWing) sawWingRepair = true;
    if (player.pitState.phase === 'servicing') {
      const idx = player.pitState.activeCornerIndex;
      if (idx !== lastCorner && idx < 4 && player.pitState.cursor >= 0.42 && player.pitState.cursor <= 0.58) {
        triggerPlayerPitAction(pitRace, pitBus);
        lastCorner = idx;
      }
    }
    for (const ev of pitBus.drain()) {
      if (ev.type === 'pitStopComplete' && ev.payload?.isPlayer === true) sawPlayerComplete = true;
    }
  }
  assert.equal(sawWingRepair, true, 'Expected +5.5s front-wing repair hold in realistic pit stop');
  assert.equal(player.state.damage.frontWing, 0, 'Front wing should be repaired to 0 after pit stop');
  assert.equal(sawPlayerComplete, true, 'Expected pitStopComplete with isPlayer === true');
});

test('Step 9 Suite 4 — Straight-only 22-car FIA grid (178/8.0/2.68) & Checkered Flag Cooldown -> Locked Podium', () => {
  assert.equal(START_GANTRY_DISTANCE, 184);
  assert.equal(GRID_BOX_FRONT_BASE, 178);
  assert.equal(GRID_ROW_STAGGER, 8.0);
  assert.equal(GRID_CAR_CENTER_BACKSET, 2.68);

  const race = createRaceState({ totalLaps: 2, playerGridPosition: 1, seed: 42 });
  assert.equal(race.cars.length, 22);
  for (const car of race.cars) {
    assert.equal(car.state.lap, 1, `Straight-only grid car P${car.gridPosition} must start on lap 1 (not wrapped!)`);
  }

  // Advance to racing, put player near finish of final lap while rival AI cars are still on final lap behind!
  const bus = createSimEventBus();
  advancePastCountdown(race, bus);
  const player = race.cars[race.playerIndex];
  const rival = race.cars.find((c) => !c.isPlayer);

  const pRoad = SILVERSTONE_TRACK.sampleTrack(0.993);
  player.state.x = pRoad.x;
  player.state.z = pRoad.z;
  player.state.heading = pRoad.heading;
  player.state.speed = 60;
  player.state.vx = Math.sin(pRoad.heading) * 60;
  player.state.vz = Math.cos(pRoad.heading) * 60;
  player.state.lap = 2;
  player.state.progress = 0.993;
  player.totalProgress = 1.993;
  player.pitState.pitStopsCompleted = 1;

  // Put rival on Lap 2 at 0.85 so player enters 'finishing' cooldown waiting for lead-lap cars!
  const rRoad = SILVERSTONE_TRACK.sampleTrack(0.85);
  rival.state.x = rRoad.x;
  rival.state.z = rRoad.z;
  rival.state.heading = rRoad.heading;
  rival.state.speed = 55;
  rival.state.vx = Math.sin(rRoad.heading) * 55;
  rival.state.vz = Math.cos(rRoad.heading) * 55;
  rival.state.lap = 2;
  rival.state.progress = 0.85;
  rival.totalProgress = 1.85;

  let sawCheckeredFlag = false;
  for (let i = 0; i < 120 && race.phase === 'racing'; i += 1) {
    stepRace(race, { throttle: 1, brake: 0, steer: 0, boost: false }, FIXED_DT, SILVERSTONE_TRACK, bus);
    for (const ev of bus.drain()) {
      if (ev.type === 'checkeredFlag') sawCheckeredFlag = true;
    }
  }
  assert.equal(race.phase, 'finishing', `Expected 'finishing' cooldown phase while rivals finish, got '${race.phase}'`);
  assert.equal(sawCheckeredFlag, true, 'Expected checkeredFlag event on entering finishing cooldown');

  // Skip to podium locks classification permanently!
  skipToPodium(race, bus);
  assert.equal(race.phase, 'finished');
  assert.equal(race.classificationLocked, true);
  assert.ok(bus.drain().some((e) => e.type === 'raceFinish'));
  const lockedOrder = race.standings.map((r) => r.id);

  // Stepping further MUST NOT mutate or re-sort locked standings!
  for (let i = 0; i < 30; i += 1) {
    stepRace(race, { throttle: 0, brake: 0, steer: 0, boost: false }, FIXED_DT, SILVERSTONE_TRACK, bus);
  }
  assert.deepEqual(race.standings.map((r) => r.id), lockedOrder, 'Locked podium standings must never change');
  assert.equal(getRaceClassification(race).map((r) => r.id).join(','), lockedOrder.join(','));
});

test('Step 9 Suite 5 — Live Controller Diagnostics, Cockpit Model Split, Settings physicsMode, Step 9 Comedy Radio', () => {
  // 1. pollDiagnosticsOnly detects live XInput pad without firing gameplay callbacks!
  let callbackFired = false;
  const xButtons = Array.from({ length: 16 }, () => ({ pressed: false, value: 0 }));
  xButtons[7] = { pressed: true, value: 0.8 };
  xButtons[6] = { pressed: false, value: 0.3 };
  xButtons[3] = { pressed: true, value: 1 }; // Y/camera button pressed!
  const gm = createGamepadManager({
    triggerCurve: 'linear',
    getGamepads: () => [{
      index: 0,
      id: 'Xbox 360 Controller (XInput STANDARD GAMEPAD)',
      mapping: 'standard',
      connected: true,
      axes: [0.25, 0, 0, 0],
      buttons: xButtons,
    }],
  });
  const diag = gm.pollDiagnosticsOnly();
  assert.equal(diag.connected, true);
  assert.ok(diag.throttlePct >= 75 && diag.throttlePct <= 85, `Expected ~80% throttlePct, got ${diag.throttlePct}`);
  assert.ok(diag.brakePct >= 25 && diag.brakePct <= 35, `Expected ~30% brakePct, got ${diag.brakePct}`);
  assert.equal(callbackFired, false);

  const inputCtrl = createInputController({ onCameraCycle: () => { callbackFired = true; } });
  inputCtrl.setRaceKeysEnabled(false);
  assert.ok(typeof inputCtrl.pollDiagnosticsOnly === 'function');
  inputCtrl.dispose();

  // 2. Settings physicsMode persistence/normalization.
  assert.equal(DEFAULT_SETTINGS.physicsMode, 'arcade');
  assert.equal(normalizeSettings({ physicsMode: 'realistic' }).physicsMode, 'realistic');
  assert.equal(normalizeSettings({ physicsMode: 'bogus' }).physicsMode, 'arcade');

  // 3. Cockpit model splits: cockpit-headrest + halo-dorsal-pod + halo-front-pillar.
  const car = createCar2026({ team: 'ferrari', enableSteeringOled: false });
  assert.ok(car.getObjectByName('cockpit-headrest'), 'Expected distinct cockpit-headrest child');
  assert.ok(car.getObjectByName('halo-dorsal-pod'), 'Expected distinct halo-dorsal-pod child');
  assert.ok(car.getObjectByName('halo-front-pillar'), 'Expected distinct halo-front-pillar child');

  // 4. Step 9 Comedy Radio: >= 460 distinct lines, new events & context tags.
  const validExpr = new Set(VALID_EXPRESSIONS);
  const allLines = [];
  const collect = (node) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach(collect); return; }
    if (typeof node.text === 'string' && typeof node.role === 'string') { allLines.push(node); return; }
    Object.values(node).forEach(collect);
  };
  collect(RADIO_SCRIPTS);
  collect(CORNER_RADIO_SCRIPTS);
  collect(SITUATION_RADIO_SCRIPTS);
  collect(TEAM_RADIO_BONUS);
  assert.ok(new Set(allLines.map((l) => l.text)).size >= 460, 'Expected >= 460 distinct Step 9 radio lines');
  for (const l of allLines) assert.ok(validExpr.has(l.expression), `Invalid expression: ${l.expression}`);

  for (const key of ['frontWingDamage', 'rearWingDamage', 'sidepodDamage', 'tyrePuncture', 'checkeredFlagWait']) {
    assert.ok(Array.isArray(RADIO_SCRIPTS[key]) && RADIO_SCRIPTS[key].length >= 3, `Missing >=3 exchanges for ${key}`);
  }

  const director = createRadioDirector({ teamId: 'ferrari', driverName: 'Charles Le-Check', driverCode: 'LEC' });
  director.ingestEvents([{ type: 'checkeredFlag', payload: {}, time: 100 }], { teamId: 'ferrari' }, 100);
  const cfTx = director.getActiveTransmission();
  assert.ok(cfTx && cfTx.text.length > 0, 'checkeredFlag event must map cleanly to checkeredFlagWait radio');

  const puncBuckets = resolveManualRadioContext({ damage: { hasPuncture: true, frontWing: 50 }, aeroState: 'slipstream', teamId: 'ferrari' });
  assert.ok(puncBuckets.some((b) => /PUNCTURE/i.test(b.contextTag)));
  assert.ok(puncBuckets.some((b) => /SLIPSTREAM/i.test(b.contextTag)));
});
