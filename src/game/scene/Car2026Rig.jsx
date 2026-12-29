import React, { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { CircleGeometry, MeshBasicMaterial } from 'three';
import { applyCar2026Livery, createCar2026, setCar2026Motion } from '../../borrowed/vehicle/model2026.js';
import { disposeObject3D } from './disposeUtils.js';

const OLED_UPDATE_INTERVAL = 1 / 15; // ~15 Hz max OLED redraw rate
const FLY_OFF_DURATION = 1.3;

const SHARED_SHADOW_GEO = new CircleGeometry(1, 18);
const SHARED_SHADOW_MAT = new MeshBasicMaterial({
  color: '#0b0e12',
  transparent: true,
  opacity: 0.34,
  depthWrite: false,
});

const UPRIGHT_KEYS = [
  ['fl', 'front-left-upright'],
  ['fr', 'front-right-upright'],
  ['rl', 'rear-left-upright'],
  ['rr', 'rear-right-upright'],
];

function snapshotTransform(obj) {
  if (!obj) return null;
  return {
    obj,
    pos: { x: obj.position.x, y: obj.position.y, z: obj.position.z },
    rot: { x: obj.rotation.x, y: obj.rotation.y, z: obj.rotation.z },
    scale: { x: obj.scale.x, y: obj.scale.y, z: obj.scale.z },
  };
}

function restoreTransform(entry) {
  if (!entry?.obj) return;
  const { obj, pos, rot, scale } = entry;
  obj.visible = true;
  obj.position.set(pos.x, pos.y, pos.z);
  obj.rotation.set(rot.x, rot.y, rot.z);
  obj.scale.set(scale.x, scale.y, scale.z);
}

function computeErsFlash(s, elapsedTime) {
  if (s.wallScraping) return 1.0;
  if (s.ersMode === 'harvest') {
    return Math.sin(elapsedTime * 18) >= 0 ? 0.85 : 0.12;
  }
  if (s.ersMode === 'deploy') return 0.3;
  return 0;
}

function applyDamageVisuals(parts, flyOff, s, dt, elapsedTime) {
  if (!parts) return;
  const isRealistic = s.physicsMode === 'realistic';
  const dmg = isRealistic ? s.damage : null;
  const fw = dmg?.frontWing ?? 0;
  const rw = dmg?.rearWing ?? 0;
  const podDmg = dmg?.sidepods ?? 0;
  const bodyDmg = dmg?.body ?? 0;
  const detached = dmg?.detached;
  const punctures = dmg?.punctures;
  const speedNorm = Math.min(1, Math.abs(s.speed ?? 0) / 50);

  // Front Wing: progressive droop/twist (30-77%), 1.3s fly-off tumble (>=78% / detached)
  if (parts.frontWing) {
    const entry = parts.frontWing;
    if (isRealistic && detached?.frontWing) {
      if (flyOff.frontWing < 0) flyOff.frontWing = 0;
      else flyOff.frontWing += dt;
      const t = flyOff.frontWing;
      if (t < FLY_OFF_DURATION) {
        entry.obj.visible = true;
        entry.obj.position.set(
          entry.pos.x + t * 1.4,
          entry.pos.y + t * 3.8 - 2.2 * t * t,
          entry.pos.z - t * 6.5,
        );
        entry.obj.rotation.set(
          entry.rot.x + t * 9.5,
          entry.rot.y + t * 4.5,
          entry.rot.z + t * 7.2,
        );
        entry.obj.scale.set(entry.scale.x, entry.scale.y, entry.scale.z);
      } else {
        entry.obj.visible = false;
      }
    } else {
      flyOff.frontWing = -1;
      entry.obj.visible = true;
      entry.obj.scale.set(entry.scale.x, entry.scale.y, entry.scale.z);
      if (fw >= 30) {
        const k = Math.min(1, (fw - 30) / 48);
        entry.obj.position.set(entry.pos.x, entry.pos.y - 0.055 * k, entry.pos.z - 0.03 * k);
        entry.obj.rotation.set(
          entry.rot.x + 0.075 * k,
          entry.rot.y + 0.035 * k,
          entry.rot.z + 0.11 * k + Math.sin(elapsedTime * 24) * 0.024 * k * Math.max(0.25, speedNorm),
        );
      } else {
        restoreTransform(entry);
      }
    }
  }

  // Rear Wing: progressive skew & rattle (30-81%), 1.3s shear/tumble fly-off (>=82% / detached)
  if (parts.rearWing) {
    const entry = parts.rearWing;
    if (isRealistic && detached?.rearWing) {
      if (flyOff.rearWing < 0) flyOff.rearWing = 0;
      else flyOff.rearWing += dt;
      const t = flyOff.rearWing;
      if (t < FLY_OFF_DURATION) {
        entry.obj.visible = true;
        entry.obj.position.set(
          entry.pos.x - t * 1.6,
          entry.pos.y + t * 4.2 - 2.6 * t * t,
          entry.pos.z - t * 7.8,
        );
        entry.obj.rotation.set(
          entry.rot.x - t * 10.5,
          entry.rot.y - t * 3.8,
          entry.rot.z - t * 6.4,
        );
        entry.obj.scale.set(entry.scale.x, entry.scale.y, entry.scale.z);
      } else {
        entry.obj.visible = false;
      }
    } else {
      flyOff.rearWing = -1;
      entry.obj.visible = true;
      entry.obj.scale.set(entry.scale.x, entry.scale.y, entry.scale.z);
      if (rw >= 30) {
        const k = Math.min(1, (rw - 30) / 52);
        entry.obj.position.set(entry.pos.x, entry.pos.y - 0.03 * k, entry.pos.z);
        entry.obj.rotation.set(
          entry.rot.x + 0.06 * k,
          entry.rot.y - 0.03 * k,
          entry.rot.z + 0.09 * k + Math.sin(elapsedTime * 28) * 0.032 * k * Math.max(0.25, speedNorm),
        );
      } else {
        restoreTransform(entry);
      }
    }
  }

  // Sidepods: progressive crunch/dent + fracture rattle on detached.sidepodLeft / sidepodRight
  const sidepodDetached = Boolean(detached?.sidepodLeft || detached?.sidepodRight);
  const sidepodSide = detached?.sidepodLeft && !detached?.sidepodRight ? 1 : (detached?.sidepodRight && !detached?.sidepodLeft ? -1 : 0);
  for (let i = 0; i < parts.sidepodParts.length; i += 1) {
    const entry = parts.sidepodParts[i];
    if (isRealistic && (podDmg >= 30 || sidepodDetached)) {
      const k = Math.min(1, Math.max(0, (podDmg - 30) / 70));
      const rattle = sidepodDetached ? Math.sin(elapsedTime * 34 + i) * 0.022 * Math.max(0.3, speedNorm) : 0;
      const crunch = sidepodDetached ? Math.max(k, 0.65) : k;
      entry.obj.visible = true;
      entry.obj.position.set(entry.pos.x + sidepodSide * -0.02 * crunch, entry.pos.y - 0.015 * crunch, entry.pos.z);
      entry.obj.rotation.set(entry.rot.x + 0.018 * crunch, entry.rot.y, entry.rot.z + 0.03 * crunch + rattle);
      entry.obj.scale.set(
        entry.scale.x * (1 - 0.09 * crunch),
        entry.scale.y * (1 - 0.04 * crunch),
        entry.scale.z,
      );
    } else {
      restoreTransform(entry);
    }
  }

  // Body (engine cover / floor): progressive crunch & twist when body >= 30
  for (let i = 0; i < parts.bodyParts.length; i += 1) {
    const entry = parts.bodyParts[i];
    if (isRealistic && bodyDmg >= 30) {
      const k = Math.min(1, (bodyDmg - 30) / 70);
      const rattle = Math.sin(elapsedTime * 26 + i * 1.4) * 0.010 * k * Math.max(0.25, speedNorm);
      entry.obj.visible = true;
      entry.obj.position.set(entry.pos.x, entry.pos.y - 0.012 * k, entry.pos.z);
      entry.obj.rotation.set(entry.rot.x + 0.012 * k, entry.rot.y, entry.rot.z + (i % 2 === 0 ? 1 : -1) * 0.022 * k + rattle);
      entry.obj.scale.set(
        entry.scale.x * (1 - 0.045 * k),
        entry.scale.y * (1 - 0.03 * k),
        entry.scale.z,
      );
    } else {
      restoreTransform(entry);
    }
  }

  // Wheel uprights: drop & wobble on active puncture
  for (let i = 0; i < UPRIGHT_KEYS.length; i += 1) {
    const [key] = UPRIGHT_KEYS[i];
    const entry = parts.uprights[i];
    if (!entry) continue;
    if (isRealistic && punctures?.[key]) {
      entry.obj.position.set(entry.pos.x, entry.pos.y - 0.085, entry.pos.z);
      entry.obj.rotation.set(
        entry.rot.x,
        entry.rot.y,
        entry.rot.z + Math.sin(elapsedTime * 18 + i) * 0.075 * Math.max(0.2, speedNorm),
      );
    } else {
      entry.obj.position.set(entry.pos.x, entry.pos.y, entry.pos.z);
      entry.obj.rotation.set(entry.rot.x, entry.rot.y, entry.rot.z);
    }
  }
}

function applyCarTransformAndMotion(group, tilt, shadowMesh, car, parts, flyOff, s, dt, elapsedTime, updateOled) {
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

  applyDamageVisuals(parts, flyOff, s, dt, elapsedTime);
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
  const flyOffRef = useRef({ frontWing: -1, rearWing: -1 });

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

  // Prevent WebGL VRAM leaks when 22 car rigs unmount on race exit / restart
  useEffect(() => () => {
    disposeObject3D(car);
  }, [car]);

  const damageParts = useMemo(() => {
    const sidepodParts = [];
    const modularLeft = car.getObjectByName('sidepod-left');
    const modularRight = car.getObjectByName('sidepod-right');
    if (modularLeft) sidepodParts.push(snapshotTransform(modularLeft));
    if (modularRight) sidepodParts.push(snapshotTransform(modularRight));
    if (sidepodParts.length === 0) {
      car.traverse((obj) => {
        if (obj.isMesh && obj.name === 'painted sidepod') {
          sidepodParts.push(snapshotTransform(obj));
        }
      });
    }

    const bodyParts = [];
    const engineCover = car.getObjectByName('engine-cover');
    const floor = car.getObjectByName('floor-and-diffuser');
    if (engineCover) bodyParts.push(snapshotTransform(engineCover));
    if (floor) bodyParts.push(snapshotTransform(floor));

    return {
      frontWing: snapshotTransform(car.getObjectByName('front-wing')),
      rearWing: snapshotTransform(car.getObjectByName('rear-wing')),
      sidepodParts,
      bodyParts,
      uprights: UPRIGHT_KEYS.map(([, name]) => snapshotTransform(car.getObjectByName(name))),
    };
  }, [car]);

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
    applyCarTransformAndMotion(group, tiltRef.current, shadowRef.current, car, damageParts, flyOffRef.current, s, 0, 0, enableSteeringOled);
  }, [car, damageParts, carState, stateRef, compound, enableSteeringOled]);

  useFrame(({ clock }, delta) => {
    const group = groupRef.current;
    const s = carState ?? stateRef?.current;
    if (!group || !s) return;

    const clampedDt = Math.min(Math.max(delta, 0), 0.1);
    const liveCompound = s.compound ?? compound;
    if (liveCompound !== lastAppliedCompoundRef.current) {
      lastAppliedCompoundRef.current = liveCompound;
      applyCar2026Livery(car, { team, number, compound: liveCompound, tCamColor });
    }

    let updateOled = false;
    if (enableSteeringOled) {
      oledTimerRef.current += clampedDt;
      if (oledTimerRef.current >= OLED_UPDATE_INTERVAL) {
        oledTimerRef.current = 0;
        updateOled = true;
      }
    }

    applyCarTransformAndMotion(
      group,
      tiltRef.current,
      shadowRef.current,
      car,
      damageParts,
      flyOffRef.current,
      s,
      clampedDt,
      clock.elapsedTime,
      updateOled,
    );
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
