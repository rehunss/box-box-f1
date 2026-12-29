import React, { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { CanvasTexture, Color, DoubleSide, Object3D, SRGBColorSpace } from 'three';
import { DriverV2 } from '../../borrowed/characters/DriverV2.jsx';
import { getTeamPalette } from '../../borrowed/vehicle/liveries2026.js';
import { disposeObject3D } from './disposeUtils.js';

const CONFETTI_COUNT = 160;
const CONFETTI_COLORS = ['#f5c842', '#ff3b30', '#38bdf8', '#22e568', '#f072b6', '#ffffff', '#ff8c1a'];

function makePlaqueTexture(rank = '1', color = '#cf1c2c') {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 192;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#121822';
  ctx.fillRect(0, 0, 256, 192);
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, 256, 30);
  ctx.fillRect(0, 162, 256, 30);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 112px "Bahnschrift", "Arial Narrow", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(rank), 128, 98);
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeCheckeredFlagTexture() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 192;
  const ctx = c.getContext('2d');
  const sq = 32;
  for (let y = 0; y < 6; y += 1) {
    for (let x = 0; x < 8; x += 1) {
      ctx.fillStyle = (x + y) % 2 === 0 ? '#12171e' : '#f8fafc';
      ctx.fillRect(x * sq, y * sq, sq, sq);
    }
  }
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function ConfettiShower() {
  const meshRef = useRef(null);
  const data = useMemo(() => {
    const items = [];
    for (let i = 0; i < CONFETTI_COUNT; i += 1) {
      const seed = (i + 1) * 9301 + 49297;
      const r1 = ((seed * 17) % 1000) / 1000;
      const r2 = ((seed * 31) % 1000) / 1000;
      const r3 = ((seed * 53) % 1000) / 1000;
      items.push({
        x: (r1 - 0.5) * 8.2,
        y: 0.4 + r2 * 6.0,
        z: (r3 - 0.5) * 4.5,
        speed: 0.75 + (i % 7) * 0.16,
        spinX: 1.8 + (i % 5) * 0.8,
        spinY: 1.4 + (i % 6) * 0.7,
        phase: i * 0.47,
        color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
      });
    }
    return {
      items,
      dummy: new Object3D(),
      color: new Color(),
    };
  }, []);

  useLayoutEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    for (let i = 0; i < CONFETTI_COUNT; i += 1) {
      mesh.setColorAt(i, data.color.set(data.items[i].color));
    }
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [data]);

  useFrame(({ clock }, delta) => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const dt = Math.min(Math.max(delta, 0), 0.08);
    const t = clock.elapsedTime;
    const { items, dummy } = data;

    for (let i = 0; i < CONFETTI_COUNT; i += 1) {
      const it = items[i];
      it.y -= it.speed * dt;
      if (it.y < 0.05) {
        it.y = 5.6 + (i % 5) * 0.28;
      }
      const sway = Math.sin(t * 2.2 + it.phase) * 0.28;
      dummy.position.set(it.x + sway, it.y, it.z);
      dummy.rotation.set(t * it.spinX + it.phase, t * it.spinY, it.phase);
      dummy.scale.set(0.11, 0.015, 0.07);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, CONFETTI_COUNT]} frustumCulled={false}>
      <boxGeometry args={[1, 1, 1]} />
      <meshBasicMaterial color="#ffffff" toneMapped={false} />
    </instancedMesh>
  );
}

function PodiumWorld({ topThree = [] }) {
  const rootRef = useRef(null);
  const flagRef = useRef(null);
  const p1BounceRef = useRef(null);
  const p2BounceRef = useRef(null);
  const p3BounceRef = useRef(null);

  useEffect(() => () => {
    disposeObject3D(rootRef.current);
  }, []);

  const p1 = topThree[0] ?? { position: 1, teamId: 'ferrari', code: 'LEC' };
  const p2 = topThree[1] ?? { position: 2, teamId: 'mclaren', code: 'NOR' };
  const p3 = topThree[2] ?? { position: 3, teamId: 'redbull', code: 'VER' };

  const pal1 = useMemo(() => getTeamPalette(p1.teamId), [p1.teamId]);
  const pal2 = useMemo(() => getTeamPalette(p2.teamId), [p2.teamId]);
  const pal3 = useMemo(() => getTeamPalette(p3.teamId), [p3.teamId]);

  const tex1 = useMemo(() => makePlaqueTexture(1, pal1.primary), [pal1.primary]);
  const tex2 = useMemo(() => makePlaqueTexture(2, pal2.primary), [pal2.primary]);
  const tex3 = useMemo(() => makePlaqueTexture(3, pal3.primary), [pal3.primary]);
  const flagTex = useMemo(makeCheckeredFlagTexture, []);

  useFrame(({ camera, clock }) => {
    const t = clock.elapsedTime;
    // Smooth slow 3/4 orbit keeping all 3 winners cleanly hero-framed in the center
    const angle = Math.sin(t * 0.28) * 0.34;
    const radius = 6.35;
    camera.position.set(
      Math.sin(angle) * radius,
      2.35 + Math.sin(t * 0.4) * 0.10,
      Math.cos(angle) * radius,
    );
    camera.lookAt(0, 1.52, 0);

    if (p1BounceRef.current) p1BounceRef.current.position.y = 0.85 + Math.abs(Math.sin(t * 4.4)) * 0.11;
    if (p2BounceRef.current) p2BounceRef.current.position.y = 0.55 + Math.abs(Math.sin(t * 3.8 + 0.9)) * 0.06;
    if (p3BounceRef.current) p3BounceRef.current.position.y = 0.35 + Math.abs(Math.sin(t * 3.4 + 1.8)) * 0.05;
    if (flagRef.current) flagRef.current.rotation.z = Math.sin(t * 3.8) * 0.14;
  });

  return (
    <group ref={rootRef} name="silverstone-podium-celebration">
      {/* Stadium twilight stage floor */}
      <mesh position={[0, -0.02, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[18, 48]} />
        <meshStandardMaterial color="#151d28" roughness={0.65} metalness={0.25} />
      </mesh>
      {/* Glowing golden stage ring */}
      <mesh position={[0, 0.01, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[3.1, 3.32, 48]} />
        <meshBasicMaterial color="#f5c842" toneMapped={false} />
      </mesh>

      {/* Festive backdrop arch */}
      <mesh position={[0, 2.8, -2.6]}>
        <boxGeometry args={[7.4, 0.28, 0.32]} />
        <meshStandardMaterial color="#cf1c2c" roughness={0.42} />
      </mesh>
      {[-3.5, 3.5].map((x) => (
        <mesh key={x} position={[x, 1.4, -2.6]}>
          <boxGeometry args={[0.32, 2.8, 0.32]} />
          <meshStandardMaterial color="#1e2733" roughness={0.5} />
        </mesh>
      ))}

      {/* P1 Center Step (y=0.85) */}
      <group position={[0, 0, 0]}>
        <mesh position={[0, 0.425, 0]} castShadow receiveShadow>
          <boxGeometry args={[1.38, 0.85, 1.24]} />
          <meshStandardMaterial color="#f4efe5" roughness={0.55} />
        </mesh>
        <mesh position={[0, 0.84, 0]}>
          <boxGeometry args={[1.44, 0.06, 1.30]} />
          <meshStandardMaterial color="#f5c842" roughness={0.32} metalness={0.55} />
        </mesh>
        {tex1 && (
          <mesh position={[0, 0.42, 0.63]}>
            <planeGeometry args={[0.92, 0.64]} />
            <meshBasicMaterial map={tex1} toneMapped={false} />
          </mesh>
        )}
      </group>

      {/* P2 Left Step (x=-1.45, y=0.55) */}
      <group position={[-1.45, 0, 0.06]}>
        <mesh position={[0, 0.275, 0]} castShadow receiveShadow>
          <boxGeometry args={[1.32, 0.55, 1.18]} />
          <meshStandardMaterial color="#dfe5ec" roughness={0.58} />
        </mesh>
        <mesh position={[0, 0.54, 0]}>
          <boxGeometry args={[1.38, 0.05, 1.24]} />
          <meshStandardMaterial color={pal2.primary} roughness={0.38} />
        </mesh>
        {tex2 && (
          <mesh position={[0, 0.28, 0.60]}>
            <planeGeometry args={[0.78, 0.46]} />
            <meshBasicMaterial map={tex2} toneMapped={false} />
          </mesh>
        )}
      </group>

      {/* P3 Right Step (x=+1.45, y=0.35) */}
      <group position={[1.45, 0, 0.10]}>
        <mesh position={[0, 0.175, 0]} castShadow receiveShadow>
          <boxGeometry args={[1.32, 0.35, 1.18]} />
          <meshStandardMaterial color="#cfd7e2" roughness={0.60} />
        </mesh>
        <mesh position={[0, 0.34, 0]}>
          <boxGeometry args={[1.38, 0.05, 1.24]} />
          <meshStandardMaterial color={pal3.primary} roughness={0.38} />
        </mesh>
        {tex3 && (
          <mesh position={[0, 0.17, 0.60]}>
            <planeGeometry args={[0.68, 0.30]} />
            <meshBasicMaterial map={tex3} toneMapped={false} />
          </mesh>
        )}
      </group>

      {/* Golden F1 Trophy on front pedestal */}
      <group position={[0, 0, 1.18]}>
        <mesh position={[0, 0.24, 0]} castShadow>
          <cylinderGeometry args={[0.22, 0.28, 0.48, 18]} />
          <meshStandardMaterial color="#181f29" roughness={0.45} metalness={0.4} />
        </mesh>
        <mesh position={[0, 0.56, 0]}>
          <cylinderGeometry args={[0.06, 0.10, 0.24, 14]} />
          <meshStandardMaterial color="#f2c14e" roughness={0.22} metalness={0.82} />
        </mesh>
        <mesh position={[0, 0.78, 0]}>
          <cylinderGeometry args={[0.20, 0.07, 0.28, 20]} />
          <meshStandardMaterial color="#f7d560" roughness={0.20} metalness={0.85} />
        </mesh>
      </group>

      {/* Waving Checkered Flag */}
      <group ref={flagRef} position={[2.65, 0, -0.65]}>
        <mesh position={[0, 1.45, 0]}>
          <cylinderGeometry args={[0.032, 0.038, 2.9, 10]} />
          <meshStandardMaterial color="#d8e0e8" roughness={0.35} metalness={0.65} />
        </mesh>
        {flagTex && (
          <mesh position={[0.56, 2.45, 0]}>
            <planeGeometry args={[1.1, 0.78]} />
            <meshStandardMaterial map={flagTex} side={DoubleSide} roughness={0.6} />
          </mesh>
        )}
      </group>

      {/* Top 3 Stylized DriverV2 Winners */}
      <group ref={p1BounceRef} position={[0, 0.85, 0]}>
        <DriverV2
          team={p1.teamId}
          pose="fistpump"
          expression="grin"
          helmet
          visorOpen={1}
          scale={0.92}
        />
      </group>
      <group ref={p2BounceRef} position={[-1.45, 0.55, 0.06]}>
        <DriverV2
          team={p2.teamId}
          pose="wave"
          expression="keen"
          helmet
          visorOpen={1}
          rotationY={0.18}
          scale={0.90}
        />
      </group>
      <group ref={p3BounceRef} position={[1.45, 0.35, 0.10]}>
        <DriverV2
          team={p3.teamId}
          pose="standing"
          expression="relief"
          helmet
          visorOpen={1}
          rotationY={-0.18}
          scale={0.90}
        />
      </group>

      {/* Instanced 3D Confetti Shower */}
      <ConfettiShower />
    </group>
  );
}

export const PodiumScene = React.memo(function PodiumScene({ topThree = [] }) {
  const p1Pal = getTeamPalette(topThree[0]?.teamId ?? 'ferrari');
  const p2Pal = getTeamPalette(topThree[1]?.teamId ?? 'mclaren');

  return (
    <div style={{ width: '100%', height: '100%', position: 'relative', background: '#121a26' }}>
      <Canvas
        shadows
        dpr={[1, 1.5]}
        camera={{ position: [0, 2.35, 6.35], fov: 38, near: 0.1, far: 80 }}
        gl={{ antialias: true, powerPreference: 'high-performance' }}
        style={{ width: '100%', height: '100%', display: 'block' }}
      >
        <color attach="background" args={['#121a26']} />
        <fog attach="fog" args={['#121a26', 12, 34]} />

        <hemisphereLight args={['#e8f3ff', '#1b2534', 1.6]} />
        <directionalLight
          position={[4.2, 7.5, 5.5]}
          color="#fff1cf"
          intensity={2.7}
          castShadow
          shadow-mapSize-width={1024}
          shadow-mapSize-height={1024}
        />
        <directionalLight position={[-5.5, 4.0, 2.2]} color={p2Pal.primary} intensity={1.7} />
        <directionalLight position={[5.5, 4.2, -3.5]} color={p1Pal.primary} intensity={2.0} />
        <pointLight position={[0, 4.8, 1.5]} color="#ffe9a6" intensity={1.8} distance={14} />

        <PodiumWorld topThree={topThree} />
      </Canvas>
    </div>
  );
});

export default PodiumScene;
