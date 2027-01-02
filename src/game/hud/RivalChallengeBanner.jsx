import React from 'react';
import { getTeamPalette } from '../../borrowed/vehicle/liveries2026.js';
import { formatLeaderboardTime } from '../net/leaderboardValidation.js';
import { evaluateRivalChallenge } from '../share/challengeLink.js';
import {
  DARK_PANEL,
  HUD_FONT,
  INK,
  cardStyle,
  getSafeColorOnDark,
  unskewStyle,
} from './hudTheme.js';

export function RivalChallengeBanner({
  challenge = null,
  variant = 'menu',
  playerBestLapSec = null,
  onDismiss,
  isPortrait = false,
}) {
  if (!challenge || !Number.isFinite(challenge.timeSec)) {
    return null;
  }

  const rivalName = String(challenge.rivalName || 'RIVAL').trim() || 'RIVAL';
  const upperName = rivalName.toUpperCase();
  const targetFormatted = formatLeaderboardTime(challenge.timeSec, 'lap');
  const modeLabel = challenge.mode === 'realistic' ? 'REALISTIC SIM' : 'ARCADE';
  const palette = getTeamPalette(challenge.teamId || 'ferrari');
  const safeAccent = getSafeColorOnDark(palette.accent || '#ffd22b', DARK_PANEL);
  const evaluation = evaluateRivalChallenge(challenge, playerBestLapSec);
  const status = evaluation?.status ?? 'pending';
  const absDeltaStr = Number.isFinite(evaluation?.deltaSec)
    ? Math.abs(evaluation.deltaSec).toFixed(3)
    : null;

  if (variant === 'hud') {
    const isBeaten = status === 'beaten';
    const isShort = status === 'short';

    return (
      <div
        data-testid="rival-challenge-banner"
        data-variant="hud"
        data-status={status}
        style={{
          position: 'fixed',
          top: isPortrait
            ? 'calc(118px + env(safe-area-inset-top, 0px))'
            : 'calc(46px + env(safe-area-inset-top, 0px))',
          left: '50%',
          transform: 'translateX(-50%)',
          zIndex: 26,
          pointerEvents: 'none',
          maxWidth: 'calc(100vw - 24px)',
          fontFamily: HUD_FONT,
          fontVariantNumeric: 'tabular-nums',
        }}
      >
        <div
          style={{
            ...cardStyle,
            background: isBeaten ? '#22c55e' : 'rgba(22, 29, 38, 0.92)',
            color: isBeaten ? INK : '#ffffff',
            border: isBeaten ? `2.5px solid ${INK}` : `2.5px solid ${INK}`,
            boxShadow: isBeaten
              ? `3px 3px 0 ${INK}, 0 0 14px rgba(34, 197, 94, 0.55)`
              : `3px 3px 0 ${INK}`,
            display: 'flex',
            alignItems: 'stretch',
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              width: '7px',
              background: isBeaten ? '#f5c842' : palette.primary,
              flexShrink: 0,
            }}
          />
          <div
            style={{
              ...unskewStyle,
              padding: isPortrait ? '2.5px 9px' : '3px 12px',
              display: 'flex',
              alignItems: 'center',
              gap: '7px',
              whiteSpace: 'nowrap',
              fontSize: isPortrait ? '10px' : '11px',
              fontWeight: 900,
              letterSpacing: '0.07em',
            }}
          >
            {isBeaten && absDeltaStr ? (
              <span>🏆 BEATEN -{absDeltaStr}s! ({upperName})</span>
            ) : (
              <>
                <span>
                  🎯 {upperName} ·{' '}
                  <span style={{ color: '#ffd22b' }}>{targetFormatted}</span>
                </span>
                {isShort && absDeltaStr && (
                  <span
                    style={{
                      background: '#f59e0b',
                      color: INK,
                      borderRadius: '3px',
                      padding: '0.5px 5px',
                      fontSize: '9.5px',
                      fontWeight: 900,
                    }}
                  >
                    +{absDeltaStr}s
                  </span>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (variant === 'finish') {
    const isBeaten = status === 'beaten';
    const isShort = status === 'short';

    const bg = isBeaten
      ? 'linear-gradient(90deg, #16a34a 0%, #22c55e 68%, #f5c842 100%)'
      : isShort
        ? '#1e293b'
        : DARK_PANEL;
    const fg = isBeaten ? INK : isShort ? '#fef3c7' : '#ffffff';
    const borderColor = isBeaten ? INK : isShort ? '#f59e0b' : INK;

    return (
      <div
        data-testid="rival-challenge-banner"
        data-variant="finish"
        data-status={status}
        style={{
          alignSelf: 'center',
          maxWidth: 'min(94vw, 680px)',
          marginBottom: '6px',
          pointerEvents: 'auto',
          fontFamily: HUD_FONT,
          fontVariantNumeric: 'tabular-nums',
        }}
      >
        <div
          style={{
            ...cardStyle,
            background: bg,
            color: fg,
            border: `2.5px solid ${borderColor}`,
            boxShadow: isBeaten
              ? `4px 4px 0 ${INK}, 0 0 16px rgba(34, 197, 94, 0.45)`
              : `4px 4px 0 ${INK}`,
            display: 'flex',
            alignItems: 'stretch',
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              width: '8px',
              background: isBeaten ? '#f5c842' : isShort ? '#f59e0b' : palette.primary,
              flexShrink: 0,
            }}
          />
          <div
            style={{
              ...unskewStyle,
              padding: '5px 14px',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              flexWrap: 'wrap',
              fontSize: '12px',
              fontWeight: 900,
              letterSpacing: '0.07em',
            }}
          >
            {isBeaten && absDeltaStr ? (
              <span>🏆 RIVAL CRUSHED! (-{absDeltaStr}s vs {upperName})</span>
            ) : isShort && absDeltaStr ? (
              <span>
                ⚔️ <span style={{ color: '#fbbf24' }}>+{absDeltaStr}s</span> SHORT OF {upperName}
              </span>
            ) : (
              <span>
                🎯 TARGET: <span style={{ color: '#ffd22b' }}>{targetFormatted}</span> ({upperName})
              </span>
            )}
            <span
              style={{
                background: isBeaten ? INK : 'rgba(255,255,255,0.12)',
                color: isBeaten ? '#ffd22b' : '#cbd5e1',
                borderRadius: '4px',
                padding: '1px 6px',
                fontSize: '9px',
                fontWeight: 900,
                letterSpacing: '0.09em',
              }}
            >
              {modeLabel}
            </span>
          </div>
        </div>
      </div>
    );
  }

  // variant === 'menu'
  return (
    <div
      data-testid="rival-challenge-banner"
      data-variant="menu"
      style={{
        pointerEvents: 'auto',
        maxWidth: '100%',
        fontFamily: HUD_FONT,
        fontVariantNumeric: 'tabular-nums',
      }}
    >
      <div
        style={{
          ...cardStyle,
          background: 'rgba(18, 24, 33, 0.94)',
          color: '#ffffff',
          boxShadow: `5px 5px 0 ${INK}`,
          display: 'flex',
          alignItems: 'stretch',
          overflow: 'hidden',
        }}
      >
        <div style={{ width: isPortrait ? '7px' : '9px', background: palette.primary, flexShrink: 0 }} />
        <div
          style={{
            ...unskewStyle,
            padding: isPortrait ? '3.5px 8px 3.5px 10px' : '5px 10px 5px 12px',
            display: 'flex',
            alignItems: 'center',
            gap: isPortrait ? '6px' : '8px',
            flexWrap: 'wrap',
          }}
        >
          <span
            style={{
              fontSize: isPortrait ? '10px' : '11.5px',
              fontWeight: 900,
              letterSpacing: '0.06em',
              color: '#ffffff',
            }}
          >
            ⚔️ <span style={{ color: safeAccent }}>RIVAL CHALLENGE</span> · BEAT {upperName}&apos;S{' '}
            <span style={{ color: '#ffd22b' }}>{targetFormatted}</span>
          </span>
          <span
            style={{
              background: challenge.mode === 'realistic' ? '#f59e0b' : '#22c55e',
              color: INK,
              borderRadius: '4px',
              padding: '1px 6px',
              fontSize: '9px',
              fontWeight: 900,
              letterSpacing: '0.08em',
            }}
          >
            {modeLabel}
          </span>
          {onDismiss && (
            <button
              type="button"
              data-testid="rival-challenge-dismiss-btn"
              aria-label="Dismiss rival challenge"
              title="Dismiss rival challenge"
              onClick={onDismiss}
              style={{
                background: '#222c38',
                color: '#cbd5e1',
                border: `1.5px solid ${INK}`,
                borderRadius: '4px',
                padding: '1px 6px',
                cursor: 'pointer',
                fontFamily: 'inherit',
                fontSize: '10.5px',
                fontWeight: 900,
                lineHeight: 1.2,
              }}
            >
              ✕
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export default RivalChallengeBanner;
