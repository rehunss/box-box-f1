import React from 'react';
import { INK } from './hudTheme.js';

const XBOX_COLORS = {
  A: { bg: '#22c55e', fg: INK, round: true },
  B: { bg: '#ef4444', fg: '#ffffff', round: true },
  X: { bg: '#3b82f6', fg: '#ffffff', round: true },
  Y: { bg: '#f5c842', fg: INK, round: true },
  LB: { bg: '#334155', fg: '#f8fafc' },
  RB: { bg: '#334155', fg: '#f8fafc' },
  LT: { bg: '#1e293b', fg: '#cbd5e1' },
  RT: { bg: '#1e293b', fg: '#cbd5e1' },
  LS: { bg: '#0f172a', fg: '#ffd22b', round: true },
  RS: { bg: '#0f172a', fg: '#38bdf8', round: true },
  L3: { bg: '#0f172a', fg: '#ffd22b' },
  R3: { bg: '#0f172a', fg: '#38bdf8' },
  'D-Pad': { bg: '#1e293b', fg: '#f8fafc' },
  View: { bg: '#334155', fg: '#e2e8f0' },
  Menu: { bg: '#334155', fg: '#e2e8f0' },
};

const PS_COLORS = {
  '✕': { bg: '#3b82f6', fg: '#ffffff', round: true },
  '○': { bg: '#ef4444', fg: '#ffffff', round: true },
  '□': { bg: '#ec4899', fg: '#ffffff', round: true },
  '△': { bg: '#22c55e', fg: INK, round: true },
  L1: { bg: '#334155', fg: '#f8fafc' },
  R1: { bg: '#334155', fg: '#f8fafc' },
  L2: { bg: '#1e293b', fg: '#cbd5e1' },
  R2: { bg: '#1e293b', fg: '#cbd5e1' },
  L: { bg: '#0f172a', fg: '#ffd22b', round: true },
  R: { bg: '#0f172a', fg: '#38bdf8', round: true },
  L3: { bg: '#0f172a', fg: '#ffd22b' },
  R3: { bg: '#0f172a', fg: '#38bdf8' },
  'D-Pad': { bg: '#1e293b', fg: '#f8fafc' },
  Share: { bg: '#334155', fg: '#e2e8f0' },
  Options: { bg: '#334155', fg: '#e2e8f0' },
};

const NINTENDO_COLORS = {
  B: { bg: '#f5c842', fg: INK, round: true },
  A: { bg: '#ef4444', fg: '#ffffff', round: true },
  Y: { bg: '#22c55e', fg: INK, round: true },
  X: { bg: '#3b82f6', fg: '#ffffff', round: true },
  L: { bg: '#334155', fg: '#f8fafc' },
  R: { bg: '#334155', fg: '#f8fafc' },
  ZL: { bg: '#1e293b', fg: '#cbd5e1' },
  ZR: { bg: '#1e293b', fg: '#cbd5e1' },
  'D-Pad': { bg: '#1e293b', fg: '#f8fafc' },
  '-': { bg: '#334155', fg: '#e2e8f0', round: true },
  '+': { bg: '#334155', fg: '#e2e8f0', round: true },
};

export function ControlGlyph({ badge, family = 'keyboard', size = 'sm' }) {
  const paletteMap =
    family === 'playstation'
      ? PS_COLORS
      : family === 'nintendo'
        ? NINTENDO_COLORS
        : family === 'xbox'
          ? XBOX_COLORS
          : null;
  const spec = paletteMap?.[badge] ?? null;
  const isRound = Boolean(spec?.round);
  const bg = spec?.bg ?? (family === 'keyboard' ? '#1e293b' : '#334155');
  const fg = spec?.fg ?? '#f8fafc';
  const height = size === 'md' ? '22px' : '18px';
  const fontSize = size === 'md' ? '10.5px' : '9px';

  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        minWidth: isRound ? height : 'auto',
        height,
        padding: isRound ? '0' : '0 5px',
        borderRadius: isRound ? '50%' : '4px',
        background: bg,
        color: fg,
        border: `1.5px solid ${INK}`,
        fontSize,
        fontWeight: 900,
        lineHeight: 1,
        letterSpacing: '0.02em',
        boxShadow: `0 1px 0 ${INK}`,
        flexShrink: 0,
      }}
    >
      {badge}
    </span>
  );
}

function getDrivingHints(activeDevice, glyphFamily) {
  const isPad =
    activeDevice === 'xbox' ||
    activeDevice === 'playstation' ||
    activeDevice === 'nintendo' ||
    activeDevice === 'generic';
  const fam = isPad ? (glyphFamily || activeDevice) : 'keyboard';

  if (fam === 'playstation') {
    return [
      { badge: 'L', label: 'Steer' },
      { badge: 'R2', label: 'Gas' },
      { badge: 'L2', label: 'Brake' },
      { badge: '✕', label: 'ERS/Pit' },
      { badge: '○', label: 'Box' },
      { badge: '□', label: '80' },
      { badge: '△', label: 'Cam' },
      { badge: 'R1', label: 'Radio' },
      { badge: 'R3', label: 'Rear' },
      { badge: 'D-Pad', label: 'Tyres/Gap' },
      { badge: 'Options', label: 'Pause' },
    ];
  }
  if (fam === 'nintendo') {
    return [
      { badge: 'LS', label: 'Steer' },
      { badge: 'ZR', label: 'Gas' },
      { badge: 'ZL', label: 'Brake' },
      { badge: 'B', label: 'ERS/Pit' },
      { badge: 'A', label: 'Box' },
      { badge: 'Y', label: '80' },
      { badge: 'X', label: 'Cam' },
      { badge: 'R', label: 'Radio' },
      { badge: 'R3', label: 'Rear' },
      { badge: 'D-Pad', label: 'Tyres/Gap' },
      { badge: '+', label: 'Pause' },
    ];
  }
  if (isPad) {
    return [
      { badge: 'LS', label: 'Steer' },
      { badge: 'RT', label: 'Gas' },
      { badge: 'LT', label: 'Brake' },
      { badge: 'A', label: 'ERS/Pit' },
      { badge: 'B', label: 'Box' },
      { badge: 'X', label: '80' },
      { badge: 'Y', label: 'Cam' },
      { badge: 'RB', label: 'Radio' },
      { badge: 'R3', label: 'Rear' },
      { badge: 'D-Pad', label: 'Tyres/Gap' },
      { badge: 'Menu', label: 'Pause' },
    ];
  }
  return [
    { badge: 'WASD', label: 'Drive' },
    { badge: 'Space', label: 'ERS/Pit' },
    { badge: 'RMB', label: 'Look' },
    { badge: 'V', label: 'Rear' },
    { badge: 'B', label: 'Box' },
    { badge: 'L', label: '80' },
    { badge: '1/2/3', label: 'Tyre' },
    { badge: 'Q', label: 'Radio' },
    { badge: 'C', label: 'Cam' },
    { badge: 'E', label: 'Aero' },
    { badge: 'G', label: 'Gap' },
    { badge: 'Esc', label: 'Pause' },
  ];
}

export function DrivingControlBar({ activeDevice = 'keyboard', glyphFamily = 'keyboard' }) {
  const isPad =
    activeDevice === 'xbox' ||
    activeDevice === 'playstation' ||
    activeDevice === 'nintendo' ||
    activeDevice === 'generic';
  const fam = isPad ? (glyphFamily || activeDevice) : 'keyboard';
  const hints = getDrivingHints(activeDevice, glyphFamily);

  return (
    <div
      data-testid="driving-control-bar"
      data-glyph-family={fam}
      style={{
        background: 'rgba(18, 23, 30, 0.86)',
        border: `2px solid ${INK}`,
        boxShadow: `3px 3px 0 ${INK}`,
        borderRadius: '6px',
        padding: '4px 8px',
        color: '#e8eef5',
        fontSize: '9.5px',
        fontWeight: 800,
        letterSpacing: '0.02em',
        display: 'flex',
        alignItems: 'center',
        gap: '8px',
        flexWrap: 'wrap',
        maxWidth: '720px',
      }}
    >
      {hints.map((item) => (
        <span
          key={`${item.badge}-${item.label}`}
          style={{ display: 'inline-flex', alignItems: 'center', gap: '3.5px', whiteSpace: 'nowrap' }}
        >
          <ControlGlyph badge={item.badge} family={fam} />
          <span style={{ color: '#cbd5e1' }}>{item.label}</span>
        </span>
      ))}
    </div>
  );
}

export function ControllerMenuBar({ family = 'xbox', showTabs = false }) {
  const fam =
    family === 'playstation' || family === 'nintendo' || family === 'generic'
      ? family
      : 'xbox';
  const confirmBadge = fam === 'playstation' ? '✕' : fam === 'nintendo' ? 'B' : 'A';
  const backBadge = fam === 'playstation' ? '○' : fam === 'nintendo' ? 'A' : 'B';
  const tabPrev = fam === 'playstation' ? 'L1' : fam === 'nintendo' ? 'L' : 'LB';
  const tabNext = fam === 'playstation' ? 'R1' : fam === 'nintendo' ? 'R' : 'RB';

  return (
    <div
      data-testid="controller-menu-bar"
      style={{
        position: 'fixed',
        bottom: '12px',
        left: '50%',
        transform: 'translateX(-50%)',
        zIndex: 95,
        background: 'rgba(15, 20, 27, 0.92)',
        border: `2.5px solid ${INK}`,
        boxShadow: `4px 4px 0 ${INK}`,
        borderRadius: '20px',
        padding: '5px 14px',
        display: 'flex',
        alignItems: 'center',
        gap: '12px',
        color: '#f1f5f9',
        fontSize: '10.5px',
        fontWeight: 900,
        letterSpacing: '0.06em',
        pointerEvents: 'none',
        whiteSpace: 'nowrap',
      }}
    >
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
        <ControlGlyph badge="D-Pad" family={fam} /> Move
      </span>
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
        <ControlGlyph badge={confirmBadge} family={fam} /> Select
      </span>
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
        <ControlGlyph badge={backBadge} family={fam} /> Back
      </span>
      {showTabs && (
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
          <ControlGlyph badge={tabPrev} family={fam} />
          <ControlGlyph badge={tabNext} family={fam} />
          Tabs
        </span>
      )}
    </div>
  );
}

export default ControlGlyph;
