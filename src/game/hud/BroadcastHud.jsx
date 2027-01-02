import React from 'react';
import { getTeamPalette } from '../../borrowed/vehicle/liveries2026.js';
import { HUD_FONT, INK } from './hudTheme.js';
import { useViewport } from './useViewport.js';
import { RaceBannerOverlays, TopLeftRaceBadge, TopRightActionsBar } from './RaceBanner.jsx';
import { StandingsTower } from './StandingsTower.jsx';
import { TrackMiniMap } from './TrackMiniMap.jsx';
import { TelemetryCluster } from './TelemetryCluster.jsx';
import { PitStopOverlay } from './PitStopOverlay.jsx';
import { PauseOverlay } from './PauseOverlay.jsx';
import { TeamRadioCard } from './TeamRadioCard.jsx';
import { TouchControlsOverlay } from './TouchControlsOverlay.jsx';
import { TutorialOverlay } from './TutorialOverlay.jsx';
import { DrivingControlBar } from './ControlGlyphs.jsx';
import { RivalChallengeBanner } from './RivalChallengeBanner.jsx';
import { DARK_PANEL, cardStyle, unskewStyle } from './hudTheme.js';

export function BroadcastHud({
  hud,
  teamId = 'ferrari',
  driverNumber = 16,
  tCamColor,
  nextPitCompound = 'medium',
  aeroAuto = true,
  cameraMode = 'chase',
  gapMode = 'interval',
  paused = false,
  muted = false,
  volume = 0.55,
  graphicsDetail = 'preview',
  settings,
  mode = 'race',
  tutorialState = null,
  inputSource = 'keyboard',
  activeDevice = 'keyboard',
  glyphFamily = 'keyboard',
  activeRadio = null,
  toasts = [],
  rivalChallenge = null,
  onVolumeChange,
  onGraphicsToggle,
  onRacingLineToggle,
  onOpenSettings,
  onOpenSupport,
  onManualRadio,
  onMuteToggle,
  onCameraCycle,
  onReset,
  onRestartRace,
  onBackToGarage,
  onHome,
  onPauseToggle,
  onGapModeToggle,
  onCompoundSelect,
  onAeroModeToggle,
  onPitRequestToggle,
  onPitLimiterToggle,
  onPitAction,
  onSkipToPodium,
  onTouchInput,
  onVirtualAction,
  onToggleAutoGas,
  onTutorialSkip,
  onTutorialNext,
  onTutorialGraduate,
}) {
  const vp = useViewport();
  const [prefersReducedMotion, setPrefersReducedMotion] = React.useState(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return Boolean(window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  });
  React.useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e) => setPrefersReducedMotion(Boolean(e.matches));
    if (mq.addEventListener) mq.addEventListener('change', onChange);
    else if (mq.addListener) mq.addListener(onChange);
    return () => {
      if (mq.removeEventListener) mq.removeEventListener('change', onChange);
      else if (mq.removeListener) mq.removeListener(onChange);
    };
  }, []);
  const palette = getTeamPalette(teamId);
  const standings = Array.isArray(hud?.standings) ? hud.standings : [];
  const racePhase = hud?.racePhase ?? 'racing';
  const lightsOn = Math.max(0, Math.min(5, hud?.lightsOn ?? 0));
  const lightsOutFlash = Boolean(hud?.lightsOutFlash);
  const playerRow = standings.find((r) => r.isPlayer) ?? null;
  const playerPosition = hud?.playerPosition ?? playerRow?.position ?? 11;
  const fieldSize = hud?.totalCars ?? (standings.length > 0 ? standings.length : 22);
  const miniMapCars = Array.isArray(hud?.miniMapCars) ? hud.miniMapCars : [];
  const pitState = hud?.pitState ?? null;

  const touchMode = settings?.touchControlsMode ?? 'auto';
  const showTouchControls =
    touchMode === 'on' || (touchMode !== 'off' && vp.isTouch);
  const showMiniMap = settings?.showMiniMap !== false && !vp.isPortrait;
  const speedUnit = settings?.speedUnit === 'mph' ? 'mph' : 'kmh';
  const radioPortraitMode = settings?.radioPortraitMode || '3d_lite';
  const isCompact = vp.isCompact || vp.isPortrait;

  const speedKmh = hud?.speedKmh ?? 0;
  const ersDeploying = hud?.ersMode === 'deploy';
  const speedVignetteAlpha = prefersReducedMotion || paused
    ? 0
    : Math.min(
        0.58,
        Math.max(
          speedKmh > 285 ? ((speedKmh - 285) / 65) * 0.42 : 0,
          ersDeploying ? 0.24 : 0,
        ),
      );
  const perf = hud?.perf;

  if (racePhase === 'finished') {
    return null;
  }

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        pointerEvents: 'none',
        userSelect: 'none',
        zIndex: 20,
        paddingTop: `calc(${isCompact ? 10 : 14}px + env(safe-area-inset-top, 0px))`,
        paddingBottom: `calc(${isCompact ? 10 : 14}px + env(safe-area-inset-bottom, 0px))`,
        paddingLeft: `calc(${isCompact ? 10 : 18}px + env(safe-area-inset-left, 0px))`,
        paddingRight: `calc(${isCompact ? 10 : 18}px + env(safe-area-inset-right, 0px))`,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        fontFamily: HUD_FONT,
        fontVariantNumeric: 'tabular-nums',
      }}
    >
      <style>{`
        @keyframes f1HudHarvestPulse {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.45; }
        }
        @keyframes f1LightsOutPop {
          0% { transform: translateX(-50%) scale(0.92); opacity: 0; }
          15% { transform: translateX(-50%) scale(1.04); opacity: 1; }
          100% { transform: translateX(-50%) scale(1); opacity: 1; }
        }
      `}</style>

      {/* Dynamic Speed-Tunnel Vignette (skipped when prefers-reduced-motion) */}
      {speedVignetteAlpha > 0.01 && (
        <div
          aria-hidden="true"
          data-testid="speed-tunnel-vignette"
          style={{
            position: 'fixed',
            inset: 0,
            pointerEvents: 'none',
            zIndex: 19,
            background: `radial-gradient(ellipse at center, rgba(10,14,20,0) 52%, rgba(10,14,20,${speedVignetteAlpha.toFixed(3)}) 100%)`,
            transition: 'background 90ms linear',
          }}
        />
      )}

      {/* Optional FPS / Frame-Time Perf Overlay Pill */}
      {settings?.showPerfOverlay && perf && (
        <div
          data-testid="perf-overlay-pill"
          style={{
            position: 'fixed',
            top: `calc(${isCompact ? 48 : 54}px + env(safe-area-inset-top, 0px))`,
            right: `calc(${isCompact ? 10 : 18}px + env(safe-area-inset-right, 0px))`,
            zIndex: 31,
            pointerEvents: 'none',
            ...cardStyle,
            background: 'rgba(18, 23, 30, 0.88)',
            color: '#cbd5e1',
            padding: '2.5px 9px',
            fontSize: '10px',
            fontWeight: 900,
            letterSpacing: '0.06em',
          }}
        >
          <span style={{ ...unskewStyle, display: 'inline-block' }}>
            {Math.round(perf.fps ?? 0)} FPS · {Number(perf.emaMs ?? 0).toFixed(1)}ms · {Number(perf.dpr ?? 1).toFixed(2)}x
          </span>
        </div>
      )}

      {/* Subtle Rearview Indicator Pill when Look Back is held */}
      {hud?.lookBack && racePhase !== 'finished' && !paused && (
        <div
          data-testid="rearview-pill"
          style={{
            position: 'fixed',
            top: '20px',
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 31,
            pointerEvents: 'none',
          }}
        >
          <div
            style={{
              ...cardStyle,
              background: DARK_PANEL,
              color: '#38bdf8',
              padding: '3px 14px',
              border: `2.5px solid #38bdf8`,
            }}
          >
            <span style={{ ...unskewStyle, display: 'inline-block', fontSize: '11px', fontWeight: 900, letterSpacing: '0.16em' }}>
              ◀ REARVIEW
            </span>
          </div>
        </div>
      )}

      {/* Top-Center Live Rival Challenge Telemetry Pill (hidden during tutorial) */}
      {mode !== 'tutorial' && rivalChallenge && (
        <RivalChallengeBanner
          variant="hud"
          challenge={rivalChallenge}
          playerBestLapSec={hud?.bestLapTime ?? null}
          isPortrait={vp.isPortrait}
        />
      )}

      {/* Top-Center 5-Red-Lights Countdown, Checkered Cooldown & FIA Race Control Toasts */}
      {mode !== 'tutorial' && (
        <RaceBannerOverlays
          racePhase={racePhase}
          lightsOn={lightsOn}
          lightsOutFlash={lightsOutFlash}
          toasts={toasts}
          isPortrait={vp.isPortrait}
          activeDevice={activeDevice || inputSource}
          glyphFamily={glyphFamily}
          finishedCount={hud?.finishedCount ?? 0}
          fieldSize={fieldSize}
          playerPosition={playerPosition}
          penaltySeconds={hud?.trackLimits?.penaltySeconds ?? 0}
          onSkipToPodium={onSkipToPodium}
        />
      )}

      {/* Driving School Coach Card */}
      {mode === 'tutorial' && !paused && (
        <TutorialOverlay
          tutorialState={tutorialState}
          inputSource={inputSource}
          isCompact={isCompact}
          onSkipStage={onTutorialSkip}
          onNextStage={onTutorialNext}
          onGraduate={onTutorialGraduate}
        />
      )}

      {/* Persistent Team Radio Card with Live 3D Emotion Portrait (never unmounts WebGL!) */}
      <TeamRadioCard
        transmission={paused ? null : activeRadio}
        driverNumber={driverNumber}
        tCamColor={tCamColor}
        radioPortraitMode={radioPortraitMode}
        compact={isCompact}
      />

      {/* Lower-Center Interactive 4-Corner Wheel-Gun Pit Stop Mini-Game */}
      {!paused && (
        <PitStopOverlay
          pitState={pitState}
          palette={palette}
          onPitAction={onPitAction}
        />
      )}

      {/* TOP BAR */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px' }}>
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '6px',
            alignItems: 'flex-start',
            transform: vp.isPortrait ? 'scale(0.84)' : 'none',
            transformOrigin: 'top left',
          }}
        >
          <TopLeftRaceBadge
            hud={hud}
            palette={palette}
            fieldSize={fieldSize}
            playerPosition={playerPosition}
          />
          {mode !== 'tutorial' && (
            <StandingsTower
              standings={standings}
              gapMode={gapMode}
              flagSignal={hud?.flagSignal ?? 'GREEN'}
              isPortrait={vp.isPortrait}
              compactHeight={vp.height < 500}
              onGapModeToggle={onGapModeToggle}
            />
          )}
        </div>

        {!showTouchControls && (
          <TopRightActionsBar
            aeroAuto={aeroAuto}
            cameraMode={cameraMode}
            muted={muted}
            activeDevice={activeDevice || inputSource}
            glyphFamily={glyphFamily}
            onManualRadio={onManualRadio}
            onMuteToggle={onMuteToggle}
            onPauseToggle={onPauseToggle}
            onRestartRace={onRestartRace}
            onAeroModeToggle={onAeroModeToggle}
            onCameraCycle={onCameraCycle}
            onReset={onReset}
          />
        )}
      </div>

      {/* BOTTOM BAR */}
      {!showTouchControls && (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: '16px' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', alignItems: 'flex-start' }}>
            {showMiniMap && <TrackMiniMap miniMapCars={miniMapCars} />}
            <DrivingControlBar
              activeDevice={activeDevice || inputSource}
              glyphFamily={glyphFamily}
            />
          </div>

          <TelemetryCluster
            hud={hud}
            palette={palette}
            nextPitCompound={nextPitCompound}
            pitState={pitState}
            physicsMode={settings?.physicsMode || 'arcade'}
            speedUnit={speedUnit}
            compact={isCompact}
            onCompoundSelect={onCompoundSelect}
            onPitRequestToggle={onPitRequestToggle}
            onPitLimiterToggle={onPitLimiterToggle}
          />
        </div>
      )}

      {/* Multi-Touch Mobile Controls Overlay */}
      {showTouchControls && !paused && (
        <TouchControlsOverlay
          steerStyle={settings?.touchSteerStyle || 'buttons'}
          isPortrait={vp.isPortrait}
          pitPhase={pitState?.phase ?? 'none'}
          ersActive={hud?.ersMode === 'deploy'}
          pitRequested={Boolean(pitState?.pitRequested)}
          limiterOn={Boolean(pitState?.limiterOn)}
          autoGas={settings?.touchAutoGas !== false}
          onToggleAutoGas={onToggleAutoGas}
          onTouchInput={onTouchInput}
          onVirtualAction={onVirtualAction}
        />
      )}

      {/* PAUSE OVERLAY */}
      {paused && (
        <PauseOverlay
          palette={palette}
          aeroAuto={aeroAuto}
          cameraMode={cameraMode}
          volume={volume}
          muted={muted}
          graphicsDetail={graphicsDetail}
          showRacingLine={settings?.showRacingLine !== false}
          onVolumeChange={onVolumeChange}
          onMuteToggle={onMuteToggle}
          onGraphicsToggle={onGraphicsToggle}
          onRacingLineToggle={onRacingLineToggle}
          onOpenSettings={onOpenSettings}
          onOpenSupport={onOpenSupport}
          onResume={onPauseToggle}
          onRestartRace={onRestartRace}
          onBackToGarage={onBackToGarage}
          onHome={onHome}
          onCameraCycle={onCameraCycle}
          onAeroModeToggle={onAeroModeToggle}
        />
      )}
    </div>
  );
}

export default BroadcastHud;
