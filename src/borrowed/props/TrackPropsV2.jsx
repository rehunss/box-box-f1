import React, { useMemo } from 'react';
import { CanvasTexture, SRGBColorSpace } from 'three';

function makeFiaPanelTexture(signal = 'SC') {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#0e1318';
  ctx.fillRect(0, 0, 256, 256);

  const styles = {
    GREEN:  { bg: '#16a34a', text: 'GREEN', fg: '#ffffff' },
    YELLOW: { bg: '#eab308', text: 'YELLOW', fg: '#11161c' },
    SC:     { bg: '#eab308', text: 'SC', fg: '#11161c' },
    VSC:    { bg: '#eab308', text: 'VSC', fg: '#11161c' },
    RED:    { bg: '#dc2626', text: 'RED', fg: '#ffffff' },
    BLUE:   { bg: '#2563eb', text: 'BLUE', fg: '#ffffff' },
  };
  const st = styles[signal] ?? styles.SC;

  // LED border frame
  ctx.strokeStyle = st.bg;
  ctx.lineWidth = 20;
  ctx.strokeRect(18, 18, 220, 220);

  ctx.fillStyle = st.bg;
  ctx.fillRect(34, 68, 188, 120);

  ctx.fillStyle = st.fg;
  ctx.font = `900 ${st.text.length > 3 ? 48 : 82}px "Bahnschrift", "Arial Narrow", Arial, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(st.text, 128, 132);

  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * FIA Trackside LED Marshalling Light Panel (GREEN, YELLOW, SC, VSC, RED, BLUE).
 */
export function FiaLightPanelV2({
  signal = 'SC',
  at = [0, 0, 0],
  rotationY = 0,
}) {
  const tex = useMemo(() => makeFiaPanelTexture(signal), [signal]);
  return (
    <group position={at} rotation={[0, rotationY, 0]}>
      {/* Base & Pole */}
      <mesh position={[0, 0.08, 0]} castShadow>
        <boxGeometry args={[0.48, 0.16, 0.48]} />
        <meshStandardMaterial color="#2a323c" roughness={0.6} />
      </mesh>
      <mesh position={[0, 1.15, 0]} castShadow>
        <cylinderGeometry args={[0.045, 0.055, 2.1, 12]} />
        <meshStandardMaterial color="#cfd6de" roughness={0.4} metalness={0.5} />
      </mesh>
      {/* LED Housing */}
      <mesh position={[0, 2.25, 0]} castShadow>
        <boxGeometry args={[0.92, 0.92, 0.16]} />
        <meshStandardMaterial color="#161b22" roughness={0.45} />
      </mesh>
      {tex && (
        <mesh position={[0, 2.25, 0.088]}>
          <planeGeometry args={[0.82, 0.82]} />
          <meshStandardMaterial map={tex} emissive="#ffffff" emissiveMap={tex} emissiveIntensity={1.1} />
        </mesh>
      )}
    </group>
  );
}

/**
 * Trackside Dressing Kit: Bevelled FIA Kerb + TecPro Barrier + Orange FIA Apex Bollard.
 */
export function TrackPropsV2({
  signal = 'SC',
  kerbStyle = 'red-white', // 'red-white' | 'silverstone'
  at = [0, 0, 0],
}) {
  const cA = kerbStyle === 'silverstone' ? '#1c222a' : '#cf1c2c';
  const cB = '#f4efe5';
  return (
    <group position={at}>
      {/* Bevelled FIA Striped Kerb */}
      <group position={[0, 0, 1.25]}>
        {[-2.0, -1.2, -0.4, 0.4, 1.2, 2.0].map((x, i) => (
          <mesh key={i} position={[x, 0.045, 0]} rotation={[0.08, 0, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.78, 0.09, 0.62]} />
            <meshStandardMaterial color={i % 2 === 0 ? cA : cB} roughness={0.82} />
          </mesh>
        ))}
      </group>

      {/* Stylized TecPro Barrier Modules */}
      <group position={[0, 0, -0.75]}>
        {[-1.5, -0.5, 0.5, 1.5].map((x, i) => (
          <mesh key={i} position={[x, 0.44, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.96, 0.88, 0.56]} />
            <meshStandardMaterial color={i % 2 === 0 ? '#d9322c' : '#f0f2f5'} roughness={0.55} />
          </mesh>
        ))}
      </group>

      {/* Orange FIA Apex Bollard */}
      <group position={[2.1, 0, 0.45]}>
        <mesh position={[0, 0.03, 0]}>
          <cylinderGeometry args={[0.16, 0.18, 0.06, 16]} />
          <meshStandardMaterial color="#1f252d" roughness={0.8} />
        </mesh>
        <mesh position={[0, 0.36, 0]} castShadow>
          <cylinderGeometry args={[0.065, 0.082, 0.64, 14]} />
          <meshStandardMaterial color="#f57c1f" roughness={0.55} />
        </mesh>
        <mesh position={[0, 0.48, 0]}>
          <cylinderGeometry args={[0.072, 0.075, 0.12, 14]} />
          <meshStandardMaterial color="#ffffff" roughness={0.45} />
        </mesh>
      </group>

      {/* FIA LED Light Panel */}
      <FiaLightPanelV2 signal={signal} at={[-2.1, 0, -0.35]} rotationY={0.22} />
    </group>
  );
}
