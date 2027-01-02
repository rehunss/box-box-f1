import { getTeamPalette } from '../../borrowed/vehicle/liveries2026.js';
import {
  DARK_PANEL,
  DEEP_DARK,
  HUD_FONT,
  INK,
  formatLapTime,
  getContrastTextColor,
  getSafeColorOnDark,
} from '../hud/hudTheme.js';
import {
  LEADERBOARD_BOUNDS,
  formatLeaderboardTime,
  sanitizeDriverName,
} from '../net/leaderboardValidation.js';
import { evaluateRivalChallenge } from './challengeLink.js';

export const SHARE_CARD_WIDTH = 1080;
export const SHARE_CARD_HEIGHT = 1350;

const DEFAULT_RADIO_LINES = Object.freeze([
  {
    speaker: 'RACE ENGINEER',
    role: 'engineer',
    mood: 'deadpan',
    text: 'Checkered flag at Silverstone. Box, box — and maybe check if all four tyres are still round.',
  },
  {
    speaker: 'DRIVER',
    role: 'driver',
    mood: 'smug',
    text: 'Copy. Finished on pure arcade grit, questionable braking points, and Plan G.',
  },
]);

const MOOD_PALETTE = Object.freeze({
  panic: { bg: '#ef4444', fg: '#ffffff', label: 'PANIC' },
  confused: { bg: '#f5c842', fg: INK, label: 'CONFUSED' },
  deadpan: { bg: '#38bdf8', fg: INK, label: 'DEADPAN' },
  hype: { bg: '#22c55e', fg: INK, label: 'HYPE' },
  smug: { bg: '#a855f7', fg: '#ffffff', label: 'SMUG' },
  angry: { bg: '#f97316', fg: '#ffffff', label: 'STEAM' },
});

const AWARD_TONE_COLORS = Object.freeze({
  purple: { bar: '#a855f7', text: '#d8b4fe' },
  gold: { bar: '#f5c842', text: '#fde047' },
  green: { bar: '#22c55e', text: '#86efac' },
  danger: { bar: '#ef4444', text: '#fca5a5' },
  warn: { bar: '#f97316', text: '#fdba74' },
  info: { bar: '#38bdf8', text: '#7dd3fc' },
});

function formatTrackLabel(trackId) {
  const clean = typeof trackId === 'string' && trackId.trim() ? trackId.trim().toLowerCase() : 'silverstone';
  if (clean === 'silverstone') return 'SILVERSTONE GP';
  return `${clean.toUpperCase()} GP`;
}

function defaultSpeakerForRole(role) {
  if (role === 'stewards') return 'FIA STEWARDS';
  if (role === 'driver') return 'DRIVER';
  return 'RACE ENGINEER';
}

function normalizeRadioLines(radioHistory) {
  if (!Array.isArray(radioHistory) || radioHistory.length === 0) {
    return DEFAULT_RADIO_LINES.map((line) => ({ ...line }));
  }

  const valid = radioHistory.filter(
    (entry) => entry && typeof entry.text === 'string' && entry.text.trim().length > 0,
  );
  if (valid.length === 0) {
    return DEFAULT_RADIO_LINES.map((line) => ({ ...line }));
  }

  return valid.slice(-2).map((entry) => {
    const role = typeof entry.role === 'string' && entry.role.trim() ? entry.role.trim().toLowerCase() : 'engineer';
    const mood = typeof entry.mood === 'string' && entry.mood.trim() ? entry.mood.trim().toLowerCase() : 'deadpan';
    const speaker = typeof entry.speaker === 'string' && entry.speaker.trim()
      ? entry.speaker.trim().toUpperCase()
      : defaultSpeakerForRole(role);
    return {
      speaker,
      role,
      mood,
      text: entry.text.trim(),
    };
  });
}

function buildHeadline(position) {
  if (position === 1) return 'P1 VICTORY!';
  if (position === 2) return 'P2 PODIUM!';
  if (position === 3) return 'P3 PODIUM!';
  return `P${position} FINISH`;
}

/**
 * Pure Node-safe view model builder for the 1080x1350 BOX BOX race share card.
 */
export function buildShareCardModel({
  hud = null,
  teamId = 'ferrari',
  driverName = 'Driver',
  physicsMode = 'arcade',
  trackId = 'silverstone',
  awards = [],
  radioHistory = [],
  rivalChallenge = null,
  equippedBadge = null,
} = {}) {
  const standings = Array.isArray(hud?.standings) ? hud.standings : [];
  const playerRow = standings.find((r) => r.isPlayer) ?? null;

  const position = Number.isFinite(hud?.playerPosition)
    ? hud.playerPosition
    : Number.isFinite(playerRow?.position)
      ? playerRow.position
      : 11;
  const fieldSize = Number.isFinite(hud?.totalCars)
    ? hud.totalCars
    : standings.length > 0
      ? standings.length
      : 22;
  const gridPosition = Number.isFinite(hud?.gridPosition)
    ? hud.gridPosition
    : Number.isFinite(playerRow?.gridPosition)
      ? playerRow.gridPosition
      : 11;
  const missedMandatoryPit = Boolean(hud?.missedMandatoryPit ?? playerRow?.missedMandatoryPit);

  const bestLapTime = Number.isFinite(hud?.bestLapTime)
    ? hud.bestLapTime
    : Number.isFinite(playerRow?.bestLapTime)
      ? playerRow.bestLapTime
      : null;
  const fastestPit = Number.isFinite(hud?.playerStats?.fastestPitStop)
    ? hud.playerStats.fastestPitStop
    : Number.isFinite(hud?.pitState?.lastStopTime)
      ? hud.pitState.lastStopTime
      : null;
  const raceTime = Number.isFinite(playerRow?.finishTime)
    ? playerRow.finishTime
    : Number.isFinite(hud?.raceTime) && hud.raceTime > 0
      ? hud.raceTime
      : null;

  const safeDriverName = sanitizeDriverName(driverName) || 'Driver';
  const team = getTeamPalette(teamId);
  const cleanTrackId = typeof trackId === 'string' && trackId.trim() ? trackId.trim().toLowerCase() : 'silverstone';
  const trackLabel = formatTrackLabel(cleanTrackId);
  const modeLabel = physicsMode === 'realistic' ? 'REALISTIC SIM' : 'ARCADE';

  const hasValidLap =
    typeof bestLapTime === 'number' &&
    Number.isFinite(bestLapTime) &&
    bestLapTime >= LEADERBOARD_BOUNDS.lap.min &&
    bestLapTime <= LEADERBOARD_BOUNDS.lap.max;

  const bestLapText = Number.isFinite(bestLapTime) && bestLapTime > 0
    ? formatLeaderboardTime(bestLapTime, 'lap')
    : '--:--.---';
  const fastestPitText = Number.isFinite(fastestPit) && fastestPit > 0
    ? `${fastestPit.toFixed(2)}s`
    : missedMandatoryPit
      ? 'NO PIT'
      : '--';
  const raceTimeText = Number.isFinite(raceTime) && raceTime > 0
    ? formatLapTime(raceTime)
    : '--:--.---';
  const gridToFinishText = `P${gridPosition} → P${position}`;

  const radioLines = normalizeRadioLines(radioHistory);

  const firstAward = Array.isArray(awards) && awards.length > 0 ? awards[0] : null;
  const topAward = firstAward
    ? {
        icon: firstAward.icon || '🏆',
        title: String(firstAward.title || ''),
        subtitle: String(firstAward.subtitle || ''),
        tone: firstAward.tone || 'gold',
      }
    : null;

  const rivalOutcome = evaluateRivalChallenge(rivalChallenge, bestLapTime);
  const rivalName = rivalChallenge?.rivalName
    ? sanitizeDriverName(rivalChallenge.rivalName) || 'Rival'
    : null;

  const trackShortName = trackLabel.replace(/\s+GP$/, '');
  const challengeCta = hasValidLap
    ? `THINK YOU'RE FASTER? BEAT MY ${formatLeaderboardTime(bestLapTime, 'lap')}!`
    : `THINK YOU CAN SURVIVE ${trackShortName}?`;

  const badgeText = typeof equippedBadge === 'string'
    ? equippedBadge.trim() || null
    : equippedBadge && typeof equippedBadge === 'object'
      ? `${equippedBadge.icon ? `${equippedBadge.icon} ` : ''}${equippedBadge.label || equippedBadge.title || ''}`.trim() || null
      : null;

  return {
    headline: buildHeadline(position),
    position,
    fieldSize,
    gridPosition,
    missedMandatoryPit,
    driverName: safeDriverName,
    equippedBadge: badgeText,
    team,
    trackId: cleanTrackId,
    trackLabel,
    modeLabel,
    stats: {
      bestLapText,
      fastestPitText,
      raceTimeText,
      gridToFinishText,
    },
    radioLines,
    topAward,
    challengeCta,
    rivalOutcome,
    rivalName,
  };
}

/**
 * Pure Canvas 2D word-wrap helper with clean ellipsis ('…') truncation
 * so rendered text never overflows maxWidth or maxLines.
 */
export function wrapCanvasText(ctx, text, maxWidth, maxLines = 2) {
  if (typeof text !== 'string' || !text.trim() || maxLines <= 0 || maxWidth <= 0) {
    return [];
  }

  const measure = (str) => {
    const metrics = ctx.measureText(str);
    return typeof metrics?.width === 'number' ? metrics.width : str.length * 10;
  };

  const truncateWithEllipsis = (str) => {
    const ellipsis = '…';
    let out = str.trimEnd();
    while (out.length > 0 && measure(`${out}${ellipsis}`) > maxWidth) {
      out = out.slice(0, -1).trimEnd();
    }
    return out.length > 0 ? `${out}${ellipsis}` : ellipsis;
  };

  const words = text.trim().replace(/\s+/g, ' ').split(' ');
  const lines = [];
  let current = '';
  let wordIndex = 0;

  while (wordIndex < words.length) {
    const word = words[wordIndex];
    const candidate = current ? `${current} ${word}` : word;

    if (measure(candidate) <= maxWidth) {
      current = candidate;
      wordIndex += 1;
      continue;
    }

    if (!current) {
      // Single word longer than maxWidth
      if (lines.length === maxLines - 1) {
        lines.push(truncateWithEllipsis(word));
        return lines;
      }
      lines.push(truncateWithEllipsis(word));
      wordIndex += 1;
      continue;
    }

    if (lines.length === maxLines - 1) {
      // Last allowed line: fit what we can and add ellipsis
      lines.push(truncateWithEllipsis(`${current} ${word}`));
      return lines;
    }

    lines.push(current);
    current = '';
  }

  if (current) {
    lines.push(current);
  }

  return lines.slice(0, maxLines);
}

function drawRoundedRectPath(ctx, x, y, w, h, r) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.arcTo(x + w, y, x + w, y + radius, radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.arcTo(x + w, y + h, x + w - radius, y + h, radius);
  ctx.lineTo(x + radius, y + h);
  ctx.arcTo(x, y + h, x, y + h - radius, radius);
  ctx.lineTo(x, y + radius);
  ctx.arcTo(x, y, x + radius, y, radius);
  ctx.closePath();
}

function drawSkewedPanel(
  ctx,
  x,
  y,
  w,
  h,
  {
    fill = DARK_PANEL,
    border = INK,
    borderWidth = 6,
    shadowX = 12,
    shadowY = 12,
    skew = -0.055,
    radius = 12,
  } = {},
) {
  ctx.save();
  const cx = x + w / 2;
  const cy = y + h / 2;
  ctx.translate(cx, cy);
  ctx.transform(1, 0, skew, 1, 0, 0);

  // Hard comic drop shadow
  if (shadowX !== 0 || shadowY !== 0) {
    ctx.fillStyle = INK;
    drawRoundedRectPath(ctx, -w / 2 + shadowX, -h / 2 + shadowY, w, h, radius);
    ctx.fill();
  }

  // Card fill
  ctx.fillStyle = fill;
  drawRoundedRectPath(ctx, -w / 2, -h / 2, w, h, radius);
  ctx.fill();

  // Crisp comic ink border
  if (borderWidth > 0) {
    ctx.lineWidth = borderWidth;
    ctx.strokeStyle = border;
    ctx.stroke();
  }
  ctx.restore();
}

function drawPill(ctx, x, y, w, h, { bg, fg, text, font, border = INK, borderWidth = 3, radius = 8 }) {
  ctx.save();
  ctx.fillStyle = bg;
  drawRoundedRectPath(ctx, x, y, w, h, radius);
  ctx.fill();
  if (borderWidth > 0) {
    ctx.lineWidth = borderWidth;
    ctx.strokeStyle = border;
    ctx.stroke();
  }
  ctx.font = font;
  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x + w / 2, y + h / 2 + 1);
  ctx.restore();
}

/**
 * Renders the 1080x1350 (4:5 portrait) BOX BOX F1 broadcast meme poster onto a Canvas 2D surface.
 */
export function renderRaceShareCardCanvas(model, canvasFactory) {
  const safeModel = model || buildShareCardModel();
  const canvas =
    typeof canvasFactory === 'function'
      ? canvasFactory(SHARE_CARD_WIDTH, SHARE_CARD_HEIGHT)
      : document.createElement('canvas');

  canvas.width = SHARE_CARD_WIDTH;
  canvas.height = SHARE_CARD_HEIGHT;

  const ctx = canvas.getContext('2d');
  const W = SHARE_CARD_WIDTH;
  const H = SHARE_CARD_HEIGHT;
  const team = safeModel.team || getTeamPalette('ferrari');

  const teamPrimary = team.primary || '#cf1c2c';
  const teamAccent = team.accent || team.stripe || '#ffd22b';
  const safePrimaryOnDark = getSafeColorOnDark(teamPrimary, DARK_PANEL, 4.6);
  const safeAccentOnDark = getSafeColorOnDark(teamAccent, DARK_PANEL, 4.6);
  const teamPillFg = getContrastTextColor(teamPrimary);

  // 1. Deep radial broadcast background (#1a2639 -> #0b1018)
  const bgGrad = ctx.createRadialGradient(W * 0.32, H * 0.22, 60, W * 0.5, H * 0.5, H * 0.85);
  bgGrad.addColorStop(0, '#1a2639');
  bgGrad.addColorStop(1, '#0b1018');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  // Subtle skewed speed lines across background
  ctx.save();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.03)';
  for (let i = 0; i < 12; i += 1) {
    const sy = 90 + i * 110;
    ctx.beginPath();
    ctx.moveTo(0, sy);
    ctx.lineTo(W, sy - 64);
    ctx.lineTo(W, sy - 42);
    ctx.lineTo(0, sy + 22);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Bold diagonal team primary & safe accent stripes on top-right
  ctx.save();
  ctx.fillStyle = teamPrimary;
  ctx.beginPath();
  ctx.moveTo(760, 0);
  ctx.lineTo(940, 0);
  ctx.lineTo(1080, 220);
  ctx.lineTo(1080, 355);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = safeAccentOnDark;
  ctx.beginPath();
  ctx.moveTo(955, 0);
  ctx.lineTo(1015, 0);
  ctx.lineTo(1080, 102);
  ctx.lineTo(1080, 192);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Checkered flag racing strip along top edge
  const sq = 24;
  const cols = Math.ceil(W / sq);
  for (let row = 0; row < 2; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      ctx.fillStyle = (row + col) % 2 === 0 ? '#f8fafc' : INK;
      ctx.fillRect(col * sq, row * 12, sq, 12);
    }
  }
  ctx.fillStyle = INK;
  ctx.fillRect(0, 24, W, 4);

  // 2. Crisp BOX BOX italic bold logo header (y=56..168) + track/mode pill
  ctx.save();
  ctx.font = `italic 900 84px ${HUD_FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  // Hard comic shadow
  ctx.fillStyle = INK;
  ctx.fillText('BOX BOX', 64, 138);
  ctx.fillStyle = '#f8fafc';
  ctx.fillText('BOX BOX', 58, 132);

  // Accent speed underline below logo
  ctx.fillStyle = safeAccentOnDark;
  ctx.beginPath();
  ctx.moveTo(58, 146);
  ctx.lineTo(395, 146);
  ctx.lineTo(385, 158);
  ctx.lineTo(48, 158);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Track + Mode pill on top-right
  const metaText = `${safeModel.trackLabel} · ${safeModel.modeLabel}`;
  drawSkewedPanel(ctx, 515, 68, 505, 66, {
    fill: DARK_PANEL,
    border: INK,
    borderWidth: 5,
    shadowX: 8,
    shadowY: 8,
    skew: -0.07,
    radius: 10,
  });
  ctx.save();
  ctx.font = `900 26px ${HUD_FONT}`;
  ctx.fillStyle = '#f8fafc';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(metaText, 515 + 505 / 2, 68 + 34);
  ctx.restore();

  // 3. Skewed hero result card (y=200..445)
  const heroX = 56;
  const heroY = 200;
  const heroW = 968;
  const heroH = 245;

  drawSkewedPanel(ctx, heroX, heroY, heroW, heroH, {
    fill: DARK_PANEL,
    border: INK,
    borderWidth: 6,
    shadowX: 12,
    shadowY: 12,
    skew: -0.045,
    radius: 14,
  });

  // Left team color bar inside hero card
  ctx.save();
  ctx.fillStyle = teamPrimary;
  ctx.beginPath();
  ctx.moveTo(heroX + 16, heroY + 12);
  ctx.lineTo(heroX + 38, heroY + 12);
  ctx.lineTo(heroX + 27, heroY + heroH - 12);
  ctx.lineTo(heroX + 5, heroY + heroH - 12);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = safeAccentOnDark;
  ctx.beginPath();
  ctx.moveTo(heroX + 42, heroY + 12);
  ctx.lineTo(heroX + 50, heroY + 12);
  ctx.lineTo(heroX + 39, heroY + heroH - 12);
  ctx.lineTo(heroX + 31, heroY + heroH - 12);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Giant headline
  const headlineColor = safeModel.position === 1
    ? '#ffd22b'
    : safeModel.position <= 3
      ? '#f8fafc'
      : '#f8fafc';
  ctx.save();
  ctx.font = `italic 900 84px ${HUD_FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = INK;
  ctx.fillText(safeModel.headline, heroX + 80, heroY + 114);
  ctx.fillStyle = headlineColor;
  ctx.fillText(safeModel.headline, heroX + 75, heroY + 109);
  ctx.restore();

  // Field position tag top-right of hero card
  drawPill(ctx, heroX + heroW - 186, heroY + 28, 152, 46, {
    bg: DEEP_DARK,
    fg: '#cbd5e1',
    text: `P${safeModel.position} / ${safeModel.fieldSize}`,
    font: `900 24px ${HUD_FONT}`,
    border: safeAccentOnDark,
    borderWidth: 3,
    radius: 8,
  });

  // Driver name + Team badge + optional equipped badge
  ctx.save();
  ctx.font = `900 44px ${HUD_FONT}`;
  ctx.fillStyle = '#f8fafc';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(safeModel.driverName.toUpperCase(), heroX + 76, heroY + 168);
  ctx.restore();

  // Team badge pill (high-contrast on ALL 11 teams including Haas, Audi, Williams!)
  const teamBadgeText = `${team.shortName || 'F1'} · ${(team.gridName || team.name || 'TEAM').toUpperCase()}`;
  ctx.save();
  ctx.font = `900 22px ${HUD_FONT}`;
  const teamPillW = Math.min(360, Math.max(180, ctx.measureText(teamBadgeText).width + 36));
  ctx.restore();
  drawPill(ctx, heroX + 76, heroY + 196, teamPillW, 38, {
    bg: teamPrimary,
    fg: teamPillFg,
    text: teamBadgeText,
    font: `900 21px ${HUD_FONT}`,
    border: INK,
    borderWidth: 3,
    radius: 7,
  });

  // Optional equipped badge next to team pill
  if (safeModel.equippedBadge) {
    ctx.save();
    ctx.font = `800 20px ${HUD_FONT}`;
    const bText = safeModel.equippedBadge.toUpperCase().slice(0, 22);
    const bW = Math.min(260, Math.max(120, ctx.measureText(bText).width + 30));
    ctx.restore();
    drawPill(ctx, heroX + 88 + teamPillW, heroY + 196, bW, 38, {
      bg: '#26303d',
      fg: '#ffd22b',
      text: bText,
      font: `800 19px ${HUD_FONT}`,
      border: '#ffd22b',
      borderWidth: 2,
      radius: 7,
    });
  }

  // Optional stamp: +30s NO-PIT PENALTY or RIVAL DEFEATED
  if (safeModel.missedMandatoryPit) {
    ctx.save();
    ctx.translate(heroX + heroW - 196, heroY + 164);
    ctx.rotate(-0.08);
    drawPill(ctx, -165, -30, 330, 60, {
      bg: '#ef4444',
      fg: '#ffffff',
      text: '+30s NO-PIT PENALTY',
      font: `900 24px ${HUD_FONT}`,
      border: INK,
      borderWidth: 5,
      radius: 10,
    });
    ctx.restore();
  } else if (safeModel.rivalOutcome?.status === 'beaten') {
    ctx.save();
    ctx.translate(heroX + heroW - 196, heroY + 164);
    ctx.rotate(-0.07);
    drawPill(ctx, -165, -30, 330, 60, {
      bg: '#a855f7',
      fg: '#ffffff',
      text: '⚔️ RIVAL DEFEATED',
      font: `900 24px ${HUD_FONT}`,
      border: INK,
      borderWidth: 5,
      radius: 10,
    });
    ctx.restore();
  }

  // 4. Clean 2x2 telemetry stats grid (y=480..750)
  const statCards = [
    { label: 'BEST LAP', value: safeModel.stats.bestLapText, accent: '#c084fc' },
    { label: 'FASTEST PIT', value: safeModel.stats.fastestPitText, accent: '#38bdf8' },
    { label: 'RACE TIME', value: safeModel.stats.raceTimeText, accent: '#ffd22b' },
    { label: 'GRID → FINISH', value: safeModel.stats.gridToFinishText, accent: safeAccentOnDark },
  ];

  const gridX = 56;
  const gridY = 480;
  const colGap = 24;
  const rowGap = 22;
  const cellW = (968 - colGap) / 2; // 472
  const cellH = (270 - rowGap) / 2; // 124

  statCards.forEach((stat, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const sx = gridX + col * (cellW + colGap);
    const sy = gridY + row * (cellH + rowGap);

    drawSkewedPanel(ctx, sx, sy, cellW, cellH, {
      fill: DARK_PANEL,
      border: INK,
      borderWidth: 5,
      shadowX: 9,
      shadowY: 9,
      skew: -0.045,
      radius: 12,
    });

    // Top accent bar inside stat card
    ctx.save();
    ctx.fillStyle = stat.accent;
    ctx.fillRect(sx + 26, sy + 14, 64, 6);

    ctx.font = `800 21px ${HUD_FONT}`;
    ctx.fillStyle = '#9fb0c4';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(stat.label, sx + 26, sy + 28);

    ctx.font = `900 48px ${HUD_FONT}`;
    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(stat.value, sx + 26, sy + cellH - 18);
    ctx.restore();
  });

  // 5. TEAM RADIO HIGHLIGHT broadcast box (y=785..1065)
  const radioX = 56;
  const radioY = 785;
  const radioW = 968;
  const radioH = 280;

  drawSkewedPanel(ctx, radioX, radioY, radioW, radioH, {
    fill: '#111722',
    border: INK,
    borderWidth: 6,
    shadowX: 11,
    shadowY: 11,
    skew: -0.035,
    radius: 14,
  });

  // Radio header strip
  ctx.save();
  ctx.fillStyle = DEEP_DARK;
  drawRoundedRectPath(ctx, radioX + 12, radioY + 10, radioW - 24, 52, 8);
  ctx.fill();

  ctx.font = `900 24px ${HUD_FONT}`;
  ctx.fillStyle = '#ffd22b';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('📻 TEAM RADIO HIGHLIGHT', radioX + 30, radioY + 37);

  // Decorative broadcast audio bars on right of header
  const barHeights = [10, 22, 16, 28, 18, 24, 12, 20, 14];
  barHeights.forEach((bh, i) => {
    ctx.fillStyle = i % 2 === 0 ? safePrimaryOnDark : safeAccentOnDark;
    ctx.fillRect(radioX + radioW - 140 + i * 12, radioY + 37 - bh / 2, 7, bh);
  });
  ctx.restore();

  // Radio dialogue lines (1 or 2 beats)
  const linesToRender = safeModel.radioLines.slice(0, 2);
  const beatStartY = radioY + 80;
  const beatStepY = linesToRender.length === 1 ? 140 : 96;

  linesToRender.forEach((beat, idx) => {
    const by = beatStartY + idx * beatStepY;
    const moodDef = MOOD_PALETTE[beat.mood] || {
      bg: '#38bdf8',
      fg: INK,
      label: String(beat.mood || 'RADIO').toUpperCase().slice(0, 9),
    };
    const speakerColor =
      beat.role === 'stewards'
        ? '#f87171'
        : beat.role === 'driver'
          ? safeAccentOnDark
          : safePrimaryOnDark;

    ctx.save();
    ctx.font = `900 21px ${HUD_FONT}`;
    ctx.fillStyle = speakerColor;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const speakerText = beat.speaker.toUpperCase();
    ctx.fillText(speakerText, radioX + 34, by + 12);
    const speakerW = ctx.measureText(speakerText).width;
    ctx.restore();

    drawPill(ctx, radioX + 48 + speakerW, by - 2, 114, 28, {
      bg: moodDef.bg,
      fg: moodDef.fg,
      text: moodDef.label,
      font: `900 15px ${HUD_FONT}`,
      border: INK,
      borderWidth: 2,
      radius: 6,
    });

    ctx.save();
    ctx.font = `700 25px ${HUD_FONT}`;
    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    const wrapped = wrapCanvasText(ctx, `"${beat.text}"`, radioW - 76, 2);
    wrapped.forEach((lineStr, lineIdx) => {
      ctx.fillText(lineStr, radioX + 34, by + 30 + lineIdx * 29);
    });
    ctx.restore();
  });

  // 6. Top Race Award banner (y=1095..1205)
  const awardX = 56;
  const awardY = 1095;
  const awardW = 968;
  const awardH = 110;
  const award = safeModel.topAward;
  const toneColors = AWARD_TONE_COLORS[award?.tone] || AWARD_TONE_COLORS.gold;

  drawSkewedPanel(ctx, awardX, awardY, awardW, awardH, {
    fill: DARK_PANEL,
    border: INK,
    borderWidth: 5,
    shadowX: 9,
    shadowY: 9,
    skew: -0.04,
    radius: 12,
  });

  // Left award color accent strip
  ctx.save();
  ctx.fillStyle = toneColors.bar;
  ctx.fillRect(awardX + 16, awardY + 14, 10, awardH - 28);

  if (award) {
    ctx.font = `900 48px ${HUD_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(award.icon || '🏆', awardX + 68, awardY + awardH / 2 + 2);

    ctx.font = `900 30px ${HUD_FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = toneColors.text;
    const titleLines = wrapCanvasText(ctx, award.title.toUpperCase(), awardW - 140, 1);
    ctx.fillText(titleLines[0] || '', awardX + 112, awardY + 18);

    ctx.font = `700 22px ${HUD_FONT}`;
    ctx.fillStyle = '#cbd5e1';
    const subLines = wrapCanvasText(ctx, award.subtitle, awardW - 140, 1);
    ctx.fillText(subLines[0] || '', awardX + 112, awardY + 60);
  } else {
    ctx.font = `900 30px ${HUD_FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f8fafc';
    ctx.fillText(`🏁 ${safeModel.trackLabel} · 2026 F1 REGULATIONS`, awardX + 44, awardY + awardH / 2);
  }
  ctx.restore();

  // 7. Bold yellow Challenge CTA callout (y=1225..1278)
  drawSkewedPanel(ctx, 56, 1225, 968, 54, {
    fill: '#ffd22b',
    border: INK,
    borderWidth: 5,
    shadowX: 8,
    shadowY: 8,
    skew: -0.06,
    radius: 10,
  });

  ctx.save();
  ctx.font = `italic 900 28px ${HUD_FONT}`;
  ctx.fillStyle = INK;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const ctaLines = wrapCanvasText(ctx, safeModel.challengeCta, 910, 1);
  ctx.fillText(ctaLines[0] || safeModel.challengeCta, W / 2, 1253);
  ctx.restore();

  // 8. Clean footer (y=1295..1332)
  ctx.save();
  ctx.font = `800 22px ${HUD_FONT}`;
  ctx.fillStyle = '#9fb0c4';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('PLAY FREE IN BROWSER  ·  box-box-f1.pages.dev', W / 2, 1314);
  ctx.restore();

  return canvas;
}

/**
 * Exports the race share card as a crisp 1080x1350 PNG via Web Share API (if supported)
 * or direct browser file download fallback.
 */
export async function exportRaceShareCardPng(model) {
  const safeModel = model || buildShareCardModel();
  const canvas = renderRaceShareCardCanvas(safeModel);
  const pos = Number.isFinite(safeModel.position) ? safeModel.position : 11;
  const trackSlug = String(safeModel.trackId || 'silverstone')
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '') || 'silverstone';
  const filename = `boxbox-p${pos}-${trackSlug}.png`;

  const blob = await new Promise((resolve) => {
    if (typeof canvas.toBlob === 'function') {
      canvas.toBlob((b) => resolve(b), 'image/png');
    } else {
      resolve(null);
    }
  });

  if (!blob) {
    return { ok: false, method: 'download', filename, error: 'PNG_ENCODE_FAILED' };
  }

  // Attempt native Web Share with PNG file on mobile/supported browsers
  if (
    typeof navigator !== 'undefined' &&
    typeof File !== 'undefined' &&
    typeof navigator.share === 'function'
  ) {
    try {
      const file = new File([blob], filename, { type: 'image/png' });
      if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: 'BOX BOX F1',
          text: safeModel.challengeCta,
        });
        return { ok: true, method: 'share', filename };
      }
    } catch (err) {
      if (err && err.name === 'AbortError') {
        return { ok: false, method: 'share', cancelled: true, filename };
      }
      // Fall through to <a download> on non-abort share errors
    }
  }

  // Fallback: trigger <a download>
  if (typeof document !== 'undefined' && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = filename;
    document.body?.appendChild?.(link);
    link.click();
    link.remove?.();
    setTimeout(() => {
      try {
        URL.revokeObjectURL(objectUrl);
      } catch {
        // Ignore cleanup errors
      }
    }, 1500);
    return { ok: true, method: 'download', filename };
  }

  return { ok: false, method: 'download', filename, error: 'DOM_UNAVAILABLE' };
}
