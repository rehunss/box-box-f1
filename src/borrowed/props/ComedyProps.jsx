import React, { useMemo } from 'react';
import { CanvasTexture, DoubleSide, SRGBColorSpace } from 'three';
import { getTeamPalette } from '../vehicle/liveries2026.js';

function makeBoardTexture({ heading = 'PLAN G ???', lines = ['1. STAY OUT', '2. CHECK DATA', '3. PRAY'], accent = '#cf1c2c', dark = false }) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');

  ctx.fillStyle = dark ? '#141a22' : '#f4efe5';
  ctx.fillRect(0, 0, 512, 512);

  // Header stripe
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, 512, 108);

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 54px "Bahnschrift", "Arial Narrow", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(heading, 256, 56);

  ctx.textAlign = 'left';
  ctx.fillStyle = dark ? '#f4f7fb' : '#20262c';
  ctx.font = '800 44px "Bahnschrift", "Arial Narrow", Arial, sans-serif';
  lines.slice(0, 5).forEach((line, i) => {
    ctx.fillText(line, 42, 178 + i * 68);
  });

  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Reusable Physical Strategy Whiteboard / Easel (pass any heading + lines for instant comedy/education gags!).
 */
export function StrategyBoardV2({
  heading = 'PLAN G ???',
  lines = ['A: UNDERCUT', 'B: OVERCUT', 'C: STAY OUT', 'G: WE ARE CHECKING'],
  accent = '#cf1c2c',
  at = [0, 0, 0],
  rotationY = 0,
}) {
  const tex = useMemo(() => makeBoardTexture({ heading, lines, accent }), [heading, lines, accent]);
  return (
    <group position={at} rotation={[0, rotationY, 0]}>
      {/* Wooden / Aluminium Tripod Easel Legs */}
      {[[-0.45, 0.85, 0.14], [0.45, 0.85, 0.14], [0, 0.85, -0.45]].map(([x, y, z], i) => (
        <mesh key={i} position={[x, y, z]} rotation={[i === 2 ? -0.32 : 0.12, 0, i === 0 ? 0.14 : i === 1 ? -0.14 : 0]} castShadow>
          <cylinderGeometry args={[0.025, 0.030, 1.75, 10]} />
          <meshStandardMaterial color="#3c444f" roughness={0.55} />
        </mesh>
      ))}
      {/* Board Backing + Crisp CanvasTexture Face */}
      <group position={[0, 1.32, 0.06]} rotation={[-0.12, 0, 0]}>
        <mesh castShadow>
          <boxGeometry args={[1.22, 1.22, 0.06]} />
          <meshStandardMaterial color="#252c35" roughness={0.5} />
        </mesh>
        {tex && (
          <mesh position={[0, 0, 0.035]}>
            <planeGeometry args={[1.12, 1.12]} />
            <meshStandardMaterial map={tex} roughness={0.68} />
          </mesh>
        )}
        {/* Marker tray + red/blue dry-erase pens */}
        <mesh position={[0, -0.64, 0.07]}>
          <boxGeometry args={[0.92, 0.04, 0.10]} />
          <meshStandardMaterial color="#3c444f" roughness={0.5} />
        </mesh>
        <mesh position={[-0.18, -0.60, 0.08]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.016, 0.016, 0.18, 10]} />
          <meshStandardMaterial color="#cf1c2c" />
        </mesh>
        <mesh position={[0.12, -0.60, 0.08]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.016, 0.016, 0.18, 10]} />
          <meshStandardMaterial color="#2777c5" />
        </mesh>
      </group>
    </group>
  );
}

/**
 * Team-Themed Pit-Wall Command Booth V2 (triple monitors, curved canopy, big red PANIC / RADIO button).
 */
export function PitWallBoothV2({
  team = 'ferrari',
  panicPressed = 0,
  at = [0, 0, 0],
  rotationY = 0,
}) {
  const palette = getTeamPalette(team);
  const monTex = useMemo(() => makeBoardTexture({
    heading: `${palette.shortName} PIT WALL`,
    lines: ['GAP: +1.4s', 'TYRE: SOFT', 'AERO: X-MODE', 'STATUS: CHECKING'],
    accent: palette.primary,
    dark: true,
  }), [palette]);

  return (
    <group position={at} rotation={[0, rotationY, 0]}>
      {/* Carbon Desk Pedestal */}
      <mesh position={[0, 0.48, 0]} castShadow receiveShadow>
        <boxGeometry args={[2.35, 0.96, 0.92]} />
        <meshStandardMaterial color="#1f252e" roughness={0.52} />
      </mesh>
      {/* Front Team Livery Fascia */}
      <mesh position={[0, 0.56, 0.47]}>
        <boxGeometry args={[2.22, 0.34, 0.03]} />
        <meshStandardMaterial color={palette.primary} roughness={0.36} />
      </mesh>
      {/* Curved Canopy Roof + Stanchions */}
      {[-1.08, 1.08].map(x => (
        <mesh key={x} position={[x, 1.48, -0.35]} castShadow>
          <boxGeometry args={[0.10, 1.95, 0.10]} />
          <meshStandardMaterial color="#2a323c" roughness={0.5} />
        </mesh>
      ))}
      <mesh position={[0, 2.42, 0.05]} rotation={[0.08, 0, 0]} castShadow>
        <boxGeometry args={[2.48, 0.10, 1.15]} />
        <meshStandardMaterial color={palette.primary} roughness={0.38} />
      </mesh>
      {/* Triple Strategy Monitors */}
      {[-0.68, 0, 0.68].map((x, i) => (
        <group key={i} position={[x, 1.24, 0.12]} rotation={[0, x * -0.25, 0]}>
          <mesh castShadow>
            <boxGeometry args={[0.62, 0.42, 0.04]} />
            <meshStandardMaterial color="#141920" roughness={0.45} />
          </mesh>
          {monTex && (
            <mesh position={[0, 0, -0.024]} rotation={[0, Math.PI, 0]}>
              <planeGeometry args={[0.56, 0.36]} />
              <meshStandardMaterial map={monTex} emissive="#ffffff" emissiveMap={monTex} emissiveIntensity={0.4} />
            </mesh>
          )}
        </group>
      ))}
      {/* Big Red Comedy RADIO / PANIC Button on Desk */}
      <group position={[0.45, 0.98, -0.18]}>
        <mesh>
          <cylinderGeometry args={[0.095, 0.11, 0.04, 18]} />
          <meshStandardMaterial color="#2b333d" roughness={0.45} />
        </mesh>
        <mesh position={[0, 0.035 - panicPressed * 0.018, 0]}>
          <cylinderGeometry args={[0.072, 0.076, 0.045, 18]} />
          <meshStandardMaterial color="#ff3428" emissive="#ff2418" emissiveIntensity={0.6 + panicPressed * 1.4} />
        </mesh>
      </group>
    </group>
  );
}

/**
 * Handheld Pit Board (+5s PENALTY / BOX BOX / P1) + Waving Marshall Flag + Mini Podium & Trophy.
 */
export function PitBoardAndFlags({
  boardText = '+5s PENALTY',
  boardSub = 'TRACK LIMITS',
  flagType = 'checkered', // 'checkered' | 'yellow' | 'red' | 'blue' | 'blackwhite'
  time = 0,
  at = [0, 0, 0],
}) {
  const boardTex = useMemo(() => makeBoardTexture({
    heading: boardText,
    lines: [boardSub, 'LAP 42 / 52', 'DIFF  +0.8s'],
    accent: boardText.includes('PENALTY') ? '#d94a45' : '#f5c842',
    dark: true,
  }), [boardText, boardSub]);

  const flagTex = useMemo(() => {
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 192;
    const ctx = c.getContext('2d');
    if (flagType === 'checkered') {
      const sz = 32;
      for (let y = 0; y < 6; y++) {
        for (let x = 0; x < 8; x++) {
          ctx.fillStyle = (x + y) % 2 === 0 ? '#161b22' : '#f4f7fb';
          ctx.fillRect(x * sz, y * sz, sz, sz);
        }
      }
    } else if (flagType === 'blackwhite') {
      ctx.fillStyle = '#f4f7fb';
      ctx.fillRect(0, 0, 256, 192);
      ctx.fillStyle = '#161b22';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(256, 0);
      ctx.lineTo(0, 192);
      ctx.closePath();
      ctx.fill();
    } else {
      const map = { yellow: '#f5c842', red: '#df2b2b', blue: '#2277d8' };
      ctx.fillStyle = map[flagType] ?? '#f5c842';
      ctx.fillRect(0, 0, 256, 192);
    }
    const tex = new CanvasTexture(c);
    tex.colorSpace = SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }, [flagType]);

  return (
    <group position={at}>
      {/* Pit Board on Stand (left) */}
      <group position={[-1.45, 0, 0]}>
        <mesh position={[0, 0.95, 0]} castShadow>
          <boxGeometry args={[0.96, 0.96, 0.06]} />
          <meshStandardMaterial color="#1a2028" roughness={0.5} />
        </mesh>
        {boardTex && (
          <mesh position={[0, 0.95, 0.036]}>
            <planeGeometry args={[0.88, 0.88]} />
            <meshStandardMaterial map={boardTex} roughness={0.45} />
          </mesh>
        )}
        <mesh position={[0, 0.35, 0]} castShadow>
          <cylinderGeometry args={[0.03, 0.03, 0.7, 10]} />
          <meshStandardMaterial color="#cfd6de" metalness={0.5} />
        </mesh>
      </group>

      {/* Mini P1 / P2 / P3 Podium + Golden Trophy (center) */}
      <group position={[0, 0, 0]}>
        <mesh position={[0, 0.38, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.72, 0.76, 0.68]} />
          <meshStandardMaterial color="#f4efe5" roughness={0.7} />
        </mesh>
        <mesh position={[-0.74, 0.26, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.72, 0.52, 0.68]} />
          <meshStandardMaterial color="#dde3ea" roughness={0.7} />
        </mesh>
        <mesh position={[0.74, 0.18, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.72, 0.36, 0.68]} />
          <meshStandardMaterial color="#cfd7e0" roughness={0.7} />
        </mesh>
        {/* Golden F1 Trophy on P1 */}
        <group position={[0, 0.76, 0]}>
          <mesh position={[0, 0.05, 0]}><cylinderGeometry args={[0.10, 0.12, 0.10, 16]} /><meshStandardMaterial color="#1d222a" roughness={0.4} /></mesh>
          <mesh position={[0, 0.22, 0]}><cylinderGeometry args={[0.035, 0.055, 0.24, 14]} /><meshStandardMaterial color="#f2c14e" roughness={0.25} metalness={0.75} /></mesh>
          <mesh position={[0, 0.42, 0]}><cylinderGeometry args={[0.14, 0.05, 0.24, 18]} /><meshStandardMaterial color="#f5ce5b" roughness={0.22} metalness={0.80} /></mesh>
        </group>
      </group>

      {/* Waving Marshall Flag (right) */}
      <group position={[1.55, 0, 0]} rotation={[0, 0, Math.sin(time * 5.5) * 0.18]}>
        <mesh position={[0, 0.95, 0]} castShadow>
          <cylinderGeometry args={[0.022, 0.025, 1.9, 10]} />
          <meshStandardMaterial color="#cfd6de" roughness={0.4} metalness={0.5} />
        </mesh>
        {flagTex && (
          <mesh position={[0.42, 1.56, 0]} rotation={[0, Math.sin(time * 8) * 0.16, 0]}>
            <planeGeometry args={[0.82, 0.60]} />
            <meshStandardMaterial map={flagTex} side={DoubleSide} roughness={0.68} />
          </mesh>
        )}
      </group>
    </group>
  );
}

/**
 * Clean Stylized 3D Comedy Beat Cues: 'exclaim' (!), 'question' (?), 'steam' (overheating puff), 'radio' (wave arcs).
 */
export function ComicCue3D({
  type = 'exclaim', // 'exclaim' | 'question' | 'steam' | 'radio'
  time = 0,
  at = [0, 0, 0],
  scale = 1,
}) {
  const bob = Math.sin(time * 5) * 0.06;
  return (
    <group position={[at[0], at[1] + bob, at[2]]} scale={scale}>
      {type === 'exclaim' && (
        <group>
          <mesh position={[0, 0.28, 0]} castShadow>
            <cylinderGeometry args={[0.085, 0.055, 0.44, 14]} />
            <meshStandardMaterial color="#ff3b30" emissive="#ff2418" emissiveIntensity={0.35} roughness={0.35} />
          </mesh>
          <mesh position={[0, -0.06, 0]} castShadow>
            <sphereGeometry args={[0.075, 14, 12]} />
            <meshStandardMaterial color="#ff3b30" emissive="#ff2418" emissiveIntensity={0.35} roughness={0.35} />
          </mesh>
        </group>
      )}
      {type === 'question' && (
        <group>
          <mesh position={[0, 0.34, 0]} rotation={[0, 0, -0.35]} castShadow>
            <torusGeometry args={[0.14, 0.052, 10, 24, Math.PI * 1.45]} />
            <meshStandardMaterial color="#f5c842" emissive="#e5a820" emissiveIntensity={0.3} roughness={0.35} />
          </mesh>
          <mesh position={[0, 0.12, 0]} castShadow>
            <cylinderGeometry args={[0.048, 0.048, 0.16, 12]} />
            <meshStandardMaterial color="#f5c842" roughness={0.35} />
          </mesh>
          <mesh position={[0, -0.06, 0]} castShadow>
            <sphereGeometry args={[0.068, 14, 12]} />
            <meshStandardMaterial color="#f5c842" roughness={0.35} />
          </mesh>
        </group>
      )}
      {type === 'steam' && [0, 1, 2, 3].map(i => {
        const p = (time * 1.2 + i * 0.25) % 1;
        return (
          <mesh key={i} position={[Math.sin(i * 2.1) * 0.14, p * 0.65, Math.cos(i * 1.7) * 0.12]} scale={0.09 + p * 0.14}>
            <sphereGeometry args={[1, 12, 10]} />
            <meshStandardMaterial color="#eef4f8" transparent opacity={0.82 * (1 - p)} roughness={0.9} />
          </mesh>
        );
      })}
      {type === 'radio' && [0, 1, 2].map(i => {
        const p = (time * 1.6 + i * 0.33) % 1;
        return (
          <mesh key={i} position={[0, 0.15, 0]} rotation={[0, 0, -Math.PI / 4]}>
            <torusGeometry args={[0.12 + p * 0.34, 0.022, 8, 24, Math.PI * 0.6]} />
            <meshStandardMaterial color="#38bdf8" emissive="#38bdf8" emissiveIntensity={1.2} transparent opacity={1 - p} />
          </mesh>
        );
      })}
    </group>
  );
}

/**
 * Upgraded Stylized Compact Road Hatchback V2 (for "F1 vs. everyday life" comedy shorts).
 */
export function RoadHatchbackV2({
  color = '#5c93b8',
  at = [0, 0, 0],
  rotationY = 0,
}) {
  return (
    <group position={at} rotation={[0, rotationY, 0]}>
      {/* Lower Body */}
      <mesh position={[0, 0.56, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.68, 0.62, 3.65]} />
        <meshStandardMaterial color={color} roughness={0.38} metalness={0.18} />
      </mesh>
      {/* Rounded Cabin Greenhouse */}
      <mesh position={[0, 1.08, -0.22]} castShadow>
        <boxGeometry args={[1.48, 0.54, 1.92]} />
        <meshStandardMaterial color={color} roughness={0.38} metalness={0.18} />
      </mesh>
      {/* Tinted Windows */}
      <mesh position={[0, 1.06, -0.22]}>
        <boxGeometry args={[1.51, 0.38, 1.76]} />
        <meshStandardMaterial color="#21313d" roughness={0.18} metalness={0.45} />
      </mesh>
      {/* Bumpers, Headlights & Taillights */}
      <mesh position={[0, 0.34, 1.84]}><boxGeometry args={[1.62, 0.22, 0.08]} /><meshStandardMaterial color="#252c35" roughness={0.75} /></mesh>
      <mesh position={[0, 0.34, -1.84]}><boxGeometry args={[1.62, 0.22, 0.08]} /><meshStandardMaterial color="#252c35" roughness={0.75} /></mesh>
      {[-0.56, 0.56].map(x => (
        <group key={x}>
          <mesh position={[x, 0.62, 1.84]}><boxGeometry args={[0.28, 0.14, 0.04]} /><meshStandardMaterial color="#fff8e0" emissive="#ffebb0" emissiveIntensity={1.1} /></mesh>
          <mesh position={[x, 0.64, -1.84]}><boxGeometry args={[0.30, 0.14, 0.04]} /><meshStandardMaterial color="#ff3b30" emissive="#ff2418" emissiveIntensity={1.1} /></mesh>
        </group>
      ))}
      {/* 4 Road Wheels touching y = 0 */}
      {[-0.82, 0.82].map(x => [-1.12, 1.12].map(z => (
        <group key={`${x}_${z}`} position={[x, 0.30, z]}>
          <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
            <cylinderGeometry args={[0.30, 0.30, 0.20, 22]} />
            <meshStandardMaterial color="#1d2228" roughness={0.85} />
          </mesh>
          <mesh rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.17, 0.17, 0.215, 16]} />
            <meshStandardMaterial color="#cfd6de" roughness={0.35} metalness={0.5} />
          </mesh>
        </group>
      )))}
    </group>
  );
}
