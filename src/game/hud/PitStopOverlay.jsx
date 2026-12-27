import React from 'react';
import {
  DARK_PANEL,
  INK,
  cardStyle,
  getContrastTextColor,
  unskewStyle,
} from './hudTheme.js';

const CORNER_LABELS = ['FL', 'FR', 'RL', 'RR'];
const CORNER_KEYS = ['fl', 'fr', 'rl', 'rr'];

const RESULT_STYLES = {
  perfect: { bg: '#22c55e', fg: INK, label: 'PERFECT' },
  good: { bg: '#f5c842', fg: INK, label: 'GOOD' },
  fumble: { bg: '#ef4444', fg: '#ffffff', label: 'FUMBLE' },
  pending: { bg: '#26303d', fg: '#9fb0c4', label: 'WAIT' },
};

function getCornerResult(cornerResults, idx) {
  if (!cornerResults) return null;
  if (Array.isArray(cornerResults)) return cornerResults[idx] ?? null;
  return cornerResults[CORNER_KEYS[idx]] ?? null;
}

export function PitStopOverlay({ pitState, palette, onPitAction }) {
  const phase = pitState?.phase ?? 'none';

  // High-contrast Unplanned Pit Entry banner ("Forgot to press BOX")
  if (pitState?.unplannedEntry && (phase === 'pit_lane_in' || phase === 'pit_lane_out')) {
    const canLate = Boolean(pitState?.canLateBox);
    return (
      <div
        data-testid="unplanned-pit-banner"
        style={{
          position: 'fixed',
          top: '132px',
          left: '50%',
          transform: 'translateX(-50%)',
          zIndex: 44,
          pointerEvents: 'none',
          maxWidth: '92vw',
        }}
      >
        <div
          style={{
            ...cardStyle,
            background: '#ef4444',
            color: '#ffffff',
            padding: '9px 18px',
            boxShadow: `6px 6px 0 ${INK}`,
            textAlign: 'center',
          }}
        >
          <div style={{ ...unskewStyle, fontSize: '14px', fontWeight: 900, letterSpacing: '0.09em', color: '#fef08a' }}>
            UNPLANNED PIT! CREW NOT READY (+4.2s PANIC DELAY)
          </div>
          <div style={{ ...unskewStyle, fontSize: '11px', fontWeight: 800, letterSpacing: '0.06em', marginTop: '2px' }}>
            {canLate
              ? 'PRESS [B] NOW TO WARN CREW (+1.8s INSTEAD)!'
              : 'CREW SCRAMBLING TO FIND YOUR TYRES!'}
          </div>
        </div>
      </div>
    );
  }

  // Sleek double-stack waiting pill if teammate occupies the box
  if (phase === 'entering_box' && pitState?.waitingForBox) {
    return (
      <div
        data-testid="pitstop-waiting-pill"
        style={{
          position: 'fixed',
          bottom: '160px',
          left: '50%',
          transform: 'translateX(-50%)',
          zIndex: 42,
          pointerEvents: 'none',
        }}
      >
        <div
          style={{
            ...cardStyle,
            background: '#f59e0b',
            color: INK,
            padding: '8px 20px',
            boxShadow: `5px 5px 0 ${INK}`,
          }}
        >
          <div style={{ ...unskewStyle, fontSize: '15px', fontWeight: 900, letterSpacing: '0.1em' }}>
            DOUBLE-STACK HOLD · WAITING FOR TEAMMATE
          </div>
        </div>
      </div>
    );
  }

  if (phase !== 'servicing' && phase !== 'releasing') return null;

  const isReleasing = phase === 'releasing';
  const scrambleTimer = Math.max(0, Number(pitState?.unplannedScrambleTimer ?? 0));
  const isPanicking = phase === 'servicing' && scrambleTimer > 0;
  const stopTimer = Number.isFinite(pitState?.stopTimer) ? pitState.stopTimer : 0;
  const activeIdx = Math.max(0, Math.min(3, pitState?.activeCornerIndex ?? 0));
  const cursor = Math.max(0, Math.min(1, pitState?.cursor ?? 0.5));
  const releaseLight = pitState?.releaseLight ?? (isReleasing ? 'green' : 'red');
  const nextCompound = String(pitState?.nextCompound || 'medium').toUpperCase();
  const fumbleSparks = pitState?.fumbleSparks ?? 0;

  const handleTrigger = (event) => {
    event.currentTarget.blur();
    if (onPitAction) onPitAction();
  };

  return (
    <div
      data-testid="pitstop-overlay"
      style={{
        position: 'fixed',
        bottom: '48px',
        left: '44%',
        transform: 'translateX(-50%)',
        zIndex: 45,
        width: '384px',
        maxWidth: 'calc(100vw - 490px)',
        pointerEvents: 'auto',
      }}
    >
      <div
        style={{
          ...cardStyle,
          background: DARK_PANEL,
          color: '#ffffff',
          overflow: 'hidden',
          boxShadow:
            fumbleSparks > 0
              ? `6px 6px 0 ${INK}, 0 0 22px rgba(239, 68, 68, 0.75)`
              : isReleasing
                ? `6px 6px 0 ${INK}, 0 0 24px rgba(34, 197, 94, 0.8)`
                : `6px 6px 0 ${INK}`,
        }}
      >
        {/* Top Accent Header + Traffic Lights + Live Stopwatch */}
        <div
          style={{
            background: palette.primary,
            color: getContrastTextColor(palette.primary),
            borderBottom: `3px solid ${INK}`,
            padding: '7px 14px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px',
          }}
        >
          <div style={{ ...unskewStyle, display: 'flex', alignItems: 'center', gap: '8px' }}>
            <div>
              <div style={{ fontSize: '9px', fontWeight: 900, letterSpacing: '0.16em', opacity: 0.92 }}>
                {palette.shortName} PIT BOX
              </div>
              <div style={{ fontSize: '15px', fontWeight: 900, letterSpacing: '0.07em', lineHeight: 1.05 }}>
                {isReleasing ? 'BOX COMPLETE!' : `FITTING ${nextCompound}`}
              </div>
            </div>
          </div>

          {/* Overhead Red / Amber / Green Traffic Light Trio */}
          <div
            style={{
              ...unskewStyle,
              background: '#0f141b',
              border: `2px solid ${INK}`,
              borderRadius: '14px',
              padding: '3px 7px',
              display: 'flex',
              alignItems: 'center',
              gap: '5px',
            }}
          >
            {['red', 'amber', 'green'].map((light) => {
              const on = releaseLight === light;
              const color =
                light === 'red' ? '#ff2424' : light === 'amber' ? '#f5c842' : '#22e568';
              const offBg =
                light === 'red' ? '#3a1818' : light === 'amber' ? '#383015' : '#13301f';
              return (
                <span
                  key={light}
                  style={{
                    width: '12px',
                    height: '12px',
                    borderRadius: '50%',
                    background: on ? color : offBg,
                    border: `1.5px solid ${INK}`,
                    boxShadow: on ? `0 0 10px ${color}` : 'none',
                    display: 'inline-block',
                  }}
                />
              );
            })}
          </div>

          {/* Live Stopwatch */}
          <div
            style={{
              ...unskewStyle,
              background: '#0f141b',
              border: `2px solid ${INK}`,
              borderRadius: '5px',
              padding: '2px 9px',
              fontSize: '20px',
              fontWeight: 900,
              color: isReleasing ? '#22e568' : '#ffd22b',
              minWidth: '68px',
              textAlign: 'right',
              lineHeight: 1.1,
            }}
          >
            {stopTimer.toFixed(2)}s
          </div>
        </div>

        {/* Body */}
        <div style={{ ...unskewStyle, padding: '10px 14px 12px 14px', display: 'flex', flexDirection: 'column', gap: '9px' }}>
          {/* 4-Corner Wheel Status Chips */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '6px' }}>
            {CORNER_LABELS.map((label, idx) => {
              const raw = getCornerResult(pitState?.cornerResults, idx);
              const key = raw === 'perfect' || raw === 'good' || raw === 'fumble' ? raw : 'pending';
              const styleDef = RESULT_STYLES[key];
              const isActive = !isReleasing && idx === activeIdx && key === 'pending';
              return (
                <div
                  key={label}
                  data-testid={`pit-wheel-${label.toLowerCase()}`}
                  style={{
                    background: styleDef.bg,
                    color: styleDef.fg,
                    border: isActive ? '2.5px solid #38bdf8' : `2px solid ${INK}`,
                    borderRadius: '5px',
                    padding: '4px 4px',
                    textAlign: 'center',
                    boxShadow: isActive ? '0 0 10px rgba(56, 189, 248, 0.7)' : 'none',
                  }}
                >
                  <div style={{ fontSize: '12px', fontWeight: 900, lineHeight: 1.05 }}>{label}</div>
                  <div style={{ fontSize: '8.5px', fontWeight: 900, letterSpacing: '0.07em', opacity: 0.9 }}>
                    {isActive ? 'GUN!' : styleDef.label}
                  </div>
                </div>
              );
            })}
          </div>

          {isReleasing ? (
            <div
              style={{
                background: '#22c55e',
                color: INK,
                border: `3px solid ${INK}`,
                borderRadius: '7px',
                padding: '10px 14px',
                textAlign: 'center',
                fontSize: '24px',
                fontWeight: 900,
                letterSpacing: '0.14em',
                boxShadow: '0 0 16px rgba(34, 197, 94, 0.65)',
              }}
            >
              GO! GO! GO!
            </div>
          ) : isPanicking ? (
            <div
              data-testid="pit-panic-card"
              style={{
                background: '#ef4444',
                color: '#fef08a',
                border: `3px solid ${INK}`,
                borderRadius: '7px',
                padding: '12px 14px',
                textAlign: 'center',
                boxShadow: `3px 3px 0 ${INK}, 0 0 18px rgba(239, 68, 68, 0.85)`,
              }}
            >
              <div style={{ fontSize: '14px', fontWeight: 900, letterSpacing: '0.07em', lineHeight: 1.15 }}>
                CREW PANIC! HUNTING FOR TYRES... {scrambleTimer.toFixed(1)}s
              </div>
              <div
                style={{
                  fontSize: '10.5px',
                  fontWeight: 800,
                  letterSpacing: '0.08em',
                  color: '#ffffff',
                  marginTop: '4px',
                }}
              >
                NEXT TIME PRESS [B] BEFORE VALE!
              </div>
            </div>
          ) : (
            <>
              {/* Fast-Sweeping Timing Needle Bar */}
              <div
                style={{
                  position: 'relative',
                  height: '24px',
                  borderRadius: '6px',
                  border: `2.5px solid ${INK}`,
                  background: '#ef4444',
                  overflow: 'hidden',
                }}
              >
                {/* Yellow Good Zone: 24%..76% */}
                <div
                  style={{
                    position: 'absolute',
                    top: 0,
                    bottom: 0,
                    left: '24%',
                    width: '52%',
                    background: '#f5c842',
                    borderLeft: `2px solid ${INK}`,
                    borderRight: `2px solid ${INK}`,
                  }}
                />
                {/* Green Perfect Sweet Spot: 38%..62% */}
                <div
                  style={{
                    position: 'absolute',
                    top: 0,
                    bottom: 0,
                    left: '38%',
                    width: '24%',
                    background: '#22c55e',
                    borderLeft: `2px solid ${INK}`,
                    borderRight: `2px solid ${INK}`,
                  }}
                />
                {/* Moving Timing Needle */}
                <div
                  style={{
                    position: 'absolute',
                    top: '-2px',
                    bottom: '-2px',
                    left: `${(cursor * 100).toFixed(2)}%`,
                    width: '7px',
                    transform: 'translateX(-50%)',
                    background: '#ffffff',
                    border: `2px solid ${INK}`,
                    borderRadius: '2px',
                    boxShadow: '0 0 10px rgba(255, 255, 255, 0.95)',
                  }}
                />
              </div>

              {/* Big Clickable Action Button */}
              <button
                type="button"
                data-testid="pit-action-btn"
                onClick={handleTrigger}
                style={{
                  background: '#38bdf8',
                  color: INK,
                  border: `2.5px solid ${INK}`,
                  boxShadow: `3px 3px 0 ${INK}`,
                  borderRadius: '6px',
                  padding: '8px 12px',
                  cursor: 'pointer',
                  fontFamily: 'inherit',
                  fontSize: '13.5px',
                  fontWeight: 900,
                  letterSpacing: '0.09em',
                }}
              >
                SPACE / CLICK — TIGHTEN {CORNER_LABELS[activeIdx]} WHEEL!
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default PitStopOverlay;
