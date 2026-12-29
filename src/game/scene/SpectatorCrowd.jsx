import React, { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Color, Object3D } from 'three';
import { SILVERSTONE_GRANDSTANDS } from './SilverstoneCircuitV2.jsx';
import { sampleTrack } from '../../borrowed/circuit/path.js';
import { createRandom } from '../../borrowed/circuit/environment.js';
import { TEAMS_2026 } from '../../borrowed/vehicle/liveries2026.js';
import { disposeObject3D } from './disposeUtils.js';

const SKIN_AND_CAP_TONES = [
  '#f2c9a5', '#e4b38b', '#c68b59', '#8d5524',
  '#ffffff', '#1e2631', '#e02d39', '#f5c842', '#28b8e6',
];

function buildSpectatorPlacements() {
  const random = createRandom(202605);
  const crowd = [];

  for (const stand of SILVERSTONE_GRANDSTANDS) {
    const road = sampleTrack(stand.progress);
    const outward = Math.sign(stand.offset);
    const rowTread = stand.rowTread ?? 0.95;
    const rowRiser = stand.rowRiser ?? 0.55;
    // Target ~78% natural fill density, hitting ~2,800-3,200 total spectators
    const seatSpacing = 2.02;
    const seatCount = Math.max(4, Math.floor((stand.length - 1.6) / seatSpacing));

    for (let row = 0; row < stand.rows; row += 1) {
      const localX = stand.offset + outward * (row + 0.5) * rowTread + outward * 0.14;
      const baseY = (row + 1) * rowRiser;

      for (let s = 0; s < seatCount; s += 1) {
        if (random() > 0.78) continue;

        const zJitter = (random() - 0.5) * 0.32;
        const xJitter = (random() - 0.5) * 0.14;
        const localZ = -stand.length / 2 + 0.8 + (s + 0.5) * seatSpacing + zJitter;
        const x = road.x + road.forwardZ * (localX + xJitter) + road.forwardX * localZ;
        const z = road.z - road.forwardX * (localX + xJitter) + road.forwardZ * localZ;

        // Mostly 2026 F1 team merch shirts with occasional casual colors
        const shirtColor = random() < 0.84
          ? TEAMS_2026[Math.floor(random() * TEAMS_2026.length)].primary
          : ['#f0f2f5', '#2a333e', '#d99b26', '#4a6b82'][Math.floor(random() * 4)];

        const headColor = SKIN_AND_CAP_TONES[Math.floor(random() * SKIN_AND_CAP_TONES.length)];
        const heightScale = 0.88 + random() * 0.24;
        const widthScale = 0.88 + random() * 0.20;
        const yaw = road.heading + (outward > 0 ? -Math.PI / 2 : Math.PI / 2) + (random() - 0.5) * 0.35;

        crowd.push({
          x,
          y: baseY,
          z,
          yaw,
          shirtColor,
          headColor,
          heightScale,
          widthScale,
        });
      }
    }
  }

  return crowd;
}

/**
 * ~3,000 stylized cartoony seated spectators across all Silverstone grandstands.
 * Renders the entire crowd in ONLY 2 instancedMesh draw calls (torsos + heads).
 */
export const SpectatorCrowd = React.memo(function SpectatorCrowd({ cheerIntensity = 0.35, density = 'full' }) {
  const groupRef = useRef(null);
  const torsoRef = useRef(null);
  const headRef = useRef(null);
  const phaseRef = useRef(0);

  useEffect(() => () => {
    disposeObject3D(groupRef.current);
  }, []);

  const allSpectators = useMemo(buildSpectatorPlacements, []);
  const spectators = useMemo(() => {
    if (density === 'off') return [];
    if (density === 'half') return allSpectators.slice(0, Math.ceil(allSpectators.length / 2));
    return allSpectators;
  }, [allSpectators, density]);

  useLayoutEffect(() => {
    const torsoMesh = torsoRef.current;
    const headMesh = headRef.current;
    if (!torsoMesh || !headMesh) return;

    const dummy = new Object3D();
    const color = new Color();

    for (let i = 0; i < spectators.length; i += 1) {
      const sp = spectators[i];

      // Seated vinyl-toy torso
      const torsoH = 0.62 * sp.heightScale;
      dummy.position.set(sp.x, sp.y + 0.34 + torsoH * 0.5, sp.z);
      dummy.rotation.set(0, sp.yaw, 0);
      dummy.scale.set(0.38 * sp.widthScale, torsoH, 0.24 * sp.widthScale);
      dummy.updateMatrix();
      torsoMesh.setMatrixAt(i, dummy.matrix);
      torsoMesh.setColorAt(i, color.set(sp.shirtColor));

      // Stylized round head / cap
      const headR = 0.175 * (0.94 + (sp.heightScale - 1) * 0.35);
      dummy.position.set(sp.x, sp.y + 0.34 + torsoH + headR * 0.92, sp.z);
      dummy.rotation.set(0, sp.yaw, 0);
      dummy.scale.set(headR, headR * 1.05, headR);
      dummy.updateMatrix();
      headMesh.setMatrixAt(i, dummy.matrix);
      headMesh.setColorAt(i, color.set(sp.headColor));
    }

    torsoMesh.instanceMatrix.needsUpdate = true;
    headMesh.instanceMatrix.needsUpdate = true;
    if (torsoMesh.instanceColor) torsoMesh.instanceColor.needsUpdate = true;
    if (headMesh.instanceColor) headMesh.instanceColor.needsUpdate = true;
    torsoMesh.computeBoundingSphere();
    headMesh.computeBoundingSphere();
  }, [spectators]);

  // Lightweight cheering wave pulse without rebuilding thousands of instance matrices
  useFrame((_, delta) => {
    if (!groupRef.current) return;
    const clamped = Math.min(0.05, delta);
    const intensity = Math.max(0, Math.min(1, cheerIntensity));
    phaseRef.current += clamped * (2.6 + intensity * 4.5);
    groupRef.current.position.y = Math.abs(Math.sin(phaseRef.current)) * (0.045 + intensity * 0.085);
  });

  if (density === 'off' || !spectators.length) return null;

  return (
    <group ref={groupRef} name="Silverstone grandstand spectators">
      <instancedMesh
        ref={torsoRef}
        name="Spectator torsos"
        args={[undefined, undefined, spectators.length]}
        frustumCulled={false}
      >
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial roughness={0.82} />
      </instancedMesh>
      <instancedMesh
        ref={headRef}
        name="Spectator heads"
        args={[undefined, undefined, spectators.length]}
        frustumCulled={false}
      >
        <icosahedronGeometry args={[1, 0]} />
        <meshStandardMaterial roughness={0.74} />
      </instancedMesh>
    </group>
  );
});

export default SpectatorCrowd;
