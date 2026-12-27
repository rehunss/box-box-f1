import {
  BoxGeometry, CanvasTexture, CylinderGeometry, Group, Mesh,
  MeshStandardMaterial, PlaneGeometry, SRGBColorSpace,
} from 'three';

const LED_COLORS = [
  '#2ee66b', '#2ee66b', '#2ee66b',
  '#ff3b30', '#ff3b30', '#ff3b30',
  '#38bdf8', '#38bdf8', '#38bdf8',
];

function drawDashCanvas(ctx, { gear = 7, speed = 312, isX = 0, ersPct = 80 }) {
  ctx.fillStyle = '#0d141c';
  ctx.fillRect(0, 0, 512, 256);

  // Top mode bar: X-MODE (Straight) vs Z-MODE (Corner)
  ctx.fillStyle = isX ? '#28e66e' : '#38bdf8';
  ctx.fillRect(14, 14, 214, 44);
  ctx.fillStyle = '#0b1218';
  ctx.font = '900 21px "Bahnschrift", "Arial Narrow", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(isX ? 'X-MODE · LOW DRAG' : 'Z-MODE · CORNER', 121, 43);

  // ERS battery bar
  ctx.fillStyle = '#1e2936';
  ctx.fillRect(244, 14, 254, 44);
  ctx.fillStyle = ersPct > 25 ? '#f5c842' : '#ff3b30';
  ctx.fillRect(248, 18, Math.round(246 * (ersPct / 100)), 36);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 24px "Bahnschrift", Arial, sans-serif';
  ctx.fillText(`ERS ${ersPct}%`, 371, 44);

  // Central gear readout
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 132px "Bahnschrift", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(String(gear), 256, 186);

  // Speed left + delta right
  ctx.font = '700 42px "Bahnschrift", Arial, sans-serif';
  ctx.fillStyle = '#94a8bc';
  ctx.fillText(`${speed}`, 96, 165);
  ctx.font = '700 22px "Bahnschrift", Arial, sans-serif';
  ctx.fillText('KM/H', 96, 198);

  ctx.fillStyle = '#28e66e';
  ctx.font = '700 36px "Bahnschrift", Arial, sans-serif';
  ctx.fillText('-0.24', 416, 172);
  ctx.fillStyle = '#94a8bc';
  ctx.font = '700 20px "Bahnschrift", Arial, sans-serif';
  ctx.fillText('DELTA', 416, 200);
}

function createWheelDashSurface() {
  if (typeof document === 'undefined') {
    return { canvas: null, ctx: null, texture: null };
  }
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return { canvas, ctx, texture };
}

/**
 * Pure Three.js 2026 Carbon Butterfly F1 Steering Wheel (OLED facing +Z in local space).
 * Shared directly between the main 2026 F1 Car cockpit and standalone <SteeringWheelV2 />.
 */
export function createSteeringWheel2026({
  gear = 7,
  speed = 312,
  rpm = 0.82,
  activeAero = 0,
  ers = 0.78,
  radioPress = 0,
} = {}) {
  const root = new Group();
  root.name = 'steering-wheel-v2';

  const carbonMat = new MeshStandardMaterial({ color: '#1f252d', roughness: 0.42, metalness: 0.28 });
  const darkMat = new MeshStandardMaterial({ color: '#171c22', roughness: 0.48 });
  const gripMat = new MeshStandardMaterial({ color: '#252a32', roughness: 0.88 });
  const hubMat = new MeshStandardMaterial({ color: '#3c444f', roughness: 0.35, metalness: 0.60 });

  // Main Carbon Butterfly Chassis
  const body = new Mesh(new BoxGeometry(0.255, 0.132, 0.028), carbonMat);
  body.name = 'wheel-chassis';
  body.castShadow = true;
  root.add(body);

  // Top Brow Hood over OLED
  const brow = new Mesh(new BoxGeometry(0.165, 0.018, 0.036), darkMat);
  brow.position.set(0, 0.072, 0.008);
  root.add(brow);

  // Live OLED Telemetry Display (facing +Z) with a single reusable per-wheel canvas & texture
  const { canvas: dashCanvas, ctx: dashCtx, texture: dashTex } = createWheelDashSurface();
  const oledMat = new MeshStandardMaterial({
    color: dashTex ? '#ffffff' : '#182b3a',
    map: dashTex,
    emissive: dashTex ? '#ffffff' : '#1a4256',
    emissiveMap: dashTex,
    emissiveIntensity: 0.78,
    roughness: 0.25,
  });
  const oled = new Mesh(new PlaneGeometry(0.135, 0.068), oledMat);
  oled.name = 'wheel-oled-display';
  oled.position.set(0, 0.018, 0.0155);
  root.add(oled);

  // 9-LED Shift Light Bar
  const ledMeshes = [];
  LED_COLORS.forEach((col, i) => {
    const m = new Mesh(
      new BoxGeometry(0.010, 0.009, 0.006),
      new MeshStandardMaterial({ color: '#262d36', emissive: '#000000', emissiveIntensity: 0 }),
    );
    m.name = `shift-led-${i}`;
    m.position.set((i - 4) * 0.0145, 0.058, 0.017);
    root.add(m);
    ledMeshes.push(m);
  });

  // 3 Colour-Coded Lower Rotary Dials (Brake Bias / Diff / Strat)
  [
    { x: -0.048, color: '#ff4842' },
    { x: 0.0, color: '#f5c842' },
    { x: 0.048, color: '#38bdf8' },
  ].forEach(d => {
    const dial = new Mesh(
      new CylinderGeometry(0.014, 0.015, 0.012, 12),
      new MeshStandardMaterial({ color: d.color, roughness: 0.38 }),
    );
    dial.rotation.x = Math.PI / 2;
    dial.position.set(d.x, -0.040, 0.018);
    root.add(dial);
  });

  // 4 Tactile Push Buttons (RADIO, X-AERO, OVERTAKE, PIT)
  const radioBtn = new Mesh(
    new CylinderGeometry(0.009, 0.009, 0.010, 12),
    new MeshStandardMaterial({ color: '#ff3b30', emissive: '#ff3b30', emissiveIntensity: 0.45 }),
  );
  radioBtn.rotation.x = Math.PI / 2;
  radioBtn.position.set(-0.095, 0.036, 0.017);
  root.add(radioBtn);

  const aeroBtn = new Mesh(
    new CylinderGeometry(0.009, 0.009, 0.010, 12),
    new MeshStandardMaterial({ color: '#2ee66b', emissive: '#2ee66b', emissiveIntensity: 0.45 }),
  );
  aeroBtn.rotation.x = Math.PI / 2;
  aeroBtn.position.set(-0.095, 0.004, 0.017);
  root.add(aeroBtn);

  [
    { x: 0.095, y: 0.036, color: '#f5c842' },
    { x: 0.095, y: 0.004, color: '#38bdf8' },
  ].forEach(b => {
    const btn = new Mesh(
      new CylinderGeometry(0.009, 0.009, 0.010, 12),
      new MeshStandardMaterial({ color: b.color, emissive: b.color, emissiveIntensity: 0.45 }),
    );
    btn.rotation.x = Math.PI / 2;
    btn.position.set(b.x, b.y, 0.017);
    root.add(btn);
  });

  // Sculpted Matte Alcantara Grips + Rear Carbon Shift Paddles
  for (const side of [-1, 1]) {
    const grip = new Mesh(new CylinderGeometry(0.020, 0.022, 0.132, 14), gripMat);
    grip.position.set(side * 0.132, -0.004, 0);
    grip.castShadow = true;
    root.add(grip);

    const paddle = new Mesh(new BoxGeometry(0.058, 0.024, 0.006), darkMat);
    paddle.position.set(side * 0.092, 0.016, -0.024);
    paddle.rotation.y = side * 0.15;
    root.add(paddle);
  }

  // Quick-Release Column Hub
  const hub = new Mesh(new CylinderGeometry(0.032, 0.036, 0.068, 16), hubMat);
  hub.rotation.x = Math.PI / 2;
  hub.position.set(0, 0, -0.045);
  root.add(hub);

  root.userData.dashCanvas = dashCanvas;
  root.userData.dashCtx = dashCtx;
  root.userData.dashTexture = dashTex;
  root.userData.steeringParts = {
    oledMat,
    ledMeshes,
    radioBtn,
    aeroBtn,
    dashCanvas,
    dashCtx,
    dashTexture: dashTex,
    lastKey: '',
  };
  updateSteeringWheel2026(root, { gear, speed, rpm, activeAero, ers, radioPress });
  return root;
}

/**
 * Updates OLED telemetry, 9-LED shift bar, and tactile button positions on an existing wheel.
 */
export function updateSteeringWheel2026(wheel, {
  gear = 7,
  speed = 312,
  rpm = 0.82,
  activeAero = 0,
  ers = 0.78,
  radioPress = 0,
} = {}) {
  if (!wheel?.userData?.steeringParts) return;
  const parts = wheel.userData.steeringParts;
  const { ledMeshes, radioBtn, aeroBtn, dashCtx, dashTexture } = parts;

  const isX = activeAero > 0.5 ? 1 : 0;
  const ersPct = Math.round(Math.max(0, Math.min(1, ers)) * 20) * 5;
  const qSpeed = Math.round((Number.isFinite(speed) ? speed : 0) / 2) * 2;
  const key = `${gear}:${qSpeed}:${isX}:${ersPct}`;
  if (key !== parts.lastKey) {
    if (dashCtx && dashTexture) {
      drawDashCanvas(dashCtx, { gear, speed: qSpeed, isX, ersPct });
      dashTexture.needsUpdate = true;
    }
    parts.lastKey = key;
  }

  const litCount = Math.round(Math.max(0, Math.min(1, rpm)) * LED_COLORS.length);
  ledMeshes.forEach((m, i) => {
    const on = i < litCount;
    m.material.color.set(on ? LED_COLORS[i] : '#262d36');
    m.material.emissive.set(on ? LED_COLORS[i] : '#000000');
    m.material.emissiveIntensity = on ? 2.2 : 0;
  });

  radioBtn.position.z = 0.017 - Math.max(0, Math.min(1, radioPress)) * 0.004;
  aeroBtn.position.z = 0.017 - isX * 0.004;
}
