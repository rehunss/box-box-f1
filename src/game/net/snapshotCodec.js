const MAX_SNAPSHOT_EVENTS = 24;
const TELEPORT_SNAP_DISTANCE_SQ = 45 * 45;

function q2(value) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0;
}

function q3(value) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.round(n * 1000) / 1000 : 0;
}

function q4(value) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.round(n * 10000) / 10000 : 0;
}

function wrapAngle(angle) {
  let a = Number.isFinite(angle) ? angle : 0;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function lerpAngle(a, b, t) {
  const diff = wrapAngle(b - a);
  return wrapAngle(a + diff * t);
}

function clamp01(t) {
  if (!Number.isFinite(t)) return 1;
  return Math.max(0, Math.min(1, t));
}

function normalizeCornerResults(arr) {
  const out = ['pending', 'pending', 'pending', 'pending'];
  if (Array.isArray(arr)) {
    for (let i = 0; i < 4; i += 1) {
      if (typeof arr[i] === 'string') out[i] = arr[i];
    }
  }
  return out;
}

function sanitizeEvents(events) {
  if (!Array.isArray(events) || events.length === 0) return [];
  const limit = Math.min(events.length, MAX_SNAPSHOT_EVENTS);
  const out = [];
  for (let i = 0; i < limit; i += 1) {
    const ev = events[i];
    if (!ev || typeof ev !== 'object') continue;
    try {
      out.push(JSON.parse(JSON.stringify(ev)));
    } catch {
      // Skip non-JSON-safe event payloads.
    }
  }
  return out;
}

function encodeCar(entry) {
  const s = entry?.state || {};
  const pit = entry?.pitState || {};
  const pitPhase = typeof pit.phase === 'string' ? pit.phase : (typeof s.pitPhase === 'string' ? s.pitPhase : 'none');

  const compact = {
    id: String(entry?.id ?? ''),
    x: q2(s.x),
    z: q2(s.z),
    heading: q3(wrapAngle(s.heading)),
    speed: q2(s.speed),
    steerAngle: q3(s.steerAngle),
    pitch: q3(s.pitch),
    roll: q3(s.roll),
    lap: Math.max(0, Math.round(Number(s.lap) || 0)),
    progress: q4(s.progress),
    compound: typeof s.compound === 'string' ? s.compound : 'soft',
    pitPhase,
    jackLift: q2(pit.jackLift ?? s.pitJackLift ?? 0),
    activeAero: q2(s.activeAero),
    ers: q3(s.ers ?? 1),
    gear: Math.max(1, Math.min(8, Math.round(Number(s.gear) || 1))),
    rpm: q2(s.rpm ?? 0.18),
    wheelRad: q2(s.wheelRad),
    surface: typeof s.surface === 'string' ? s.surface : 'asphalt',
    penaltySeconds: q2(s.trackLimits?.penaltySeconds ?? 0),
    pitStopsCompleted: Math.max(0, Math.round(Number(pit.pitStopsCompleted) || 0)),
    finished: Boolean(entry?.finished),
    finishTime: Number.isFinite(entry?.finishTime) ? q3(entry.finishTime) : null,
    totalProgress: q4(entry?.totalProgress ?? 0),
    missedMandatoryPit: Boolean(entry?.missedMandatoryPit),
    pitRequested: Boolean(pit.pitRequested),
    nextCompound: typeof pit.nextCompound === 'string' ? pit.nextCompound : 'medium',
    limiterOn: Boolean(pit.limiterOn),
  };

  if (pitPhase !== 'none') {
    compact.activeCornerIndex = Math.max(0, Math.min(3, Math.round(Number(pit.activeCornerIndex) || 0)));
    compact.cornerResults = normalizeCornerResults(pit.cornerResults);
    compact.cursor = q3(pit.cursor ?? 0.1);
    compact.releaseLight = typeof pit.releaseLight === 'string' ? pit.releaseLight : 'red';
    compact.stopTimer = q2(pit.stopTimer ?? 0);
  }

  return compact;
}

function decodeCar(raw) {
  if (!raw || typeof raw !== 'object' || typeof raw.id !== 'string' || !raw.id) return null;
  return {
    id: raw.id,
    x: Number.isFinite(raw.x) ? raw.x : 0,
    z: Number.isFinite(raw.z) ? raw.z : 0,
    heading: Number.isFinite(raw.heading) ? wrapAngle(raw.heading) : 0,
    speed: Number.isFinite(raw.speed) ? raw.speed : 0,
    steerAngle: Number.isFinite(raw.steerAngle) ? raw.steerAngle : 0,
    pitch: Number.isFinite(raw.pitch) ? raw.pitch : 0,
    roll: Number.isFinite(raw.roll) ? raw.roll : 0,
    lap: Number.isFinite(raw.lap) ? Math.max(0, Math.round(raw.lap)) : 1,
    progress: Number.isFinite(raw.progress) ? raw.progress : 0,
    compound: typeof raw.compound === 'string' ? raw.compound : 'soft',
    pitPhase: typeof raw.pitPhase === 'string' ? raw.pitPhase : 'none',
    jackLift: Number.isFinite(raw.jackLift) ? raw.jackLift : 0,
    activeAero: Number.isFinite(raw.activeAero) ? raw.activeAero : 0,
    ers: Number.isFinite(raw.ers) ? raw.ers : 1,
    gear: Number.isFinite(raw.gear) ? Math.max(1, Math.min(8, Math.round(raw.gear))) : 1,
    rpm: Number.isFinite(raw.rpm) ? raw.rpm : 0.18,
    wheelRad: Number.isFinite(raw.wheelRad) ? raw.wheelRad : 0,
    surface: typeof raw.surface === 'string' ? raw.surface : 'asphalt',
    penaltySeconds: Number.isFinite(raw.penaltySeconds) ? raw.penaltySeconds : 0,
    pitStopsCompleted: Number.isFinite(raw.pitStopsCompleted) ? Math.max(0, Math.round(raw.pitStopsCompleted)) : 0,
    finished: Boolean(raw.finished),
    finishTime: Number.isFinite(raw.finishTime) ? raw.finishTime : null,
    totalProgress: Number.isFinite(raw.totalProgress) ? raw.totalProgress : 0,
    missedMandatoryPit: Boolean(raw.missedMandatoryPit),
    pitRequested: Boolean(raw.pitRequested),
    nextCompound: typeof raw.nextCompound === 'string' ? raw.nextCompound : 'medium',
    limiterOn: Boolean(raw.limiterOn),
    activeCornerIndex: Number.isFinite(raw.activeCornerIndex)
      ? Math.max(0, Math.min(3, Math.round(raw.activeCornerIndex)))
      : 0,
    cornerResults: normalizeCornerResults(raw.cornerResults),
    cursor: Number.isFinite(raw.cursor) ? raw.cursor : 0.1,
    releaseLight: typeof raw.releaseLight === 'string' ? raw.releaseLight : 'red',
    stopTimer: Number.isFinite(raw.stopTimer) ? raw.stopTimer : 0,
  };
}

/**
 * Encodes authoritative host raceState into a compact quantized JSON-safe packet.
 */
export function encodeRaceSnapshot(raceState, seq = 0, serverTime = 0, events = null) {
  const cars = Array.isArray(raceState?.cars) ? raceState.cars.map(encodeCar) : [];
  const fastest = raceState?.fastestLap;
  const fastestLap =
    fastest && Number.isFinite(fastest.time)
      ? {
          code: String(fastest.code ?? ''),
          teamId: String(fastest.teamId ?? ''),
          time: q3(fastest.time),
        }
      : null;

  return {
    seq: Math.max(0, Math.round(Number(seq) || 0)),
    serverTime: q3(serverTime),
    phase: typeof raceState?.phase === 'string' ? raceState.phase : 'countdown',
    lightsOn: Math.max(0, Math.min(5, Math.round(Number(raceState?.lightsOn) || 0))),
    lightsOutFlashTimer: q3(raceState?.lightsOutFlashTimer ?? 0),
    raceTime: q3(raceState?.raceTime ?? 0),
    totalLaps: Math.max(1, Math.round(Number(raceState?.totalLaps) || 5)),
    flagSignal: typeof raceState?.flagSignal === 'string' ? raceState.flagSignal : 'GREEN',
    fastestLap,
    events: sanitizeEvents(events ?? raceState?.events ?? []),
    cars,
  };
}

/**
 * Validates and decodes a received JSON snapshot packet.
 */
export function decodeRaceSnapshot(packet) {
  if (!packet || typeof packet !== 'object' || !Array.isArray(packet.cars)) {
    return null;
  }

  const cars = [];
  for (let i = 0; i < packet.cars.length; i += 1) {
    const decoded = decodeCar(packet.cars[i]);
    if (decoded) cars.push(decoded);
  }

  const fastest = packet.fastestLap;
  const fastestLap =
    fastest && typeof fastest === 'object' && Number.isFinite(fastest.time)
      ? {
          code: String(fastest.code ?? ''),
          teamId: String(fastest.teamId ?? ''),
          time: fastest.time,
        }
      : null;

  return {
    seq: Number.isFinite(packet.seq) ? Math.max(0, Math.round(packet.seq)) : 0,
    serverTime: Number.isFinite(packet.serverTime) ? packet.serverTime : 0,
    phase: typeof packet.phase === 'string' ? packet.phase : 'countdown',
    lightsOn: Number.isFinite(packet.lightsOn) ? Math.max(0, Math.min(5, Math.round(packet.lightsOn))) : 0,
    lightsOutFlashTimer: Number.isFinite(packet.lightsOutFlashTimer) ? packet.lightsOutFlashTimer : 0,
    raceTime: Number.isFinite(packet.raceTime) ? packet.raceTime : 0,
    totalLaps: Number.isFinite(packet.totalLaps) ? Math.max(1, Math.round(packet.totalLaps)) : 5,
    flagSignal: typeof packet.flagSignal === 'string' ? packet.flagSignal : 'GREEN',
    fastestLap,
    events: Array.isArray(packet.events) ? packet.events : [],
    cars,
  };
}

/**
 * Interpolates between two decoded snapshots with shortest-angle heading wrap.
 */
export function interpolateSnapshots(prevSnap, nextSnap, alpha = 1) {
  if (!prevSnap && !nextSnap) return null;
  if (!prevSnap) return { ...nextSnap, cars: nextSnap.cars.map((c) => ({ ...c, cornerResults: [...c.cornerResults] })) };
  if (!nextSnap) return { ...prevSnap, cars: prevSnap.cars.map((c) => ({ ...c, cornerResults: [...c.cornerResults] })) };

  const t = clamp01(alpha);
  const prevById = new Map();
  for (let i = 0; i < prevSnap.cars.length; i += 1) {
    prevById.set(prevSnap.cars[i].id, prevSnap.cars[i]);
  }

  const cars = nextSnap.cars.map((nextCar) => {
    const prevCar = prevById.get(nextCar.id);
    if (!prevCar) {
      return { ...nextCar, cornerResults: [...nextCar.cornerResults] };
    }

    const dx = nextCar.x - prevCar.x;
    const dz = nextCar.z - prevCar.z;
    const snapped = dx * dx + dz * dz > TELEPORT_SNAP_DISTANCE_SQ;
    const progressWrap = Math.abs(nextCar.progress - prevCar.progress) > 0.5;

    return {
      ...nextCar,
      x: snapped ? nextCar.x : lerp(prevCar.x, nextCar.x, t),
      z: snapped ? nextCar.z : lerp(prevCar.z, nextCar.z, t),
      heading: snapped ? nextCar.heading : lerpAngle(prevCar.heading, nextCar.heading, t),
      speed: lerp(prevCar.speed, nextCar.speed, t),
      steerAngle: lerp(prevCar.steerAngle, nextCar.steerAngle, t),
      pitch: lerp(prevCar.pitch, nextCar.pitch, t),
      roll: lerp(prevCar.roll, nextCar.roll, t),
      progress: progressWrap ? nextCar.progress : lerp(prevCar.progress, nextCar.progress, t),
      jackLift: lerp(prevCar.jackLift, nextCar.jackLift, t),
      activeAero: lerp(prevCar.activeAero, nextCar.activeAero, t),
      ers: lerp(prevCar.ers, nextCar.ers, t),
      rpm: lerp(prevCar.rpm, nextCar.rpm, t),
      wheelRad: lerp(prevCar.wheelRad, nextCar.wheelRad, t),
      totalProgress: lerp(prevCar.totalProgress, nextCar.totalProgress, t),
      cursor: lerp(prevCar.cursor, nextCar.cursor, t),
      stopTimer: lerp(prevCar.stopTimer, nextCar.stopTimer, t),
      cornerResults: [...nextCar.cornerResults],
    };
  });

  return {
    seq: nextSnap.seq,
    serverTime: lerp(prevSnap.serverTime, nextSnap.serverTime, t),
    phase: nextSnap.phase,
    lightsOn: nextSnap.lightsOn,
    lightsOutFlashTimer: lerp(prevSnap.lightsOutFlashTimer, nextSnap.lightsOutFlashTimer, t),
    raceTime: lerp(prevSnap.raceTime, nextSnap.raceTime, t),
    totalLaps: nextSnap.totalLaps,
    flagSignal: nextSnap.flagSignal,
    fastestLap: nextSnap.fastestLap ? { ...nextSnap.fastestLap } : null,
    events: nextSnap.events,
    cars,
  };
}

const MAX_EXTRAPOLATION_SEC = 0.22;

/**
 * Performs bounded finite-safe dead-reckoning extrapolation on a decoded snapshot.
 */
export function extrapolateSnapshot(snap, dtSec = 0) {
  if (!snap || typeof snap !== 'object' || !Array.isArray(snap.cars)) return null;

  const dt = Number.isFinite(dtSec) ? Math.max(0, Math.min(MAX_EXTRAPOLATION_SEC, dtSec)) : 0;
  const cars = snap.cars.map((car) => {
    const baseX = Number.isFinite(car.x) ? car.x : 0;
    const baseZ = Number.isFinite(car.z) ? car.z : 0;
    const heading = Number.isFinite(car.heading) ? wrapAngle(car.heading) : 0;
    const speed = Number.isFinite(car.speed) ? car.speed : 0;
    const baseWheelRad = Number.isFinite(car.wheelRad) ? car.wheelRad : 0;

    return {
      ...car,
      x: dt > 0 ? baseX + Math.sin(heading) * speed * dt : baseX,
      z: dt > 0 ? baseZ + Math.cos(heading) * speed * dt : baseZ,
      heading,
      speed,
      wheelRad: dt > 0 ? baseWheelRad + speed * dt * 2.8 : baseWheelRad,
      cornerResults: Array.isArray(car.cornerResults)
        ? [...car.cornerResults]
        : ['pending', 'pending', 'pending', 'pending'],
    };
  });

  const baseServerTime = Number.isFinite(snap.serverTime) ? snap.serverTime : 0;
  const baseRaceTime = Number.isFinite(snap.raceTime) ? snap.raceTime : 0;
  const isRacing = snap.phase === 'racing';

  return {
    ...snap,
    serverTime: baseServerTime + dt,
    raceTime: isRacing ? baseRaceTime + dt : baseRaceTime,
    fastestLap: snap.fastestLap ? { ...snap.fastestLap } : null,
    cars,
  };
}
