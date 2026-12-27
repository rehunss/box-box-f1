import React, { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { CircleGeometry, MeshBasicMaterial } from 'three';
import { applyCar2026Livery, createCar2026, setCar2026Motion } from '../../borrowed/vehicle/model2026.js';

const OLED_UPDATE_INTERVAL = 1 / 15; // ~15 Hz max OLED redraw rate

const SHARED_SHADOW_GEO = new CircleGeometry(1, 18);
const SHARED_SHADOW_MAT = new MeshBasicMaterial({
  color: '#0b0e12',
  transparent: true,
  opacity: 0.34,
  depthWrite: false,
});

const UPRIGHT_KEYS = [
  ['fl', 'front-left-upright', 0.3525],
  ['fr', 'front-right-upright', 0.3525],
  ['rl', 'rear-left-upright', 0.355],
  ['rr', 'rear-right-upright', 0.355],
];

function computeErsFlash(s, elapsedTime) {
  if (s.wallScraping) return 1.0;
  if (s.ersMode === 'harvest') {
    return Math.sin(elapsedTime * 18) >= 0 ? 0.85 : 0.12;
  }
  if (s.ersMode === 'deploy') return 0.3;
  return 0;
}

function applyDamageVisuals(parts, s, elapsedTime) {
  if (!parts) return;
  const isRealistic = s.physicsMode === 'realistic';
  const dmg = isRealistic ? s.damage : null;
  const fw = dmg?.frontWing ?? 0;
  const rw = dmg?.rearWing ?? 0;
  const punctures = dmg?.punctures;
  const speedNorm = Math.min(1, Math.abs(s.speed ?? 0) / 50);

  if (parts.frontWing) {
    if (fw > 30) {
      const k = Math.min(1, (fw - 30) / 70);
      parts.frontWing.position.y = -0.045 * k;
      parts.frontWing.rotation.z = 0.085 * k + Math.sin(elapsedTime * 22) * 0.015 * k * speedNorm;
      parts.frontWing.rotation.x = 0.06 * k;
    } else {
      parts.frontWing.position.y = 0;
      parts.frontWing.rotation.z = 0;
      parts.frontWing.rotation.x = 0;
    }
  }

  if (parts.rearWing) {
    if (rw > 30) {
      const k = Math.min(1, (rw - 30) / 70);
      parts.rearWing.rotation.z = 0.065 * k + Math.sin(elapsedTime * 26) * 0.025 * k * speedNorm;
      parts.rearWing.rotation.x = 0.05 * k;
    } else {
      parts.rearWing.rotation.z = 0;
      parts.rearWing.rotation.x = 0;
    }
  }

  for (let i = 0; i < UPRIGHT_KEYS.length; i += 1) {
    const [key, , baseY] = UPRIGHT_KEYS[i];
    const upright = parts.uprights[i];
    if (!upright) continue;
    if (punctures?.[key]) {
      upright.position.y = baseY - 0.085;
      upright.rotation.z = Math.sin(elapsedTime * 18 + i) * 0.075 * Math.max(0.2, speedNorm);
    } else {
      upright.position.y = baseY;
      upright.rotation.z = 0;
    }
  }
}

function applyCarTransformAndMotion(group, tilt, shadowMesh, car, parts, s, elapsedTime, updateOled) {
  const rx = s.renderX ?? s.x;
  const rz = s.renderZ ?? s.z;
  const rHeading = s.renderHeading ?? s.heading;
  const rPitch = s.renderPitch ?? s.pitch ?? 0;
  const rRoll = s.renderRoll ?? s.roll ?? 0;
  const jackLift = s.pitJackLift ?? 0;
  const liftY = jackLift * 0.16;

  group.position.set(rx, (s.y ?? 0) + 0.005 + liftY, rz);
  group.rotation.y = rHeading;

  if (tilt) {
    tilt.rotation.x = rPitch;
    tilt.rotation.z = rRoll;
  }

  if (shadowMesh) {
    shadowMesh.position.y = 0.008 - liftY;
  }

  setCar2026Motion(car, s.wheelRad ?? 0, s.steerAngle ?? 0, {
    activeAero: s.activeAero ?? 0,
    ersFlash: computeErsFlash(s, elapsedTime),
    gear: s.gear ?? 1,
    speed: Math.round(Math.abs(s.speed ?? 0) * 3.6),
    rpm: s.rpm ?? 0.18,
    ers: s.ers ?? 1,
    updateOled,
  });

  applyDamageVisuals(parts, s, elapsedTime);
}

export const Car2026Rig = React.memo(function Car2026Rig({
  stateRef,
  carState,
  team = 'ferrari',
  number,
  compound = 'soft',
  tCamColor,
  enableSteeringOled = true,
  isCockpitView = false,
  castShadow = true,
}) {
  const groupRef = useRef(null);
  const tiltRef = useRef(null);
  const shadowRef = useRef(null);
  const didMountRef = useRef(false);
  const oledTimerRef = useRef(OLED_UPDATE_INTERVAL);
  const lastAppliedCompoundRef = useRef(compound);

  const car = useMemo(() => {
    const built = createCar2026({ team, number, compound, enableSteeringOled });
    if (tCamColor) {
      applyCar2026Livery(built, { team, number, compound, tCamColor });
    }
    if (!castShadow) {
      built.traverse((obj) => {
        if (obj.isMesh) obj.castShadow = false;
      });
    }
    return built;
  }, []);

  const damageParts = useMemo(() => ({
    frontWing: car.getObjectByName('front-wing'),
    rearWing: car.getObjectByName('rear-wing'),
    uprights: UPRIGHT_KEYS.map(([, name]) => car.getObjectByName(name)),
  }), [car]);

  useEffect(() => {
    if (!didMountRef.current) {
      didMountRef.current = true;
      return;
    }
    const s = carState ?? stateRef?.current;
    const fitted = s?.compound ?? compound;
    lastAppliedCompoundRef.current = fitted;
    applyCar2026Livery(car, { team, number, compound: fitted, tCamColor });
  }, [car, carState, stateRef, team, number, compound, tCamColor]);

  useEffect(() => {
    const driverObj = car.getObjectByName('driver');
    if (driverObj) driverObj.visible = !isCockpitView;
    const headrest = car.getObjectByName('cockpit-headrest');
    if (headrest) headrest.visible = !isCockpitView;
    const dorsalPod = car.getObjectByName('halo-dorsal-pod');
    if (dorsalPod) dorsalPod.visible = !isCockpitView;

    const pillar = car.getObjectByName('halo-front-pillar');
    if (pillar) {
      // Scale ONLY X in Cockpit Cam (never Z!) so both ends stay cleanly bolted to nose & halo hoop
      if (isCockpitView) {
        pillar.scale.set(0.28, 1.03, 1.0);
      } else {
        pillar.scale.set(1, 1, 1);
      }
    }
  }, [car, isCockpitView]);

  useLayoutEffect(() => {
    const group = groupRef.current;
    const s = carState ?? stateRef?.current;
    if (!group || !s) return;
    lastAppliedCompoundRef.current = s.compound ?? compound;
    applyCarTransformAndMotion(group, tiltRef.current, shadowRef.current, car, damageParts, s, 0, enableSteeringOled);
  }, [car, damageParts, carState, stateRef, compound, enableSteeringOled]);

  useFrame(({ clock }, delta) => {
    const group = groupRef.current;
    const s = carState ?? stateRef?.current;
    if (!group || !s) return;

    const liveCompound = s.compound ?? compound;
    if (liveCompound !== lastAppliedCompoundRef.current) {
      lastAppliedCompoundRef.current = liveCompound;
      applyCar2026Livery(car, { team, number, compound: liveCompound, tCamColor });
    }

    let updateOled = false;
    if (enableSteeringOled) {
      oledTimerRef.current += Math.min(delta, 0.1);
      if (oledTimerRef.current >= OLED_UPDATE_INTERVAL) {
        oledTimerRef.current = 0;
        updateOled = true;
      }
    }

    applyCarTransformAndMotion(group, tiltRef.current, shadowRef.current, car, damageParts, s, clock.elapsedTime, updateOled);
  });

  return (
    <group ref={groupRef} name={enableSteeringOled ? 'player-car-2026' : `ai-car-${team}`}>
      {!castShadow && (
        <mesh
          ref={shadowRef}
          geometry={SHARED_SHADOW_GEO}
          material={SHARED_SHADOW_MAT}
          rotation={[-Math.PI / 2, 0, 0]}
          position={[0, 0.008, -0.05]}
          scale={[1.05, 2.65, 1]}
          renderOrder={1}
        />
      )}
      <group ref={tiltRef} name="car-suspension-tilt">
        <primitive object={car} />
      </group>
    </group>
  );
});

export default Car2026Rig;
