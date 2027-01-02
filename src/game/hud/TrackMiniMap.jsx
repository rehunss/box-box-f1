import React, { useMemo } from 'react';
import { getTeamPalette } from '../../borrowed/vehicle/liveries2026.js';
import { SILVERSTONE_TRACK } from '../tracks/silverstone.js';
import { SILVERSTONE_PIT_LANE } from '../tracks/silverstonePitLane.js';
import { INK } from './hudTheme.js';

const MAP_W = 176;
const MAP_H = 138;
const PAD = 12;

// Proper 90° CW rotation (det = +1) maps Silverstone's ~1724m Z-axis horizontally
// to fill the crisp 176x138 landscape card while keeping clockwise chirality.
function buildMiniMapGeometry() {
  const sampleCount = 180;
  const rawPts = [];
  let minU = Infinity;
  let maxU = -Infinity;
  let minV = Infinity;
  let maxV = -Infinity;

  for (let i = 0; i < sampleCount; i += 1) {
    const s = SILVERSTONE_TRACK.sampleTrack(i / sampleCount);
    const u = -s.z;
    const v = s.x;
    rawPts.push({ u, v, s });
    if (u < minU) minU = u;
    if (u > maxU) maxU = u;
    if (v < minV) minV = v;
    if (v > maxV) maxV = v;
  }

  const spanU = Math.max(1, maxU - minU);
  const spanV = Math.max(1, maxV - minV);
  const scale = Math.min((MAP_W - PAD * 2) / spanU, (MAP_H - PAD * 2) / spanV);
  const midU = (minU + maxU) * 0.5;
  const midV = (minV + maxV) * 0.5;

  const project = (worldX, worldZ) => ({
    x: MAP_W * 0.5 + (-worldZ - midU) * scale,
    y: MAP_H * 0.5 + (worldX - midV) * scale,
  });

  const trackPath =
    rawPts
      .map((pt, idx) => {
        const p = project(pt.s.x, pt.s.z);
        return `${idx === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`;
      })
      .join(' ') + ' Z';

  // Sample upgraded scratch-built Silverstone pit lane centerline
  let pitPath = '';
  if (SILVERSTONE_PIT_LANE?.samplePit && Number.isFinite(SILVERSTONE_PIT_LANE.totalLength)) {
    const pitSteps = 56;
    const segs = [];
    for (let i = 0; i <= pitSteps; i += 1) {
      const along = (i / pitSteps) * SILVERSTONE_PIT_LANE.totalLength;
      const pt = SILVERSTONE_PIT_LANE.samplePit(along, 0);
      if (!pt || !Number.isFinite(pt.x) || !Number.isFinite(pt.z)) continue;
      const p = project(pt.x, pt.z);
      segs.push(`${segs.length === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`);
    }
    pitPath = segs.join(' ');
  } else if (Array.isArray(SILVERSTONE_TRACK.pitAnchors)) {
    pitPath = SILVERSTONE_TRACK.pitAnchors
      .map((anchor, idx) => {
        const prog = Array.isArray(anchor) ? anchor[0] : anchor.progress ?? 0;
        const lat = Array.isArray(anchor) ? anchor[1] : anchor.lateralOffset ?? -8;
        const road = SILVERSTONE_TRACK.sampleTrack(((prog % 1) + 1) % 1);
        const p = project(road.x + road.forwardZ * lat, road.z - road.forwardX * lat);
        return `${idx === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`;
      })
      .join(' ');
  }

  // Start/finish line marker perpendicular to track at progress = 0.002
  const sf = SILVERSTONE_TRACK.sampleTrack(0.002);
  const sfCenter = project(sf.x, sf.z);
  const sfAngleDeg = Math.atan2(sf.forwardX, -sf.forwardZ) * (180 / Math.PI);

  return { trackPath, pitPath, sfCenter, sfAngleDeg, project };
}

const CACHED_MAP = buildMiniMapGeometry();

export function TrackMiniMap({ miniMapCars = [] }) {
  const { trackPath, pitPath, sfCenter, sfAngleDeg, project } = useMemo(() => CACHED_MAP, []);

  const rivals = [];
  let playerCar = null;
  let ghostCar = null;
  for (let i = 0; i < miniMapCars.length; i += 1) {
    const car = miniMapCars[i];
    if (!car || !Number.isFinite(car.x) || !Number.isFinite(car.z)) continue;
    if (car.isPlayer) playerCar = car;
    else if (car.isGhost) ghostCar = car;
    else rivals.push(car);
  }

  return (
    <div
      data-testid="track-minimap"
      style={{
        width: `${MAP_W}px`,
        height: `${MAP_H}px`,
        background: 'rgba(18, 24, 33, 0.88)',
        border: `2.5px solid ${INK}`,
        boxShadow: `4px 4px 0 ${INK}`,
        borderRadius: '8px',
        overflow: 'hidden',
        position: 'relative',
      }}
    >
      <style>{`
        @keyframes f1MiniMapPulse {
          0%, 100% { r: 6.5; opacity: 0.55; }
          50% { r: 10.5; opacity: 0.1; }
        }
      `}</style>

      <div
        style={{
          position: 'absolute',
          top: '4px',
          left: '7px',
          fontSize: '8.5px',
          fontWeight: 900,
          letterSpacing: '0.12em',
          color: '#9fb0c4',
          pointerEvents: 'none',
        }}
      >
        SILVERSTONE
      </div>

      <svg
        width={MAP_W}
        height={MAP_H}
        viewBox={`0 0 ${MAP_W} ${MAP_H}`}
        style={{ display: 'block' }}
      >
        <path
          d={trackPath}
          fill="none"
          stroke={INK}
          strokeWidth="9.5"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        <path
          d={trackPath}
          fill="none"
          stroke="#475569"
          strokeWidth="5.5"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        <path
          d={trackPath}
          fill="none"
          stroke="#cbd5e1"
          strokeWidth="1.2"
          strokeOpacity="0.65"
          strokeLinejoin="round"
        />

        {pitPath && (
          <path
            d={pitPath}
            fill="none"
            stroke="#00d2be"
            strokeWidth="2.1"
            strokeDasharray="3.2 2.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        <g transform={`translate(${sfCenter.x.toFixed(1)}, ${sfCenter.y.toFixed(1)}) rotate(${sfAngleDeg.toFixed(1)})`}>
          <rect
            x="-1.6"
            y="-6.5"
            width="3.2"
            height="13"
            rx="0.8"
            fill="#ffffff"
            stroke={INK}
            strokeWidth="1.2"
          />
        </g>

        {/* All 21 AI rival dots sized crisply (r = 3.2) */}
        {rivals.map((car) => {
          const p = project(car.x, car.z);
          const pal = getTeamPalette(car.teamId);
          return (
            <circle
              key={car.id}
              data-testid="minimap-car-dot"
              cx={p.x.toFixed(1)}
              cy={p.y.toFixed(1)}
              r="3.2"
              fill={pal.primary}
              stroke={INK}
              strokeWidth="1.1"
            />
          );
        })}

        {/* PB Ghost glowing cyan pulsing dot (Time Trial) */}
        {ghostCar && (() => {
          const p = project(ghostCar.x, ghostCar.z);
          return (
            <g transform={`translate(${p.x.toFixed(1)}, ${p.y.toFixed(1)})`}>
              <circle
                cx="0"
                cy="0"
                r="6.8"
                fill="none"
                stroke="#38bdf8"
                strokeWidth="1.8"
                opacity="0.7"
                style={{ animation: 'f1MiniMapPulse 1.15s ease-in-out infinite' }}
              />
              <circle
                data-testid="minimap-ghost-dot"
                cx="0"
                cy="0"
                r="3.8"
                fill="#38bdf8"
                stroke="#e0f2fe"
                strokeWidth="1.2"
              />
            </g>
          );
        })()}

        {/* Player pulsing directional chevron */}
        {playerCar && (() => {
          const p = project(playerCar.x, playerCar.z);
          const pal = getTeamPalette(playerCar.teamId);
          const heading = Number.isFinite(playerCar.heading) ? playerCar.heading : 0;
          const angleDeg = Math.atan2(Math.sin(heading), -Math.cos(heading)) * (180 / Math.PI);
          return (
            <g transform={`translate(${p.x.toFixed(1)}, ${p.y.toFixed(1)})`}>
              <circle
                cx="0"
                cy="0"
                r="7.5"
                fill="#ffd22b"
                opacity="0.4"
                style={{ animation: 'f1MiniMapPulse 1.1s ease-in-out infinite' }}
              />
              <g transform={`rotate(${angleDeg.toFixed(1)})`}>
                <polygon
                  points="7,0 -4.8,-4.5 -2.2,0 -4.8,4.5"
                  fill={pal.accent || '#ffd22b'}
                  stroke={INK}
                  strokeWidth="1.4"
                  strokeLinejoin="round"
                  data-testid="minimap-car-dot"
                />
              </g>
            </g>
          );
        })()}
      </svg>
    </div>
  );
}

export default TrackMiniMap;
