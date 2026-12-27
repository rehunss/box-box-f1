import { CanvasTexture, ClampToEdgeWrapping, SRGBColorSpace } from 'three';

/**
 * Official 2026 Formula 1 11-Team Grid Livery & Palette Registry.
 * Single-texture atlas system: one shared UV-mapped 2026 car mesh + lightweight
 * procedural CanvasTexture per team/number, plus synced colours for Driver V2,
 * Pit Crew V2, Pit Garage V2, and Pit Wall Booth V2.
 */
export const TEAMS_2026 = Object.freeze([
  {
    id: 'ferrari',
    name: 'Scuderia Red',
    gridName: 'Ferrari',
    shortName: 'FER',
    primary: '#cf1c2c',
    secondary: '#1c2026',
    accent: '#f4efe5',
    stripe: '#f5c842',
    numberColor: '#ffffff',
    helmet: '#cf1c2c',
    helmetStripe: '#f4efe5',
    suit: '#cf1c2c',
    suitAccent: '#f4efe5',
    defaultNumber: 16,
    pattern: 'twin-stripe',
    roughness: 0.28,
    metalness: 0.24,
  },
  {
    id: 'mclaren',
    name: 'Papaya Works',
    gridName: 'McLaren',
    shortName: 'MCL',
    primary: '#f5821f',
    secondary: '#1d2228',
    accent: '#28b8e6',
    stripe: '#1d2228',
    numberColor: '#ffffff',
    helmet: '#f5821f',
    helmetStripe: '#1d2228',
    suit: '#f5821f',
    suitAccent: '#1d2228',
    defaultNumber: 1,
    pattern: 'diagonal-wedge',
    roughness: 0.29,
    metalness: 0.22,
  },
  {
    id: 'mercedes',
    name: 'Silver Arrows',
    gridName: 'Mercedes',
    shortName: 'MER',
    primary: '#c4cdd6',
    secondary: '#171c22',
    accent: '#00d2be',
    stripe: '#00d2be',
    numberColor: '#00d2be',
    helmet: '#1b222a',
    helmetStripe: '#00d2be',
    suit: '#1d2229',
    suitAccent: '#00d2be',
    defaultNumber: 63,
    pattern: 'silver-fade',
    roughness: 0.24,
    metalness: 0.42,
  },
  {
    id: 'redbull',
    name: 'Navy Bulls',
    gridName: 'Red Bull Racing',
    shortName: 'RBR',
    primary: '#1d2c54',
    secondary: '#141d38',
    accent: '#e12536',
    stripe: '#f7c92e',
    numberColor: '#f7c92e',
    helmet: '#1d2c54',
    helmetStripe: '#e12536',
    suit: '#1d2c54',
    suitAccent: '#e12536',
    defaultNumber: 3,
    pattern: 'nose-flash',
    roughness: 0.44,
    metalness: 0.14,
  },
  {
    id: 'astonmartin',
    name: 'British Emerald',
    gridName: 'Aston Martin',
    shortName: 'AMR',
    primary: '#0c6b58',
    secondary: '#132824',
    accent: '#c8e829',
    stripe: '#c8e829',
    numberColor: '#f4efe5',
    helmet: '#0c6b58',
    helmetStripe: '#c8e829',
    suit: '#0c6b58',
    suitAccent: '#c8e829',
    defaultNumber: 14,
    pattern: 'pinstripe',
    roughness: 0.26,
    metalness: 0.36,
  },
  {
    id: 'alpine',
    name: 'Alpine Blue',
    gridName: 'Alpine',
    shortName: 'ALP',
    primary: '#1d75c8',
    secondary: '#192028',
    accent: '#f072b6',
    stripe: '#f072b6',
    numberColor: '#ffffff',
    helmet: '#1d75c8',
    helmetStripe: '#f072b6',
    suit: '#1d75c8',
    suitAccent: '#f072b6',
    defaultNumber: 10,
    pattern: 'pink-split',
    roughness: 0.30,
    metalness: 0.26,
  },
  {
    id: 'williams',
    name: 'Heritage Blue',
    gridName: 'Williams',
    shortName: 'WIL',
    primary: '#14449c',
    secondary: '#0f234c',
    accent: '#2ec4f1',
    stripe: '#f4f7fb',
    numberColor: '#ffffff',
    helmet: '#14449c',
    helmetStripe: '#2ec4f1',
    suit: '#14449c',
    suitAccent: '#2ec4f1',
    defaultNumber: 55,
    pattern: 'aero-streaks',
    roughness: 0.28,
    metalness: 0.28,
  },
  {
    id: 'haas',
    name: 'Pearl & Crimson',
    gridName: 'Haas',
    shortName: 'HAA',
    primary: '#eef1f5',
    secondary: '#1c2026',
    accent: '#d62432',
    stripe: '#d62432',
    numberColor: '#d62432',
    helmet: '#eef1f5',
    helmetStripe: '#d62432',
    suit: '#eef1f5',
    suitAccent: '#d62432',
    defaultNumber: 31,
    pattern: 'geo-split',
    roughness: 0.26,
    metalness: 0.16,
  },
  {
    id: 'racingbulls',
    name: 'Cobalt Flash',
    gridName: 'Racing Bulls',
    shortName: 'VRB',
    primary: '#f2f5f9',
    secondary: '#1c56c8',
    accent: '#e22a3a',
    stripe: '#f4c832',
    numberColor: '#1c56c8',
    helmet: '#f2f5f9',
    helmetStripe: '#1c56c8',
    suit: '#f2f5f9',
    suitAccent: '#1c56c8',
    defaultNumber: 30,
    pattern: 'cobalt-flash',
    roughness: 0.27,
    metalness: 0.22,
  },
  {
    id: 'audi',
    name: 'Titanium Factory',
    gridName: 'Audi',
    shortName: 'AUD',
    primary: '#aeb5be',
    secondary: '#1b1f25',
    accent: '#e6232e',
    stripe: '#e6232e',
    numberColor: '#1b1f25',
    helmet: '#aeb5be',
    helmetStripe: '#e6232e',
    suit: '#262b33',
    suitAccent: '#e6232e',
    defaultNumber: 27,
    pattern: 'audi-bars',
    roughness: 0.34,
    metalness: 0.38,
  },
  {
    id: 'cadillac',
    name: 'Apex Black & White',
    gridName: 'Cadillac',
    shortName: 'CAD',
    primary: '#1a1e24',
    secondary: '#f2f3f5',
    accent: '#d9b563',
    stripe: '#f2f3f5',
    numberColor: '#f2f3f5',
    helmet: '#1a1e24',
    helmetStripe: '#d9b563',
    suit: '#1a1e24',
    suitAccent: '#f2f3f5',
    defaultNumber: 11,
    pattern: 'monochrome-split',
    roughness: 0.28,
    metalness: 0.26,
  },
]);

export const TEAM_PALETTES = Object.freeze(
  Object.fromEntries(TEAMS_2026.map(team => [team.id, team]))
);

export const TYRE_COMPOUNDS = Object.freeze({
  soft:   { id: 'soft',   name: 'Soft (C5)',         color: '#e12d39', grooved: false, wearTint: '#1a1d22' },
  medium: { id: 'medium', name: 'Medium (C3)',       color: '#f5c842', grooved: false, wearTint: '#1a1d22' },
  hard:   { id: 'hard',   name: 'Hard (C1)',         color: '#f0f2f5', grooved: false, wearTint: '#1a1d22' },
  inter:  { id: 'inter',  name: 'Intermediate',      color: '#2fb36c', grooved: true,  wearTint: '#181c21' },
  wet:    { id: 'wet',    name: 'Full Wet',          color: '#2c8ce0', grooved: true,  wearTint: '#171b20' },
});

export function getTeamPalette(teamId = 'ferrari') {
  return TEAM_PALETTES[teamId] ?? TEAM_PALETTES.ferrari;
}

const textureCache = new Map();

/**
 * Generates and caches a 1024x1024 procedural livery CanvasTexture for the 2026 F1 car.
 *
 * UV Atlas Layout (Y=0 at bottom in Three.js UV space -> Canvas Y = (1 - v) * H):
 *   v in [0.00, 0.36] (Canvas Y 655..1024): Survival cell / Nose cone (u=0 rear -> u=1 nose tip)
 *   v in [0.36, 0.68] (Canvas Y 328..655):  Engine cover & Shark fin (u=0 rear -> u=1 airbox)
 *   v in [0.68, 0.88] (Canvas Y 123..328):  Sidepods (u=0 rear -> u=1 radiator inlet)
 *   v in [0.88, 1.00] (Canvas Y   0..123):  Wings & Endplates
 */
export function getLiveryTexture2026(teamId = 'ferrari', number) {
  const team = getTeamPalette(teamId);
  const num = number ?? team.defaultNumber;
  const key = `${team.id}:${num}`;
  if (textureCache.has(key)) return textureCache.get(key);

  if (typeof document === 'undefined') return null;

  const W = 1024;
  const H = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  // Helper: fill a UV rectangle (v0..v1 in Three.js bottom-up coords)
  const fillUV = (u0, u1, v0, v1, color) => {
    ctx.fillStyle = color;
    ctx.fillRect(u0 * W, (1 - v1) * H, (u1 - u0) * W, (v1 - v0) * H);
  };

  // Base fill
  ctx.fillStyle = team.primary;
  ctx.fillRect(0, 0, W, H);

  // --- REGION 1: NOSE & MONOCOQUE (v: 0.00 .. 0.34) ---
  // Around shell angle=PI/2 (top of nose) corresponds to tv=0.25 -> v = 0.00 + 0.34 * 0.25 = 0.085!
  fillUV(0, 1, 0.00, 0.34, team.primary);
  fillUV(0, 0.92, 0.21, 0.32, team.secondary);

  if (team.pattern === 'nose-flash') {
    fillUV(0.84, 1.0, 0.00, 0.34, team.stripe);
    fillUV(0.76, 0.84, 0.00, 0.34, team.accent);
  } else if (team.pattern === 'diagonal-wedge' || team.pattern === 'audi-bars') {
    fillUV(0.78, 0.94, 0.02, 0.17, team.secondary);
    fillUV(0.73, 0.78, 0.00, 0.19, team.accent);
  } else if (team.pattern === 'monochrome-split') {
    fillUV(0, 1, 0.00, 0.085, team.secondary);
    fillUV(0, 1, 0.080, 0.093, team.accent);
  } else if (team.pattern === 'silver-fade') {
    fillUV(0, 0.45, 0.00, 0.34, team.secondary);
    fillUV(0.45, 1.0, 0.075, 0.098, team.accent);
  } else if (team.pattern === 'pink-split') {
    fillUV(0.74, 1.0, 0.00, 0.21, team.accent);
  } else {
    fillUV(0.28, 0.96, 0.077, 0.093, team.accent);
    if (team.pattern === 'twin-stripe') {
      fillUV(0.28, 0.96, 0.064, 0.071, team.accent);
      fillUV(0.28, 0.96, 0.099, 0.106, team.accent);
    }
  }

  // Guaranteed high-contrast badge palette for all 11 teams
  const badgeBg = team.id === 'haas' || team.id === 'racingbulls' || team.id === 'audi'
    ? '#161b22'
    : team.id === 'cadillac'
      ? '#12161c'
      : team.secondary;
  const badgeFg = team.id === 'redbull'
    ? '#f7c92e'
    : team.id === 'mercedes'
      ? '#00f0d8'
      : team.id === 'astonmartin'
        ? '#d4f538'
        : team.id === 'audi'
          ? '#ff3b3b'
          : '#ffffff';
  const badgeBorder = team.id === 'ferrari' ? '#f4efe5' : team.accent;

  // Bold Driver Number on upper nose (u = 0.78 -> z ≈ +1.52m, v = 0.085 -> top centerline)
  ctx.save();
  const noseNumX = 0.78 * W;
  const noseNumY = (1 - 0.085) * H;
  ctx.translate(noseNumX, noseNumY);
  ctx.rotate(Math.PI / 2);
  ctx.scale(1, -1);

  ctx.fillStyle = badgeBg;
  ctx.beginPath();
  ctx.roundRect(-24, -22, 48, 44, 7);
  ctx.fill();
  ctx.strokeStyle = badgeBorder;
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.font = '900 32px "Bahnschrift", "Arial Narrow", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = badgeFg;
  ctx.fillText(String(num), 0, 1);
  ctx.restore();

  // --- REGION 2: ENGINE COVER (v: 0.34 .. 0.56) ---
  fillUV(0, 1, 0.34, 0.56, team.primary);
  fillUV(0.0, 0.30, 0.34, 0.56, team.secondary);
  ctx.save();
  ctx.fillStyle = team.accent;
  ctx.beginPath();
  ctx.moveTo(0.24 * W, (1 - 0.56) * H);
  ctx.lineTo(0.36 * W, (1 - 0.56) * H);
  ctx.lineTo(0.52 * W, (1 - 0.34) * H);
  ctx.lineTo(0.40 * W, (1 - 0.34) * H);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // --- REGION 3: DEDICATED REAR SHARK-FIN SAIL NUMBER PLATE (v: 0.56 .. 0.72) ---
  // Centered at EXACT u = 0.50 so flipping U on the +X (left) side keeps BOTH sides at the exact same rearward Z!
  fillUV(0, 1, 0.56, 0.72, team.primary);
  fillUV(0.0, 1.0, 0.706, 0.720, team.accent);

  ctx.save();
  const finX = 0.50 * W;
  const finY = (1 - 0.640) * H;
  ctx.fillStyle = badgeBg;
  ctx.beginPath();
  ctx.roundRect(finX - 155, finY - 54, 310, 108, 14);
  ctx.fill();
  ctx.strokeStyle = badgeBorder;
  ctx.lineWidth = 6;
  ctx.stroke();
  ctx.font = '900 92px "Bahnschrift", "Arial Narrow", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = badgeFg;
  ctx.fillText(String(num), finX, finY + 4);
  ctx.restore();

  // --- REGION 4: SIDEPODS (v: 0.72 .. 0.89) ---
  fillUV(0, 1, 0.72, 0.89, team.primary);
  fillUV(0, 1, 0.84, 0.89, team.secondary);
  ctx.save();
  ctx.fillStyle = team.accent;
  ctx.beginPath();
  ctx.moveTo(0.08 * W, (1 - 0.755) * H);
  ctx.lineTo(0.95 * W, (1 - 0.785) * H);
  ctx.lineTo(0.95 * W, (1 - 0.815) * H);
  ctx.lineTo(0.08 * W, (1 - 0.778) * H);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Subtle dark cooling louver gills on top of sidepods
  ctx.fillStyle = '#14181e';
  for (let i = 0; i < 6; i++) {
    const gx = (0.34 + i * 0.065) * W;
    const gy = (1 - 0.768) * H;
    ctx.fillRect(gx, gy, 24, 10);
  }

  // --- REGION 5: WINGS & ENDPLATES (v: 0.89 .. 1.00) ---
  fillUV(0, 1, 0.89, 1.00, team.primary);
  fillUV(0, 0.42, 0.89, 1.00, team.secondary);
  fillUV(0.42, 0.50, 0.89, 1.00, team.accent);
  fillUV(0.0, 1.0, 0.968, 0.992, team.stripe);

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = ClampToEdgeWrapping;
  texture.wrapT = ClampToEdgeWrapping;
  texture.anisotropy = 4;
  texture.needsUpdate = true;

  textureCache.set(key, texture);
  return texture;
}
