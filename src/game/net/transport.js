import { SITE_CONFIG } from '../config/siteConfig.js';

const ACTION_NAME_RE = /^[\x21-\x7e]{1,12}$/;
const ICE_URL_RE = /^(turns?|stuns?):/i;
const TURN_URL_RE = /^turns?:/i;

export const DEFAULT_STUN_SERVERS = Object.freeze([
  Object.freeze({
    urls: Object.freeze(['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302']),
  }),
]);

// Deterministic, live-verified Nostr signaling relays so every host & client
// joins the EXACT same relay pool instead of Trystero's random 5-of-30 selection.
export const DEFAULT_NOSTR_RELAYS = Object.freeze([
  'wss://nos.lol',
  'wss://relay.snort.social',
  'wss://relay.primal.net',
  'wss://nostr.overmind.lol',
  'wss://nostr.hifish.org',
  'wss://relay.nostrhub.fr',
]);

function hasTurnRelayUrl(iceServers) {
  if (!Array.isArray(iceServers)) return false;
  for (let i = 0; i < iceServers.length; i += 1) {
    const entry = iceServers[i];
    if (!entry) continue;
    const urls = Array.isArray(entry.urls) ? entry.urls : [entry.urls];
    for (let j = 0; j < urls.length; j += 1) {
      if (typeof urls[j] === 'string' && TURN_URL_RE.test(urls[j].trim())) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Builds a fresh RTC ICE server list with default STUN servers plus optional valid TURN entries.
 */
export function buildRtcIceServers(turnIceServers = SITE_CONFIG.multiplayer.turnIceServers) {
  const result = [{ urls: [...DEFAULT_STUN_SERVERS[0].urls] }];
  if (!Array.isArray(turnIceServers)) return result;

  for (let i = 0; i < turnIceServers.length; i += 1) {
    const entry = turnIceServers[i];
    if (!entry || typeof entry !== 'object') continue;

    const rawUrls = Array.isArray(entry.urls)
      ? entry.urls
      : (typeof entry.urls === 'string' ? [entry.urls] : []);
    const validUrls = rawUrls
      .filter((u) => typeof u === 'string' && ICE_URL_RE.test(u.trim()))
      .map((u) => u.trim());
    if (validUrls.length === 0) continue;

    const cloned = { ...entry, urls: validUrls };
    result.push(cloned);
  }

  return result;
}

function assertValidActionName(name) {
  if (typeof name !== 'string' || !ACTION_NAME_RE.test(name)) {
    throw new Error(
      `Invalid transport action name "${String(name)}". Trystero requires 1-12 ASCII chars without spaces.`,
    );
  }
}

function clonePayload(data) {
  if (data === undefined || data === null) return data;
  try {
    return JSON.parse(JSON.stringify(data));
  } catch {
    return data;
  }
}

function makeFallbackPeerId() {
  const rand = Math.random().toString(36).slice(2, 10);
  return `peer-${Date.now().toString(36)}-${rand}`;
}

function addListener(set, cb) {
  if (typeof cb !== 'function') return () => {};
  set.add(cb);
  return () => set.delete(cb);
}

/**
 * Creates a deterministic in-memory hub for multi-peer Node unit tests.
 */
export function createLoopbackHub() {
  const peers = new Map();

  return {
    _peers: peers,
    getPeerIds() {
      return Array.from(peers.keys());
    },
    _register(peerId, node) {
      if (peers.has(peerId)) {
        throw new Error(`Loopback peer "${peerId}" is already connected.`);
      }
      const existing = Array.from(peers.values());
      peers.set(peerId, node);
      for (let i = 0; i < existing.length; i += 1) {
        existing[i]._emitJoin(peerId);
      }
    },
    _unregister(peerId) {
      if (!peers.has(peerId)) return;
      peers.delete(peerId);
      for (const other of peers.values()) {
        other._emitLeave(peerId);
      }
    },
    _deliver(senderId, actionName, data, targetPeerId) {
      const payload = clonePayload(data);
      if (targetPeerId !== undefined && targetPeerId !== null) {
        const target = peers.get(targetPeerId);
        if (target) target._emitAction(actionName, payload, senderId);
        return;
      }
      for (const [id, peer] of peers.entries()) {
        if (id === senderId) continue;
        peer._emitAction(actionName, clonePayload(payload), senderId);
      }
    },
  };
}

/**
 * Creates a Node-safe in-memory transport peer attached to a loopback hub.
 */
export function createLoopbackTransport(hub, peerId = makeFallbackPeerId()) {
  if (!hub || typeof hub._register !== 'function') {
    throw new Error('createLoopbackTransport requires a hub from createLoopbackHub().');
  }

  const selfId = String(peerId);
  const joinListeners = new Set();
  const leaveListeners = new Set();
  const actionListeners = new Map();
  const actionsCache = new Map();
  const knownPeers = new Set();
  let left = false;

  const node = {
    _emitJoin(remoteId) {
      if (left || remoteId === selfId || knownPeers.has(remoteId)) return;
      knownPeers.add(remoteId);
      for (const cb of Array.from(joinListeners)) {
        cb(remoteId);
      }
    },
    _emitLeave(remoteId) {
      if (left || !knownPeers.delete(remoteId)) return;
      for (const cb of Array.from(leaveListeners)) {
        cb(remoteId);
      }
    },
    _emitAction(actionName, data, senderId) {
      if (left) return;
      const listeners = actionListeners.get(actionName);
      if (!listeners) return;
      for (const cb of Array.from(listeners)) {
        cb(data, senderId);
      }
    },
  };

  for (const existingId of hub.getPeerIds()) {
    if (existingId !== selfId) knownPeers.add(existingId);
  }
  hub._register(selfId, node);

  return {
    selfId,
    getPeers() {
      if (left) return [];
      return Array.from(knownPeers);
    },
    getConnectionInfo() {
      return {
        mode: 'loopback',
        iceServerCount: 0,
        hasTurnRelay: false,
        peerCount: knownPeers.size,
      };
    },
    onPeerJoin(cb) {
      const unsub = addListener(joinListeners, cb);
      if (!left && typeof cb === 'function') {
        for (const existingId of Array.from(knownPeers)) {
          cb(existingId);
        }
      }
      return unsub;
    },
    onPeerLeave(cb) {
      return addListener(leaveListeners, cb);
    },
    onError() {
      return () => {};
    },
    makeAction(name) {
      assertValidActionName(name);
      if (actionsCache.has(name)) return actionsCache.get(name);

      if (!actionListeners.has(name)) {
        actionListeners.set(name, new Set());
      }
      const listeners = actionListeners.get(name);

      const send = (data, targetPeerId) => {
        if (left) return Promise.resolve();
        hub._deliver(selfId, name, data, targetPeerId);
        return Promise.resolve();
      };

      const onReceive = (cb) => addListener(listeners, cb);

      const pair = [send, onReceive];
      actionsCache.set(name, pair);
      return pair;
    },
    leave() {
      if (left) return;
      left = true;
      joinListeners.clear();
      leaveListeners.clear();
      actionListeners.clear();
      actionsCache.clear();
      knownPeers.clear();
      hub._unregister(selfId);
    },
  };
}

/**
 * Dynamically imports Trystero WebRTC room transport so Node tests stay safe without WebRTC globals.
 */
export async function createTrysteroTransport(
  roomCode,
  { appId = 'boxbox-silverstone-gp-v1', relayUrls, iceServers } = {},
) {
  const trystero = await import('trystero');
  const joinRoom = trystero.joinRoom || trystero.default?.joinRoom;
  if (typeof joinRoom !== 'function') {
    throw new Error('Failed to load joinRoom from trystero.');
  }

  const resolvedIceServers = buildRtcIceServers(iceServers);
  const hasTurnRelay = hasTurnRelayUrl(resolvedIceServers);
  const resolvedRelays = Array.isArray(relayUrls) && relayUrls.length > 0
    ? relayUrls
    : [...DEFAULT_NOSTR_RELAYS];
  const roomConfig = {
    appId,
    rtcConfig: { iceServers: resolvedIceServers },
    relayConfig: {
      urls: resolvedRelays,
      redundancy: Math.min(5, resolvedRelays.length),
    },
  };

  const room = joinRoom(roomConfig, String(roomCode));
  let selfId =
    (typeof trystero.selfId === 'string' && trystero.selfId) ||
    (typeof trystero.default?.selfId === 'string' && trystero.default.selfId) ||
    makeFallbackPeerId();

  // Trystero v0.27+ resolves the real peerId asynchronously via room.getSelf() —
  // await it (with a short safety timeout) so selfId matches remote host/client peer maps.
  if (typeof room.getSelf === 'function') {
    try {
      const info = await Promise.race([
        room.getSelf(),
        new Promise((resolve) => {
          const t = setTimeout(() => resolve(null), 3000);
          if (typeof t?.unref === 'function') t.unref();
        }),
      ]);
      if (info && typeof info.peerId === 'string' && info.peerId) {
        selfId = info.peerId;
      }
    } catch {
      // Keep fallback selfId if identity resolution fails offline.
    }
  }

  const knownPeers = new Set();
  const joinListeners = new Set();
  const leaveListeners = new Set();
  const errorListeners = new Set();
  const actionsCache = new Map();
  let left = false;

  const extractPeerId = (ctx) => (typeof ctx === 'string' ? ctx : ctx?.peerId);

  room.onError?.((err) => {
    if (left) return;
    for (const cb of Array.from(errorListeners)) {
      cb(err);
    }
  });

  if (typeof room.getPeers === 'function') {
    try {
      const initial = room.getPeers();
      const ids = Array.isArray(initial) ? initial : Object.keys(initial || {});
      for (let i = 0; i < ids.length; i += 1) {
        if (ids[i] && ids[i] !== selfId) knownPeers.add(ids[i]);
      }
    } catch {
      // Ignore if Trystero peer map is unavailable before connect.
    }
  }

  room.onPeerJoin?.((ctx) => {
    const peerId = extractPeerId(ctx);
    if (left || !peerId || peerId === selfId || knownPeers.has(peerId)) return;
    knownPeers.add(peerId);
    for (const cb of Array.from(joinListeners)) {
      cb(peerId);
    }
  }, { replay: true });

  room.onPeerLeave?.((ctx) => {
    const peerId = extractPeerId(ctx);
    if (left || !peerId || !knownPeers.delete(peerId)) return;
    for (const cb of Array.from(leaveListeners)) {
      cb(peerId);
    }
  });

  return {
    get selfId() {
      return selfId;
    },
    getPeers() {
      if (left) return [];
      return Array.from(knownPeers);
    },
    getConnectionInfo() {
      return {
        mode: hasTurnRelay ? 'turn_ready' : 'p2p',
        iceServerCount: resolvedIceServers.length,
        hasTurnRelay,
        peerCount: knownPeers.size,
      };
    },
    onPeerJoin(cb) {
      const unsub = addListener(joinListeners, cb);
      if (!left && typeof cb === 'function') {
        for (const existingId of Array.from(knownPeers)) {
          cb(existingId);
        }
      }
      return unsub;
    },
    onPeerLeave(cb) {
      return addListener(leaveListeners, cb);
    },
    onError(cb) {
      return addListener(errorListeners, cb);
    },
    makeAction(name) {
      assertValidActionName(name);
      if (actionsCache.has(name)) return actionsCache.get(name);
      const raw = room.makeAction(name);
      let send;
      let onReceive;

      if (Array.isArray(raw)) {
        // Legacy Trystero tuple API: [send(data, targetPeerId), onReceive((data, peerId) => ...)]
        const [rawSend, rawReceive] = raw;
        send = (data, targetPeerId) => {
          if (left) return Promise.resolve();
          return Promise.resolve(rawSend(data, targetPeerId)).catch(() => {});
        };
        onReceive = (cb) => {
          if (typeof cb !== 'function') return () => {};
          const unsub = rawReceive((data, ctx) => cb(data, extractPeerId(ctx)));
          return typeof unsub === 'function' ? unsub : () => {};
        };
      } else if (raw && typeof raw.send === 'function' && typeof raw.onMessage === 'function') {
        // Trystero v0.27+ MessageAction object API: { send(data, { target }), onMessage((data, ctx) => ...) }
        send = (data, targetPeerId) => {
          if (left) return Promise.resolve();
          const options = targetPeerId !== undefined && targetPeerId !== null
            ? { target: targetPeerId }
            : undefined;
          return Promise.resolve(raw.send(data, options)).catch(() => {});
        };
        onReceive = (cb) => {
          if (typeof cb !== 'function') return () => {};
          const unsub = raw.onMessage((data, ctx) => cb(data, extractPeerId(ctx)));
          return typeof unsub === 'function' ? unsub : () => {};
        };
      } else {
        throw new Error(`Unsupported Trystero makeAction("${name}") return shape.`);
      }

      const pair = [send, onReceive];
      actionsCache.set(name, pair);
      return pair;
    },
    leave() {
      if (left) return;
      left = true;
      joinListeners.clear();
      leaveListeners.clear();
      errorListeners.clear();
      actionsCache.clear();
      knownPeers.clear();
      try {
        const res = room.leave?.();
        if (res && typeof res.catch === 'function') res.catch(() => {});
      } catch {
        // Ignore teardown errors on already-closed rooms.
      }
    },
  };
}
