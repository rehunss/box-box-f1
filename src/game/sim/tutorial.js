export const TUTORIAL_STAGES = Object.freeze([
  Object.freeze({
    id: 'launch_steer',
    index: 0,
    title: 'LAUNCH & STEER',
    goal: 'Accelerate past 120 km/h and turn left or right cleanly.',
    prompts: Object.freeze({
      keyboard: 'Hold W / Up to accelerate · A / D to steer',
      gamepad: 'Squeeze R2 / RT (analog) to accelerate · Left Stick to steer',
      touch: 'Hold GAS pedal · Tap Left / Right steering buttons',
    }),
  }),
  Object.freeze({
    id: 'aero_ers',
    index: 1,
    title: 'ERS BOOST & AERO',
    goal: 'Hold Boost to deploy ERS down Hamilton Straight.',
    prompts: Object.freeze({
      keyboard: 'Hold SPACE / SHIFT to deploy ERS · E toggles Auto Aero',
      gamepad: 'Hold A / Cross / LB to deploy ERS · Y / Triangle cycles Cam',
      touch: 'Hold BOOST button on the right to deploy ERS',
    }),
  }),
  Object.freeze({
    id: 'track_limits',
    index: 2,
    title: 'TRACK LIMITS',
    goal: 'Keep 2 wheels inside the white line (touch a kerb or hold 160+ km/h).',
    prompts: Object.freeze({
      keyboard: 'Stay inside the white lines — 3 strikes = B&W flag, 4th = +5s!',
      gamepad: 'Feather L2 / LT into corners to stay inside the white lines!',
      touch: 'Lift GAS or tap BRAKE before corners to keep tyres clean!',
    }),
  }),
  Object.freeze({
    id: 'pit_strategy',
    index: 3,
    title: 'BOX THIS LAP',
    goal: 'Request a pit stop AND toggle the 80 km/h pit limiter.',
    prompts: Object.freeze({
      keyboard: 'Press B to call BOX THIS LAP · L for 80 km/h Pit Limiter',
      gamepad: 'Press D-Pad Up / RB to Box · D-Pad Down for Pit Limiter',
      touch: 'Tap BOX and 80 LIMITER pills in the pit strategy row',
    }),
  }),
  Object.freeze({
    id: 'pit_stop_drill',
    index: 4,
    title: '4-CORNER PIT STOP',
    goal: 'Complete a live wheel-gun pit stop inside your Silverstone garage.',
    prompts: Object.freeze({
      keyboard: 'Press SPACE when the needle hits GREEN · Mandatory 1 stop per race!',
      gamepad: 'Tap A / Cross on GREEN during each wheel-gun sweep!',
      touch: 'Tap TIGHTEN WHEEL on GREEN for sub-2.2s record pace!',
    }),
  }),
  Object.freeze({
    id: 'camera_radio',
    index: 5,
    title: 'CAMERAS & COMEDY RADIO',
    goal: 'Cycle camera views and trigger a Team Radio transmission.',
    prompts: Object.freeze({
      keyboard: 'Press C to try Cockpit Cam · Press Q for Comedy Team Radio!',
      gamepad: 'Press Y / Triangle for Camera · D-Pad Right for Team Radio!',
      touch: 'Tap CAM to switch view · Tap RADIO for live 3D pit-wall banter!',
    }),
  }),
]);

export function createTutorialState() {
  return {
    active: true,
    stageIndex: 0,
    completed: false,
    stageTimer: 0,
    progress: 0,
    // Sub-flags for multi-step goals
    reachedSpeed: false,
    steered: false,
    ersDeployed: false,
    sawSurfaceOrFast: false,
    boxCalled: false,
    limiterUsed: false,
    camCycled: false,
    radioTriggered: false,
    startPitStops: 0,
    startCamCycles: 0,
    startRadioTriggers: 0,
    bannerTimer: 0,
  };
}

export function skipTutorialStage(tutState) {
  if (!tutState || tutState.completed) return tutState;
  if (tutState.stageIndex + 1 >= TUTORIAL_STAGES.length) {
    tutState.stageIndex = TUTORIAL_STAGES.length;
    tutState.completed = true;
    tutState.active = false;
    tutState.progress = 1;
    tutState.bannerTimer = 3.0;
  } else {
    tutState.stageIndex += 1;
    tutState.stageTimer = 0;
    tutState.progress = 0;
    tutState.bannerTimer = 1.6;
  }
  return tutState;
}

export function stepTutorial(
  tutState,
  {
    speedKmh = 0,
    steerAngle = 0,
    ersMode = 'idle',
    surface = 'asphalt',
    pitRequested = false,
    limiterOn = false,
    pitStopsCompleted = 0,
    cameraCycles = 0,
    radioTriggers = 0,
  } = {},
  dt = 1 / 60,
) {
  if (!tutState || tutState.completed || !tutState.active) return tutState;
  const stepDt = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.1) : 1 / 60;
  tutState.stageTimer += stepDt;
  tutState.bannerTimer = Math.max(0, tutState.bannerTimer - stepDt);

  const stage = TUTORIAL_STAGES[tutState.stageIndex];
  if (!stage) {
    tutState.completed = true;
    tutState.active = false;
    return tutState;
  }

  let done = false;

  if (stage.id === 'launch_steer') {
    if (speedKmh >= 120) tutState.reachedSpeed = true;
    if (Math.abs(steerAngle) >= 0.08) tutState.steered = true;
    tutState.progress = (tutState.reachedSpeed ? 0.5 : 0) + (tutState.steered ? 0.5 : 0);
    done = tutState.reachedSpeed && tutState.steered;
  } else if (stage.id === 'aero_ers') {
    if (ersMode === 'deploy') tutState.ersDeployed = true;
    tutState.progress = tutState.ersDeployed ? 1 : 0;
    done = tutState.ersDeployed;
  } else if (stage.id === 'track_limits') {
    if (surface === 'kerb' || speedKmh >= 160 || tutState.stageTimer > 4.5) {
      tutState.sawSurfaceOrFast = true;
    }
    tutState.progress = tutState.sawSurfaceOrFast ? 1 : Math.min(0.9, tutState.stageTimer / 4.5);
    done = tutState.sawSurfaceOrFast;
  } else if (stage.id === 'pit_strategy') {
    if (pitRequested) tutState.boxCalled = true;
    if (limiterOn) tutState.limiterUsed = true;
    tutState.progress = (tutState.boxCalled ? 0.5 : 0) + (tutState.limiterUsed ? 0.5 : 0);
    done = tutState.boxCalled && tutState.limiterUsed;
  } else if (stage.id === 'pit_stop_drill') {
    if (pitStopsCompleted > tutState.startPitStops) {
      tutState.progress = 1;
      done = true;
    } else {
      tutState.progress = pitRequested ? 0.4 : 0.1;
    }
  } else if (stage.id === 'camera_radio') {
    if (cameraCycles > tutState.startCamCycles) tutState.camCycled = true;
    if (radioTriggers > tutState.startRadioTriggers) tutState.radioTriggered = true;
    tutState.progress = (tutState.camCycled ? 0.5 : 0) + (tutState.radioTriggered ? 0.5 : 0);
    done = tutState.camCycled && tutState.radioTriggered;
  }

  if (done) {
    skipTutorialStage(tutState);
    tutState.startPitStops = pitStopsCompleted;
    tutState.startCamCycles = cameraCycles;
    tutState.startRadioTriggers = radioTriggers;
  }

  return tutState;
}

export function getTutorialPrompt(tutState, inputSource = 'keyboard') {
  if (!tutState || tutState.completed || !tutState.active) return null;
  const stage = TUTORIAL_STAGES[tutState.stageIndex];
  if (!stage) return null;
  const src =
    inputSource === 'gamepad' || inputSource === 'touch'
      ? inputSource
      : 'keyboard';
  return {
    id: stage.id,
    step: tutState.stageIndex + 1,
    totalSteps: TUTORIAL_STAGES.length,
    title: stage.title,
    goal: stage.goal,
    hint: stage.prompts[src],
    progress: tutState.progress,
    justAdvanced: tutState.bannerTimer > 0,
  };
}
