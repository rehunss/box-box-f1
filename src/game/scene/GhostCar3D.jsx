import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { MeshBasicMaterial, MeshStandardMaterial } from 'three';
import { CAR_2026_DIMENSIONS, createCar2026, setCar2026Motion } from '../../borrowed/vehicle/model2026.js';
import { disposeObject3D } from './disposeUtils.js';

const BASE_BODY_OPACITY = 0.34;
const BASE_ACCENT_OPACITY = 0.28;
const CLOSE_BODY_OPACITY = 0.06;
const CLOSE_ACCENT_OPACITY = 0.05;
const PROXIMITY_DIST_SQ = 16; // 4.0m squared

const STRIP_INTERIOR_NAMES = new Set([
  'driver',
  'cockpit-steering',
  'steering-wheel',
  'driver-arms',
  'cockpit-headrest',
  'halo-dorsal-pod',
  'internal-assembly',
]);

function isWheelOrWingAccent(obj) {
  let cur = obj;
  while (cur) {
    const n = String(cur.name || '').toLowerCase();
    if (
      n.includes('wheel') ||
      n.includes('tyre') ||
      n.includes('tire') ||
      n.includes('upright') ||
      n.includes('rim') ||
      n.includes('caliper') ||
      n.includes('flap') ||
      n.includes('endplate') ||
      n.includes('t-cam') ||
      n.includes('led')
    ) {
      return true;
    }
    cur = cur.parent;
  }
  return false;
}

export const GhostCar3D = React.memo(function GhostCar3D({
  visible = true,
  ghostPoseRef,
  playerStateRef,
  teamId = 'mercedes',
  number = 63,
  compound = 'soft',
}) {
  const groupRef = useRef(null);
  const wheelRadRef = useRef(0);
  const opacityFactorRef = useRef(1);

  const { car, bodyMat, accentMat } = useMemo(() => {
    const built = createCar2026({
      team: teamId,
      number,
      compound,
      enableSteeringOled: false,
    });

    const holoBodyMat = new MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#0ea5e9',
      emissiveIntensity: 0.72,
      transparent: true,
      opacity: BASE_BODY_OPACITY,
      roughness: 0.2,
      metalness: 0.1,
      depthWrite: false,
    });

    const holoAccentMat = new MeshBasicMaterial({
      color: '#a855f7',
      transparent: true,
      opacity: BASE_ACCENT_OPACITY,
      depthWrite: false,
    });

    // Strip cockpit/driver interior detail meshes if present
    for (const partName of STRIP_INTERIOR_NAMES) {
      const partObj = built.getObjectByName(partName);
      if (partObj && partObj.parent) {
        partObj.parent.remove(partObj);
        disposeObject3D(partObj);
      }
    }

    built.traverse((obj) => {
      if (!obj.isMesh) return;
      obj.castShadow = false;
      obj.receiveShadow = false;
      obj.renderOrder = 2;
      obj.material = isWheelOrWingAccent(obj) ? holoAccentMat : holoBodyMat;
    });

    // Clear ledMaterial reference so setCar2026Motion does not mutate disposed material
    if (built.userData) {
      built.userData.ledMaterial = null;
    }

    return { car: built, bodyMat: holoBodyMat, accentMat: holoAccentMat };
  }, []);

  useEffect(() => () => {
    disposeObject3D(car);
    bodyMat.dispose();
    accentMat.dispose();
  }, [car, bodyMat, accentMat]);

  useFrame((_, delta) => {
    const group = groupRef.current;
    if (!group) return;

    const pose = ghostPoseRef?.current;
    if (!visible || !pose || !pose.visible || !Number.isFinite(pose.x) || !Number.isFinite(pose.z)) {
      group.visible = false;
      return;
    }

    const clampedDt = Math.min(Math.max(delta, 0), 0.1);
    group.visible = true;

    group.position.set(pose.x, (pose.y ?? 0) + 0.012, pose.z);
    group.rotation.y = Number.isFinite(pose.heading) ? pose.heading : 0;

    const speed = Number.isFinite(pose.speed) ? pose.speed : 0;
    wheelRadRef.current += (speed / CAR_2026_DIMENSIONS.wheelRadius) * clampedDt;

    setCar2026Motion(car, wheelRadRef.current, pose.steerAngle ?? 0, {
      activeAero: pose.activeAero ?? 0,
      ersFlash: 0,
      updateOled: false,
    });

    // Smoothly fade opacity down to 0.06 when within 4.0m (distSq < 16) of player car
    // so cockpit view is never blinded when driving directly through the ghost.
    const ps = playerStateRef?.current;
    let targetBodyOpacity = BASE_BODY_OPACITY;
    let targetAccentOpacity = BASE_ACCENT_OPACITY;
    if (ps) {
      const px = ps.renderX ?? ps.x ?? 0;
      const pz = ps.renderZ ?? ps.z ?? 0;
      const dx = pose.x - px;
      const dz = pose.z - pz;
      const distSq = dx * dx + dz * dz;
      if (distSq < PROXIMITY_DIST_SQ) {
        targetBodyOpacity = CLOSE_BODY_OPACITY;
        targetAccentOpacity = CLOSE_ACCENT_OPACITY;
      }
    }

    const blend = 1 - Math.exp(-12 * clampedDt);
    const nextBody = bodyMat.opacity + (targetBodyOpacity - bodyMat.opacity) * blend;
    const nextAccent = accentMat.opacity + (targetAccentOpacity - accentMat.opacity) * blend;
    if (Math.abs(nextBody - bodyMat.opacity) > 0.001) {
      bodyMat.opacity = nextBody;
      opacityFactorRef.current = nextBody / BASE_BODY_OPACITY;
    }
    if (Math.abs(nextAccent - accentMat.opacity) > 0.001) {
      accentMat.opacity = nextAccent;
    }
  });

  return (
    <group ref={groupRef} name="ghost-car-2026" visible={false}>
      <primitive object={car} />
    </group>
  );
});

export default GhostCar3D;
