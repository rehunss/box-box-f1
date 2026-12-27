import React from 'react';
import { getTeamPalette } from '../../borrowed/vehicle/liveries2026.js';
import { RadioPortrait3D } from '../scene/RadioPortrait3D.jsx';
import {
  DARK_PANEL,
  INK,
  cardStyle,
  getContrastTextColor,
  getSafeColorOnDark,
  unskewStyle,
} from './hudTheme.js';

const BAR_COUNT = 12;

const MOOD_STYLES = {
  panic: { bg: '#ef4444', fg: '#ffffff', label: 'PANIC' },
  confused: { bg: '#f5c842', fg: INK, label: 'CONFUSED' },
  deadpan: { bg: '#38bdf8', fg: INK, label: 'DEADPAN' },
  hype: { bg: '#22c55e', fg: INK, label: 'HYPE' },
  smug: { bg: '#a855f7', fg: '#ffffff', label: 'SMUG' },
  angry: { bg: '#f97316', fg: '#ffffff', label: 'STEAM' },
};

const ROLE_BADGE_LABELS = {
  driver: 'DRIVER CAM',
  engineer: 'PIT WALL',
  stewards: 'FIA STEWARDS',
};

export function TeamRadioCard({
  transmission,
  driverNumber = 16,
  tCamColor,
  radioPortraitMode = '3d_lite',
  compact = false,
}) {
  const active = Boolean(transmission && transmission.text);
  const teamPalette = getTeamPalette(transmission?.teamId || 'ferrari');
  const role = transmission?.role || 'engineer';
  const headerBg = role === 'stewards' ? '#ef4444' : teamPalette.primary;
  const headerFg = getContrastTextColor(headerBg);
  const accentBar = role === 'stewards' ? '#f5c842' : getSafeColorOnDark(teamPalette.accent || '#ffd22b', '#0f141b');
  const speakerLabel =
    transmission?.speaker ||
    (role === 'stewards' ? 'FIA STEWARDS' : role === 'driver' ? 'DRIVER' : 'RACE ENGINEER');
  const moodKey = String(transmission?.mood || 'deadpan').toLowerCase();
  const moodDef = MOOD_STYLES[moodKey] ?? {
    bg: '#38bdf8',
    fg: INK,
    label: moodKey.toUpperCase().slice(0, 8),
  };
  const elapsed = Number.isFinite(transmission?.elapsed) ? transmission.elapsed : 0;
  const contextTag = transmission?.contextTag || null;

  const cardW = compact ? 228 : 312;
  const portH = compact ? 104 : 148;

  // ALWAYS keep RadioPortrait3D mounted during racing so WebGL context NEVER thrashes!
  return (
    <div
      data-testid="team-radio-card"
      aria-hidden={!active}
      style={{
        position: 'fixed',
        top: compact ? '56px' : '64px',
        right: compact ? '10px' : '22px',
        width: `${cardW}px`,
        zIndex: 25,
        pointerEvents: 'none',
        opacity: active ? 1 : 0,
        transform: active ? 'translateY(0) scale(1)' : 'translateY(-10px) scale(0.97)',
        transition: 'opacity 180ms ease, transform 180ms ease',
        visibility: active ? 'visible' : 'hidden',
      }}
    >
      <div
        style={{
          ...cardStyle,
          background: DARK_PANEL,
          color: '#ffffff',
          overflow: 'hidden',
          boxShadow: `5px 5px 0 ${INK}`,
        }}
      >
        {/* TOP: Persistent Live 3D Character Emotion Portrait */}
        <div
          data-testid="radio-portrait-container"
          style={{
            position: 'relative',
            width: `${cardW}px`,
            height: `${portH}px`,
            background: '#121a24',
            borderBottom: `3px solid ${INK}`,
            overflow: 'hidden',
          }}
        >
          <RadioPortrait3D
            active={active}
            mode={radioPortraitMode}
            compact={compact}
            role={role}
            teamId={transmission?.teamId || 'ferrari'}
            driverNumber={driverNumber}
            tCamColor={tCamColor}
            expression={transmission?.expression ?? 'focus'}
            sweat={transmission?.sweat ?? 0}
          />

          {/* Floating top-left Role Pill */}
          <span
            style={{
              position: 'absolute',
              top: '6px',
              left: '10px',
              background: 'rgba(15, 20, 27, 0.86)',
              color: accentBar,
              border: `2px solid ${INK}`,
              borderRadius: '4px',
              padding: '1px 5px',
              fontSize: compact ? '7.5px' : '8.5px',
              fontWeight: 900,
              letterSpacing: '0.1em',
              ...unskewStyle,
            }}
          >
            {ROLE_BADGE_LABELS[role] ?? 'TEAM RADIO'}
          </span>

          {/* Floating top-right Context + Comic Emotion Badges */}
          <div
            style={{
              position: 'absolute',
              top: '6px',
              right: '10px',
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              ...unskewStyle,
            }}
          >
            {contextTag && (
              <span
                data-testid="radio-context-tag"
                style={{
                  background: '#0f141b',
                  color: '#f8fafc',
                  border: `1.5px solid ${accentBar}`,
                  borderRadius: '4px',
                  padding: '1px 5px',
                  fontSize: compact ? '7px' : '8px',
                  fontWeight: 900,
                  letterSpacing: '0.07em',
                }}
              >
                {contextTag}
              </span>
            )}
            <span
              style={{
                background: moodDef.bg,
                color: moodDef.fg,
                border: `2px solid ${INK}`,
                borderRadius: '4px',
                padding: '1px 5px',
                fontSize: compact ? '7px' : '8.5px',
                fontWeight: 900,
                letterSpacing: '0.08em',
              }}
            >
              {moodDef.label}
            </span>
          </div>
        </div>

        {/* Team Primary Header Bar */}
        <div
          style={{
            background: headerBg,
            color: headerFg,
            borderBottom: `2px solid ${INK}`,
            padding: compact ? '3px 9px' : '4px 12px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
          }}
        >
          <div style={{ ...unskewStyle, display: 'flex', alignItems: 'baseline', gap: '5px', minWidth: 0 }}>
            <span style={{ fontSize: '8px', fontWeight: 900, letterSpacing: '0.13em', opacity: 0.9, flexShrink: 0 }}>
              RADIO ·
            </span>
            <span
              style={{
                fontSize: compact ? '10.5px' : '12px',
                fontWeight: 900,
                letterSpacing: '0.05em',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {String(speakerLabel).toUpperCase()}
            </span>
          </div>
        </div>

        {/* Animated 12-Bar Audio Waveform Equalizer */}
        <div
          style={{
            ...unskewStyle,
            background: '#0f141b',
            borderBottom: `2px solid ${INK}`,
            padding: '3px 12px',
            height: compact ? '16px' : '20px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '3.5px',
          }}
        >
          {Array.from({ length: BAR_COUNT }, (_, idx) => {
            const waveA = Math.abs(Math.sin(elapsed * 11.5 + idx * 0.85));
            const waveB = Math.abs(Math.cos(elapsed * 7.2 - idx * 1.15));
            const heightPct = 22 + Math.round((waveA * 0.62 + waveB * 0.38) * 76);
            return (
              <div
                key={idx}
                style={{
                  flex: 1,
                  height: `${heightPct}%`,
                  minHeight: '3px',
                  borderRadius: '2px',
                  background: accentBar,
                  boxShadow: `0 0 6px ${accentBar}88`,
                  transition: 'height 60ms linear',
                }}
              />
            );
          })}
        </div>

        {/* Crisp 1-2 Line Dialogue Quote */}
        <div
          style={{
            ...unskewStyle,
            padding: compact ? '6px 10px' : '7px 14px 8px 14px',
            fontSize: compact ? '11px' : '12.5px',
            fontWeight: 800,
            lineHeight: 1.24,
            color: '#f8fafc',
          }}
        >
          {active ? <>&ldquo;{transmission.text}&rdquo;</> : ''}
        </div>
      </div>
    </div>
  );
}

export default TeamRadioCard;
