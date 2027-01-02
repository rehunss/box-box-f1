import { evaluateRivalChallenge } from '../share/challengeLink.js';
import { sanitizeDriverName } from '../net/leaderboardValidation.js';

export function computeRaceAwards({
  standings = [],
  playerRow = null,
  playerStats = {},
  radioHistory = [],
  rivalChallenge = null,
} = {}) {
  const awards = [];
  const row = playerRow || standings.find((r) => r.isPlayer) || null;
  const pos = row?.position ?? 11;
  const gridPos = row?.gridPosition ?? 11;
  const gained = gridPos - pos;
  const offTrack = Number(playerStats?.offTrackCount || 0);
  const wallHits = Number(playerStats?.wallHitCount || 0);
  const pitFumbles = Number(playerStats?.pitFumbles || 0);
  const fastestPit = Number.isFinite(playerStats?.fastestPitStop)
    ? playerStats.fastestPitStop
    : null;
  const radioCount = Number(playerStats?.radioCount || radioHistory?.length || 0);

  const rivalEval = evaluateRivalChallenge(rivalChallenge, row?.bestLapTime);
  if (rivalEval && rivalEval.status === 'beaten' && Number.isFinite(rivalEval.deltaSec)) {
    const rivalName = sanitizeDriverName(rivalChallenge?.rivalName) || 'Rival';
    awards.push({
      id: 'rival-crusher',
      icon: '⚔️',
      title: 'Rival Crusher',
      subtitle: `Beat ${rivalName} by ${Math.abs(rivalEval.deltaSec).toFixed(3)}s!`,
      tone: 'purple',
    });
  }

  if (row?.missedMandatoryPit) {
    awards.push({
      id: 'pit-rebel',
      icon: '🚨',
      title: 'Pit Lane Rebel (+30s)',
      subtitle: 'Treated the mandatory pit rule as a gentle suggestion.',
      tone: 'danger',
    });
  } else if (fastestPit !== null && fastestPit < 2.3) {
    awards.push({
      id: 'pit-legend',
      icon: '⚡',
      title: 'Pit Crew Legend',
      subtitle: `Sub-2.3s service (${fastestPit.toFixed(2)}s)! Give the jack crew a raise.`,
      tone: 'purple',
    });
  } else if (pitFumbles >= 2) {
    awards.push({
      id: 'three-tyres',
      icon: '🔧',
      title: 'Plan G Survivor',
      subtitle: `Survived ${pitFumbles} wheel-gun adventures in the box.`,
      tone: 'warn',
    });
  }

  if (pos === 1) {
    awards.push({
      id: 'smooth-operator',
      icon: '🏆',
      title: 'Smooth Operator',
      subtitle: 'Checkered flag at Silverstone! Simply lovely drive.',
      tone: 'gold',
    });
  } else if (gained >= 4) {
    awards.push({
      id: 'midfield-maestro',
      icon: '🚀',
      title: 'Midfield Maestro',
      subtitle: `Carved through ${gained} places on pure arcade grit.`,
      tone: 'purple',
    });
  } else if (pos <= 3) {
    awards.push({
      id: 'podium-sprayer',
      icon: '🍾',
      title: 'Champagne Specialist',
      subtitle: `Finished P${pos} and immediately lost sight of the cork.`,
      tone: 'gold',
    });
  }

  if (offTrack >= 4) {
    awards.push({
      id: 'lawn-mower',
      icon: '🌿',
      title: 'Chief Silverstone Lawn Mower',
      subtitle: `${offTrack} off-track excursions. Groundskeepers approve.`,
      tone: 'warn',
    });
  } else if ((row?.penaltySeconds || 0) >= 10 && !row?.missedMandatoryPit) {
    awards.push({
      id: 'track-limits-vip',
      icon: '📋',
      title: 'Track Limits Connoisseur',
      subtitle: `Collected +${row.penaltySeconds}s in official FIA souvenirs.`,
      tone: 'danger',
    });
  }

  if (wallHits >= 3) {
    awards.push({
      id: 'barrier-inspector',
      icon: '💥',
      title: 'Barrier Quality Inspector',
      subtitle: `Tested Silverstone's Tecpro walls ${wallHits} times.`,
      tone: 'warn',
    });
  }

  if (radioCount >= 4) {
    awards.push({
      id: 'radio-rant',
      icon: '📻',
      title: 'Radio Rant Champion',
      subtitle: `${radioCount} transmissions. Race Engineer needs a tea break.`,
      tone: 'info',
    });
  }

  // Ensure 2-3 awards are always present for a punchy podium screen
  if (awards.length < 2) {
    awards.push({
      id: 'sunday-racer',
      icon: '🏁',
      title: 'Proper Racing Driver',
      subtitle: 'Kept all four wheels pointing roughly toward Abbey.',
      tone: 'info',
    });
  }
  if (awards.length < 2) {
    awards.push({
      id: 'tea-cup',
      icon: '☕',
      title: 'Northamptonshire Survivor',
      subtitle: 'Finished 5 laps without triggering Plan Z.',
      tone: 'purple',
    });
  }

  return awards.slice(0, 3);
}
