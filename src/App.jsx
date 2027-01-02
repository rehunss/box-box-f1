import React, { useCallback, useEffect, useRef, useState } from 'react';
import { TEAMS_2026 } from './borrowed/vehicle/liveries2026.js';
import { createInputController } from './game/sim/input.js';
import { getRosterEntry } from './game/sim/roster.js';
import { computeRaceAwards } from './game/sim/awards.js';
import {
  DEFAULT_SETTINGS,
  normalizeSettings,
} from './game/sim/settings.js';
import {
  loadRecords,
  loadSettings,
  resetRecords,
  saveRaceResult,
  saveSettings,
} from './game/sim/records.js';
import { createTutorialState, skipTutorialStage } from './game/sim/tutorial.js';
import { createRadioDirector } from './game/comedy/radioDirector.js';
import { createSoundEngine } from './game/audio/soundEngine.js';
import {
  createMultiplayerSession,
  generateRoomCode,
  normalizeRoomCode,
} from './game/net/multiplayerSession.js';
import { CAMERA_MODES } from './game/scene/CameraRig.js';
import { SilverstoneWorld } from './game/scene/SilverstoneWorld.jsx';
import { BroadcastHud } from './game/hud/BroadcastHud.jsx';
import { PreRaceMenu } from './game/hud/PreRaceMenu.jsx';
import { LandingPage } from './game/hud/LandingPage.jsx';
import { FinishOverlay } from './game/hud/FinishOverlay.jsx';
import { SettingsModal } from './game/hud/SettingsModal.jsx';
import { FeedbackModal } from './game/hud/FeedbackModal.jsx';
import { SupportModal } from './game/hud/SupportModal.jsx';
import { InfoLegalModal } from './game/hud/InfoLegalModal.jsx';
import { LeaderboardModal } from './game/hud/LeaderboardModal.jsx';
import { TrophyRoomModal } from './game/hud/TrophyRoomModal.jsx';
import { AchievementToast } from './game/hud/AchievementToast.jsx';
import { PrivacyConsentGate } from './game/hud/PrivacyConsentGate.jsx';
import {
  ACHIEVEMENTS,
  equipDriverBadge,
  evaluateRaceAchievements,
  getEquippedBadge,
  loadAchievementState,
  saveAchievementState,
} from './game/sim/achievements.js';
import { loadPrivacyAccepted } from './game/ads/adService.js';
import {
  createLobbyHostToken,
  fetchPublicLobbies,
  heartbeatPublicLobby,
  loadSavedLeaderboardName,
  pickQuickMatchLobby,
  saveLeaderboardName,
  submitLeaderboardScore,
  unregisterPublicLobby,
} from './game/net/globalHubClient.js';
import {
  LEADERBOARD_BOUNDS,
  sanitizeDriverName,
} from './game/net/leaderboardValidation.js';
import { MultiplayerLobby } from './game/hud/MultiplayerLobby.jsx';
import { ControllerMenuBar } from './game/hud/ControlGlyphs.jsx';
import { useGamepadMenuNav } from './game/hud/useGamepadMenuNav.js';
import { SITE_CONFIG } from './game/config/siteConfig.js';
import { parseChallengeFromSearch } from './game/share/challengeLink.js';
import {
  buildShareCardModel,
  renderRaceShareCardCanvas,
} from './game/share/shareCardRenderer.js';

const TOAST_DURATION_MS = 2800;
const ACHIEVEMENT_TOAST_DURATION_MS = 4000;
const MAX_VISIBLE_TOASTS = 2;

const INITIAL_HUD = {
  speedKmh: 0,
  speed: 0,
  gear: 1,
  rpm: 0.18,
  activeAero: 0,
  inAeroZone: true,
  aeroAuto: true,
  ers: 1,
  ersMode: 'idle',
  surface: 'asphalt',
  wallScraping: false,
  cornerName: 'Hamilton Straight',
  cornerNumber: null,
  straightName: 'Hamilton Straight',
  lap: 1,
  lapTime: 0,
  bestLapTime: null,
  lastLapTime: null,
  progress: 0.002,
  compound: 'soft',
  difficulty: 'pro',
  totalCars: 22,
  gridPosition: 11,
  gapToLeader: 0,
  gapAhead: 0,
  gapBehind: 0,
  pitStopsCompleted: 0,
  standings: [],
  miniMapCars: [],
  sectors: [
    { time: null, status: 'none' },
    { time: null, status: 'none' },
    { time: null, status: 'none' },
  ],
  racePhase: 'countdown',
  lightsOn: 0,
  lightsOutFlash: false,
  totalLaps: 5,
  playerPosition: 11,
  fastestLap: null,
  raceTime: 0,
  flagSignal: 'GREEN',
  mandatoryPitCompleted: false,
  missedMandatoryPit: false,
  playerStats: {
    offTrackCount: 0,
    wallHitCount: 0,
    overtakesCount: 0,
    pitFumbles: 0,
    fastestPitStop: null,
    radioCount: 0,
  },
  pitState: {
    phase: 'none',
    pitRequested: false,
    nextCompound: 'medium',
    limiterOn: false,
    pitStopsCompleted: 0,
    lastStopTime: null,
    stopTimer: 0,
    activeCornerIndex: 0,
    cornerResults: [null, null, null, null],
    cursor: 0.5,
    fumbleSparks: 0,
    releaseLight: 'red',
    waitingForBox: false,
  },
  tyres: {
    compound: 'soft',
    corners: {
      fl: { life: 1, temp: 68 },
      fr: { life: 1, temp: 68 },
      rl: { life: 1, temp: 68 },
      rr: { life: 1, temp: 68 },
    },
    avgLife: 1,
    maxTemp: 68,
    status: 'cold',
  },
  trackLimits: {
    strikes: 0,
    maxStrikes: 3,
    penaltySeconds: 0,
    blackWhiteFlag: false,
    lapInvalid: false,
  },
};

function formatShortLapTime(seconds) {
  if (seconds == null || !Number.isFinite(seconds)) return '';
  const totalMs = Math.max(0, Math.floor(seconds * 1000));
  const mins = Math.floor(totalMs / 60000);
  const secs = Math.floor((totalMs % 60000) / 1000);
  const ms = totalMs % 1000;
  return `${mins}:${String(secs).padStart(2, '0')}.${String(ms).padStart(3, '0')}`;
}

function buildRadioContext(snap, teamId) {
  const tyres = snap?.tyres;
  return {
    cornerNumber: snap?.cornerNumber ?? null,
    cornerName: snap?.cornerName ?? 'Silverstone GP',
    straightName: snap?.straightName ?? null,
    pitPhase: snap?.pitState?.phase ?? 'none',
    pitRequested: Boolean(snap?.pitState?.pitRequested),
    pitStopsCompleted: snap?.pitState?.pitStopsCompleted ?? snap?.pitStopsCompleted ?? 0,
    lap: snap?.lap ?? 1,
    totalLaps: snap?.totalLaps ?? 5,
    position: snap?.playerPosition ?? 11,
    totalCars: snap?.totalCars ?? 22,
    gridPosition: snap?.gridPosition ?? 11,
    gapToLeader: snap?.gapToLeader ?? 0,
    gapAhead: snap?.gapAhead ?? 0,
    gapBehind: snap?.gapBehind ?? 0,
    speedKmh: snap?.speedKmh ?? 0,
    ers: snap?.ers ?? 1,
    ersMode: snap?.ersMode ?? 'idle',
    tyreLife: tyres?.avgLife ?? 1,
    tyreTemp: tyres?.maxTemp ?? 68,
    compound: snap?.compound ?? 'soft',
    penaltySeconds: snap?.trackLimits?.penaltySeconds ?? 0,
    damage: snap?.damage ?? null,
    aeroState: snap?.aeroState ?? 'clean',
    teamId,
  };
}

function mapEventToToast(evt, snapshot, now, fallbackSeq) {
  if (!evt || !evt.type) return null;
  const data = evt.payload ?? evt;
  const id = evt.id != null ? `${evt.type}-${evt.id}` : `${evt.type}-${now}-${fallbackSeq}`;
  const expiresAt = now + TOAST_DURATION_MS;

  switch (evt.type) {
    case 'unplannedPitEntry':
      return {
        id,
        title: 'UNPLANNED PIT! CREW SCRAMBLING (+4.2s)',
        subtitle: 'PRESS [B] BEFORE VALE TO WARN CREW',
        tone: 'danger',
        expiresAt,
      };
    case 'unplannedPitPanic':
      return {
        id,
        title: 'WHERE ARE THE TYRES?! CREW PANICKING!',
        subtitle: 'UNPLANNED STOP — HOLD POSITION IN BOX',
        tone: 'danger',
        expiresAt,
      };
    case 'latePitCall':
      return {
        id,
        title: 'LATE BOX CALL!',
        subtitle: 'CREW SCRAMBLING (+1.6s DELAY)',
        tone: 'warn',
        expiresAt,
      };
    case 'wingDetached': {
      const part = data.part === 'rearWing' ? 'REAR WING' : 'FRONT WING';
      return {
        id,
        title: `${part} DETACHED!`,
        subtitle: 'BOX FOR REPAIRS IMMEDIATELY',
        tone: 'danger',
        expiresAt,
      };
    }
    case 'checkeredFlag':
      return {
        id,
        title: 'CHECKERED FLAG!',
        subtitle: 'AWAITING OFFICIAL CLASSIFICATION',
        tone: 'purple',
        expiresAt,
      };
    case 'frontWingDamage':
      return {
        id,
        title: 'FRONT WING DAMAGE!',
        subtitle: 'UNDERSTEER ALERT — BOX FOR NOSE CONE',
        tone: 'warn',
        expiresAt,
      };
    case 'rearWingDamage':
      return {
        id,
        title: 'REAR WING DAMAGE!',
        subtitle: 'ACTIVE AERO DISABLED — MIND REARS',
        tone: 'danger',
        expiresAt,
      };
    case 'sidepodDamage':
      return {
        id,
        title: 'SIDEPOD / FLOOR DAMAGE!',
        subtitle: 'EXTRA DRAG & COOLING PENALTY',
        tone: 'warn',
        expiresAt,
      };
    case 'tyrePuncture':
      return {
        id,
        title: 'TYRE PUNCTURE!',
        subtitle: 'LIMP BACK TO THE PITS!',
        tone: 'danger',
        expiresAt,
      };
    case 'mandatoryPitReminder':
      return {
        id,
        title: 'MANDATORY PIT STOP REQUIRED!',
        subtitle: 'BOX BEFORE LAP 5 ENDS OR +30s PENALTY',
        tone: 'warn',
        expiresAt,
      };
    case 'mandatoryPitPenalty':
      return {
        id,
        title: '+30s NO-PIT PENALTY',
        subtitle: 'MANDATORY PIT STOP NOT COMPLETED!',
        tone: 'danger',
        expiresAt,
      };
    case 'pitBoxConfirmed': {
      if (data.isPlayer === false) return null;
      const team = String(data.team || data.teamId || 'GARAGE').toUpperCase();
      return {
        id,
        title: 'BOX THIS LAP CONFIRMED',
        subtitle: `PIT CREW STANDING BY AT ${team}`,
        tone: 'info',
        expiresAt,
      };
    }
    case 'pitSpeeding':
      if (data.isPlayer === false) return null;
      return {
        id,
        title: '+5s PIT LANE SPEEDING',
        subtitle: 'EXCEEDED 80 KM/H ENTRY LINE!',
        tone: 'danger',
        expiresAt,
      };
    case 'pitStopFumble': {
      if (data.isPlayer === false) return null;
      const corner = String(data.corner || 'WHEEL').toUpperCase();
      return {
        id,
        title: 'WHEEL NUT FUMBLE! +1.4s',
        subtitle: `CROSS-THREADED ON ${corner}`,
        tone: 'danger',
        expiresAt,
      };
    }
    case 'pitStopRecord': {
      if (data.isPlayer === false) return null;
      const duration = Number.isFinite(data.duration) ? data.duration : 2.0;
      return {
        id,
        title: 'LIGHTNING PIT STOP!',
        subtitle: `${duration.toFixed(2)}s — WORLD RECORD PACE!`,
        tone: 'purple',
        expiresAt,
      };
    }
    case 'pitStopComplete': {
      if (data.isPlayer === false) return null;
      const duration = Number.isFinite(data.duration) ? data.duration : 2.5;
      const fitted = String(data.compound || snapshot?.pitState?.nextCompound || 'MEDIUM').toUpperCase();
      return {
        id,
        title: 'PIT STOP COMPLETE',
        subtitle: `${duration.toFixed(2)}s · FITTED ${fitted}`,
        tone: 'info',
        expiresAt,
      };
    }
    case 'lightsOut':
      return {
        id,
        title: 'LIGHTS OUT!',
        subtitle: 'AND AWAY WE GO AT SILVERSTONE!',
        tone: 'info',
        expiresAt,
      };
    case 'jumpStart':
      return {
        id,
        title: '+5s JUMP START PENALTY',
        subtitle: 'MOVED BEFORE LIGHTS OUT!',
        tone: 'danger',
        expiresAt,
      };
    case 'fastestLap': {
      const code = data.code || snapshot?.fastestLap?.code || '---';
      const formatted = formatShortLapTime(data.time ?? snapshot?.fastestLap?.time);
      return {
        id,
        title: 'PURPLE FASTEST LAP!',
        subtitle: formatted ? `${code} · ${formatted}` : code,
        tone: 'purple',
        expiresAt,
      };
    }
    case 'finalLap':
      return {
        id,
        title: 'FINAL LAP!',
        subtitle: 'LAST LAP OF THE SILVERSTONE GP!',
        tone: 'warn',
        expiresAt,
      };
    case 'raceFinish': {
      const position = data.position ?? snapshot?.playerPosition ?? 1;
      return {
        id,
        title: 'CHECKERED FLAG!',
        subtitle: `FINISHED P${position}`,
        tone: 'purple',
        expiresAt,
      };
    }
    case 'trackLimitsWarning': {
      const strikes = data.strikes ?? snapshot?.trackLimits?.strikes ?? 1;
      const maxStrikes = data.maxStrikes ?? snapshot?.trackLimits?.maxStrikes ?? 3;
      const cornerName = data.cornerName || snapshot?.cornerName || 'Silverstone';
      return {
        id,
        title: strikes >= 3 ? 'BLACK & WHITE FLAG' : 'TRACK LIMITS WARNING',
        subtitle: `${strikes}/${maxStrikes} · ${cornerName} (LAP DELETED)`,
        tone: strikes >= 3 ? 'danger' : 'warn',
        expiresAt,
      };
    }
    case 'trackLimitsPenalty': {
      const totalPenalty =
        data.totalPenalty ?? data.penaltySeconds ?? snapshot?.trackLimits?.penaltySeconds ?? 5;
      const cornerName = data.cornerName || snapshot?.cornerName || 'Silverstone';
      return {
        id,
        title: '+5s TIME PENALTY',
        subtitle: `TRACK LIMITS (${totalPenalty}s TOTAL) · ${cornerName}`,
        tone: 'danger',
        expiresAt,
      };
    }
    case 'tyreCliff': {
      const comp = String(data.compound || snapshot?.compound || 'soft').toUpperCase();
      return {
        id,
        title: 'TYRE CLIFF WARNING',
        subtitle: `${comp} GRIP DROPPING — BOX SOON!`,
        tone: 'warn',
        expiresAt,
      };
    }
    case 'tyreOverheat': {
      const maxTemp = data.maxTemp ?? snapshot?.tyres?.maxTemp ?? 115;
      return {
        id,
        title: 'TYRES OVERHEATING',
        subtitle: `MAX ${Math.round(maxTemp)}°C — EASE OFF SLIP`,
        tone: 'warn',
        expiresAt,
      };
    }
    case 'ghostSaved': {
      const formatted = formatShortLapTime(data.lapTime ?? snapshot?.lastLapTime);
      return {
        id,
        title: 'PB GHOST SAVED!',
        subtitle: formatted ? `3D GHOST RECORDED · ${formatted}` : '3D PB GHOST ACTIVE',
        tone: 'info',
        expiresAt,
      };
    }
    case 'ghostBeaten': {
      const formatted = formatShortLapTime(data.lapTime ?? snapshot?.lastLapTime);
      return {
        id,
        title: 'PB GHOST BEATEN!',
        subtitle: formatted ? `NEW 3D GHOST · ${formatted}` : 'NEW PERSONAL BEST GHOST',
        tone: 'purple',
        expiresAt,
      };
    }
    case 'lapComplete': {
      const isBest = Boolean(data.isBest);
      const valid = data.valid !== false;
      if (isBest) {
        const formatted = formatShortLapTime(data.lapTime ?? snapshot?.lastLapTime);
        return {
          id,
          title: 'PURPLE PERSONAL BEST!',
          subtitle: formatted ? `NEW BENCHMARK · ${formatted}` : 'NEW FASTEST LAP',
          tone: 'purple',
          expiresAt,
        };
      }
      if (!valid) {
        return {
          id,
          title: 'LAP TIME DELETED',
          subtitle: 'TRACK LIMITS EXCEEDED',
          tone: 'warn',
          expiresAt,
        };
      }
      return null;
    }
    default:
      return null;
  }
}

export function App() {
  const initialUrlCodeRef = useRef('');
  if (typeof window !== 'undefined' && !initialUrlCodeRef.current) {
    const params = new URLSearchParams(window.location.search);
    const raw = params.get('lobby');
    if (raw) initialUrlCodeRef.current = normalizeRoomCode(raw);
  }
  const initialChallengeRef = useRef(undefined);
  if (initialChallengeRef.current === undefined) {
    initialChallengeRef.current =
      typeof window !== 'undefined'
        ? parseChallengeFromSearch(window.location.search)
        : null;
  }
  const initialSettingsRef = useRef(null);
  if (!initialSettingsRef.current) {
    const loaded = loadSettings?.() ?? { ...DEFAULT_SETTINGS };
    if (initialChallengeRef.current && !initialUrlCodeRef.current) {
      loaded.physicsMode =
        initialChallengeRef.current.mode === 'realistic' ? 'realistic' : 'arcade';
    }
    initialSettingsRef.current = loaded;
  }

  const [rivalChallenge, setRivalChallenge] = useState(initialChallengeRef.current);
  const [screen, setScreen] = useState(
    initialUrlCodeRef.current
      ? 'lobby'
      : initialChallengeRef.current
        ? 'menu'
        : 'landing',
  );
  const [raceMode, setRaceMode] = useState('race'); // 'race' | 'time_trial' | 'tutorial' | 'mp_host' | 'mp_client'
  const [sessionMode, setSessionMode] = useState('race'); // 'race' | 'time_trial'
  const [ghostEnabled, setGhostEnabled] = useState(true);
  const [paused, setPaused] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [supportOpen, setSupportOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const [leaderboardOpen, setLeaderboardOpen] = useState(false);
  const [trophyOpen, setTrophyOpen] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(() => !loadPrivacyAccepted());
  const [achievementState, setAchievementState] = useState(() => loadAchievementState());
  const [achievementToastQueue, setAchievementToastQueue] = useState([]);
  const [settings, setSettings] = useState(initialSettingsRef.current);

  const [teamId, setTeamId] = useState('ferrari');
  const [driverSlot, setDriverSlot] = useState(1);
  const [startingCompound, setStartingCompound] = useState('soft');
  const [nextPitCompound, setNextPitCompound] = useState('medium');
  const [difficulty, setDifficulty] = useState('pro');
  const [gridPosition, setGridPosition] = useState(11);
  const [totalLaps, setTotalLaps] = useState(5);
  const [gapMode, setGapMode] = useState('interval');
  const [aeroAuto, setAeroAuto] = useState(true);
  const [cameraMode, setCameraMode] = useState('chase');
  const [resetCounter, setResetCounter] = useState(0);
  const [restartCounter, setRestartCounter] = useState(0);
  const [pitRequestCounter, setPitRequestCounter] = useState(0);
  const [pitLimiterCounter, setPitLimiterCounter] = useState(0);
  const [pitActionCounter, setPitActionCounter] = useState(0);
  const [skipToPodiumCounter, setSkipToPodiumCounter] = useState(0);

  const [playerName, setPlayerName] = useState(() => loadSavedLeaderboardName() || 'Driver');
  const handlePlayerNameChange = useCallback((nextName) => {
    setPlayerName(nextName);
    saveLeaderboardName(nextName);
  }, []);
  const [lobbyState, setLobbyState] = useState(null);
  const [lobbyError, setLobbyError] = useState(null);
  const [hostLostRoomCode, setHostLostRoomCode] = useState('');
  const [createPublicLobby, setCreatePublicLobby] = useState(true);
  const [quickMatchNotice, setQuickMatchNotice] = useState('');
  const [quickMatching, setQuickMatching] = useState(false);
  const [mpHumanSlots, setMpHumanSlots] = useState(null);
  const [mpFillWithAi, setMpFillWithAi] = useState(true);

  const [tutorialState, setTutorialState] = useState(null);
  const [inputSource, setInputSource] = useState('keyboard');
  const [activeDevice, setActiveDevice] = useState('keyboard');
  const [glyphFamily, setGlyphFamily] = useState('keyboard');
  const [mockGlyphOverride, setMockGlyphOverride] = useState(null);
  const [settingsTabIndex, setSettingsTabIndex] = useState(0);

  const [records, setRecords] = useState(() => loadRecords?.() ?? {});
  const [finishSummary, setFinishSummary] = useState(null);
  const [activeRadio, setActiveRadio] = useState(null);
  const [hud, setHud] = useState(INITIAL_HUD);
  const [toasts, setToasts] = useState([]);

  const inputRef = useRef(null);
  const tutorialRef = useRef(null);
  const mpSessionRef = useRef(null);
  const lobbyHostTokenRef = useRef('');
  const activePublicRoomRef = useRef('');
  const toastSeqRef = useRef(0);
  const lastRadioIdRef = useRef(null);
  const lastLightsOnRef = useRef(0);
  const lastCornerResultsRef = useRef([null, null, null, null]);
  const latestHudRef = useRef(INITIAL_HUD);
  const finishSavedRef = useRef(false);
  const pausedRef = useRef(paused);
  const screenRef = useRef(screen);
  const settingsRef = useRef(settings);
  const teamIdRef = useRef(teamId);
  const playerNameRef = useRef(playerName);
  const rivalChallengeRef = useRef(rivalChallenge);
  const achievementStateRef = useRef(achievementState);
  const lastAchLapRef = useRef(1);
  const lastAchStrikesRef = useRef(0);
  const lastAchRadioCountRef = useRef(0);
  pausedRef.current = paused;
  screenRef.current = screen;
  settingsRef.current = settings;
  teamIdRef.current = teamId;
  playerNameRef.current = playerName;
  rivalChallengeRef.current = rivalChallenge;
  achievementStateRef.current = achievementState;

  const handleDismissRivalChallenge = useCallback(() => {
    setRivalChallenge(null);
  }, []);

  const soundEngineRef = useRef(null);
  if (!soundEngineRef.current) {
    soundEngineRef.current = createSoundEngine({
      muted: Boolean(initialSettingsRef.current.muted),
      volume: initialSettingsRef.current.masterVolume ?? 0.55,
    });
  }

  const radioDirectorRef = useRef(null);
  if (!radioDirectorRef.current) {
    const initialDriver = getRosterEntry('ferrari', 1);
    radioDirectorRef.current = createRadioDirector({
      teamId: 'ferrari',
      driverName: initialDriver.driverName,
      driverCode: initialDriver.code,
      frequency: initialSettingsRef.current.radioFrequency || 'normal',
    });
  }

  const selectedEntry = getRosterEntry(teamId, driverSlot);

  // Sync settings to persistence, audio buses, radio frequency, and input controller
  useEffect(() => {
    saveSettings?.(settings);
    const sfx = soundEngineRef.current;
    if (sfx) {
      sfx.setMuted(Boolean(settings.muted));
      if (sfx.setBusVolumes) {
        sfx.setBusVolumes({
          masterVolume: settings.masterVolume,
          engineVolume: settings.engineVolume,
          sfxVolume: settings.sfxVolume,
          radioVolume: settings.radioVolume,
        });
      } else {
        sfx.setVolume(settings.masterVolume);
      }
    }
    radioDirectorRef.current?.setFrequency?.(settings.radioFrequency || 'normal');
    inputRef.current?.setSettings?.(settings);
  }, [settings]);

  // Keep radio director driver metadata synced
  useEffect(() => {
    const entry = getRosterEntry(teamId, driverSlot);
    radioDirectorRef.current?.setDriver({
      teamId,
      driverName: entry.driverName,
      driverCode: entry.code,
    });
  }, [teamId, driverSlot]);

  // Lazy Web Audio unlock + cleanup
  useEffect(() => {
    const handleUnlock = () => soundEngineRef.current?.unlock();
    window.addEventListener('pointerdown', handleUnlock, { passive: true });
    window.addEventListener('keydown', handleUnlock, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', handleUnlock);
      window.removeEventListener('keydown', handleUnlock);
      soundEngineRef.current?.dispose();
      const activeCode = activePublicRoomRef.current;
      const hostToken = lobbyHostTokenRef.current;
      activePublicRoomRef.current = '';
      if (activeCode && hostToken) {
        unregisterPublicLobby(activeCode, { hostToken, keepalive: true }).catch(() => {});
      }
      mpSessionRef.current?.leave?.();
    };
  }, []);

  // Silence continuous engine synth when not driving
  useEffect(() => {
    if ((screen !== 'race' && screen !== 'tutorial') || paused || hud?.racePhase === 'finished') {
      soundEngineRef.current?.updateTelemetry({ paused: true, active: false });
    }
  }, [screen, paused, hud?.racePhase]);

  // Step radio director at ~15Hz while driving
  useEffect(() => {
    if (screen !== 'race' && screen !== 'tutorial') return undefined;
    let lastTs = performance.now();
    const timer = window.setInterval(() => {
      const now = performance.now();
      const dt = Math.min(0.2, Math.max(0.01, (now - lastTs) / 1000));
      lastTs = now;
      if (pausedRef.current || latestHudRef.current?.racePhase === 'finished') return;

      const director = radioDirectorRef.current;
      if (!director) return;
      director.step(dt);
      const next = director.getActiveTransmission();
      const nextId = next?.id ?? null;
      if (nextId !== lastRadioIdRef.current) {
        lastRadioIdRef.current = nextId;
        if (next) {
          soundEngineRef.current?.playRadioSquelch(next.role, next.mood);
        }
      }
      setActiveRadio((prev) => {
        if (!prev && !next) return prev;
        if (prev && next && prev.id === next.id && Math.abs(prev.elapsed - next.elapsed) < 0.04) {
          return prev;
        }
        return next ? { ...next } : null;
      });
    }, 66);
    return () => window.clearInterval(timer);
  }, [screen]);

  const handleUpdateSettings = useCallback((patch) => {
    setSettings((prev) => normalizeSettings({ ...prev, ...patch }));
  }, []);

  const handleResetSettings = useCallback(() => {
    setSettings(normalizeSettings(DEFAULT_SETTINGS));
    resetRecords?.();
    setRecords(loadRecords?.() ?? {});
  }, []);

  const resetRaceUiRefs = useCallback(() => {
    finishSavedRef.current = false;
    setFinishSummary(null);
    setPaused(false);
    setSettingsOpen(false);
    setToasts([]);
    setActiveRadio(null);
    lastRadioIdRef.current = null;
    lastLightsOnRef.current = 0;
    lastCornerResultsRef.current = [null, null, null, null];
    lastAchLapRef.current = 1;
    lastAchStrikesRef.current = 0;
    lastAchRadioCountRef.current = 0;
    radioDirectorRef.current?.reset();
  }, []);

  const applyAchievementEval = useCallback((evalArgs) => {
    const res = evaluateRaceAchievements(evalArgs);
    if (res?.state) {
      achievementStateRef.current = res.state;
      setAchievementState(res.state);
    }
    if (Array.isArray(res?.newlyUnlocked) && res.newlyUnlocked.length > 0) {
      setAchievementToastQueue((prev) => [...prev, ...res.newlyUnlocked]);
      soundEngineRef.current?.playAchievementChime?.();
    }
  }, []);

  const handleEquipBadge = useCallback((badgeId) => {
    const next = equipDriverBadge(badgeId, achievementStateRef.current);
    if (next) {
      achievementStateRef.current = next;
      setAchievementState(next);
    }
  }, []);

  const handleCameraCycle = useCallback(() => {
    setCameraMode((prev) => {
      const idx = CAMERA_MODES.indexOf(prev);
      return CAMERA_MODES[(idx + 1) % CAMERA_MODES.length];
    });
  }, []);

  const handleReset = useCallback(() => {
    setResetCounter((c) => c + 1);
  }, []);

  const handleRestartRace = useCallback(() => {
    resetRaceUiRefs();
    setRestartCounter((c) => c + 1);
  }, [resetRaceUiRefs]);

  const handleStartRace = useCallback(() => {
    const defaultNext = startingCompound === 'soft' ? 'medium' : 'soft';
    setNextPitCompound(defaultNext);
    const isTimeTrial = sessionMode === 'time_trial';
    setRaceMode(isTimeTrial ? 'time_trial' : 'race');
    setMpHumanSlots(null);
    resetRaceUiRefs();
    soundEngineRef.current?.unlock();
    setHud({
      ...INITIAL_HUD,
      compound: startingCompound,
      difficulty,
      totalCars: isTimeTrial ? 1 : 22,
      playerPosition: isTimeTrial ? 1 : gridPosition,
      gridPosition: isTimeTrial ? 1 : gridPosition,
      totalLaps: isTimeTrial ? 999 : totalLaps,
      racePhase: isTimeTrial ? 'racing' : 'countdown',
      lightsOn: 0,
      currentLapValid: true,
      pitState: { ...INITIAL_HUD.pitState, nextCompound: defaultNext },
    });
    setScreen('race');
  }, [sessionMode, startingCompound, difficulty, gridPosition, totalLaps, resetRaceUiRefs]);

  const handleToggleGhost = useCallback(() => {
    setGhostEnabled((v) => !v);
  }, []);

  const handleSubmitTimeTrialPb = useCallback(async () => {
    const snap = latestHudRef.current;
    const bestLap = snap?.bestLapTime;
    const activeMode = settingsRef.current?.physicsMode === 'realistic' ? 'realistic' : 'arcade';
    if (
      Number.isFinite(bestLap) &&
      bestLap >= LEADERBOARD_BOUNDS.lap.min &&
      bestLap <= LEADERBOARD_BOUNDS.lap.max
    ) {
      try {
        const res = await submitLeaderboardScore({
          track: 'silverstone',
          mode: activeMode,
          type: 'lap',
          driverName: sanitizeDriverName(playerNameRef.current || 'Driver'),
          teamId: teamIdRef.current,
          timeSec: bestLap,
        });
        if (res?.ok) {
          const now = Date.now();
          setToasts((prev) => [
            ...prev.filter((item) => item.expiresAt > now),
            {
              id: `tt-pb-submit-${now}-${toastSeqRef.current++}`,
              title: 'PB SUBMITTED TO LEADERBOARD!',
              subtitle: `${formatShortLapTime(bestLap)}${res.rank ? ` · RANK #${res.rank}` : ''}`,
              tone: 'purple',
              expiresAt: now + TOAST_DURATION_MS,
            },
          ].slice(-MAX_VISIBLE_TOASTS));
        }
      } catch {
        // Offline — still open LeaderboardModal so user sees status cleanly
      }
    }
    setLeaderboardOpen(true);
  }, []);

  const handleStartTutorial = useCallback(() => {
    resetRaceUiRefs();
    const t = createTutorialState();
    tutorialRef.current = t;
    setTutorialState({ ...t });
    setRaceMode('tutorial');
    soundEngineRef.current?.unlock();
    setHud({
      ...INITIAL_HUD,
      compound: 'soft',
      totalCars: 1,
      playerPosition: 1,
    });
    setScreen('tutorial');
  }, [resetRaceUiRefs]);

  const handleTutorialUpdate = useCallback((nextTut) => {
    if (!nextTut) return;
    setTutorialState({ ...nextTut });
    if (nextTut.completed && !settingsRef.current.tutorialCompleted) {
      handleUpdateSettings({ tutorialCompleted: true });
    }
  }, [handleUpdateSettings]);

  const handleTutorialSkip = useCallback(() => {
    if (!tutorialRef.current) return;
    skipTutorialStage(tutorialRef.current);
    handleTutorialUpdate(tutorialRef.current);
  }, [handleTutorialUpdate]);

  const handleTutorialGraduate = useCallback(() => {
    handleUpdateSettings({ tutorialCompleted: true });
    resetRaceUiRefs();
    tutorialRef.current = null;
    setTutorialState(null);
    setScreen('menu');
  }, [handleUpdateSettings, resetRaceUiRefs]);

  const handleEnterGarage = useCallback(() => {
    soundEngineRef.current?.unlock();
    setScreen('menu');
  }, []);

  const handleOpenLobby = useCallback(() => {
    soundEngineRef.current?.unlock();
    setLobbyError(null);
    setScreen('lobby');
  }, []);

  const unregisterActivePublicLobby = useCallback(({ keepalive = false } = {}) => {
    const code = activePublicRoomRef.current;
    const hostToken = lobbyHostTokenRef.current;
    activePublicRoomRef.current = '';
    if (!code || !hostToken) return;
    unregisterPublicLobby(code, { hostToken, keepalive }).catch(() => {});
  }, []);

  const handleBackToGarage = useCallback(() => {
    unregisterActivePublicLobby({ keepalive: true });
    setQuickMatchNotice('');
    mpSessionRef.current?.leave?.();
    mpSessionRef.current = null;
    setLobbyState(null);
    setHostLostRoomCode('');
    resetRaceUiRefs();
    soundEngineRef.current?.updateTelemetry({ paused: true, active: false });
    setScreen('menu');
  }, [resetRaceUiRefs, unregisterActivePublicLobby]);

  const handleHome = useCallback(() => {
    unregisterActivePublicLobby({ keepalive: true });
    setQuickMatchNotice('');
    mpSessionRef.current?.leave?.();
    mpSessionRef.current = null;
    setLobbyState(null);
    setHostLostRoomCode('');
    resetRaceUiRefs();
    soundEngineRef.current?.updateTelemetry({ paused: true, active: false });
    setScreen('landing');
  }, [resetRaceUiRefs, unregisterActivePublicLobby]);

  const attachMpSession = useCallback((session, role) => {
    mpSessionRef.current?.leave?.();
    mpSessionRef.current = session;
    setLobbyError(null);
    session.onLobbyChange?.((state) => setLobbyState({ ...state }));
    session.onError?.((err) => setLobbyError(String(err?.message || err)));
    session.onHostDisconnected?.((info) => {
      setHostLostRoomCode(info?.roomCode || session.roomCode || '');
      setLobbyError('Host disconnected from lobby. Rejoin the room or host a new Grand Prix.');
      setScreen('lobby');
      setLobbyState(null);
    });
    session.onRaceStart?.((payload) => {
      setMpHumanSlots(payload?.humanSlots || null);
      setMpFillWithAi(payload?.config?.fillWithAi !== false);
      if (payload?.config?.difficulty) setDifficulty(payload.config.difficulty);
      if (Number.isFinite(payload?.config?.totalLaps)) {
        setTotalLaps(Math.max(1, Math.min(52, Math.round(payload.config.totalLaps))));
      }
      if (payload?.config?.physicsMode === 'realistic' || payload?.config?.physicsMode === 'arcade') {
        handleUpdateSettings({ physicsMode: payload.config.physicsMode });
      }
      if (role === 'host') {
        unregisterActivePublicLobby({ keepalive: true });
      }
      setRaceMode(role === 'host' ? 'mp_host' : 'mp_client');
      resetRaceUiRefs();
      soundEngineRef.current?.unlock();
      setScreen('race');
    });
    setLobbyState(session.getLobbyState());
  }, [handleUpdateSettings, resetRaceUiRefs, unregisterActivePublicLobby]);

  const handleCreateLobby = useCallback((options = {}) => {
    unregisterActivePublicLobby({ keepalive: true });
    setHostLostRoomCode('');
    const isPublic = typeof options?.isPublic === 'boolean' ? options.isPublic : createPublicLobby;
    lobbyHostTokenRef.current = createLobbyHostToken();
    setQuickMatchNotice(typeof options?.notice === 'string' ? options.notice : '');
    const physicsMode = settingsRef.current?.physicsMode === 'realistic' ? 'realistic' : 'arcade';
    const code = generateRoomCode();
    const session = createMultiplayerSession({
      role: 'host',
      roomCode: code,
      playerName,
      teamId,
      driverSlot,
      compound: startingCompound,
      isPublic,
      physicsMode,
    });
    attachMpSession(session, 'host');
  }, [createPublicLobby, playerName, teamId, driverSlot, startingCompound, attachMpSession, unregisterActivePublicLobby]);

  const handleJoinLobby = useCallback((code) => {
    const norm = normalizeRoomCode(code);
    if (!norm || norm.length < 4) {
      setLobbyError('Please enter a valid room code (e.g. BOX-7K2M).');
      return;
    }
    unregisterActivePublicLobby({ keepalive: true });
    setQuickMatchNotice('');
    setHostLostRoomCode('');
    const session = createMultiplayerSession({
      role: 'client',
      roomCode: norm,
      playerName,
      teamId,
      driverSlot,
      compound: startingCompound,
    });
    attachMpSession(session, 'client');
  }, [playerName, teamId, driverSlot, startingCompound, attachMpSession, unregisterActivePublicLobby]);

  const handleQuickMatch = useCallback(async (lobbiesHint = null) => {
    setQuickMatching(true);
    setLobbyError(null);
    const preferredMode = settingsRef.current?.physicsMode === 'realistic' ? 'realistic' : 'arcade';
    try {
      const res = await fetchPublicLobbies({ track: 'silverstone' });
      const list = res?.ok && Array.isArray(res.lobbies)
        ? res.lobbies
        : (Array.isArray(lobbiesHint) ? lobbiesHint : []);
      const best = pickQuickMatchLobby(list, { preferredMode });
      if (best?.roomCode) {
        handleJoinLobby(best.roomCode);
      } else {
        setCreatePublicLobby(true);
        handleCreateLobby({
          isPublic: true,
          notice: 'No open public lobbies found — opened a PUBLIC lobby so other players can Quick Match onto your grid!',
        });
      }
    } catch {
      const fallbackList = Array.isArray(lobbiesHint) ? lobbiesHint : [];
      const best = pickQuickMatchLobby(fallbackList, { preferredMode });
      if (best?.roomCode) {
        handleJoinLobby(best.roomCode);
      } else {
        setCreatePublicLobby(true);
        handleCreateLobby({
          isPublic: true,
          notice: 'No open public lobbies found — opened a PUBLIC lobby so other players can Quick Match onto your grid!',
        });
      }
    } finally {
      setQuickMatching(false);
    }
  }, [handleJoinLobby, handleCreateLobby]);

  const handleLeaveLobby = useCallback(() => {
    unregisterActivePublicLobby({ keepalive: true });
    setQuickMatchNotice('');
    mpSessionRef.current?.leave?.();
    mpSessionRef.current = null;
    setLobbyState(null);
    setLobbyError(null);
    setHostLostRoomCode('');
  }, [unregisterActivePublicLobby]);

  // Host Public Lobby Directory Heartbeat & Cleanup
  useEffect(() => {
    const isHostedPublicLobby =
      mpSessionRef.current?.role === 'host' &&
      Boolean(lobbyState?.roomCode) &&
      lobbyState?.status === 'lobby' &&
      lobbyState?.config?.isPublic === true;

    if (!isHostedPublicLobby) {
      if (activePublicRoomRef.current) {
        unregisterActivePublicLobby({ keepalive: true });
      }
      return undefined;
    }

    const roomCode = lobbyState.roomCode;
    activePublicRoomRef.current = roomCode;
    if (!lobbyHostTokenRef.current) {
      lobbyHostTokenRef.current = createLobbyHostToken();
    }

    const players = Array.isArray(lobbyState.players) ? lobbyState.players : [];
    const hostPlayer =
      players.find((p) => p.isHost) ||
      players.find((p) => p.peerId === lobbyState.hostId) ||
      null;
    const cfg = lobbyState.config || {};

    const sendHeartbeat = () => {
      if (!activePublicRoomRef.current || activePublicRoomRef.current !== roomCode) return;
      heartbeatPublicLobby({
        roomCode,
        hostName: hostPlayer?.name || playerName || 'Driver',
        hostTeamId: hostPlayer?.teamId || teamId || 'ferrari',
        hostToken: lobbyHostTokenRef.current,
        track: 'silverstone',
        physicsMode: cfg.physicsMode === 'realistic' ? 'realistic' : 'arcade',
        difficulty: cfg.difficulty || 'pro',
        totalLaps: Number.isFinite(cfg.totalLaps) ? cfg.totalLaps : 5,
        fillWithAi: cfg.fillWithAi !== false,
        playerCount: Math.max(1, players.length),
        maxPlayers: 8,
        status: 'lobby',
      }).catch(() => {});
    };

    sendHeartbeat();
    const timer = window.setInterval(sendHeartbeat, 15_000);
    const handleUnload = () => {
      unregisterActivePublicLobby({ keepalive: true });
    };
    window.addEventListener('pagehide', handleUnload);
    window.addEventListener('beforeunload', handleUnload);

    return () => {
      window.clearInterval(timer);
      window.removeEventListener('pagehide', handleUnload);
      window.removeEventListener('beforeunload', handleUnload);
    };
  }, [lobbyState, playerName, teamId, unregisterActivePublicLobby]);

  const handleTeamCycle = useCallback(() => {
    setTeamId((prev) => {
      const idx = TEAMS_2026.findIndex((t) => t.id === prev);
      const next = TEAMS_2026[(idx + 1 + TEAMS_2026.length) % TEAMS_2026.length];
      return next ? next.id : 'ferrari';
    });
  }, []);

  const handleTeamSelect = useCallback((nextTeamId) => {
    setTeamId(nextTeamId);
    mpSessionRef.current?.updateLocalPlayer?.({ teamId: nextTeamId });
  }, []);

  const handleDriverSlotSelect = useCallback((slot) => {
    const nextSlot = slot === 2 ? 2 : 1;
    setDriverSlot(nextSlot);
    mpSessionRef.current?.updateLocalPlayer?.({ driverSlot: nextSlot });
  }, []);

  const handleStartingCompoundSelect = useCallback((nextCompound) => {
    if (nextCompound === 'soft' || nextCompound === 'medium' || nextCompound === 'hard') {
      setStartingCompound(nextCompound);
      setNextPitCompound(nextCompound === 'soft' ? 'medium' : 'soft');
      mpSessionRef.current?.updateLocalPlayer?.({ compound: nextCompound });
    }
  }, []);

  const handleNextPitCompoundSelect = useCallback((nextCompound) => {
    if (nextCompound === 'soft' || nextCompound === 'medium' || nextCompound === 'hard') {
      setNextPitCompound(nextCompound);
    }
  }, []);

  const handleDifficultySelect = useCallback((nextDifficulty) => {
    if (nextDifficulty === 'rookie' || nextDifficulty === 'pro' || nextDifficulty === 'chaos') {
      setDifficulty(nextDifficulty);
    }
  }, []);

  const handleGridPositionSelect = useCallback((nextPos) => {
    if (nextPos === 1 || nextPos === 11 || nextPos === 22) {
      setGridPosition(nextPos);
    }
  }, []);

  const handleAeroModeToggle = useCallback(() => setAeroAuto((v) => !v), []);
  const handleGapModeToggle = useCallback(() => setGapMode((p) => (p === 'interval' ? 'leader' : 'interval')), []);
  const handlePauseToggle = useCallback(() => setPaused((p) => !p), []);
  const handlePitRequestToggle = useCallback(() => setPitRequestCounter((c) => c + 1), []);
  const handlePitLimiterToggle = useCallback(() => setPitLimiterCounter((c) => c + 1), []);
  const handlePitAction = useCallback(() => {
    if (latestHudRef.current?.racePhase === 'finishing') {
      setSkipToPodiumCounter((c) => c + 1);
      return;
    }
    setPitActionCounter((c) => c + 1);
  }, []);
  const handleSkipToPodium = useCallback(() => setSkipToPodiumCounter((c) => c + 1), []);
  const handlePhysicsModeSelect = useCallback((modeVal) => {
    handleUpdateSettings({ physicsMode: modeVal === 'realistic' ? 'realistic' : 'arcade' });
  }, [handleUpdateSettings]);
  const handleVolumeChange = useCallback((v) => handleUpdateSettings({ masterVolume: v }), [handleUpdateSettings]);
  const handleGraphicsToggle = useCallback(
    () => handleUpdateSettings({
      graphicsDetail: settingsRef.current.graphicsDetail === 'high' ? 'preview' : 'high',
      graphicsPreset: settingsRef.current.graphicsDetail === 'high' ? 'medium' : 'high',
    }),
    [handleUpdateSettings],
  );
  const handleRacingLineToggle = useCallback(
    () => handleUpdateSettings({ showRacingLine: !(settingsRef.current.showRacingLine !== false) }),
    [handleUpdateSettings],
  );
  const handleMuteToggle = useCallback(
    () => handleUpdateSettings({ muted: !settingsRef.current.muted }),
    [handleUpdateSettings],
  );
  const handleToggleAutoGas = useCallback(
    () => handleUpdateSettings({ touchAutoGas: !(settingsRef.current.touchAutoGas !== false) }),
    [handleUpdateSettings],
  );
  const handlePassByWhoosh = useCallback(
    (pan, spd) => soundEngineRef.current?.playPassByWhoosh?.(pan, spd),
    [],
  );

  const handleManualRadio = useCallback(() => {
    soundEngineRef.current?.unlock();
    const director = radioDirectorRef.current;
    if (!director) return;
    const snap = latestHudRef.current;
    director.triggerManualRadio(buildRadioContext(snap, teamIdRef.current), snap?.raceTime ?? 0);
    const next = director.getActiveTransmission();
    if (next) {
      lastRadioIdRef.current = next.id;
      soundEngineRef.current?.playRadioSquelch(next.role, next.mood);
      setActiveRadio({ ...next });
    }
  }, []);

  const handleTouchInput = useCallback((patch) => {
    inputRef.current?.setTouchInput?.(patch);
  }, []);

  const handleVirtualAction = useCallback((actionName) => {
    soundEngineRef.current?.unlock();
    inputRef.current?.triggerVirtualAction?.(actionName);
  }, []);

  const handleHudUpdate = useCallback((snapshot) => {
    latestHudRef.current = snapshot;
    setHud(snapshot);

    if (snapshot?.racePhase === 'finished' && !finishSavedRef.current && raceMode !== 'tutorial') {
      finishSavedRef.current = true;
      const standings = Array.isArray(snapshot.standings) ? snapshot.standings : [];
      const playerRow = standings.find((r) => r.isPlayer) ?? null;
      const fastestPit =
        snapshot.playerStats?.fastestPitStop ?? snapshot.pitState?.lastStopTime ?? null;
      const saved = saveRaceResult?.({
        bestLapTime: snapshot.bestLapTime ?? playerRow?.bestLapTime ?? null,
        fastestPitStop: fastestPit,
        finishPosition: snapshot.playerPosition ?? playerRow?.position ?? null,
        teamId: playerRow?.teamId ?? 'ferrari',
        driverSlot: playerRow?.carSlot ?? 1,
        difficulty: snapshot.difficulty ?? 'pro',
      });
      if (saved?.records) setRecords(saved.records);
      const radioHistory = radioDirectorRef.current?.getHistory?.() ?? [];
      const awards = computeRaceAwards?.({
        standings,
        playerRow,
        playerStats: snapshot.playerStats ?? {},
        radioHistory,
        rivalChallenge: rivalChallengeRef.current,
      }) ?? [];
      setFinishSummary({
        awards,
        radioHistory,
        newRecords: saved?.newRecords ?? {},
      });

      const bestLap = snapshot.bestLapTime ?? playerRow?.bestLapTime ?? null;
      const challengeLap = rivalChallengeRef.current?.lapSec;
      const rivalBeaten =
        Number.isFinite(challengeLap) &&
        Number.isFinite(bestLap) &&
        bestLap < challengeLap;
      const ghostBeaten = Boolean(snapshot.events?.some((e) => e?.type === 'ghostBeaten'));
      const radioCount = Math.max(snapshot.playerStats?.radioCount ?? 0, radioHistory.length);
      applyAchievementEval({
        snapshot,
        events: snapshot.events ?? [],
        raceMode,
        trackId: snapshot.trackId || 'silverstone',
        weatherMode: settingsRef.current?.weatherMode || snapshot.weatherMode || 'dry',
        rivalBeaten,
        ghostBeaten,
        isRaceFinish: true,
        radioCount,
      });
    } else if (raceMode !== 'tutorial' && snapshot?.racePhase !== 'finished') {
      const hasEvents = Array.isArray(snapshot?.events) && snapshot.events.length > 0;
      const curLap = snapshot?.lap ?? 1;
      const curStrikes = snapshot?.trackLimits?.strikes ?? 0;
      const curRadioCount = Math.max(
        snapshot?.playerStats?.radioCount ?? 0,
        radioDirectorRef.current?.getHistory?.()?.length ?? 0,
      );
      const lapChanged = curLap !== lastAchLapRef.current;
      const strikesChanged = curStrikes !== lastAchStrikesRef.current;
      const radioChanged = curRadioCount !== lastAchRadioCountRef.current;
      const highSpeed = (snapshot?.speedKmh ?? 0) >= 340;
      if (hasEvents || lapChanged || strikesChanged || radioChanged || highSpeed) {
        lastAchLapRef.current = curLap;
        lastAchStrikesRef.current = curStrikes;
        lastAchRadioCountRef.current = curRadioCount;
        applyAchievementEval({
          snapshot,
          events: snapshot?.events ?? [],
          raceMode,
          trackId: snapshot?.trackId || 'silverstone',
          weatherMode: settingsRef.current?.weatherMode || snapshot?.weatherMode || 'dry',
          rivalBeaten: false,
          ghostBeaten: Boolean(snapshot?.events?.some((e) => e?.type === 'ghostBeaten')),
          isRaceFinish: false,
          radioCount: curRadioCount,
        });
      }
    }

    // Input source + DualSense adaptive triggers + rumble haptics
    const ctrl = inputRef.current;
    const liveInput = ctrl?.getInput?.();
    if (liveInput?.activeSource) {
      setInputSource((prev) => (prev === liveInput.activeSource ? prev : liveInput.activeSource));
    }
    if (liveInput?.activeDevice) {
      setActiveDevice((prev) => (prev === liveInput.activeDevice ? prev : liveInput.activeDevice));
    }
    if (liveInput?.glyphFamily) {
      setGlyphFamily((prev) => (prev === liveInput.glyphFamily ? prev : liveInput.glyphFamily));
    }
    ctrl?.updateHaptics?.({
      speedKmh: snapshot?.speedKmh ?? 0,
      throttle: liveInput?.throttle ?? 0,
      brake: liveInput?.brake ?? 0,
      surface: snapshot?.surface ?? 'asphalt',
      slipAngle: snapshot?.slipAngle ?? 0,
      flagSignal: snapshot?.flagSignal ?? 'GREEN',
      wallScraping: Boolean(snapshot?.wallScraping),
      teamColorHex: '#e12d39',
      enabled: Boolean(settingsRef.current.adaptiveTriggersEnabled),
      strength: settingsRef.current.adaptiveTriggerStrength ?? 0.8,
    });

    // Audio synth telemetry & cues
    const sfx = soundEngineRef.current;
    if (sfx) {
      sfx.updateTelemetry({
        rpm: snapshot?.rpm ?? 0.18,
        speedKmh: snapshot?.speedKmh ?? 0,
        gear: snapshot?.gear ?? 1,
        throttle: liveInput?.throttle ?? 0,
        surface: snapshot?.surface ?? 'asphalt',
        wallScraping: Boolean(snapshot?.wallScraping),
        slipAngle: snapshot?.slipAngle ?? 0,
        ersMode: snapshot?.ersMode ?? 'idle',
        paused: pausedRef.current || snapshot?.racePhase === 'finished',
        active: screenRef.current === 'race' || screenRef.current === 'tutorial',
      });

      const lights = snapshot?.lightsOn ?? 0;
      const prevLights = lastLightsOnRef.current;
      if (lights > prevLights && lights >= 1 && lights <= 5) {
        sfx.playStartBeep(false);
      } else if (prevLights === 5 && lights === 0 && snapshot?.racePhase === 'racing') {
        sfx.playStartBeep(true);
      }
      lastLightsOnRef.current = lights;

      const results = snapshot?.pitState?.cornerResults;
      if (Array.isArray(results)) {
        const prevResults = lastCornerResultsRef.current;
        for (let i = 0; i < 4; i += 1) {
          if (results[i] && results[i] !== prevResults[i]) {
            sfx.playWheelGun(results[i]);
          }
        }
        lastCornerResultsRef.current = [...results];
      }
    }

    if (snapshot?.events?.length) {
      const director = radioDirectorRef.current;
      if (director) {
        director.ingestEvents(
          snapshot.events,
          buildRadioContext(snapshot, teamIdRef.current),
          snapshot?.raceTime ?? 0,
        );
        const nextTx = director.getActiveTransmission();
        if (nextTx && nextTx.id !== lastRadioIdRef.current) {
          lastRadioIdRef.current = nextTx.id;
          sfx?.playRadioSquelch(nextTx.role, nextTx.mood);
          setActiveRadio({ ...nextTx });
        }
      }

      if (sfx) {
        for (const evt of snapshot.events) {
          if (evt?.type === 'wallHit' || evt?.type === 'carContact') {
            sfx.playImpact(evt.type === 'wallHit' ? 0.85 : 0.55);
          }
        }
      }

      const now = Date.now();
      const incoming = [];
      for (const evt of snapshot.events) {
        const mapped = mapEventToToast(evt, snapshot, now, toastSeqRef.current++);
        if (mapped) incoming.push(mapped);
      }
      if (incoming.length > 0) {
        setToasts((prev) => {
          const active = prev.filter((item) => item.expiresAt > now);
          return [...active, ...incoming].slice(-MAX_VISIBLE_TOASTS);
        });
      }
    }
  }, [raceMode, applyAchievementEval]);

  useEffect(() => {
    if (achievementToastQueue.length === 0) return undefined;
    const timer = window.setTimeout(() => {
      setAchievementToastQueue((prev) => prev.slice(1));
    }, ACHIEVEMENT_TOAST_DURATION_MS);
    return () => window.clearTimeout(timer);
  }, [achievementToastQueue]);

  useEffect(() => {
    if (toasts.length === 0) return undefined;
    const now = Date.now();
    const earliest = toasts.reduce((m, it) => (it.expiresAt < m ? it.expiresAt : m), Infinity);
    const delay = Math.max(20, earliest - now + 15);
    const timer = window.setTimeout(() => {
      const cutoff = Date.now();
      setToasts((prev) => prev.filter((it) => it.expiresAt > cutoff));
    }, delay);
    return () => window.clearTimeout(timer);
  }, [toasts]);

  // Keep ONE persistent inputController mounted across ALL screens so SettingsModal
  // always detects plugged-in XInput/DirectInput/DualSense pads immediately!
  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.__SILVERSTONE_APP_QA__ = {
        setMockGlyphDevice(device, family) {
          if (!device) {
            setMockGlyphOverride(null);
            return true;
          }
          setMockGlyphOverride({ device, family: family || device });
          return true;
        },
        renderShareCardDataUrl(opts = {}) {
          const model = buildShareCardModel({
            hud: opts.hud ?? latestHudRef.current,
            teamId: opts.teamId ?? teamIdRef.current,
            driverName: opts.driverName ?? playerNameRef.current ?? 'Driver',
            physicsMode: opts.physicsMode ?? settingsRef.current?.physicsMode ?? 'arcade',
            trackId: opts.trackId ?? 'silverstone',
            awards: opts.awards ?? [],
            radioHistory: opts.radioHistory ?? radioDirectorRef.current?.getHistory?.() ?? [],
            rivalChallenge:
              opts.rivalChallenge !== undefined ? opts.rivalChallenge : rivalChallengeRef.current,
            equippedBadge:
              opts.equippedBadge !== undefined
                ? opts.equippedBadge
                : getEquippedBadge(achievementStateRef.current),
          });
          const canvas = renderRaceShareCardCanvas(model);
          return canvas ? canvas.toDataURL('image/png') : null;
        },
        unlockDemoAchievements() {
          const sampleIds = [
            'simply-lovely',
            'lights-out-legend',
            'sub-2s-royalty',
            'ghost-buster',
          ];
          const base = loadAchievementState();
          const nowIso = new Date().toISOString();
          const nextUnlocked = { ...(base.unlocked || {}) };
          for (const id of sampleIds) {
            if (!nextUnlocked[id]) {
              nextUnlocked[id] = { unlockedAt: nowIso };
            }
          }
          const updated = {
            ...base,
            unlocked: nextUnlocked,
          };
          saveAchievementState(updated);
          const equipped = equipDriverBadge('simply-lovely', updated) || updated;
          achievementStateRef.current = equipped;
          setAchievementState(equipped);
          const featured =
            ACHIEVEMENTS.find((a) => a.id === 'simply-lovely') || ACHIEVEMENTS[0] || null;
          if (featured) {
            setAchievementToastQueue([featured]);
            soundEngineRef.current?.playAchievementChime?.();
          }
          return {
            unlockedCount: Object.keys(equipped.unlocked || {}).length,
            equippedBadgeId: equipped.equippedBadgeId ?? null,
          };
        },
      };
    }
    return () => {
      if (typeof window !== 'undefined' && window.__SILVERSTONE_APP_QA__) {
        delete window.__SILVERSTONE_APP_QA__;
      }
    };
  }, []);

  useEffect(() => {
    const controller = createInputController({
      onCameraCycle: handleCameraCycle,
      onReset: handleReset,
      onCompoundSelect: handleNextPitCompoundSelect,
      onAeroModeToggle: handleAeroModeToggle,
      onGapModeToggle: handleGapModeToggle,
      onPauseToggle: handlePauseToggle,
      onPitRequestToggle: handlePitRequestToggle,
      onPitLimiterToggle: handlePitLimiterToggle,
      onPitAction: handlePitAction,
      onManualRadio: handleManualRadio,
      onMuteToggle: handleMuteToggle,
    });
    controller.setSettings?.(settingsRef.current);
    controller.setRaceKeysEnabled?.(
      (screenRef.current === 'race' || screenRef.current === 'tutorial') &&
        !pausedRef.current &&
        !settingsOpen &&
        !feedbackOpen &&
        !supportOpen &&
        !infoOpen &&
        !leaderboardOpen &&
        !trophyOpen &&
        !privacyOpen,
    );
    inputRef.current = controller;
    return () => {
      controller.dispose();
      if (inputRef.current === controller) inputRef.current = null;
    };
  }, [
    handleCameraCycle,
    handleReset,
    handleNextPitCompoundSelect,
    handleAeroModeToggle,
    handleGapModeToggle,
    handlePauseToggle,
    handlePitRequestToggle,
    handlePitLimiterToggle,
    handlePitAction,
    handleManualRadio,
    handleMuteToggle,
  ]);

  useEffect(() => {
    inputRef.current?.setRaceKeysEnabled?.(
      (screen === 'race' || screen === 'tutorial') &&
        !paused &&
        !settingsOpen &&
        !feedbackOpen &&
        !supportOpen &&
        !infoOpen &&
        !leaderboardOpen &&
        !trophyOpen &&
        !privacyOpen,
    );
  }, [screen, paused, settingsOpen, feedbackOpen, supportOpen, infoOpen, leaderboardOpen, trophyOpen, privacyOpen]);

  const inMenuNav =
    !privacyOpen &&
    (trophyOpen ||
      leaderboardOpen ||
      infoOpen ||
      supportOpen ||
      feedbackOpen ||
      settingsOpen ||
      paused ||
      screen === 'landing' ||
      screen === 'menu' ||
      screen === 'lobby' ||
      hud?.racePhase === 'finished');

  const handleMenuBack = useCallback(() => {
    if (trophyOpen) {
      setTrophyOpen(false);
    } else if (leaderboardOpen) {
      setLeaderboardOpen(false);
    } else if (infoOpen) {
      setInfoOpen(false);
    } else if (supportOpen) {
      setSupportOpen(false);
    } else if (feedbackOpen) {
      setFeedbackOpen(false);
    } else if (settingsOpen) {
      setSettingsOpen(false);
    } else if (paused) {
      setPaused(false);
    } else if (screen === 'lobby') {
      if (lobbyState?.roomCode) handleLeaveLobby();
      else handleHome();
    } else if (screen === 'menu') {
      handleHome();
    }
  }, [trophyOpen, leaderboardOpen, infoOpen, supportOpen, feedbackOpen, settingsOpen, paused, screen, lobbyState, handleLeaveLobby, handleHome]);

  const handleMenuTabPrev = useCallback(() => {
    if (settingsOpen) {
      setSettingsTabIndex((i) => (i + 3) % 4);
    }
  }, [settingsOpen]);

  const handleMenuTabNext = useCallback(() => {
    if (settingsOpen) {
      setSettingsTabIndex((i) => (i + 1) % 4);
    }
  }, [settingsOpen]);

  const menuNav = useGamepadMenuNav({
    enabled: inMenuNav,
    inputController: inputRef.current,
    onBack: handleMenuBack,
    onTabPrev: handleMenuTabPrev,
    onTabNext: handleMenuTabNext,
  });

  const resolvedDevice = mockGlyphOverride?.device || activeDevice;
  const resolvedFamily = mockGlyphOverride?.family || glyphFamily;
  const showMenuGlyphBar = inMenuNav && (menuNav.controllerActive || Boolean(mockGlyphOverride));

  const settingsModalEl = settingsOpen ? (
    <SettingsModal
      settings={settings}
      inputController={inputRef.current}
      controlledTabIndex={settingsTabIndex}
      onTabChange={setSettingsTabIndex}
      onUpdateSettings={handleUpdateSettings}
      onResetDefaults={handleResetSettings}
      onOpenFeedback={() => setFeedbackOpen(true)}
      onOpenSupport={() => setSupportOpen(true)}
      onClose={() => setSettingsOpen(false)}
    />
  ) : null;

  const feedbackModalEl = feedbackOpen ? (
    <FeedbackModal
      open={feedbackOpen}
      onClose={() => setFeedbackOpen(false)}
      diagnosticsContext={{
        appVersion: SITE_CONFIG?.app?.version || '0.13.0',
        physicsMode: settings.physicsMode || 'arcade',
        screen,
        glyphFamily: resolvedFamily,
      }}
    />
  ) : null;

  const supportModalEl = supportOpen ? (
    <SupportModal
      open={supportOpen}
      onClose={() => setSupportOpen(false)}
    />
  ) : null;

  const infoModalEl = infoOpen ? (
    <InfoLegalModal
      open={infoOpen}
      onClose={() => setInfoOpen(false)}
      onDataCleared={() => setAchievementState(loadAchievementState())}
    />
  ) : null;

  const leaderboardModalEl = leaderboardOpen ? (
    <LeaderboardModal
      open={leaderboardOpen}
      initialMode={settings.physicsMode || 'arcade'}
      initialType="lap"
      highlightDriverName={playerName}
      onClose={() => setLeaderboardOpen(false)}
    />
  ) : null;

  const trophyModalEl = trophyOpen ? (
    <TrophyRoomModal
      open={trophyOpen}
      achievementState={achievementState}
      onEquipBadge={handleEquipBadge}
      onClose={() => setTrophyOpen(false)}
    />
  ) : null;

  const activeAchievementToast = achievementToastQueue[0] ?? null;
  const achievementToastEl = activeAchievementToast ? (
    <AchievementToast achievement={activeAchievementToast} />
  ) : null;

  const equippedBadge = getEquippedBadge(achievementState);
  const unlockedTrophyCount = Object.keys(achievementState?.unlocked || {}).filter(
    (k) => Boolean(achievementState?.unlocked?.[k]),
  ).length;

  const privacyGateEl = privacyOpen ? (
    <PrivacyConsentGate
      open={privacyOpen}
      onComplete={() => setPrivacyOpen(false)}
    />
  ) : null;

  const menuGlyphBarEl = showMenuGlyphBar ? (
    <ControllerMenuBar
      family={mockGlyphOverride?.family || menuNav.glyphFamily}
      showTabs={settingsOpen}
    />
  ) : null;

  if (screen === 'landing') {
    return (
      <>
        <LandingPage
          teamId={teamId}
          driverSlot={driverSlot}
          compound={startingCompound}
          settings={settings}
          onEnterGarage={handleEnterGarage}
          onOpenLobby={handleOpenLobby}
          onStartTutorial={handleStartTutorial}
          onOpenSettings={() => setSettingsOpen(true)}
          onOpenFeedback={() => setFeedbackOpen(true)}
          onOpenSupport={() => setSupportOpen(true)}
          onOpenInfo={() => setInfoOpen(true)}
          onOpenLeaderboard={() => setLeaderboardOpen(true)}
          onOpenTrophies={() => setTrophyOpen(true)}
          unlockedTrophyCount={unlockedTrophyCount}
        />
        {achievementToastEl}
        {settingsModalEl}
        {feedbackModalEl}
        {supportModalEl}
        {infoModalEl}
        {leaderboardModalEl}
        {trophyModalEl}
        {privacyGateEl}
        {menuGlyphBarEl}
      </>
    );
  }

  if (screen === 'lobby') {
    return (
      <>
        <MultiplayerLobby
          lobbyState={lobbyState}
          localPeerId={mpSessionRef.current?.getSelfId?.() || null}
          initialRoomCode={initialUrlCodeRef.current}
          playerName={playerName}
          teamId={teamId}
          driverSlot={driverSlot}
          compound={startingCompound}
          error={lobbyError}
          hostLostRoomCode={hostLostRoomCode}
          createPublicLobby={createPublicLobby}
          onCreatePublicLobbyChange={setCreatePublicLobby}
          quickMatching={quickMatching}
          quickMatchNotice={quickMatchNotice}
          onDismissQuickMatchNotice={() => setQuickMatchNotice('')}
          onQuickMatch={handleQuickMatch}
          onRejoinLobby={handleJoinLobby}
          onPlayerNameChange={handlePlayerNameChange}
          onTeamChange={handleTeamSelect}
          onDriverSlotChange={handleDriverSlotSelect}
          onCompoundChange={handleStartingCompoundSelect}
          onCreateLobby={handleCreateLobby}
          onJoinLobby={handleJoinLobby}
          onToggleReady={() => {
            const p = lobbyState?.players?.find((x) => x.peerId === mpSessionRef.current?.getSelfId?.());
            mpSessionRef.current?.updateLocalPlayer?.({ ready: !p?.ready });
          }}
          onUpdateConfig={(patch) => mpSessionRef.current?.updateLobbyConfig?.(patch)}
          onStartRace={() => mpSessionRef.current?.startRace?.()}
          onLeaveLobby={handleLeaveLobby}
          onBackHome={handleHome}
        />
        {achievementToastEl}
        {settingsModalEl}
        {feedbackModalEl}
        {supportModalEl}
        {infoModalEl}
        {leaderboardModalEl}
        {trophyModalEl}
        {privacyGateEl}
        {menuGlyphBarEl}
      </>
    );
  }

  if (screen === 'menu') {
    return (
      <>
        <PreRaceMenu
          teamId={teamId}
          driverSlot={driverSlot}
          compound={startingCompound}
          difficulty={difficulty}
          gridPosition={gridPosition}
          totalLaps={totalLaps}
          physicsMode={settings.physicsMode || 'arcade'}
          sessionMode={sessionMode}
          showRacingLine={settings.showRacingLine !== false}
          rivalChallenge={rivalChallenge}
          onDismissRivalChallenge={handleDismissRivalChallenge}
          onTeamSelect={handleTeamSelect}
          onDriverSlotSelect={handleDriverSlotSelect}
          onCompoundSelect={handleStartingCompoundSelect}
          onDifficultySelect={handleDifficultySelect}
          onGridPositionSelect={handleGridPositionSelect}
          onTotalLapsChange={(laps) => setTotalLaps(Math.max(1, Math.min(52, Math.round(Number(laps) || 5))))}
          onPhysicsModeSelect={handlePhysicsModeSelect}
          onSessionModeChange={setSessionMode}
          onRacingLineToggle={handleRacingLineToggle}
          onBackHome={handleHome}
          onOpenSettings={() => setSettingsOpen(true)}
          onStartRace={handleStartRace}
        />
        {achievementToastEl}
        {settingsModalEl}
        {feedbackModalEl}
        {supportModalEl}
        {infoModalEl}
        {leaderboardModalEl}
        {trophyModalEl}
        {privacyGateEl}
        {menuGlyphBarEl}
      </>
    );
  }

  return (
    <main
      style={{
        width: '100vw',
        height: '100dvh',
        position: 'relative',
        overflow: 'hidden',
        background: '#b8c9cf',
      }}
    >
      <SilverstoneWorld
        teamId={teamId}
        driverSlot={driverSlot}
        startingCompound={startingCompound}
        nextPitCompound={nextPitCompound}
        aeroAuto={aeroAuto}
        difficulty={difficulty}
        playerGridPosition={gridPosition}
        totalLaps={totalLaps}
        paused={paused}
        cameraMode={cameraMode}
        graphicsDetail={settings.graphicsDetail}
        physicsMode={settings.physicsMode || 'arcade'}
        settings={settings}
        mode={raceMode}
        ghostEnabled={ghostEnabled}
        mpSession={mpSessionRef.current}
        tutorialRef={tutorialRef}
        onTutorialUpdate={handleTutorialUpdate}
        humanSlots={mpHumanSlots}
        fillWithAi={mpFillWithAi}
        resetCounter={resetCounter}
        restartCounter={restartCounter}
        pitRequestCounter={pitRequestCounter}
        pitLimiterCounter={pitLimiterCounter}
        pitActionCounter={pitActionCounter}
        skipToPodiumCounter={skipToPodiumCounter}
        activeComicCue={activeRadio?.cueType ?? null}
        inputRef={inputRef}
        onHudUpdate={handleHudUpdate}
        onPassByWhoosh={handlePassByWhoosh}
      />
      <BroadcastHud
        hud={hud}
        teamId={teamId}
        driverNumber={selectedEntry.number}
        tCamColor={selectedEntry.tCamColor}
        nextPitCompound={nextPitCompound}
        aeroAuto={aeroAuto}
        cameraMode={cameraMode}
        gapMode={gapMode}
        paused={paused}
        muted={settings.muted}
        volume={settings.masterVolume}
        graphicsDetail={settings.graphicsDetail}
        settings={settings}
        mode={raceMode}
        ghostEnabled={ghostEnabled}
        tutorialState={tutorialState}
        inputSource={inputSource}
        activeDevice={resolvedDevice}
        glyphFamily={resolvedFamily}
        activeRadio={activeRadio}
        toasts={toasts}
        rivalChallenge={rivalChallenge}
        onToggleGhost={handleToggleGhost}
        onSubmitTimeTrialPb={handleSubmitTimeTrialPb}
        onVolumeChange={handleVolumeChange}
        onGraphicsToggle={handleGraphicsToggle}
        onRacingLineToggle={handleRacingLineToggle}
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenSupport={() => setSupportOpen(true)}
        onManualRadio={handleManualRadio}
        onMuteToggle={handleMuteToggle}
        onCameraCycle={handleCameraCycle}
        onReset={handleReset}
        onRestartRace={handleRestartRace}
        onBackToGarage={handleBackToGarage}
        onHome={handleHome}
        onPauseToggle={handlePauseToggle}
        onGapModeToggle={handleGapModeToggle}
        onCompoundSelect={handleNextPitCompoundSelect}
        onAeroModeToggle={handleAeroModeToggle}
        onPitRequestToggle={handlePitRequestToggle}
        onPitLimiterToggle={handlePitLimiterToggle}
        onPitAction={handlePitAction}
        onSkipToPodium={handleSkipToPodium}
        onTouchInput={handleTouchInput}
        onVirtualAction={handleVirtualAction}
        onToggleAutoGas={handleToggleAutoGas}
        onTutorialSkip={handleTutorialSkip}
        onTutorialNext={handleTutorialSkip}
        onTutorialGraduate={handleTutorialGraduate}
      />
      {hud?.racePhase === 'finished' && (
        <FinishOverlay
          hud={hud}
          teamId={teamId}
          physicsMode={settings.physicsMode || 'arcade'}
          playerName={playerName}
          onPlayerNameChange={handlePlayerNameChange}
          awards={finishSummary?.awards ?? []}
          radioHistory={finishSummary?.radioHistory ?? []}
          newRecords={finishSummary?.newRecords ?? {}}
          rivalChallenge={rivalChallenge}
          equippedBadge={equippedBadge}
          onDismissRivalChallenge={handleDismissRivalChallenge}
          onRaceAgain={handleRestartRace}
          onTeamGarage={handleBackToGarage}
          onHome={handleHome}
          onOpenSettings={() => setSettingsOpen(true)}
          onOpenFeedback={() => setFeedbackOpen(true)}
          onOpenSupport={() => setSupportOpen(true)}
          onOpenLeaderboard={() => setLeaderboardOpen(true)}
        />
      )}
      {achievementToastEl}
      {settingsModalEl}
      {feedbackModalEl}
      {supportModalEl}
      {infoModalEl}
      {leaderboardModalEl}
      {trophyModalEl}
      {privacyGateEl}
      {menuGlyphBarEl}
    </main>
  );
}

export default App;
