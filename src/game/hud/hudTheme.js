export const INK = '#12171e';
export const PANEL_BG = '#f7f9fc';
export const DARK_PANEL = '#161d26';
export const DEEP_DARK = '#0f141b';
export const LED_COUNT = 9;

export const SETTINGS_THEME = Object.freeze({
  surface: '#111722',
  headerBg: '#0c111a',
  card: '#1a2332',
  cardBorder: '#2a374b',
  accent: '#38bdf8',
  highlight: '#ffd22b',
  textPrimary: '#f8fafc',
  textMuted: '#cbd5e1',
  toggleOn: '#22c55e',
  toggleOff: '#334155',
});

function parseHexRgb(hex) {
  if (typeof hex !== 'string') return [255, 255, 255];
  let clean = hex.trim().replace(/^#/, '');
  if (clean.length === 3) {
    clean = clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2];
  }
  if (clean.length !== 6 || !/^[0-9a-fA-F]{6}$/.test(clean)) return [255, 255, 255];
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function srgbToLinear(c) {
  const s = Math.max(0, Math.min(1, c / 255));
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

export function getRelativeLuminance(hex) {
  const [r, g, b] = parseHexRgb(hex);
  return 0.2126 * srgbToLinear(r) + 0.7152 * srgbToLinear(g) + 0.0722 * srgbToLinear(b);
}

export function getContrastRatio(fgHex, bgHex) {
  const l1 = getRelativeLuminance(fgHex);
  const l2 = getRelativeLuminance(bgHex);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

export function getContrastTextColor(bgHex) {
  return getRelativeLuminance(bgHex) > 0.34 ? INK : '#ffffff';
}

export function getSafeColorOnDark(hex, bgHex = DARK_PANEL, minRatio = 4.6) {
  if (getContrastRatio(hex, bgHex) >= minRatio) return hex;
  const [r0, g0, b0] = parseHexRgb(hex);
  const tr = 248;
  const tg = 250;
  const tb = 252;
  for (let i = 1; i <= 12; i += 1) {
    const t = i / 12;
    const r = Math.round(r0 + (tr - r0) * t);
    const g = Math.round(g0 + (tg - g0) * t);
    const b = Math.round(b0 + (tb - b0) * t);
    const cand = `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
    if (getContrastRatio(cand, bgHex) >= minRatio) return cand;
  }
  return '#f8fafc';
}

export const HUD_FONT = '"Bahnschrift", "Arial Narrow", "Segoe UI", sans-serif';

export const COMPOUND_BUTTONS = Object.freeze([
  { id: 'soft', keyNum: '1', short: 'S', label: 'SOFT', color: '#e12d39', textOnActive: '#ffffff' },
  { id: 'medium', keyNum: '2', short: 'M', label: 'MED', color: '#f5c842', textOnActive: INK },
  { id: 'hard', keyNum: '3', short: 'H', label: 'HARD', color: '#f0f2f5', textOnActive: INK },
]);

export const COMPOUND_META = Object.freeze({
  soft: { short: 'S', label: 'SOFT', bg: '#e12d39', fg: '#ffffff' },
  medium: { short: 'M', label: 'MED', bg: '#f5c842', fg: INK },
  hard: { short: 'H', label: 'HARD', bg: '#f0f2f5', fg: INK },
});

export const TOAST_TONES = Object.freeze({
  purple: { headerBg: '#a855f7', headerFg: '#ffffff', tag: 'FASTEST LAP' },
  danger: { headerBg: '#ef4444', headerFg: '#ffffff', tag: 'FIA STEWARDS' },
  warn: { headerBg: '#f5c842', headerFg: INK, tag: 'RACE CONTROL' },
  info: { headerBg: '#38bdf8', headerFg: INK, tag: 'RACE CONTROL' },
});

export const SECTOR_COLORS = Object.freeze({
  purple: { bg: '#a855f7', fg: '#ffffff', border: '#e9d5ff' },
  green: { bg: '#22c55e', fg: INK, border: '#bbf7d0' },
  yellow: { bg: '#f5c842', fg: INK, border: '#fef08a' },
  none: { bg: '#26303d', fg: '#9fb0c4', border: INK },
});

export const TYRE_CORNERS = Object.freeze([
  { key: 'fl', label: 'FL' },
  { key: 'fr', label: 'FR' },
  { key: 'rl', label: 'RL' },
  { key: 'rr', label: 'RR' },
]);

export const cardStyle = {
  border: `3px solid ${INK}`,
  boxShadow: `4px 4px 0 ${INK}`,
  transform: 'skewX(-7deg)',
  borderRadius: '6px',
};

export const unskewStyle = {
  transform: 'skewX(7deg)',
};

export function formatLapTime(seconds) {
  if (seconds == null || !Number.isFinite(seconds)) return '--:--.---';
  const totalMs = Math.max(0, Math.floor(seconds * 1000));
  const mins = Math.floor(totalMs / 60000);
  const secs = Math.floor((totalMs % 60000) / 1000);
  const ms = totalMs % 1000;
  return `${mins}:${String(secs).padStart(2, '0')}.${String(ms).padStart(3, '0')}`;
}

export function formatSectorTime(seconds) {
  if (seconds == null || !Number.isFinite(seconds)) return '--.-';
  return `${Math.max(0, seconds).toFixed(1)}`;
}

export function formatStandingGap(row, leader, gapMode = 'interval') {
  if (!row || row.position === 1) return 'LEADER';
  if (leader && typeof leader.lap === 'number' && typeof row.lap === 'number') {
    const lapDiff = leader.lap - row.lap;
    if (lapDiff >= 2) return `+${lapDiff} LAPS`;
    if (
      lapDiff === 1 &&
      typeof leader.totalProgress === 'number' &&
      typeof row.totalProgress === 'number' &&
      leader.totalProgress - row.totalProgress >= 1
    ) {
      return '+1 LAP';
    }
  }
  const value = gapMode === 'interval' ? (row.interval ?? row.gapToLeader) : row.gapToLeader;
  if (value == null || !Number.isFinite(value)) return '---';
  if (typeof value === 'string') return value;
  return `+${Math.max(0, value).toFixed(1)}s`;
}

export function getSurfaceDisplay(surface, wallScraping) {
  if (wallScraping) {
    return { label: 'WALL SCRAPE', bg: '#ff2b2b', fg: '#ffffff' };
  }
  switch (surface) {
    case 'kerb':
      return { label: 'KERB', bg: '#f5c842', fg: INK };
    case 'runoff':
      return { label: 'RUNOFF', bg: '#526071', fg: '#ffd22b' };
    case 'gravel':
      return { label: 'GRAVEL', bg: '#c83e1d', fg: '#ffffff' };
    case 'grass':
    case 'verge':
    case 'offtrack':
      return { label: 'GRASS', bg: '#f97316', fg: '#ffffff' };
    default:
      return { label: 'ASPHALT', bg: '#22c55e', fg: INK };
  }
}

export function getTyreBlockColors(life, temp) {
  if (life < 0.3 || temp > 114) {
    return { bg: '#ef4444', fg: '#ffffff' };
  }
  if (life < 0.55 || temp > 106) {
    return { bg: '#f59e0b', fg: INK };
  }
  if (temp < 78) {
    return { bg: '#38bdf8', fg: INK };
  }
  return { bg: '#22c55e', fg: INK };
}

export function getAeroDisplay(activeAero, inAeroZone) {
  if (activeAero >= 0.5) {
    return {
      label: 'X-MODE ACTIVE',
      bg: '#00d2be',
      fg: INK,
      borderColor: INK,
      glow: '0 0 12px rgba(0, 210, 190, 0.55)',
    };
  }
  if (inAeroZone) {
    return {
      label: 'X-MODE READY',
      bg: DARK_PANEL,
      fg: '#00f0d8',
      borderColor: '#00d2be',
      glow: '0 0 8px rgba(0, 210, 190, 0.28)',
    };
  }
  return {
    label: 'Z-MODE',
    bg: '#26303d',
    fg: '#e6eef7',
    borderColor: INK,
    glow: 'none',
  };
}

export function getErsDisplay(ersMode, ers) {
  if (ersMode === 'deploy') {
    return {
      label: 'ERS DEPLOY',
      labelColor: '#38bdf8',
      barColor: '#38bdf8',
      labelGlow: '0 0 10px rgba(56, 189, 248, 0.9)',
      barGlow: '0 0 8px rgba(56, 189, 248, 0.85)',
      pulse: false,
    };
  }
  if (ersMode === 'harvest') {
    return {
      label: 'MGU-K HARVEST',
      labelColor: '#22e568',
      barColor: '#22e568',
      labelGlow: '0 0 10px rgba(34, 229, 104, 0.85)',
      barGlow: '0 0 8px rgba(34, 229, 104, 0.7)',
      pulse: true,
    };
  }
  return {
    label: 'ERS',
    labelColor: '#38bdf8',
    barColor: ers > 0.2 ? '#38bdf8' : '#ff5252',
    labelGlow: 'none',
    barGlow: 'none',
    pulse: false,
  };
}

export function ledColorForIndex(index) {
  if (index < 3) return '#22e568';
  if (index < 6) return '#ffd22b';
  return '#ff2f4e';
}
