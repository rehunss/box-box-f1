import React, { useState } from 'react';
import { getTeamPalette } from '../../borrowed/vehicle/liveries2026.js';
import {
  COMPOUND_META,
  DARK_PANEL,
  DEEP_DARK,
  INK,
  formatStandingGap,
  getSafeColorOnDark,
} from './hudTheme.js';

const ROW_HEIGHT = 22;
const VIEWPORT_HEIGHT = 11 * ROW_HEIGHT; // 242px max inner height (268px total w/ header)

function buildFocusRows(standings) {
  if (standings.length <= 11) {
    return standings.map((row, idx) => ({ type: 'row', row, slot: idx }));
  }

  const playerIdx = standings.findIndex((r) => r.isPlayer);
  if (playerIdx < 0 || playerIdx <= 7) {
    return standings.slice(0, 11).map((row, idx) => ({ type: 'row', row, slot: idx }));
  }

  // Show P1..P3 + 7-row sliding window centered on player (with thin separator between)
  const items = standings.slice(0, 3).map((row, idx) => ({ type: 'row', row, slot: idx }));
  const windowSize = 7;
  let start = Math.max(3, playerIdx - 3);
  if (start + windowSize > standings.length) {
    start = standings.length - windowSize;
  }
  items.push({ type: 'sep', key: 'focus-sep' });
  for (let i = 0; i < windowSize; i += 1) {
    const row = standings[start + i];
    if (row) items.push({ type: 'row', row, slot: 3 + i });
  }
  return items;
}

function StandingRow({ row, leader, gapMode, style }) {
  const rowPalette = getTeamPalette(row.teamId);
  const comp = COMPOUND_META[row.compound] ?? COMPOUND_META.soft;
  const isMe = Boolean(row.isPlayer);
  const delta = row.positionDelta ?? 0;

  return (
    <div
      style={{
        height: `${ROW_HEIGHT - 1}px`,
        display: 'flex',
        alignItems: 'center',
        gap: '3.5px',
        padding: '0 4px 0 3px',
        borderRadius: '3px',
        background: isMe
          ? 'rgba(255, 255, 255, 0.21)'
          : 'rgba(255, 255, 255, 0.03)',
        border: isMe
          ? `1.5px solid ${getSafeColorOnDark(rowPalette.accent || '#ffd22b', DARK_PANEL)}`
          : '1.5px solid transparent',
        color: '#ffffff',
        boxSizing: 'border-box',
        ...style,
      }}
    >
      <span
        style={{
          width: '15px',
          fontSize: '9.5px',
          fontWeight: 900,
          textAlign: 'right',
          color: isMe ? '#ffd22b' : '#cbd5e1',
          flexShrink: 0,
        }}
      >
        {row.position}
      </span>

      <span
        style={{
          width: '3.5px',
          height: '13px',
          borderRadius: '1px',
          background: rowPalette.primary,
          border: `1px solid ${INK}`,
          flexShrink: 0,
        }}
      />

      <span
        style={{
          fontSize: '10px',
          fontWeight: 900,
          letterSpacing: '0.04em',
          width: '25px',
          flexShrink: 0,
        }}
      >
        {row.code}
      </span>

      {delta !== 0 ? (
        <span
          style={{
            fontSize: '8px',
            fontWeight: 900,
            color: delta > 0 ? '#22e568' : '#ff5252',
            width: '13px',
            textAlign: 'center',
            flexShrink: 0,
            lineHeight: 1,
          }}
        >
          {delta > 0 ? `▲${delta}` : `▼${Math.abs(delta)}`}
        </span>
      ) : null}

      <span
        style={{
          flex: 1,
          fontSize: '9.5px',
          fontWeight: 800,
          textAlign: 'right',
          color: row.inPit ? '#00d2be' : row.position === 1 ? '#ffd22b' : '#cbd5e1',
          whiteSpace: 'nowrap',
          overflow: 'hidden',
        }}
      >
        {row.inPit ? 'IN PIT' : formatStandingGap(row, leader, gapMode)}
      </span>

      {row.inPit && (
        <span
          style={{
            padding: '0 3px',
            height: '13px',
            borderRadius: '3px',
            background: '#00d2be',
            color: INK,
            fontSize: '7.5px',
            fontWeight: 900,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          PIT
        </span>
      )}

      {!row.inPit && row.isFastestLap && (
        <span
          title="Fastest Lap"
          style={{
            width: '14px',
            height: '13px',
            borderRadius: '3px',
            background: '#a855f7',
            color: '#ffffff',
            fontSize: '7.5px',
            fontWeight: 900,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          FL
        </span>
      )}

      {row.penaltySeconds > 0 && (
        <span
          title={`+${row.penaltySeconds}s Penalty`}
          style={{
            padding: '0 2px',
            height: '13px',
            borderRadius: '3px',
            background: '#ef4444',
            color: '#ffffff',
            fontSize: '7.5px',
            fontWeight: 900,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          +{row.penaltySeconds}s
        </span>
      )}

      <span
        style={{
          width: '13px',
          height: '13px',
          borderRadius: '50%',
          background: comp.bg,
          color: comp.fg,
          border: `1.5px solid ${INK}`,
          fontSize: '8px',
          fontWeight: 900,
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
        }}
      >
        {comp.short}
      </span>
    </div>
  );
}

export function StandingsTower({
  standings = [],
  gapMode = 'interval',
  flagSignal = 'GREEN',
  isPortrait = false,
  compactHeight = false,
  onGapModeToggle,
}) {
  const [viewMode, setViewMode] = useState('focus'); // 'focus' | 'all'
  const [expandedCompact, setExpandedCompact] = useState(false);

  if (!Array.isArray(standings) || standings.length === 0) return null;

  const leader = standings[0] ?? null;
  const playerRow = standings.find((r) => r.isPlayer) ?? null;
  const collapseTower = isPortrait || compactHeight;

  if (collapseTower && !expandedCompact) {
    return (
      <button
        type="button"
        data-testid="live-standings-chip"
        onClick={() => setExpandedCompact(true)}
        style={{
          background: 'rgba(18, 24, 33, 0.90)',
          border: `2.5px solid ${INK}`,
          boxShadow: `3px 3px 0 ${INK}`,
          borderRadius: '6px',
          padding: '4px 10px',
          color: '#ffd22b',
          fontFamily: 'inherit',
          fontSize: '11px',
          fontWeight: 900,
          letterSpacing: '0.08em',
          cursor: 'pointer',
          pointerEvents: 'auto',
        }}
      >
        P{playerRow?.position ?? 11}/{standings.length} · TIMING ▾
      </button>
    );
  }

  const isAll = viewMode === 'all';
  const focusItems = isAll ? null : buildFocusRows(standings);

  const handleToggle = (event) => {
    event.currentTarget.blur();
    if (onGapModeToggle) onGapModeToggle();
  };

  const handleViewToggle = (event) => {
    event.currentTarget.blur();
    setViewMode((prev) => (prev === 'focus' ? 'all' : 'focus'));
  };

  return (
    <div
      data-testid="live-standings-tower"
      style={{
        width: '212px',
        background: 'rgba(18, 24, 33, 0.90)',
        border: `2.5px solid ${INK}`,
        boxShadow: `4px 4px 0 ${INK}`,
        borderRadius: '7px',
        overflow: 'hidden',
        pointerEvents: 'auto',
      }}
    >
      {/* Header: F1 LIVE + FOCUS/ALL 22 + Gap Mode toggle */}
      <div
        style={{
          height: '26px',
          background: DEEP_DARK,
          borderBottom: `2px solid ${INK}`,
          padding: '0 5px 0 7px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '4px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
          <span
            style={{
              width: '6.5px',
              height: '6.5px',
              borderRadius: '50%',
              background: flagSignal === 'YELLOW' ? '#f5c842' : '#ef4444',
              boxShadow:
                flagSignal === 'YELLOW'
                  ? '0 0 6px rgba(245, 200, 66, 0.9)'
                  : '0 0 6px rgba(239, 68, 68, 0.9)',
              flexShrink: 0,
            }}
          />
          <span
            style={{
              fontSize: '9.5px',
              fontWeight: 900,
              letterSpacing: '0.09em',
              color: '#f1f5f9',
            }}
          >
            LIVE
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '3px' }}>
          <button
            type="button"
            onClick={handleViewToggle}
            title="Switch between Focus window and full 22-driver list"
            data-testid="standings-view-toggle"
            style={{
              background: isAll ? '#22c55e' : '#243040',
              color: isAll ? INK : '#e2e8f0',
              border: `1.5px solid ${INK}`,
              borderRadius: '4px',
              padding: '1px 4px',
              fontFamily: 'inherit',
              fontSize: '8px',
              fontWeight: 900,
              letterSpacing: '0.06em',
              cursor: 'pointer',
              lineHeight: 1.35,
            }}
          >
            {isAll ? 'ALL 22' : 'FOCUS'}
          </button>

          <button
            type="button"
            onClick={handleToggle}
            title="Toggle gap display between Interval and Leader (G)"
            data-testid="gap-mode-toggle"
            style={{
              background: '#243040',
              color: gapMode === 'interval' ? '#38bdf8' : '#ffd22b',
              border: `1.5px solid ${INK}`,
              borderRadius: '4px',
              padding: '1px 4.5px',
              fontFamily: 'inherit',
              fontSize: '8px',
              fontWeight: 900,
              letterSpacing: '0.07em',
              cursor: 'pointer',
              lineHeight: 1.35,
            }}
          >
            {gapMode === 'interval' ? 'INTERVAL [G]' : 'LEADER [G]'}
          </button>

          {collapseTower && (
            <button
              type="button"
              onClick={() => setExpandedCompact(false)}
              style={{
                background: '#334155',
                color: '#ffffff',
                border: `1.5px solid ${INK}`,
                borderRadius: '4px',
                padding: '1px 4px',
                fontFamily: 'inherit',
                fontSize: '8px',
                fontWeight: 900,
                cursor: 'pointer',
              }}
            >
              ✕
            </button>
          )}
        </div>
      </div>

      {/* Strictly capped 242px inner height so it NEVER overlaps TrackMiniMap at 1280x720 */}
      {isAll ? (
        <div
          style={{
            height: `${VIEWPORT_HEIGHT}px`,
            overflowY: 'auto',
            padding: '2px',
            display: 'flex',
            flexDirection: 'column',
            gap: '1px',
          }}
        >
          {standings.map((row) => (
            <StandingRow
              key={row.id || `${row.teamId}-${row.code}`}
              row={row}
              leader={leader}
              gapMode={gapMode}
              style={{ flexShrink: 0 }}
            />
          ))}
        </div>
      ) : (
        <div
          style={{
            height: `${VIEWPORT_HEIGHT}px`,
            padding: '2px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'flex-start',
            gap: '1px',
            overflow: 'hidden',
          }}
        >
          {focusItems.map((item) => {
            if (item.type === 'sep') {
              return (
                <div
                  key={item.key}
                  style={{
                    height: '5px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: '0 6px',
                  }}
                >
                  <div
                    style={{
                      width: '100%',
                      borderTop: '1.5px dashed rgba(159, 176, 196, 0.45)',
                    }}
                  />
                </div>
              );
            }
            const { row } = item;
            return (
              <StandingRow
                key={row.id || `${row.teamId}-${row.code}`}
                row={row}
                leader={leader}
                gapMode={gapMode}
                style={{
                  transition: 'background 180ms ease, border-color 180ms ease',
                }}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}

export default StandingsTower;
