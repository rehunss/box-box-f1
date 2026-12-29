import React, { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Color, Object3D } from 'three';

const POOL_SIZE = 96;
const SKID_POOL_SIZE = 160;
const SKID_STEP_DIST_SQ = 0.72 * 0.72;

function fromCarLocal(out, s, lx, ly, lz) {
  const sinH = Math.sin(s.heading);
  const cosH = Math.cos(s.heading);
  out.x = s.x + lx * cosH + lz * sinH;
  out.y = (s.y ?? 0) + ly;
  out.z = s.z - lx * sinH + lz * cosH;
}

function createPool() {
  const pool = new Array(POOL_SIZE);
  for (let i = 0; i < POOL_SIZE; i += 1) {
    pool[i] = {
      active: false,
      age: 0,
      life: 0.3,
      x: 0,
      y: -50,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      size: 0.1,
      grow: 0,
      stretch: 1,
      gravity: -9.8,
      drag: 2.0,
      r: 1,
      g: 1,
      b: 1,
    };
  }
  return pool;
}

export function DrivingFx({ stateRef }) {
  const meshRef = useRef(null);
  const skidMeshRef = useRef(null);
  const ersGroupRef = useRef(null);
  const slipGroupRef = useRef(null);
  const ersCoreRef = useRef(null);
  const ersLeftRef = useRef(null);
  const ersRightRef = useRef(null);

  const state = useMemo(() => ({
    pool: createPool(),
    cursor: 0,
    skidCursor: 0,
    lastSkidX: 0,
    lastSkidZ: 0,
    hasLastSkid: false,
    sparkAcc: 0,
    surfaceAcc: 0,
    smokeAcc: 0,
    radiatorSmokeAcc: 0,
    lastImpactSeq: 0,
    seed: 1337,
    dummy: new Object3D(),
    color: new Color(),
    tmpPos: { x: 0, y: 0, z: 0 },
    tmpVel: { x: 0, y: 0, z: 0 },
  }), []);

  // Deterministic lightweight PRNG (zero allocation)
  const rand = () => {
    let x = state.seed | 0;
    x ^= x << 13;
    x ^= x >> 17;
    x ^= x << 5;
    state.seed = x;
    return ((x >>> 0) % 10000) / 10000;
  };

  const spawn = (
    x, y, z,
    vx, vy, vz,
    { life, size, grow = 0, stretch = 1, gravity = -9.8, drag = 2.0, r = 1, g = 1, b = 1 },
  ) => {
    const p = state.pool[state.cursor];
    state.cursor = (state.cursor + 1) % POOL_SIZE;
    p.active = true;
    p.age = 0;
    p.life = life;
    p.x = x;
    p.y = y;
    p.z = z;
    p.vx = vx;
    p.vy = vy;
    p.vz = vz;
    p.size = size;
    p.grow = grow;
    p.stretch = stretch;
    p.gravity = gravity;
    p.drag = drag;
    p.r = r;
    p.g = g;
    p.b = b;
  };

  useLayoutEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const { dummy, color } = state;
    dummy.position.set(0, -100, 0);
    dummy.scale.set(0, 0, 0);
    dummy.updateMatrix();
    color.setRGB(1, 1, 1);
    for (let i = 0; i < POOL_SIZE; i += 1) {
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, color);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;

    const skidMesh = skidMeshRef.current;
    if (skidMesh) {
      for (let i = 0; i < SKID_POOL_SIZE; i += 1) {
        skidMesh.setMatrixAt(i, dummy.matrix);
      }
      skidMesh.instanceMatrix.needsUpdate = true;
    }
  }, [state]);

  useFrame(({ clock }, delta) => {
    const mesh = meshRef.current;
    const s = stateRef?.current;
    if (!mesh || !s) return;

    const dt = Math.min(Math.max(delta, 0), 0.06);
    const absSpeed = Math.abs(s.speed ?? 0);
    const sinH = Math.sin(s.heading);
    const cosH = Math.cos(s.heading);
    const carVx = s.vx ?? sinH * (s.speed ?? 0);
    const carVz = s.vz ?? cosH * (s.speed ?? 0);

    // 1. Wall scrape sparks (bright orange/gold, fast scatter, ~0.25s lifetime)
    if (s.wallScraping && absSpeed > 3) {
      state.sparkAcc += dt * (42 + absSpeed * 0.7);
      const wallSide = (s.lateralOffset ?? 0) >= 0 ? 1 : -1;
      while (state.sparkAcc >= 1) {
        state.sparkAcc -= 1;
        const lx = wallSide * (0.86 + rand() * 0.16);
        const ly = 0.22 + rand() * 0.32;
        const lz = -1.35 + rand() * 2.5;
        fromCarLocal(state.tmpPos, s, lx, ly, lz);

        const kickOut = -wallSide * (2.5 + rand() * 6.0);
        const kickBack = -(6 + rand() * 11);
        const vx = carVx * 0.55 + kickOut * cosH + kickBack * sinH;
        const vz = carVz * 0.55 - kickOut * sinH + kickBack * cosH;
        const vy = 1.6 + rand() * 4.4;
        const gold = rand();

        spawn(state.tmpPos.x, state.tmpPos.y, state.tmpPos.z, vx, vy, vz, {
          life: 0.18 + rand() * 0.12,
          size: 0.055 + rand() * 0.045,
          grow: -0.08,
          stretch: 2.6,
          gravity: -15,
          drag: 1.4,
          r: 1.0,
          g: 0.52 + gold * 0.36,
          b: 0.08 + gold * 0.18,
        });
      }
    } else {
      state.sparkAcc = 0;
    }

    // 1b. Tyre puncture wheel-rim sparks in Realistic Sim mode
    const punctures = s.damage?.punctures;
    if (punctures && absSpeed > 4) {
      const pCorners = [
        ['fl', 0.80, 1.70],
        ['fr', -0.80, 1.70],
        ['rl', 0.78, -1.70],
        ['rr', -0.78, -1.70],
      ];
      for (const [key, lx, lz] of pCorners) {
        if (!punctures[key] || rand() > 0.65) continue;
        fromCarLocal(state.tmpPos, s, lx, 0.14, lz);
        const kickSide = (rand() - 0.5) * 4.5;
        const kickBack = -(5 + rand() * 9);
        const vx = carVx * 0.45 + kickSide * cosH + kickBack * sinH;
        const vz = carVz * 0.45 - kickSide * sinH + kickBack * cosH;
        spawn(state.tmpPos.x, state.tmpPos.y, state.tmpPos.z, vx, 1.4 + rand() * 3.0, vz, {
          life: 0.18 + rand() * 0.14,
          size: 0.055 + rand() * 0.04,
          grow: -0.06,
          stretch: 2.5,
          gravity: -14,
          drag: 1.5,
          r: 1.0,
          g: 0.68,
          b: 0.14,
        });
      }
    }

    // 1c. Impact carbon-fiber debris burst + titanium sparks on realistic collisions
    const imp = s.damage?.lastImpactEvent;
    if (!imp || (imp.seq ?? 0) < state.lastImpactSeq) {
      state.lastImpactSeq = 0;
    }
    if (s.physicsMode === 'realistic' && imp && imp.seq > state.lastImpactSeq) {
      state.lastImpactSeq = imp.seq;
      const sideSign = imp.side === 'left' ? 1 : -1;
      const baseLz = imp.zone === 'front' ? 2.2 : (imp.zone === 'rear' ? -2.3 : 0.0);
      const baseLx = imp.zone === 'side' ? sideSign * 0.92 : sideSign * 0.42;
      const count = 14 + Math.floor(rand() * 7); // 14-20 pieces
      for (let i = 0; i < count; i += 1) {
        const isSpark = i % 3 === 0;
        const lx = baseLx + (rand() - 0.5) * 0.55;
        const ly = 0.25 + rand() * 0.45;
        const lz = baseLz + (rand() - 0.5) * 0.65;
        fromCarLocal(state.tmpPos, s, lx, ly, lz);

        const scatterOut = -sideSign * (1.8 + rand() * 5.2) + (rand() - 0.5) * 4.0;
        const scatterBack = -(2.5 + rand() * 8.5);
        const vx = carVx * 0.48 + scatterOut * cosH + scatterBack * sinH;
        const vz = carVz * 0.48 - scatterOut * sinH + scatterBack * cosH;
        const vy = 2.2 + rand() * 4.8;

        if (isSpark) {
          spawn(state.tmpPos.x, state.tmpPos.y, state.tmpPos.z, vx, vy, vz, {
            life: 0.22 + rand() * 0.16,
            size: 0.055 + rand() * 0.04,
            grow: -0.05,
            stretch: 2.8,
            gravity: -15,
            drag: 1.5,
            r: 1.0,
            g: 0.72 + rand() * 0.2,
            b: 0.22,
          });
        } else {
          const shade = 0.88 + rand() * 0.24;
          spawn(state.tmpPos.x, state.tmpPos.y, state.tmpPos.z, vx, vy, vz, {
            life: 0.55 + rand() * 0.40,
            size: 0.075 + rand() * 0.065,
            grow: 0.0,
            stretch: 1.4,
            gravity: -12.5,
            drag: 1.8,
            r: 0.14 * shade,
            g: 0.15 * shade,
            b: 0.18 * shade,
          });
        }
      }
    }

    // 1d. Continuous dark-grey radiator smoke wisps on damaged sidepods/body in realistic mode
    const heavyBodyDamage = s.physicsMode === 'realistic' && ((s.damage?.sidepods ?? 0) >= 45 || (s.damage?.body ?? 0) >= 45);
    if (heavyBodyDamage) {
      state.radiatorSmokeAcc += dt * (12 + Math.min(14, absSpeed * 0.22));
      while (state.radiatorSmokeAcc >= 1) {
        state.radiatorSmokeAcc -= 1;
        const smokeSide = s.damage?.detached?.sidepodLeft && !s.damage?.detached?.sidepodRight
          ? 1
          : (s.damage?.detached?.sidepodRight && !s.damage?.detached?.sidepodLeft ? -1 : (rand() < 0.5 ? -1 : 1));
        fromCarLocal(state.tmpPos, s, smokeSide * 0.48, 0.56, -0.78 + (rand() - 0.5) * 0.45);
        const spread = (rand() - 0.5) * 1.4;
        const back = -(1.2 + rand() * 2.4);
        const vx = carVx * 0.18 + spread * cosH + back * sinH;
        const vz = carVz * 0.18 - spread * sinH + back * cosH;
        const shade = 0.85 + rand() * 0.3;
        spawn(state.tmpPos.x, state.tmpPos.y, state.tmpPos.z, vx, 1.05 + rand() * 1.15, vz, {
          life: 0.55 + rand() * 0.35,
          size: 0.12 + rand() * 0.08,
          grow: 0.52,
          stretch: 1.0,
          gravity: 0.65,
          drag: 3.2,
          r: 0.28 * shade,
          g: 0.30 * shade,
          b: 0.33 * shade,
        });
      }
    } else {
      state.radiatorSmokeAcc = 0;
    }

    // 2. Gravel spray / Grass dust behind rear wheels when moving (|speed| > 8)
    const isGravel = s.surface === 'gravel';
    const isGrass = s.surface === 'grass' || s.surface === 'offtrack';
    if ((isGravel || isGrass) && absSpeed > 8) {
      const spawnRate = isGravel ? 38 + absSpeed * 0.55 : 26 + absSpeed * 0.35;
      state.surfaceAcc += dt * spawnRate;
      while (state.surfaceAcc >= 1) {
        state.surfaceAcc -= 1;
        const wheelSide = rand() < 0.5 ? -1 : 1;
        const lx = wheelSide * (0.72 + (rand() - 0.5) * 0.28);
        const ly = 0.14 + rand() * 0.12;
        const lz = -1.78 - rand() * 0.25;
        fromCarLocal(state.tmpPos, s, lx, ly, lz);

        const sideSpray = wheelSide * (0.8 + rand() * 2.4) + (rand() - 0.5) * 1.6;
        const backSpray = -(3.5 + rand() * 6.5);
        const vx = carVx * 0.35 + sideSpray * cosH + backSpray * sinH;
        const vz = carVz * 0.35 - sideSpray * sinH + backSpray * cosH;

        if (isGravel) {
          const shade = 0.85 + rand() * 0.25;
          spawn(state.tmpPos.x, state.tmpPos.y, state.tmpPos.z, vx, 2.0 + rand() * 3.4, vz, {
            life: 0.34 + rand() * 0.22,
            size: 0.09 + rand() * 0.07,
            grow: 0.08,
            stretch: 1.2,
            gravity: -11.5,
            drag: 2.2,
            r: 0.76 * shade,
            g: 0.63 * shade,
            b: 0.45 * shade,
          });
        } else {
          const shade = 0.82 + rand() * 0.26;
          spawn(state.tmpPos.x, state.tmpPos.y, state.tmpPos.z, vx, 1.0 + rand() * 1.9, vz, {
            life: 0.42 + rand() * 0.26,
            size: 0.15 + rand() * 0.10,
            grow: 0.42,
            stretch: 1.0,
            gravity: -2.2,
            drag: 3.4,
            r: 0.48 * shade,
            g: 0.53 * shade,
            b: 0.31 * shade,
          });
        }
      }
    } else {
      state.surfaceAcc = 0;
    }

    // 3. Light-grey tyre smoke puffs on high slip angle (> 0.20) or heavy braking (brakeHeat > 0.65 && |speed| > 15)
    const slipAbs = Math.abs(s.slipAngle ?? 0);
    const heavyBrake = (s.brakeHeat ?? 0) > 0.65 && absSpeed > 15;
    const sliding = slipAbs > 0.20 && absSpeed > 10;
    if (sliding || heavyBrake) {
      const intensity = Math.min(1.5, (sliding ? (slipAbs - 0.16) * 2.8 : 0) + (heavyBrake ? 0.8 : 0));
      state.smokeAcc += dt * (22 + intensity * 26);
      while (state.smokeAcc >= 1) {
        state.smokeAcc -= 1;
        const wheelSide = rand() < 0.5 ? -1 : 1;
        const lx = wheelSide * (0.76 + (rand() - 0.5) * 0.18);
        const ly = 0.16 + rand() * 0.10;
        const lz = heavyBrake && !sliding ? 1.45 - rand() * 0.3 : -1.72 - rand() * 0.25;
        fromCarLocal(state.tmpPos, s, lx, ly, lz);

        const spread = (rand() - 0.5) * 2.2;
        const back = -(1.5 + rand() * 3.0);
        const vx = carVx * 0.22 + spread * cosH + back * sinH;
        const vz = carVz * 0.22 - spread * sinH + back * cosH;
        const tone = 0.78 + rand() * 0.16;

        spawn(state.tmpPos.x, state.tmpPos.y, state.tmpPos.z, vx, 0.75 + rand() * 1.15, vz, {
          life: 0.42 + rand() * 0.28,
          size: 0.14 + rand() * 0.08,
          grow: 0.58,
          stretch: 1.0,
          gravity: 0.55,
          drag: 3.6,
          r: tone,
          g: tone + 0.02,
          b: tone + 0.04,
        });
      }
    } else {
      state.smokeAcc = 0;
    }

    // 4. Integrate all active particles and update instancedMesh matrices & colors
    const { pool, dummy, color } = state;
    const dragFactorBase = Math.max(0, 1 - dt * 2.4);
    for (let i = 0; i < POOL_SIZE; i += 1) {
      const p = pool[i];
      if (!p.active) {
        dummy.position.set(0, -100, 0);
        dummy.scale.set(0, 0, 0);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        continue;
      }

      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        dummy.position.set(0, -100, 0);
        dummy.scale.set(0, 0, 0);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        continue;
      }

      const dragStep = Math.max(0.1, 1 - p.drag * dt);
      p.vx *= dragStep;
      p.vz *= dragStep;
      p.vy = p.vy * dragFactorBase + p.gravity * dt;

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.y < 0.04) {
        p.y = 0.04;
        if (p.vy < 0) p.vy *= -0.35;
      }

      const t = p.age / p.life;
      const fade = 1 - t;
      const radius = Math.max(0.005, (p.size + p.grow * t) * Math.min(1, fade * 1.45));

      dummy.position.set(p.x, p.y, p.z);
      if (p.stretch > 1.05) {
        dummy.rotation.set(0, Math.atan2(p.vx, p.vz), 0);
        dummy.scale.set(radius * 0.65, radius * 0.65, radius * p.stretch);
      } else {
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(radius, radius, radius);
      }
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);

      color.setRGB(p.r, p.g, p.b);
      mesh.setColorAt(i, color);
    }

    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;

    // 5. Rear ERS deploy boost glow / cyan streaks behind diffuser
    const ersGroup = ersGroupRef.current;
    if (ersGroup) {
      const deploying = s.ersMode === 'deploy' && absSpeed > 5;
      ersGroup.visible = deploying;
      if (deploying) {
        fromCarLocal(state.tmpPos, s, 0, 0.28, -2.55);
        ersGroup.position.set(state.tmpPos.x, state.tmpPos.y, state.tmpPos.z);
        ersGroup.rotation.set(s.pitch ?? 0, s.heading, s.roll ?? 0);

        const speedScale = 0.75 + Math.min(1, absSpeed / 90) * 0.95;
        const pulse = 0.86 + 0.18 * Math.sin(clock.elapsedTime * 34);
        if (ersCoreRef.current) {
          ersCoreRef.current.scale.set(pulse, pulse, speedScale * pulse);
        }
        if (ersLeftRef.current) {
          ersLeftRef.current.scale.set(1, 1, speedScale * (0.9 + 0.16 * Math.sin(clock.elapsedTime * 28 + 1.1)));
        }
        if (ersRightRef.current) {
          ersRightRef.current.scale.set(1, 1, speedScale * (0.9 + 0.16 * Math.cos(clock.elapsedTime * 28)));
        }
      }
    }
    // 6. Subtle translucent cyan slipstream wind streaks when drafting a rival
    const slipGroup = slipGroupRef.current;
    if (slipGroup) {
      const drafting = (s.slipstream ?? 0) > 0.25 && absSpeed > 55;
      slipGroup.visible = drafting;
      if (drafting) {
        const rx = s.renderX ?? s.x;
        const rz = s.renderZ ?? s.z;
        const rH = s.renderHeading ?? s.heading;
        slipGroup.position.set(rx, (s.y ?? 0) + 0.55, rz);
        slipGroup.rotation.set(s.pitch ?? 0, rH, s.roll ?? 0);
        const pulse = 0.8 + 0.25 * Math.sin(clock.elapsedTime * 22);
        slipGroup.scale.set(1, 1, pulse);
      }
    }

    // 7. Zero-allocation instanced rubber skid marks on heavy lockups or drifts
    const skidMesh = skidMeshRef.current;
    if (skidMesh) {
      const onPaved = s.surface === 'asphalt' || s.surface === 'kerb' || s.surface === 'runoff';
      const slipMag = Math.abs(s.slipAngle ?? 0);
      const hardBrake = (s.brake ?? 0) > 0.65 && absSpeed > 18;
      const drifting = slipMag > 0.16 && absSpeed > 16;
      if (onPaved && (hardBrake || drifting)) {
        const rx = s.renderX ?? s.x;
        const rz = s.renderZ ?? s.z;
        const dx = rx - state.lastSkidX;
        const dz = rz - state.lastSkidZ;
        if (!state.hasLastSkid || dx * dx + dz * dz >= SKID_STEP_DIST_SQ) {
          state.lastSkidX = rx;
          state.lastSkidZ = rz;
          state.hasLastSkid = true;
          const rH = s.renderHeading ?? s.heading;
          const stripLen = Math.min(1.6, 0.85 + absSpeed * 0.01);
          const stripWidth = hardBrake ? 0.36 : 0.30;
          const sides = [-0.76, 0.76];
          for (let i = 0; i < 2; i += 1) {
            fromCarLocal(state.tmpPos, s, sides[i], 0.028, -1.55);
            dummy.position.set(state.tmpPos.x, state.tmpPos.y, state.tmpPos.z);
            dummy.rotation.set(-Math.PI / 2, 0, -rH);
            dummy.scale.set(stripWidth, stripLen, 1);
            dummy.updateMatrix();
            skidMesh.setMatrixAt(state.skidCursor, dummy.matrix);
            state.skidCursor = (state.skidCursor + 1) % SKID_POOL_SIZE;
          }
          skidMesh.instanceMatrix.needsUpdate = true;
        }
      } else {
        state.hasLastSkid = false;
      }
    }
  });

  return (
    <group name="driving-fx">
      <instancedMesh ref={meshRef} args={[undefined, undefined, POOL_SIZE]} frustumCulled={false}>
        <icosahedronGeometry args={[1, 0]} />
        <meshBasicMaterial color="#ffffff" toneMapped={false} />
      </instancedMesh>

      <instancedMesh ref={skidMeshRef} args={[undefined, undefined, SKID_POOL_SIZE]} frustumCulled={false}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial
          color="#11151b"
          transparent
          opacity={0.42}
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-1}
        />
      </instancedMesh>

      <group ref={ersGroupRef} visible={false} name="ers-deploy-streaks">
        <mesh ref={ersCoreRef} position={[0, 0.04, -0.35]}>
          <boxGeometry args={[0.38, 0.14, 0.95]} />
          <meshBasicMaterial color="#38bdf8" transparent opacity={0.48} depthWrite={false} toneMapped={false} />
        </mesh>
        <mesh ref={ersLeftRef} position={[0.42, 0.02, -0.75]}>
          <boxGeometry args={[0.07, 0.06, 1.85]} />
          <meshBasicMaterial color="#22d3ee" transparent opacity={0.62} depthWrite={false} toneMapped={false} />
        </mesh>
        <mesh ref={ersRightRef} position={[-0.42, 0.02, -0.75]}>
          <boxGeometry args={[0.07, 0.06, 1.85]} />
          <meshBasicMaterial color="#22d3ee" transparent opacity={0.62} depthWrite={false} toneMapped={false} />
        </mesh>
      </group>

      <group ref={slipGroupRef} visible={false} name="slipstream-wind-streaks">
        {[-1.08, 1.08].map((sx) => (
          <mesh key={sx} position={[sx, 0.12, 0.6]}>
            <boxGeometry args={[0.04, 0.04, 4.6]} />
            <meshBasicMaterial color="#67e8f9" transparent opacity={0.34} depthWrite={false} toneMapped={false} />
          </mesh>
        ))}
        {[-0.65, 0.65].map((sx) => (
          <mesh key={sx} position={[sx, 0.56, 1.2]}>
            <boxGeometry args={[0.035, 0.035, 3.8]} />
            <meshBasicMaterial color="#38bdf8" transparent opacity={0.28} depthWrite={false} toneMapped={false} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

export default DrivingFx;
