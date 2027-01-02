import React from 'react';
import { CAMERA_LABELS } from '../scene/CameraRig.js';
import { ControlGlyph } from './ControlGlyphs.jsx';
import {
  DARK_PANEL,
  INK,
  PANEL_BG,
  SECTOR_COLORS,
  TOAST_TONES,
  cardStyle,
  formatLapTime,
  formatSectorTime,
  getSafeColorOnDark,
  unskewStyle,
} from './hudTheme.js';

export function TopLeftRaceBadge({ hud, palette, fieldSize = 22, playerPosition = 11, mode = 'race' }) {
  const isTimeTrial = mode === 'time_trial';
  const lap = hud?.lap ?? 1;
  const totalLaps = hud?.totalLaps ?? 5;
  const displayLap = isTimeTrial ? Math.max(1, lap) : Math.min(lap, totalLaps);
  const lapTime = hud?.lapTime ?? 0;
  const bestLapTime = hud?.bestLapTime ?? null;
  const cornerName = (hud?.cornerName || 'Silverstone GP').toUpperCase();

  const pitState = hud?.pitState;
  const pitRequested = Boolean(pitState?.pitRequested);
  const limiterOn = Boolean(pitState?.limiterOn);

  const trackLimits = hud?.trackLimits;
  const lapInvalid = Boolean(trackLimits?.lapInvalid);
  const strikes = trackLimits?.strikes ?? 0;
  const maxStrikes = trackLimits?.maxStrikes ?? 3;
  const penaltySeconds = trackLimits?.penaltySeconds ?? 0;
  const blackWhiteFlag = Boolean(trackLimits?.blackWhiteFlag);
  const showTrackLimitsStrip = strikes > 0 || penaltySeconds > 0;

  const sectors = Array.isArray(hud?.sectors) && hud.sectors.length === 3
    ? hud.sectors
    : [
        { time: null, status: 'none' },
        { time: null, status: 'none' },
        { time: null, status: 'none' },
      ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '5px', alignItems: 'flex-start' }}>
      {/* Main Pos / Lap / Timer / S1-S2-S3 Card */}
      <div
        style={{
          ...cardStyle,
          background: DARK_PANEL,
          color: '#ffffff',
          display: 'flex',
          alignItems: 'stretch',
          overflow: 'hidden',
        }}
      >
        <div style={{ width: '9px', background: palette.primary, flexShrink: 0 }} />
        <div style={{ ...unskewStyle, padding: '6px 13px 6px 11px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '11px' }}>
            <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
              <div style={{ fontSize: '9px', fontWeight: 800, letterSpacing: '0.14em', color: getSafeColorOnDark(palette.accent || '#ffd22b', DARK_PANEL) }}>
                POS
              </div>
              <div data-testid="pos-badge" style={{ fontSize: '24px', fontWeight: 900, lineHeight: 0.95 }}>
                P{playerPosition}
                <span style={{ fontSize: '12px', fontWeight: 800, color: '#9fb0c4' }}>/{fieldSize}</span>
              </div>
            </div>

            <div style={{ width: '2px', height: '30px', background: 'rgba(255,255,255,0.18)' }} />

            <div>
              <div style={{ fontSize: '9px', fontWeight: 800, letterSpacing: '0.12em', color: isTimeTrial ? '#38bdf8' : '#9fb0c4' }}>
                {isTimeTrial ? 'TIME TRIAL' : 'SILVERSTONE GP'}
              </div>
              <div style={{ fontSize: '20px', fontWeight: 900, lineHeight: 1.0 }}>
                LAP {displayLap}
                {isTimeTrial ? (
                  <span style={{ fontSize: '11px', fontWeight: 900, color: '#38bdf8', marginLeft: '4px' }}>· HOTLAP</span>
                ) : (
                  <span style={{ fontSize: '12px', fontWeight: 800, color: '#9fb0c4' }}>/{totalLaps}</span>
                )}
              </div>
            </div>

            <div style={{ width: '2px', height: '30px', background: 'rgba(255,255,255,0.18)' }} />

            <div style={{ display: 'flex', flexDirection: 'column', gap: '1px', minWidth: '98px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                <span
                  style={{
                    fontSize: '15px',
                    fontWeight: 900,
                    lineHeight: 1.05,
                    color: lapInvalid ? '#ff5c66' : '#ffffff',
                    textDecoration: lapInvalid ? 'line-through' : 'none',
                    textDecorationThickness: '2px',
                  }}
                >
                  {formatLapTime(lapTime)}
                </span>
                {lapInvalid && (
                  <span
                    style={{
                      background: '#ef4444',
                      color: '#ffffff',
                      border: `1.5px solid ${INK}`,
                      borderRadius: '3px',
                      padding: '1px 4px',
                      fontSize: '8.5px',
                      fontWeight: 900,
                      letterSpacing: '0.08em',
                      lineHeight: 1.1,
                    }}
                  >
                    DEL
                  </span>
                )}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '9.5px', fontWeight: 800, letterSpacing: '0.07em', color: '#9fb0c4' }}>
                <span>
                  BEST <span style={{ color: '#c8f542' }}>{formatLapTime(bestLapTime)}</span>
                </span>
                {Number.isFinite(hud?.liveDeltaSec) && (
                  <span
                    data-testid="live-lap-delta"
                    style={{
                      background: hud.liveDeltaSec <= 0 ? '#22c55e' : '#ef4444',
                      color: hud.liveDeltaSec <= 0 ? INK : '#ffffff',
                      border: `1.5px solid ${INK}`,
                      borderRadius: '3px',
                      padding: '0.5px 4px',
                      fontSize: '9px',
                      fontWeight: 900,
                      letterSpacing: '0.03em',
                      lineHeight: 1.15,
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {hud.liveDeltaSec <= 0 ? '▼' : '▲'} {hud.liveDeltaSec > 0 ? '+' : ''}{hud.liveDeltaSec.toFixed(2)}s
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Compact S1 / S2 / S3 Split Mini-Pills */}
          <div style={{ display: 'flex', gap: '5px', alignItems: 'center' }} data-testid="sector-splits">
            {sectors.map((sec, idx) => {
              const tone = SECTOR_COLORS[sec?.status] ?? SECTOR_COLORS.none;
              return (
                <div
                  key={idx}
                  style={{
                    flex: 1,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '4px',
                    padding: '1px 6px',
                    borderRadius: '3px',
                    background: tone.bg,
                    color: tone.fg,
                    border: `1.5px solid ${tone.border}`,
                    fontSize: '9px',
                    fontWeight: 900,
                    letterSpacing: '0.06em',
                  }}
                >
                  <span>S{idx + 1}</span>
                  <span>{formatSectorTime(sec?.time)}</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Corner Callout + Box/Limiter + Track Limits */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', maxWidth: '450px' }}>
        <div
          style={{
            ...cardStyle,
            background: PANEL_BG,
            color: INK,
            padding: '2.5px 10px',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
          }}
        >
          <span
            style={{
              width: '8px',
              height: '8px',
              borderRadius: '2px',
              background: palette.primary,
              border: `1.5px solid ${INK}`,
              display: 'inline-block',
            }}
          />
          <span style={{ ...unskewStyle, fontSize: '11px', fontWeight: 900, letterSpacing: '0.09em' }}>
            {cornerName}
          </span>
        </div>

        {!isTimeTrial && (
          <div
            data-testid="mandatory-pit-badge"
            style={{
              ...cardStyle,
              background: (pitState?.pitStopsCompleted ?? 0) >= 1 ? '#22c55e' : '#f59e0b',
              color: INK,
              padding: '2.5px 9px',
              fontSize: '9.5px',
              fontWeight: 900,
              letterSpacing: '0.08em',
            }}
          >
            <span style={{ ...unskewStyle, display: 'inline-block' }}>
              {(pitState?.pitStopsCompleted ?? 0) >= 1 ? 'PIT: 1/1 ✓' : 'PIT: 0/1 REQ'}
            </span>
          </div>
        )}

        {pitRequested && (
          <div
            data-testid="box-this-lap-pill"
            style={{
              ...cardStyle,
              background: '#f97316',
              color: '#ffffff',
              padding: '2.5px 9px',
              fontSize: '9.5px',
              fontWeight: 900,
              letterSpacing: '0.09em',
              animation: 'f1HudHarvestPulse 0.7s ease-in-out infinite',
            }}
          >
            <span style={{ ...unskewStyle, display: 'inline-block' }}>BOX THIS LAP</span>
          </div>
        )}

        {limiterOn && (
          <div
            data-testid="pit-limiter-pill"
            style={{
              ...cardStyle,
              background: '#f5c842',
              color: INK,
              padding: '2.5px 9px',
              fontSize: '9.5px',
              fontWeight: 900,
              letterSpacing: '0.08em',
            }}
          >
            <span style={{ ...unskewStyle, display: 'inline-block' }}>PIT LIMITER 80 KM/H</span>
          </div>
        )}

        {showTrackLimitsStrip && (
          <>
            <div
              style={{
                ...cardStyle,
                background: DARK_PANEL,
                color: '#ffffff',
                padding: '2.5px 8px',
                fontSize: '9.5px',
                fontWeight: 900,
                letterSpacing: '0.08em',
              }}
            >
              <span style={{ ...unskewStyle, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                <span style={{ color: '#9fb0c4' }}>LIM</span>
                <span style={{ color: strikes >= maxStrikes ? '#ff5c66' : '#f5c842' }}>
                  {strikes}/{maxStrikes}
                </span>
              </span>
            </div>

            {blackWhiteFlag && (
              <div
                style={{
                  ...cardStyle,
                  background: PANEL_BG,
                  color: INK,
                  padding: '2.5px 7px',
                  fontSize: '9.5px',
                  fontWeight: 900,
                  letterSpacing: '0.06em',
                }}
              >
                <span style={{ ...unskewStyle, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  <span
                    style={{
                      width: '11px',
                      height: '8px',
                      border: `1.5px solid ${INK}`,
                      background: `linear-gradient(135deg, #ffffff 50%, ${INK} 50%)`,
                      display: 'inline-block',
                    }}
                  />
                  <span>B&amp;W</span>
                </span>
              </div>
            )}

            {penaltySeconds > 0 && (
              <div
                style={{
                  ...cardStyle,
                  background: '#ef4444',
                  color: '#ffffff',
                  padding: '2.5px 7px',
                  fontSize: '9.5px',
                  fontWeight: 900,
                  letterSpacing: '0.07em',
                }}
              >
                <span style={{ ...unskewStyle, display: 'inline-block' }}>
                  +{penaltySeconds}s
                </span>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export function TopRightActionsBar({
  aeroAuto = true,
  cameraMode = 'chase',
  muted = false,
  activeDevice = 'keyboard',
  glyphFamily = 'keyboard',
  onManualRadio,
  onMuteToggle,
  onPauseToggle,
  onRestartRace,
  onAeroModeToggle,
  onCameraCycle,
  onReset,
}) {
  const cameraLabel = CAMERA_LABELS[cameraMode] ?? 'CHASE CAM';
  const isPad = activeDevice !== 'keyboard' && activeDevice !== 'touch';
  const fam = isPad ? (glyphFamily || activeDevice) : 'keyboard';
  const badges = fam === 'playstation'
    ? { radio: 'R1', pause: 'Options', aero: 'Share', cam: '△', reset: 'L3' }
    : fam === 'nintendo'
      ? { radio: 'R', pause: '+', aero: '-', cam: 'X', reset: 'L3' }
      : isPad
        ? { radio: 'RB', pause: 'Menu', aero: 'View', cam: 'Y', reset: 'L3' }
        : { radio: 'Q', pause: 'ESC', aero: 'E', cam: 'C', reset: 'R' };
  const handleActionClick = (fn) => (event) => {
    event.currentTarget.blur();
    if (fn) fn();
  };

  const btnBase = {
    ...cardStyle,
    padding: '5px 8px',
    cursor: 'pointer',
    fontFamily: 'inherit',
    fontSize: '10px',
    fontWeight: 900,
    letterSpacing: '0.06em',
    whiteSpace: 'nowrap',
  };

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '6px',
        flexWrap: 'nowrap',
        justifyContent: 'flex-end',
        pointerEvents: 'auto',
      }}
    >
      <button
        type="button"
        data-testid="manual-radio-btn"
        onClick={handleActionClick(onManualRadio)}
        title="Trigger driver team radio"
        style={{ ...btnBase, background: '#a855f7', color: '#ffffff' }}
      >
        <span style={{ ...unskewStyle, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
          <ControlGlyph badge={badges.radio} family={fam} />
          <span>RADIO</span>
        </span>
      </button>

      <button
        type="button"
        data-testid="mute-toggle-btn"
        onClick={handleActionClick(onMuteToggle)}
        title="Toggle procedural sound effects (M)"
        style={{
          ...btnBase,
          background: muted ? '#475569' : '#22c55e',
          color: muted ? '#f8fafc' : INK,
        }}
      >
        <span style={{ ...unskewStyle, display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
          {!isPad && <ControlGlyph badge="M" family="keyboard" />}
          <span>{muted ? 'MUTED' : 'SFX ON'}</span>
        </span>
      </button>

      <button
        type="button"
        onClick={handleActionClick(onPauseToggle)}
        title="Pause race"
        style={{ ...btnBase, background: DARK_PANEL, color: '#ffffff' }}
      >
        <span style={{ ...unskewStyle, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
          <ControlGlyph badge={badges.pause} family={fam} />
          <span>PAUSE</span>
        </span>
      </button>

      <button
        type="button"
        onClick={handleActionClick(onRestartRace)}
        title="Restart Silverstone GP"
        style={{ ...btnBase, background: '#f5c842', color: INK }}
      >
        <span style={{ ...unskewStyle, display: 'inline-block' }}>RESTART</span>
      </button>

      <button
        type="button"
        onClick={handleActionClick(onAeroModeToggle)}
        title="Toggle Active Aero Auto / Manual mode"
        style={{
          ...btnBase,
          background: aeroAuto ? DARK_PANEL : '#00d2be',
          color: aeroAuto ? '#ffffff' : INK,
        }}
      >
        <span style={{ ...unskewStyle, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
          <ControlGlyph badge={badges.aero} family={fam} />
          <span>{aeroAuto ? 'AUTO' : 'MAN'}</span>
        </span>
      </button>

      <button
        type="button"
        onClick={handleActionClick(onCameraCycle)}
        title="Cycle camera view"
        style={{ ...btnBase, background: DARK_PANEL, color: '#ffffff' }}
      >
        <span style={{ ...unskewStyle, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
          <ControlGlyph badge={badges.cam} family={fam} />
          <span>{cameraLabel}</span>
        </span>
      </button>

      <button
        type="button"
        onClick={handleActionClick(onReset)}
        title="Reset car to track"
        style={{ ...btnBase, background: PANEL_BG, color: INK }}
      >
        <span style={{ ...unskewStyle, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
          <ControlGlyph badge={badges.reset} family={fam} />
          <span>RESET</span>
        </span>
      </button>
    </div>
  );
}

export function RaceBannerOverlays({
  racePhase = 'racing',
  lightsOn = 0,
  lightsOutFlash = false,
  toasts = [],
  isPortrait = false,
  activeDevice = 'keyboard',
  glyphFamily = 'keyboard',
  finishedCount = 0,
  fieldSize = 22,
  playerPosition = 11,
  penaltySeconds = 0,
  onSkipToPodium,
}) {
  const isPad = activeDevice !== 'keyboard' && activeDevice !== 'touch';
  const fam = isPad ? (glyphFamily || activeDevice) : 'keyboard';
  const revHint = fam === 'playstation'
    ? "HOLD R2 TO REV · DON'T PRESS ✕ EARLY!"
    : fam === 'nintendo'
      ? "HOLD ZR TO REV · DON'T PRESS B EARLY!"
      : isPad
        ? "HOLD RT TO REV · DON'T PRESS A EARLY!"
        : "HOLD W TO REV · DON'T PRESS SPACE EARLY!";
  const boxRuleHint = fam === 'playstation'
    ? 'RULE: MANDATORY 1 PIT STOP (PRESS ○ TO BOX)'
    : fam === 'nintendo'
      ? 'RULE: MANDATORY 1 PIT STOP (PRESS A TO BOX)'
      : isPad
        ? 'RULE: MANDATORY 1 PIT STOP (PRESS B TO BOX)'
        : 'RULE: MANDATORY 1 PIT STOP (PRESS B TO BOX)';
  const skipHint = fam === 'playstation'
    ? 'SKIP TO PODIUM [✕]'
    : fam === 'nintendo'
      ? 'SKIP TO PODIUM [B]'
      : isPad
        ? 'SKIP TO PODIUM [A]'
        : 'SKIP TO PODIUM [SPACE]';
  const showStartLights = (racePhase === 'countdown' || lightsOutFlash) && racePhase !== 'finished' && racePhase !== 'finishing';
  const showFinishingBanner = racePhase === 'finishing';
  const lightsTopOffset = isPortrait ? '148px' : '74px';
  const toastTopOffset = showStartLights
    ? (isPortrait ? '248px' : '176px')
    : showFinishingBanner
      ? (isPortrait ? '252px' : '168px')
      : (isPortrait ? '148px' : '74px');

  return (
    <>
      {showFinishingBanner && (
        <div
          data-testid="awaiting-classification-banner"
          style={{
            position: 'fixed',
            top: isPortrait ? '138px' : '68px',
            left: '50%',
            transform: isPortrait ? 'translateX(-50%) scale(0.86)' : 'translateX(-50%)',
            transformOrigin: 'top center',
            zIndex: 35,
            pointerEvents: 'auto',
          }}
        >
          <div
            style={{
              ...cardStyle,
              background: DARK_PANEL,
              color: '#ffffff',
              overflow: 'hidden',
              boxShadow: `6px 6px 0 ${INK}`,
              minWidth: '340px',
            }}
          >
            <div
              style={{
                background: 'repeating-linear-gradient(45deg, #12171e 0 10px, #f7f9fc 10px 20px)',
                height: '8px',
                borderBottom: `2px solid ${INK}`,
              }}
            />
            <div
              style={{
                ...unskewStyle,
                padding: '9px 16px 10px 16px',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '5px',
                textAlign: 'center',
              }}
            >
              <div style={{ fontSize: '15px', fontWeight: 900, letterSpacing: '0.09em', color: '#ffd22b', lineHeight: 1.05 }}>
                CHECKERED FLAG · AWAITING OFFICIAL CLASSIFICATION
              </div>
              <div style={{ fontSize: '11px', fontWeight: 800, letterSpacing: '0.08em', color: '#cbd5e1' }}>
                {finishedCount} / {fieldSize} CARS CLASSIFIED · PROVISIONAL P{playerPosition}
                {penaltySeconds > 0 ? (
                  <span style={{ color: '#ff5c66' }}> · +{penaltySeconds}s PENALTY PENDING</span>
                ) : null}
              </div>
              <button
                type="button"
                data-testid="skip-to-podium-btn"
                onClick={() => onSkipToPodium && onSkipToPodium()}
                style={{
                  marginTop: '3px',
                  background: '#22c55e',
                  color: INK,
                  border: `2px solid ${INK}`,
                  borderRadius: '5px',
                  padding: '5px 14px',
                  fontFamily: 'inherit',
                  fontSize: '11px',
                  fontWeight: 900,
                  letterSpacing: '0.09em',
                  cursor: 'pointer',
                }}
              >
                {skipHint}
              </button>
            </div>
          </div>
        </div>
      )}

      {showStartLights && (
        <div
          data-testid="start-lights-overlay"
          style={{
            position: 'fixed',
            top: lightsTopOffset,
            left: '50%',
            transform: isPortrait ? 'translateX(-50%) scale(0.84)' : 'translateX(-50%)',
            transformOrigin: 'top center',
            pointerEvents: 'none',
            zIndex: 32,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '6px',
            animation: lightsOutFlash && !isPortrait ? 'f1LightsOutPop 200ms ease-out' : 'none',
          }}
        >
          {lightsOutFlash && racePhase === 'racing' ? (
            <div
              style={{
                ...cardStyle,
                background: '#22c55e',
                color: INK,
                padding: '9px 28px',
                boxShadow: `5px 5px 0 ${INK}, 0 0 28px rgba(34, 197, 94, 0.75)`,
              }}
            >
              <div
                style={{
                  ...unskewStyle,
                  fontSize: '28px',
                  fontWeight: 900,
                  letterSpacing: '0.1em',
                  lineHeight: 1,
                }}
              >
                LIGHTS OUT!
              </div>
            </div>
          ) : (
            <>
              <div
                style={{
                  ...cardStyle,
                  background: '#0d1117',
                  padding: '8px 13px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '9px',
                  boxShadow: `5px 5px 0 ${INK}`,
                }}
              >
                {[0, 1, 2, 3, 4].map((idx) => {
                  const isLit = idx < lightsOn;
                  return (
                    <div
                      key={idx}
                      style={{
                        ...unskewStyle,
                        width: '30px',
                        height: '48px',
                        borderRadius: '6px',
                        background: '#1c2430',
                        border: `2.5px solid ${INK}`,
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'space-evenly',
                        padding: '3px 0',
                      }}
                    >
                      {[0, 1].map((lamp) => (
                        <span
                          key={lamp}
                          style={{
                            width: '16px',
                            height: '16px',
                            borderRadius: '50%',
                            background: isLit ? '#ff2424' : '#311a1e',
                            border: `2px solid ${INK}`,
                            boxShadow: isLit
                              ? '0 0 12px rgba(255, 36, 36, 0.95), 0 0 22px rgba(255, 36, 36, 0.5)'
                              : 'none',
                          }}
                        />
                      ))}
                    </div>
                  );
                })}
              </div>
              <div
                style={{
                  background: 'rgba(18, 23, 30, 0.90)',
                  color: '#ffd22b',
                  border: `2px solid ${INK}`,
                  borderRadius: '5px',
                  padding: '3px 10px',
                  fontSize: '10.5px',
                  fontWeight: 900,
                  letterSpacing: '0.09em',
                  whiteSpace: 'nowrap',
                }}
              >
                {revHint}
              </div>
              <div
                data-testid="countdown-mandatory-pit-rule"
                style={{
                  background: '#ef4444',
                  color: '#ffffff',
                  border: `2px solid ${INK}`,
                  borderRadius: '5px',
                  padding: '2.5px 10px',
                  fontSize: '10px',
                  fontWeight: 900,
                  letterSpacing: '0.09em',
                  whiteSpace: 'nowrap',
                }}
              >
                {boxRuleHint}
              </div>
            </>
          )}
        </div>
      )}

      {toasts.length > 0 && racePhase !== 'finished' && (
        <div
          style={{
            position: 'fixed',
            top: toastTopOffset,
            left: '50%',
            transform: 'translateX(-50%)',
            pointerEvents: 'none',
            zIndex: 30,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '8px',
            maxWidth: '390px',
            width: 'calc(100vw - 580px)',
            minWidth: '280px',
          }}
        >
          {toasts.map((toast) => {
            const tone = TOAST_TONES[toast.tone] ?? TOAST_TONES.info;
            return (
              <div
                key={toast.id}
                role="status"
                data-testid="race-control-toast"
                style={{
                  ...cardStyle,
                  background: DARK_PANEL,
                  color: '#ffffff',
                  width: '100%',
                  overflow: 'hidden',
                }}
              >
                <div
                  style={{
                    background: tone.headerBg,
                    color: tone.headerFg,
                    padding: '2.5px 13px',
                    borderBottom: `2px solid ${INK}`,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}
                >
                  <span style={{ ...unskewStyle, fontSize: '9.5px', fontWeight: 900, letterSpacing: '0.14em' }}>
                    {tone.tag}
                  </span>
                  <span style={{ ...unskewStyle, fontSize: '9.5px', fontWeight: 900, letterSpacing: '0.1em', opacity: 0.85 }}>
                    SILVERSTONE
                  </span>
                </div>
                <div style={{ ...unskewStyle, padding: '6px 13px 7px 13px' }}>
                  <div style={{ fontSize: '15px', fontWeight: 900, letterSpacing: '0.06em', lineHeight: 1.05 }}>
                    {toast.title}
                  </div>
                  {toast.subtitle && (
                    <div
                      style={{
                        marginTop: '2px',
                        fontSize: '10.5px',
                        fontWeight: 800,
                        letterSpacing: '0.07em',
                        color: '#cbd5e1',
                        textTransform: 'uppercase',
                      }}
                    >
                      {toast.subtitle}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
