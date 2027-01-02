import React, { useEffect, useRef, useState } from 'react';
import { getTeamPalette } from '../../borrowed/vehicle/liveries2026.js';
import { PodiumScene } from '../scene/PodiumScene.jsx';
import { AdSlot } from './AdSlot.jsx';
import { RivalChallengeBanner } from './RivalChallengeBanner.jsx';
import { useViewport } from './useViewport.js';
import { buildChallengeUrl } from '../share/challengeLink.js';
import {
  buildShareCardModel,
  exportRaceShareCardPng,
} from '../share/shareCardRenderer.js';
import {
  saveLeaderboardName,
  submitLeaderboardScore,
} from '../net/globalHubClient.js';
import {
  LEADERBOARD_BOUNDS,
  formatLeaderboardTime,
  sanitizeDriverName,
} from '../net/leaderboardValidation.js';
import {
  DARK_PANEL,
  HUD_FONT,
  INK,
  PANEL_BG,
  SETTINGS_THEME,
  cardStyle,
  formatLapTime,
  formatStandingGap,
  getSafeColorOnDark,
  unskewStyle,
} from './hudTheme.js';

const AWARD_TONES = {
  purple: { border: '#a855f7', badge: '#a855f7', fg: '#ffffff' },
  gold: { border: '#f5c842', badge: '#f5c842', fg: INK },
  green: { border: '#22c55e', badge: '#22c55e', fg: INK },
  danger: { border: '#ef4444', badge: '#ef4444', fg: '#ffffff' },
  warn: { border: '#f97316', badge: '#f97316', fg: '#ffffff' },
  info: { border: '#38bdf8', badge: '#38bdf8', fg: INK },
};

export function FinishOverlay({
  hud,
  teamId = 'ferrari',
  physicsMode = 'arcade',
  playerName = 'Driver',
  onPlayerNameChange,
  awards = [],
  radioHistory = [],
  newRecords = {},
  rivalChallenge = null,
  onDismissRivalChallenge,
  onRaceAgain,
  onTeamGarage,
  onHome,
  onOpenSettings,
  onOpenFeedback,
  onOpenSupport,
  onOpenLeaderboard,
}) {
  const vp = useViewport();
  const palette = getTeamPalette(teamId);
  const standings = Array.isArray(hud?.standings) ? hud.standings : [];
  const leader = standings[0] ?? null;
  const topThree = standings.slice(0, 3);
  const playerRow = standings.find((r) => r.isPlayer) ?? null;
  const playerPosition = hud?.playerPosition ?? playerRow?.position ?? 11;
  const fieldSize = hud?.totalCars ?? (standings.length > 0 ? standings.length : 22);
  const bestLapTime = hud?.bestLapTime ?? playerRow?.bestLapTime ?? null;
  const fastestPit = hud?.playerStats?.fastestPitStop ?? hud?.pitState?.lastStopTime ?? null;
  const raceTime = playerRow?.finishTime ?? hud?.raceTime ?? 0;
  const missedMandatoryPit = Boolean(hud?.missedMandatoryPit ?? playerRow?.missedMandatoryPit);

  const hasValidLap =
    Number.isFinite(bestLapTime) &&
    bestLapTime >= LEADERBOARD_BOUNDS.lap.min &&
    bestLapTime <= LEADERBOARD_BOUNDS.lap.max;
  const hasValidPit =
    Number.isFinite(fastestPit) &&
    fastestPit >= LEADERBOARD_BOUNDS.pit.min &&
    fastestPit <= LEADERBOARD_BOUNDS.pit.max;
  const canSubmitLeaderboard = hasValidLap || hasValidPit;

  const [driverNameInput, setDriverNameInput] = useState(playerName || 'Driver');
  const [submittingLb, setSubmittingLb] = useState(false);
  const [lbResult, setLbResult] = useState(null); // { rank, lapRank, pitRank }
  const [lbError, setLbError] = useState('');
  const [shareCardStatus, setShareCardStatus] = useState(''); // '' | 'saving' | 'SAVED PNG!' | 'SHARED!' | 'FAILED'
  const [challengeCopyStatus, setChallengeCopyStatus] = useState(''); // '' | 'LINK COPIED!' | 'LINK SHARED!'
  const shareTimerRef = useRef(null);
  const challengeTimerRef = useRef(null);

  useEffect(() => {
    setDriverNameInput(playerName || 'Driver');
  }, [playerName]);

  useEffect(() => {
    return () => {
      if (shareTimerRef.current) window.clearTimeout(shareTimerRef.current);
      if (challengeTimerRef.current) window.clearTimeout(challengeTimerRef.current);
    };
  }, []);

  const handleShareCard = async (event) => {
    event?.currentTarget?.blur?.();
    if (shareCardStatus === 'saving') return;
    setShareCardStatus('saving');
    try {
      const model = buildShareCardModel({
        hud,
        teamId,
        driverName: (driverNameInput || playerName || 'Driver').trim(),
        physicsMode: physicsMode === 'realistic' ? 'realistic' : 'arcade',
        trackId: 'silverstone',
        awards,
        radioHistory,
        rivalChallenge,
      });
      const res = await exportRaceShareCardPng(model);
      if (res?.ok) {
        setShareCardStatus(res.method === 'share' || res.method === 'web-share' ? 'SHARED!' : 'SAVED PNG!');
      } else {
        setShareCardStatus('FAILED');
      }
    } catch {
      setShareCardStatus('FAILED');
    }
    if (shareTimerRef.current) window.clearTimeout(shareTimerRef.current);
    shareTimerRef.current = window.setTimeout(() => setShareCardStatus(''), 2400);
  };

  const handleChallengeLink = async (event) => {
    event?.currentTarget?.blur?.();
    if (!hasValidLap) return;
    const url = buildChallengeUrl({
      origin: typeof window !== 'undefined' ? window.location.origin : 'https://silverstone.local',
      pathname: typeof window !== 'undefined' ? window.location.pathname : '/',
      timeSec: bestLapTime,
      rivalName: (driverNameInput || playerName || 'Driver').trim(),
      teamId,
      track: 'silverstone',
      mode: physicsMode === 'realistic' ? 'realistic' : 'arcade',
    });

    let statusText = 'LINK COPIED!';
    try {
      if ((vp.isTouch || vp.isPortrait) && typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        await navigator.share({
          title: 'Silverstone GP Rival Challenge',
          text: `Can you beat my ${formatLeaderboardTime(bestLapTime, 'lap')} lap at Silverstone?`,
          url,
        });
        statusText = 'LINK SHARED!';
      } else if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
      } else if (typeof document !== 'undefined') {
        const ta = document.createElement('textarea');
        ta.value = url;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
    } catch {
      // Fallback copy if navigator.share was cancelled or clipboard blocked
      try {
        if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(url);
        }
      } catch {
        // Ignore silent copy errors
      }
    }

    setChallengeCopyStatus(statusText);
    if (challengeTimerRef.current) window.clearTimeout(challengeTimerRef.current);
    challengeTimerRef.current = window.setTimeout(() => setChallengeCopyStatus(''), 2400);
  };

  const handleDriverNameChange = (event) => {
    const next = event.target.value.slice(0, 16);
    setDriverNameInput(next);
    setLbError('');
    onPlayerNameChange?.(next);
    saveLeaderboardName(next);
  };

  const handleSubmitLeaderboard = async () => {
    if (submittingLb || !canSubmitLeaderboard) return;
    const cleaned = sanitizeDriverName(driverNameInput);
    if (!cleaned || cleaned.length < 2) {
      setLbError('Enter a driver name (2–16 letters/numbers).');
      return;
    }

    onPlayerNameChange?.(cleaned);
    saveLeaderboardName(cleaned);
    setDriverNameInput(cleaned);
    setSubmittingLb(true);
    setLbError('');

    try {
      const modeVal = physicsMode === 'realistic' ? 'realistic' : 'arcade';
      const tasks = [];
      if (hasValidLap) {
        tasks.push(
          submitLeaderboardScore({
            driverName: cleaned,
            teamId,
            track: 'silverstone',
            mode: modeVal,
            type: 'lap',
            timeSec: bestLapTime,
          }).then((res) => ({ type: 'lap', res })),
        );
      }
      if (hasValidPit) {
        tasks.push(
          submitLeaderboardScore({
            driverName: cleaned,
            teamId,
            track: 'silverstone',
            mode: modeVal,
            type: 'pit',
            timeSec: fastestPit,
          }).then((res) => ({ type: 'pit', res })),
        );
      }

      const outcomes = await Promise.all(tasks);
      const lapOut = outcomes.find((o) => o.type === 'lap')?.res;
      const pitOut = outcomes.find((o) => o.type === 'pit')?.res;

      const lapOk = Boolean(lapOut?.ok);
      const pitOk = Boolean(pitOut?.ok);

      if (lapOk || pitOk) {
        const primaryRank = lapOk ? lapOut.rank : pitOut.rank;
        setLbResult({
          rank: primaryRank,
          lapRank: lapOk ? lapOut.rank : null,
          pitRank: pitOk ? pitOut.rank : null,
        });
        setLbError('');
      } else {
        const firstErr =
          lapOut?.error || pitOut?.error || 'Could not reach leaderboard server.';
        setLbError(firstErr);
      }
    } catch (err) {
      setLbError(err?.message || 'Submission failed. Please try again.');
    } finally {
      setSubmittingLb(false);
    }
  };

  const headline =
    playerPosition === 1
      ? 'VICTORY!'
      : playerPosition <= 3
        ? 'PODIUM!'
        : `P${playerPosition} FINISH`;
  const headlineColor = playerPosition === 1 ? '#ffd22b' : playerPosition <= 3 ? '#38bdf8' : '#ffffff';

  const highlights = Array.isArray(radioHistory) ? radioHistory.slice(-3).reverse() : [];

  const handleAction = (fn) => (event) => {
    event.currentTarget.blur();
    if (fn) fn();
  };

  return (
    <div
      data-testid="race-finish-overlay"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 70,
        fontFamily: HUD_FONT,
        fontVariantNumeric: 'tabular-nums',
        userSelect: 'none',
        overflow: 'hidden',
        background: '#121a26',
      }}
    >
      {/* Live 3D Silverstone Podium Celebration + Confetti + Top-3 DriverV2 */}
      <div style={{ position: 'absolute', inset: 0, zIndex: 1 }}>
        <PodiumScene topThree={topThree} />
      </div>

      {/* Subtle edge vignette keeping center podium hero-bright */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background:
            'radial-gradient(ellipse at 50% 48%, transparent 30%, rgba(10, 14, 22, 0.56) 100%)',
          pointerEvents: 'none',
          zIndex: 2,
        }}
      />

      {/* Foreground Broadcast Layout */}
      <div
        style={{
          position: 'relative',
          zIndex: 10,
          height: '100%',
          boxSizing: 'border-box',
          padding: '16px 22px',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          pointerEvents: 'none',
        }}
      >
        {/* TOP BANNER */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '14px' }}>
          <div
            style={{
              ...cardStyle,
              background: DARK_PANEL,
              color: '#ffffff',
              display: 'flex',
              alignItems: 'stretch',
              overflow: 'hidden',
              boxShadow: `6px 6px 0 ${INK}`,
            }}
          >
            <div style={{ width: '12px', background: palette.primary }} />
            <div style={{ ...unskewStyle, padding: '8px 18px 8px 14px', display: 'flex', alignItems: 'center', gap: '14px' }}>
              <div>
                <div style={{ fontSize: '9.5px', fontWeight: 900, letterSpacing: '0.16em', color: '#9fb0c4' }}>
                  CHECKERED FLAG · SILVERSTONE GP
                </div>
                <div style={{ fontSize: '26px', fontWeight: 900, lineHeight: 1.0, color: headlineColor }}>
                  {headline} <span style={{ color: '#cbd5e1', fontSize: '14px' }}>({fieldSize} CARS)</span>
                </div>
              </div>

              {missedMandatoryPit && (
                <div
                  data-testid="missed-pit-banner"
                  style={{
                    background: '#ef4444',
                    color: '#ffffff',
                    border: `2.5px solid ${INK}`,
                    borderRadius: '6px',
                    padding: '4px 10px',
                    fontSize: '11px',
                    fontWeight: 900,
                    letterSpacing: '0.07em',
                  }}
                >
                  +30s NO-PIT PENALTY
                </div>
              )}
            </div>
          </div>

          {/* Summary Stat Chips + NEW RECORD Tags */}
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <div style={{ ...cardStyle, background: DARK_PANEL, color: '#ffffff', padding: '6px 12px' }}>
              <div style={unskewStyle}>
                <div style={{ fontSize: '8.5px', fontWeight: 900, color: '#9fb0c4', letterSpacing: '0.1em' }}>
                  RACE TIME
                </div>
                <div style={{ fontSize: '16px', fontWeight: 900 }}>{formatLapTime(raceTime)}</div>
              </div>
            </div>

            <div style={{ ...cardStyle, background: DARK_PANEL, color: '#ffffff', padding: '6px 12px' }}>
              <div style={unskewStyle}>
                <div style={{ fontSize: '8.5px', fontWeight: 900, color: '#9fb0c4', letterSpacing: '0.1em', display: 'flex', gap: '4px', alignItems: 'center' }}>
                  <span>BEST LAP</span>
                  {newRecords?.bestLap && (
                    <span style={{ background: '#ffd22b', color: INK, padding: '0 4px', borderRadius: '3px', fontSize: '7.5px' }}>
                      NEW!
                    </span>
                  )}
                </div>
                <div style={{ fontSize: '16px', fontWeight: 900, color: '#c8f542' }}>{formatLapTime(bestLapTime)}</div>
              </div>
            </div>

            <div style={{ ...cardStyle, background: DARK_PANEL, color: '#ffffff', padding: '6px 12px' }}>
              <div style={unskewStyle}>
                <div style={{ fontSize: '8.5px', fontWeight: 900, color: '#9fb0c4', letterSpacing: '0.1em', display: 'flex', gap: '4px', alignItems: 'center' }}>
                  <span>BEST PIT</span>
                  {newRecords?.fastestPit && (
                    <span style={{ background: '#ffd22b', color: INK, padding: '0 4px', borderRadius: '3px', fontSize: '7.5px' }}>
                      NEW!
                    </span>
                  )}
                </div>
                <div style={{ fontSize: '16px', fontWeight: 900, color: '#38bdf8' }}>
                  {Number.isFinite(fastestPit) ? `${fastestPit.toFixed(2)}s` : '--.--s'}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* MIDDLE: Left Awards & Radio Highlights | Open 3D Podium Center | Right 22-Car Table */}
        <div
          style={{
            flex: 1,
            minHeight: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '20px',
            margin: '12px 0',
          }}
        >
          {/* LEFT COLUMN: Comedy Awards + Best Team Radio Moments */}
          <div
            style={{
              width: '300px',
              maxHeight: '100%',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
              overflowY: 'auto',
              pointerEvents: 'auto',
            }}
          >
            {/* Awards */}
            <div
              data-testid="comedy-awards-card"
              style={{
                background: 'rgba(18, 24, 33, 0.90)',
                border: `3px solid ${INK}`,
                boxShadow: `5px 5px 0 ${INK}`,
                borderRadius: '9px',
                overflow: 'hidden',
                color: '#ffffff',
              }}
            >
              <div
                style={{
                  background: '#a855f7',
                  borderBottom: `2.5px solid ${INK}`,
                  padding: '6px 12px',
                  fontSize: '10.5px',
                  fontWeight: 900,
                  letterSpacing: '0.14em',
                }}
              >
                COMEDY RACE AWARDS
              </div>
              <div style={{ padding: '8px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {awards.length > 0 ? (
                  awards.map((award) => {
                    const tone = AWARD_TONES[award.tone] ?? AWARD_TONES.info;
                    return (
                      <div
                        key={award.id}
                        style={{
                          background: '#1e2734',
                          border: `2px solid ${tone.border}`,
                          borderRadius: '6px',
                          padding: '6px 9px',
                          display: 'flex',
                          gap: '8px',
                          alignItems: 'center',
                        }}
                      >
                        <span style={{ fontSize: '18px', lineHeight: 1, flexShrink: 0 }}>
                          {award.icon || '🏆'}
                        </span>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: '12px', fontWeight: 900, color: '#ffffff', lineHeight: 1.1 }}>
                            {award.title}
                          </div>
                          <div style={{ fontSize: '9.5px', fontWeight: 700, color: '#cbd5e1', lineHeight: 1.2, marginTop: '1px' }}>
                            {award.subtitle}
                          </div>
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <div style={{ fontSize: '11px', color: '#9fb0c4', fontWeight: 700, padding: '4px' }}>
                    Clean Sunday drive around Silverstone!
                  </div>
                )}
              </div>
            </div>

            {/* Best Team Radio Moments */}
            {highlights.length > 0 && (
              <div
                style={{
                  background: 'rgba(18, 24, 33, 0.90)',
                  border: `3px solid ${INK}`,
                  boxShadow: `5px 5px 0 ${INK}`,
                  borderRadius: '9px',
                  overflow: 'hidden',
                  color: '#ffffff',
                }}
              >
                <div
                  style={{
                    background: '#0f141b',
                    borderBottom: `2px solid ${INK}`,
                    padding: '5px 12px',
                    fontSize: '10px',
                    fontWeight: 900,
                    letterSpacing: '0.14em',
                    color: '#ffd22b',
                  }}
                >
                  BEST TEAM RADIO MOMENTS
                </div>
                <div style={{ padding: '7px 9px', display: 'flex', flexDirection: 'column', gap: '5px' }}>
                  {highlights.map((item, idx) => (
                    <div
                      key={item.id || idx}
                      style={{
                        background: 'rgba(255,255,255,0.05)',
                        borderLeft: `3px solid ${getSafeColorOnDark(palette.accent || '#ffd22b', DARK_PANEL)}`,
                        borderRadius: '4px',
                        padding: '4px 8px',
                      }}
                    >
                      <div style={{ fontSize: '8.5px', fontWeight: 900, color: '#9fb0c4', letterSpacing: '0.09em' }}>
                        {String(item.speaker || item.role || 'RADIO').toUpperCase()}
                      </div>
                      <div style={{ fontSize: '11px', fontWeight: 800, color: '#f8fafc', lineHeight: 1.22 }}>
                        &ldquo;{item.text}&rdquo;
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* RIGHT COLUMN: Scrollable 22-Car Final Classification */}
          <div
            data-testid="final-classification-table"
            style={{
              width: '296px',
              maxHeight: '100%',
              background: 'rgba(18, 24, 33, 0.90)',
              border: `3px solid ${INK}`,
              boxShadow: `5px 5px 0 ${INK}`,
              borderRadius: '9px',
              overflow: 'hidden',
              display: 'flex',
              flexDirection: 'column',
              color: '#ffffff',
              pointerEvents: 'auto',
            }}
          >
            <div
              style={{
                background: '#0f141b',
                borderBottom: `2.5px solid ${INK}`,
                padding: '6px 12px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                fontSize: '10px',
                fontWeight: 900,
                letterSpacing: '0.13em',
              }}
            >
              <span>FINAL CLASSIFICATION</span>
              <span style={{ color: '#9fb0c4' }}>{fieldSize} CARS</span>
            </div>

            <div
              style={{
                padding: '4px',
                overflowY: 'auto',
                display: 'flex',
                flexDirection: 'column',
                gap: '2px',
              }}
            >
              {standings.map((row) => {
                const rowPalette = getTeamPalette(row.teamId);
                const isMe = Boolean(row.isPlayer);
                return (
                  <div
                    key={row.id || `fin-${row.position}`}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '5px',
                      padding: '3.5px 6px',
                      borderRadius: '4px',
                      background: isMe ? 'rgba(255, 255, 255, 0.2)' : 'rgba(255, 255, 255, 0.03)',
                      border: isMe ? `1.5px solid ${getSafeColorOnDark(rowPalette.accent || '#ffd22b', DARK_PANEL)}` : '1.5px solid transparent',
                      fontSize: '10.5px',
                      flexShrink: 0,
                    }}
                  >
                    <span style={{ width: '21px', fontWeight: 900, color: isMe ? '#ffd22b' : '#cbd5e1' }}>
                      P{row.position}
                    </span>
                    <span
                      style={{
                        width: '3.5px',
                        height: '13px',
                        borderRadius: '1px',
                        background: rowPalette.primary,
                      }}
                    />
                    <span style={{ width: '28px', fontWeight: 900 }}>{row.code}</span>
                    <span style={{ flex: 1, fontWeight: 700, color: '#cbd5e1', overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' }}>
                      {row.driverName}
                    </span>
                    {row.missedMandatoryPit ? (
                      <span
                        style={{
                          padding: '1px 3.5px',
                          borderRadius: '3px',
                          background: '#ef4444',
                          color: '#ffffff',
                          fontSize: '7.5px',
                          fontWeight: 900,
                          whiteSpace: 'nowrap',
                        }}
                      >
                        +30s NO PIT
                      </span>
                    ) : row.penaltySeconds > 0 ? (
                      <span
                        style={{
                          padding: '1px 3px',
                          borderRadius: '3px',
                          background: '#ef4444',
                          fontSize: '7.5px',
                          fontWeight: 900,
                        }}
                      >
                        +{row.penaltySeconds}s
                      </span>
                    ) : null}
                    <span style={{ width: '48px', textAlign: 'right', fontWeight: 800, color: row.position === 1 ? '#ffd22b' : '#e2e8f0', fontSize: '9.5px' }}>
                      {formatStandingGap(row, leader, 'leader')}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* RIVAL CHALLENGE RESULT BADGE */}
        {rivalChallenge && (
          <RivalChallengeBanner
            variant="finish"
            challenge={rivalChallenge}
            playerBestLapSec={bestLapTime}
            onDismiss={onDismissRivalChallenge}
          />
        )}

        {/* GLOBAL LEADERBOARD SUBMIT STRIP (when valid lap or pit time exists) */}
        {canSubmitLeaderboard && (
          <div
            data-testid="finish-lb-submit-card"
            onKeyDown={(e) => e.stopPropagation()}
            style={{
              alignSelf: 'center',
              width: 'min(94vw, 720px)',
              marginBottom: '8px',
              background: SETTINGS_THEME.surface,
              border: `2.5px solid ${SETTINGS_THEME.cardBorder}`,
              boxShadow: `4px 4px 0 ${INK}`,
              borderRadius: '8px',
              padding: '7px 12px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '10px',
              flexWrap: 'wrap',
              color: SETTINGS_THEME.textPrimary,
              pointerEvents: 'auto',
              boxSizing: 'border-box',
            }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1px', minWidth: 0 }}>
              <div style={{ fontSize: '9.5px', fontWeight: 900, letterSpacing: '0.13em', color: '#f5c842' }}>
                POST TO GLOBAL LEADERBOARD · {physicsMode === 'realistic' ? 'REALISTIC SIM' : 'ARCADE'}
              </div>
              <div style={{ fontSize: '11px', fontWeight: 800, color: SETTINGS_THEME.textMuted, display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                {hasValidLap && (
                  <span>
                    LAP <strong style={{ color: '#c8f542' }}>{formatLeaderboardTime(bestLapTime, 'lap')}</strong>
                  </span>
                )}
                {hasValidPit && (
                  <span>
                    PIT <strong style={{ color: '#38bdf8' }}>{formatLeaderboardTime(fastestPit, 'pit')}</strong>
                  </span>
                )}
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <input
                type="text"
                aria-label="Driver name for global leaderboard"
                data-testid="finish-lb-name-input"
                maxLength={16}
                value={driverNameInput}
                onChange={handleDriverNameChange}
                placeholder="Driver Name"
                style={{
                  width: '138px',
                  height: '32px',
                  padding: '0 9px',
                  borderRadius: '6px',
                  border: `2px solid ${SETTINGS_THEME.cardBorder}`,
                  background: SETTINGS_THEME.card,
                  color: SETTINGS_THEME.textPrimary,
                  fontFamily: 'inherit',
                  fontSize: '12px',
                  fontWeight: 800,
                  outline: 'none',
                  boxSizing: 'border-box',
                }}
              />

              {lbResult ? (
                <span
                  data-testid="finish-lb-rank-badge"
                  style={{
                    minHeight: '32px',
                    padding: '0 12px',
                    borderRadius: '6px',
                    border: `2px solid ${INK}`,
                    background: '#22c55e',
                    color: INK,
                    display: 'inline-flex',
                    alignItems: 'center',
                    fontSize: '11.5px',
                    fontWeight: 900,
                    letterSpacing: '0.07em',
                    whiteSpace: 'nowrap',
                  }}
                >
                  RANK #{lbResult.rank} GLOBAL!
                </span>
              ) : (
                <button
                  type="button"
                  data-testid="finish-submit-lb-btn"
                  disabled={submittingLb}
                  onClick={handleSubmitLeaderboard}
                  style={{
                    minHeight: '32px',
                    padding: '5px 13px',
                    borderRadius: '6px',
                    border: `2px solid ${INK}`,
                    background: submittingLb ? '#334155' : '#f5c842',
                    color: submittingLb ? '#cbd5e1' : INK,
                    fontFamily: 'inherit',
                    fontSize: '11px',
                    fontWeight: 900,
                    letterSpacing: '0.08em',
                    cursor: submittingLb ? 'default' : 'pointer',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {submittingLb ? 'SUBMITTING...' : 'SUBMIT TIME'}
                </button>
              )}
            </div>

            {lbError && (
              <div
                data-testid="finish-lb-error"
                style={{
                  width: '100%',
                  fontSize: '10.5px',
                  fontWeight: 800,
                  color: '#fca5a5',
                }}
              >
                {lbError}
              </div>
            )}
          </div>
        )}

        {/* BOTTOM-CENTER CTA BAR */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'center',
            gap: vp.isPortrait ? '6px' : '8px',
            flexWrap: 'wrap',
            maxWidth: '100%',
            boxSizing: 'border-box',
            pointerEvents: 'auto',
          }}
        >
          <button
            type="button"
            data-testid="finish-race-again-btn"
            onClick={handleAction(onRaceAgain)}
            style={{
              ...cardStyle,
              background: '#22c55e',
              color: INK,
              padding: vp.isPortrait ? '7px 14px' : '9px 20px',
              cursor: 'pointer',
              fontFamily: 'inherit',
              fontSize: vp.isPortrait ? '11.5px' : '13.5px',
              fontWeight: 900,
              letterSpacing: '0.08em',
              boxShadow: `5px 5px 0 ${INK}`,
            }}
          >
            <span style={{ ...unskewStyle, display: 'inline-block' }}>RACE AGAIN</span>
          </button>

          <button
            type="button"
            data-testid="finish-share-card-btn"
            onClick={handleShareCard}
            disabled={shareCardStatus === 'saving'}
            style={{
              ...cardStyle,
              background: shareCardStatus && shareCardStatus !== 'saving' && shareCardStatus !== 'FAILED'
                ? '#22c55e'
                : '#a855f7',
              color: shareCardStatus && shareCardStatus !== 'saving' && shareCardStatus !== 'FAILED'
                ? INK
                : '#ffffff',
              padding: vp.isPortrait ? '7px 11px' : '9px 14px',
              cursor: shareCardStatus === 'saving' ? 'default' : 'pointer',
              fontFamily: 'inherit',
              fontSize: vp.isPortrait ? '11px' : '12.5px',
              fontWeight: 900,
              letterSpacing: '0.07em',
              whiteSpace: 'nowrap',
            }}
          >
            <span style={{ ...unskewStyle, display: 'inline-block' }}>
              {shareCardStatus === 'saving'
                ? 'RENDERING...'
                : shareCardStatus || '📸 SHARE CARD'}
            </span>
          </button>

          <button
            type="button"
            data-testid="finish-challenge-link-btn"
            onClick={handleChallengeLink}
            disabled={!hasValidLap}
            title={hasValidLap ? 'Copy a rival challenge link for your best lap' : 'Set a valid lap time to create a rival challenge link'}
            style={{
              ...cardStyle,
              background: challengeCopyStatus
                ? '#22c55e'
                : hasValidLap
                  ? '#f97316'
                  : '#334155',
              color: challengeCopyStatus
                ? INK
                : hasValidLap
                  ? '#ffffff'
                  : '#94a3b8',
              padding: vp.isPortrait ? '7px 11px' : '9px 14px',
              cursor: hasValidLap ? 'pointer' : 'not-allowed',
              opacity: hasValidLap ? 1 : 0.72,
              fontFamily: 'inherit',
              fontSize: vp.isPortrait ? '11px' : '12.5px',
              fontWeight: 900,
              letterSpacing: '0.07em',
              whiteSpace: 'nowrap',
            }}
          >
            <span style={{ ...unskewStyle, display: 'inline-block' }}>
              {challengeCopyStatus || '⚔️ CHALLENGE LINK'}
            </span>
          </button>

          <button
            type="button"
            data-testid="finish-garage-btn"
            onClick={handleAction(onTeamGarage)}
            style={{
              ...cardStyle,
              background: '#f5c842',
              color: INK,
              padding: vp.isPortrait ? '7px 12px' : '9px 16px',
              cursor: 'pointer',
              fontFamily: 'inherit',
              fontSize: vp.isPortrait ? '11px' : '13px',
              fontWeight: 900,
              letterSpacing: '0.07em',
            }}
          >
            <span style={{ ...unskewStyle, display: 'inline-block' }}>TEAM GARAGE</span>
          </button>

          <button
            type="button"
            data-testid="finish-home-btn"
            onClick={handleAction(onHome)}
            style={{
              ...cardStyle,
              background: PANEL_BG,
              color: INK,
              padding: vp.isPortrait ? '7px 11px' : '9px 15px',
              cursor: 'pointer',
              fontFamily: 'inherit',
              fontSize: vp.isPortrait ? '11px' : '13px',
              fontWeight: 900,
              letterSpacing: '0.07em',
            }}
          >
            <span style={{ ...unskewStyle, display: 'inline-block' }}>HOME</span>
          </button>

          <button
            type="button"
            data-testid="finish-leaderboard-btn"
            onClick={handleAction(onOpenLeaderboard)}
            style={{
              ...cardStyle,
              background: '#f5c842',
              color: INK,
              padding: vp.isPortrait ? '7px 10px' : '9px 13px',
              cursor: 'pointer',
              fontFamily: 'inherit',
              fontSize: vp.isPortrait ? '11px' : '12.5px',
              fontWeight: 900,
              letterSpacing: '0.07em',
            }}
          >
            <span style={{ ...unskewStyle, display: 'inline-block' }}>🏆 LEADERBOARD</span>
          </button>

          <button
            type="button"
            onClick={handleAction(onOpenSettings)}
            style={{
              ...cardStyle,
              background: '#38bdf8',
              color: INK,
              padding: vp.isPortrait ? '7px 10px' : '9px 14px',
              cursor: 'pointer',
              fontFamily: 'inherit',
              fontSize: vp.isPortrait ? '11px' : '12.5px',
              fontWeight: 900,
              letterSpacing: '0.07em',
            }}
          >
            <span style={{ ...unskewStyle, display: 'inline-block' }}>SETTINGS</span>
          </button>

          <button
            type="button"
            data-testid="finish-feedback-btn"
            onClick={handleAction(onOpenFeedback)}
            style={{
              ...cardStyle,
              background: '#1e293b',
              color: '#f8fafc',
              padding: vp.isPortrait ? '7px 10px' : '9px 13px',
              cursor: 'pointer',
              fontFamily: 'inherit',
              fontSize: vp.isPortrait ? '11px' : '12px',
              fontWeight: 900,
              letterSpacing: '0.07em',
            }}
          >
            <span style={{ ...unskewStyle, display: 'inline-block' }}>FEEDBACK</span>
          </button>

          <button
            type="button"
            data-testid="finish-support-btn"
            onClick={handleAction(onOpenSupport)}
            style={{
              ...cardStyle,
              background: '#ffdd00',
              color: INK,
              padding: vp.isPortrait ? '7px 10px' : '9px 13px',
              cursor: 'pointer',
              fontFamily: 'inherit',
              fontSize: vp.isPortrait ? '11px' : '12px',
              fontWeight: 900,
              letterSpacing: '0.07em',
            }}
          >
            <span style={{ ...unskewStyle, display: 'inline-block' }}>☕ SUPPORT</span>
          </button>
        </div>

        <div style={{ display: 'flex', justifyContent: 'center', marginTop: '6px' }}>
          <AdSlot slotId="finish-banner" screen="finish" compact />
        </div>
      </div>
    </div>
  );
}

export default FinishOverlay;
