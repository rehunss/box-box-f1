import test from 'node:test';
import assert from 'node:assert/strict';
import { PerspectiveCamera, Vector3 } from 'three';

import {
  detectControllerGlyphFamily,
  createGamepadManager,
} from '../src/game/sim/gamepadManager.js';
import { createInputController } from '../src/game/sim/input.js';
import {
  createCameraRigState,
  updateArcadeCamera,
} from '../src/game/scene/CameraRig.js';

function makeStandardPad(id = 'Xbox Wireless Controller', overrides = {}) {
  const buttons = Array.from({ length: 16 }, () => ({ pressed: false, value: 0 }));
  if (overrides.pressedButtons) {
    for (const idx of overrides.pressedButtons) {
      buttons[idx] = { pressed: true, value: 1 };
    }
  }
  return {
    index: 0,
    id,
    mapping: overrides.mapping ?? 'standard',
    connected: true,
    axes: overrides.axes ?? [0, 0, 0, 0],
    buttons,
  };
}

test('Step 10 Suite 1 — detectControllerGlyphFamily, full-button pro layout & pollMenuInput', () => {
  assert.equal(detectControllerGlyphFamily({ id: 'Xbox Wireless Controller', mapping: 'standard' }), 'xbox');
  assert.equal(detectControllerGlyphFamily({ id: 'DualSense Wireless Controller (054c:0ce6)', mapping: 'standard' }), 'playstation');
  assert.equal(detectControllerGlyphFamily({ id: 'Pro Controller (Vendor: 057e Product: 2009)', mapping: 'standard' }), 'nintendo');
  assert.equal(detectControllerGlyphFamily({ id: 'Mystery USB Arcade Pad (1234:5678)', mapping: '' }), 'generic');

  // Test full-button pro layout callbacks & Right Stick / R3 lookBack.
  let currentPad = makeStandardPad('Xbox Wireless Controller');
  const gm = createGamepadManager({
    triggerCurve: 'linear',
    getGamepads: () => [currentPad],
  });

  const events = [];
  const callbacks = {
    onCompoundSelect: (c) => events.push(`tyre:${c}`),
    onGapModeToggle: () => events.push('gap'),
    onReset: () => events.push('reset'),
    onCameraCycle: () => events.push('camera'),
    onPitRequestToggle: () => events.push('box'),
    onPitLimiterToggle: () => events.push('limiter'),
    onPitAction: () => events.push('pitAction'),
    onManualRadio: () => events.push('radio'),
    onAeroModeToggle: () => events.push('aeroMode'),
    onPauseToggle: () => events.push('pause'),
  };

  // Baseline neutral poll.
  const idle = gm.poll(callbacks);
  assert.equal(idle.glyphFamily, 'xbox');
  assert.equal(idle.lookBack, false);
  assert.equal(idle.lookX, 0);
  assert.equal(idle.lookY, 0);

  // Press R3 (11) -> lookBack === true, LB (4) -> manualAero === true, RS right (axes[2]=0.8) -> lookX > 0.5.
  currentPad = makeStandardPad('Xbox Wireless Controller', {
    pressedButtons: [4, 11],
    axes: [0, 0, 0.8, 0],
  });
  const lookSample = gm.poll(callbacks);
  assert.equal(lookSample.lookBack, true);
  assert.equal(lookSample.manualAero, true);
  assert.ok(lookSample.lookX > 0.5, `Expected lookX > 0.5, got ${lookSample.lookX}`);

  // Release R3, pull Right Stick DOWN (axes[3] = 0.85 > 0.65) -> lookBack === true!
  currentPad = makeStandardPad('Xbox Wireless Controller', { axes: [0, 0, 0, 0.85] });
  assert.equal(gm.poll(callbacks).lookBack, true, 'Pulling Right Stick down (>0.65) must trigger lookBack');

  // Press edge-triggered pro buttons: D-Pad Up (12=soft), Right (15=medium), Down (13=hard), Left (14=gap), L3 (10=reset), RB (5=radio), View (8=aeroMode), Menu (9=pause).
  currentPad = makeStandardPad('Xbox Wireless Controller', {
    pressedButtons: [0, 1, 2, 3, 5, 8, 9, 10, 12, 13, 14, 15],
  });
  gm.poll(callbacks);
  for (const expected of ['pitAction', 'box', 'limiter', 'camera', 'radio', 'aeroMode', 'pause', 'reset', 'tyre:soft', 'tyre:hard', 'gap', 'tyre:medium']) {
    assert.ok(events.includes(expected), `Expected pro controller callback "${expected}", got [${events.join(', ')}]`);
  }

  // Verify pollMenuInput directional + repeat throttling (240ms initial, 100ms repeat) + confirm/back/tabPrev/tabNext.
  currentPad = makeStandardPad('DualSense Wireless Controller (054c:0ce6)');
  const menuGm = createGamepadManager({ getGamepads: () => [currentPad] });
  menuGm.pollMenuInput(1000);

  currentPad = makeStandardPad('DualSense Wireless Controller (054c:0ce6)', {
    pressedButtons: [0, 1, 4, 5, 13], // confirm, back, tabPrev, tabNext, down
  });
  const m1 = menuGm.pollMenuInput(1100);
  assert.equal(m1.connected, true);
  assert.equal(m1.glyphFamily, 'playstation');
  assert.equal(m1.down, true);
  assert.equal(m1.confirm, true);
  assert.equal(m1.back, true);
  assert.equal(m1.tabPrev, true);
  assert.equal(m1.tabNext, true);

  // 80ms later: held D-Pad down MUST be throttled (< 240ms initial delay), confirm/back edge-only false.
  const m2 = menuGm.pollMenuInput(1180);
  assert.equal(m2.down, false, 'Held D-Pad down should throttle during 240ms initial delay');
  assert.equal(m2.confirm, false);

  // 260ms after initial press (1360ms): repeat fires!
  const m3 = menuGm.pollMenuInput(1360);
  assert.equal(m3.down, true, 'Held D-Pad down should repeat after >= 240ms');
});

test('Step 10 Suite 2 — CameraRig: 180° Rearview (all 4 cams), Mouse Free-Look Orbit + Spring-Back, Right Stick Glance', () => {
  const carState = {
    x: 0, y: 0, z: 0,
    renderX: 0, renderZ: 0, renderHeading: 0, // facing +Z!
    heading: 0, speed: 40, steerAngle: 0,
    pitch: 0, roll: 0, renderPitch: 0, renderRoll: 0,
    surface: 'asphalt', activeAero: 0, ersMode: 'idle',
    slipAngle: 0, wallScraping: false, pitPhase: 'none',
  };

  const forwardVec = new Vector3();

  // 1. Rearview (lookBack: true) flips camera to look backward (-Z) across chase, tcam, cockpit, arcade!
  for (const mode of ['chase', 'tcam', 'cockpit', 'arcade']) {
    const cam = new PerspectiveCamera(48, 16 / 9, 0.1, 1000);
    const rig = createCameraRigState();

    // Forward default first -> camera looks along +Z (forwardVec.z > 0.5).
    updateArcadeCamera(cam, mode, carState, 1 / 60, rig, 48, { lookBack: false });
    cam.getWorldDirection(forwardVec);
    assert.ok(forwardVec.z > 0.5, `${mode} normal view should look forward (+Z), got z=${forwardVec.z.toFixed(3)}`);

    // Instant Rearview -> camera looks backward (-Z, forwardVec.z < -0.5)!
    updateArcadeCamera(cam, mode, carState, 1 / 60, rig, 48, { lookBack: true });
    cam.getWorldDirection(forwardVec);
    assert.ok(forwardVec.z < -0.5, `${mode} lookBack view must look backward (-Z), got z=${forwardVec.z.toFixed(3)}`);
  }

  // 2. Mouse Right-Click Free-Look orbits smoothly around car and springs back to 0 on release!
  const orbitCam = new PerspectiveCamera(48, 16 / 9, 0.1, 1000);
  const orbitRig = createCameraRigState();
  updateArcadeCamera(orbitCam, 'chase', carState, 1 / 60, orbitRig, 48, null);
  const baseX = orbitCam.position.x;

  for (let i = 0; i < 30; i += 1) {
    updateArcadeCamera(orbitCam, 'chase', carState, 1 / 60, orbitRig, 48, {
      mouseActive: true, mouseYaw: 1.35, mousePitch: 0.22,
    });
  }
  assert.ok(Math.abs(orbitRig.lookYaw - 1.35) < 0.08, `Expected lookYaw near 1.35, got ${orbitRig.lookYaw}`);
  assert.ok(Math.abs(orbitCam.position.x - baseX) > 3.0, `Expected chase camera to orbit sideways, dx=${Math.abs(orbitCam.position.x - baseX).toFixed(2)}`);

  // Release mouse -> springs smoothly back to 0!
  for (let i = 0; i < 60; i += 1) {
    updateArcadeCamera(orbitCam, 'chase', carState, 1 / 60, orbitRig, 48, {
      mouseActive: false, mouseYaw: 0, mousePitch: 0,
    });
  }
  assert.ok(Math.abs(orbitRig.lookYaw) < 0.05, `Expected lookYaw to spring back near 0, got ${orbitRig.lookYaw}`);

  // 3. Right Stick lookX > 0 (push right) looks RIGHT (-X in car-local when heading=0) in cockpit!
  const stickCam = new PerspectiveCamera(66, 16 / 9, 0.1, 1000);
  const stickRig = createCameraRigState();
  const dir = new Vector3();
  for (let i = 0; i < 25; i += 1) {
    updateArcadeCamera(stickCam, 'cockpit', carState, 1 / 60, stickRig, 48, { lookX: 0.85, lookY: 0, lookBack: false });
  }
  stickCam.getWorldDirection(dir);
  assert.ok(dir.x < -0.4, `Expected Right Stick push RIGHT (lookX=+0.85) in cockpit to look RIGHT (-X), got dir.x=${dir.x.toFixed(3)}`);

  // 4. Cockpit mouse drag right (mouseYaw < 0 from dx > 0) looks RIGHT (-X); drag up (mousePitch < 0 from dy < 0) tilts UP (+Y)!
  const mouseCockpitCam = new PerspectiveCamera(66, 16 / 9, 0.1, 1000);
  const mouseCockpitRig = createCameraRigState();
  const baseDir = new Vector3();
  updateArcadeCamera(mouseCockpitCam, 'cockpit', carState, 1 / 60, mouseCockpitRig, 48, { mouseActive: false });
  mouseCockpitCam.getWorldDirection(baseDir);

  for (let i = 0; i < 30; i += 1) {
    updateArcadeCamera(mouseCockpitCam, 'cockpit', carState, 1 / 60, mouseCockpitRig, 48, {
      mouseActive: true, mouseYaw: -0.7, mousePitch: -0.25,
    });
  }
  mouseCockpitCam.getWorldDirection(dir);
  assert.ok(dir.x < -0.4, `Expected cockpit mouse drag RIGHT (mouseYaw=-0.7) to look RIGHT (-X), got dir.x=${dir.x.toFixed(3)}`);
  assert.ok(dir.y > baseDir.y + 0.12, `Expected cockpit mouse drag UP (mousePitch=-0.25, dy<0) to tilt UP (+Y), got ${dir.y.toFixed(3)} vs base ${baseDir.y.toFixed(3)}`);
});

test('Step 10 Suite 3 — input.js: touch lookBack, activeDevice/glyphFamily tracking & pollMenuInput forwarding', () => {
  const inputCtrl = createInputController({});
  assert.equal(typeof inputCtrl.pollMenuInput, 'function');
  assert.equal(typeof inputCtrl.getActiveDevice, 'function');

  const base = inputCtrl.getInput();
  assert.equal(base.lookBack, false);
  assert.equal(base.activeDevice, 'keyboard');

  inputCtrl.setTouchInput({ throttle: 0.5, lookBack: true });
  const touchSample = inputCtrl.getInput();
  assert.equal(touchSample.lookBack, true);
  assert.equal(touchSample.activeSource, 'touch');
  assert.equal(touchSample.activeDevice, 'touch');

  inputCtrl.clearTouchInput();
  assert.equal(inputCtrl.getInput().lookBack, false);
  inputCtrl.dispose();
});
