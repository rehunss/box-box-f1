import React, { useCallback, useEffect, useState } from 'react';
import { getTeamPalette } from '../../borrowed/vehicle/liveries2026.js';
import { fetchLeaderboard } from '../net/globalHubClient.js';
import { formatLeaderboardTime } from '../net/leaderboardValidation.js';
import {
  HUD_FONT,
  INK,
  SETTINGS_THEME,
  cardStyle,
  getContrastTextColor,
  unskewStyle,
} from './hudTheme.js';

const MODE_OPTIONS = [
  { id: 'arcade', label: 'ARCADE', testId: 'lb-mode-arcade' },
  { id: 'realistic', label: 'REALISTIC SIM', testId: 'lb-mode-realistic' },
];

const BOARD_TABS = [
  { id: 'lap', label: 'FASTEST LAPS', testId: 'lb-tab-lap' },
  { id: 'pit', label: 'FASTEST PIT STOPS', testId: 'lb-tab-pit' },
];

function getRankBadgeStyle(rank) {
  if (rank === 1) {
    return { background: '#f5c842', color: INK, borderColor: '#fde68a' };
  }
  if (rank === 2) {
    return { background: '#cbd5e1', color: INK, borderColor: '#f8fafc' };
  }
  if (rank === 3) {
    return { background: '#f97316', color: INK, borderColor: '#fdba74' };
  }
  return { background: '#263244', color: '#cbd5e1', borderColor: '#334155' };
}

export function LeaderboardModal({
  open = false,
  initialMode = 'arcade',
  initialType = 'lap',
  highlightDriverName = '',
  onClose,
}) {
  const [mode, setMode] = useState(initialMode === 'realistic' ? 'realistic' : 'arcade');
  const [type, setType] = useState(initialType === 'pit' ? 'pit' : 'lap');
  const [entries, setEntries] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [refreshTick, setRefreshTick] = useState(0);

  // Sync initialMode / initialType whenever the modal opens
  useEffect(() => {
    if (!open) return;
    setMode(initialMode === 'realistic' ? 'realistic' : 'arcade');
    setType(initialType === 'pit' ? 'pit' : 'lap');
  }, [open, initialMode, initialType]);

  // Escape closes cleanly (capture phase, matching InfoLegalModal)
  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        event.preventDefault();
        onClose?.();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open, onClose]);

  // Fetch top 50 leaderboard whenever modal is open or filters/refresh change
  useEffect(() => {
    if (!open) return undefined;
    let cancelled = false;
    setLoading(true);
    setError(null);

    fetchLeaderboard({ track: 'silverstone', mode, type, limit: 50 })
      .then((res) => {
        if (cancelled) return;
        if (res?.ok) {
          setEntries(Array.isArray(res.entries) ? res.entries : []);
          setTotalCount(Number.isFinite(res.totalCount) ? res.totalCount : (res.entries?.length || 0));
          setError(null);
        } else {
          setEntries([]);
          setTotalCount(0);
          setError(res?.error || 'Offline — unable to load global leaderboard.');
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setEntries([]);
        setTotalCount(0);
        setError(err?.message || 'Offline — unable to load global leaderboard.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, mode, type, refreshTick]);

  const handleRefresh = useCallback(() => {
    setRefreshTick((t) => t + 1);
  }, []);

  if (!open) return null;

  const highlightNorm = String(highlightDriverName || '').trim().toLowerCase();

  return (
    <div
      data-testid="leaderboard-modal"
      role="dialog"
      aria-modal="true"
      aria-label="Global Leaderboard"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
      onKeyDown={(e) => e.stopPropagation()}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 96,
        background: 'rgba(8, 12, 18, 0.78)',
        backdropFilter: 'blur(5px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '12px',
        boxSizing: 'border-box',
        fontFamily: HUD_FONT,
        userSelect: 'none',
      }}
    >
      <div
        style={{
          width: 'min(96vw, 580px)',
          maxHeight: 'min(92dvh, 660px)',
          background: SETTINGS_THEME.surface,
          border: `4px solid ${SETTINGS_THEME.cardBorder}`,
          boxShadow: `8px 8px 0 ${INK}`,
          borderRadius: '10px',
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
          color: SETTINGS_THEME.textPrimary,
          boxSizing: 'border-box',
        }}
      >
        {/* HEADER */}
        <div
          style={{
            background: SETTINGS_THEME.headerBg,
            borderBottom: `3px solid ${SETTINGS_THEME.cardBorder}`,
            padding: '10px 14px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
            flexWrap: 'wrap',
          }}
        >
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: '9px', fontWeight: 900, letterSpacing: '0.16em', color: '#f5c842' }}>
              SILVERSTONE GP · GLOBAL RANKINGS
            </div>
            <div style={{ fontSize: '20px', fontWeight: 900, letterSpacing: '0.06em', lineHeight: 1.08 }}>
              🏆 LEADERBOARD
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
            <button
              type="button"
              data-testid="lb-refresh-btn"
              disabled={loading}
              onClick={handleRefresh}
              style={{
                minHeight: '32px',
                padding: '5px 11px',
                borderRadius: '6px',
                border: `2px solid ${SETTINGS_THEME.cardBorder}`,
                background: SETTINGS_THEME.card,
                color: loading ? '#94a3b8' : '#38bdf8',
                fontFamily: 'inherit',
                fontSize: '10.5px',
                fontWeight: 900,
                letterSpacing: '0.08em',
                cursor: loading ? 'default' : 'pointer',
              }}
            >
              {loading ? 'SYNCING...' : '↻ REFRESH'}
            </button>

            <button
              type="button"
              data-testid="lb-close-btn"
              onClick={() => onClose?.()}
              style={{
                ...cardStyle,
                background: '#ef4444',
                color: '#ffffff',
                padding: '6px 14px',
                cursor: 'pointer',
                fontFamily: 'inherit',
                fontSize: '11.5px',
                fontWeight: 900,
                letterSpacing: '0.08em',
              }}
            >
              <span style={{ ...unskewStyle, display: 'inline-block' }}>CLOSE</span>
            </button>
          </div>
        </div>

        {/* CONTROLS: Mode toggle pills + Board tabs */}
        <div
          style={{
            background: '#131a23',
            borderBottom: `2px solid ${INK}`,
            padding: '8px 12px',
            display: 'flex',
            flexDirection: 'column',
            gap: '7px',
          }}
        >
          {/* Mode Toggle Pills */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '9.5px', fontWeight: 900, letterSpacing: '0.12em', color: SETTINGS_THEME.textMuted }}>
              PHYSICS CLASS
            </span>
            <div style={{ display: 'inline-flex', gap: '6px' }}>
              {MODE_OPTIONS.map((opt) => {
                const active = mode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    data-testid={opt.testId}
                    aria-pressed={active}
                    onClick={() => setMode(opt.id)}
                    style={{
                      minHeight: '28px',
                      padding: '4px 11px',
                      borderRadius: '16px',
                      border: `2px solid ${active ? '#38bdf8' : SETTINGS_THEME.cardBorder}`,
                      background: active ? '#38bdf8' : SETTINGS_THEME.card,
                      color: active ? INK : SETTINGS_THEME.textMuted,
                      fontFamily: 'inherit',
                      fontSize: '10px',
                      fontWeight: 900,
                      letterSpacing: '0.08em',
                      cursor: 'pointer',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Board Tabs */}
          <div
            role="tablist"
            aria-label="Leaderboard Category"
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(2, 1fr)',
              gap: '6px',
            }}
          >
            {BOARD_TABS.map((t) => {
              const active = type === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  data-testid={t.testId}
                  onClick={() => setType(t.id)}
                  style={{
                    minHeight: '34px',
                    padding: '6px 8px',
                    borderRadius: '6px',
                    border: `2px solid ${active ? '#f5c842' : INK}`,
                    background: active ? '#f5c842' : '#222c38',
                    color: active ? INK : '#cbd5e1',
                    fontFamily: 'inherit',
                    fontSize: '10.5px',
                    fontWeight: 900,
                    letterSpacing: '0.08em',
                    cursor: 'pointer',
                  }}
                >
                  {t.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* LIST BODY */}
        <div
          className="boxbox-scroll"
          data-testid="lb-list"
          style={{
            flex: 1,
            minHeight: '220px',
            overflowY: 'auto',
            overflowX: 'hidden',
            padding: '10px 12px',
            display: 'flex',
            flexDirection: 'column',
            gap: '5px',
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          {loading ? (
            <div
              data-testid="lb-loading"
              style={{
                flex: 1,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px',
                padding: '32px 16px',
                color: SETTINGS_THEME.textMuted,
                textAlign: 'center',
              }}
            >
              <div style={{ fontSize: '13px', fontWeight: 900, letterSpacing: '0.1em', color: '#38bdf8' }}>
                LOADING GLOBAL STANDINGS...
              </div>
              <div style={{ fontSize: '11px', color: '#94a3b8' }}>
                Silverstone GP · {mode === 'realistic' ? 'Realistic Sim' : 'Arcade'} · {type === 'pit' ? 'Fastest Pit Stops' : 'Fastest Laps'}
              </div>
            </div>
          ) : error ? (
            <div
              data-testid="lb-error"
              style={{
                flex: 1,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '10px',
                padding: '28px 16px',
                textAlign: 'center',
              }}
            >
              <div style={{ fontSize: '13px', fontWeight: 900, letterSpacing: '0.08em', color: '#f97316' }}>
                LEADERBOARD OFFLINE
              </div>
              <div style={{ fontSize: '12px', color: SETTINGS_THEME.textMuted, maxWidth: '380px', lineHeight: 1.4 }}>
                {error}
              </div>
              <button
                type="button"
                onClick={handleRefresh}
                style={{
                  minHeight: '32px',
                  padding: '6px 16px',
                  borderRadius: '6px',
                  border: `2px solid ${INK}`,
                  background: '#38bdf8',
                  color: INK,
                  fontFamily: 'inherit',
                  fontSize: '11px',
                  fontWeight: 900,
                  letterSpacing: '0.08em',
                  cursor: 'pointer',
                }}
              >
                TRY AGAIN
              </button>
            </div>
          ) : entries.length === 0 ? (
            <div
              data-testid="lb-empty"
              style={{
                flex: 1,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                padding: '32px 16px',
                textAlign: 'center',
              }}
            >
              <div style={{ fontSize: '26px', lineHeight: 1 }}>🏁</div>
              <div style={{ fontSize: '13.5px', fontWeight: 900, color: SETTINGS_THEME.textPrimary }}>
                No times yet — set the first benchmark!
              </div>
              <div style={{ fontSize: '11px', color: '#94a3b8' }}>
                Complete a Silverstone race and submit your best {type === 'pit' ? 'pit stop' : 'lap'} time from the podium screen.
              </div>
            </div>
          ) : (
            entries.slice(0, 50).map((entry, idx) => {
              const rank = Number.isFinite(entry.rank) ? entry.rank : idx + 1;
              const badge = getRankBadgeStyle(rank);
              const palette = getTeamPalette(entry.teamId || 'ferrari');
              const shortTeam = palette.shortName || String(entry.teamId || 'F1').slice(0, 3).toUpperCase();
              const isYou =
                Boolean(highlightNorm) &&
                String(entry.driverName || '').trim().toLowerCase() === highlightNorm;

              return (
                <div
                  key={`${entry.driverName || 'drv'}-${rank}-${idx}`}
                  data-testid={isYou ? 'lb-row-you' : `lb-row-${rank}`}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    padding: '6px 9px',
                    borderRadius: '7px',
                    background: isYou ? 'rgba(56, 189, 248, 0.14)' : SETTINGS_THEME.card,
                    border: `2px solid ${isYou ? '#38bdf8' : SETTINGS_THEME.cardBorder}`,
                    boxSizing: 'border-box',
                    minWidth: 0,
                  }}
                >
                  {/* Rank Badge */}
                  <span
                    style={{
                      minWidth: '34px',
                      padding: '2px 5px',
                      borderRadius: '5px',
                      border: `1.5px solid ${badge.borderColor}`,
                      background: badge.background,
                      color: badge.color,
                      fontSize: '11px',
                      fontWeight: 900,
                      textAlign: 'center',
                      letterSpacing: '0.04em',
                      flexShrink: 0,
                    }}
                  >
                    P{rank}
                  </span>

                  {/* Team Color Swatch Bar */}
                  <span
                    aria-hidden="true"
                    style={{
                      width: '4px',
                      height: '20px',
                      borderRadius: '2px',
                      background: palette.primary,
                      flexShrink: 0,
                    }}
                  />

                  {/* Short Team Badge */}
                  <span
                    style={{
                      minWidth: '34px',
                      padding: '2px 5px',
                      borderRadius: '4px',
                      background: palette.primary,
                      color: getContrastTextColor(palette.primary),
                      fontSize: '9.5px',
                      fontWeight: 900,
                      textAlign: 'center',
                      letterSpacing: '0.06em',
                      flexShrink: 0,
                    }}
                  >
                    {shortTeam}
                  </span>

                  {/* Driver Name + YOU Pill */}
                  <div
                    style={{
                      flex: 1,
                      minWidth: 0,
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px',
                      overflow: 'hidden',
                    }}
                  >
                    <span
                      style={{
                        fontSize: '13px',
                        fontWeight: 900,
                        color: SETTINGS_THEME.textPrimary,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {entry.driverName}
                    </span>
                    {isYou && (
                      <span
                        style={{
                          padding: '1px 5px',
                          borderRadius: '4px',
                          background: '#38bdf8',
                          color: INK,
                          fontSize: '8.5px',
                          fontWeight: 900,
                          letterSpacing: '0.08em',
                          flexShrink: 0,
                        }}
                      >
                        YOU
                      </span>
                    )}
                  </div>

                  {/* Right-aligned Tabular Time */}
                  <span
                    style={{
                      fontSize: '13.5px',
                      fontWeight: 900,
                      color: rank === 1 ? '#f5c842' : type === 'pit' ? '#38bdf8' : '#c8f542',
                      fontVariantNumeric: 'tabular-nums',
                      textAlign: 'right',
                      flexShrink: 0,
                      letterSpacing: '0.03em',
                    }}
                  >
                    {formatLeaderboardTime(entry.timeSec, type)}
                  </span>
                </div>
              );
            })
          )}
        </div>

        {/* FOOTER */}
        <div
          style={{
            background: SETTINGS_THEME.headerBg,
            borderTop: `2px solid ${SETTINGS_THEME.cardBorder}`,
            padding: '7px 14px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
            fontSize: '10px',
            fontWeight: 800,
            color: '#94a3b8',
            letterSpacing: '0.07em',
          }}
        >
          <span>TOP 50 · SILVERSTONE GP</span>
          <span>
            {totalCount > 0 ? `${totalCount} RANKED` : 'GLOBAL HUB'}
          </span>
        </div>
      </div>
    </div>
  );
}

export default LeaderboardModal;
