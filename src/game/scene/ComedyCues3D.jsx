import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { ComicCue3D, StrategyBoardV2 } from '../../borrowed/props/ComedyProps.jsx';
import { SILVERSTONE_PIT_LANE } from '../tracks/silverstonePitLane.js';
import { getTeamPalette } from '../../borrowed/vehicle/liveries2026.js';

const STRATEGY_LINES = ['A: BOX BOX', 'B: STAY OUT', 'C: CHECK DATA', 'G: PRAY'];

/**
 * Floating 3D comedy cue (! / ? / steam / radio waves) above player car
 * plus a cheeky "PLAN G ???" strategy whiteboard beside the player's pit-wall booth.
 */
export const ComedyCues3D = React.memo(function ComedyCues3D({
  stateRef,
  cueType = null,
  playerTeamId = 'ferrari',
}) {
  const cueGroupRef = useRef(null);
  const timeRef = useRef(0);
  const cueInstanceRef = useRef(null);

  const palette = useMemo(() => getTeamPalette(playerTeamId), [playerTeamId]);

  const boardPose = useMemo(() => {
    const box = SILVERSTONE_PIT_LANE.getTeamPitBox(playerTeamId);
    const wallPose = box?.pitWallPose ?? { x: 0, y: 0, z: 0, heading: 0 };
    const sinH = Math.sin(wallPose.heading);
    const cosH = Math.cos(wallPose.heading);
    // Offset +3.2m forward along the pit wall so zero overlap with the team command booth
    return {
      x: wallPose.x + sinH * 3.2,
      y: 0.0,
      z: wallPose.z + cosH * 3.2,
      rotationY: wallPose.heading + Math.PI * 0.65,
    };
  }, [playerTeamId]);

  useFrame(({ clock }, delta) => {
    timeRef.current += Math.min(Math.max(delta, 0), 0.1);
    const s = stateRef?.current;
    const g = cueGroupRef.current;
    if (g && s) {
      const rx = s.renderX ?? s.x ?? 0;
      const rz = s.renderZ ?? s.z ?? 0;
      const bob = Math.sin(clock.elapsedTime * 5.2) * 0.08;
      g.position.set(rx, (s.y ?? 0) + 2.05 + bob, rz);
      g.rotation.y = (s.renderHeading ?? s.heading ?? 0) + Math.sin(clock.elapsedTime * 3.4) * 0.12;
    }
    if (cueInstanceRef.current && cueType) {
      const pulse = 1.0 + Math.sin(clock.elapsedTime * 7.5) * 0.06;
      cueInstanceRef.current.scale.setScalar(pulse);
    }
  });

  return (
    <group name="comedy-cues-3d">
      {cueType && (
        <group ref={cueGroupRef} name="player-comic-cue">
          <group ref={cueInstanceRef}>
            <ComicCue3D
              type={cueType}
              time={timeRef.current}
              at={[0, 0, 0]}
              scale={1.15}
            />
          </group>
        </group>
      )}

      <group name="plan-g-strategy-board">
        <StrategyBoardV2
          heading="PLAN G ???"
          lines={STRATEGY_LINES}
          accent={palette.primary}
          at={[boardPose.x, boardPose.y, boardPose.z]}
          rotationY={boardPose.rotationY}
        />
      </group>
    </group>
  );
});

export default ComedyCues3D;
