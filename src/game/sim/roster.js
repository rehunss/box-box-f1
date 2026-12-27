import { TEAMS_2026 } from '../../borrowed/vehicle/liveries2026.js';

export const TOTAL_GRID_CARS = 22;

export const PIT_GARAGE_TEAM_ORDER = Object.freeze([
  'mclaren',
  'mercedes',
  'ferrari',
  'redbull',
  'williams',
  'astonmartin',
  'racingbulls',
  'alpine',
  'haas',
  'audi',
  'cadillac',
]);

const TEAM_IDS = new Set(TEAMS_2026.map((t) => t.id));

const RAW_ROSTER_2026 = [
  // McLaren
  { teamId: 'mclaren', carSlot: 1, code: 'NOR', driverName: 'Lando No-Risk', number: 1, paceTier: 1.012, aggression: 0.78, preferredCompound: 'soft', baseOffset: 0.4 },
  { teamId: 'mclaren', carSlot: 2, code: 'PIA', driverName: 'Oscar Ice-Cool', number: 81, paceTier: 1.006, aggression: 0.72, preferredCompound: 'medium', baseOffset: -0.5 },
  // Mercedes
  { teamId: 'mercedes', carSlot: 1, code: 'RUS', driverName: 'George Forecast', number: 63, paceTier: 0.999, aggression: 0.68, preferredCompound: 'medium', baseOffset: 0.8 },
  { teamId: 'mercedes', carSlot: 2, code: 'ANT', driverName: 'Kimi Auto-Pilot', number: 12, paceTier: 0.990, aggression: 0.74, preferredCompound: 'soft', baseOffset: -0.9 },
  // Ferrari
  { teamId: 'ferrari', carSlot: 1, code: 'LEC', driverName: 'Charles Le-Check', number: 16, paceTier: 1.003, aggression: 0.80, preferredCompound: 'soft', baseOffset: 0.0 },
  { teamId: 'ferrari', carSlot: 2, code: 'HAM', driverName: 'Lewis Hamil-Tyre', number: 44, paceTier: 0.996, aggression: 0.75, preferredCompound: 'medium', baseOffset: -0.3 },
  // Red Bull
  { teamId: 'redbull', carSlot: 1, code: 'VER', driverName: 'Max Ver-Slappen', number: 3, paceTier: 1.015, aggression: 0.88, preferredCompound: 'soft', baseOffset: -0.4 },
  { teamId: 'redbull', carSlot: 2, code: 'HAD', driverName: 'Isack Had-Enough', number: 6, paceTier: 0.980, aggression: 0.76, preferredCompound: 'soft', baseOffset: 1.0 },
  // Williams
  { teamId: 'williams', carSlot: 1, code: 'SAI', driverName: 'Smooth Operator', number: 55, paceTier: 0.972, aggression: 0.60, preferredCompound: 'medium', baseOffset: -1.1 },
  { teamId: 'williams', carSlot: 2, code: 'ALB', driverName: 'Alex Al-Bounce', number: 23, paceTier: 0.966, aggression: 0.64, preferredCompound: 'medium', baseOffset: 0.9 },
  // Aston Martin
  { teamId: 'astonmartin', carSlot: 1, code: 'ALO', driverName: 'Fernando A-Lawn-so', number: 14, paceTier: 0.976, aggression: 0.82, preferredCompound: 'medium', baseOffset: 1.1 },
  { teamId: 'astonmartin', carSlot: 2, code: 'STR', driverName: 'Lance Gravel-Stroll', number: 18, paceTier: 0.950, aggression: 0.62, preferredCompound: 'hard', baseOffset: -1.4 },
  // Racing Bulls
  { teamId: 'racingbulls', carSlot: 1, code: 'LAW', driverName: 'Liam Law-Abider', number: 30, paceTier: 0.960, aggression: 0.76, preferredCompound: 'soft', baseOffset: -0.6 },
  { teamId: 'racingbulls', carSlot: 2, code: 'LIN', driverName: 'Arvid Speed-Limit', number: 41, paceTier: 0.953, aggression: 0.70, preferredCompound: 'soft', baseOffset: 0.7 },
  // Alpine
  { teamId: 'alpine', carSlot: 1, code: 'GAS', driverName: 'Pierre Gas-Leak', number: 10, paceTier: 0.957, aggression: 0.65, preferredCompound: 'soft', baseOffset: 1.2 },
  { teamId: 'alpine', carSlot: 2, code: 'COL', driverName: 'Franco Wall-apinto', number: 43, paceTier: 0.946, aggression: 0.73, preferredCompound: 'medium', baseOffset: -0.8 },
  // Haas
  { teamId: 'haas', carSlot: 1, code: 'OCO', driverName: 'Esteban +5s', number: 31, paceTier: 0.942, aggression: 0.70, preferredCompound: 'hard', baseOffset: 1.4 },
  { teamId: 'haas', carSlot: 2, code: 'BEA', driverName: 'Ollie Bear-Hug', number: 87, paceTier: 0.938, aggression: 0.68, preferredCompound: 'medium', baseOffset: -1.2 },
  // Audi
  { teamId: 'audi', carSlot: 1, code: 'HUL', driverName: 'Nico Podium-Soon', number: 27, paceTier: 0.934, aggression: 0.54, preferredCompound: 'hard', baseOffset: -1.3 },
  { teamId: 'audi', carSlot: 2, code: 'BOR', driverName: 'Gabriel Bor-to-Win', number: 5, paceTier: 0.928, aggression: 0.60, preferredCompound: 'medium', baseOffset: 0.5 },
  // Cadillac
  { teamId: 'cadillac', carSlot: 1, code: 'PER', driverName: 'Checo Minister', number: 11, paceTier: 0.924, aggression: 0.56, preferredCompound: 'hard', baseOffset: 0.3 },
  { teamId: 'cadillac', carSlot: 2, code: 'BOT', driverName: 'Valtteri Mullet', number: 77, paceTier: 0.918, aggression: 0.50, preferredCompound: 'hard', baseOffset: -0.7 },
];

export const ROSTER_2026 = Object.freeze(
  RAW_ROSTER_2026.map((entry) => {
    const teamId = TEAM_IDS.has(entry.teamId) ? entry.teamId : TEAMS_2026[0].id;
    const carSlot = entry.carSlot === 2 ? 2 : 1;
    return Object.freeze({
      ...entry,
      teamId,
      carSlot,
      tCamColor: carSlot === 1 ? '#1a2028' : '#f5e628',
    });
  }),
);

export function getTeamDrivers(teamId = 'ferrari') {
  const matched = ROSTER_2026.filter((entry) => entry.teamId === teamId);
  if (matched.length > 0) return matched;
  return ROSTER_2026.filter((entry) => entry.teamId === 'ferrari');
}

export function getRosterEntry(teamId = 'ferrari', driverSlot = 1) {
  const slot = driverSlot === 2 ? 2 : 1;
  return (
    ROSTER_2026.find((entry) => entry.teamId === teamId && entry.carSlot === slot) ||
    ROSTER_2026.find((entry) => entry.teamId === teamId) ||
    ROSTER_2026.find((entry) => entry.teamId === 'ferrari' && entry.carSlot === 1) ||
    ROSTER_2026[0]
  );
}

export function buildRaceGridRoster(
  playerTeamId = 'ferrari',
  playerGridPosition = 11,
  playerDriverSlot = 1,
) {
  const playerEntry = getRosterEntry(playerTeamId, playerDriverSlot);
  const clampedSlot = Math.max(
    1,
    Math.min(TOTAL_GRID_CARS, Math.round(playerGridPosition)),
  );

  // Player's teammate stays in the race as an AI rival!
  const aiEntries = ROSTER_2026.filter(
    (entry) =>
      !(entry.teamId === playerEntry.teamId && entry.number === playerEntry.number),
  ).sort((a, b) => b.paceTier - a.paceTier);

  const ordered = [];
  let aiCursor = 0;
  for (let slot = 1; slot <= TOTAL_GRID_CARS; slot += 1) {
    if (slot === clampedSlot) {
      ordered.push({
        ...playerEntry,
        id: `player-${playerEntry.teamId}-${playerEntry.number}`,
        isPlayer: true,
        gridPosition: slot,
      });
    } else {
      const entry = aiEntries[aiCursor];
      aiCursor += 1;
      ordered.push({
        ...entry,
        id: `ai-${entry.teamId}-${entry.number}`,
        isPlayer: false,
        gridPosition: slot,
      });
    }
  }
  return ordered;
}
