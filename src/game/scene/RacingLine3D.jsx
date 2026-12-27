import React, { useEffect, useMemo } from 'react';
import { BufferGeometry, Color, Float32BufferAttribute } from 'three';
import { SILVERSTONE_TRACK } from '../tracks/silverstone.js';

const SAMPLE_COUNT = 720;
const RIBBON_HALF_WIDTH = 0.55; // 1.10 m total width
const RIBBON_Y = 0.028;

const COLOR_BRAKE = new Color('#f87171');   // soft coral-red
const COLOR_LIFT = new Color('#fbbf24');    // soft amber
const COLOR_FLAT = new Color('#34d399');    // soft emerald

/**
 * Pure Node-safe geometry builder for the Silverstone 3D driving/braking line ribbon.
 * Computes a curvature-limited speed profile with a 33 m/s^2 backward braking pass
 * so heavy braking zones glow soft coral-red, apex/lift zones glow amber, and
 * flat-out straights/exits glow emerald.
 */
export function buildRacingLineGeometry(track = SILVERSTONE_TRACK) {
  const N = SAMPLE_COUNT;
  const length = Number.isFinite(track?.length) && track.length > 0 ? track.length : 5887;
  const stepDist = length / N;

  const samples = new Array(N);
  const rawLimit = new Float32Array(N);
  const brakeProfile = new Float32Array(N);

  const MAX_SPEED = 93.0;
  const MIN_SPEED = 24.0;
  const MAX_LAT_ACCEL = 34.0;
  const BRAKE_DECEL = 33.0;

  for (let i = 0; i < N; i += 1) {
    const progress = i / N;
    const s = track.sampleTrack(progress);
    samples[i] = s;
    const curv = Math.abs(s.curvature ?? 0);
    const vCorner = curv > 0.0005 ? Math.sqrt(MAX_LAT_ACCEL / curv) : MAX_SPEED;
    rawLimit[i] = Math.max(MIN_SPEED, Math.min(MAX_SPEED, vCorner));
    brakeProfile[i] = rawLimit[i];
  }

  // Backward braking pass (wrap twice around closed Silverstone loop)
  for (let pass = 0; pass < 2; pass += 1) {
    for (let i = N - 1; i >= 0; i -= 1) {
      const next = (i + 1) % N;
      const vNext = brakeProfile[next];
      const maxFromBrake = Math.sqrt(vNext * vNext + 2 * BRAKE_DECEL * stepDist);
      if (maxFromBrake < brakeProfile[i]) {
        brakeProfile[i] = maxFromBrake;
      }
    }
  }

  const positions = new Float32Array((N + 1) * 2 * 3);
  const colors = new Float32Array((N + 1) * 2 * 3);
  const normals = new Float32Array((N + 1) * 2 * 3);
  const indices = new Uint32Array(N * 6);
  const tmpColor = new Color();

  for (let i = 0; i <= N; i += 1) {
    const idx = i % N;
    const s = samples[idx];
    const nextIdx = (idx + 2) % N;
    const v = brakeProfile[idx];
    const vLimit = rawLimit[idx];
    const dv = brakeProfile[nextIdx] - v;
    const isHeavyBraking = dv < -2.6 && v < MAX_SPEED - 6;

    // Color blend: heavy braking -> coral red, low/mid-speed cornering -> amber, flat-out -> emerald
    if (isHeavyBraking || v < 40) {
      const t = isHeavyBraking
        ? Math.max(0, Math.min(1, (-dv - 1.8) / 7.5))
        : Math.max(0, Math.min(1, (44 - v) / 18));
      tmpColor.copy(COLOR_LIFT).lerp(COLOR_BRAKE, Math.max(0.35, t));
    } else if (vLimit < 76 || v < 74) {
      const t = Math.max(0, Math.min(1, (76 - Math.min(v, vLimit)) / 26));
      tmpColor.copy(COLOR_FLAT).lerp(COLOR_LIFT, t);
    } else {
      tmpColor.copy(COLOR_FLAT);
    }

    const fx = s.forwardX ?? Math.sin(s.heading ?? 0);
    const fz = s.forwardZ ?? Math.cos(s.heading ?? 0);
    // Left normal = (forwardZ, -forwardX)
    const lx = s.x + fz * RIBBON_HALF_WIDTH;
    const lz = s.z - fx * RIBBON_HALF_WIDTH;
    const rx = s.x - fz * RIBBON_HALF_WIDTH;
    const rz = s.z + fx * RIBBON_HALF_WIDTH;

    const vBase = i * 6;
    positions[vBase] = lx;
    positions[vBase + 1] = RIBBON_Y;
    positions[vBase + 2] = lz;
    positions[vBase + 3] = rx;
    positions[vBase + 4] = RIBBON_Y;
    positions[vBase + 5] = rz;

    normals[vBase] = 0;
    normals[vBase + 1] = 1;
    normals[vBase + 2] = 0;
    normals[vBase + 3] = 0;
    normals[vBase + 4] = 1;
    normals[vBase + 5] = 0;

    colors[vBase] = tmpColor.r;
    colors[vBase + 1] = tmpColor.g;
    colors[vBase + 2] = tmpColor.b;
    colors[vBase + 3] = tmpColor.r;
    colors[vBase + 4] = tmpColor.g;
    colors[vBase + 5] = tmpColor.b;

    if (i < N) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      const idxBase = i * 6;
      indices[idxBase] = a;
      indices[idxBase + 1] = b;
      indices[idxBase + 2] = c;
      indices[idxBase + 3] = b;
      indices[idxBase + 4] = d;
      indices[idxBase + 5] = c;
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(normals, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geometry.setIndex(Array.from(indices));
  return geometry;
}

export const RacingLine3D = React.memo(function RacingLine3D({ visible = true }) {
  const geometry = useMemo(() => buildRacingLineGeometry(SILVERSTONE_TRACK), []);

  useEffect(() => () => {
    geometry.dispose();
  }, [geometry]);

  if (!visible) return null;

  return (
    <mesh name="silverstone-racing-line" geometry={geometry} renderOrder={2}>
      <meshBasicMaterial
        vertexColors
        transparent
        opacity={0.42}
        depthWrite={false}
        polygonOffset
        polygonOffsetFactor={-1}
        polygonOffsetUnits={-1}
      />
    </mesh>
  );
});

export default RacingLine3D;
