export const MAX_TRACK_LIMIT_STRIKES = 3;
export const TRACK_LIMIT_PENALTY_SECONDS = 5;

const OUTSIDE_TRIGGER_M = 0.95;
const OUTSIDE_CLEAR_M = 0.75;
const MIN_TRIGGER_SPEED = 12;
const VIOLATION_COOLDOWN_S = 2.5;

export function createTrackLimitsState() {
  return {
    strikes: 0,
    maxStrikes: MAX_TRACK_LIMIT_STRIKES,
    penaltySeconds: 0,
    blackWhiteFlag: false,
    lapInvalid: false,
    isOutside: false,
    cooldown: 0,
  };
}

export function stepTrackLimits(
  tlState,
  proj,
  carState,
  dt = 1 / 60,
  eventBus = null,
  raceTime = 0,
) {
  if (!tlState || !proj) return tlState;

  const stepDt = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.05) : 1 / 60;
  tlState.cooldown = Math.max(0, (tlState.cooldown || 0) - stepDt);

  const outsideDist = Number.isFinite(proj.outsideDistance)
    ? proj.outsideDistance
    : Math.max(
        0,
        (proj.lateralOffset || 0) - (proj.widthLeft || 0),
        -(proj.widthRight || 0) - (proj.lateralOffset || 0),
      );
  const inPitCorridor = Boolean(proj.inPitCorridor);
  const absSpeed = Math.abs(Number.isFinite(carState?.speed) ? carState.speed : 0);

  const isViolating =
    outsideDist > OUTSIDE_TRIGGER_M &&
    !inPitCorridor &&
    absSpeed > MIN_TRIGGER_SPEED;

  if (isViolating) {
    if (!tlState.isOutside && tlState.cooldown <= 0) {
      tlState.strikes += 1;
      tlState.lapInvalid = true;
      tlState.cooldown = VIOLATION_COOLDOWN_S;

      const cornerName = proj.cornerName || carState?.cornerName || 'Silverstone GP';

      if (tlState.strikes <= tlState.maxStrikes) {
        if (tlState.strikes >= tlState.maxStrikes) {
          tlState.blackWhiteFlag = true;
        }
        eventBus?.emit(
          'trackLimitsWarning',
          {
            strikes: tlState.strikes,
            maxStrikes: tlState.maxStrikes,
            blackWhiteFlag: tlState.blackWhiteFlag,
            cornerName,
            lapInvalid: true,
          },
          raceTime,
        );
      } else {
        tlState.blackWhiteFlag = true;
        tlState.penaltySeconds += TRACK_LIMIT_PENALTY_SECONDS;
        eventBus?.emit(
          'trackLimitsPenalty',
          {
            strikes: tlState.strikes,
            maxStrikes: tlState.maxStrikes,
            penaltyAdded: TRACK_LIMIT_PENALTY_SECONDS,
            totalPenalty: tlState.penaltySeconds,
            penaltySeconds: tlState.penaltySeconds,
            cornerName,
          },
          raceTime,
        );
      }
    }
    tlState.isOutside = true;
  } else if (outsideDist <= OUTSIDE_CLEAR_M || inPitCorridor) {
    tlState.isOutside = false;
  }

  return tlState;
}
