import React, { useMemo } from 'react';
import { CatmullRomCurve3, TubeGeometry, Vector3 } from 'three';

/**
 * Animated 3D Airflow Streamlines & Wake Ribbons for F1 Aero Explainers.
 * Modes: 'clean' | 'dirty-air' | 'active-Z' | 'active-X' | 'slipstream'
 */
export function AeroFlowVisualizer({
  mode = 'active-Z',
  time = 0,
  at = [0, 0, 0],
}) {
  const config = useMemo(() => {
    const isDirty = mode === 'dirty-air';
    const isX = mode === 'active-X';
    const isSlip = mode === 'slipstream';
    const color = isDirty ? '#f25c42' : isX ? '#28e66e' : isSlip ? '#f5c842' : '#38bdf8';

    const lanes = [-0.62, -0.26, 0.26, 0.62];
    const curves = lanes.map((x, idx) => {
      const pts = [];
      for (let i = 0; i <= 14; i++) {
        const u = i / 14; // 0 = front (+3.2), 1 = rear (-3.4)
        const z = 3.2 - u * 6.6;
        let y = 0.22;
        if (u > 0.12 && u < 0.85) {
          const hump = Math.sin(((u - 0.12) / 0.73) * Math.PI);
          y = 0.22 + hump * (Math.abs(x) < 0.4 ? 0.86 : 0.48);
        }
        if (u >= 0.80) {
          const tail = (u - 0.80) / 0.20;
          y += isX ? tail * 0.08 : isDirty ? Math.sin(u * 26 + idx * 1.7) * 0.28 + tail * 0.55 : tail * 0.62;
        }
        const waveX = isDirty && u > 0.65
          ? x + Math.cos(u * 22 + idx * 2.1) * 0.26
          : isSlip && u > 0.5
            ? x * (1 - (u - 0.5) * 0.65)
            : x;
        pts.push(new Vector3(waveX, y, z));
      }
      const curve = new CatmullRomCurve3(pts);
      return { curve, geo: new TubeGeometry(curve, 44, isDirty ? 0.022 : 0.017, 8, false) };
    });
    return { color, curves };
  }, [mode]);

  return (
    <group position={at}>
      {config.curves.map((item, idx) => {
        const p1 = item.curve.getPoint((time * 0.55 + idx * 0.19) % 1);
        const p2 = item.curve.getPoint((time * 0.55 + idx * 0.19 + 0.5) % 1);
        return (
          <group key={idx}>
            <mesh geometry={item.geo}>
              <meshStandardMaterial
                color={config.color}
                emissive={config.color}
                emissiveIntensity={0.45}
                transparent
                opacity={0.78}
              />
            </mesh>
            {[p1, p2].map((pt, j) => (
              <mesh key={j} position={[pt.x, pt.y, pt.z]}>
                <sphereGeometry args={[0.044, 10, 8]} />
                <meshStandardMaterial color="#ffffff" emissive={config.color} emissiveIntensity={1.6} />
              </mesh>
            ))}
          </group>
        );
      })}
    </group>
  );
}

/**
 * Clean 3D Force Vector Arrow + Ground Traction Circle / Contact-Patch Pad.
 */
export function ForceArrowV2({
  position = [0, 0, 0],
  direction = [0, -1, 0],
  length = 1.1,
  color = '#38bdf8',
  radius = 0.055,
}) {
  const dir = new Vector3(...direction).normalize();
  const up = new Vector3(0, 1, 0);
  const quat = useMemo(() => {
    const q = new Vector3().copy(dir);
    // Build quaternion aligning +Y with dir
    const cross = new Vector3().crossVectors(up, q);
    const dot = up.dot(q);
    if (dot < -0.9999) return [Math.PI, 0, 0];
    if (dot > 0.9999) return [0, 0, 0];
    return null;
  }, [dir]);

  const shaftLen = Math.max(0.2, length - 0.28);
  const rotEuler = useMemo(() => {
    if (quat) return quat;
    const ax = Math.atan2(dir.z, dir.y);
    const az = -Math.atan2(dir.x, Math.hypot(dir.y, dir.z));
    return [ax, 0, az];
  }, [dir, quat]);

  return (
    <group position={position} rotation={rotEuler}>
      <mesh position={[0, shaftLen / 2, 0]} castShadow>
        <cylinderGeometry args={[radius, radius, shaftLen, 14]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.28} roughness={0.35} />
      </mesh>
      <mesh position={[0, shaftLen + 0.14, 0]} castShadow>
        <coneGeometry args={[radius * 2.35, 0.28, 16]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.35} roughness={0.32} />
      </mesh>
    </group>
  );
}

export function ForceVectorRig({
  downforce = 1.0,
  drag = 0.65,
  grip = 0.85,
  at = [0, 0, 0],
}) {
  return (
    <group position={at}>
      {/* On-asphalt traction circle & contact patch glow */}
      <mesh position={[0, 0.015, 0]} rotation-x={-Math.PI / 2}>
        <ringGeometry args={[0.92, 1.05, 48]} />
        <meshBasicMaterial color="#28e66e" transparent opacity={0.75} />
      </mesh>
      <mesh position={[0, 0.012, 0]} rotation-x={-Math.PI / 2}>
        <circleGeometry args={[0.92 * Math.max(0.2, grip), 36]} />
        <meshBasicMaterial color="#28e66e" transparent opacity={0.18} />
      </mesh>
      {/* Downforce vector pushing down */}
      <ForceArrowV2 position={[0, 1.85, 0.2]} direction={[0, -1, 0]} length={0.6 + downforce * 0.85} color="#38bdf8" />
      {/* Drag vector pushing rearward (-Z) */}
      <ForceArrowV2 position={[0, 0.92, -0.4]} direction={[0, 0, -1]} length={0.5 + drag * 0.85} color="#f25c42" />
      {/* Forward thrust / grip vector (+Z) */}
      <ForceArrowV2 position={[0, 0.35, 0.6]} direction={[0, 0, 1]} length={0.5 + grip * 0.85} color="#28e66e" />
    </group>
  );
}

/**
 * 2026 50/50 Hybrid Power Unit Cutaway (V6 ICE + 350kW MGU-K + Battery Pack).
 * Animates energy flow between 'recharge' (cyan) and 'deploy' (gold Overtake Mode).
 */
export function HybridEnergy2026Cutaway({
  mode = 'deploy', // 'deploy' | 'recharge'
  charge = 0.75,   // 0..1 battery fill
  time = 0,
  at = [0, 0, 0],
}) {
  const isDeploy = mode === 'deploy';
  const flowColor = isDeploy ? '#f5c842' : '#38bdf8';
  const dir = isDeploy ? -1 : 1;

  return (
    <group position={at}>
      {/* Translucent Chassis Monocoque Reference Shell */}
      <mesh position={[0, 0.42, 0]} castShadow>
        <boxGeometry args={[0.92, 0.56, 2.35]} />
        <meshStandardMaterial color="#8ba4b8" transparent opacity={0.16} roughness={0.2} depthWrite={false} />
      </mesh>
      {/* Floor Base Plate */}
      <mesh position={[0, 0.08, 0]} receiveShadow>
        <boxGeometry args={[1.15, 0.06, 2.55]} />
        <meshStandardMaterial color="#252c35" roughness={0.6} />
      </mesh>

      {/* Front-Central High-Voltage Battery Pack (Energy Store) */}
      <group position={[0, 0.28, 0.62]}>
        <mesh castShadow>
          <boxGeometry args={[0.52, 0.28, 0.72]} />
          <meshStandardMaterial color="#1d242e" roughness={0.45} metalness={0.35} />
        </mesh>
        {/* Glowing charge level cells */}
        {[-0.22, -0.07, 0.08, 0.23].map((z, i) => {
          const active = (i + 1) / 4 <= charge + 0.05;
          return (
            <mesh key={i} position={[0, 0.145, z]}>
              <boxGeometry args={[0.42, 0.025, 0.10]} />
              <meshStandardMaterial
                color={active ? flowColor : '#2a323c'}
                emissive={active ? flowColor : '#000000'}
                emissiveIntensity={active ? 1.4 : 0}
              />
            </mesh>
          );
        })}
      </group>

      {/* 350 kW MGU-K Electric Motor (2026 tripled electric output!) */}
      <group position={[0.32, 0.26, -0.18]}>
        <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[0.13, 0.13, 0.44, 20]} />
          <meshStandardMaterial color="#2b3848" roughness={0.35} metalness={0.55} />
        </mesh>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.138, 0.014, 8, 24]} />
          <meshStandardMaterial color={flowColor} emissive={flowColor} emissiveIntensity={1.6} />
        </mesh>
      </group>

      {/* Rear 1.6L V6 Turbo ICE Block (50% sustainable fuel power) */}
      <group position={[0, 0.36, -0.58]}>
        <mesh castShadow>
          <boxGeometry args={[0.44, 0.36, 0.76]} />
          <meshStandardMaterial color="#9ea8b4" roughness={0.34} metalness={0.62} />
        </mesh>
        {/* V6 cylinder banks */}
        {[-1, 1].map(side => (
          <mesh key={side} position={[side * 0.20, 0.14, 0]} rotation={[0, 0, side * 0.45]} castShadow>
            <boxGeometry args={[0.18, 0.16, 0.68]} />
            <meshStandardMaterial color="#cf1c2c" roughness={0.36} metalness={0.28} />
          </mesh>
        ))}
        {/* Rear Turbocharger snail */}
        <mesh position={[0, 0.16, -0.44]} rotation={[0, Math.PI / 2, 0]}>
          <torusGeometry args={[0.10, 0.045, 10, 20]} />
          <meshStandardMaterial color="#d47a38" roughness={0.35} metalness={0.55} />
        </mesh>
      </group>

      {/* High-Voltage Orange/Gold Energy Conduits + Animated Pulse Beads */}
      {[-0.18, 0.18].map((x, idx) => {
        const pulseZ = 0.25 - (((time * 0.9 * dir + idx * 0.5) % 1 + 1) % 1) * 0.85;
        return (
          <group key={idx}>
            <mesh position={[x, 0.28, -0.15]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.024, 0.024, 0.95, 10]} />
              <meshStandardMaterial color={flowColor} emissive={flowColor} emissiveIntensity={0.6} />
            </mesh>
            <mesh position={[x, 0.28, pulseZ]}>
              <sphereGeometry args={[0.052, 12, 10]} />
              <meshStandardMaterial color="#ffffff" emissive={flowColor} emissiveIntensity={2.2} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

/**
 * Authentic 5-Pair Red FIA Starting Lights Gantry + Grid Box.
 */
export function StartLightGantryV2({
  lightsOn = 5, // 0..5 red pods lit (0 = LIGHTS OUT!)
  at = [0, 0, 0],
}) {
  const lit = Math.max(0, Math.min(5, Math.round(lightsOn)));
  return (
    <group position={at}>
      {/* Gantry support pillars + overhead beam */}
      {[-3.4, 3.4].map(x => (
        <mesh key={x} position={[x, 2.2, 0]} castShadow>
          <boxGeometry args={[0.24, 4.4, 0.24]} />
          <meshStandardMaterial color="#2b333d" roughness={0.6} />
        </mesh>
      ))}
      <mesh position={[0, 4.35, 0]} castShadow>
        <boxGeometry args={[7.2, 0.28, 0.34]} />
        <meshStandardMaterial color="#1f252e" roughness={0.55} />
      </mesh>
      {/* 5 FIA Light Pods */}
      {[-2.0, -1.0, 0, 1.0, 2.0].map((x, i) => {
        const on = i < lit;
        return (
          <group key={i} position={[x, 3.68, 0.06]}>
            <mesh castShadow>
              <boxGeometry args={[0.56, 1.08, 0.26]} />
              <meshStandardMaterial color="#161b22" roughness={0.5} />
            </mesh>
            {/* 2 Red Lamps per Pod */}
            {[-0.22, 0.22].map((dy, j) => (
              <mesh key={j} position={[0, dy, 0.14]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.14, 0.14, 0.04, 18]} />
                <meshStandardMaterial
                  color={on ? '#ff2b20' : '#2a2224'}
                  emissive={on ? '#ff2418' : '#000000'}
                  emissiveIntensity={on ? 2.6 : 0}
                />
              </mesh>
            ))}
          </group>
        );
      })}
      {/* Start Grid Box on Asphalt */}
      <mesh position={[0, 0.012, 2.2]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[2.4, 0.16]} />
        <meshBasicMaterial color="#f4efe5" />
      </mesh>
      {[-1.12, 1.12].map(x => (
        <mesh key={x} position={[x, 0.012, 1.55]} rotation-x={-Math.PI / 2}>
          <planeGeometry args={[0.16, 1.4]} />
          <meshBasicMaterial color="#f4efe5" />
        </mesh>
      ))}
    </group>
  );
}
