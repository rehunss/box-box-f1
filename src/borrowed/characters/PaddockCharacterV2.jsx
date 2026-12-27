import React from 'react';
import { getTeamPalette } from '../vehicle/liveries2026.js';
import { CapsuleLimb, HeadV2 } from './DriverV2.jsx';

/**
 * Upgraded Paddock / Strategist / Neighbour / FIA Steward Character V2.
 * Replaces boxy Neighbour with rounded vinyl-toy proportions, jointed arms,
 * team-polo + pit-wall headset (strategist), cosy knit jumper + coffee mug (neighbour),
 * or crisp FIA steward jacket + clipboard.
 */
export function PaddockCharacterV2({
  role = 'strategist', // 'strategist' | 'neighbour' | 'steward'
  team = 'ferrari',
  expression = 'focus',
  sip = 0,
  blink = 0,
  gaze = 0,
  headTurn = 0,
  umbrella = 0,
  at = [0, 0, 0],
  rotationY = 0,
}) {
  const palette = getTeamPalette(team);

  const isStrategist = role === 'strategist';
  const isNeighbour = role === 'neighbour';
  const isSteward = role === 'steward';

  const topColor = isStrategist ? palette.suit : isNeighbour ? '#688258' : '#242e42';
  const collarColor = isStrategist ? palette.suitAccent : isNeighbour ? '#f0e7d5' : '#e6c35c';
  const pantsColor = isStrategist ? '#20262f' : isNeighbour ? '#3b4752' : '#1b2029';
  const skin = '#dfa070';

  const lift = Math.sin(Math.PI * Math.max(0, Math.min(1, sip))) ** 2;
  const rightHand = isNeighbour
    ? [0.22, 0.10 + lift * 0.24, 0.26 - lift * 0.06]
    : [0.24, 0.02, 0.28];
  const leftHand = isNeighbour && umbrella > 0.05
    ? [-0.30, 0.16, 0.16]
    : [-0.34, -0.14, 0.08];

  return (
    <group position={at} rotation={[0, rotationY, 0]}>
      {/* Ground contact shadow */}
      <mesh position={[0, 0.008, 0]} rotation-x={-Math.PI / 2}>
        <circleGeometry args={[0.38, 20]} />
        <meshBasicMaterial color="#12181f" transparent opacity={0.24} depthWrite={false} />
      </mesh>

      {/* Rounded Legs & Casual Shoes */}
      {[-1, 1].map(side => (
        <group key={side}>
          <CapsuleLimb a={[side * 0.125, 0.72, 0]} b={[side * 0.125, 0.40, 0.02]} rTop={0.090} rBot={0.102} color={pantsColor} />
          <CapsuleLimb a={[side * 0.125, 0.40, 0.02]} b={[side * 0.125, 0.09, 0.01]} rTop={0.076} rBot={0.088} color={pantsColor} />
          <mesh position={[side * 0.125, 0.055, 0.055]} scale={[0.086, 0.058, 0.14]} castShadow>
            <sphereGeometry args={[1, 12, 10]} />
            <meshStandardMaterial color="#252c35" roughness={0.78} />
          </mesh>
        </group>
      ))}

      {/* Upper Body */}
      <group position={[0, 0.94, 0]}>
        {/* Rounded Torso */}
        <mesh position={[0, 0.08, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.265, 0.225, 0.50, 20]} />
          <meshStandardMaterial color={topColor} roughness={0.80} />
        </mesh>
        <mesh position={[0, 0.16, 0.02]} scale={[0.275, 0.21, 0.19]} castShadow>
          <sphereGeometry args={[1, 18, 14]} />
          <meshStandardMaterial color={topColor} roughness={0.80} />
        </mesh>
        {/* Collar + Team Stripe / Steward Badge */}
        <mesh position={[0, 0.34, 0]}>
          <cylinderGeometry args={[0.14, 0.16, 0.068, 16]} />
          <meshStandardMaterial color={collarColor} roughness={0.76} />
        </mesh>
        {isStrategist && (
          <mesh position={[0, 0.18, 0.195]}>
            <boxGeometry args={[0.35, 0.065, 0.022]} />
            <meshStandardMaterial color={collarColor} roughness={0.70} />
          </mesh>
        )}
        {isSteward && (
          <mesh position={[0.11, 0.21, 0.195]}>
            <boxGeometry args={[0.085, 0.055, 0.018]} />
            <meshStandardMaterial color="#e6c35c" roughness={0.35} metalness={0.5} />
          </mesh>
        )}
        {/* Neck */}
        <mesh position={[0, 0.405, 0]}>
          <cylinderGeometry args={[0.092, 0.102, 0.09, 14]} />
          <meshStandardMaterial color={skin} roughness={0.74} />
        </mesh>

        {/* Expressive Head + Optional Pit-Wall Headset */}
        <group position={[0, 0.43, 0]} rotation-y={headTurn} scale={0.92}>
          <HeadV2
            helmet={false}
            expression={expression}
            pitch={-0.06 * lift}
            gaze={gaze}
            blink={blink}
            hairStyle={isStrategist ? 'swept' : isNeighbour ? 'messy' : 'swept'}
            hairColor={isSteward ? '#7a808a' : isNeighbour ? '#5a3d2b' : '#2e2420'}
          />
          {/* Strategist Pit-Wall Intercom Headset (clears hair crown, ears & cheek cleanly) */}
          {isStrategist && (
            <group>
              {/* Over-head band clearing hair crown (y = 0.555) and temples (x = ±0.315) */}
              <mesh position={[0, 0.24, 0.00]} scale={[1.05, 1.03, 1]}>
                <torusGeometry args={[0.352, 0.022, 10, 32, Math.PI]} />
                <meshStandardMaterial color="#1f252e" roughness={0.5} />
              </mesh>
              {/* Top headband comfort pad */}
              <mesh position={[0, 0.602, 0.00]}>
                <boxGeometry args={[0.20, 0.032, 0.056]} />
                <meshStandardMaterial color="#2c343f" roughness={0.75} />
              </mesh>
              {/* Dual padded earcups seated cleanly outside ears (x = ±0.368) */}
              {[-1, 1].map(side => (
                <group key={side} position={[side * 0.368, 0.22, 0.01]}>
                  {/* Inner soft cushion flush against outer ear */}
                  <mesh position={[-side * 0.024, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
                    <cylinderGeometry args={[0.082, 0.082, 0.028, 16]} />
                    <meshStandardMaterial color="#2b323c" roughness={0.85} />
                  </mesh>
                  {/* Outer acoustic shell */}
                  <mesh position={[side * 0.012, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
                    <cylinderGeometry args={[0.078, 0.084, 0.046, 16]} />
                    <meshStandardMaterial color="#1a2028" roughness={0.44} />
                  </mesh>
                  {/* Team colour earcup badge */}
                  <mesh position={[side * 0.038, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
                    <cylinderGeometry args={[0.052, 0.052, 0.014, 14]} />
                    <meshStandardMaterial color={palette.primary} roughness={0.36} />
                  </mesh>
                </group>
              ))}
              {/* 2-Segment Curved Boom Mic wrapping cleanly OUTSIDE the cheek to the mouth */}
              <CapsuleLimb a={[0.368, 0.18, 0.04]} b={[0.325, 0.13, 0.27]} rTop={0.011} rBot={0.013} color="#232a32" />
              <CapsuleLimb a={[0.325, 0.13, 0.27]} b={[0.095, 0.11, 0.335]} rTop={0.010} rBot={0.011} color="#232a32" />
              <mesh position={[0.085, 0.11, 0.342]} scale={[0.028, 0.022, 0.028]}>
                <sphereGeometry args={[1, 10, 8]} />
                <meshStandardMaterial color="#161a20" roughness={0.9} />
              </mesh>
            </group>
          )}
        </group>

        {/* Jointed Arms + Hands */}
        <CapsuleLimb a={[0.26, 0.24, 0]} b={[0.32, 0.02, 0.12]} rTop={0.072} rBot={0.082} color={topColor} />
        <CapsuleLimb a={[0.32, 0.02, 0.12]} b={rightHand} rTop={0.060} rBot={0.070} color={topColor} />
        <mesh position={rightHand} scale={[0.056, 0.056, 0.056]} castShadow>
          <sphereGeometry args={[1, 12, 10]} />
          <meshStandardMaterial color={skin} roughness={0.75} />
        </mesh>

        <CapsuleLimb a={[-0.26, 0.24, 0]} b={[-0.33, 0.04, 0.06]} rTop={0.072} rBot={0.082} color={topColor} />
        <CapsuleLimb a={[-0.33, 0.04, 0.06]} b={leftHand} rTop={0.060} rBot={0.070} color={topColor} />
        <mesh position={leftHand} scale={[0.056, 0.056, 0.056]} castShadow>
          <sphereGeometry args={[1, 12, 10]} />
          <meshStandardMaterial color={skin} roughness={0.75} />
        </mesh>

        {/* Role-Specific Handheld Prop */}
        {isNeighbour && (
          <group position={[rightHand[0], rightHand[1] + 0.03, rightHand[2] + 0.06]}>
            <mesh castShadow>
              <cylinderGeometry args={[0.056, 0.048, 0.12, 16]} />
              <meshStandardMaterial color="#f4efe5" roughness={0.5} />
            </mesh>
            <mesh position={[0, 0.055, 0]}>
              <cylinderGeometry args={[0.048, 0.048, 0.015, 14]} />
              <meshStandardMaterial color="#4a2e1d" roughness={0.3} />
            </mesh>
            <mesh position={[-0.055, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
              <torusGeometry args={[0.032, 0.010, 8, 16]} />
              <meshStandardMaterial color="#f4efe5" roughness={0.5} />
            </mesh>
          </group>
        )}

        {(isStrategist || isSteward) && (
          <group position={[rightHand[0] - 0.02, rightHand[1] + 0.05, rightHand[2] + 0.08]} rotation={[-0.55, -0.18, 0]}>
            <mesh castShadow>
              <boxGeometry args={[0.24, 0.30, 0.022]} />
              <meshStandardMaterial color={isSteward ? '#3a2c24' : '#1f262e'} roughness={0.55} />
            </mesh>
            <mesh position={[0, 0, 0.013]}>
              <boxGeometry args={[0.20, 0.25, 0.005]} />
              <meshStandardMaterial color={isSteward ? '#f4efe5' : '#2a4a5e'} emissive={isSteward ? '#000000' : '#1a4256'} emissiveIntensity={0.45} roughness={0.5} />
            </mesh>
          </group>
        )}

        {/* Neighbour Pop-up Yellow Umbrella */}
        {isNeighbour && umbrella > 0.05 && (
          <group position={[leftHand[0], leftHand[1], leftHand[2]]} scale={[umbrella, 1, umbrella]}>
            <CapsuleLimb a={[0, -0.05, 0]} b={[0, 1.08, 0]} rTop={0.016} rBot={0.018} color="#283038" />
            <mesh position={[0, 1.05, 0]} castShadow>
              <coneGeometry args={[0.88, 0.32, 16]} />
              <meshStandardMaterial color="#f2c14e" roughness={0.70} />
            </mesh>
          </group>
        )}
      </group>
    </group>
  );
}
