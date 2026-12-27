import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  BoxGeometry,
  CapsuleGeometry,
  CylinderGeometry,
  OctahedronGeometry,
  SphereGeometry,
  TorusGeometry,
} from 'three';
import { getTeamPalette } from '../../borrowed/vehicle/liveries2026.js';

// Shared module-level geometries so rendering ALL 11 animated team pit crews adds negligible overhead
const GEO_BOOT = new BoxGeometry(0.11, 0.10, 0.20);
const GEO_LEG_JACK = new CapsuleGeometry(0.075, 0.38, 4, 8);
const GEO_LEG_WHEEL = new CapsuleGeometry(0.075, 0.24, 4, 8);
const GEO_TORSO = new CapsuleGeometry(0.16, 0.30, 6, 12);
const GEO_STRIPE = new BoxGeometry(0.24, 0.09, 0.04);
const GEO_ARM = new CapsuleGeometry(0.055, 0.30, 4, 8);
const GEO_HELMET = new SphereGeometry(0.165, 14, 10);
const GEO_VISOR = new BoxGeometry(0.22, 0.085, 0.09);
const GEO_GUN_BODY = new BoxGeometry(0.11, 0.13, 0.28);
const GEO_GUN_NOZZLE = new CylinderGeometry(0.032, 0.044, 0.20, 8);
const GEO_GUN_LED = new SphereGeometry(0.050, 8, 6);
const GEO_SPARE_TYRE = new CylinderGeometry(0.33, 0.33, 0.26, 14);
const GEO_SPARE_BAND = new TorusGeometry(0.255, 0.024, 6, 16);
const GEO_JACK_FRONT_PAD = new BoxGeometry(0.28, 0.06, 0.90);
const GEO_JACK_REAR_PAD = new BoxGeometry(0.30, 0.06, 0.78);
const GEO_JACK_HANDLE = new CylinderGeometry(0.024, 0.024, 0.96, 8);
const GEO_SPARK = new OctahedronGeometry(0.048, 0);

const CORNER_LAYOUT = [
  { key: 'fl', workX: 1.62, clearX: 2.40, z: 1.70, dir: -1 },
  { key: 'fr', workX: -1.62, clearX: -2.40, z: 1.70, dir: 1 },
  { key: 'rl', workX: 1.62, clearX: 2.40, z: -1.70, dir: -1 },
  { key: 'rr', workX: -1.62, clearX: -2.40, z: -1.70, dir: 1 },
];

const SPARK_OFFSETS = [
  [0.18, 0.24, 0.14],
  [-0.16, 0.30, 0.10],
  [0.22, 0.14, -0.15],
  [-0.20, 0.20, -0.12],
  [0.08, 0.36, -0.05],
  [-0.10, 0.18, 0.20],
  [0.14, 0.08, 0.22],
  [-0.14, 0.28, -0.20],
];

const COMPOUND_COLORS = {
  soft: '#e12d39',
  medium: '#f5c842',
  hard: '#f0f2f5',
};

const COLOR_IDLE = '#ff3428';
const COLOR_ACTIVE = '#ffb830';
const COLOR_DONE = '#22e568';
const COLOR_FUMBLE = '#ff1f1f';

function VinylMechanic({ suitColor, accentColor, helmetColor, role = 'wheel' }) {
  const isJack = role === 'jack';
  const legGeo = isJack ? GEO_LEG_JACK : GEO_LEG_WHEEL;
  return (
    <group>
      <mesh geometry={GEO_BOOT} position={[-0.10, 0.05, 0.04]}>
        <meshStandardMaterial color="#181d24" roughness={0.75} />
      </mesh>
      <mesh geometry={GEO_BOOT} position={[0.10, 0.05, 0.04]}>
        <meshStandardMaterial color="#181d24" roughness={0.75} />
      </mesh>
      <mesh geometry={legGeo} position={[-0.10, isJack ? 0.36 : 0.26, 0]}>
        <meshStandardMaterial color={suitColor} roughness={0.55} />
      </mesh>
      <mesh geometry={legGeo} position={[0.10, isJack ? 0.36 : 0.26, 0]}>
        <meshStandardMaterial color={suitColor} roughness={0.55} />
      </mesh>
      <mesh geometry={GEO_TORSO} position={[0, isJack ? 0.86 : 0.64, isJack ? 0 : 0.06]} rotation={[isJack ? 0.12 : 0.35, 0, 0]}>
        <meshStandardMaterial color={suitColor} roughness={0.48} />
      </mesh>
      <mesh geometry={GEO_STRIPE} position={[0, isJack ? 0.88 : 0.66, isJack ? 0.14 : 0.20]} rotation={[isJack ? 0.12 : 0.35, 0, 0]}>
        <meshStandardMaterial color={accentColor} roughness={0.42} />
      </mesh>
      {[-0.21, 0.21].map((ax, i) => (
        <mesh
          key={i}
          geometry={GEO_ARM}
          position={[ax, isJack ? 0.90 : 0.68, isJack ? 0.20 : 0.26]}
          rotation={[Math.PI / 2 - 0.18, 0, i === 0 ? -0.18 : 0.18]}
        >
          <meshStandardMaterial color={suitColor} roughness={0.5} />
        </mesh>
      ))}
      <mesh geometry={GEO_HELMET} position={[0, isJack ? 1.24 : 1.00, isJack ? 0.05 : 0.19]}>
        <meshStandardMaterial color={helmetColor} roughness={0.28} metalness={0.22} />
      </mesh>
      <mesh geometry={GEO_VISOR} position={[0, isJack ? 1.23 : 0.99, isJack ? 0.18 : 0.32]}>
        <meshStandardMaterial color="#141e28" roughness={0.14} metalness={0.62} />
      </mesh>
    </group>
  );
}

export const PitCrewRig = React.memo(function PitCrewRig({
  teamId = 'ferrari',
  stopPose = { x: 0, y: 0, z: 0, heading: 0 },
  pitStateRef,
  teamPitStatesRef,
  pitState,
}) {
  const palette = useMemo(() => getTeamPalette(teamId), [teamId]);
  const wheelEngageRef = useRef(0);
  const rearEngageRef = useRef(0);
  const frontClearRef = useRef(1);
  const wheelRefs = useRef([null, null, null, null]);
  const ledMatRefs = useRef([null, null, null, null]);
  const spareBandMatRefs = useRef([null, null, null, null]);
  const frontJackCrewRef = useRef(null);
  const rearJackCrewRef = useRef(null);
  const frontJackBarRef = useRef(null);
  const rearJackBarRef = useRef(null);
  const sparkGroupRef = useRef(null);

  useFrame(({ clock }, delta) => {
    const dt = Math.min(Math.max(delta, 0), 0.1);
    const ps = teamPitStatesRef?.current?.[teamId] ?? pitStateRef?.current ?? pitState ?? null;
    const phase = ps?.phase ?? 'none';

    const alpha = 1 - Math.exp(-10.0 * dt);
    const wheelTarget = phase === 'servicing' ? 1.0 : (phase === 'entering_box' ? 0.55 : 0.0);
    wheelEngageRef.current += (wheelTarget - wheelEngageRef.current) * alpha;

    const rearTarget = phase === 'servicing' ? 1.0 : 0.0;
    rearEngageRef.current += (rearTarget - rearEngageRef.current) * (1 - Math.exp(-12.0 * dt));

    let frontClearTarget = 1.0;
    if (phase === 'entering_box' || phase === 'servicing') {
      frontClearTarget = 0.0;
    } else if (phase === 'releasing') {
      frontClearTarget = Math.max(0.0, Math.min(1.0, ps?.releaseClearProgress ?? 1.0));
    }
    if (phase === 'releasing') {
      frontClearRef.current = frontClearTarget;
    } else {
      frontClearRef.current += (frontClearTarget - frontClearRef.current) * alpha;
    }

    const we = wheelEngageRef.current;
    const re = rearEngageRef.current;
    const fc = frontClearRef.current;
    const t = clock.elapsedTime;
    const activeIdx = ps?.activeCornerIndex ?? -1;
    const results = ps?.cornerResults ?? ['idle', 'idle', 'idle', 'idle'];
    const lift = ps?.jackLift ?? 0;
    const fumbleSparks = ps?.fumbleSparks ?? 0;
    const nextCompColor = COMPOUND_COLORS[ps?.nextCompound ?? 'medium'] ?? COMPOUND_COLORS.medium;
    const isPanicking = Boolean(
      (ps?.unplannedEntry || ps?.lateBoxCalled)
      && ((ps?.unplannedScrambleTimer ?? 0) > 0 || (phase === 'entering_box' && ps?.unplannedEntry)),
    );

    for (let i = 0; i < 4; i += 1) {
      const cfg = CORNER_LAYOUT[i];
      const baseRotY = cfg.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
      const group = wheelRefs.current[i];
      if (group) {
        if (isPanicking) {
          // Dash frantically outward hunting for tyres (clear of car body)
          const dashOut = Math.abs(Math.sin(t * 8.5 + i * 1.55)) * 0.85;
          const x = cfg.clearX + Math.sign(cfg.clearX) * dashOut;
          const y = Math.abs(Math.sin(t * 16 + i * 1.1)) * 0.26;
          group.position.set(x, y, cfg.z + Math.cos(t * 9.5 + i * 1.3) * 0.28);
          group.rotation.set(0, baseRotY + Math.sin(t * 11 + i) * 0.75, Math.sin(t * 15 + i) * 0.22);
        } else {
          const x = cfg.clearX + (cfg.workX - cfg.clearX) * we;
          const bob = phase === 'servicing' && i === activeIdx ? Math.sin(t * 28) * 0.025 : 0;
          group.position.set(x, bob, cfg.z);
          group.rotation.set(0, baseRotY, 0);
        }
      }

      const bandMat = spareBandMatRefs.current[i];
      if (bandMat) bandMat.color.set(nextCompColor);

      const mat = ledMatRefs.current[i];
      if (mat) {
        const res = results[i] ?? 'idle';
        let colorHex = COLOR_IDLE;
        let intensity = 0.8;

        if (isPanicking) {
          const strobe = Math.sin(t * 22 + i * 1.3) > 0;
          colorHex = strobe ? COLOR_FUMBLE : COLOR_ACTIVE;
          intensity = strobe ? 3.2 : 2.1;
        } else if (phase === 'servicing' && i === activeIdx) {
          if (fumbleSparks > 0) {
            colorHex = COLOR_FUMBLE;
            intensity = Math.sin(t * 36) > 0 ? 3.2 : 0.4;
          } else {
            colorHex = COLOR_ACTIVE;
            intensity = 1.8 + 0.5 * Math.sin(t * 16);
          }
        } else if (res === 'perfect' || res === 'good' || res === 'done') {
          colorHex = COLOR_DONE;
          intensity = 2.0;
        } else if (res === 'fumble') {
          colorHex = COLOR_FUMBLE;
          intensity = 2.0;
        } else if (phase === 'releasing') {
          colorHex = COLOR_DONE;
          intensity = 2.2;
        }

        mat.color.set(colorHex);
        mat.emissive.set(colorHex);
        mat.emissiveIntensity = intensity;
      }
    }

    if (rearJackCrewRef.current) {
      if (isPanicking) {
        const hop = Math.abs(Math.sin(t * 14 + 0.7)) * 0.24;
        rearJackCrewRef.current.position.set(-2.15, hop, -3.75);
        rearJackCrewRef.current.rotation.set(0, -0.55 + Math.sin(t * 10 + 0.5) * 0.95, Math.sin(t * 16 + 0.6) * 0.26);
      } else {
        const rx = -2.15 * (1 - re);
        const rz = -3.75 + (-3.55 - (-3.75)) * re;
        rearJackCrewRef.current.position.set(rx, 0, rz);
        rearJackCrewRef.current.rotation.set(0, (1 - re) * -0.55, 0);
      }
    }

    if (frontJackCrewRef.current) {
      if (isPanicking) {
        const hop = Math.abs(Math.sin(t * 14)) * 0.24;
        frontJackCrewRef.current.position.set(-2.35, hop, 3.55);
        frontJackCrewRef.current.rotation.set(0, Math.PI + 0.95 + Math.sin(t * 10) * 0.95, Math.sin(t * 16) * 0.26);
      } else {
        const fx = -2.35 * fc;
        const fz = 3.62 + (3.55 - 3.62) * fc;
        frontJackCrewRef.current.position.set(fx, 0, fz);
        frontJackCrewRef.current.rotation.set(0, Math.PI + fc * 0.95, 0);
      }
    }

    if (frontJackBarRef.current) frontJackBarRef.current.rotation.x = isPanicking ? 0.08 : (0.08 + lift * 0.36);
    if (rearJackBarRef.current) rearJackBarRef.current.rotation.x = isPanicking ? -0.08 : -(0.08 + lift * 0.36);

    if (sparkGroupRef.current) {
      const showSparks = fumbleSparks > 0 && activeIdx >= 0 && activeIdx < 4;
      sparkGroupRef.current.visible = showSparks;
      if (showSparks) {
        const cfg = CORNER_LAYOUT[activeIdx];
        sparkGroupRef.current.position.set(cfg.workX * 0.60, 0.36, cfg.z);
        sparkGroupRef.current.rotation.y = t * 14;
        const s = 0.7 + 0.5 * Math.abs(Math.sin(t * 42));
        sparkGroupRef.current.scale.setScalar(s);
      }
    }
  });

  return (
    <group
      name={`pit-crew-${teamId}`}
      position={[stopPose.x ?? 0, stopPose.y ?? 0, stopPose.z ?? 0]}
      rotation={[0, stopPose.heading ?? 0, 0]}
    >
      {CORNER_LAYOUT.map((cfg, i) => (
        <group
          key={cfg.key}
          ref={(el) => { wheelRefs.current[i] = el; }}
          position={[cfg.clearX, 0, cfg.z]}
          rotation={[0, cfg.dir > 0 ? Math.PI / 2 : -Math.PI / 2, 0]}
        >
          <VinylMechanic
            suitColor={palette.suit ?? palette.primary}
            accentColor={palette.suitAccent ?? palette.accent}
            helmetColor={palette.helmet ?? palette.primary}
            role="wheel"
          />
          <group position={[0, 0.42, 0.54]}>
            <mesh geometry={GEO_GUN_BODY}>
              <meshStandardMaterial color="#1f2630" roughness={0.38} metalness={0.55} />
            </mesh>
            <mesh geometry={GEO_GUN_NOZZLE} position={[0, 0, 0.20]} rotation={[Math.PI / 2, 0, 0]}>
              <meshStandardMaterial color="#c8d0da" roughness={0.28} metalness={0.75} />
            </mesh>
            <mesh geometry={GEO_GUN_LED} position={[0, 0.11, -0.02]}>
              <meshStandardMaterial
                ref={(el) => { ledMatRefs.current[i] = el; }}
                color={COLOR_IDLE}
                emissive={COLOR_IDLE}
                emissiveIntensity={0.8}
                toneMapped={false}
              />
            </mesh>
          </group>

          <group position={[0.42, 0.35, -0.08]} rotation={[0, 0, Math.PI / 2]}>
            <mesh geometry={GEO_SPARE_TYRE}>
              <meshStandardMaterial color="#181c22" roughness={0.85} />
            </mesh>
            <mesh geometry={GEO_SPARE_BAND} position={[0, 0.132, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <meshBasicMaterial
                ref={(el) => { spareBandMatRefs.current[i] = el; }}
                color={COMPOUND_COLORS.medium}
              />
            </mesh>
          </group>
        </group>
      ))}

      <group ref={frontJackCrewRef} position={[-2.35, 0, 3.55]} rotation={[0, Math.PI, 0]}>
        <VinylMechanic
          suitColor={palette.suit ?? palette.primary}
          accentColor={palette.suitAccent ?? palette.accent}
          helmetColor={palette.helmet ?? palette.primary}
          role="jack"
        />
        <group ref={frontJackBarRef} position={[0, 0.08, 0.42]}>
          <mesh geometry={GEO_JACK_FRONT_PAD} position={[0, 0, 0.56]}>
            <meshStandardMaterial color="#c9d2dc" roughness={0.35} metalness={0.65} />
          </mesh>
          <mesh geometry={GEO_JACK_HANDLE} position={[0, 0.42, -0.06]} rotation={[0.55, 0, 0]}>
            <meshStandardMaterial color={palette.accent} roughness={0.42} metalness={0.35} />
          </mesh>
        </group>
      </group>

      <group ref={rearJackCrewRef} position={[-2.15, 0, -3.75]} rotation={[0, -0.55, 0]}>
        <VinylMechanic
          suitColor={palette.suit ?? palette.primary}
          accentColor={palette.suitAccent ?? palette.accent}
          helmetColor={palette.helmet ?? palette.primary}
          role="jack"
        />
        <group ref={rearJackBarRef} position={[0, 0.08, 0.40]}>
          <mesh geometry={GEO_JACK_REAR_PAD} position={[0, 0, 0.48]}>
            <meshStandardMaterial color="#c9d2dc" roughness={0.35} metalness={0.65} />
          </mesh>
          <mesh geometry={GEO_JACK_HANDLE} position={[0, 0.42, -0.06]} rotation={[0.55, 0, 0]}>
            <meshStandardMaterial color={palette.accent} roughness={0.42} metalness={0.35} />
          </mesh>
        </group>
      </group>

      <group ref={sparkGroupRef} visible={false} name="pit-fumble-sparks">
        {SPARK_OFFSETS.map(([sx, sy, sz], i) => (
          <mesh key={i} geometry={GEO_SPARK} position={[sx, sy, sz]}>
            <meshBasicMaterial color={i % 2 === 0 ? '#ffd22b' : '#ff6a1a'} toneMapped={false} />
          </mesh>
        ))}
      </group>
    </group>
  );
});

export default PitCrewRig;
