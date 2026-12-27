import React, { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { BackSide, Object3D, Vector3 } from 'three';
import { applyCar2026Livery, createCar2026, setCar2026Motion } from '../../borrowed/vehicle/model2026.js';
import { StartLightGantryV2 } from '../../borrowed/props/EducationProps.jsx';
import { SILVERSTONE_TRACK } from '../tracks/silverstone.js';
import { SILVERSTONE_PIT_LANE } from '../tracks/silverstonePitLane.js';
import { START_GANTRY_DISTANCE } from '../sim/raceControl.js';
import { SilverstoneCircuitV2 } from './SilverstoneCircuitV2.jsx';
import { SilverstonePitComplex } from './SilverstonePitComplex.jsx';
import { SpectatorCrowd } from './SpectatorCrowd.jsx';

const SKY_VERTEX = `
  varying vec3 worldDirection;
  void main() {
    worldDirection = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SKY_FRAGMENT = `
  varying vec3 worldDirection;
  void main() {
    vec3 direction = normalize(worldDirection);
    float height = smoothstep(-0.015, 0.68, direction.y);
    vec3 sky = mix(vec3(0.75, 0.81, 0.84), vec3(0.22, 0.45, 0.68), height);
    float glow = pow(max(0.0, dot(direction, normalize(vec3(-0.68, 0.28, -0.32)))), 10.0);
    sky += vec3(0.18, 0.14, 0.07) * glow;
    gl_FragColor = vec4(sky, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

function localToWorld(pose, lx, ly, lz) {
  const sinH = Math.sin(pose.heading);
  const cosH = Math.cos(pose.heading);
  return [
    pose.x + lx * cosH + lz * sinH,
    (pose.y ?? 0) + ly,
    pose.z - lx * sinH + lz * cosH,
  ];
}

function getCameraTargets(mode, teamId, p1Pose) {
  if (mode === 'garage') {
    const box = SILVERSTONE_PIT_LANE.getTeamPitBox(teamId);
    const bp = box.bayPose;
    // Car parked 3.6m out into working lane facing slightly out toward pit lane (+0.32 rad)
    const carPos = localToWorld(bp, 3.6, 0, 0);
    const camPos = localToWorld(bp, 10.4, 2.15, 3.0);
    const camLook = localToWorld(bp, 1.6, 1.25, -0.2);
    return {
      camPos: new Vector3(...camPos),
      camLook: new Vector3(...camLook),
      lightPos: new Vector3(carPos[0] - 12, 18, carPos[2] - 8),
      lightTarget: new Vector3(...carPos),
      fov: 40,
    };
  }

  // Landing mode: car parked live at P1 Pole Position on Hamilton Straight,
  // framed nicely on the right two-thirds so left BOX BOX logo + 4 buttons never cover it.
  const camPos = localToWorld(p1Pose, -4.1, 1.72, 5.7);
  const camLook = localToWorld(p1Pose, -1.45, 0.56, -0.1);
  return {
    camPos: new Vector3(...camPos),
    camLook: new Vector3(...camLook),
    lightPos: new Vector3(p1Pose.x - 14, 20, p1Pose.z - 8),
    lightTarget: new Vector3(p1Pose.x, 0, p1Pose.z),
    fov: 38,
  };
}

function GarageTeamCar({ box, isSelected, teamId, compound, number, tCamColor }) {
  const defaultDriver = box.drivers?.[0];
  const activeNumber = isSelected ? (number ?? defaultDriver?.number) : defaultDriver?.number;
  const activeTCam = isSelected ? (tCamColor ?? defaultDriver?.tCamColor) : defaultDriver?.tCamColor;
  const activeCompound = isSelected ? compound : 'soft';

  const car = useMemo(() => {
    const built = createCar2026({
      team: box.teamId,
      number: activeNumber,
      compound: activeCompound,
      enableSteeringOled: false,
    });
    if (activeTCam) {
      applyCar2026Livery(built, {
        team: box.teamId,
        number: activeNumber,
        compound: activeCompound,
        tCamColor: activeTCam,
      });
    }
    built.traverse((obj) => {
      if (obj.isMesh) obj.castShadow = isSelected;
    });
    return built;
  }, []);

  useEffect(() => {
    applyCar2026Livery(car, {
      team: box.teamId,
      number: activeNumber,
      compound: activeCompound,
      tCamColor: activeTCam,
    });
    car.traverse((obj) => {
      if (obj.isMesh) obj.castShadow = isSelected;
    });
  }, [car, box.teamId, activeNumber, activeCompound, activeTCam, isSelected]);

  useFrame(({ clock }) => {
    if (!isSelected) return;
    const t = clock.elapsedTime;
    const aeroWave = 0.5 - 0.5 * Math.cos(t * 0.85);
    const activeAero = Math.max(0, Math.min(1, (aeroWave - 0.2) / 0.6));
    setCar2026Motion(car, 0, Math.sin(t * 0.5) * 0.12, {
      activeAero,
      ersFlash: 0.22 + 0.16 * Math.sin(t * 2.8),
      updateOled: false,
    });
  });

  const pos = useMemo(() => localToWorld(box.bayPose, 3.6, 0.005, 0), [box.bayPose]);
  const rotY = box.bayPose.heading + 0.32;

  return (
    <group position={pos} rotation={[0, rotY, 0]} name={`showcase-garage-car-${box.teamId}`}>
      <primitive object={car} />
    </group>
  );
}

function P1HeroCar({ pose, teamId, compound, number, tCamColor }) {
  const car = useMemo(() => {
    const built = createCar2026({ team: teamId, number, compound, enableSteeringOled: false });
    if (tCamColor) {
      applyCar2026Livery(built, { team: teamId, number, compound, tCamColor });
    }
    return built;
  }, []);

  useEffect(() => {
    applyCar2026Livery(car, { team: teamId, number, compound, tCamColor });
  }, [car, teamId, number, compound, tCamColor]);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const aeroWave = 0.5 - 0.5 * Math.cos(t * 0.72);
    const activeAero = Math.max(0, Math.min(1, (aeroWave - 0.25) / 0.55));
    setCar2026Motion(car, 0, 0.08 + Math.sin(t * 0.45) * 0.06, {
      activeAero,
      ersFlash: 0.18 + 0.14 * Math.sin(t * 2.5),
      updateOled: false,
    });
  });

  return (
    <group position={[pose.x, 0.005, pose.z]} rotation={[0, pose.heading, 0]} name="showcase-p1-hero-car">
      <primitive object={car} />
    </group>
  );
}

function ShowcasePaddockWorld({ mode, teamId, compound, number, tCamColor }) {
  const { camera } = useThree();
  const keyLightRef = useRef(null);
  const lightTarget = useMemo(() => new Object3D(), []);
  const camPosRef = useRef(new Vector3());
  const camLookRef = useRef(new Vector3());
  const initializedRef = useRef(false);

  const p1Pose = useMemo(() => {
    const p1Dist = 178 - 2.68; // 175.32m straight-only P1 Pole Position
    return SILVERSTONE_TRACK.getStartPose(p1Dist / SILVERSTONE_TRACK.length, 3.2);
  }, []);

  const gantryPose = useMemo(() => {
    const progress = START_GANTRY_DISTANCE / SILVERSTONE_TRACK.length;
    return SILVERSTONE_TRACK.getStartPose(progress, 0);
  }, []);

  const snapToCurrent = () => {
    const targets = getCameraTargets(mode, teamId, p1Pose);
    camPosRef.current.copy(targets.camPos);
    camLookRef.current.copy(targets.camLook);
    camera.position.copy(targets.camPos);
    camera.lookAt(targets.camLook);
    camera.fov = targets.fov;
    camera.updateProjectionMatrix();
    if (keyLightRef.current) keyLightRef.current.position.copy(targets.lightPos);
    lightTarget.position.copy(targets.lightTarget);
    lightTarget.updateMatrixWorld();
  };

  useLayoutEffect(() => {
    if (!initializedRef.current) {
      initializedRef.current = true;
      snapToCurrent();
    }
  }, []);

  // Expose QA helper for instant framing checks
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    window.__SILVERSTONE_SHOWCASE_QA__ = {
      getMode: () => mode,
      getTeamId: () => teamId,
      snapCamera: snapToCurrent,
    };
    return () => {
      delete window.__SILVERSTONE_SHOWCASE_QA__;
    };
  }, [mode, teamId, p1Pose]);

  useFrame(({ clock }, delta) => {
    const dt = Math.min(Math.max(delta, 0), 0.1);
    const t = clock.elapsedTime;
    const targets = getCameraTargets(mode, teamId, p1Pose);

    // Subtle cinematic breathing / orbit sweep
    if (mode === 'landing') {
      const sway = Math.sin(t * 0.24) * 0.24; // ±14° gentle arc
      const rx = targets.camPos.x - p1Pose.x;
      const rz = targets.camPos.z - p1Pose.z;
      const cs = Math.cos(sway);
      const sn = Math.sin(sway);
      targets.camPos.set(
        p1Pose.x + rx * cs - rz * sn,
        targets.camPos.y + Math.sin(t * 0.35) * 0.08,
        p1Pose.z + rx * sn + rz * cs,
      );
    } else {
      targets.camPos.y += Math.sin(t * 0.42) * 0.08;
    }

    const alpha = 1 - Math.exp(-5.2 * dt);
    camPosRef.current.lerp(targets.camPos, alpha);
    camLookRef.current.lerp(targets.camLook, alpha);

    camera.position.copy(camPosRef.current);
    camera.lookAt(camLookRef.current);
    if (Math.abs(camera.fov - targets.fov) > 0.05) {
      camera.fov += (targets.fov - camera.fov) * alpha;
      camera.updateProjectionMatrix();
    }

    if (keyLightRef.current) {
      keyLightRef.current.position.lerp(targets.lightPos, alpha);
    }
    lightTarget.position.lerp(targets.lightTarget, alpha);
    lightTarget.updateMatrixWorld();
  });

  return (
    <>
      <fog attach="fog" args={['#c4d1d5', 650, 4400]} />
      <mesh name="showcase-sky" frustumCulled={false}>
        <sphereGeometry args={[4800, 24, 12]} />
        <shaderMaterial
          side={BackSide}
          vertexShader={SKY_VERTEX}
          fragmentShader={SKY_FRAGMENT}
          depthWrite={false}
        />
      </mesh>
      <hemisphereLight args={['#eaf4ff', '#8b775e', 2.1]} />
      <directionalLight
        ref={keyLightRef}
        target={lightTarget}
        color="#fff2d8"
        intensity={2.65}
        castShadow
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-camera-left={-14}
        shadow-camera-right={14}
        shadow-camera-top={14}
        shadow-camera-bottom={-14}
        shadow-camera-near={1}
        shadow-camera-far={48}
        shadow-bias={-0.00035}
        shadow-normalBias={0.025}
      />
      <primitive object={lightTarget} />

      <SilverstoneCircuitV2 detail="preview" />
      <SpectatorCrowd density="half" cheerIntensity={0.25} />
      <SilverstonePitComplex playerTeamId={teamId} pitRequested={false} />

      <group
        name="showcase-start-gantry"
        position={[gantryPose.x, 0, gantryPose.z]}
        rotation={[0, gantryPose.heading + Math.PI, 0]}
        scale={[2.1, 1.35, 1.25]}
      >
        <StartLightGantryV2 lightsOn={0} />
      </group>

      {mode === 'landing' ? (
        <P1HeroCar
          pose={p1Pose}
          teamId={teamId}
          compound={compound}
          number={number}
          tCamColor={tCamColor}
        />
      ) : (
        SILVERSTONE_PIT_LANE.teamBoxList.map((box) => (
          <GarageTeamCar
            key={box.teamId}
            box={box}
            isSelected={box.teamId === teamId}
            teamId={teamId}
            compound={compound}
            number={number}
            tCamColor={tCamColor}
          />
        ))
      )}
    </>
  );
}

export function ShowcaseCarScene({
  mode = 'landing',
  teamId = 'ferrari',
  compound = 'soft',
  number,
  tCamColor,
}) {
  return (
    <div style={{ width: '100%', height: '100%', position: 'relative', background: '#9db4c0' }}>
      <Canvas
        shadows
        dpr={[1, 1.5]}
        camera={{ fov: mode === 'garage' ? 40 : 38, near: 0.1, far: 6500 }}
        gl={{ antialias: true, powerPreference: 'high-performance' }}
        style={{ width: '100%', height: '100%', display: 'block' }}
      >
        <ShowcasePaddockWorld
          mode={mode}
          teamId={teamId}
          compound={compound}
          number={number}
          tCamColor={tCamColor}
        />
      </Canvas>
    </div>
  );
}

export default ShowcaseCarScene;
