import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { applyCar2026Livery, createCar2026 } from '../../borrowed/vehicle/model2026.js';
import { getTeamPalette } from '../../borrowed/vehicle/liveries2026.js';
import { DriverV2 } from '../../borrowed/characters/DriverV2.jsx';
import { PaddockCharacterV2 } from '../../borrowed/characters/PaddockCharacterV2.jsx';

const VALID_EXPRESSIONS = new Set([
  'grin', 'keen', 'shock', 'fear', 'focus', 'strain', 'tired', 'relief',
]);

// Lightweight snapshot cache for '2d_snapshot' ultra-low-end mode
const snapshotCache = new Map();

function PortraitSceneController({
  active,
  mode,
  role,
  teamId,
  driverNumber,
  tCamColor,
  expression,
  sweat,
  onSnapshotCaptured,
}) {
  const { camera, gl, scene, invalidate } = useThree();
  const driverGroupRef = useRef(null);
  const charGroupRef = useRef(null);
  const carPivotRef = useRef(null);
  const driverRigRef = useRef(null);
  const charRigRef = useRef(null);
  const timeRef = useRef(0);
  const capturedKeyRef = useRef(null);

  const isDriver = role === 'driver';
  const isSteward = role === 'stewards' || role === 'steward';
  const safeExpr = VALID_EXPRESSIONS.has(expression) ? expression : 'focus';
  const snapKey = `${role}:${teamId}:${driverNumber}:${safeExpr}`;

  // Build car once and reuse forever (zero geometry churn / shader recompilation!)
  const car = useMemo(() => {
    const built = createCar2026({ team: teamId, number: driverNumber, enableSteeringOled: false });
    const stockDriver = built.getObjectByName('driver');
    if (stockDriver) stockDriver.visible = false;
    if (tCamColor) {
      applyCar2026Livery(built, { team: teamId, number: driverNumber, tCamColor });
    }
    return built;
  }, []);

  useEffect(() => {
    const stockDriver = car.getObjectByName('driver');
    if (stockDriver) stockDriver.visible = false;
    applyCar2026Livery(car, { team: teamId, number: driverNumber, tCamColor });
    if (active) invalidate();
  }, [car, teamId, driverNumber, tCamColor, active, invalidate]);

  // Toggle visibility cleanly & render 1 frame when props change
  useEffect(() => {
    if (driverGroupRef.current) driverGroupRef.current.visible = isDriver;
    if (charGroupRef.current) charGroupRef.current.visible = !isDriver;
    capturedKeyRef.current = null;
    if (active) invalidate();
  }, [isDriver, isSteward, role, teamId, safeExpr, active, mode, invalidate]);

  // Zero-React-re-render throttled invalidation scheduler (30 FPS high / 20 FPS lite / 0 FPS idle!)
  useEffect(() => {
    if (!active) return undefined;
    if (mode === '2d_snapshot') {
      if (snapshotCache.has(snapKey)) {
        onSnapshotCaptured?.(snapshotCache.get(snapKey));
        return undefined;
      }
      invalidate();
      return undefined;
    }

    const intervalMs = mode === '3d_high' ? 33 : 50; // 30 FPS vs 20 FPS
    invalidate();
    const timer = setInterval(() => {
      invalidate();
    }, intervalMs);
    return () => clearInterval(timer);
  }, [active, mode, snapKey, invalidate, onSnapshotCaptured]);

  useFrame((_, delta) => {
    if (!active) return;
    timeRef.current += Math.min(Math.max(delta, 0), 0.08);
    const t = timeRef.current;

    if (isDriver) {
      // Gentle 3/4 hero orbit (±16° sine sweep) zoomed comfortably on the driver's face inside the car
      const angle = 0.62 + Math.sin(t * 0.85) * 0.28;
      const radius = 1.18;
      const targetY = 0.84;
      const targetZ = -0.14;
      camera.position.set(
        Math.sin(angle) * radius,
        1.12 + Math.sin(t * 0.6) * 0.04,
        targetZ + Math.cos(angle) * radius,
      );
      camera.lookAt(0, targetY, targetZ);

      if (driverRigRef.current) {
        driverRigRef.current.rotation.y = Math.sin(t * 2.1) * 0.07;
        driverRigRef.current.rotation.x = Math.sin(t * 6.0) * 0.025;
      }
    } else {
      // Gentle 3/4 hero medium close-up orbit (±14°) showing head, headset & upper body
      const angle = 0.34 + Math.sin(t * 0.78) * 0.24;
      const radius = 1.56;
      camera.position.set(
        Math.sin(angle) * radius,
        1.60 + Math.sin(t * 0.55) * 0.03,
        Math.cos(angle) * radius,
      );
      camera.lookAt(0, 1.44, 0);

      if (charRigRef.current) {
        charRigRef.current.rotation.y = Math.sin(t * 2.0) * 0.06;
        charRigRef.current.position.y = Math.sin(t * 6.2) * 0.014;
      }
    }

    // For 2d_snapshot mode, render once and cache a lightweight WebP frame
    if (mode === '2d_snapshot' && capturedKeyRef.current !== snapKey) {
      capturedKeyRef.current = snapKey;
      try {
        gl.render(scene, camera);
        const dataUrl = gl.domElement.toDataURL('image/webp', 0.82);
        if (dataUrl && dataUrl.startsWith('data:image/')) {
          snapshotCache.set(snapKey, dataUrl);
          if (snapshotCache.size > 48) {
            const firstKey = snapshotCache.keys().next().value;
            snapshotCache.delete(firstKey);
          }
          onSnapshotCaptured?.(dataUrl);
        }
      } catch {
        // Fallback gracefully to live WebGL canvas if toDataURL blocked
      }
    }
  });

  return (
    <group name="radio-portrait-root">
      {/* Pre-warmed Driver-in-Car Rig (toggled via visible!) */}
      <group ref={driverGroupRef} visible={isDriver} name="radio-portrait-driver-scene">
        <group ref={carPivotRef}>
          <primitive object={car} />
          <group ref={driverRigRef} scale={0.46} position={[0, 0.26, -0.18]}>
            <DriverV2
              team={teamId}
              pose="seated"
              expression={safeExpr}
              helmet
              visorOpen={0.82}
              sweat={sweat}
            />
          </group>
        </group>
      </group>

      {/* Pre-warmed Engineer / Steward Rig (toggled via visible!) */}
      <group ref={charGroupRef} visible={!isDriver} name="radio-portrait-char-scene">
        <group position={[0, 1.50, -0.85]}>
          <mesh>
            <boxGeometry args={[2.9, 1.5, 0.08]} />
            <meshStandardMaterial color="#0f151e" roughness={0.6} />
          </mesh>
          {[-0.85, 0, 0.85].map((mx, i) => (
            <mesh key={mx} position={[mx, 0.08, 0.05]}>
              <planeGeometry args={[0.72, 0.52]} />
              <meshBasicMaterial
                color={isSteward ? (i === 1 ? '#f5c842' : '#3b82f6') : (i === 1 ? '#38bdf8' : '#22c55e')}
                transparent
                opacity={0.28}
                toneMapped={false}
              />
            </mesh>
          ))}
        </group>

        <group ref={charRigRef}>
          <PaddockCharacterV2
            role={isSteward ? 'steward' : 'strategist'}
            team={teamId}
            expression={safeExpr}
          />
        </group>
      </group>
    </group>
  );
}

/**
 * Zero-lag persistent 3D Character Emotion Portrait for F1 Team Radio Broadcast Card.
 * - Uses ONE persistent frameloop="demand" WebGL canvas (0 FPS / 0 GPU when active=false!)
 * - Pre-warms BOTH driver-in-car and engineer/steward rigs (toggles visible)
 * - Supports '3d_high' (30 FPS), '3d_lite' (20 FPS), and '2d_snapshot' (cached WebP <img>)
 */
export const RadioPortrait3D = React.memo(function RadioPortrait3D({
  active = false,
  mode = '3d_lite',
  role = 'driver',
  teamId = 'ferrari',
  driverNumber = 16,
  tCamColor,
  expression = 'focus',
  sweat = 0,
  compact = false,
}) {
  const palette = useMemo(() => getTeamPalette(teamId), [teamId]);
  const safeExpr = VALID_EXPRESSIONS.has(expression) ? expression : 'focus';
  const snapKey = `${role}:${teamId}:${driverNumber}:${safeExpr}`;
  const [snapshotUrl, setSnapshotUrl] = useState(() => (mode === '2d_snapshot' ? (snapshotCache.get(snapKey) ?? null) : null));

  useEffect(() => {
    if (mode !== '2d_snapshot') {
      setSnapshotUrl(null);
      return;
    }
    setSnapshotUrl(snapshotCache.get(snapKey) ?? null);
  }, [mode, snapKey]);

  const width = compact ? 248 : 312;
  const height = compact ? 112 : 148;
  const showCachedImg = mode === '2d_snapshot' && Boolean(snapshotUrl);

  return (
    <div
      style={{
        width: `${width}px`,
        height: `${height}px`,
        position: 'relative',
        overflow: 'hidden',
        background: 'radial-gradient(circle at 60% 35%, #233042 0%, #121a24 72%)',
      }}
    >
      {/* Keep persistent WebGL context mounted so toggling radio has ZERO mount lag */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          opacity: showCachedImg ? 0 : 1,
          pointerEvents: 'none',
        }}
      >
        <Canvas
          frameloop="demand"
          dpr={1}
          camera={{ fov: 32, near: 0.05, far: 40, position: role === 'driver' ? [0.66, 1.12, 0.92] : [0.52, 1.60, 1.48] }}
          gl={{
            antialias: mode === '3d_high',
            powerPreference: 'high-performance',
            alpha: true,
            preserveDrawingBuffer: mode === '2d_snapshot',
          }}
          style={{ width: '100%', height: '100%', display: 'block' }}
        >
          <hemisphereLight args={['#eef6ff', '#1c2633', 1.75]} />
          <directionalLight position={[2.2, 3.0, 2.5]} color="#fff2da" intensity={2.4} />
          <directionalLight
            position={[-2.6, 1.8, -1.6]}
            color={role === 'stewards' ? '#f5c842' : palette.primary}
            intensity={1.9}
          />
          <PortraitSceneController
            active={active}
            mode={mode}
            role={role}
            teamId={teamId}
            driverNumber={driverNumber}
            tCamColor={tCamColor}
            expression={safeExpr}
            sweat={sweat}
            onSnapshotCaptured={setSnapshotUrl}
          />
        </Canvas>
      </div>

      {showCachedImg && (
        <img
          src={snapshotUrl}
          alt={`${role} portrait`}
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            display: 'block',
          }}
        />
      )}
    </div>
  );
});

export default RadioPortrait3D;
