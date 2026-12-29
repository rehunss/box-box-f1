import { Vector3 } from 'three';

export const CAMERA_MODES = ['chase', 'tcam', 'cockpit', 'arcade'];

export const CAMERA_LABELS = {
  chase: 'CHASE CAM',
  tcam: 'T-CAM',
  cockpit: 'COCKPIT',
  arcade: 'ELEVATED',
};

const _targetPos = new Vector3();
const _targetLook = new Vector3();
const _renderPos = new Vector3();
const _renderLook = new Vector3();
const _rumble = new Vector3();
const _up = new Vector3();

function wrapAngle(rad) {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function expAlpha(lambda, dt) {
  return 1 - Math.exp(-lambda * dt);
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function getRenderPose(carState) {
  return {
    x: carState.renderX ?? carState.x ?? 0,
    y: carState.y ?? 0,
    z: carState.renderZ ?? carState.z ?? 0,
    heading: carState.renderHeading ?? carState.heading ?? 0,
    pitch: carState.renderPitch ?? carState.pitch ?? 0,
    roll: carState.renderRoll ?? carState.roll ?? 0,
  };
}

/**
 * Converts car-local coordinates into Three.js world space.
 * +Z is forward: (sin(heading), 0, cos(heading))
 * +X is left:    (cos(heading), 0, -sin(heading))
 */
function fromCarLocal(out, pose, lx, ly, lz, heading = pose.heading) {
  const sinH = Math.sin(heading);
  const cosH = Math.cos(heading);
  return out.set(
    pose.x + lx * cosH + lz * sinH,
    pose.y + ly,
    pose.z - lx * sinH + lz * cosH,
  );
}

/**
 * Converts car-local coordinates applying the exact same Euler XYZ (pitch, roll)
 * used on the car's inner suspension tilt group, then Y-heading rotation.
 */
function fromCarLocalTilted(out, pose, lx, ly, lz) {
  const cp = Math.cos(pose.pitch);
  const sp = Math.sin(pose.pitch);
  const cr = Math.cos(pose.roll);
  const sr = Math.sin(pose.roll);

  // Rotate around Z (roll) then X (pitch) matching Three.js default Euler XYZ order on tiltRef
  const rx = lx * cr - ly * sr;
  const ry0 = lx * sr + ly * cr;
  const ry = ry0 * cp - lz * sp;
  const rz = ry0 * sp + lz * cp;

  const sinH = Math.sin(pose.heading);
  const cosH = Math.cos(pose.heading);
  return out.set(
    pose.x + rx * cosH + rz * sinH,
    pose.y + ry,
    pose.z - rx * sinH + rz * cosH,
  );
}

export function createCameraRigState() {
  return {
    initialized: false,
    needsSnap: true,
    lastMode: null,
    lastCarX: 0,
    lastCarZ: 0,
    followHeading: 0,
    smoothSteer: 0,
    smoothSlip: 0,
    smoothApexYaw: 0,
    lookYaw: 0,
    lookPitch: 0,
    lookBackActive: false,
    position: new Vector3(),
    lookAt: new Vector3(),
    fov: 48,
    rumblePhase: 0,
    trauma: 0,
    traumaPhase: 0,
    lastImpactSeq: 0,
    wasWallScraping: false,
  };
}

export function addCameraTrauma(rigState, amount = 0.45) {
  if (!rigState || !Number.isFinite(amount)) return;
  rigState.trauma = clamp((rigState.trauma ?? 0) + Math.max(0, amount), 0, 1);
}

export function snapCameraRig(rigState) {
  if (rigState) {
    rigState.needsSnap = true;
  }
}

function computeRumble(out, carState, dt, rigState, scale) {
  const speed = Math.abs(carState.speed ?? 0);
  let ampX = 0;
  let ampY = 0;
  let ampZ = 0;
  let freq = 28;

  if (carState.wallScraping) {
    ampX = 0.068;
    ampY = 0.054;
    ampZ = 0.028;
    freq = 64;
  } else if (carState.surface === 'gravel') {
    ampX = 0.042;
    ampY = 0.058;
    ampZ = 0.024;
    freq = 19;
  } else if (carState.surface === 'grass' || carState.surface === 'offtrack') {
    ampX = 0.024;
    ampY = 0.032;
    ampZ = 0.013;
    freq = 30;
  } else if (carState.surface === 'kerb') {
    ampX = 0.012;
    ampY = 0.022;
    ampZ = 0.007;
    freq = 52;
  } else {
    // ZERO rumble on 'asphalt' and 'runoff'
    return out.set(0, 0, 0);
  }

  const speedFactor = Math.min(1, speed / 20);
  const mult = speedFactor * scale;
  if (mult <= 0.0001) {
    return out.set(0, 0, 0);
  }

  rigState.rumblePhase += dt * freq;
  const p = rigState.rumblePhase;
  return out.set(
    Math.sin(p * 1.73) * ampX * mult,
    (Math.sin(p * 2.41) * 0.72 + Math.cos(p * 3.17) * 0.28) * ampY * mult,
    Math.cos(p * 1.37) * ampZ * mult,
  );
}

export function updateArcadeCamera(camera, mode, carState, dt, rigState, baseFov = 48, lookInput = null) {
  if (!camera || !carState || !rigState) return;

  const safeBaseFov = Number.isFinite(baseFov) ? clamp(baseFov, 36, 76) : 48;
  const pose = getRenderPose(carState);
  const isPitStopCam = carState.pitPhase === 'servicing' || carState.pitPhase === 'releasing';
  const activeMode = isPitStopCam ? 'pitstop' : (CAMERA_LABELS[mode] ? mode : 'chase');
  const clampedDt = Math.min(Math.max(dt || 0, 0), 0.1);
  const speed = Math.abs(carState.speed ?? 0);
  const speedNorm = Math.min(1, speed / 95);

  const lookBackRequested = Boolean(lookInput?.lookBack) && !isPitStopCam;
  const lookBackChanged = rigState.lookBackActive !== lookBackRequested;
  rigState.lookBackActive = lookBackRequested;

  const dx = pose.x - rigState.lastCarX;
  const dz = pose.z - rigState.lastCarZ;
  const teleported = rigState.initialized && (dx * dx + dz * dz > 25 * 25);
  const modeChanged = rigState.lastMode !== activeMode;
  const isPitTransition = isPitStopCam || rigState.lastMode === 'pitstop';
  const shouldSnap = !rigState.initialized || rigState.needsSnap || teleported || lookBackChanged || (modeChanged && !isPitTransition);

  const rawSteer = carState.steerAngle ?? 0;
  const rawSlip = clamp(carState.slipAngle ?? 0, -0.55, 0.55);

  if (shouldSnap) {
    rigState.followHeading = pose.heading;
    rigState.smoothSteer = rawSteer;
    rigState.smoothSlip = rawSlip;
  } else {
    const inputSmooth = expAlpha(8.0, clampedDt);
    rigState.smoothSteer += (rawSteer - rigState.smoothSteer) * inputSmooth;
    rigState.smoothSlip += (rawSlip - rigState.smoothSlip) * inputSmooth;
  }

  // Smooth mouse right-click free-look & right-stick look-around
  const isCockpit = activeMode === 'cockpit';
  const isOnboard = activeMode === 'cockpit' || activeMode === 'tcam';
  const mouseActive = Boolean(lookInput?.mouseActive) && !isPitStopCam && !lookBackRequested;
  const rawLookX = Number.isFinite(lookInput?.lookX) ? lookInput.lookX : 0;
  const rawLookY = Number.isFinite(lookInput?.lookY) ? lookInput.lookY : 0;
  const stickActive = !mouseActive && !isPitStopCam && !lookBackRequested && (Math.abs(rawLookX) > 0.04 || Math.abs(rawLookY) > 0.04);

  let targetLookYaw = 0;
  let targetLookPitch = 0;
  if (mouseActive) {
    const mYaw = Number.isFinite(lookInput?.mouseYaw) ? lookInput.mouseYaw : 0;
    const mPitch = Number.isFinite(lookInput?.mousePitch) ? lookInput.mousePitch : 0;
    targetLookYaw = isCockpit ? clamp(mYaw, -1.30, 1.30) : clamp(mYaw, -2.65, 2.65);
    targetLookPitch = isCockpit ? clamp(mPitch, -0.25, 0.35) : clamp(mPitch, -0.22, 0.65);
  } else if (stickActive) {
    targetLookYaw = Math.abs(rawLookX) > 0.04 ? -rawLookX * (isCockpit ? 1.15 : 1.65) : 0;
    targetLookPitch = Math.abs(rawLookY) > 0.04
      ? (isOnboard ? clamp(rawLookY * 0.28, -0.30, 0.18) : clamp(rawLookY * 0.28, -0.18, 0.30))
      : 0;
  }

  if (lookBackRequested || isPitStopCam) {
    rigState.lookYaw = 0;
    rigState.lookPitch = 0;
  } else if (shouldSnap || clampedDt <= 0) {
    rigState.lookYaw = targetLookYaw;
    rigState.lookPitch = targetLookPitch;
  } else {
    const lookLambda = (mouseActive || stickActive) ? 14.0 : 8.5;
    const alpha = expAlpha(lookLambda, clampedDt);
    rigState.lookYaw += (targetLookYaw - rigState.lookYaw) * alpha;
    rigState.lookPitch += (targetLookPitch - rigState.lookPitch) * alpha;
    if (!mouseActive && !stickActive && Math.abs(rigState.lookYaw) < 0.001) rigState.lookYaw = 0;
    if (!mouseActive && !stickActive && Math.abs(rigState.lookPitch) < 0.001) rigState.lookPitch = 0;
  }

  let targetFov = safeBaseFov;
  let rumbleScale = 1.0;
  _up.set(0, 1, 0);

  if (lookBackRequested) {
    // Instant crisp 180-degree rearview (snaps cleanly with zero slow spin-around)
    if (activeMode === 'cockpit') {
      fromCarLocalTilted(_targetPos, pose, 0, 1.26, -0.45);
      fromCarLocalTilted(_targetLook, pose, 0, 0.92, -28);
      targetFov = 62;
      rumbleScale = 0.25;
    } else if (activeMode === 'tcam') {
      fromCarLocalTilted(_targetPos, pose, 0, 1.38, -0.35);
      fromCarLocalTilted(_targetLook, pose, 0, 0.90, -28);
      targetFov = 60;
      rumbleScale = 0.35;
    } else if (activeMode === 'arcade') {
      fromCarLocal(_targetPos, pose, 0, 9.5, 13.5, pose.heading);
      fromCarLocal(_targetLook, pose, 0, 0.8, -14, pose.heading);
      targetFov = 44;
      rumbleScale = 0.25;
    } else {
      fromCarLocal(_targetPos, pose, 0, 2.25, 6.2, pose.heading);
      fromCarLocal(_targetLook, pose, 0, 0.95, -24, pose.heading);
      targetFov = safeBaseFov + speedNorm * 8;
      rumbleScale = 0.65;
    }
    rigState.position.copy(_targetPos);
    rigState.lookAt.copy(_targetLook);
    rigState.fov = targetFov;
    rigState.followHeading = pose.heading;
  } else if (activeMode === 'pitstop') {
    // Iconic 3/4 pit-box angle: ~5.8m front-left-outside of car, 2.6m high, looking across
    // the car, pit crew, and directly into the illuminated team garage fascia (which is at -X / right side).
    fromCarLocal(_targetPos, pose, 4.4, 2.6, 3.8, pose.heading);
    fromCarLocal(_targetLook, pose, -1.2, 1.05, -0.2, pose.heading);
    targetFov = 44;
    rumbleScale = 0.0;

    if (shouldSnap) {
      rigState.position.copy(_targetPos);
      rigState.lookAt.copy(_targetLook);
      rigState.fov = targetFov;
    } else {
      const posAlpha = expAlpha(5.2, clampedDt);
      const lookAlpha = expAlpha(6.0, clampedDt);
      rigState.position.lerp(_targetPos, posAlpha);
      rigState.lookAt.lerp(_targetLook, lookAlpha);
      rigState.fov += (targetFov - rigState.fov) * expAlpha(5.0, clampedDt);
    }
    rigState.followHeading = pose.heading;
  } else if (activeMode === 'tcam') {
    fromCarLocalTilted(_targetPos, pose, 0, 1.38, -0.52);
    fromCarLocalTilted(_targetLook, pose, 0, 0.86, 30);
    targetFov = 60;
    rumbleScale = 0.45;

    rigState.position.copy(_targetPos);
    rigState.lookAt.copy(_targetLook);
    rigState.fov = targetFov;
  } else if (activeMode === 'cockpit') {
    fromCarLocalTilted(_targetPos, pose, 0, 0.765, -0.10);
    fromCarLocalTilted(_targetLook, pose, 0, 0.55, 18);
    const cr = Math.cos(pose.roll);
    const sr = Math.sin(pose.roll);
    const cp = Math.cos(pose.pitch);
    const sp = Math.sin(pose.pitch);
    const ux = -sr;
    const uy = cr * cp;
    const uz = cr * sp;
    const sinH = Math.sin(pose.heading);
    const cosH = Math.cos(pose.heading);
    _up.set(ux * cosH + uz * sinH, uy, -ux * sinH + uz * cosH).normalize();

    targetFov = 66;
    rumbleScale = 0.25;

    rigState.position.copy(_targetPos);
    rigState.lookAt.copy(_targetLook);
    rigState.fov = targetFov;
  } else if (activeMode === 'arcade') {
    if (!shouldSnap) {
      const headingDelta = wrapAngle(pose.heading - rigState.followHeading);
      rigState.followHeading = wrapAngle(rigState.followHeading + headingDelta * expAlpha(5.2, clampedDt));
    }

    fromCarLocal(_targetPos, pose, 0, 11.0, -15.0, rigState.followHeading);
    fromCarLocal(_targetLook, pose, 0, 0.8, 9.0, rigState.followHeading);
    targetFov = 42;
    rumbleScale = 0.35;

    if (shouldSnap) {
      rigState.position.copy(_targetPos);
      rigState.lookAt.copy(_targetLook);
      rigState.fov = targetFov;
    } else {
      const posAlpha = expAlpha(7.5, clampedDt);
      const lookAlpha = expAlpha(10.0, clampedDt);
      rigState.position.lerp(_targetPos, posAlpha);
      rigState.lookAt.lerp(_targetLook, lookAlpha);
      rigState.fov += (targetFov - rigState.fov) * expAlpha(6.0, clampedDt);
    }
  } else {
    if (!shouldSnap) {
      const headingDelta = wrapAngle(pose.heading - rigState.followHeading);
      const headingLambda = 7.4 - speedNorm * 1.4;
      rigState.followHeading = wrapAngle(rigState.followHeading + headingDelta * expAlpha(headingLambda, clampedDt));
    }

    const steerLagX = -rigState.smoothSteer * (0.40 + speedNorm * 0.45);
    const driftSwingX = rigState.smoothSlip * (1.35 + speedNorm * 0.95);
    const backDist = 7.4 + speedNorm * 0.45;
    const height = 2.65 - speedNorm * 0.12;
    const lookAhead = 8.0 + speedNorm * 4.5;

    fromCarLocal(_targetPos, pose, steerLagX + driftSwingX, height, -backDist, rigState.followHeading);
    fromCarLocal(_targetLook, pose, rigState.smoothSlip * 0.45, 1.05, lookAhead, pose.heading);

    const ersFovBoost = carState.ersMode === 'deploy' ? 4.5 : 0;
    const aeroFovBoost = (carState.activeAero ?? 0) > 0.5 ? 2.5 : 0;
    const slipFovBoost = clamp(carState.slipstream ?? 0, 0, 1) * 2.2;
    targetFov = safeBaseFov + speedNorm * 12 + ersFovBoost + aeroFovBoost + slipFovBoost;
    rumbleScale = 1.0;

    if (shouldSnap) {
      rigState.position.copy(_targetPos);
      rigState.lookAt.copy(_targetLook);
      rigState.fov = targetFov;
    } else {
      const posAlpha = expAlpha(11.5, clampedDt);
      const lookAlpha = expAlpha(14.5, clampedDt);
      rigState.position.lerp(_targetPos, posAlpha);
      rigState.lookAt.lerp(_targetLook, lookAlpha);
      rigState.fov += (targetFov - rigState.fov) * expAlpha(6.0, clampedDt);
    }
  }

  // Apply free-look orbit (exterior chase/arcade) or head-look rotation (cockpit/tcam)
  // onto scratch vectors ONLY so rigState.position/lookAt stay un-orbited (no compounding spin!).
  _renderPos.copy(rigState.position);
  _renderLook.copy(rigState.lookAt);

  if (!lookBackRequested && !isPitStopCam && (Math.abs(rigState.lookYaw) > 0.002 || Math.abs(rigState.lookPitch) > 0.002)) {
    if (isOnboard) {
      const eyeX = _renderPos.x;
      const eyeY = _renderPos.y;
      const eyeZ = _renderPos.z;
      const dxLook = _renderLook.x - eyeX;
      const dyLook = _renderLook.y - eyeY;
      const dzLook = _renderLook.z - eyeZ;
      const horiz = Math.hypot(dxLook, dzLook);
      const dist = Math.hypot(dxLook, dyLook, dzLook);
      const baseYaw = Math.atan2(dxLook, dzLook);
      const basePitch = Math.atan2(dyLook, Math.max(0.001, horiz));
      const yaw = baseYaw + rigState.lookYaw;
      // Subtract lookPitch in onboard mode so mouse UP (dy < 0 => lookPitch < 0) tilts view UP
      const pitch = clamp(basePitch - rigState.lookPitch, -0.55, 0.55);
      const cosP = Math.cos(pitch);
      _renderLook.set(
        eyeX + Math.sin(yaw) * cosP * dist,
        eyeY + Math.sin(pitch) * dist,
        eyeZ + Math.cos(yaw) * cosP * dist,
      );
    } else {
      // Orbit around car center (pose.x, pose.y + 1.15, pose.z) keeping car centered in frame
      const pivotX = pose.x;
      const pivotY = pose.y + 1.15;
      const pivotZ = pose.z;
      const ox = _renderPos.x - pivotX;
      const oy = _renderPos.y - pivotY;
      const oz = _renderPos.z - pivotZ;
      const horiz = Math.hypot(ox, oz);
      const radius = Math.max(2.0, Math.hypot(ox, oy, oz));
      const baseYaw = Math.atan2(ox, oz);
      const basePitch = Math.atan2(oy, Math.max(0.001, horiz));
      const yaw = baseYaw + rigState.lookYaw;
      const pitch = clamp(basePitch + rigState.lookPitch, 0.04, 1.18);
      const cosP = Math.cos(pitch);
      _renderPos.set(
        pivotX + Math.sin(yaw) * cosP * radius,
        pivotY + Math.sin(pitch) * radius,
        pivotZ + Math.cos(yaw) * cosP * radius,
      );
      _renderLook.set(pivotX, pivotY, pivotZ);
    }
  }

  // Apply Apex Look-Ahead (±3.5° / 0.06 rad smooth horizontal bias) in chase/cockpit/tcam
  const apexEligible = !lookBackRequested && !isPitStopCam && (activeMode === 'chase' || activeMode === 'cockpit' || activeMode === 'tcam');
  const apexSpeedFactor = clamp(speed / 35, 0, 1);
  const targetApexYaw = apexEligible
    ? clamp(rigState.smoothSteer * 0.28, -0.06, 0.06) * apexSpeedFactor
    : 0;
  if (shouldSnap || clampedDt <= 0) {
    rigState.smoothApexYaw = targetApexYaw;
  } else {
    rigState.smoothApexYaw = (rigState.smoothApexYaw ?? 0) + (targetApexYaw - (rigState.smoothApexYaw ?? 0)) * expAlpha(7.5, clampedDt);
  }
  if (Math.abs(rigState.smoothApexYaw) > 0.0005) {
    const eyeX = _renderPos.x;
    const eyeZ = _renderPos.z;
    const lx = _renderLook.x - eyeX;
    const lz = _renderLook.z - eyeZ;
    const cosA = Math.cos(rigState.smoothApexYaw);
    const sinA = Math.sin(rigState.smoothApexYaw);
    // Rotate lookAt horizontally around camera eye (+steer => look toward corner apex)
    _renderLook.x = eyeX + lx * cosA + lz * sinA;
    _renderLook.z = eyeZ - lx * sinA + lz * cosA;
  }

  const reducedMotionScale = lookInput?.reducedMotion ? 0.2 : 1.0;
  computeRumble(_rumble, carState, clampedDt, rigState, rumbleScale * reducedMotionScale);

  // Quadratic impact camera trauma (shake = trauma^2) on crashes & sudden wall hits
  const impactEvt = carState.damage?.lastImpactEvent;
  if (impactEvt && Number.isFinite(impactEvt.seq) && impactEvt.seq > (rigState.lastImpactSeq ?? 0)) {
    rigState.lastImpactSeq = impactEvt.seq;
    const sev = clamp(impactEvt.severity ?? 0.5, 0.15, 1.0);
    addCameraTrauma(rigState, 0.35 + sev * 0.55);
  }
  const scrapingNow = Boolean(carState.wallScraping);
  if (scrapingNow && !rigState.wasWallScraping && Math.abs(carState.speed ?? 0) > 16) {
    addCameraTrauma(rigState, 0.28);
  }
  rigState.wasWallScraping = scrapingNow;

  if ((rigState.trauma ?? 0) > 0.001) {
    rigState.trauma = Math.max(0, rigState.trauma - clampedDt * 2.6);
    rigState.traumaPhase = (rigState.traumaPhase ?? 0) + clampedDt * 58;
    const shake = rigState.trauma * rigState.trauma * (isOnboard ? 0.45 : 1.0) * reducedMotionScale;
    const tp = rigState.traumaPhase;
    _rumble.x += Math.sin(tp * 1.91) * 0.22 * shake;
    _rumble.y += (Math.sin(tp * 2.73) * 0.7 + Math.cos(tp * 3.41) * 0.3) * 0.18 * shake;
    _rumble.z += Math.cos(tp * 1.47) * 0.12 * shake;
  }

  camera.up.copy(_up);
  camera.position.copy(_renderPos).add(_rumble);
  camera.lookAt(
    _renderLook.x + _rumble.x * 0.35,
    _renderLook.y + _rumble.y * 0.35,
    _renderLook.z + _rumble.z * 0.35,
  );

  if (shouldSnap || Math.abs(camera.fov - rigState.fov) > 0.01) {
    camera.fov = rigState.fov;
    camera.updateProjectionMatrix();
  }

  rigState.initialized = true;
  rigState.needsSnap = false;
  rigState.lastMode = activeMode;
  rigState.lastCarX = pose.x;
  rigState.lastCarZ = pose.z;
}
