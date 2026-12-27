import React from 'react';
import { Quaternion, Vector3 } from 'three';
import { getTeamPalette } from '../vehicle/liveries2026.js';

export const EXPRESSIONS = Object.freeze({
  grin:   { eyes: 0.90, browY: 0.065, browAngle: 0.16, mouthW: 0.092, mouthH: 0.036, teeth: true },
  keen:   { eyes: 1.06, browY: 0.088, browAngle: 0.08, mouthW: 0.086, mouthH: 0.042, teeth: true },
  shock:  { eyes: 1.32, browY: 0.115, browAngle: 0.02, mouthW: 0.056, mouthH: 0.068, teeth: false },
  fear:   { eyes: 1.20, browY: 0.095, browAngle: -0.18, mouthW: 0.082, mouthH: 0.054, teeth: true },
  focus:  { eyes: 0.80, browY: 0.036, browAngle: -0.24, mouthW: 0.072, mouthH: 0.016, teeth: false },
  strain: { eyes: 0.64, browY: 0.024, browAngle: -0.28, mouthW: 0.096, mouthH: 0.036, teeth: true },
  tired:  { eyes: 0.44, browY: 0.010, browAngle: -0.10, mouthW: 0.064, mouthH: 0.022, teeth: false },
  relief: { eyes: 0.72, browY: 0.044, browAngle: 0.12, mouthW: 0.082, mouthH: 0.028, teeth: true },
});

function linkTransform(a, b) {
  const from = new Vector3(...a);
  const to = new Vector3(...b);
  const delta = to.clone().sub(from);
  const len = Math.max(1e-4, delta.length());
  return {
    mid: from.lerp(to, 0.5).toArray(),
    length: len,
    quat: new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), delta.normalize()),
  };
}

export function CapsuleLimb({ a, b, rTop = 0.085, rBot = 0.078, color, roughness = 0.74 }) {
  const { mid, length, quat } = linkTransform(a, b);
  return (
    <group>
      <mesh position={mid} quaternion={quat} castShadow receiveShadow>
        <cylinderGeometry args={[rTop, rBot, length, 14]} />
        <meshStandardMaterial color={color} roughness={roughness} />
      </mesh>
      <mesh position={a} castShadow>
        <sphereGeometry args={[rBot * 0.98, 12, 10]} />
        <meshStandardMaterial color={color} roughness={roughness} />
      </mesh>
      <mesh position={b} castShadow>
        <sphereGeometry args={[rTop * 0.98, 12, 10]} />
        <meshStandardMaterial color={color} roughness={roughness} />
      </mesh>
    </group>
  );
}

export function GlovedHand({ position, rotation = [0, 0, 0], side = 1, gloveColor = '#232830', cuffColor = '#f4efe5', accentColor = '#cf1c2c', grip = 0.6 }) {
  return (
    <group position={position} rotation={rotation}>
      {/* Fireproof cuff */}
      <mesh position={[0, -0.045, 0]} castShadow>
        <cylinderGeometry args={[0.052, 0.056, 0.055, 12]} />
        <meshStandardMaterial color={cuffColor} roughness={0.78} />
      </mesh>
      {/* Glove palm */}
      <mesh position={[0, 0.015, 0.005]} scale={[0.060, 0.068, 0.042]} castShadow>
        <sphereGeometry args={[1, 14, 12]} />
        <meshStandardMaterial color={gloveColor} roughness={0.76} />
      </mesh>
      {/* Knuckle accent pad */}
      <mesh position={[0, 0.025, -0.028]} castShadow>
        <boxGeometry args={[0.088, 0.028, 0.018]} />
        <meshStandardMaterial color={accentColor} roughness={0.65} />
      </mesh>
      {/* Curled fingers */}
      <mesh position={[0, 0.068 - grip * 0.025, 0.025 + grip * 0.020]} rotation={[grip * 0.9, 0, 0]} scale={[0.054, 0.036, 0.032]} castShadow>
        <sphereGeometry args={[1, 12, 10]} />
        <meshStandardMaterial color={gloveColor} roughness={0.76} />
      </mesh>
      {/* Opposable thumb */}
      <mesh position={[-side * 0.058, 0.022, 0.026]} rotation={[0.3, 0, side * 0.55]} scale={[0.024, 0.044, 0.024]} castShadow>
        <sphereGeometry args={[1, 10, 8]} />
        <meshStandardMaterial color={gloveColor} roughness={0.76} />
      </mesh>
    </group>
  );
}

/**
 * Upgraded stylized F1 Head + Sculpted Helmet with animated flip-up visor,
 * eye catchlights, sculpted brows, and hair/balaclava modes.
 */
export function HeadV2({
  expression = 'grin',
  helmet = true,
  visorOpen = 0.85,
  tilt = 0,
  pitch = 0,
  gaze = 0,
  blink = 0,
  sweat = 0,
  helmetColor = '#cf1c2c',
  stripeColor = '#f4efe5',
  skinTone = '#dfa070',
  hairColor = '#3a2b24',
  hairStyle = 'swept',
  balaclava = false,
  at = [0, 0, 0],
}) {
  const expr = EXPRESSIONS[expression] ?? EXPRESSIONS.grin;
  const open = Math.max(0, Math.min(1, visorOpen));
  const visorAngle = -open * 0.92; // 0 = closed over eyes, 1 = flipped cleanly up onto brow

  return (
    <group position={at} rotation={[pitch, 0, tilt]}>
      {/* Head / Face core (aligned squarely inside coaxial helmet eyeport) */}
      <mesh position={[0, 0.220, 0.015]} scale={[0.280, 0.292, 0.252]} castShadow receiveShadow>
        <sphereGeometry args={[1, 24, 18]} />
        <meshStandardMaterial color={balaclava ? '#252a32' : skinTone} roughness={0.74} />
      </mesh>

      {/* Balaclava eye-port skin inset */}
      {balaclava && (
        <mesh position={[0, 0.255, 0.20]} scale={[0.195, 0.078, 0.095]}>
          <sphereGeometry args={[1, 16, 12]} />
          <meshStandardMaterial color={skinTone} roughness={0.74} />
        </mesh>
      )}

      {/* Ears (when helmet is off) */}
      {!helmet && [-1, 1].map(side => (
        <mesh key={side} position={[side * 0.29, 0.215, 0.01]} scale={[0.045, 0.068, 0.042]} castShadow>
          <sphereGeometry args={[1, 12, 10]} />
          <meshStandardMaterial color={skinTone} roughness={0.76} />
        </mesh>
      ))}

      {/* Sculpted Stylized Hair (when helmet is off & not wearing balaclava) */}
      {!helmet && !balaclava && (
        <group>
          <mesh position={[0, 0.34, -0.025]} scale={[0.315, 0.215, 0.295]} castShadow>
            <sphereGeometry args={[1, 20, 14]} />
            <meshStandardMaterial color={hairColor} roughness={0.82} />
          </mesh>
          <mesh position={[0, 0.23, -0.10]} scale={[0.305, 0.255, 0.225]} castShadow>
            <sphereGeometry args={[1, 18, 14]} />
            <meshStandardMaterial color={hairColor} roughness={0.82} />
          </mesh>
          {hairStyle === 'swept' && (
            <mesh position={[0.06, 0.44, 0.14]} rotation={[0.18, 0.15, -0.22]} scale={[0.22, 0.095, 0.14]} castShadow>
              <sphereGeometry args={[1, 14, 10]} />
              <meshStandardMaterial color={hairColor} roughness={0.80} />
            </mesh>
          )}
          {hairStyle === 'messy' && [-0.12, 0, 0.12].map((x, i) => (
            <mesh key={i} position={[x, 0.47 + (i === 1 ? 0.03 : 0), 0.10]} rotation={[0.3, 0, x * 1.4]} scale={[0.09, 0.11, 0.09]} castShadow>
              <sphereGeometry args={[1, 10, 8]} />
              <meshStandardMaterial color={hairColor} roughness={0.82} />
            </mesh>
          ))}
        </group>
      )}

      {/* Coaxial Unified Modern F1 Helmet (all shells + visor concentric around [0, 0.235, 0.00]!) */}
      {helmet && (
        <group position={[0, 0.235, 0.00]}>
          {/* Seamless Upper Crown Dome (0 .. 0.40PI — strictly non-overlapping, zero z-fighting!) */}
          <mesh castShadow receiveShadow>
            <sphereGeometry args={[0.355, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.40]} />
            <meshStandardMaterial color={helmetColor} roughness={0.26} metalness={0.22} side={2} />
          </mesh>
          {/* Seamless Rear & Cheek Wrap Shell (0.40PI .. 0.68PI — leaves clean front eyeport!) */}
          <mesh castShadow receiveShadow>
            <sphereGeometry args={[0.355, 28, 14, Math.PI * 0.78, Math.PI * 1.44, Math.PI * 0.40, Math.PI * 0.28]} />
            <meshStandardMaterial color={helmetColor} roughness={0.26} metalness={0.22} side={2} />
          </mesh>
          {/* Flush Contoured Chin Bar (0.68PI .. 0.94PI — strictly non-overlapping below eyeport!) */}
          <mesh castShadow receiveShadow>
            <sphereGeometry args={[0.355, 28, 12, 0, Math.PI * 2, Math.PI * 0.68, Math.PI * 0.26]} />
            <meshStandardMaterial color={helmetColor} roughness={0.26} metalness={0.22} side={2} />
          </mesh>
          {/* Dark Recessed Inner Helmet Padding Liner */}
          <mesh>
            <sphereGeometry args={[0.336, 22, 14, Math.PI * 0.78, Math.PI * 1.44, Math.PI * 0.12, Math.PI * 0.80]} />
            <meshStandardMaterial color="#1a2028" roughness={0.85} side={2} />
          </mesh>
          {/* Center Crown Racing Stripe (concentric thin arc along X = 0) */}
          <mesh rotation={[0, Math.PI / 2, 0]}>
            <torusGeometry args={[0.356, 0.022, 8, 28, Math.PI * 0.86]} />
            <meshStandardMaterial color={stripeColor} roughness={0.30} metalness={0.18} />
          </mesh>
          {/* Flush Chin Vent Grille */}
          <mesh position={[0, -0.225, 0.275]} rotation={[0.45, 0, 0]}>
            <boxGeometry args={[0.115, 0.045, 0.028]} />
            <meshStandardMaterial color="#181e26" roughness={0.6} />
          </mesh>
          {/* Coaxial Visor Pivot Earpods & HANS Anchor Studs */}
          {[-1, 1].map(side => (
            <group key={side}>
              <mesh position={[side * 0.355, 0.0, 0.0]} rotation={[0, 0, Math.PI / 2]} castShadow>
                <cylinderGeometry args={[0.064, 0.064, 0.044, 16]} />
                <meshStandardMaterial color="#1e242c" roughness={0.42} metalness={0.25} />
              </mesh>
              <mesh position={[side * 0.280, -0.175, -0.10]} rotation={[0, 0, Math.PI / 2]}>
                <cylinderGeometry args={[0.024, 0.024, 0.04, 10]} />
                <meshStandardMaterial color="#cfd6de" roughness={0.32} metalness={0.6} />
              </mesh>
            </group>
          ))}
          {/* Top Aero Air Vents */}
          {[-0.075, 0.075].map((x, i) => (
            <mesh key={i} position={[x, 0.345, 0.04]}>
              <boxGeometry args={[0.042, 0.022, 0.088]} />
              <meshStandardMaterial color="#1b2128" roughness={0.5} />
            </mesh>
          ))}
          {/* Rear Helmet Aero Spoiler Lip */}
          <mesh position={[0, -0.02, -0.355]} rotation={[0.22, 0, 0]} castShadow>
            <boxGeometry args={[0.34, 0.052, 0.095]} />
            <meshStandardMaterial color={stripeColor} roughness={0.32} metalness={0.20} />
          </mesh>

          {/* Coaxial Animated Flip-Up Curved Tinted Visor (R = 0.366 glides uniformly over R = 0.355 shell!) */}
          <group rotation={[-open * 0.78, 0, 0]}>
            <mesh rotation={[0, -Math.PI * 0.34, 0]}>
              <cylinderGeometry args={[0.366, 0.366, 0.160, 24, 1, true, 0, Math.PI * 0.68]} />
              <meshStandardMaterial
                color="#1c2f3b"
                roughness={0.12}
                metalness={0.62}
                transparent
                opacity={0.78}
                side={2}
              />
            </mesh>
            {/* Top Visor Team Sun-Strip */}
            <mesh position={[0, 0.078, 0]} rotation={[0, -Math.PI * 0.34, 0]}>
              <cylinderGeometry args={[0.370, 0.370, 0.034, 24, 1, true, 0, Math.PI * 0.68]} />
              <meshStandardMaterial color={helmetColor} roughness={0.26} metalness={0.22} side={2} />
            </mesh>
          </group>
        </group>
      )}

      {/* Expressive Face Features */}
      {[-1, 1].map(side => {
        const eyeH = Math.max(0.005, 0.056 * expr.eyes * (1 - 0.92 * blink));
        return (
          <group key={side} position={[side * 0.106, 0, 0]}>
            {/* Sclera */}
            <mesh position={[0, 0.256, 0.260]} scale={[0.070, eyeH, 0.032]}>
              <sphereGeometry args={[1, 14, 10]} />
              <meshStandardMaterial color="#fff9eb" roughness={0.45} />
            </mesh>
            {/* Iris / Pupil */}
            {blink < 0.85 && (
              <group position={[gaze * 0.024, 0.258, 0.286]}>
                <mesh scale={[0.030, Math.min(eyeH * 0.75, 0.038 * expr.eyes), 0.015]}>
                  <sphereGeometry args={[1, 12, 10]} />
                  <meshStandardMaterial color="#1e242e" roughness={0.25} />
                </mesh>
                {/* Specular catchlight dot (gives instant Pixar-lite life!) */}
                <mesh position={[0.011, 0.012, 0.012]} scale={[0.010, 0.010, 0.008]}>
                  <sphereGeometry args={[1, 8, 6]} />
                  <meshBasicMaterial color="#ffffff" />
                </mesh>
              </group>
            )}
            {/* Sculpted curved eyebrow */}
            <mesh position={[0, 0.292 + expr.browY * 0.42, 0.278]} rotation={[0, 0, side * expr.browAngle]}>
              <boxGeometry args={[0.108, 0.024, 0.026]} />
              <meshStandardMaterial color="#232026" roughness={0.8} />
            </mesh>
          </group>
        );
      })}

      {/* Stylized Nose */}
      <mesh position={[0, 0.192, 0.288]} scale={[0.044, 0.038, 0.038]}>
        <sphereGeometry args={[1, 12, 10]} />
        <meshStandardMaterial color="#e8ad80" roughness={0.72} />
      </mesh>

      {/* Expressive Mouth */}
      {!balaclava && (
        <group position={[0, 0.116, 0.254]}>
          <mesh scale={[expr.mouthW, expr.mouthH, 0.026]}>
            <sphereGeometry args={[1, 14, 10]} />
            <meshStandardMaterial color="#5c2838" roughness={0.75} />
          </mesh>
          {expr.teeth && (
            <mesh position={[0, expr.mouthH * 0.35, 0.018]}>
              <boxGeometry args={[expr.mouthW * 1.18, 0.018, 0.012]} />
              <meshStandardMaterial color="#f8f2e4" roughness={0.4} />
            </mesh>
          )}
        </group>
      )}

      {/* Animated Sweat Drops */}
      {sweat > 0 && [0, 1, 2].map(i => (
        <mesh
          key={i}
          position={[0.215 - i * 0.032, 0.305 - ((sweat + i * 0.22) % 1) * 0.22, 0.225 + i * 0.012]}
          scale={[0.020, 0.036, 0.018]}
        >
          <sphereGeometry args={[1, 10, 8]} />
          <meshStandardMaterial color="#6ad4e8" roughness={0.2} metalness={0.1} />
        </mesh>
      ))}
    </group>
  );
}

/**
 * Upgraded F1 Driver V2 (cohesive vinyl-toy proportions, tailored fireproof suit,
 * articulated gloves & boots, sculpted helmet + flip-up visor, auto-themed by 2026 team).
 */
export function DriverV2({
  team = 'ferrari',
  suitColor,
  accentColor,
  helmetColor,
  stripeColor,
  pose = 'standing',
  expression = 'grin',
  helmet = true,
  visorOpen = 0.85,
  steer = 0,
  cockpitGrip = false,
  headTurn = 0,
  headPitch = 0,
  gaze = 0,
  blink = 0,
  sweat = 0,
  hairStyle = 'swept',
  at = [0, 0, 0],
  rotationY = 0,
}) {
  const palette = getTeamPalette(team);
  const suit = suitColor ?? palette.suit;
  const accent = accentColor ?? palette.suitAccent;
  const helm = helmetColor ?? palette.helmet;
  const helmStripe = stripeColor ?? palette.helmetStripe;
  const ink = '#20262e';

  const isSeated = pose === 'seated';
  const isWave = pose === 'wave';
  const isFist = pose === 'fistpump';
  const isThink = pose === 'think';

  const torsoY = isSeated ? 0.44 : 0.94;
  const torsoPitch = isSeated ? -0.36 : 0;

  // Exact inverse-kinematic grip helper when cockpitGrip=true (locks hands onto 2026 F1 steering wheel grips)
  const gripHand = (side) => {
    const cosP = Math.cos(-torsoPitch);
    const sinP = Math.sin(-torsoPitch);
    const gx = side * 0.3375 * Math.cos(steer);
    const ry = 0.3475 + side * 0.3375 * Math.sin(steer);
    const rz = 1.0375;
    return [gx, ry * cosP - rz * sinP, ry * sinP + rz * cosP];
  };

  // Arm endpoints in torso-local coordinates
  const leftHand = isSeated
    ? (cockpitGrip ? gripHand(1) : [0.22, 0.22 + steer * 0.14, 0.56])
    : isWave
      ? [0.46, 0.66, 0.18]
      : isFist
        ? [0.36, 0.72, 0.16]
        : [0.38, -0.18, 0.08];

  const rightHand = isSeated
    ? (cockpitGrip ? gripHand(-1) : [-0.22, 0.22 - steer * 0.14, 0.56])
    : isThink
      ? [-0.16, 0.34, 0.28]
      : isFist
        ? [-0.36, 0.72, 0.16]
        : [-0.38, -0.18, 0.08];

  const leftElbow = isSeated
    ? (cockpitGrip ? [0.35, -0.04 + 0.08 * Math.sin(steer), 0.52] : [0.35, 0.04, 0.28])
    : isWave || isFist
      ? [0.44, 0.30, 0.06]
      : [0.36, 0.06, 0.02];

  const rightElbow = isSeated
    ? (cockpitGrip ? [-0.35, -0.04 - 0.08 * Math.sin(steer), 0.52] : [-0.35, 0.04, 0.28])
    : isThink
      ? [-0.36, 0.08, 0.16]
      : isFist
        ? [-0.44, 0.30, 0.06]
        : [-0.36, 0.06, 0.02];

  return (
    <group position={at} rotation={[0, rotationY, 0]}>
      {/* Soft contact shadow when standing */}
      {!isSeated && (
        <mesh position={[0, 0.008, 0]} rotation-x={-Math.PI / 2}>
          <circleGeometry args={[0.38, 20]} />
          <meshBasicMaterial color="#12181f" transparent opacity={0.24} depthWrite={false} />
        </mesh>
      )}

      {/* Pelvis / Hip block */}
      <mesh position={[0, isSeated ? 0.42 : 0.74, isSeated ? 0.06 : 0]} scale={[0.25, 0.14, 0.17]} castShadow>
        <sphereGeometry args={[1, 18, 12]} />
        <meshStandardMaterial color={suit} roughness={0.76} />
      </mesh>

      {/* Upper Body Group */}
      <group position={[0, torsoY, 0]} rotation={[torsoPitch, 0, 0]}>
        {/* Sculpted Tapered Race Suit Torso */}
        <mesh position={[0, 0.08, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.275, 0.225, 0.52, 20]} />
          <meshStandardMaterial color={suit} roughness={0.74} />
        </mesh>
        {/* Rounded chest volume */}
        <mesh position={[0, 0.16, 0.02]} scale={[0.285, 0.22, 0.195]} castShadow>
          <sphereGeometry args={[1, 18, 14]} />
          <meshStandardMaterial color={suit} roughness={0.74} />
        </mesh>
        {/* Center suit zipper + team chest stripe */}
        <mesh position={[0, 0.10, 0.205]}>
          <boxGeometry args={[0.028, 0.44, 0.016]} />
          <meshStandardMaterial color={accent} roughness={0.68} />
        </mesh>
        <mesh position={[0, 0.20, 0.198]}>
          <boxGeometry args={[0.38, 0.065, 0.022]} />
          <meshStandardMaterial color={accent} roughness={0.68} />
        </mesh>
        {/* Waist belt + metallic buckle */}
        <mesh position={[0, -0.15, 0]} castShadow>
          <cylinderGeometry args={[0.236, 0.238, 0.072, 20]} />
          <meshStandardMaterial color={ink} roughness={0.65} />
        </mesh>
        <mesh position={[0, -0.15, 0.232]}>
          <boxGeometry args={[0.095, 0.058, 0.024]} />
          <meshStandardMaterial color="#cfd6de" roughness={0.35} metalness={0.55} />
        </mesh>
        {/* Padded fireproof collar + neck */}
        <mesh position={[0, 0.345, 0]} castShadow>
          <cylinderGeometry args={[0.145, 0.165, 0.075, 16]} />
          <meshStandardMaterial color={accent} roughness={0.72} />
        </mesh>
        <mesh position={[0, 0.41, 0]}>
          <cylinderGeometry args={[0.095, 0.105, 0.09, 14]} />
          <meshStandardMaterial color="#dfa070" roughness={0.74} />
        </mesh>

        {/* Shoulder epaulets (extraction handles) */}
        {[-1, 1].map(side => (
          <mesh key={side} position={[side * 0.24, 0.31, 0]} rotation={[0, 0, -side * 0.25]} castShadow>
            <boxGeometry args={[0.13, 0.042, 0.11]} />
            <meshStandardMaterial color={accent} roughness={0.70} />
          </mesh>
        ))}

        {/* Head + Sculpted Helmet */}
        <group position={[0, 0.43, 0]} rotation-y={headTurn}>
          <HeadV2
            expression={expression}
            helmet={helmet}
            visorOpen={visorOpen}
            pitch={headPitch - torsoPitch * 0.65}
            gaze={gaze}
            blink={blink}
            sweat={sweat}
            helmetColor={helm}
            stripeColor={helmStripe}
            hairStyle={hairStyle}
          />
        </group>

        {/* Left & Right Arms + Articulated Gloves */}
        {[
          { side: 1, elbow: leftElbow, hand: leftHand },
          { side: -1, elbow: rightElbow, hand: rightHand },
        ].map(({ side, elbow, hand }) => (
          <group key={side}>
            <CapsuleLimb a={[side * 0.28, 0.26, 0]} b={elbow} rTop={0.082} rBot={0.092} color={suit} />
            <CapsuleLimb a={elbow} b={hand} rTop={0.068} rBot={0.078} color={suit} />
            <GlovedHand
              position={hand}
              rotation={
                isSeated && cockpitGrip
                  ? [Math.PI / 2, -side * 0.25, steer]
                  : [isSeated ? 1.2 : isWave && side === 1 ? 0 : 0.2, 0, side * -0.15]
              }
              side={side}
              gloveColor={ink}
              cuffColor={accent}
              accentColor={suit}
              grip={isSeated || isFist ? 0.9 : 0.25}
            />
          </group>
        ))}
      </group>

      {/* Legs + Knee Pads + Racing Boots */}
      {[-1, 1].map(side => {
        const hip = [side * 0.13, isSeated ? 0.40 : 0.72, isSeated ? 0.10 : 0];
        const knee = isSeated ? [side * 0.14, 0.36, 0.62] : [side * 0.135, 0.41, 0.03];
        const ankle = isSeated ? [side * 0.12, 0.22, 1.02] : [side * 0.135, 0.10, 0.02];
        return (
          <group key={side}>
            <CapsuleLimb a={hip} b={knee} rTop={0.098} rBot={0.112} color={suit} />
            {/* Knee pad detail */}
            <mesh position={[knee[0], knee[1], knee[2] + 0.088]} scale={[0.075, 0.065, 0.035]}>
              <sphereGeometry args={[1, 10, 8]} />
              <meshStandardMaterial color={ink} roughness={0.78} />
            </mesh>
            <CapsuleLimb a={knee} b={ankle} rTop={0.078} rBot={0.094} color={suit} />
            {/* Stylized F1 Racing Boot */}
            <group position={[ankle[0], ankle[1] - 0.03, ankle[2] + 0.055]} rotation={[isSeated ? 0.5 : 0, 0, 0]}>
              <mesh scale={[0.086, 0.065, 0.145]} castShadow>
                <sphereGeometry args={[1, 14, 10]} />
                <meshStandardMaterial color={ink} roughness={0.62} />
              </mesh>
              {/* Contrasting rubber sole */}
              <mesh position={[0, -0.052, 0.005]}>
                <boxGeometry args={[0.145, 0.026, 0.26]} />
                <meshStandardMaterial color={accent} roughness={0.82} />
              </mesh>
            </group>
          </group>
        );
      })}
    </group>
  );
}
