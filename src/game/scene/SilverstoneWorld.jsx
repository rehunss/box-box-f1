import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { BackSide, Object3D } from 'three';
import { CORNERS } from '../../borrowed/circuit/path.js';
import { StartLightGantryV2 } from '../../borrowed/props/EducationProps.jsx';
import { FiaLightPanelV2 } from '../../borrowed/props/TrackPropsV2.jsx';
import { SILVERSTONE_TRACK } from '../tracks/silverstone.js';
import { FIXED_DT, resetCarToTrack, setCarCompound } from '../sim/arcadePhysics.js';
import { createSimEventBus } from '../sim/events.js';
import {
  START_GANTRY_DISTANCE,
  createRaceState,
  forceEnterPlayerPitStop,
  forceFinishPlayerRace,
  getMiniMapCars,
  getRaceClassification,
  interpolateRacePoses,
  resetTimeTrialLap,
  restartRace,
  selectNextPitCompound,
  skipToPodium,
  stepRace,
  togglePitLimiter,
  togglePitRequest,
  triggerPlayerPitAction,
} from '../sim/raceControl.js';
import {
  clearAllGhosts,
  commitGhostLap,
  createGhostRecorder,
  loadBestGhost,
  recordGhostSample,
  resetGhostRecorder,
  sampleGhostPoseAtTime,
} from '../sim/ghostRecorder.js';
import { stepTutorial } from '../sim/tutorial.js';
import {
  createCameraRigState,
  snapCameraRig,
  updateArcadeCamera,
} from './CameraRig.js';
import {
  createAdaptiveDprState,
  stepAdaptiveDpr,
} from './adaptiveDpr.js';
import {
  commitCompletedLap,
  createLapDeltaTracker,
  getLiveDeltaSeconds,
  recordLapSample,
  resetCurrentLapTrace,
} from '../sim/lapDelta.js';
import { Car2026Rig } from './Car2026Rig.jsx';
import { GhostCar3D } from './GhostCar3D.jsx';
import { DrivingFx } from './DrivingFx.jsx';
import { SilverstoneCircuitV2 } from './SilverstoneCircuitV2.jsx';
import { SpectatorCrowd } from './SpectatorCrowd.jsx';
import { SilverstonePitComplex } from './SilverstonePitComplex.jsx';
import { ComedyCues3D } from './ComedyCues3D.jsx';
import { RacingLine3D } from './RacingLine3D.jsx';

const SKY_VERTEX = `
  varying vec3 worldDirection;
  void main() {
    worldDirection = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SKY_FRAGMENT = `
  varying vec3 worldDirection;
  void main() {
    vec3 direction = normalize(worldDirection);
    float height = smoothstep(-0.015, 0.68, direction.y);
    vec3 sky = mix(vec3(0.75, 0.81, 0.84), vec3(0.22, 0.45, 0.68), height);
    float glow = pow(max(0.0, dot(direction, normalize(vec3(-0.68, 0.28, -0.32)))), 10.0);
    sky += vec3(0.18, 0.14, 0.07) * glow;
    gl_FragColor = vec4(sky, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const MAX_SUBSTEPS = 4;
const HUD_UPDATE_INTERVAL = 1 / 18; // ~18 Hz HUD telemetry updates
const IDLE_INPUT = Object.freeze({ throttle: 0, brake: 0, steer: 0, boost: false, manualAero: false });

const MARSHALL_PANEL_SPECS = [
  { name: 'panel-abbey', progress: 0.075, side: 1, extraOffset: 3.5 },
  { name: 'panel-copse', progress: 0.525, side: -1, extraOffset: 3.5 },
  { name: 'panel-stowe', progress: 0.865, side: 1, extraOffset: 3.5 },
];

function computeTracksidePose(progress, side, extraOffset = 3.0) {
  const sample = SILVERSTONE_TRACK.sampleTrack(progress);
  const edge = side >= 0 ? (sample.widthLeft ?? 7.5) : (sample.widthRight ?? 7.5);
  const lat = side * (edge + extraOffset);
  const x = sample.x + sample.forwardZ * lat;
  const z = sample.z - sample.forwardX * lat;
  const heading = sample.heading + Math.PI - side * 0.25;
  return { x, y: 0, z, heading };
}

function cloneTyres(tyres) {
  if (!tyres) return null;
  const c = tyres.corners;
  return {
    ...tyres,
    corners: c
      ? {
          fl: { ...c.fl },
          fr: { ...c.fr },
          rl: { ...c.rl },
          rr: { ...c.rr },
        }
      : undefined,
  };
}

function cloneSectors(sectors) {
  if (!Array.isArray(sectors) || sectors.length < 3) {
    return [
      { time: null, status: 'none' },
      { time: null, status: 'none' },
      { time: null, status: 'none' },
    ];
  }
  return sectors.slice(0, 3).map((sec) => ({
    time: sec?.time ?? null,
    status: sec?.status ?? 'none',
  }));
}

function clonePitState(ps) {
  if (!ps) return null;
  return {
    phase: ps.phase ?? 'none',
    pitRequested: Boolean(ps.pitRequested),
    nextCompound: ps.nextCompound ?? 'medium',
    limiterOn: Boolean(ps.limiterOn),
    pitStopsCompleted: ps.pitStopsCompleted ?? 0,
    lastStopTime: ps.lastStopTime ?? null,
    stopTimer: ps.stopTimer ?? 0,
    activeCornerIndex: ps.activeCornerIndex ?? -1,
    cornerResults: Array.isArray(ps.cornerResults) ? [...ps.cornerResults] : ['idle', 'idle', 'idle', 'idle'],
    cursor: ps.cursor ?? 0,
    fumbleSparks: ps.fumbleSparks ?? 0,
    releaseLight: ps.releaseLight ?? 'idle',
    waitingForBox: Boolean(ps.waitingForBox),
    releaseClearProgress: ps.releaseClearProgress ?? 0,
    unsafeReleaseHold: Boolean(ps.unsafeReleaseHold),
    unplannedEntry: Boolean(ps.unplannedEntry),
    lateBoxCalled: Boolean(ps.lateBoxCalled),
    canLateBox: Boolean(ps.canLateBox),
    unplannedScrambleTimer: ps.unplannedScrambleTimer ?? 0,
    unplannedScrambleDuration: ps.unplannedScrambleDuration ?? 0,
    repairingWing: Boolean(ps.repairingWing),
    repairingBodywork: Boolean(ps.repairingBodywork),
  };
}

function cloneDamage(dmg) {
  if (!dmg) return null;
  return {
    frontWing: dmg.frontWing ?? 0,
    rearWing: dmg.rearWing ?? 0,
    sidepods: dmg.sidepods ?? 0,
    floor: dmg.floor ?? 0,
    body: dmg.body ?? 0,
    detached: dmg.detached ? { ...dmg.detached } : { frontWing: false, rearWing: false, sidepodLeft: false, sidepodRight: false },
    suspension: dmg.suspension ? { ...dmg.suspension } : { fl: 0, fr: 0, rl: 0, rr: 0 },
    punctures: dmg.punctures ? { ...dmg.punctures } : { fl: false, fr: false, rl: false, rr: false },
    totalDamage: dmg.totalDamage ?? 0,
  };
}

function buildHudSnapshot(race, drainedEvents = [], lastInput = null, extra = null) {
  const playerEntry = race.cars[race.playerIndex] ?? race.cars[0];
  const s = playerEntry.state;
  const standings = getRaceClassification(race);
  const playerRow = standings.find((row) => row.isPlayer) ?? standings[0];

  return {
    speedKmh: Math.round(Math.abs(s.speed ?? 0) * 3.6),
    speed: s.speed ?? 0,
    gear: s.gear ?? 1,
    rpm: s.rpm ?? 0.18,
    activeAero: s.activeAero ?? 0,
    ers: s.ers ?? 1,
    surface: s.surface ?? 'asphalt',
    wallScraping: Boolean(s.wallScraping),
    cornerName: s.cornerName ?? 'Hamilton Straight',
    cornerNumber: s.cornerNumber ?? null,
    straightName: s.straightName ?? null,
    lap: Math.max(1, s.lap ?? 1),
    lapTime: s.lapTime ?? 0,
    bestLapTime: s.bestLapTime ?? null,
    lastLapTime: s.lastLapTime ?? null,
    progress: s.progress ?? 0,
    compound: s.compound ?? 'soft',
    tyres: cloneTyres(s.tyres),
    trackLimits: s.trackLimits ? { ...s.trackLimits } : null,
    aeroAuto: Boolean(s.aeroAuto),
    inAeroZone: Boolean(s.inAeroZone),
    ersMode: s.ersMode ?? 'idle',
    slipAngle: s.slipAngle ?? 0,
    brakeHeat: s.brakeHeat ?? 0,
    events: drainedEvents,
    // Step 3 Race Control fields
    standings,
    racePhase: race.phase,
    lightsOn: race.lightsOn ?? 0,
    lightsOutFlash: (race.lightsOutFlashTimer ?? 0) > 0,
    totalLaps: race.totalLaps ?? 5,
    playerPosition: playerRow?.position ?? race.lastPlayerPosition ?? 1,
    gridPosition: playerEntry.gridPosition ?? 1,
    gapToLeader: playerRow?.gapToLeader ?? 0,
    gapAhead: playerRow?.gapAhead ?? null,
    gapBehind: playerRow?.gapBehind ?? null,
    fastestLap: race.fastestLap ? { ...race.fastestLap } : null,
    raceTime: race.raceTime ?? 0,
    flagSignal: race.flagSignal ?? 'GREEN',
    // Step 4 fields
    sectors: cloneSectors(playerEntry.sectors),
    miniMapCars: (() => {
      const cars = getMiniMapCars(race);
      const gp = extra?.ghostPose;
      if (extra?.includeGhostDot && gp?.visible && Number.isFinite(gp.x) && Number.isFinite(gp.z)) {
        cars.push({
          id: 'pb-ghost',
          x: gp.x,
          z: gp.z,
          heading: gp.heading ?? 0,
          isGhost: true,
          isPlayer: false,
          teamId: 'mercedes',
        });
      }
      return cars;
    })(),
    difficulty: race.difficulty ?? 'pro',
    // Step 5 fields
    totalCars: race.cars.length,
    pitState: clonePitState(playerEntry.pitState),
    pitStopsCompleted: playerEntry.pitState?.pitStopsCompleted ?? 0,
    // Step 7 fields
    mandatoryPitCompleted: Boolean(playerRow?.mandatoryPitCompleted ?? ((playerEntry.pitState?.pitStopsCompleted ?? 0) >= 1)),
    missedMandatoryPit: Boolean(playerRow?.missedMandatoryPit ?? playerEntry.missedMandatoryPit),
    playerStats: race.playerStats ? { ...race.playerStats } : null,
    // Step 9 fields
    finishedCount: race.finishedCount ?? 0,
    finishingTimer: race.finishingTimer ?? 0,
    classificationLocked: Boolean(race.classificationLocked),
    aeroState: s.aeroState ?? 'clean',
    slipstream: s.slipstream ?? 0,
    dirtyAir: s.dirtyAir ?? 0,
    physicsMode: s.physicsMode ?? race.physicsMode ?? 'arcade',
    damage: cloneDamage(s.damage),
    wheelspin: s.wheelspin ?? 0,
    brakeLockup: s.brakeLockup ?? 0,
    // Step 10 fields
    activeDevice: lastInput?.activeDevice ?? 'keyboard',
    glyphFamily: lastInput?.glyphFamily ?? 'xbox',
    lookBack: Boolean(lastInput?.lookBack),
    // Step 20 fields
    liveDeltaSec: extra?.liveDeltaSec ?? null,
    perf: extra?.perf ?? null,
    // Step 25 Time Trial fields
    currentLapValid: s.currentLapValid !== false && !s.trackLimits?.lapInvalid,
    ghostLapTime: extra?.ghostLapTime ?? null,
    ghostVisible: Boolean(extra?.ghostVisible),
  };
}

function buildHandlingOptions(settings) {
  if (!settings) return undefined;
  return {
    steerSensitivity: settings.steerSensitivity ?? 1.0,
    steerLinearity: settings.steerLinearity ?? 1.35,
    speedSteerDamping: settings.speedSteerDamping ?? 1.0,
    counterSteerAssist: settings.counterSteerAssist ?? 0.55,
  };
}

function applyRemoteEdgeActions(race, remoteEdgesById, eventBus) {
  if (!remoteEdgesById || !race?.cars) return;
  for (const carEntry of race.cars) {
    const edge = remoteEdgesById[carEntry.id];
    if (!edge) continue;
    if (edge.pitRequest && carEntry.pitState) {
      carEntry.pitState.pitRequested = !carEntry.pitState.pitRequested;
    }
    if (edge.pitLimiter && carEntry.pitState) {
      carEntry.pitState.limiterOn = !carEntry.pitState.limiterOn;
    }
    if (edge.nextCompound && carEntry.pitState) {
      carEntry.pitState.nextCompound = edge.nextCompound;
    }
    if (edge.pitAction && carEntry.pitState?.phase === 'servicing') {
      // Advance remote human servicing wheel cleanly when eventBus allows
      const prevIdx = race.playerIndex;
      const idx = race.cars.indexOf(carEntry);
      if (idx >= 0) {
        race.playerIndex = idx;
        triggerPlayerPitAction(race, eventBus);
        race.playerIndex = prevIdx;
      }
    }
  }
}

const SilverstoneSimulation = React.memo(function SilverstoneSimulation({
  teamId,
  driverSlot,
  startingCompound,
  nextPitCompound,
  aeroAuto,
  difficulty,
  playerGridPosition,
  totalLaps = 5,
  graphicsDetail,
  physicsMode,
  skipToPodiumCounter,
  settings,
  mode,
  ghostEnabled = true,
  onGhostStatusChange,
  mpSession,
  tutorialRef,
  onTutorialUpdate,
  humanSlots,
  fillWithAi,
  paused,
  cameraMode,
  activeComicCue,
  resetCounter,
  restartCounter,
  pitRequestCounter,
  pitLimiterCounter,
  pitActionCounter,
  inputRef,
  mouseLookRef,
  onHudUpdate,
  onPassByWhoosh,
}) {
  const { camera, scene, gl } = useThree();
  const keyLightRef = useRef(null);
  const lightTarget = useMemo(() => new Object3D(), []);
  const eventBusRef = useRef(null);
  if (!eventBusRef.current) {
    eventBusRef.current = createSimEventBus();
  }

  const resolvedPhysicsMode = physicsMode ?? settings?.physicsMode ?? 'arcade';
  const raceRef = useRef(null);
  if (!raceRef.current) {
    const isTutorial = mode === 'tutorial';
    const isTimeTrial = mode === 'time_trial';
    const resolvedHumanSlots = isTutorial
      ? [{
          id: `player-${teamId}-${driverSlot}`,
          peerId: 'local',
          name: 'Driver',
          teamId,
          driverSlot,
          compound: startingCompound,
          gridPosition: 1,
        }]
      : humanSlots;
    const race = createRaceState({
      track: SILVERSTONE_TRACK,
      playerTeamId: teamId,
      playerDriverSlot: driverSlot,
      playerCompound: startingCompound,
      playerGridPosition: isTutorial || isTimeTrial ? 1 : playerGridPosition,
      difficulty,
      physicsMode: resolvedPhysicsMode,
      aeroAuto,
      mode: isTimeTrial ? 'time_trial' : undefined,
      totalLaps: isTutorial ? 99 : Math.max(1, Math.min(52, Math.round(Number(totalLaps) || 5))),
      humanSlots: resolvedHumanSlots,
      fillWithAi: isTutorial || isTimeTrial ? false : fillWithAi,
    });
    if (isTutorial) {
      // Launch immediately in tutorial mode so player can accelerate right away
      race.phase = 'racing';
      race.lightsOn = 0;
      race.lightsOutFlashTimer = 0;
    }
    if (nextPitCompound && typeof selectNextPitCompound === 'function') {
      selectNextPitCompound(race, nextPitCompound);
    }
    if (mode === 'mp_client' && mpSession?.getLocalCarId) {
      const localId = mpSession.getLocalCarId();
      const localIdx = race.cars.findIndex((c) => c.id === localId);
      if (localIdx >= 0) {
        race.cars.forEach((c, idx) => { c.isPlayer = idx === localIdx; });
        race.playerIndex = localIdx;
      }
    }
    raceRef.current = race;
  }

  const playerStateRef = useRef(raceRef.current.cars[raceRef.current.playerIndex].state);
  const playerPitStateRef = useRef(raceRef.current.cars[raceRef.current.playerIndex].pitState ?? null);
  const teamPitStatesRef = useRef({});
  const cameraRigRef = useRef(null);
  if (!cameraRigRef.current) {
    cameraRigRef.current = createCameraRigState();
  }

  const [lightsOn, setLightsOn] = useState(raceRef.current.lightsOn ?? 0);
  const [flagSignal, setFlagSignal] = useState(raceRef.current.flagSignal ?? 'GREEN');
  const [pitRequested, setPitRequested] = useState(
    Boolean(raceRef.current.cars[raceRef.current.playerIndex]?.pitState?.pitRequested),
  );
  const [gridRevision, setGridRevision] = useState(0);

  const lastLightsRef = useRef(raceRef.current.lightsOn ?? 0);
  const lastFlagRef = useRef(raceRef.current.flagSignal ?? 'GREEN');
  const lastPitReqFlagRef = useRef(Boolean(raceRef.current.cars[raceRef.current.playerIndex]?.pitState?.pitRequested));
  const accumulatorRef = useRef(0);
  const hudTimerRef = useRef(0);
  const lastResetRef = useRef(resetCounter);
  const lastRestartRef = useRef(restartCounter);
  const lastNextCompoundRef = useRef(nextPitCompound);
  const lastAeroAutoRef = useRef(aeroAuto);
  const lastTeamRef = useRef(teamId);
  const lastPitRequestCounterRef = useRef(pitRequestCounter);
  const lastPitLimiterCounterRef = useRef(pitLimiterCounter);
  const lastPitActionCounterRef = useRef(pitActionCounter);
  const lastSkipToPodiumCounterRef = useRef(skipToPodiumCounter);
  const clientEdgeQueueRef = useRef({});
  const tutorialPitTriggeredRef = useRef(false);
  const cameraCyclesRef = useRef(0);
  const lastCamModeRef = useRef(cameraMode);
  const radioTriggersRef = useRef(0);
  const lastComicCueRef = useRef(activeComicCue);
  const onHudUpdateRef = useRef(onHudUpdate);
  onHudUpdateRef.current = onHudUpdate;
  const onPassByWhooshRef = useRef(onPassByWhoosh);
  onPassByWhooshRef.current = onPassByWhoosh;
  const onTutorialUpdateRef = useRef(onTutorialUpdate);
  onTutorialUpdateRef.current = onTutorialUpdate;
  const onGhostStatusChangeRef = useRef(onGhostStatusChange);
  onGhostStatusChangeRef.current = onGhostStatusChange;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const qaLookRef = useRef(null);
  const lastInputSnapshotRef = useRef(IDLE_INPUT);

  const initialMaxDpr = settings?.resolutionScale
    ? settings.resolutionScale
    : (typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 1.5) : 1);
  const adaptiveDprRef = useRef(null);
  if (!adaptiveDprRef.current) {
    adaptiveDprRef.current = createAdaptiveDprState({ maxDpr: initialMaxDpr, minDpr: 0.75 });
  }
  const perfRef = useRef({ fps: 60, emaMs: 16.7, dpr: initialMaxDpr });
  const lapDeltaRef = useRef(null);
  if (!lapDeltaRef.current) {
    lapDeltaRef.current = createLapDeltaTracker({
      trackId: 'silverstone',
      physicsMode: resolvedPhysicsMode,
    });
  }
  const bestGhostRef = useRef(undefined);
  if (bestGhostRef.current === undefined) {
    bestGhostRef.current = mode === 'time_trial'
      ? loadBestGhost('silverstone', resolvedPhysicsMode)
      : null;
  }
  const ghostRecorderRef = useRef(null);
  if (!ghostRecorderRef.current) {
    ghostRecorderRef.current = createGhostRecorder();
  }
  const ghostPoseRef = useRef({
    visible: false,
    x: 0,
    y: 0,
    z: 0,
    heading: 0,
    speed: 0,
    steerAngle: 0,
    activeAero: 0,
  });
  const pendingEventsRef = useRef([]);
  const hitstopTimerRef = useRef(0);
  const lastHitstopImpactSeqRef = useRef(0);
  const passByCooldownRef = useRef(0);
  const reducedMotionRef = useRef(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    reducedMotionRef.current = Boolean(mq.matches);
    const onChange = (e) => { reducedMotionRef.current = Boolean(e.matches); };
    if (mq.addEventListener) mq.addEventListener('change', onChange);
    else if (mq.addListener) mq.addListener(onChange);
    return () => {
      if (mq.removeEventListener) mq.removeEventListener('change', onChange);
      else if (mq.removeListener) mq.removeListener(onChange);
    };
  }, []);

  useEffect(() => {
    try {
      gl.compile(scene, camera);
    } catch {
      // Safe shader warmup failure ignored
    }
  }, [gl, scene, camera]);

  const effectiveDetail = settings?.graphicsDetail ?? graphicsDetail ?? 'preview';
  const effectiveSpectators = settings?.spectators ?? 'full';
  const effectiveBaseFov = settings?.cameraFov ?? 48;

  const gantryPose = useMemo(() => {
    const progress = START_GANTRY_DISTANCE / SILVERSTONE_TRACK.length;
    return SILVERSTONE_TRACK.getStartPose(progress, 0);
  }, []);

  const panelPoses = useMemo(
    () => MARSHALL_PANEL_SPECS.map((spec) => ({
      ...spec,
      pose: computeTracksidePose(spec.progress, spec.side, spec.extraOffset),
    })),
    [],
  );

  const syncLightToCar = (s) => {
    const rx = s.renderX ?? s.x;
    const rz = s.renderZ ?? s.z;
    const ry = s.y ?? 0;
    if (keyLightRef.current) {
      keyLightRef.current.position.set(rx - 16, ry + 22, rz - 8);
    }
    lightTarget.position.set(rx, ry, rz);
    lightTarget.updateMatrixWorld();
  };

  useEffect(() => {
    if (cameraMode !== lastCamModeRef.current) {
      lastCamModeRef.current = cameraMode;
      cameraCyclesRef.current += 1;
    }
  }, [cameraMode]);

  useEffect(() => {
    if (activeComicCue && activeComicCue !== lastComicCueRef.current) {
      radioTriggersRef.current += 1;
    }
    lastComicCueRef.current = activeComicCue;
  }, [activeComicCue]);

  // Expose deterministic QA test helpers (cleaned up on unmount)
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    window.__SILVERSTONE_QA__ = {
      triggerTestPitStop: () => {
        const race = raceRef.current;
        if (!race || typeof forceEnterPlayerPitStop !== 'function') return null;
        forceEnterPlayerPitStop(race, eventBusRef.current);
        interpolateRacePoses(race, 1);
        const player = race.cars[race.playerIndex];
        playerStateRef.current = player.state;
        playerPitStateRef.current = player.pitState ?? null;
        onHudUpdateRef.current?.(buildHudSnapshot(race, eventBusRef.current.drain()));
        return true;
      },
      triggerPitAction: () => {
        const race = raceRef.current;
        if (!race || typeof triggerPlayerPitAction !== 'function') return null;
        const result = triggerPlayerPitAction(race, eventBusRef.current);
        onHudUpdateRef.current?.(buildHudSnapshot(race, eventBusRef.current.drain()));
        return result;
      },
      getRaceSummary: () => {
        const race = raceRef.current;
        const player = race?.cars?.[race.playerIndex];
        return {
          cars: race?.cars?.length ?? 0,
          racePhase: race?.phase ?? null,
          pitPhase: player?.pitState?.phase ?? 'none',
          pitStopsCompleted: player?.pitState?.pitStopsCompleted ?? 0,
          fittedCompound: player?.state?.compound ?? null,
          nextPitCompound: player?.pitState?.nextCompound ?? null,
          avgTyreLife: player?.state?.tyres?.avgLife ?? null,
          playerTeamId: player?.teamId ?? null,
          playerNumber: player?.number ?? null,
          tCamColor: player?.tCamColor ?? null,
          cornerNumber: player?.state?.cornerNumber ?? null,
          cornerName: player?.state?.cornerName ?? null,
          straightName: player?.state?.straightName ?? null,
        };
      },
      getHaloPillarScale: () => {
        const playerRoot = scene.getObjectByName('player-car-2026');
        const pillar = playerRoot?.getObjectByName('halo-front-pillar');
        if (!pillar) return null;
        return { x: pillar.scale.x, y: pillar.scale.y, z: pillar.scale.z };
      },
      forceFinishRace: () => {
        const race = raceRef.current;
        if (!race || typeof forceFinishPlayerRace !== 'function') return null;
        forceFinishPlayerRace(race, eventBusRef.current);
        onHudUpdateRef.current?.(buildHudSnapshot(race, eventBusRef.current.drain()));
        return true;
      },
      triggerCheckeredFlagFinish: () => {
        const race = raceRef.current;
        if (!race) return null;
        const player = race.cars[race.playerIndex];
        race.phase = 'racing';
        race.lightsOn = 0;
        race.lightsOutFlashTimer = 0;
        race.classificationLocked = false;
        race.finishingTimer = 0;
        race.cars.forEach((c, idx) => {
          c.finished = false;
          c.finishTime = null;
          if (c.pitState) c.pitState.phase = 'none';
          c.state.inPit = false;
          c.state.pitPhase = 'none';
          c.state.lap = race.totalLaps;
          if (idx === race.playerIndex) {
            c.state.progress = 0.999;
            c.state.speed = 65;
            c.state.trackLimits.penaltySeconds = 30;
            c.missedMandatoryPit = true;
          } else if (idx < 3) {
            c.state.progress = 0.955 - idx * 0.015;
            c.state.speed = 65;
          } else {
            c.state.progress = 0.92;
            c.finished = true;
            c.finishTime = race.raceTime + 2 + idx * 0.4;
          }
          const lat = idx === race.playerIndex ? 0 : (idx % 2 === 0 ? -3.0 : 3.0);
          const pose = SILVERSTONE_TRACK.getStartPose(c.state.progress, lat);
          const proj = SILVERSTONE_TRACK.projectPoint(pose.x, pose.z, -1);
          c.state.x = pose.x;
          c.state.z = pose.z;
          c.state.heading = pose.heading;
          c.state.prevX = pose.x;
          c.state.prevZ = pose.z;
          c.state.prevHeading = pose.heading;
          c.state.renderX = pose.x;
          c.state.renderZ = pose.z;
          c.state.renderHeading = pose.heading;
          c.state.vx = Math.sin(pose.heading) * 65;
          c.state.vz = Math.cos(pose.heading) * 65;
          c.state.trackIndex = proj.index;
          c.state.lateralOffset = proj.lateralOffset;
          c.totalProgress = (c.state.lap - 1) + c.state.progress;
        });
        for (let step = 0; step < 6; step += 1) {
          stepRace(race, IDLE_INPUT, FIXED_DT, SILVERSTONE_TRACK, eventBusRef.current);
        }
        interpolateRacePoses(race, 1);
        playerStateRef.current = player.state;
        playerPitStateRef.current = player.pitState ?? null;
        snapCameraRig(cameraRigRef.current);
        syncLightToCar(player.state);
        updateArcadeCamera(camera, cameraMode, player.state, 0, cameraRigRef.current, settingsRef.current?.cameraFov ?? 48);
        onHudUpdateRef.current?.(buildHudSnapshot(race, eventBusRef.current.drain()));
        return { phase: race.phase, finishedCount: race.finishedCount, playerLap: player.state.lap, playerProgress: player.state.progress };
      },
      triggerPitWallDemo: () => {
        const race = raceRef.current;
        const player = race?.cars?.[race.playerIndex];
        if (!race || !player) return null;
        race.phase = 'racing';
        race.lightsOn = 0;
        race.lightsOutFlashTimer = 0;
        if (player.pitState) player.pitState.phase = 'none';
        player.state.inPit = false;
        player.state.pitPhase = 'none';
        const pose = SILVERSTONE_TRACK.getStartPose(0.025, -7.8);
        const heading = pose.heading - 0.30;
        const proj = SILVERSTONE_TRACK.projectPoint(pose.x, pose.z, -1);
        const s = player.state;
        s.x = pose.x;
        s.z = pose.z;
        s.heading = heading;
        s.prevX = pose.x;
        s.prevZ = pose.z;
        s.prevHeading = heading;
        s.renderX = pose.x;
        s.renderZ = pose.z;
        s.renderHeading = heading;
        s.speed = 42;
        s.vx = Math.sin(heading) * 42;
        s.vz = Math.cos(heading) * 42;
        s.progress = proj.progress;
        s.trackIndex = proj.index;
        s.lateralOffset = proj.lateralOffset;
        const rightInput = { throttle: 1, brake: 0, steer: -0.45, boost: false, manualAero: false };
        for (let step = 0; step < 18; step += 1) {
          stepRace(race, rightInput, FIXED_DT, SILVERSTONE_TRACK, eventBusRef.current);
        }
        interpolateRacePoses(race, 1);
        playerStateRef.current = s;
        snapCameraRig(cameraRigRef.current);
        syncLightToCar(s);
        updateArcadeCamera(camera, cameraMode, s, 0, cameraRigRef.current, settingsRef.current?.cameraFov ?? 48);
        onHudUpdateRef.current?.(buildHudSnapshot(race, eventBusRef.current.drain()));
        return {
          progress: s.progress,
          lateralOffset: s.lateralOffset,
          wallScraping: s.wallScraping,
          speedKmh: Math.round(Math.abs(s.speed) * 3.6),
        };
      },
      setCameraLook: ({ lookBack = false, mouseYaw = 0, mousePitch = 0, mouseActive = false } = {}) => {
        if (!lookBack && !mouseActive && mouseYaw === 0 && mousePitch === 0) {
          qaLookRef.current = null;
        } else {
          qaLookRef.current = {
            lookBack: Boolean(lookBack),
            mouseYaw: Number(mouseYaw) || 0,
            mousePitch: Number(mousePitch) || 0,
            mouseActive: Boolean(mouseActive),
            lookX: 0,
            lookY: 0,
          };
        }
        const race = raceRef.current;
        const playerState = race?.cars?.[race.playerIndex]?.state;
        if (playerState) {
          updateArcadeCamera(
            camera,
            cameraMode,
            playerState,
            0.016,
            cameraRigRef.current,
            settingsRef.current?.cameraFov ?? 48,
            qaLookRef.current ?? { lookX: 0, lookY: 0, lookBack: false, mouseYaw: 0, mousePitch: 0, mouseActive: false },
          );
          onHudUpdateRef.current?.(buildHudSnapshot(race, [], {
            ...lastInputSnapshotRef.current,
            lookBack: Boolean(lookBack),
          }));
        }
        return qaLookRef.current ?? { lookBack: false, mouseYaw: 0, mousePitch: 0, mouseActive: false };
      },
      applyTestDamage: () => {
        const race = raceRef.current;
        const player = race?.cars?.[race.playerIndex];
        if (!player?.state?.damage) return null;
        const d = player.state.damage;
        d.frontWing = 68;
        d.rearWing = 42;
        d.sidepods = 55;
        d.floor = 35;
        d.punctures.fl = true;
        d.totalDamage = 58;
        player.state.physicsMode = 'realistic';
        onHudUpdateRef.current?.(buildHudSnapshot(race, []));
        return cloneDamage(d);
      },
      teleportToCorner: (cornerNumber) => {
        const race = raceRef.current;
        const player = race?.cars?.[race.playerIndex];
        const idx = Math.max(0, Math.min(CORNERS.length - 1, Math.round(cornerNumber) - 1));
        const corner = CORNERS[idx];
        if (!player || !corner) return null;
        const s = player.state;
        const pose = SILVERSTONE_TRACK.getStartPose(corner.progress, 0);
        const proj = SILVERSTONE_TRACK.projectPoint(pose.x, pose.z, -1);
        s.x = pose.x;
        s.z = pose.z;
        s.heading = pose.heading;
        s.prevX = pose.x;
        s.prevZ = pose.z;
        s.prevHeading = pose.heading;
        s.renderX = pose.x;
        s.renderZ = pose.z;
        s.renderHeading = pose.heading;
        s.speed = 38;
        s.vx = Math.sin(pose.heading) * 38;
        s.vz = Math.cos(pose.heading) * 38;
        s.progress = proj.progress;
        s.trackIndex = proj.index;
        s.cornerName = proj.cornerName;
        s.cornerNumber = proj.cornerNumber ?? (idx + 1);
        s.straightName = proj.straightName ?? null;
        if (player.pitState) player.pitState.phase = 'none';
        snapCameraRig(cameraRigRef.current);
        syncLightToCar(s);
        updateArcadeCamera(camera, cameraMode, s, 0, cameraRigRef.current, settingsRef.current?.cameraFov ?? 48);
        onHudUpdateRef.current?.(buildHudSnapshot(race, []));
        return {
          cornerNumber: s.cornerNumber,
          cornerName: s.cornerName,
          x: s.x,
          z: s.z,
        };
      },
      getGrassNormalsSummary: () => {
        const mesh = scene.getObjectByName('Grass verge');
        const normalAttr = mesh?.geometry?.attributes?.normal;
        if (!normalAttr) return null;
        let minNormalY = Infinity;
        let maxNormalY = -Infinity;
        let flippedCount = 0;
        for (let i = 0; i < normalAttr.count; i += 1) {
          const ny = normalAttr.getY(i);
          if (ny < minNormalY) minNormalY = ny;
          if (ny > maxNormalY) maxNormalY = ny;
          if (ny < 0.99) flippedCount += 1;
        }
        return {
          totalVertices: normalAttr.count,
          minNormalY,
          maxNormalY,
          flippedCount,
        };
      },
      seedDemoGhost: () => {
        const race = raceRef.current;
        const player = race?.cars?.[race.playerIndex];
        if (!race || !player) return null;
        const s = player.state;
        const activePhysics = s.physicsMode ?? race.physicsMode ?? resolvedPhysicsMode;

        // Build a valid 1-lap PB ghost using the exact public ghostRecorder API
        clearAllGhosts();
        const rec = createGhostRecorder();
        const demoLapTime = 68.4;
        const dtStep = 0.1;
        const stepsCount = Math.round(demoLapTime / dtStep);
        for (let i = 0; i <= stepsCount; i += 1) {
          const t = Number((i * dtStep).toFixed(3));
          const frac = i / stepsCount;
          const prog = (0.0045 + frac * 0.9955) % 1;
          const pose = SILVERSTONE_TRACK.getStartPose(prog, 2.2);
          recordGhostSample(
            rec,
            {
              x: pose.x,
              y: pose.y ?? 0,
              z: pose.z,
              heading: pose.heading,
              speed: 68,
              steerAngle: 0,
              activeAero: 0.85,
            },
            t,
          );
        }
        const commitRes = commitGhostLap(rec, {
          lapTime: demoLapTime,
          isValid: true,
          trackId: 'silverstone',
          physicsMode: activePhysics,
          teamId: 'mercedes',
          compound: 'soft',
          driverName: 'PB GHOST',
        });
        if (commitRes?.ghost) {
          bestGhostRef.current = commitRes.ghost;
          onGhostStatusChangeRef.current?.({
            hasGhost: true,
            lapTime: commitRes.ghost.lapTime ?? demoLapTime,
          });
        }

        // Place player on Hamilton Straight on lap 1 at lapTime = 0.6s right behind/beside ghost
        const playerPose = SILVERSTONE_TRACK.getStartPose(0.0108, -0.4);
        const proj = SILVERSTONE_TRACK.projectPoint(playerPose.x, playerPose.z, -1);
        race.phase = 'racing';
        race.lightsOn = 0;
        race.lightsOutFlashTimer = 0;
        s.lap = 1;
        s.lapTime = 0.6;
        s.currentLapValid = true;
        if (s.trackLimits) s.trackLimits.lapInvalid = false;
        s.x = playerPose.x;
        s.z = playerPose.z;
        s.heading = playerPose.heading;
        s.prevX = playerPose.x;
        s.prevZ = playerPose.z;
        s.prevHeading = playerPose.heading;
        s.renderX = playerPose.x;
        s.renderZ = playerPose.z;
        s.renderHeading = playerPose.heading;
        s.speed = 64;
        s.vx = Math.sin(playerPose.heading) * 64;
        s.vz = Math.cos(playerPose.heading) * 64;
        s.progress = proj.progress;
        s.trackIndex = proj.index;
        s.lateralOffset = proj.lateralOffset;

        const ok = sampleGhostPoseAtTime(bestGhostRef.current, s.lapTime, ghostPoseRef.current);
        if (!ok && ghostPoseRef.current) {
          ghostPoseRef.current.visible = false;
        }

        snapCameraRig(cameraRigRef.current);
        syncLightToCar(s);
        updateArcadeCamera(camera, cameraMode, s, 0, cameraRigRef.current, settingsRef.current?.cameraFov ?? 48);
        onHudUpdateRef.current?.(buildHudSnapshot(race, [], lastInputSnapshotRef.current, {
          includeGhostDot: mode === 'time_trial' && ghostEnabled,
          ghostPose: ghostPoseRef.current,
          ghostLapTime: bestGhostRef.current?.lapTime ?? null,
          ghostVisible: Boolean(ghostPoseRef.current?.visible),
        }));
        return {
          ghostLapTime: bestGhostRef.current?.lapTime ?? null,
          ghostPose: { ...ghostPoseRef.current },
          playerLap: s.lap,
          playerLapTime: s.lapTime,
        };
      },
    };
    return () => {
      delete window.__SILVERSTONE_QA__;
    };
  }, [scene, camera, cameraMode, mode, ghostEnabled, resolvedPhysicsMode]);

  useEffect(() => {
    if (teamId === lastTeamRef.current) return;
    lastTeamRef.current = teamId;
    const race = raceRef.current;
    const player = race.cars[race.playerIndex];
    if (player) {
      player.teamId = teamId;
      player.state.team = teamId;
    }
    onHudUpdateRef.current?.(buildHudSnapshot(race, []));
  }, [teamId]);

  useEffect(() => {
    if (nextPitCompound === lastNextCompoundRef.current) return;
    lastNextCompoundRef.current = nextPitCompound;
    const race = raceRef.current;
    if (mode === 'mp_client') {
      clientEdgeQueueRef.current.nextCompound = nextPitCompound;
    } else if (typeof selectNextPitCompound === 'function') {
      selectNextPitCompound(race, nextPitCompound);
    }
    onHudUpdateRef.current?.(buildHudSnapshot(race, []));
  }, [nextPitCompound, mode]);

  useEffect(() => {
    if (aeroAuto === lastAeroAutoRef.current) return;
    lastAeroAutoRef.current = aeroAuto;
    const race = raceRef.current;
    const player = race.cars[race.playerIndex];
    if (player) {
      player.state.aeroAuto = Boolean(aeroAuto);
    }
    onHudUpdateRef.current?.(buildHudSnapshot(race, []));
  }, [aeroAuto]);

  useEffect(() => {
    if (pitRequestCounter === lastPitRequestCounterRef.current) return;
    lastPitRequestCounterRef.current = pitRequestCounter;
    const race = raceRef.current;
    if (mode === 'mp_client') {
      clientEdgeQueueRef.current.pitRequest = true;
    } else if (typeof togglePitRequest === 'function') {
      togglePitRequest(race, eventBusRef.current);
    }
    const req = Boolean(race.cars[race.playerIndex]?.pitState?.pitRequested);
    lastPitReqFlagRef.current = req;
    setPitRequested(req);
    onHudUpdateRef.current?.(buildHudSnapshot(race, eventBusRef.current.drain()));
  }, [pitRequestCounter, mode]);

  useEffect(() => {
    if (pitLimiterCounter === lastPitLimiterCounterRef.current) return;
    lastPitLimiterCounterRef.current = pitLimiterCounter;
    const race = raceRef.current;
    if (mode === 'mp_client') {
      clientEdgeQueueRef.current.pitLimiter = true;
    } else if (typeof togglePitLimiter === 'function') {
      togglePitLimiter(race);
    }
    onHudUpdateRef.current?.(buildHudSnapshot(race, []));
  }, [pitLimiterCounter, mode]);

  useEffect(() => {
    if (pitActionCounter === lastPitActionCounterRef.current) return;
    lastPitActionCounterRef.current = pitActionCounter;
    const race = raceRef.current;
    if (mode === 'mp_client') {
      clientEdgeQueueRef.current.pitAction = true;
    } else if (typeof triggerPlayerPitAction === 'function') {
      triggerPlayerPitAction(race, eventBusRef.current);
    }
    onHudUpdateRef.current?.(buildHudSnapshot(race, eventBusRef.current.drain()));
  }, [pitActionCounter, mode]);

  useEffect(() => {
    if (resetCounter === lastResetRef.current) return;
    lastResetRef.current = resetCounter;
    const race = raceRef.current;
    const player = race.cars[race.playerIndex];
    if (mode === 'time_trial') {
      resetTimeTrialLap(race, SILVERSTONE_TRACK);
      resetGhostRecorder(ghostRecorderRef.current);
      resetCurrentLapTrace(lapDeltaRef.current);
      if (ghostPoseRef.current) ghostPoseRef.current.visible = false;
    } else {
      resetCarToTrack(player.state, SILVERSTONE_TRACK);
    }
    interpolateRacePoses(race, 1);
    accumulatorRef.current = 0;
    snapCameraRig(cameraRigRef.current);
    syncLightToCar(player.state);
    updateArcadeCamera(camera, cameraMode, player.state, 0, cameraRigRef.current, effectiveBaseFov);
    onHudUpdateRef.current?.(buildHudSnapshot(race, [], lastInputSnapshotRef.current, {
      includeGhostDot: mode === 'time_trial' && ghostEnabled,
      ghostPose: ghostPoseRef.current,
      ghostLapTime: bestGhostRef.current?.lapTime ?? null,
      ghostVisible: Boolean(ghostPoseRef.current?.visible),
    }));
  }, [resetCounter, mode, ghostEnabled, camera, cameraMode, effectiveBaseFov]);

  useEffect(() => {
    if (skipToPodiumCounter === lastSkipToPodiumCounterRef.current) return;
    lastSkipToPodiumCounterRef.current = skipToPodiumCounter;
    const race = raceRef.current;
    if (race && typeof skipToPodium === 'function') {
      skipToPodium(race, eventBusRef.current);
      onHudUpdateRef.current?.(buildHudSnapshot(race, eventBusRef.current.drain()));
    }
  }, [skipToPodiumCounter]);

  useEffect(() => {
    if (restartCounter === lastRestartRef.current) return;
    lastRestartRef.current = restartCounter;
    const isTutorial = mode === 'tutorial';
    const isTimeTrial = mode === 'time_trial';
    const activePhysics = physicsMode ?? settings?.physicsMode ?? 'arcade';
    const race = restartRace(raceRef.current, {
      track: SILVERSTONE_TRACK,
      playerTeamId: teamId,
      playerDriverSlot: driverSlot,
      playerCompound: startingCompound,
      playerGridPosition: isTutorial || isTimeTrial ? 1 : playerGridPosition,
      difficulty,
      physicsMode: activePhysics,
      aeroAuto,
      mode: isTimeTrial ? 'time_trial' : undefined,
      totalLaps: isTutorial ? 99 : Math.max(1, Math.min(52, Math.round(Number(totalLaps) || 5))),
      humanSlots,
      fillWithAi: isTutorial || isTimeTrial ? false : fillWithAi,
    });
    if (isTutorial) {
      race.phase = 'racing';
      race.lightsOn = 0;
      race.lightsOutFlashTimer = 0;
      tutorialPitTriggeredRef.current = false;
    }
    if (nextPitCompound && typeof selectNextPitCompound === 'function') {
      selectNextPitCompound(race, nextPitCompound);
    }
    raceRef.current = race;
    const player = race.cars[race.playerIndex];
    playerStateRef.current = player.state;
    playerPitStateRef.current = player.pitState ?? null;
    eventBusRef.current.clear();
    pendingEventsRef.current = [];
    accumulatorRef.current = 0;
    hitstopTimerRef.current = 0;
    lastHitstopImpactSeqRef.current = 0;
    passByCooldownRef.current = 0;
    lapDeltaRef.current = createLapDeltaTracker({
      trackId: 'silverstone',
      physicsMode: activePhysics,
    });
    if (isTimeTrial) {
      bestGhostRef.current = loadBestGhost('silverstone', activePhysics);
      resetGhostRecorder(ghostRecorderRef.current);
      if (ghostPoseRef.current) ghostPoseRef.current.visible = false;
      onGhostStatusChangeRef.current?.({
        hasGhost: Boolean(bestGhostRef.current),
        lapTime: bestGhostRef.current?.lapTime ?? null,
      });
    } else {
      bestGhostRef.current = null;
      if (ghostPoseRef.current) ghostPoseRef.current.visible = false;
    }
    lastLightsRef.current = race.lightsOn ?? 0;
    lastFlagRef.current = race.flagSignal ?? 'GREEN';
    lastPitReqFlagRef.current = Boolean(player.pitState?.pitRequested);
    setLightsOn(lastLightsRef.current);
    setFlagSignal(lastFlagRef.current);
    setPitRequested(lastPitReqFlagRef.current);
    setGridRevision((r) => r + 1);
    interpolateRacePoses(race, 1);
    snapCameraRig(cameraRigRef.current);
    syncLightToCar(playerStateRef.current);
    updateArcadeCamera(camera, cameraMode, playerStateRef.current, 0, cameraRigRef.current, effectiveBaseFov);
    onHudUpdateRef.current?.(buildHudSnapshot(race, []));
  }, [restartCounter, mode, teamId, driverSlot, startingCompound, nextPitCompound, playerGridPosition, difficulty, aeroAuto, humanSlots, fillWithAi, camera, cameraMode, effectiveBaseFov]);

  useLayoutEffect(() => {
    const race = raceRef.current;
    const player = race.cars[race.playerIndex];
    playerStateRef.current = player.state;
    playerPitStateRef.current = player.pitState ?? null;
    interpolateRacePoses(race, 1);
    snapCameraRig(cameraRigRef.current);
    syncLightToCar(player.state);
    updateArcadeCamera(camera, cameraMode, player.state, 0, cameraRigRef.current, effectiveBaseFov);
    onHudUpdateRef.current?.(buildHudSnapshot(race, [], lastInputSnapshotRef.current, {
      includeGhostDot: mode === 'time_trial' && ghostEnabled,
      ghostPose: ghostPoseRef.current,
      ghostLapTime: bestGhostRef.current?.lapTime ?? null,
      ghostVisible: Boolean(ghostPoseRef.current?.visible),
    }));
  }, []);

  // Priority -1: advance simulation, interpolate ALL car poses, move key light & camera
  // BEFORE Car2026Rig, PitCrewRig & DrivingFx (priority 0) render!
  useFrame((_, delta) => {
    const race = raceRef.current;
    const clampedDelta = Math.min(delta, 0.1);
    const playerEntry = race.cars[race.playerIndex];
    const playerState = playerEntry.state;
    playerStateRef.current = playerState;
    playerPitStateRef.current = playerEntry.pitState ?? null;
    const baseFov = settingsRef.current?.cameraFov ?? 48;

    const dprRes = stepAdaptiveDpr(adaptiveDprRef.current, clampedDelta);
    perfRef.current = { fps: dprRes.fps, emaMs: dprRes.emaMs, dpr: dprRes.dpr };
    if (settingsRef.current?.adaptiveDpr !== false && dprRes.changed) {
      gl.setPixelRatio(dprRes.dpr);
    }

    const reducedMotion = reducedMotionRef.current || Boolean(settingsRef.current?.reducedMotion);

    if (paused) {
      accumulatorRef.current = 0;
      syncLightToCar(playerState);
      updateArcadeCamera(camera, cameraMode, playerState, 0, cameraRigRef.current, baseFov, { reducedMotion });
      return;
    }

    const input = inputRef?.current ? inputRef.current.getInput() : IDLE_INPUT;
    const ml = mouseLookRef?.current;
    const effectiveLook = qaLookRef.current
      ? { ...qaLookRef.current, reducedMotion }
      : {
          lookX: input.lookX ?? 0,
          lookY: input.lookY ?? 0,
          lookBack: Boolean(input.lookBack),
          mouseYaw: ml?.mouseYaw ?? 0,
          mousePitch: ml?.mousePitch ?? 0,
          mouseActive: Boolean(ml?.mouseActive),
          reducedMotion,
        };
    lastInputSnapshotRef.current = {
      activeDevice: input.activeDevice ?? 'keyboard',
      glyphFamily: input.glyphFamily ?? 'xbox',
      lookBack: Boolean(effectiveLook.lookBack),
    };

    if (mode === 'mp_client' && mpSession) {
      const edges = clientEdgeQueueRef.current;
      const hasEdges = Boolean(edges.pitRequest || edges.pitLimiter || edges.pitAction || edges.nextCompound);
      mpSession.sendLocalInput?.(input, hasEdges ? { ...edges } : null);
      if (hasEdges) clientEdgeQueueRef.current = {};
      mpSession.applySnapshotToRaceState?.(race, performance.now());
    } else {
      const handling = buildHandlingOptions(settingsRef.current);
      const remoteData = mode === 'mp_host' ? mpSession?.getRemoteInputsMap?.() : null;
      const humanInputsById = remoteData?.inputsById ?? remoteData ?? null;
      if (remoteData?.edgesById) {
        applyRemoteEdgeActions(race, remoteData.edgesById, eventBusRef.current);
      }

      // Micro-Hitstop (0.045s) ONLY in solo realistic mode on heavy player impact (severity >= 0.65)
      if (hitstopTimerRef.current > 0) {
        hitstopTimerRef.current = Math.max(0, hitstopTimerRef.current - clampedDelta);
      } else {
        accumulatorRef.current += clampedDelta;
        let steps = 0;
        while (accumulatorRef.current >= FIXED_DT && steps < MAX_SUBSTEPS) {
          stepRace(race, input, FIXED_DT, SILVERSTONE_TRACK, eventBusRef.current, {
            handling,
            humanInputsById,
          });
          if (mode === 'time_trial') {
            const stepEvents = eventBusRef.current.drain();
            for (let i = 0; i < stepEvents.length; i += 1) {
              const evt = stepEvents[i];
              pendingEventsRef.current.push(evt);
              if (evt?.type === 'lapComplete' && evt?.payload?.isPlayer !== false) {
                const lapTime = evt.payload?.lapTime ?? playerState.lastLapTime;
                const isValid = evt.payload?.valid !== false;
                const activePhysics = playerState.physicsMode ?? race.physicsMode ?? resolvedPhysicsMode;
                const res = commitGhostLap(ghostRecorderRef.current, {
                  lapTime,
                  isValid,
                  trackId: 'silverstone',
                  physicsMode: activePhysics,
                  teamId,
                  compound: playerState.compound ?? startingCompound,
                  driverName: playerEntry.name ?? 'Driver',
                });
                resetGhostRecorder(ghostRecorderRef.current);
                if (res?.saved) {
                  bestGhostRef.current = res.ghost;
                  onGhostStatusChangeRef.current?.({
                    hasGhost: true,
                    lapTime: res.ghost?.lapTime ?? lapTime,
                  });
                  pendingEventsRef.current.push({
                    type: res.beatenPrevious ? 'ghostBeaten' : 'ghostSaved',
                    payload: { lapTime: res.ghost?.lapTime ?? lapTime },
                  });
                }
              }
            }
            if ((playerState.lap ?? 0) >= 1) {
              recordGhostSample(ghostRecorderRef.current, playerState, playerState.lapTime ?? 0);
            }
          }
          accumulatorRef.current -= FIXED_DT;
          steps += 1;
        }
        if (steps === MAX_SUBSTEPS && accumulatorRef.current > FIXED_DT) {
          accumulatorRef.current = 0;
        }

        if (mode === 'time_trial') {
          const ok = sampleGhostPoseAtTime(
            bestGhostRef.current,
            (playerState.lap ?? 0) >= 1 ? (playerState.lapTime ?? 0) : -1,
            ghostPoseRef.current,
          );
          if (!ok && ghostPoseRef.current) {
            ghostPoseRef.current.visible = false;
          }
        }

        const isSoloRealistic =
          mode === 'race' &&
          (playerState.physicsMode ?? race.physicsMode) === 'realistic';
        const impactEvt = playerState.damage?.lastImpactEvent;
        if (
          isSoloRealistic &&
          impactEvt &&
          impactEvt.seq > lastHitstopImpactSeqRef.current
        ) {
          lastHitstopImpactSeqRef.current = impactEvt.seq;
          if ((impactEvt.severity ?? 0) >= 0.65) {
            hitstopTimerRef.current = 0.045;
          }
        }
      }

      const alpha = Math.max(0, Math.min(1, accumulatorRef.current / FIXED_DT));
      interpolateRacePoses(race, alpha);

      // Step tutorial state machine if in Driving School
      if (mode === 'tutorial' && tutorialRef?.current) {
        const tut = tutorialRef.current;
        if (tut.stageIndex === 4 && !tutorialPitTriggeredRef.current && playerEntry.pitState?.phase === 'none') {
          tutorialPitTriggeredRef.current = true;
          forceEnterPlayerPitStop(race, eventBusRef.current);
        }
        if (tut.stageIndex !== 4) {
          tutorialPitTriggeredRef.current = false;
        }
        stepTutorial(tut, {
          speedKmh: Math.round(Math.abs(playerState.speed ?? 0) * 3.6),
          steerAngle: playerState.steerAngle ?? 0,
          ersMode: playerState.ersMode ?? 'idle',
          surface: playerState.surface ?? 'asphalt',
          pitRequested: Boolean(playerEntry.pitState?.pitRequested),
          limiterOn: Boolean(playerEntry.pitState?.limiterOn),
          pitStopsCompleted: playerEntry.pitState?.pitStopsCompleted ?? 0,
          cameraCycles: cameraCyclesRef.current,
          radioTriggers: radioTriggersRef.current,
        }, clampedDelta);
      }
    }

    // Record live lap delta sample during racing
    if (race.phase === 'racing') {
      recordLapSample(lapDeltaRef.current, playerState.progress ?? 0, playerState.lapTime ?? 0);
    }

    // Detect close high-speed overtakes against AI cars for pass-by whoosh SFX
    passByCooldownRef.current = Math.max(0, passByCooldownRef.current - clampedDelta);
    if (race.phase === 'racing' && passByCooldownRef.current <= 0 && onPassByWhooshRef.current) {
      const px = playerState.renderX ?? playerState.x ?? 0;
      const pz = playerState.renderZ ?? playerState.z ?? 0;
      const ph = playerState.renderHeading ?? playerState.heading ?? 0;
      const pvx = playerState.vx ?? Math.sin(ph) * (playerState.speed ?? 0);
      const pvz = playerState.vz ?? Math.cos(ph) * (playerState.speed ?? 0);
      const rightX = -Math.cos(ph);
      const rightZ = Math.sin(ph);
      for (let i = 0; i < race.cars.length; i += 1) {
        if (i === race.playerIndex) continue;
        const other = race.cars[i];
        const os = other?.state;
        if (!os) continue;
        const dx = (os.renderX ?? os.x ?? 0) - px;
        const dz = (os.renderZ ?? os.z ?? 0) - pz;
        if (dx * dx + dz * dz < 36) {
          const oh = os.renderHeading ?? os.heading ?? 0;
          const ovx = os.vx ?? Math.sin(oh) * (os.speed ?? 0);
          const ovz = os.vz ?? Math.cos(oh) * (os.speed ?? 0);
          const relSpeedKmh = Math.hypot(pvx - ovx, pvz - ovz) * 3.6;
          if (relSpeedKmh > 60) {
            const lat = dx * rightX + dz * rightZ;
            const pan = Math.max(-1, Math.min(1, lat / 4));
            onPassByWhooshRef.current(pan, relSpeedKmh);
            passByCooldownRef.current = 0.9;
            break;
          }
        }
      }
    }

    syncLightToCar(playerState);
    updateArcadeCamera(camera, cameraMode, playerState, clampedDelta, cameraRigRef.current, baseFov, effectiveLook);

    // Zero-React-re-render map of active team pit states for ALL 11 animated NPC pit crews!
    const teamMap = teamPitStatesRef.current;
    for (const key of Object.keys(teamMap)) delete teamMap[key];
    for (let i = 0; i < race.cars.length; i += 1) {
      const c = race.cars[i];
      const ps = c.pitState;
      if (ps && (ps.phase === 'entering_box' || ps.phase === 'servicing' || ps.phase === 'releasing')) {
        if (!teamMap[c.teamId] || c.isPlayer) teamMap[c.teamId] = ps;
      }
    }

    // Feed live telemetry to Gamepad Rumble / Sony DualSense WebHID Adaptive Triggers
    if (inputRef?.current?.updateHaptics) {
      inputRef.current.updateHaptics({
        speedKmh: Math.round(Math.abs(playerState.speed ?? 0) * 3.6),
        throttle: input.throttle ?? 0,
        brake: input.brake ?? 0,
        surface: playerState.surface ?? 'asphalt',
        slipAngle: playerState.slipAngle ?? 0,
        wheelspin: Math.abs(playerState.slipAngle ?? 0) > 0.22 && (input.throttle ?? 0) > 0.5,
        flagSignal: race.flagSignal ?? 'GREEN',
        teamColorHex: undefined,
      });
    }

    if (race.lightsOn !== lastLightsRef.current) {
      lastLightsRef.current = race.lightsOn;
      setLightsOn(race.lightsOn);
    }
    if (race.flagSignal !== lastFlagRef.current) {
      lastFlagRef.current = race.flagSignal;
      setFlagSignal(race.flagSignal);
    }
    const req = Boolean(playerEntry.pitState?.pitRequested);
    if (req !== lastPitReqFlagRef.current) {
      lastPitReqFlagRef.current = req;
      setPitRequested(req);
    }

    hudTimerRef.current += clampedDelta;
    if (hudTimerRef.current >= HUD_UPDATE_INTERVAL) {
      hudTimerRef.current = 0;
      const busEvents = eventBusRef.current.drain();
      const drainedEvents = pendingEventsRef.current.length > 0
        ? [...pendingEventsRef.current, ...busEvents]
        : busEvents;
      pendingEventsRef.current = [];
      for (let i = 0; i < drainedEvents.length; i += 1) {
        const evt = drainedEvents[i];
        if (evt?.type === 'lapComplete' && evt?.payload?.isPlayer !== false) {
          commitCompletedLap(
            lapDeltaRef.current,
            evt.payload?.lapTime ?? playerState.lastLapTime,
            evt.payload?.valid !== false,
          );
          resetCurrentLapTrace(lapDeltaRef.current);
        }
      }
      const liveDeltaSec = race.phase === 'racing'
        ? getLiveDeltaSeconds(lapDeltaRef.current, playerState.progress ?? 0, playerState.lapTime ?? 0)
        : null;
      if (mode === 'mp_host' && mpSession?.broadcastRaceSnapshot) {
        mpSession.broadcastRaceSnapshot(race, drainedEvents);
      }
      onHudUpdateRef.current?.(buildHudSnapshot(race, drainedEvents, lastInputSnapshotRef.current, {
        liveDeltaSec,
        perf: perfRef.current,
        includeGhostDot: mode === 'time_trial' && ghostEnabled,
        ghostPose: ghostPoseRef.current,
        ghostLapTime: bestGhostRef.current?.lapTime ?? null,
        ghostVisible: Boolean(ghostPoseRef.current?.visible),
      }));
      if (mode === 'tutorial' && tutorialRef?.current) {
        onTutorialUpdateRef.current?.({ ...tutorialRef.current });
      }
    }
  }, -1);

  const raceCars = raceRef.current.cars;
  const playerTeamId = raceRef.current.cars[raceRef.current.playerIndex]?.teamId ?? teamId;
  const cheerIntensity = flagSignal === 'YELLOW' ? 0.15 : 0.45;

  return (
    <>
      <fog attach="fog" args={['#c4d1d5', 650, 4400]} />
      <mesh name="silverstone-sky" frustumCulled={false}>
        <sphereGeometry args={[4800, 24, 12]} />
        <shaderMaterial
          side={BackSide}
          vertexShader={SKY_VERTEX}
          fragmentShader={SKY_FRAGMENT}
          depthWrite={false}
        />
      </mesh>
      <hemisphereLight args={['#eaf4ff', '#8b775e', 2.1]} />
      <directionalLight
        ref={keyLightRef}
        target={lightTarget}
        color="#fff2d8"
        intensity={2.6}
        castShadow={Boolean(settings?.shadows ?? true)}
        shadow-normalBias={0.025}
        shadow-bias={-0.00035}
        shadow-mapSize-width={effectiveDetail === 'high' ? 2048 : 1024}
        shadow-mapSize-height={effectiveDetail === 'high' ? 2048 : 1024}
        shadow-camera-left={-18}
        shadow-camera-right={18}
        shadow-camera-top={18}
        shadow-camera-bottom={-18}
        shadow-camera-near={1}
        shadow-camera-far={54}
      />
      <primitive object={lightTarget} />

      <SilverstoneCircuitV2 detail={effectiveDetail} />
      <RacingLine3D visible={settings?.showRacingLine !== false} />
      <SpectatorCrowd cheerIntensity={cheerIntensity} density={effectiveSpectators} />
      <SilverstonePitComplex
        playerTeamId={playerTeamId}
        pitRequested={pitRequested}
        playerPitStateRef={playerPitStateRef}
        teamPitStatesRef={teamPitStatesRef}
      />

      <group
        name="live-start-gantry"
        position={[gantryPose.x, 0, gantryPose.z]}
        rotation={[0, gantryPose.heading + Math.PI, 0]}
        scale={[2.1, 1.35, 1.25]}
      >
        <StartLightGantryV2 lightsOn={lightsOn} />
      </group>

      {panelPoses.map(({ name, pose }) => (
        <group key={name} name={name}>
          <FiaLightPanelV2
            signal={flagSignal}
            at={[pose.x, pose.y, pose.z]}
            rotationY={pose.heading}
          />
        </group>
      ))}

      {raceCars.map((entry) => (
        <Car2026Rig
          key={`${gridRevision}-${entry.id}`}
          carState={entry.state}
          team={entry.isPlayer ? teamId : entry.teamId}
          number={entry.number}
          compound={entry.state.compound}
          tCamColor={entry.tCamColor}
          enableSteeringOled={entry.isPlayer}
          isCockpitView={entry.isPlayer && cameraMode === 'cockpit'}
          castShadow={entry.isPlayer && Boolean(settings?.shadows ?? true)}
        />
      ))}

      <GhostCar3D
        visible={mode === 'time_trial' && ghostEnabled}
        ghostPoseRef={ghostPoseRef}
        playerStateRef={playerStateRef}
        teamId={teamId}
      />

      <DrivingFx stateRef={playerStateRef} />
      <ComedyCues3D
        stateRef={playerStateRef}
        cueType={cameraMode === 'cockpit' ? null : activeComicCue}
        playerTeamId={playerTeamId}
      />
    </>
  );
});

export const SilverstoneWorld = React.memo(function SilverstoneWorld({
  teamId = 'ferrari',
  driverSlot = 1,
  startingCompound = 'soft',
  compound,
  nextPitCompound = 'medium',
  aeroAuto = true,
  difficulty = 'pro',
  playerGridPosition = 11,
  totalLaps = 5,
  graphicsDetail = 'preview',
  physicsMode = null,
  skipToPodiumCounter = 0,
  settings = null,
  mode = 'race',
  ghostEnabled = true,
  onGhostStatusChange = null,
  mpSession = null,
  tutorialRef = null,
  onTutorialUpdate = null,
  humanSlots = null,
  fillWithAi = true,
  paused = false,
  cameraMode = 'chase',
  activeComicCue = null,
  resetCounter = 0,
  restartCounter = 0,
  pitRequestCounter = 0,
  pitLimiterCounter = 0,
  pitActionCounter = 0,
  inputRef,
  onHudUpdate,
  onPassByWhoosh = null,
}) {
  const resolvedStartCompound = startingCompound ?? compound ?? 'soft';
  const effectiveDpr = settings?.resolutionScale ? settings.resolutionScale : [1, 1.5];
  const effectiveShadows = settings?.shadows !== undefined ? Boolean(settings.shadows) : true;
  const effectiveAA = settings?.antialias !== undefined ? Boolean(settings.antialias) : true;
  const [contextLost, setContextLost] = useState(false);
  const contextCleanupRef = useRef(null);

  useEffect(() => () => {
    contextCleanupRef.current?.();
    contextCleanupRef.current = null;
  }, []);

  const mouseLookRef = useRef({
    mouseActive: false,
    mouseYaw: 0,
    mousePitch: 0,
    lastX: 0,
    lastY: 0,
    pointerId: null,
  });

  useEffect(() => {
    const resetMouseLook = () => {
      const ml = mouseLookRef.current;
      ml.mouseActive = false;
      ml.mouseYaw = 0;
      ml.mousePitch = 0;
      ml.pointerId = null;
    };
    window.addEventListener('blur', resetMouseLook);
    return () => window.removeEventListener('blur', resetMouseLook);
  }, []);

  const handlePointerDown = (e) => {
    if (e.button === 2 && !paused) {
      e.preventDefault();
      const ml = mouseLookRef.current;
      ml.mouseActive = true;
      ml.lastX = e.clientX;
      ml.lastY = e.clientY;
      ml.pointerId = e.pointerId;
      e.currentTarget.setPointerCapture?.(e.pointerId);
    }
  };

  const handlePointerMove = (e) => {
    const ml = mouseLookRef.current;
    if (!ml.mouseActive || (ml.pointerId != null && e.pointerId !== ml.pointerId)) return;
    const dx = e.clientX - ml.lastX;
    const dy = e.clientY - ml.lastY;
    ml.lastX = e.clientX;
    ml.lastY = e.clientY;
    ml.mouseYaw = Math.max(-2.65, Math.min(2.65, ml.mouseYaw - dx * 0.0065));
    ml.mousePitch = Math.max(-0.22, Math.min(0.65, ml.mousePitch + dy * 0.0045));
  };

  const handlePointerEnd = (e) => {
    const ml = mouseLookRef.current;
    if (ml.mouseActive) {
      ml.mouseActive = false;
      ml.mouseYaw = 0;
      ml.mousePitch = 0;
      if (ml.pointerId != null) {
        try { e.currentTarget.releasePointerCapture?.(ml.pointerId); } catch { /* ignore */ }
      }
      ml.pointerId = null;
    }
  };

  return (
    <div
      style={{ width: '100%', height: '100%', position: 'relative' }}
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
    >
      <Canvas
        shadows={effectiveShadows}
        dpr={effectiveDpr}
        gl={{ antialias: effectiveAA, powerPreference: 'high-performance' }}
        camera={{ fov: settings?.cameraFov ?? 48, near: 0.08, far: 6500 }}
        style={{ width: '100%', height: '100%', display: 'block' }}
        onCreated={({ gl, scene, camera }) => {
          contextCleanupRef.current?.();
          const dom = gl.domElement;
          const handleContextLost = (e) => {
            e.preventDefault();
            setContextLost(true);
          };
          const handleContextRestored = () => {
            setContextLost(false);
          };
          dom.addEventListener('webglcontextlost', handleContextLost, false);
          dom.addEventListener('webglcontextrestored', handleContextRestored, false);
          contextCleanupRef.current = () => {
            dom.removeEventListener('webglcontextlost', handleContextLost, false);
            dom.removeEventListener('webglcontextrestored', handleContextRestored, false);
          };
          try {
            gl.compile(scene, camera);
          } catch {
            // Safe shader warmup failure ignored
          }
        }}
      >
        <SilverstoneSimulation
          teamId={teamId}
          driverSlot={driverSlot}
          startingCompound={resolvedStartCompound}
          nextPitCompound={nextPitCompound}
          aeroAuto={aeroAuto}
          difficulty={difficulty}
          playerGridPosition={playerGridPosition}
          totalLaps={totalLaps}
          graphicsDetail={graphicsDetail}
          physicsMode={physicsMode}
          skipToPodiumCounter={skipToPodiumCounter}
          settings={settings}
          mode={mode}
          ghostEnabled={ghostEnabled}
          onGhostStatusChange={onGhostStatusChange}
          mpSession={mpSession}
          tutorialRef={tutorialRef}
          onTutorialUpdate={onTutorialUpdate}
          humanSlots={humanSlots}
          fillWithAi={fillWithAi}
          paused={paused}
          cameraMode={cameraMode}
          activeComicCue={activeComicCue}
          resetCounter={resetCounter}
          restartCounter={restartCounter}
          pitRequestCounter={pitRequestCounter}
          pitLimiterCounter={pitLimiterCounter}
          pitActionCounter={pitActionCounter}
          inputRef={inputRef}
          mouseLookRef={mouseLookRef}
          onHudUpdate={onHudUpdate}
          onPassByWhoosh={onPassByWhoosh}
        />
      </Canvas>
      {contextLost && (
        <div
          role="status"
          data-testid="webgl-context-recovery"
          style={{
            position: 'absolute',
            inset: 0,
            zIndex: 50,
            background: 'rgba(18, 23, 30, 0.92)',
            color: '#f8fafc',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontFamily: 'system-ui, -apple-system, sans-serif',
            fontSize: '15px',
            fontWeight: 700,
            letterSpacing: '0.06em',
          }}
        >
          Restoring 3D track...
        </div>
      )}
    </div>
  );
});

export default SilverstoneWorld;
