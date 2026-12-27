import test from 'node:test';
import assert from 'node:assert/strict';

import { SILVERSTONE_TRACK } from '../src/game/tracks/silverstone.js';
import { createGround } from '../src/borrowed/circuit/environment.js';
import {
  DEFAULT_SETTINGS,
  GRAPHICS_PRESETS,
  normalizeSettings,
  applyGraphicsPreset,
} from '../src/game/sim/settings.js';
import {
  loadSettings,
  saveSettings,
  resetSettings,
} from '../src/game/sim/records.js';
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
import {
  KNOWN_CONTROLLER_PROFILES,
  applyTriggerCurve,
  applyStickCurve,
  saveCustomGamepadMapping,
  loadCustomGamepadMapping,
  clearCustomGamepadMapping,
  createGamepadManager,
} from '../src/game/sim/gamepadManager.js';
import {
  DUALSENSE_FILTERS,
  isWebHidSupported,
  buildDualSenseReport0x02,
  createDualSenseController,
} from '../src/game/sim/dualsenseWebHid.js';
import { createInputController } from '../src/game/sim/input.js';
import { createSoundEngine } from '../src/game/audio/soundEngine.js';
import {
  createLoopbackHub,
  createLoopbackTransport,
} from '../src/game/net/transport.js';
import {
  encodeRaceSnapshot,
  decodeRaceSnapshot,
  interpolateSnapshots,
} from '../src/game/net/snapshotCodec.js';
import {
  MAX_MULTIPLAYER_HUMANS,
  generateRoomCode,
  normalizeRoomCode,
  createMultiplayerSession,
} from '../src/game/net/multiplayerSession.js';
import { FIXED_DT, createInitialCarState, stepArcadeCar } from '../src/game/sim/arcadePhysics.js';
import { createRaceState, stepRace } from '../src/game/sim/raceControl.js';
import {
  TUTORIAL_STAGES,
  createTutorialState,
  stepTutorial,
  getTutorialPrompt,
} from '../src/game/sim/tutorial.js';

function wrapAngle(a) {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

test('Step 8 Suite 1 — Terrain floor clearance & Silverstone cornerNumber / straightName', () => {
  const groundGeo = createGround();
  const posAttr = groundGeo.getAttribute('position');
  for (let i = 0; i < posAttr.count; i += 1) {
    const gx = posAttr.getX(i);
    const gy = posAttr.getY(i);
    const gz = posAttr.getZ(i);
    if (Math.abs(gx) <= 720 && Math.abs(gz) <= 1060) {
      assert.ok(gy <= -0.20, `Terrain vertex at (${gx.toFixed(1)}, ${gz.toFixed(1)}) has y=${gy.toFixed(3)} > -0.20`);
    }
  }
  groundGeo.dispose();

  const copseSample = SILVERSTONE_TRACK.sampleTrack(SILVERSTONE_TRACK.corners[8].progress);
  const copseProj = SILVERSTONE_TRACK.projectPoint(copseSample.x, copseSample.z);
  assert.equal(copseProj.cornerNumber, 9);

  const hangarSample = SILVERSTONE_TRACK.sampleTrack(0.79);
  const hangarProj = SILVERSTONE_TRACK.projectPoint(hangarSample.x, hangarSample.z);
  assert.equal(hangarProj.straightName, 'Hangar Straight');
});

test('Step 8 Suite 2 — Pit-exit merge & 2-pass multi-car anti-clipping collision solver', () => {
  const race = createRaceState({ totalLaps: 5, playerGridPosition: 11, seed: 42 });
  race.phase = 'racing';
  race.lightsOn = 0;

  // Test 2-pass hard anti-penetration floor on severely overlapping cars (resolves smoothly over 3 frames without explosive bounce).
  const a = race.cars[0].state;
  const b = race.cars[1].state;
  b.x = a.x + 0.3;
  b.z = a.z + 0.2;
  for (let k = 0; k < 3; k += 1) {
    stepRace(race, { throttle: 0.7, brake: 0, steer: 0, boost: false }, FIXED_DT, SILVERSTONE_TRACK);
  }
  const sep = Math.hypot(b.x - a.x, b.z - a.z);
  assert.ok(sep >= 2.0, `2-pass collision solver must separate overlapping hulls cleanly, got ${sep.toFixed(2)}m`);

  // Run 22-car pack stress sim (600 steps = 10s) and verify zero NaNs & no severe hull clipping.
  const stressRace = createRaceState({ totalLaps: 5, playerGridPosition: 11, seed: 77 });
  for (let i = 0; i < 450 && stressRace.phase === 'countdown'; i += 1) {
    stepRace(stressRace, { throttle: 0.65, brake: 0, steer: 0, boost: false }, FIXED_DT, SILVERSTONE_TRACK);
  }
  for (let step = 0; step < 600; step += 1) {
    const p = stressRace.cars[stressRace.playerIndex].state;
    const proj = SILVERSTONE_TRACK.projectPoint(p.x, p.z, p.trackIndex);
    const steer = Math.max(-1, Math.min(1, wrapAngle(proj.heading - p.heading) * 2.0 - proj.lateralOffset * 0.05));
    stepRace(stressRace, { throttle: 0.85, brake: 0, steer, boost: false }, FIXED_DT, SILVERSTONE_TRACK);

    for (let i = 0; i < stressRace.cars.length; i += 1) {
      const ca = stressRace.cars[i];
      assert.ok(Number.isFinite(ca.state.x) && Number.isFinite(ca.state.z));
      if (ca.pitState.phase !== 'none') continue;
      for (let j = i + 1; j < stressRace.cars.length; j += 1) {
        const cb = stressRace.cars[j];
        if (cb.pitState.phase !== 'none') continue;
        const d = Math.hypot(cb.state.x - ca.state.x, cb.state.z - ca.state.z);
        assert.ok(d > 1.35, `Severe chassis clipping between ${ca.code} and ${cb.code}: ${d.toFixed(2)}m at step ${step}`);
      }
    }
  }
});

test('Step 8 Suite 3 — Universal Controller (XInput + DirectInput -1..+1 triggers), DualSense WebHID 0x02, Multi-Bus Audio', () => {
  assert.ok(KNOWN_CONTROLLER_PROFILES && KNOWN_CONTROLLER_PROFILES.length >= 4);

  for (const curve of ['linear', 'progressive', 'precision']) {
    assert.equal(applyTriggerCurve(0, curve), 0);
    assert.equal(applyTriggerCurve(1, curve), 1);
    const mid = applyTriggerCurve(0.5, curve);
    assert.ok(mid > 0 && mid < 1, `${curve} midpoint out of range: ${mid}`);
  }
  assert.equal(applyStickCurve(0.05, 0.10, 1.4), 0, 'Stick inside deadzone must return 0');
  assert.ok(applyStickCurve(0.8, 0.08, 1.4) > 0.5);

  // Verify DirectInput unmapped controller (mapping === '', Sony 054c) normalizes -1..+1 trigger axes to 0..1!
  let mockPad = {
    index: 0,
    id: 'Wireless Controller (Vendor: 054c Product: 0ce6)',
    mapping: '',
    connected: true,
    axes: [0, 0, 0, -1, -1, 0],
    buttons: Array.from({ length: 16 }, () => ({ pressed: false, value: 0 })),
  };
  const gmDirect = createGamepadManager({
    triggerCurve: 'linear',
    getGamepads: () => [mockPad],
  });
  // First poll captures resting axis baselines (-1 -> 0% throttle/brake).
  const restSample = gmDirect.poll({});
  assert.equal(restSample.connected, true);
  assert.equal(restSample.throttle, 0);
  assert.equal(restSample.brake, 0);

  // Half-squeeze R2 (axis 4 = 0.0 -> 50%) & full-squeeze L2 (axis 3 = +1.0 -> 100%).
  mockPad = { ...mockPad, axes: [0, 0, 0, 1.0, 0.0, 0] };
  const halfSample = gmDirect.poll({});
  assert.ok(Math.abs(halfSample.throttle - 0.5) < 0.05, `Expected 50% DirectInput throttle, got ${halfSample.throttle}`);
  assert.ok(Math.abs(halfSample.brake - 1.0) < 0.05, `Expected 100% DirectInput brake, got ${halfSample.brake}`);

  // Standard XInput pad (mapping === 'standard', buttons[7] / buttons[6] 0..1).
  const xinputButtons = Array.from({ length: 16 }, () => ({ pressed: false, value: 0 }));
  xinputButtons[7] = { pressed: true, value: 0.65 };
  xinputButtons[6] = { pressed: false, value: 0.25 };
  const gmXInput = createGamepadManager({
    triggerCurve: 'linear',
    getGamepads: () => [{
      index: 0,
      id: 'Xbox Wireless Controller',
      mapping: 'standard',
      connected: true,
      axes: [0.5, 0, 0, 0],
      buttons: xinputButtons,
    }],
  });
  const xSample = gmXInput.poll({});
  assert.ok(Math.abs(xSample.throttle - 0.65) < 0.05);
  assert.ok(Math.abs(xSample.brake - 0.25) < 0.05);

  // Custom mapping Node-safe helpers.
  assert.doesNotThrow(() => {
    saveCustomGamepadMapping({ throttle: { type: 'axis', index: 4 } });
    loadCustomGamepadMapping();
    clearCustomGamepadMapping();
  });

  // DualSense WebHID 63-byte Report 0x02 layout.
  assert.ok(Array.isArray(DUALSENSE_FILTERS) && DUALSENSE_FILTERS.length >= 2);
  assert.equal(isWebHidSupported(), false);
  const report = buildDualSenseReport0x02({
    r2Mode: 0x02, r2Params: [0x20, 0x60, 0xA0],
    l2Mode: 0x01, l2Params: [0x10, 0x80],
    rumbleRight: 120, rumbleLeft: 80,
    ledR: 255, ledG: 20, ledB: 40,
  });
  assert.ok(report instanceof Uint8Array && report.length === 63);
  assert.equal(report[0], 0x0f);
  assert.equal(report[1] & 0x44, 0x44);
  assert.equal(report[10], 0x02);
  assert.equal(report[21], 0x01);
  assert.equal(report[44], 255);
  assert.equal(report[45], 20);
  assert.equal(report[46], 40);

  const ds = createDualSenseController();
  assert.equal(ds.getStatus().connected, false);
  assert.doesNotThrow(() => ds.updateTelemetry({ speedKmh: 250, throttle: 0.9, brake: 0, surface: 'asphalt', enabled: true, strength: 0.8 }));

  // Unified input controller merges touch cleanly.
  const inputCtrl = createInputController({});
  inputCtrl.setTouchInput({ throttle: 0.73, steer: -0.45 });
  const merged = inputCtrl.getInput();
  assert.ok(Math.abs(merged.throttle - 0.73) < 1e-4);
  assert.ok(Math.abs(merged.steer - (-0.45)) < 1e-4);
  assert.equal(merged.activeSource, 'touch');
  inputCtrl.clearTouchInput();
  inputCtrl.dispose();

  // Multi-bus sound engine Node safety.
  const sfx = createSoundEngine();
  assert.doesNotThrow(() => {
    sfx.setBusVolumes({ masterVolume: 0.6, engineVolume: 0.8, sfxVolume: 0.9, radioVolume: 1.0 });
    sfx.dispose();
  });
});

test('Step 8 Suite 4 — Settings schema/presets/persistence & physics handling sensitivity scaling', () => {
  assert.ok(GRAPHICS_PRESETS.low && GRAPHICS_PRESETS.medium && GRAPHICS_PRESETS.high && GRAPHICS_PRESETS.ultra);
  const low = applyGraphicsPreset(DEFAULT_SETTINGS, 'low');
  assert.equal(low.shadows, false);
  assert.equal(low.spectators, 'off');
  assert.equal(low.radioPortraitMode, '2d_snapshot');

  const ultra = applyGraphicsPreset(DEFAULT_SETTINGS, 'ultra');
  assert.equal(ultra.graphicsDetail, 'high');
  assert.equal(ultra.resolutionScale, 1.5);
  assert.equal(ultra.radioPortraitMode, '3d_high');

  const norm = normalizeSettings({ cameraFov: 999, steerSensitivity: -5, triggerCurve: 'invalid' });
  assert.ok(norm.cameraFov <= 75 && norm.steerSensitivity >= 0.5);
  assert.equal(norm.triggerCurve, DEFAULT_SETTINGS.triggerCurve);

  assert.doesNotThrow(() => {
    const s = loadSettings();
    assert.ok(s && typeof s.masterVolume === 'number');
    saveSettings({ masterVolume: 0.7 });
    resetSettings();
  });

  // Measurable steering sensitivity scaling in stepArcadeCar.
  const lowSens = createInitialCarState(SILVERSTONE_TRACK, { progress: 0.76 });
  const highSens = createInitialCarState(SILVERSTONE_TRACK, { progress: 0.76 });
  for (const s of [lowSens, highSens]) {
    s.speed = 35;
    s.vx = Math.sin(s.heading) * 35;
    s.vz = Math.cos(s.heading) * 35;
  }
  const h0 = lowSens.heading;
  for (let i = 0; i < 20; i += 1) {
    stepArcadeCar(lowSens, { throttle: 0.5, brake: 0, steer: 0.6, boost: false }, FIXED_DT, SILVERSTONE_TRACK, null, {
      handling: { steerSensitivity: 0.6, steerLinearity: 1.0, speedSteerDamping: 1.0, counterSteerAssist: 0.5 },
    });
    stepArcadeCar(highSens, { throttle: 0.5, brake: 0, steer: 0.6, boost: false }, FIXED_DT, SILVERSTONE_TRACK, null, {
      handling: { steerSensitivity: 1.6, steerLinearity: 1.0, speedSteerDamping: 1.0, counterSteerAssist: 0.5 },
    });
  }
  assert.ok(
    Math.abs(wrapAngle(highSens.heading - h0)) > Math.abs(wrapAngle(lowSens.heading - h0)) * 1.25,
    'Higher steerSensitivity must produce measurably sharper turn rate',
  );
});

test('Step 8 Suite 5 — Serverless P2P Multiplayer loopback (1 Host + 2 Clients, multi-human stepRace, 20Hz snapshot, disconnect)', async () => {
  assert.equal(MAX_MULTIPLAYER_HUMANS, 8);
  const code = generateRoomCode();
  assert.match(code, /^BOX-[A-Z0-9]{4}$/);
  assert.equal(normalizeRoomCode(' box-ab12 '), 'BOX-AB12');

  const hub = createLoopbackHub();
  const host = createMultiplayerSession({
    role: 'host',
    roomCode: code,
    playerName: 'HostMax',
    teamId: 'redbull',
    driverSlot: 1,
    compound: 'soft',
    transportFactory: () => createLoopbackTransport(hub, 'peer-host'),
  });
  const client1 = createMultiplayerSession({
    role: 'client',
    roomCode: code,
    playerName: 'ClientLando',
    teamId: 'redbull', // Intentional duplicate with host!
    driverSlot: 1,
    compound: 'medium',
    transportFactory: () => createLoopbackTransport(hub, 'peer-c1'),
  });
  const client2 = createMultiplayerSession({
    role: 'client',
    roomCode: code,
    playerName: 'ClientCharles',
    teamId: 'ferrari',
    driverSlot: 1,
    compound: 'hard',
    transportFactory: () => createLoopbackTransport(hub, 'peer-c2'),
  });

  await new Promise((r) => setTimeout(r, 30));

  client1.updateLocalPlayer({ ready: true });
  client2.updateLocalPlayer({ ready: true });
  await new Promise((r) => setTimeout(r, 20));

  const lobby = host.getLobbyState();
  assert.equal(lobby.players.length, 3, 'Expected 1 Host + 2 Clients in lobby');
  const slotKeys = new Set(lobby.players.map((p) => `${p.teamId}:${p.driverSlot}`));
  assert.equal(slotKeys.size, 3, 'All 3 human players must have unique (teamId, driverSlot)');

  let c1Start = null;
  let c2Start = null;
  client1.onRaceStart((p) => { c1Start = p; });
  client2.onRaceStart((p) => { c2Start = p; });

  host.updateLobbyConfig({ totalLaps: 3, difficulty: 'pro', fillWithAi: true });
  const startPayload = host.startRace({ seed: 42 });
  await new Promise((r) => setTimeout(r, 25));

  assert.ok(c1Start && c2Start && c1Start.humanSlots.length === 3);

  // Multi-human stepRace on host + 20Hz snapshot round-trip to client1.
  const hostRace = createRaceState({
    totalLaps: 3,
    humanSlots: startPayload.humanSlots,
    fillWithAi: true,
    seed: 42,
  });
  const clientRace = createRaceState({
    totalLaps: 3,
    humanSlots: startPayload.humanSlots,
    fillWithAi: true,
    seed: 42,
  });
  hostRace.phase = 'racing';
  hostRace.lightsOn = 0;

  // Client1 sends input + once-per-tick pitRequest edge action.
  client1.sendLocalInput({ throttle: 0.9, brake: 0, steer: 0.2, boost: false, manualAero: false }, { pitRequest: true }, 1000);
  await new Promise((r) => setTimeout(r, 15));
  const remoteMap1 = host.getRemoteInputsMap();
  const c1CarId = client1.getLocalCarId();
  assert.ok(remoteMap1[c1CarId] && remoteMap1[c1CarId].throttle > 0.85);
  assert.equal(remoteMap1[c1CarId].pitRequest, true);
  const remoteMap2 = host.getRemoteInputsMap();
  assert.equal(remoteMap2[c1CarId].pitRequest, false, 'Edge action must be consumed once per tick');

  // Step host race and broadcast 2 snapshots so client1 interpolates cleanly.
  for (let i = 0; i < 10; i += 1) {
    stepRace(hostRace, { throttle: 1, brake: 0, steer: 0, boost: false }, FIXED_DT, SILVERSTONE_TRACK, null, {
      humanInputsById: { [c1CarId]: remoteMap1[c1CarId] },
    });
  }
  host.broadcastRaceSnapshot(hostRace, [], { force: true });
  for (let i = 0; i < 6; i += 1) {
    stepRace(hostRace, { throttle: 1, brake: 0, steer: 0, boost: false }, FIXED_DT, SILVERSTONE_TRACK, null, {
      humanInputsById: { [c1CarId]: remoteMap1[c1CarId] },
    });
  }
  host.broadcastRaceSnapshot(hostRace, [], { force: true });
  await new Promise((r) => setTimeout(r, 20));

  client1.applySnapshotToRaceState(clientRace);
  assert.equal(clientRace.phase, 'racing');
  const syncedC1 = clientRace.cars.find((c) => c.id === c1CarId);
  assert.ok(syncedC1 && syncedC1.state.speed > 0, `Client race state should reflect host racing speed, got ${syncedC1?.state.speed}`);

  // Snapshot shortest-angle heading wrap across +/-PI.
  const snapA = decodeRaceSnapshot(encodeRaceSnapshot(hostRace, 1, 1000));
  const snapB = decodeRaceSnapshot(encodeRaceSnapshot(hostRace, 2, 1050));
  snapA.cars[0].heading = Math.PI - 0.1;
  snapB.cars[0].heading = -Math.PI + 0.1;
  const mid = interpolateSnapshots(snapA, snapB, 0.5);
  assert.ok(Math.abs(Math.abs(wrapAngle(mid.cars[0].heading)) - Math.PI) < 0.02);

  // Host disconnect handling.
  let c1Disconnected = false;
  client1.onHostDisconnected(() => { c1Disconnected = true; });
  host.leave();
  await new Promise((r) => setTimeout(r, 25));
  assert.equal(c1Disconnected, true, 'Client must receive onHostDisconnected when host leaves');
  client1.leave();
  client2.leave();
});

test('Step 8 Suite 6 — 6-Stage Interactive Driving School Tutorial advances cleanly to completed=true', () => {
  assert.equal(TUTORIAL_STAGES.length, 6);
  const tut = createTutorialState();

  // Adaptive prompts differ across keyboard / gamepad / touch.
  const kbPrompt = getTutorialPrompt(tut, 'keyboard');
  const gpPrompt = getTutorialPrompt(tut, 'gamepad');
  const touchPrompt = getTutorialPrompt(tut, 'touch');
  assert.ok(kbPrompt.goal && kbPrompt.hint && gpPrompt.hint && touchPrompt.hint);
  assert.notEqual(kbPrompt.hint, gpPrompt.hint);
  assert.notEqual(kbPrompt.hint, touchPrompt.hint);

  // Stage 1: launch_steer
  stepTutorial(tut, { speedKmh: 135, steerAngle: 0.2 }, 0.1);
  assert.equal(tut.stageIndex, 1);
  // Stage 2: aero_ers
  stepTutorial(tut, { ersMode: 'deploy' }, 0.1);
  assert.equal(tut.stageIndex, 2);
  // Stage 3: track_limits
  stepTutorial(tut, { surface: 'kerb', speedKmh: 170 }, 0.1);
  assert.equal(tut.stageIndex, 3);
  // Stage 4: pit_strategy
  stepTutorial(tut, { pitRequested: true, limiterOn: true }, 0.1);
  assert.equal(tut.stageIndex, 4);
  // Stage 5: pit_stop_drill
  stepTutorial(tut, { pitStopsCompleted: 1 }, 0.1);
  assert.equal(tut.stageIndex, 5);
  // Stage 6: camera_radio
  stepTutorial(tut, { cameraCycles: 1, radioTriggers: 1 }, 0.1);
  assert.equal(tut.completed, true, 'Completing all 6 stages must set completed = true');
  assert.equal(getTutorialPrompt(tut, 'keyboard'), null);
});

test('Step 8 Suite 7 — Contextual Comedy Radio V2 (>=320 lines, 18 corners, 3 straights, 20 situations, 11 teams, anti-repeat)', () => {
  const validExpr = new Set(VALID_EXPRESSIONS);
  const validRoles = new Set(['driver', 'engineer', 'stewards']);

  for (let c = 1; c <= 18; c += 1) {
    assert.ok(Array.isArray(CORNER_RADIO_SCRIPTS[c]) && CORNER_RADIO_SCRIPTS[c].length >= 2, `Missing corner T${c}`);
  }
  for (const st of ['hamilton_straight', 'wellington_straight', 'hangar_straight']) {
    assert.ok(Array.isArray(CORNER_RADIO_SCRIPTS[st]) && CORNER_RADIO_SCRIPTS[st].length >= 2, `Missing straight ${st}`);
  }
  assert.ok(Object.keys(SITUATION_RADIO_SCRIPTS).length >= 20, `Expected >=20 situations, got ${Object.keys(SITUATION_RADIO_SCRIPTS).length}`);

  const teams = [
    'mclaren', 'mercedes', 'ferrari', 'redbull', 'williams',
    'astonmartin', 'racingbulls', 'alpine', 'haas', 'audi', 'cadillac',
  ];
  for (const t of teams) {
    assert.ok(Array.isArray(TEAM_RADIO_BONUS[t]) && TEAM_RADIO_BONUS[t].length >= 2, `Missing TEAM_RADIO_BONUS for ${t}`);
  }

  const allLines = [];
  function collect(node) {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach(collect); return; }
    if (typeof node.text === 'string' && typeof node.role === 'string') { allLines.push(node); return; }
    Object.values(node).forEach(collect);
  }
  collect(RADIO_SCRIPTS);
  collect(CORNER_RADIO_SCRIPTS);
  collect(SITUATION_RADIO_SCRIPTS);
  collect(TEAM_RADIO_BONUS);

  const uniqueTexts = new Set(allLines.map((l) => l.text));
  assert.ok(uniqueTexts.size >= 320, `Expected >= 320 distinct lines, got ${uniqueTexts.size}`);
  for (const line of allLines) {
    assert.ok(validRoles.has(line.role), `Invalid role "${line.role}"`);
    assert.ok(validExpr.has(line.expression), `Invalid expression "${line.expression}"`);
    assert.ok(typeof line.sweat === 'number' && Number.isFinite(line.sweat));
  }

  const copseBuckets = resolveManualRadioContext({ cornerNumber: 9, cornerName: 'Copse', teamId: 'ferrari', position: 3, totalCars: 22 });
  assert.ok(copseBuckets.some((b) => /T9|COPSE/i.test(b.contextTag)));

  const director = createRadioDirector({ teamId: 'ferrari', driverName: 'Charles Le-Check', driverCode: 'LEC' });
  director.setFrequency('chatty');

  const seenFirstLines = new Set();
  for (let i = 0; i < 8; i += 1) {
    const tx = director.triggerManualRadio(
      { cornerNumber: 9, cornerName: 'Copse', teamId: 'ferrari', position: 2, totalCars: 22, gapToLeader: 0.7, speedKmh: 285, ers: 0.5, tyreLife: 0.7 },
      10 + i * 8,
    );
    assert.ok(tx && tx.text && typeof tx.contextTag === 'string' && tx.contextTag.length > 0 && validExpr.has(tx.expression));
    seenFirstLines.add(tx.text);
  }
  assert.equal(seenFirstLines.size, 8, `Expected zero immediate repeats across 8 consecutive Q presses, got ${seenFirstLines.size}/8 unique`);
});
