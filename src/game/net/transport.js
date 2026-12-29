import { SITE_CONFIG, sanitizeRelayUrl } from '../config/siteConfig.js';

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

/**
 * Connects to a Cloudflare Worker + Durable Object WebSocket room relay with
 * edge keep-alive pings and automatic self-healing reconnects (preserving peerId).
 */
export async function createWebSocketRelayTransport(
  roomCode,
  {
    relayUrl,
    WebSocketImpl,
    keepAliveMs = 10000,
    reconnectDelaysMs = [500, 1000, 2000, 3000, 4000, 5000],
  } = {},
) {
  const resolvedRelayUrl = sanitizeRelayUrl(relayUrl ?? SITE_CONFIG.multiplayer.relayUrl);
  if (!resolvedRelayUrl) {
    throw new Error('createWebSocketRelayTransport requires a valid wss://, ws://, or https:// relayUrl.');
  }

  const WS = WebSocketImpl || globalThis.WebSocket;
  if (typeof WS !== 'function') {
    throw new Error('WebSocket implementation is unavailable in this environment.');
  }

  const normalizedRoom = String(roomCode || '').trim().toUpperCase();
  const baseWsUrl = `${resolvedRelayUrl}/room/${encodeURIComponent(normalizedRoom)}`;

  const joinListeners = new Set();
  const leaveListeners = new Set();
  const errorListeners = new Set();
  const reconnectingListeners = new Set();
  const reconnectListeners = new Set();
  const actionListeners = new Map();
  const actionsCache = new Map();
  const knownPeers = new Set();
  let selfId = '';
  let left = false;
  let socket = null;
  let keepAliveTimer = null;
  let reconnectTimer = null;
  let reconnectAttempt = 0;

  const emitError = (err) => {
    if (left) return;
    for (const cb of Array.from(errorListeners)) {
      cb(err);
    }
  };

  const stopKeepAlive = () => {
    if (keepAliveTimer) {
      clearInterval(keepAliveTimer);
      keepAliveTimer = null;
    }
  };

  const startKeepAlive = () => {
    stopKeepAlive();
    if (!keepAliveMs || keepAliveMs <= 0) return;
    keepAliveTimer = setInterval(() => {
      if (left || !socket) return;
      if (socket.readyState !== undefined && socket.readyState !== 1) return;
      try {
        socket.send('ping');
      } catch {
        // Ignore transient send errors; close handler will trigger reconnect.
      }
    }, keepAliveMs);
    if (typeof keepAliveTimer?.unref === 'function') keepAliveTimer.unref();
  };

  const openSocket = (isReconnect = false) =>
    new Promise((resolve, reject) => {
      const wsUrl = selfId
        ? `${baseWsUrl}?peerId=${encodeURIComponent(selfId)}`
        : baseWsUrl;
      const ws = new WS(wsUrl);
      socket = ws;

      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        try {
          ws.close?.();
        } catch {
          // Ignore close errors during timeout cleanup.
        }
        reject(new Error(`Timed out connecting to relay ${resolvedRelayUrl}`));
      }, 10000);
      if (typeof timer?.unref === 'function') timer.unref();

      const finishResolve = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        reconnectAttempt = 0;
        startKeepAlive();
        resolve();
      };

      const finishReject = (err) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        reject(err);
      };

      const scheduleReconnect = () => {
        if (left || ws !== socket) return;
        stopKeepAlive();
        const delays = Array.isArray(reconnectDelaysMs) ? reconnectDelaysMs : [];
        if (reconnectAttempt >= delays.length) {
          emitError({
            code: 'relay-closed',
            message: 'Connection to multiplayer relay lost. Please rejoin the room.',
          });
          return;
        }
        const delayMs = Math.max(50, Number(delays[reconnectAttempt]) || 1000);
        reconnectAttempt += 1;
        for (const cb of Array.from(reconnectingListeners)) {
          cb({ attempt: reconnectAttempt, maxAttempts: delays.length });
        }
        if (reconnectTimer) clearTimeout(reconnectTimer);
        reconnectTimer = setTimeout(() => {
          reconnectTimer = null;
          if (left) return;
          openSocket(true)
            .then(() => {
              if (left) return;
              for (const cb of Array.from(reconnectListeners)) {
                cb({ selfId, peers: Array.from(knownPeers) });
              }
            })
            .catch(() => {
              if (!left) scheduleReconnect();
            });
        }, delayMs);
        if (typeof reconnectTimer?.unref === 'function') reconnectTimer.unref();
      };

      const handleMessage = (event) => {
        if (left || ws !== socket) return;
        const raw = event?.data ?? event;
        if (typeof raw !== 'string') return;
        if (raw === 'pong') return;
        let msg;
        try {
          msg = JSON.parse(raw);
        } catch {
          return;
        }
        if (!msg || typeof msg !== 'object') return;

        if (msg.type === 'welcome') {
          if (typeof msg.peerId === 'string' && msg.peerId) {
            selfId = msg.peerId;
          }
          if (isReconnect) {
            knownPeers.clear();
          }
          if (Array.isArray(msg.peers)) {
            for (let i = 0; i < msg.peers.length; i += 1) {
              const id = msg.peers[i];
              if (typeof id === 'string' && id && id !== selfId) {
                knownPeers.add(id);
              }
            }
          }
          finishResolve();
          return;
        }

        if (msg.type === 'peer_join') {
          const peerId = typeof msg.peerId === 'string' ? msg.peerId : '';
          if (!peerId || peerId === selfId) return;
          const isNew = !knownPeers.has(peerId);
          knownPeers.add(peerId);
          if (isNew) {
            for (const cb of Array.from(joinListeners)) {
              cb(peerId);
            }
          }
          return;
        }

        if (msg.type === 'peer_leave') {
          const peerId = typeof msg.peerId === 'string' ? msg.peerId : '';
          if (!peerId || !knownPeers.delete(peerId)) return;
          for (const cb of Array.from(leaveListeners)) {
            cb(peerId);
          }
          return;
        }

        if (msg.type === 'action' && typeof msg.name === 'string') {
          const listeners = actionListeners.get(msg.name);
          if (!listeners) return;
          for (const cb of Array.from(listeners)) {
            cb(msg.data, msg.from);
          }
        }
      };

      const handleError = (err) => {
        if (left || ws !== socket) return;
        if (!settled) {
          finishReject(new Error(err?.message || 'WebSocket relay connection error.'));
        }
      };

      const handleClose = () => {
        if (left || ws !== socket) return;
        if (!settled) {
          finishReject(new Error('WebSocket relay closed before welcome handshake.'));
        } else {
          scheduleReconnect();
        }
      };

      if (typeof ws.addEventListener === 'function') {
        ws.addEventListener('message', handleMessage);
        ws.addEventListener('error', handleError);
        ws.addEventListener('close', handleClose);
      } else {
        ws.onmessage = handleMessage;
        ws.onerror = handleError;
        ws.onclose = handleClose;
      }
    });

  await openSocket(false);

  if (!selfId) selfId = makeFallbackPeerId();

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
        mode: 'ws_relay',
        hasTurnRelay: true,
        iceServerCount: 0,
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
    onReconnecting(cb) {
      return addListener(reconnectingListeners, cb);
    },
    onReconnect(cb) {
      return addListener(reconnectListeners, cb);
    },
    makeAction(name) {
      assertValidActionName(name);
      if (actionsCache.has(name)) return actionsCache.get(name);

      if (!actionListeners.has(name)) {
        actionListeners.set(name, new Set());
      }
      const listeners = actionListeners.get(name);

      const send = (data, targetPeerId) => {
        if (left || !socket) return Promise.resolve();
        if (socket.readyState !== undefined && socket.readyState !== 1) {
          return Promise.resolve();
        }
        try {
          const envelope = { type: 'action', name, data };
          if (targetPeerId !== undefined && targetPeerId !== null) {
            envelope.target = targetPeerId;
          }
          socket.send(JSON.stringify(envelope));
        } catch {
          // Ignore send failures on closing sockets.
        }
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
      stopKeepAlive();
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      joinListeners.clear();
      leaveListeners.clear();
      errorListeners.clear();
      reconnectingListeners.clear();
      reconnectListeners.clear();
      actionListeners.clear();
      actionsCache.clear();
      knownPeers.clear();
      try {
        socket?.close?.(1000, 'leave');
      } catch {
        // Ignore close errors on already-closed sockets.
      }
      socket = null;
    },
  };
}

/**
 * Selects the WebSocket edge relay transport when configured, falling back to Trystero P2P WebRTC.
 */
export async function createAutoTransport(roomCode, options = {}) {
  const configuredRelay = sanitizeRelayUrl(options?.relayUrl ?? SITE_CONFIG.multiplayer.relayUrl);
  if (configuredRelay) {
    return createWebSocketRelayTransport(roomCode, { ...options, relayUrl: configuredRelay });
  }
  return createTrysteroTransport(roomCode, options);
}
