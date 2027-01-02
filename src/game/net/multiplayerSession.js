import { ROSTER_2026, getRosterEntry } from '../sim/roster.js';
import { getRaceClassification } from '../sim/raceControl.js';
import { createAutoTransport } from './transport.js';
import {
  encodeRaceSnapshot,
  decodeRaceSnapshot,
  interpolateSnapshots,
  extrapolateSnapshot,
} from './snapshotCodec.js';

export const MAX_MULTIPLAYER_HUMANS = 8;

const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const VALID_COMPOUNDS = new Set(['soft', 'medium', 'hard']);
const VALID_DIFFICULTIES = new Set(['rookie', 'pro', 'chaos']);
const VALID_PHYSICS_MODES = new Set(['arcade', 'realistic']);

const INPUT_INTERVAL_MS = 1000 / 30;
const SNAPSHOT_INTERVAL_MS = 1000 / 15;
const PING_INTERVAL_MS = 2500;
const DEFAULT_SNAP_INTERVAL_MS = 66;
const DEFAULT_HOST_GRACE_MS = 10000;

const ACTION_NAMES = Object.freeze({
  lobby: 'lobby',
  join: 'join',
  upd: 'upd',
  start: 'start',
  input: 'input',
  snap: 'snap',
  ping: 'ping',
  pong: 'pong',
});

function nowClock() {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    return performance.now();
  }
  return Date.now();
}

function slotKey(teamId, driverSlot) {
  return `${teamId}:${driverSlot}`;
}

function sanitizeName(name, fallback = 'Driver') {
  if (typeof name !== 'string') return fallback;
  const trimmed = name.trim().replace(/\s+/g, ' ');
  return trimmed ? trimmed.slice(0, 20) : fallback;
}

function sanitizeCompound(compound, fallback = 'soft') {
  return VALID_COMPOUNDS.has(compound) ? compound : fallback;
}

function sanitizeDriverSlot(slot, fallback = 1) {
  return Number(slot) === 2 ? 2 : (Number(slot) === 1 ? 1 : fallback);
}

function sanitizeDifficulty(diff, fallback = 'pro') {
  return VALID_DIFFICULTIES.has(diff) ? diff : fallback;
}

function sanitizePhysicsMode(mode, fallback = 'arcade') {
  return VALID_PHYSICS_MODES.has(mode) ? mode : fallback;
}

function clamp(value, min, max) {
  const n = Number(value);
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, n));
}

function q3(value) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.round(n * 1000) / 1000 : 0;
}

function buildCarId(teamId, driverSlot) {
  const entry = getRosterEntry(teamId, driverSlot);
  return `mp-${entry.teamId}-${entry.number}`;
}

function resolveUniqueSlot(preferredTeamId, preferredSlot, usedKeys) {
  const entry = getRosterEntry(preferredTeamId, preferredSlot);
  const firstKey = slotKey(entry.teamId, entry.carSlot);
  if (!usedKeys.has(firstKey)) {
    return { teamId: entry.teamId, driverSlot: entry.carSlot };
  }

  const altSlot = entry.carSlot === 1 ? 2 : 1;
  const altKey = slotKey(entry.teamId, altSlot);
  if (!usedKeys.has(altKey)) {
    return { teamId: entry.teamId, driverSlot: altSlot };
  }

  for (let i = 0; i < ROSTER_2026.length; i += 1) {
    const candidate = ROSTER_2026[i];
    const key = slotKey(candidate.teamId, candidate.carSlot);
    if (!usedKeys.has(key)) {
      return { teamId: candidate.teamId, driverSlot: candidate.carSlot };
    }
  }

  return { teamId: entry.teamId, driverSlot: entry.carSlot };
}

function computeAvgPingMs(players) {
  if (!Array.isArray(players) || players.length === 0) return 0;
  let sum = 0;
  let count = 0;
  for (let i = 0; i < players.length; i += 1) {
    const ping = players[i]?.pingMs;
    if (Number.isFinite(ping) && ping > 0) {
      sum += ping;
      count += 1;
    }
  }
  return count > 0 ? Math.round(sum / count) : 0;
}

function cloneLobby(lobby) {
  return {
    roomCode: lobby.roomCode,
    hostId: lobby.hostId,
    status: lobby.status,
    config: { ...lobby.config },
    network: { ...lobby.network },
    players: lobby.players.map((p) => ({ ...p })),
  };
}

function createEmptyEdgeFlags() {
  return {
    pitRequest: false,
    pitLimiter: false,
    pitAction: false,
    nextCompound: null,
  };
}

function hasEdgeActions(edges) {
  return Boolean(
    edges &&
      (edges.pitRequest ||
        edges.pitLimiter ||
        edges.pitAction ||
        typeof edges.nextCompound === 'string'),
  );
}

/**
 * Generates a human-friendly room code in BOX-XXXX format using unambiguous uppercase chars.
 */
export function generateRoomCode() {
  const len = ROOM_CODE_ALPHABET.length;
  let suffix = '';

  if (typeof globalThis.crypto?.getRandomValues === 'function') {
    const bytes = new Uint8Array(4);
    globalThis.crypto.getRandomValues(bytes);
    for (let i = 0; i < 4; i += 1) {
      suffix += ROOM_CODE_ALPHABET[bytes[i] % len];
    }
  } else {
    for (let i = 0; i < 4; i += 1) {
      suffix += ROOM_CODE_ALPHABET[Math.floor(Math.random() * len)];
    }
  }

  return `BOX-${suffix}`;
}

/**
 * Normalizes user-entered room codes into canonical BOX-XXXX format.
 */
export function normalizeRoomCode(code) {
  if (typeof code !== 'string') return '';
  const cleaned = code.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!cleaned) return '';
  if (cleaned.startsWith('BOX') && cleaned.length === 7) {
    return `BOX-${cleaned.slice(3)}`;
  }
  if (cleaned.length === 4) {
    return `BOX-${cleaned}`;
  }
  if (cleaned.startsWith('BOX') && cleaned.length > 3) {
    return `BOX-${cleaned.slice(3, 7)}`;
  }
  return cleaned.slice(0, 8);
}

function addEmitterListener(set, cb) {
  if (typeof cb !== 'function') return () => {};
  set.add(cb);
  return () => set.delete(cb);
}

/**
 * Creates a host-authoritative peer-to-peer multiplayer lobby & race sync session.
 */
export function createMultiplayerSession({
  role = 'host',
  roomCode,
  playerName = 'Driver',
  teamId = 'ferrari',
  driverSlot = 1,
  compound = 'soft',
  isPublic = false,
  physicsMode = 'arcade',
  transportFactory,
  iceServers,
  relayUrl,
  hostGraceMs = DEFAULT_HOST_GRACE_MS,
} = {}) {
  const isHost = role !== 'client';
  const normalizedRoomCode = normalizeRoomCode(roomCode) || generateRoomCode();

  const localProfile = {
    name: sanitizeName(playerName, isHost ? 'Host' : 'Driver'),
    teamId: getRosterEntry(teamId, driverSlot).teamId,
    driverSlot: sanitizeDriverSlot(driverSlot, 1),
    compound: sanitizeCompound(compound, 'soft'),
    ready: isHost,
  };

  const listeners = {
    lobby: new Set(),
    raceStart: new Set(),
    snapshot: new Set(),
    hostDisconnected: new Set(),
    error: new Set(),
  };

  const emit = (channel, payload) => {
    for (const cb of Array.from(listeners[channel])) {
      cb(payload);
    }
  };

  const lobby = {
    roomCode: normalizedRoomCode,
    hostId: null,
    status: 'lobby',
    config: {
      totalLaps: 5,
      difficulty: 'pro',
      fillWithAi: true,
      physicsMode: sanitizePhysicsMode(physicsMode, 'arcade'),
      isPublic: Boolean(isPublic),
    },
    network: {
      connectionState: isHost ? 'connected' : 'connecting',
      mode: 'p2p',
      hasTurnRelay: false,
      iceServerCount: 0,
      avgPingMs: 0,
    },
    players: [],
  };

  let transport = null;
  let actions = null;
  let destroyed = false;
  let selfId = null;
  let localCarId = null;
  let pingTimer = null;
  let connectTimer = null;
  let hostGraceTimer = null;
  const unsubs = [];

  // Host in-race state
  const remoteInputs = new Map(); // carId -> { throttle, brake, steer, boost, manualAero, edges }
  const pendingPings = new Map(); // peerId -> sentMs
  let snapSeq = 0;
  let lastSnapSentMs = -Infinity;

  // Client in-race state
  let inputSeq = 0;
  let lastInputSentMs = -Infinity;
  let pendingClientEdges = createEmptyEdgeFlags();
  let lastQueuedClientInput = {
    throttle: 0,
    brake: 0,
    steer: 0,
    boost: false,
    manualAero: false,
  };
  let prevSnap = null;
  let nextSnap = null;
  let nextSnapArrivalMs = 0;
  let smoothedSnapIntervalMs = DEFAULT_SNAP_INTERVAL_MS;
  let jitterMs = 0;
  let remoteHostPeerId = null;

  function notifyLobbyChange() {
    emit('lobby', cloneLobby(lobby));
  }

  function broadcastLobby() {
    if (!isHost || !actions || destroyed) return;
    actions.lobby.send(cloneLobby(lobby));
  }

  function resolveAllPlayerSlots() {
    const used = new Set();
    // Host keeps priority first, then join order.
    const sorted = [...lobby.players].sort((a, b) => {
      if (a.isHost !== b.isHost) return a.isHost ? -1 : 1;
      return 0;
    });
    for (let i = 0; i < sorted.length; i += 1) {
      const p = sorted[i];
      const resolved = resolveUniqueSlot(p.teamId, p.driverSlot, used);
      p.teamId = resolved.teamId;
      p.driverSlot = resolved.driverSlot;
      p.carId = buildCarId(resolved.teamId, resolved.driverSlot);
      used.add(slotKey(resolved.teamId, resolved.driverSlot));
    }
    const localPlayer = lobby.players.find((p) => p.peerId === selfId);
    if (localPlayer) localCarId = localPlayer.carId;
  }

  function upsertHostPlayer(peerId, profile, isHostPlayer = false) {
    let player = lobby.players.find((p) => p.peerId === peerId);
    if (!player) {
      if (lobby.players.length >= MAX_MULTIPLAYER_HUMANS) {
        emit('error', {
          code: 'LOBBY_FULL',
          message: `Lobby is full (max ${MAX_MULTIPLAYER_HUMANS} human racers).`,
          peerId,
        });
        return null;
      }
      const used = new Set(lobby.players.map((p) => slotKey(p.teamId, p.driverSlot)));
      const resolved = resolveUniqueSlot(profile?.teamId, profile?.driverSlot, used);
      player = {
        peerId,
        name: sanitizeName(profile?.name, isHostPlayer ? 'Host' : 'Driver'),
        teamId: resolved.teamId,
        driverSlot: resolved.driverSlot,
        compound: sanitizeCompound(profile?.compound, 'soft'),
        ready: Boolean(profile?.ready),
        isHost: isHostPlayer,
        pingMs: 0,
        carId: buildCarId(resolved.teamId, resolved.driverSlot),
      };
      lobby.players.push(player);
    } else {
      if (profile?.name !== undefined) player.name = sanitizeName(profile.name, player.name);
      if (profile?.compound !== undefined) player.compound = sanitizeCompound(profile.compound, player.compound);
      if (profile?.ready !== undefined) player.ready = Boolean(profile.ready);
      const wantsTeam = profile?.teamId !== undefined ? profile.teamId : player.teamId;
      const wantsSlot = profile?.driverSlot !== undefined ? sanitizeDriverSlot(profile.driverSlot, player.driverSlot) : player.driverSlot;
      if (wantsTeam !== player.teamId || wantsSlot !== player.driverSlot) {
        const used = new Set(
          lobby.players
            .filter((p) => p.peerId !== peerId)
            .map((p) => slotKey(p.teamId, p.driverSlot)),
        );
        const resolved = resolveUniqueSlot(wantsTeam, wantsSlot, used);
        player.teamId = resolved.teamId;
        player.driverSlot = resolved.driverSlot;
        player.carId = buildCarId(resolved.teamId, resolved.driverSlot);
      }
    }
    if (peerId === selfId) localCarId = player.carId;
    return player;
  }

  function applyIncomingLobby(packet) {
    if (!packet || typeof packet !== 'object' || !Array.isArray(packet.players)) return;
    lobby.roomCode = normalizeRoomCode(packet.roomCode) || normalizedRoomCode;
    lobby.hostId = typeof packet.hostId === 'string' ? packet.hostId : lobby.hostId;
    lobby.status =
      packet.status === 'racing' || packet.status === 'disconnected' || packet.status === 'lobby'
        ? packet.status
        : lobby.status;
    if (packet.config && typeof packet.config === 'object') {
      lobby.config = {
        totalLaps: Math.round(clamp(packet.config.totalLaps ?? lobby.config.totalLaps, 1, 20)),
        difficulty: sanitizeDifficulty(packet.config.difficulty, lobby.config.difficulty),
        fillWithAi: packet.config.fillWithAi !== undefined ? Boolean(packet.config.fillWithAi) : lobby.config.fillWithAi,
        physicsMode: sanitizePhysicsMode(packet.config.physicsMode, lobby.config.physicsMode),
        isPublic: packet.config.isPublic !== undefined ? Boolean(packet.config.isPublic) : lobby.config.isPublic,
      };
    }
    lobby.players = packet.players.slice(0, MAX_MULTIPLAYER_HUMANS).map((p) => ({
      peerId: String(p.peerId || ''),
      name: sanitizeName(p.name),
      teamId: getRosterEntry(p.teamId, p.driverSlot).teamId,
      driverSlot: sanitizeDriverSlot(p.driverSlot, 1),
      compound: sanitizeCompound(p.compound, 'soft'),
      ready: Boolean(p.ready),
      isHost: Boolean(p.isHost),
      pingMs: Number.isFinite(p.pingMs) ? Math.max(0, Math.round(p.pingMs)) : 0,
      carId: typeof p.carId === 'string' ? p.carId : buildCarId(p.teamId, p.driverSlot),
    }));

    if (connectTimer) {
      clearTimeout(connectTimer);
      connectTimer = null;
    }
    if (hostGraceTimer) {
      clearTimeout(hostGraceTimer);
      hostGraceTimer = null;
    }
    if (hostGraceTimer) {
      clearTimeout(hostGraceTimer);
      hostGraceTimer = null;
    }
    lobby.network.connectionState = 'connected';
    if (Number.isFinite(packet.network?.avgPingMs)) {
      lobby.network.avgPingMs = Math.max(0, Math.round(packet.network.avgPingMs));
    }

    const me = lobby.players.find((p) => p.peerId === selfId);
    if (me) {
      localCarId = me.carId;
      localProfile.teamId = me.teamId;
      localProfile.driverSlot = me.driverSlot;
      localProfile.compound = me.compound;
      localProfile.name = me.name;
      localProfile.ready = me.ready;
    }

    notifyLobbyChange();
  }

  function sendPingHeartbeat() {
    if (destroyed || !actions || !transport) return;
    const t = nowClock();
    if (isHost) {
      const peers = transport.getPeers();
      for (let i = 0; i < peers.length; i += 1) {
        const peerId = peers[i];
        pendingPings.set(peerId, t);
        actions.ping.send({ t }, peerId);
      }
    } else if (remoteHostPeerId || lobby.hostId) {
      const targetHost = remoteHostPeerId || lobby.hostId;
      pendingPings.set(targetHost, t);
      actions.ping.send({ t }, targetHost);
    }
  }

  function attachTransport(t) {
    if (destroyed || !t) return;
    transport = t;
    selfId = t.selfId;

    const connInfo = t.getConnectionInfo?.();
    if (connInfo && typeof connInfo === 'object') {
      if (typeof connInfo.mode === 'string') lobby.network.mode = connInfo.mode;
      lobby.network.hasTurnRelay = Boolean(connInfo.hasTurnRelay);
      lobby.network.iceServerCount = Number.isFinite(connInfo.iceServerCount)
        ? Math.max(0, Math.round(connInfo.iceServerCount))
        : 0;
    }

    const wrapAction = (name) => {
      const [send, onReceive] = t.makeAction(name);
      return { send, onReceive };
    };

    actions = {
      lobby: wrapAction(ACTION_NAMES.lobby),
      join: wrapAction(ACTION_NAMES.join),
      upd: wrapAction(ACTION_NAMES.upd),
      start: wrapAction(ACTION_NAMES.start),
      input: wrapAction(ACTION_NAMES.input),
      snap: wrapAction(ACTION_NAMES.snap),
      ping: wrapAction(ACTION_NAMES.ping),
      pong: wrapAction(ACTION_NAMES.pong),
    };

    if (isHost) {
      lobby.hostId = selfId;
      upsertHostPlayer(selfId, localProfile, true);
      resolveAllPlayerSlots();
      notifyLobbyChange();

      unsubs.push(
        actions.join.onReceive((data, peerId) => {
          if (destroyed || !peerId) return;
          const added = upsertHostPlayer(peerId, data || {}, false);
          if (!added) return;
          broadcastLobby();
          notifyLobbyChange();
        }),
      );

      unsubs.push(
        actions.upd.onReceive((data, peerId) => {
          if (destroyed || !peerId) return;
          const updated = upsertHostPlayer(peerId, data || {}, false);
          if (!updated) return;
          broadcastLobby();
          notifyLobbyChange();
        }),
      );

      unsubs.push(
        actions.input.onReceive((data, peerId) => {
          if (destroyed || !peerId || !data || typeof data !== 'object') return;
          const player = lobby.players.find((p) => p.peerId === peerId);
          const carId = player?.carId || data.carId;
          if (!carId) return;

          let entry = remoteInputs.get(carId);
          if (!entry) {
            entry = {
              throttle: 0,
              brake: 0,
              steer: 0,
              boost: false,
              manualAero: false,
              edges: createEmptyEdgeFlags(),
            };
            remoteInputs.set(carId, entry);
          }

          entry.throttle = clamp(data.throttle ?? 0, 0, 1);
          entry.brake = clamp(data.brake ?? 0, 0, 1);
          entry.steer = clamp(data.steer ?? 0, -1, 1);
          entry.boost = Boolean(data.boost);
          entry.manualAero = Boolean(data.manualAero);

          const e = data.edges || data;
          if (e.pitRequest) entry.edges.pitRequest = true;
          if (e.pitLimiter) entry.edges.pitLimiter = true;
          if (e.pitAction) entry.edges.pitAction = true;
          if (typeof e.nextCompound === 'string' && VALID_COMPOUNDS.has(e.nextCompound)) {
            entry.edges.nextCompound = e.nextCompound;
          }
        }),
      );

      unsubs.push(
        t.onPeerJoin((peerId) => {
          if (destroyed || !peerId || peerId === selfId) return;
          actions.lobby.send(cloneLobby(lobby), peerId);
        }),
      );

      unsubs.push(
        t.onPeerLeave((peerId) => {
          if (destroyed || !peerId) return;
          const idx = lobby.players.findIndex((p) => p.peerId === peerId);
          if (idx !== -1) {
            const removed = lobby.players[idx];
            remoteInputs.delete(removed.carId);
            lobby.players.splice(idx, 1);
            pendingPings.delete(peerId);
            broadcastLobby();
            notifyLobbyChange();
          }
        }),
      );
    } else {
      unsubs.push(
        actions.lobby.onReceive((data, peerId) => {
          if (destroyed) return;
          if (peerId) remoteHostPeerId = peerId;
          if (!lobby.hostId && peerId) lobby.hostId = peerId;
          applyIncomingLobby(data);
        }),
      );

      unsubs.push(
        actions.start.onReceive((data, peerId) => {
          if (destroyed || !data || typeof data !== 'object') return;
          if (peerId) remoteHostPeerId = peerId;
          if (!lobby.hostId && (data.hostId || peerId)) {
            lobby.hostId = data.hostId || peerId;
          }
          lobby.status = 'racing';
          prevSnap = null;
          nextSnap = null;
          nextSnapArrivalMs = 0;
          jitterMs = 0;

          if (Array.isArray(data.humanSlots)) {
            const mine = data.humanSlots.find((s) => s.peerId === selfId);
            if (mine?.id) localCarId = mine.id;
          }

          notifyLobbyChange();
          emit('raceStart', data);
        }),
      );

      unsubs.push(
        actions.snap.onReceive((packet) => {
          if (destroyed) return;
          const decoded = decodeRaceSnapshot(packet);
          if (!decoded) return;
          if (nextSnap && decoded.seq < nextSnap.seq) return;

          const arrival = nowClock();
          if (nextSnap && nextSnapArrivalMs > 0) {
            const dt = arrival - nextSnapArrivalMs;
            if (dt >= 15 && dt <= 250) {
              const jitterSample = Math.abs(dt - smoothedSnapIntervalMs);
              jitterMs = jitterMs * 0.8 + jitterSample * 0.2;
              smoothedSnapIntervalMs = smoothedSnapIntervalMs * 0.7 + dt * 0.3;
            }
          }
          prevSnap = nextSnap;
          nextSnap = decoded;
          nextSnapArrivalMs = arrival;
          emit('snapshot', decoded);
        }),
      );

      unsubs.push(
        t.onPeerJoin((peerId) => {
          if (destroyed || !peerId || peerId === selfId) return;
          actions.join.send({ ...localProfile }, peerId);
          // Retry once in case the peer's data channel listener attaches a beat late.
          const retry = setTimeout(() => {
            if (destroyed || lobby.network.connectionState !== 'connecting') return;
            actions.join.send({ ...localProfile }, peerId);
          }, 700);
          if (typeof retry?.unref === 'function') retry.unref();
        }),
      );

      unsubs.push(
        t.onPeerLeave((peerId) => {
          if (destroyed || !peerId) return;
          const isHostPeer =
            (remoteHostPeerId && peerId === remoteHostPeerId) ||
            (lobby.hostId && peerId === lobby.hostId);
          if (isHostPeer) {
            const finalizeHostLost = () => {
              hostGraceTimer = null;
              if (destroyed) return;
              lobby.status = 'disconnected';
              lobby.network.connectionState = 'host_lost';
              if (pingTimer) {
                clearInterval(pingTimer);
                pingTimer = null;
              }
              notifyLobbyChange();
              emit('hostDisconnected', { roomCode: normalizedRoomCode, reason: 'host_left' });
            };

            if (hostGraceMs > 0 && lobby.network.mode === 'ws_relay') {
              if (!hostGraceTimer) {
                lobby.network.connectionState = 'reconnecting';
                notifyLobbyChange();
                hostGraceTimer = setTimeout(finalizeHostLost, hostGraceMs);
                if (typeof hostGraceTimer?.unref === 'function') hostGraceTimer.unref();
              }
            } else {
              finalizeHostLost();
            }
          }
        }),
      );

      const initialPeers = t.getPeers();
      if (initialPeers.length > 0) {
        for (let i = 0; i < initialPeers.length; i += 1) {
          actions.join.send({ ...localProfile }, initialPeers[i]);
        }
      }
    }

    // Shared ping/pong heartbeat handlers
    unsubs.push(
      actions.ping.onReceive((data, peerId) => {
        if (destroyed || !peerId) return;
        actions.pong.send({ t: data?.t ?? nowClock() }, peerId);
      }),
    );

    unsubs.push(
      actions.pong.onReceive((data, peerId) => {
        if (destroyed || !peerId) return;
        const sent = pendingPings.get(peerId) ?? data?.t;
        pendingPings.delete(peerId);
        if (!Number.isFinite(sent)) return;
        const rtt = Math.max(0, Math.round(nowClock() - sent));

        if (isHost) {
          const p = lobby.players.find((pl) => pl.peerId === peerId);
          if (p) {
            const changedEnough = Math.abs(p.pingMs - rtt) >= 5 || p.pingMs === 0;
            const prevAvg = lobby.network.avgPingMs;
            p.pingMs = rtt;
            lobby.network.avgPingMs = computeAvgPingMs(lobby.players);
            if (changedEnough || lobby.network.avgPingMs !== prevAvg) {
              broadcastLobby();
              notifyLobbyChange();
            }
          }
        } else {
          const me = lobby.players.find((pl) => pl.peerId === selfId);
          if (me) {
            me.pingMs = rtt;
            lobby.network.avgPingMs = computeAvgPingMs(lobby.players);
            notifyLobbyChange();
          }
        }
      }),
    );

    if (typeof t.onReconnecting === 'function') {
      unsubs.push(
        t.onReconnecting(() => {
          if (destroyed) return;
          lobby.network.connectionState = 'reconnecting';
          notifyLobbyChange();
        }),
      );
    }

    if (typeof t.onReconnect === 'function') {
      unsubs.push(
        t.onReconnect(() => {
          if (destroyed) return;
          if (hostGraceTimer) {
            clearTimeout(hostGraceTimer);
            hostGraceTimer = null;
          }
          lobby.network.connectionState = 'connected';
          if (isHost) {
            broadcastLobby();
          } else {
            const targetHost = remoteHostPeerId || lobby.hostId;
            actions.join.send({ ...localProfile }, targetHost || undefined);
          }
          notifyLobbyChange();
        }),
      );
    }

    if (typeof t.onError === 'function') {
      unsubs.push(
        t.onError((err) => {
          if (destroyed) return;
          const code = err?.code || 'ROOM_ERROR';
          let message = err?.message || 'Multiplayer connection error.';
          if (code === 'peer-connect-failed' && !err?.turnConfigured) {
            message = 'P2P connection blocked by firewall/NAT (common on mobile data). Try the same Wi-Fi or configure a TURN relay.';
          } else if (code === 'relay-failed') {
            message = 'Signaling relays unreachable. Check your internet connection or VPN.';
          } else if (code === 'handshake-failed') {
            message = 'WebRTC handshake failed. Please retry joining the lobby.';
          }
          emit('error', { code, message, cause: err });
        }),
      );
    }

    pingTimer = setInterval(sendPingHeartbeat, PING_INTERVAL_MS);
    if (typeof pingTimer?.unref === 'function') pingTimer.unref();

    if (!isHost && lobby.network.connectionState === 'connecting') {
      connectTimer = setTimeout(() => {
        connectTimer = null;
        if (destroyed || lobby.network.connectionState !== 'connecting') return;
        lobby.network.connectionState = 'timeout';
        notifyLobbyChange();
        emit('error', {
          code: 'CONNECT_TIMEOUT',
          message: `Could not reach host in room ${normalizedRoomCode} after 12s. Verify the room code, ensure the host lobby is open, or try the same Wi-Fi (cross-network NAT may need a TURN relay).`,
        });
      }, 12000);
      if (typeof connectTimer?.unref === 'function') connectTimer.unref();
    }
  }

  let readyPromise;
  try {
    const factory =
      typeof transportFactory === 'function'
        ? transportFactory
        : (code) => createAutoTransport(code, { iceServers, relayUrl });
    const created = factory(normalizedRoomCode);
    if (created && typeof created.then === 'function') {
      readyPromise = created
        .then((t) => {
          attachTransport(t);
          return session;
        })
        .catch((err) => {
          emit('error', { code: 'TRANSPORT_INIT_FAILED', message: err?.message || String(err) });
          throw err;
        });
    } else {
      attachTransport(created);
      readyPromise = Promise.resolve(null);
    }
  } catch (err) {
    emit('error', { code: 'TRANSPORT_INIT_FAILED', message: err?.message || String(err) });
    readyPromise = Promise.reject(err);
  }

  function updateLocalPlayer(partial = {}) {
    if (!partial || typeof partial !== 'object') return cloneLobby(lobby);

    if (partial.name !== undefined) localProfile.name = sanitizeName(partial.name, localProfile.name);
    if (partial.teamId !== undefined) localProfile.teamId = getRosterEntry(partial.teamId, localProfile.driverSlot).teamId;
    if (partial.driverSlot !== undefined) localProfile.driverSlot = sanitizeDriverSlot(partial.driverSlot, localProfile.driverSlot);
    if (partial.compound !== undefined) localProfile.compound = sanitizeCompound(partial.compound, localProfile.compound);
    if (partial.ready !== undefined) localProfile.ready = Boolean(partial.ready);

    if (isHost) {
      upsertHostPlayer(selfId, localProfile, true);
      broadcastLobby();
      notifyLobbyChange();
    } else if (actions && transport) {
      const payload = { ...localProfile };
      const targetHost = remoteHostPeerId || lobby.hostId;
      if (targetHost) {
        actions.upd.send(payload, targetHost);
      } else {
        actions.join.send(payload);
      }
    }
    return cloneLobby(lobby);
  }

  function updateLobbyConfig(partial = {}) {
    if (!isHost) {
      emit('error', {
        code: 'HOST_ONLY',
        message: 'Only the lobby host can change race configuration.',
      });
      return { ...lobby.config };
    }
    if (partial && typeof partial === 'object') {
      if (partial.totalLaps !== undefined) {
        lobby.config.totalLaps = Math.round(clamp(partial.totalLaps, 1, 20));
      }
      if (partial.difficulty !== undefined) {
        lobby.config.difficulty = sanitizeDifficulty(partial.difficulty, lobby.config.difficulty);
      }
      if (partial.fillWithAi !== undefined) {
        lobby.config.fillWithAi = Boolean(partial.fillWithAi);
      }
      if (partial.physicsMode !== undefined) {
        lobby.config.physicsMode = sanitizePhysicsMode(partial.physicsMode, lobby.config.physicsMode);
      }
      if (partial.isPublic !== undefined) {
        lobby.config.isPublic = Boolean(partial.isPublic);
      }
      broadcastLobby();
      notifyLobbyChange();
    }
    return { ...lobby.config };
  }

  function startRace(overrides = {}) {
    if (!isHost) {
      emit('error', {
        code: 'HOST_ONLY',
        message: 'Only the lobby host can start the race.',
      });
      return null;
    }

    resolveAllPlayerSlots();
    const count = lobby.players.length;
    const startGrid = lobby.config.fillWithAi
      ? Math.max(1, 11 - Math.floor((count - 1) / 2))
      : 1;

    const humanSlots = lobby.players.map((p, idx) => {
      const roster = getRosterEntry(p.teamId, p.driverSlot);
      return {
        id: p.carId,
        peerId: p.peerId,
        name: p.name,
        teamId: p.teamId,
        driverSlot: p.driverSlot,
        compound: p.compound,
        gridPosition: Math.min(22, startGrid + idx),
        code: roster.code,
        number: roster.number,
        isHost: p.isHost,
      };
    });

    const seed = Number.isFinite(overrides.seed)
      ? Math.round(overrides.seed)
      : Math.floor(Math.random() * 100000) + 1;

    lobby.status = 'racing';
    remoteInputs.clear();

    const payload = {
      roomCode: normalizedRoomCode,
      hostId: lobby.hostId,
      seed,
      config: { ...lobby.config },
      humanSlots,
    };

    broadcastLobby();
    actions?.start.send(payload);
    notifyLobbyChange();
    emit('raceStart', payload);
    return payload;
  }

  function sendLocalInput(input = {}, edgeActions = null, nowMs = nowClock()) {
    if (isHost || destroyed || !actions) return false;

    lastQueuedClientInput = {
      throttle: q3(clamp(input?.throttle ?? 0, 0, 1)),
      brake: q3(clamp(input?.brake ?? 0, 0, 1)),
      steer: q3(clamp(input?.steer ?? 0, -1, 1)),
      boost: Boolean(input?.boost),
      manualAero: Boolean(input?.manualAero),
    };

    if (edgeActions && typeof edgeActions === 'object') {
      if (edgeActions.pitRequest) pendingClientEdges.pitRequest = true;
      if (edgeActions.pitLimiter) pendingClientEdges.pitLimiter = true;
      if (edgeActions.pitAction) pendingClientEdges.pitAction = true;
      if (typeof edgeActions.nextCompound === 'string' && VALID_COMPOUNDS.has(edgeActions.nextCompound)) {
        pendingClientEdges.nextCompound = edgeActions.nextCompound;
      }
    }

    const urgentEdge = hasEdgeActions(pendingClientEdges);
    if (!urgentEdge && nowMs - lastInputSentMs < INPUT_INTERVAL_MS) {
      return false;
    }

    lastInputSentMs = nowMs;
    inputSeq += 1;
    const edgesToSend = { ...pendingClientEdges };
    pendingClientEdges = createEmptyEdgeFlags();

    const packet = {
      seq: inputSeq,
      carId: localCarId,
      ...lastQueuedClientInput,
      edges: edgesToSend,
    };

    actions.input.send(packet, remoteHostPeerId || lobby.hostId || undefined);
    return true;
  }

  function getRemoteInputsMap() {
    if (!isHost) return {};
    const out = {};
    for (const [carId, entry] of remoteInputs.entries()) {
      out[carId] = {
        throttle: entry.throttle,
        brake: entry.brake,
        steer: entry.steer,
        boost: entry.boost,
        manualAero: entry.manualAero,
        pitRequest: entry.edges.pitRequest,
        pitLimiter: entry.edges.pitLimiter,
        pitAction: entry.edges.pitAction,
        nextCompound: entry.edges.nextCompound,
      };
      // Edge actions are consumed strictly once per simulation tick.
      entry.edges = createEmptyEdgeFlags();
    }
    return out;
  }

  function broadcastRaceSnapshot(raceState, drainedEvents = null, options = {}) {
    if (!isHost || destroyed || !actions || !raceState) return null;
    const force = Boolean(options?.force);
    const nowMs = Number.isFinite(options?.nowMs) ? options.nowMs : nowClock();

    if (!force && nowMs - lastSnapSentMs < SNAPSHOT_INTERVAL_MS) {
      return null;
    }

    lastSnapSentMs = nowMs;
    snapSeq += 1;
    const packet = encodeRaceSnapshot(raceState, snapSeq, nowMs / 1000, drainedEvents);
    actions.snap.send(packet);
    return packet;
  }

  function getInterpolatedSnapshot(nowMs = nowClock()) {
    if (!nextSnap) return null;
    if (!prevSnap) {
      const elapsedSec = nextSnapArrivalMs > 0 ? Math.max(0, (nowMs - nextSnapArrivalMs) / 1000) : 0;
      return elapsedSec > 0 ? extrapolateSnapshot(nextSnap, elapsedSec) : interpolateSnapshots(null, nextSnap, 1);
    }

    const renderDelayMs = clamp(smoothedSnapIntervalMs * 1.15 + jitterMs * 0.5, 45, 160);
    const elapsed = Math.max(0, nowMs - nextSnapArrivalMs);
    if (elapsed <= renderDelayMs) {
      const alpha = clamp(elapsed / renderDelayMs, 0, 1);
      return interpolateSnapshots(prevSnap, nextSnap, alpha);
    }

    const overSec = Math.min(0.22, (elapsed - renderDelayMs) / 1000);
    return extrapolateSnapshot(nextSnap, overSec);
  }

  function applySnapshotToRaceState(raceState, nowMs = nowClock()) {
    if (!raceState?.cars?.length) return null;
    const snap = getInterpolatedSnapshot(nowMs);
    if (!snap) return null;

    raceState.phase = snap.phase;
    raceState.lightsOn = snap.lightsOn;
    raceState.lightsOutFlashTimer = snap.lightsOutFlashTimer;
    raceState.raceTime = snap.raceTime;
    raceState.totalLaps = snap.totalLaps;
    raceState.flagSignal = snap.flagSignal;
    raceState.fastestLap = snap.fastestLap;

    const byId = new Map();
    for (let i = 0; i < snap.cars.length; i += 1) {
      byId.set(snap.cars[i].id, snap.cars[i]);
    }

    for (let i = 0; i < raceState.cars.length; i += 1) {
      const carEntry = raceState.cars[i];
      const sc = byId.get(carEntry.id);
      if (!sc) continue;

      const s = carEntry.state;
      s.prevX = s.renderX ?? s.x;
      s.prevZ = s.renderZ ?? s.z;
      s.prevHeading = s.renderHeading ?? s.heading;
      s.x = sc.x;
      s.z = sc.z;
      s.heading = sc.heading;
      s.renderX = sc.x;
      s.renderZ = sc.z;
      s.renderHeading = sc.heading;
      s.speed = sc.speed;
      s.vx = Math.sin(sc.heading) * sc.speed;
      s.vz = Math.cos(sc.heading) * sc.speed;
      s.steerAngle = sc.steerAngle;
      s.pitch = sc.pitch;
      s.roll = sc.roll;
      s.renderPitch = sc.pitch;
      s.renderRoll = sc.roll;
      s.lap = sc.lap;
      s.progress = sc.progress;
      s.compound = sc.compound;
      s.pitPhase = sc.pitPhase;
      s.pitJackLift = sc.jackLift;
      s.inPit = sc.pitPhase !== 'none';
      s.activeAero = sc.activeAero;
      s.ers = sc.ers;
      s.gear = sc.gear;
      s.rpm = sc.rpm;
      s.wheelRad = sc.wheelRad;
      s.surface = sc.surface;
      if (!s.trackLimits) s.trackLimits = { warnings: 0, penaltySeconds: 0 };
      s.trackLimits.penaltySeconds = sc.penaltySeconds;

      if (carEntry.pitState) {
        carEntry.pitState.phase = sc.pitPhase;
        carEntry.pitState.jackLift = sc.jackLift;
        carEntry.pitState.pitStopsCompleted = sc.pitStopsCompleted;
        carEntry.pitState.pitRequested = sc.pitRequested;
        carEntry.pitState.nextCompound = sc.nextCompound;
        carEntry.pitState.limiterOn = sc.limiterOn;
        carEntry.pitState.activeCornerIndex = sc.activeCornerIndex;
        carEntry.pitState.cornerResults = [...sc.cornerResults];
        carEntry.pitState.cursor = sc.cursor;
        carEntry.pitState.releaseLight = sc.releaseLight;
        carEntry.pitState.stopTimer = sc.stopTimer;
      }

      carEntry.finished = sc.finished;
      carEntry.finishTime = sc.finishTime;
      carEntry.totalProgress = sc.totalProgress;
      carEntry.missedMandatoryPit = sc.missedMandatoryPit;
    }

    raceState.standings = getRaceClassification(raceState);
    return snap;
  }

  function leave() {
    if (destroyed) return;
    destroyed = true;
    if (pingTimer) {
      clearInterval(pingTimer);
      pingTimer = null;
    }
    if (connectTimer) {
      clearTimeout(connectTimer);
      connectTimer = null;
    }
    if (hostGraceTimer) {
      clearTimeout(hostGraceTimer);
      hostGraceTimer = null;
    }
    for (let i = 0; i < unsubs.length; i += 1) {
      try {
        unsubs[i]?.();
      } catch {
        // Ignore listener unsubscribe errors.
      }
    }
    unsubs.length = 0;
    pendingPings.clear();
    remoteInputs.clear();
    lobby.status = 'disconnected';
    lobby.network.connectionState = 'disconnected';
    try {
      transport?.leave?.();
    } catch {
      // Ignore leave errors.
    }
    transport = null;
    actions = null;
  }

  const session = {
    role: isHost ? 'host' : 'client',
    roomCode: normalizedRoomCode,
    ready: readyPromise,
    getSelfId: () => selfId,
    getLobbyState: () => cloneLobby(lobby),
    getLocalCarId: () => localCarId,
    updateLocalPlayer,
    updateLobbyConfig,
    startRace,
    sendLocalInput,
    getRemoteInputsMap,
    broadcastRaceSnapshot,
    getInterpolatedSnapshot,
    applySnapshotToRaceState,
    leave,
    onLobbyChange: (cb) => addEmitterListener(listeners.lobby, cb),
    onRaceStart: (cb) => addEmitterListener(listeners.raceStart, cb),
    onSnapshot: (cb) => addEmitterListener(listeners.snapshot, cb),
    onHostDisconnected: (cb) => addEmitterListener(listeners.hostDisconnected, cb),
    onError: (cb) => addEmitterListener(listeners.error, cb),
  };

  return session;
}
