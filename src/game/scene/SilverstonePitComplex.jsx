import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  DoubleSide,
  SRGBColorSpace,
} from 'three';
import { PIT_LANE_CONSTANTS, SILVERSTONE_PIT_LANE } from '../tracks/silverstonePitLane.js';
import { getTeamPalette } from '../../borrowed/vehicle/liveries2026.js';
import { PitCrewRig } from './PitCrewRig.jsx';
import { disposeObject3D } from './disposeUtils.js';

const fasciaTextureCache = new Map();
const signTextureCache = new Map();

function getFasciaTexture(teamId, drivers = []) {
  const nums = drivers.map((d) => d.number).join('|');
  const key = `${teamId}:${nums}`;
  if (fasciaTextureCache.has(key)) return fasciaTextureCache.get(key);
  if (typeof document === 'undefined') return null;

  const palette = getTeamPalette(teamId);
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 192;
  const ctx = canvas.getContext('2d');

  // Dark broadcast panel base with crisp team color top/bottom bars
  ctx.fillStyle = '#11161d';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = palette.primary;
  ctx.fillRect(0, 0, canvas.width, 22);
  ctx.fillRect(0, canvas.height - 14, canvas.width, 14);

  // Left diagonal color block
  ctx.fillStyle = palette.primary;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(140, 0);
  ctx.lineTo(100, canvas.height);
  ctx.lineTo(0, canvas.height);
  ctx.closePath();
  ctx.fill();

  // Accent stripe
  ctx.fillStyle = palette.accent;
  ctx.beginPath();
  ctx.moveTo(140, 0);
  ctx.lineTo(162, 0);
  ctx.lineTo(122, canvas.height);
  ctx.lineTo(100, canvas.height);
  ctx.closePath();
  ctx.fill();

  // Short team code in left block
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 54px "Bahnschrift", "Arial Narrow", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(palette.shortName, 58, 102);

  // Team Grid Name + Driver Numbers
  const numLabel = drivers.length >= 2
    ? `#${drivers[0].number}  |  #${drivers[1].number}`
    : drivers.length === 1
      ? `#${drivers[0].number}`
      : `#${palette.defaultNumber}`;

  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 66px "Bahnschrift", "Arial Narrow", Arial, sans-serif';
  ctx.fillText(palette.gridName.toUpperCase(), 188, 98);

  ctx.textAlign = 'right';
  ctx.fillStyle = palette.accent === '#1d2228' ? '#f5c842' : palette.accent;
  ctx.font = '900 60px "Bahnschrift", "Arial Narrow", Arial, sans-serif';
  ctx.fillText(numLabel, 988, 100);

  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  fasciaTextureCache.set(key, tex);
  return tex;
}

function getSpeedSignTexture(text = '80', bgColor = '#dc2626') {
  const key = `${text}:${bgColor}`;
  if (signTextureCache.has(key)) return signTextureCache.get(key);
  if (typeof document === 'undefined') return null;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#151b23';
  ctx.fillRect(0, 0, 256, 256);

  ctx.beginPath();
  ctx.arc(128, 128, 104, 0, Math.PI * 2);
  ctx.fillStyle = '#f8fafc';
  ctx.fill();
  ctx.lineWidth = 22;
  ctx.strokeStyle = bgColor;
  ctx.stroke();

  ctx.fillStyle = '#11161c';
  ctx.font = '900 108px "Bahnschrift", "Arial Narrow", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, 134);

  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.needsUpdate = true;
  signTextureCache.set(key, tex);
  return tex;
}

function buildSweptRibbonGeometry(alongStart, alongEnd, segments, getWidthRange, yOffsetFn) {
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let i = 0; i <= segments; i += 1) {
    const t = i / segments;
    const along = alongStart + (alongEnd - alongStart) * t;
    const [leftOff, rightOff] = getWidthRange(along, t);
    const y = yOffsetFn ? yOffsetFn(along, t) : 0.01;
    const pLeft = SILVERSTONE_PIT_LANE.samplePit(along, leftOff);
    const pRight = SILVERSTONE_PIT_LANE.samplePit(along, rightOff);

    positions.push(pLeft.x, y, pLeft.z);
    positions.push(pRight.x, y, pRight.z);
    uvs.push(0, t * 24);
    uvs.push(1, t * 24);

    if (i < segments) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geo.setAttribute('uv', new BufferAttribute(new Float32Array(uvs), 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildPitLaneGeometries() {
  const { totalLength, speedLimitStart, speedLimitEnd } = SILVERSTONE_PIT_LANE;
  const halfFast = PIT_LANE_CONSTANTS.FAST_LANE_WIDTH * 0.5;
  const workW = PIT_LANE_CONSTANTS.WORKING_LANE_WIDTH;

  const smoothstep = (edge0, edge1, x) => {
    const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
    return t * t * (3 - 2 * t);
  };

  // Fast lane + entry/exit chutes
  const fastLane = buildSweptRibbonGeometry(
    0,
    totalLength,
    180,
    (along) => {
      const blendIn = smoothstep(speedLimitStart - 38, speedLimitStart + 8, along);
      const blendOut = 1 - smoothstep(speedLimitEnd - 8, speedLimitEnd + 38, along);
      const isStraight = Math.min(blendIn, blendOut);
      const half = 2.8 * (1 - isStraight) + (halfFast + 0.45) * isStraight;
      return [half + 0.35, -half];
    },
    (along) => {
      // Taper cleanly at Vale merge & Abbey merge to avoid z-fighting with main asphalt
      const startTaper = smoothstep(0, 14, along);
      const endTaper = 1 - smoothstep(totalLength - 14, totalLength, along);
      return -0.004 + Math.min(startTaper, endTaper) * 0.012;
    },
  );

  // Working lane + pit-box apron (strictly along the Wing straight)
  const workingLane = buildSweptRibbonGeometry(
    speedLimitStart - 22,
    speedLimitEnd + 22,
    72,
    (along) => {
      const blendIn = smoothstep(speedLimitStart - 22, speedLimitStart + 10, along);
      const blendOut = 1 - smoothstep(speedLimitEnd - 10, speedLimitEnd + 22, along);
      const w = (workW + 1.65) * Math.min(blendIn, blendOut);
      return [-halfFast, -(halfFast + w)];
    },
    () => 0.009,
  );

  // Concrete pit wall (1.05m tall, straddling pit wall offset +3.15m left of fast lane)
  const wallStart = speedLimitStart - 20;
  const wallEnd = speedLimitEnd + 24;
  const wallCount = 34;
  const wallSegments = [];
  for (let i = 0; i < wallCount; i += 1) {
    const a0 = wallStart + ((wallEnd - wallStart) * i) / wallCount;
    const a1 = wallStart + ((wallEnd - wallStart) * (i + 1)) / wallCount;
    const p0 = SILVERSTONE_PIT_LANE.samplePit(a0, 3.15);
    const p1 = SILVERSTONE_PIT_LANE.samplePit(a1, 3.15);
    const len = Math.hypot(p1.x - p0.x, p1.z - p0.z);
    wallSegments.push({
      x: (p0.x + p1.x) * 0.5,
      z: (p0.z + p1.z) * 0.5,
      heading: Math.atan2(p1.x - p0.x, p1.z - p0.z),
      len: len + 0.12,
    });
  }

  // Dashed lane divider strip between fast & working lanes
  const dashList = [];
  for (let a = speedLimitStart + 2; a < speedLimitEnd - 2; a += 6.0) {
    const p = SILVERSTONE_PIT_LANE.samplePit(a, -halfFast);
    dashList.push({ x: p.x, z: p.z, heading: p.heading });
  }

  // Vale entry red/white kerbs
  const entryKerbs = [];
  for (let i = 0; i < 10; i += 1) {
    const a = 4 + i * 2.1;
    const p = SILVERSTONE_PIT_LANE.samplePit(a, -3.15);
    entryKerbs.push({ x: p.x, z: p.z, heading: p.heading, red: i % 2 === 0 });
  }

  // Abbey white pit-exit blend line
  const exitBlend = buildSweptRibbonGeometry(
    totalLength - 46,
    totalLength,
    18,
    () => [2.95, 2.72],
    () => 0.015,
  );

  // Illuminated box-entry guidance chevron positions (Vale pit fork)
  const chevrons = [];
  for (let i = 0; i < 6; i += 1) {
    const a = 12 + i * 9.5;
    const p = SILVERSTONE_PIT_LANE.samplePit(a, 0);
    chevrons.push({ x: p.x, z: p.z, heading: p.heading, index: i });
  }

  // Iconic Silverstone Wing building anchor (center of all 11 bays)
  const midAlong = (speedLimitStart + speedLimitEnd) * 0.5;
  const wingCenter = SILVERSTONE_PIT_LANE.samplePit(midAlong, -9.95 - 5.2);
  const wingLength = PIT_LANE_CONSTANTS.BAY_SPACING * 11 + 26;

  const limitStartLeft = SILVERSTONE_PIT_LANE.samplePit(speedLimitStart, 2.95);
  const limitStartRight = SILVERSTONE_PIT_LANE.samplePit(speedLimitStart, -3.85);
  const limitEndLeft = SILVERSTONE_PIT_LANE.samplePit(speedLimitEnd, 2.95);
  const limitEndRight = SILVERSTONE_PIT_LANE.samplePit(speedLimitEnd, -3.85);
  const limitLineStart = SILVERSTONE_PIT_LANE.samplePit(speedLimitStart, -1.6);
  const limitLineEnd = SILVERSTONE_PIT_LANE.samplePit(speedLimitEnd, -1.6);
  const bollardPose = SILVERSTONE_PIT_LANE.samplePit(5.5, 3.05);

  return {
    fastLane,
    workingLane,
    wallSegments,
    dashList,
    entryKerbs,
    exitBlend,
    chevrons,
    wingCenter,
    wingLength,
    limitStartLeft,
    limitStartRight,
    limitEndLeft,
    limitEndRight,
    limitLineStart,
    limitLineEnd,
    bollardPose,
  };
}

function TeamGarageBay({ box, isPlayerTeam, pitRequested, teamPitStatesRef, playerPitStateRef }) {
  const palette = useMemo(() => getTeamPalette(box.teamId), [box.teamId]);
  const fasciaTex = useMemo(
    () => getFasciaTexture(box.teamId, box.drivers),
    [box.teamId, box.drivers],
  );
  const redLightMatRef = useRef(null);
  const amberLightMatRef = useRef(null);
  const greenLightMatRef = useRef(null);
  const highlightMatRef = useRef(null);

  useFrame(({ clock }) => {
    const ps = teamPitStatesRef?.current?.[box.teamId] ?? (isPlayerTeam ? playerPitStateRef?.current : null);
    const light = ps?.releaseLight ?? 'idle';
    const t = clock.elapsedTime;

    if (redLightMatRef.current) {
      const on = light === 'red';
      redLightMatRef.current.color.set(on ? '#ff2b20' : '#2d1c1c');
      redLightMatRef.current.emissive.set(on ? '#ff2418' : '#000000');
      redLightMatRef.current.emissiveIntensity = on ? 2.6 : 0;
    }
    if (amberLightMatRef.current) {
      const on = light === 'amber';
      amberLightMatRef.current.color.set(on ? '#ffc82e' : '#2d2618');
      amberLightMatRef.current.emissive.set(on ? '#ffb018' : '#000000');
      amberLightMatRef.current.emissiveIntensity = on ? 2.4 : 0;
    }
    if (greenLightMatRef.current) {
      const on = light === 'green' || (!ps && light === 'idle');
      greenLightMatRef.current.color.set(on ? '#22e568' : '#182b1e');
      greenLightMatRef.current.emissive.set(on ? '#16d95b' : '#000000');
      greenLightMatRef.current.emissiveIntensity = on ? (light === 'green' ? 2.8 : 0.45) : 0;
    }
    if (isPlayerTeam && highlightMatRef.current) {
      highlightMatRef.current.opacity = pitRequested ? (0.48 + 0.34 * Math.sin(t * 7.5)) : 0;
    }
  });

  const bayW = PIT_LANE_CONSTANTS.BAY_WIDTH;
  const bayD = PIT_LANE_CONSTANTS.GARAGE_DEPTH;
  const wallH = 5.4;

  return (
    <group name={`team-garage-${box.teamId}`}>
      {/* Garage Structure anchored at bayPose (-X is into garage, +X is toward working lane) */}
      <group position={[box.bayPose.x, 0, box.bayPose.z]} rotation={[0, box.bayPose.heading, 0]}>
        {/* Bright satin resin-epoxy interior floor */}
        <mesh position={[-bayD * 0.5, 0.015, 0]} receiveShadow>
          <boxGeometry args={[bayD, 0.03, bayW]} />
          <meshStandardMaterial color="#cfd6de" roughness={0.28} metalness={0.14} />
        </mesh>
        {/* Team color floor perimeter stripes */}
        <mesh position={[-bayD * 0.5, 0.032, bayW * 0.43]}>
          <boxGeometry args={[bayD - 0.6, 0.01, 0.55]} />
          <meshStandardMaterial color={palette.primary} roughness={0.35} />
        </mesh>
        <mesh position={[-bayD * 0.5, 0.032, -bayW * 0.43]}>
          <boxGeometry args={[bayD - 0.6, 0.01, 0.55]} />
          <meshStandardMaterial color={palette.primary} roughness={0.35} />
        </mesh>
        <mesh position={[-0.35, 0.032, 0]}>
          <boxGeometry args={[0.35, 0.01, bayW - 1.2]} />
          <meshStandardMaterial color={palette.accent} roughness={0.35} />
        </mesh>

        {/* Back wall & side divider walls */}
        <mesh position={[-bayD, wallH * 0.5, 0]}>
          <boxGeometry args={[0.4, wallH, bayW + 0.4]} />
          <meshStandardMaterial color="#1f2630" roughness={0.65} />
        </mesh>
        {/* Team accent back wall banner */}
        <mesh position={[-bayD + 0.24, 3.0, 0]}>
          <boxGeometry args={[0.08, 2.2, bayW * 0.72]} />
          <meshStandardMaterial color={palette.primary} roughness={0.42} />
        </mesh>
        <mesh position={[-bayD * 0.5, wallH * 0.5, bayW * 0.5]}>
          <boxGeometry args={[bayD, wallH, 0.45]} />
          <meshStandardMaterial color="#252d38" roughness={0.6} />
        </mesh>
        <mesh position={[-bayD * 0.5, wallH * 0.5, -bayW * 0.5]}>
          <boxGeometry args={[bayD, wallH, 0.45]} />
          <meshStandardMaterial color="#252d38" roughness={0.6} />
        </mesh>

        {/* Ceiling slab + recessed LED light panels */}
        <mesh position={[-bayD * 0.5, wallH, 0]}>
          <boxGeometry args={[bayD + 1.0, 0.36, bayW + 0.6]} />
          <meshStandardMaterial color="#1a2028" roughness={0.55} />
        </mesh>
        {[-6.5, 0, 6.5].map((lz) => (
          <mesh key={lz} position={[-bayD * 0.48, wallH - 0.22, lz]}>
            <boxGeometry args={[5.2, 0.06, 1.1]} />
            <meshBasicMaterial color="#eef6ff" toneMapped={false} />
          </mesh>
        ))}

        {/* Front header pillars + Illuminated Overhead Fascia Sign */}
        <mesh position={[0.1, 2.35, bayW * 0.48]}>
          <boxGeometry args={[0.55, 4.7, 0.65]} />
          <meshStandardMaterial color={palette.primary} roughness={0.38} />
        </mesh>
        <mesh position={[0.1, 2.35, -bayW * 0.48]}>
          <boxGeometry args={[0.55, 4.7, 0.65]} />
          <meshStandardMaterial color={palette.primary} roughness={0.38} />
        </mesh>
        <mesh position={[0.26, 5.28, 0]}>
          <boxGeometry args={[0.42, 1.48, bayW - 0.4]} />
          <meshStandardMaterial color="#12171e" roughness={0.48} />
        </mesh>
        {fasciaTex && (
          <mesh position={[0.50, 5.28, 0]} rotation={[0, Math.PI / 2, 0]}>
            <planeGeometry args={[10.8, 1.38]} />
            <meshBasicMaterial map={fasciaTex} toneMapped={false} />
          </mesh>
        )}

        {/* Garage interior props: carbon tool cabinets, tyre trolleys, spare wing rack */}
        {[-8.2, 8.2].map((pz) => (
          <mesh key={pz} position={[-bayD + 1.2, 0.65, pz]}>
            <boxGeometry args={[1.2, 1.3, 3.2]} />
            <meshStandardMaterial color="#1e242c" roughness={0.46} metalness={0.4} />
          </mesh>
        ))}
        {/* Stacked tyre trolleys */}
        {[-4.2, 4.2].map((tz) => (
          <group key={tz} position={[-bayD + 2.8, 0, tz]}>
            {[0.25, 0.60, 0.95].map((ty, idx) => (
              <mesh key={idx} position={[0, ty, 0]}>
                <cylinderGeometry args={[0.35, 0.35, 0.30, 14]} />
                <meshStandardMaterial color="#171b20" roughness={0.85} />
              </mesh>
            ))}
          </group>
        ))}
        {/* Spare front wing rack */}
        <group position={[-bayD + 3.2, 0.9, 0]}>
          <mesh>
            <boxGeometry args={[0.6, 0.14, 1.9]} />
            <meshStandardMaterial color={palette.primary} roughness={0.35} />
          </mesh>
          <mesh position={[0, 0.45, 0]}>
            <boxGeometry args={[0.6, 0.14, 1.9]} />
            <meshStandardMaterial color={palette.accent} roughness={0.35} />
          </mesh>
        </group>

        {/* Overhead Cantilevered Pit-Stop Gantry (y = 4.65m clear height above working lane) */}
        <group position={[4.4, 4.65, 0]}>
          <mesh position={[-2.2, 0.15, -1.6]}>
            <boxGeometry args={[4.8, 0.18, 0.22]} />
            <meshStandardMaterial color="#1d242e" roughness={0.48} metalness={0.55} />
          </mesh>
          <mesh position={[-2.2, 0.15, 1.6]}>
            <boxGeometry args={[4.8, 0.18, 0.22]} />
            <meshStandardMaterial color="#1d242e" roughness={0.48} metalness={0.55} />
          </mesh>
          {/* Team color gantry crossbeam */}
          <mesh position={[0.1, 0.15, 0]}>
            <boxGeometry args={[0.34, 0.32, 3.8]} />
            <meshStandardMaterial color={palette.primary} roughness={0.35} />
          </mesh>
          {/* Release Traffic Light Pod (RED / AMBER / GREEN) */}
          <mesh position={[0.12, -0.36, 0]}>
            <boxGeometry args={[0.28, 0.86, 0.34]} />
            <meshStandardMaterial color="#10151c" roughness={0.5} />
          </mesh>
          <mesh position={[0.12, -0.14, 0.18]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.095, 0.095, 0.04, 14]} />
            <meshStandardMaterial
              ref={redLightMatRef}
              color="#2d1c1c"
              emissive="#000000"
              toneMapped={false}
            />
          </mesh>
          <mesh position={[0.12, -0.36, 0.18]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.095, 0.095, 0.04, 14]} />
            <meshStandardMaterial
              ref={amberLightMatRef}
              color="#2d2618"
              emissive="#000000"
              toneMapped={false}
            />
          </mesh>
          <mesh position={[0.12, -0.58, 0.18]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.095, 0.095, 0.04, 14]} />
            <meshStandardMaterial
              ref={greenLightMatRef}
              color="#182b1e"
              emissive="#000000"
              toneMapped={false}
            />
          </mesh>
        </group>
      </group>

      {/* Painted White Pit-Stop Box + Bright Yellow Front-Wheel L-Stop Brackets */}
      <group position={[box.stopPose.x, 0.016, box.stopPose.z]} rotation={[0, box.stopPose.heading, 0]}>
        <mesh position={[0, 0, 2.75]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[2.55, 0.16]} />
          <meshBasicMaterial color="#f5f7fa" />
        </mesh>
        <mesh position={[-1.22, 0, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.14, 5.6]} />
          <meshBasicMaterial color="#f5f7fa" />
        </mesh>
        <mesh position={[1.22, 0, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.14, 5.6]} />
          <meshBasicMaterial color="#f5f7fa" />
        </mesh>
        {/* Yellow front-wheel stop brackets */}
        {[-0.86, 0.86].map((bx) => (
          <mesh key={bx} position={[bx, 0.002, 1.95]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[0.48, 0.14]} />
            <meshBasicMaterial color="#f5c842" />
          </mesh>
        ))}

        {/* Pulsing cyan highlight frame when player requests a pit stop */}
        {isPlayerTeam && (
          <group position={[0, 0.01, 0]}>
            <mesh position={[0, 0, 3.15]} rotation={[-Math.PI / 2, 0, 0]}>
              <planeGeometry args={[3.4, 0.28]} />
              <meshBasicMaterial ref={highlightMatRef} color="#00e5ff" transparent opacity={0} toneMapped={false} />
            </mesh>
            <mesh position={[0, 0, -3.15]} rotation={[-Math.PI / 2, 0, 0]}>
              <planeGeometry args={[3.4, 0.28]} />
              <meshBasicMaterial color="#00e5ff" transparent opacity={pitRequested ? 0.65 : 0} toneMapped={false} />
            </mesh>
            <mesh position={[1.65, 0, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <planeGeometry args={[0.26, 6.5]} />
              <meshBasicMaterial color="#00e5ff" transparent opacity={pitRequested ? 0.65 : 0} toneMapped={false} />
            </mesh>
            <mesh position={[-1.65, 0, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <planeGeometry args={[0.26, 6.5]} />
              <meshBasicMaterial color="#00e5ff" transparent opacity={pitRequested ? 0.65 : 0} toneMapped={false} />
            </mesh>
          </group>
        )}
      </group>

      {/* Matching Team Pit-Wall Command Booth */}
      <group position={[box.pitWallPose.x, 1.05, box.pitWallPose.z]} rotation={[0, box.pitWallPose.heading, 0]}>
        <mesh position={[0, 1.15, 0]}>
          <boxGeometry args={[1.35, 2.3, 4.6]} />
          <meshStandardMaterial color="#181f28" roughness={0.55} transparent opacity={0.18} />
        </mesh>
        {/* Base desk */}
        <mesh position={[0, 0.42, 0]}>
          <boxGeometry args={[1.1, 0.84, 4.2]} />
          <meshStandardMaterial color="#1a212b" roughness={0.52} />
        </mesh>
        {/* Canopy roof + team fascia */}
        <mesh position={[0, 2.28, 0]}>
          <boxGeometry args={[1.55, 0.16, 4.8]} />
          <meshStandardMaterial color="#1f2732" roughness={0.48} />
        </mesh>
        <mesh position={[0.72, 2.18, 0]}>
          <boxGeometry args={[0.10, 0.28, 4.6]} />
          <meshStandardMaterial color={palette.primary} roughness={0.38} />
        </mesh>
        {/* Triple glowing telemetry monitors */}
        {[-1.1, 0, 1.1].map((mz) => (
          <mesh key={mz} position={[0.18, 1.15, mz]} rotation={[0, -Math.PI / 2, 0]}>
            <planeGeometry args={[0.72, 0.42]} />
            <meshBasicMaterial color="#38bdf8" toneMapped={false} />
          </mesh>
        ))}
        {/* Booth pillars */}
        {[-2.1, 2.1].map((pz) => (
          <mesh key={pz} position={[0, 1.14, pz]}>
            <boxGeometry args={[0.14, 2.28, 0.14]} />
            <meshStandardMaterial color={palette.primary} roughness={0.4} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

/**
 * 100% scratch-built Silverstone Wing Pit Complex:
 * - Swept fast + working pit lane asphalt
 * - Concrete pit wall + catch-fence posts + 80 km/h speed limit lines & boards
 * - 11-Team custom-skinned garages with illuminated driver-number fascia
 * - Live cantilevered release traffic lights + pulsing BOX entry chevrons
 * - Animated scratch-built PitCrewRig at the player's own team box
 */
export const SilverstonePitComplex = React.memo(function SilverstonePitComplex({
  playerTeamId = 'ferrari',
  pitRequested = false,
  playerPitStateRef,
  teamPitStatesRef,
}) {
  const rootRef = useRef(null);
  const geo = useMemo(buildPitLaneGeometries, []);
  const speed80Tex = useMemo(() => getSpeedSignTexture('80', '#dc2626'), []);
  const chevronRefs = useRef([]);

  useEffect(() => () => {
    const skipSet = new Set();
    fasciaTextureCache.forEach((tex) => skipSet.add(tex));
    signTextureCache.forEach((tex) => skipSet.add(tex));
    disposeObject3D(rootRef.current, skipSet);
  }, []);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    for (let i = 0; i < chevronRefs.current.length; i += 1) {
      const mat = chevronRefs.current[i];
      if (!mat) continue;
      if (!pitRequested) {
        mat.opacity = 0;
        continue;
      }
      const wave = 0.5 + 0.5 * Math.sin(t * 9 - i * 1.15);
      mat.opacity = 0.25 + wave * 0.72;
    }
  });

  return (
    <group ref={rootRef} name="silverstone-pit-complex-v2">
      {/* Swept Fast Lane & Entry/Exit Chutes */}
      <mesh name="pit-fast-lane" geometry={geo.fastLane} receiveShadow>
        <meshStandardMaterial
          color="#2c323b"
          roughness={0.86}
          side={DoubleSide}
          polygonOffset
          polygonOffsetFactor={1}
          polygonOffsetUnits={1}
        />
      </mesh>

      {/* Swept Working Lane & Pit Apron */}
      <mesh name="pit-working-lane" geometry={geo.workingLane} receiveShadow>
        <meshStandardMaterial
          color="#3c4450"
          roughness={0.78}
          side={DoubleSide}
          polygonOffset
          polygonOffsetFactor={1}
          polygonOffsetUnits={1}
        />
      </mesh>

      {/* Abbey White Pit-Exit Blend Line */}
      <mesh name="pit-exit-blend-line" geometry={geo.exitBlend}>
        <meshBasicMaterial color="#f2f5f9" side={DoubleSide} />
      </mesh>

      {/* Fast / Working Lane White Dashed Divider */}
      {geo.dashList.map((d, i) => (
        <group key={i} position={[d.x, 0.015, d.z]} rotation={[0, d.heading, 0]}>
          <mesh rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[0.16, 2.4]} />
            <meshBasicMaterial color="#e8edf2" />
          </mesh>
        </group>
      ))}

      {/* Painted 80 km/h Speed-Limit Entry & Exit Lines */}
      <group position={[geo.limitLineStart.x, 0.018, geo.limitLineStart.z]} rotation={[0, geo.limitLineStart.heading, 0]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[9.4, 0.42]} />
          <meshBasicMaterial color="#f4f6f9" />
        </mesh>
      </group>
      <group position={[geo.limitLineEnd.x, 0.018, geo.limitLineEnd.z]} rotation={[0, geo.limitLineEnd.heading, 0]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[9.4, 0.42]} />
          <meshBasicMaterial color="#f4f6f9" />
        </mesh>
      </group>

      {/* Twin Trackside 80 km/h Speed-Limit Boards */}
      {[geo.limitStartLeft, geo.limitStartRight, geo.limitEndLeft, geo.limitEndRight].map((pose, i) => (
        <group key={i} position={[pose.x, 0, pose.z]} rotation={[0, pose.heading + Math.PI, 0]}>
          <mesh position={[0, 1.0, 0]}>
            <cylinderGeometry args={[0.045, 0.05, 2.0, 10]} />
            <meshStandardMaterial color="#cfd6de" roughness={0.4} metalness={0.5} />
          </mesh>
          <mesh position={[0, 2.05, 0]}>
            <boxGeometry args={[0.92, 0.92, 0.12]} />
            <meshStandardMaterial color="#161c24" roughness={0.45} />
          </mesh>
          {speed80Tex && (
            <mesh position={[0, 2.05, 0.07]}>
              <planeGeometry args={[0.84, 0.84]} />
              <meshBasicMaterial map={speed80Tex} toneMapped={false} />
            </mesh>
          )}
        </group>
      ))}

      {/* Vale Entry Chicane Red/White Kerbs & Orange Apex Bollard */}
      {geo.entryKerbs.map((k, i) => (
        <mesh key={i} position={[k.x, 0.04, k.z]} rotation={[0, k.heading, 0]}>
          <boxGeometry args={[0.62, 0.08, 1.95]} />
          <meshStandardMaterial color={k.red ? '#d62432' : '#f2f4f7'} roughness={0.8} />
        </mesh>
      ))}
      <group position={[geo.bollardPose.x, 0, geo.bollardPose.z]}>
        <mesh position={[0, 0.04, 0]}>
          <cylinderGeometry args={[0.22, 0.24, 0.08, 12]} />
          <meshStandardMaterial color="#1c222a" roughness={0.8} />
        </mesh>
        <mesh position={[0, 0.44, 0]}>
          <cylinderGeometry args={[0.085, 0.105, 0.78, 12]} />
          <meshStandardMaterial color="#f97316" roughness={0.5} />
        </mesh>
      </group>

      {/* Continuous Concrete Pit Wall + Catch-Fence Posts */}
      {geo.wallSegments.map((seg, i) => (
        <group key={i} position={[seg.x, 0, seg.z]} rotation={[0, seg.heading, 0]}>
          <mesh position={[0, 0.52, 0]} receiveShadow>
            <boxGeometry args={[0.56, 1.05, seg.len]} />
            <meshStandardMaterial color="#bfc7d0" roughness={0.88} />
          </mesh>
          <mesh position={[0, 1.08, 0]}>
            <boxGeometry args={[0.60, 0.08, seg.len]} />
            <meshStandardMaterial color="#e02d39" roughness={0.62} />
          </mesh>
          <mesh position={[0, 2.05, 0]}>
            <cylinderGeometry args={[0.032, 0.036, 2.0, 6]} />
            <meshStandardMaterial color="#5c6672" roughness={0.55} metalness={0.55} />
          </mesh>
        </group>
      ))}

      {/* Animated Cyan Box-Entry Guidance Chevrons at Vale Fork */}
      {geo.chevrons.map((c, i) => (
        <group
          key={c.index}
          position={[c.x, 0.03, c.z]}
          rotation={[0, c.heading, 0]}
        >
          <mesh position={[-0.75, 0, 0]} rotation={[-Math.PI / 2, 0, 0.65]}>
            <planeGeometry args={[1.9, 0.36]} />
            <meshBasicMaterial
              ref={(el) => { chevronRefs.current[i] = el; }}
              color="#00e5ff"
              transparent
              opacity={0}
              toneMapped={false}
            />
          </mesh>
          <mesh position={[0.75, 0, 0]} rotation={[-Math.PI / 2, 0, -0.65]}>
            <planeGeometry args={[1.9, 0.36]} />
            <meshBasicMaterial
              color="#00e5ff"
              transparent
              opacity={pitRequested ? 0.65 : 0}
              toneMapped={false}
            />
          </mesh>
        </group>
      ))}

      {/* 1:1 Scale-Accurate Jagged Silverstone Wing Building & Crimson Trim Strip */}
      <group
        name="silverstone-wing-shell"
        position={[geo.wingCenter.x, 0, geo.wingCenter.z]}
        rotation={[0, geo.wingCenter.heading, 0]}
      >
        {/* Main rear tower volume behind all 11 pit bays */}
        <mesh position={[-10.2, 6.4, 0]}>
          <boxGeometry args={[10.5, 12.8, geo.wingLength]} />
          <meshStandardMaterial color="#1f2732" roughness={0.62} metalness={0.28} />
        </mesh>
        {/* Signature Silverstone crimson fascia trim */}
        <mesh position={[4.5, 6.9, 0]}>
          <boxGeometry args={[0.9, 0.68, geo.wingLength + 2]} />
          <meshStandardMaterial color="#cf1c2c" roughness={0.42} />
        </mesh>
        {/* Upper glazed hospitality ribbon */}
        <mesh position={[-4.6, 9.2, 0]}>
          <boxGeometry args={[0.5, 3.2, geo.wingLength - 8]} />
          <meshStandardMaterial color="#38bdf8" roughness={0.18} metalness={0.65} transparent opacity={0.45} />
        </mesh>
        {/* Iconic jagged cantilevered aluminum Wing roof sections */}
        {[-120, -60, 0, 60, 120].map((rz, idx) => (
          <mesh
            key={rz}
            position={[-2.4 + (idx % 2) * 1.4, 12.4 + (idx % 2) * 0.5, rz]}
            rotation={[0, 0, idx % 2 === 0 ? -0.14 : -0.06]}
          >
            <boxGeometry args={[18.5, 0.95, 64]} />
            <meshStandardMaterial color="#cfd7e0" roughness={0.38} metalness={0.58} />
          </mesh>
        ))}
      </group>

      {/* 11-Team Custom-Skinned Pit Garages, Gantries, Boxes, Live Lights & Animated Pit Crews */}
      {SILVERSTONE_PIT_LANE.teamBoxList.map((box) => (
        <React.Fragment key={box.teamId}>
          <TeamGarageBay
            box={box}
            isPlayerTeam={box.teamId === playerTeamId}
            pitRequested={pitRequested}
            teamPitStatesRef={teamPitStatesRef}
            playerPitStateRef={playerPitStateRef}
          />
          <PitCrewRig
            teamId={box.teamId}
            stopPose={box.stopPose}
            teamPitStatesRef={teamPitStatesRef}
            pitStateRef={box.teamId === playerTeamId ? playerPitStateRef : undefined}
          />
        </React.Fragment>
      ))}
    </group>
  );
});

export default SilverstonePitComplex;
