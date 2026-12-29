import test from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { createWebSocketRelayTransport } from '../src/game/net/transport.js';
import { createMultiplayerSession } from '../src/game/net/multiplayerSession.js';
import { encodeRaceSnapshot, decodeRaceSnapshot } from '../src/game/net/snapshotCodec.js';

test('Step 21 — createWebSocketRelayTransport sends keep-alive ping & auto-reconnects preserving peerId', async () => {
  const createdUrls = [];
  const sentFrames = [];
  const sockets = [];

  class FakeWS {
    constructor(url) {
      this.url = url;
      this.readyState = 1;
      this.listeners = { message: [], error: [], close: [] };
      createdUrls.push(url);
      sockets.push(this);

      const u = new URL(url);
      const requested = u.searchParams.get('peerId') || 'peer-abc1';
      queueMicrotask(() => {
        this._emit('message', { data: JSON.stringify({ type: 'welcome', peerId: requested, peers: ['host-9999'] }) });
      });
    }
    addEventListener(type, fn) {
      this.listeners[type]?.push(fn);
    }
    send(data) {
      sentFrames.push(data);
    }
    close() {
      this.readyState = 3;
    }
    _emit(type, payload) {
      for (const fn of this.listeners[type] || []) fn(payload);
    }
  }

  const t = await createWebSocketRelayTransport('BOX-21AA', {
    relayUrl: 'wss://relay.example.com',
    WebSocketImpl: FakeWS,
    keepAliveMs: 40,
    reconnectDelaysMs: [50, 100],
  });

  assert.equal(t.selfId, 'peer-abc1');
  let reconnectingEvents = 0;
  let reconnectEvents = 0;
  t.onReconnecting(() => { reconnectingEvents += 1; });
  t.onReconnect(() => { reconnectEvents += 1; });

  await delay(65);
  assert.ok(sentFrames.includes('ping'), 'expected keep-alive ping frame');

  // Simulate sudden Wi-Fi drop on socket 0
  sockets[0]._emit('close', {});
  assert.equal(reconnectingEvents, 1);

  await delay(100);
  assert.equal(reconnectEvents, 1, 'should auto-reconnect cleanly');
  assert.equal(t.selfId, 'peer-abc1', 'selfId must be preserved across reconnect');
  assert.ok(createdUrls[1].includes('peerId=peer-abc1'), `reconnect URL should pass peerId, got ${createdUrls[1]}`);

  t.leave();
});

test('Step 21 — Client survives brief host blip during grace window without getting kicked', async () => {
  const joinCbs = [];
  const leaveCbs = [];
  const actionCbs = new Map();

  const mockTransport = {
    selfId: 'phone-1',
    getPeers: () => ['host-1'],
    getConnectionInfo: () => ({ mode: 'ws_relay', hasTurnRelay: true, iceServerCount: 0, peerCount: 1 }),
    onPeerJoin: (cb) => { joinCbs.push(cb); return () => {}; },
    onPeerLeave: (cb) => { leaveCbs.push(cb); return () => {}; },
    onError: () => () => {},
    makeAction: (name) => {
      if (!actionCbs.has(name)) actionCbs.set(name, []);
      return [
        () => Promise.resolve(),
        (cb) => { actionCbs.get(name).push(cb); return () => {}; },
      ];
    },
    leave: () => {},
  };

  let kicked = 0;
  const session = createMultiplayerSession({
    role: 'client',
    roomCode: 'BOX-GRAC',
    transportFactory: () => mockTransport,
    hostGraceMs: 120,
  });
  session.onHostDisconnected(() => { kicked += 1; });
  await session.ready;

  // Host sends initial lobby packet
  for (const cb of actionCbs.get('lobby') || []) {
    cb({
      roomCode: 'BOX-GRAC',
      hostId: 'host-1',
      status: 'lobby',
      config: { totalLaps: 5, difficulty: 'chaos', fillWithAi: true },
      players: [
        { peerId: 'host-1', name: 'Host', teamId: 'ferrari', driverSlot: 1, compound: 'soft', ready: true, isHost: true },
        { peerId: 'phone-1', name: 'Phone', teamId: 'mclaren', driverSlot: 1, compound: 'soft', ready: false, isHost: false },
      ],
    }, 'host-1');
  }
  assert.equal(session.getLobbyState().config.difficulty, 'chaos', 'chaos difficulty must be preserved');
  assert.equal(session.getLobbyState().network.connectionState, 'connected');

  // Host blips for 40ms -> enters reconnecting, NOT kicked!
  for (const cb of leaveCbs) cb('host-1');
  assert.equal(session.getLobbyState().network.connectionState, 'reconnecting');
  assert.equal(kicked, 0);

  await delay(40);
  // Host returns within grace window -> lobby packet cancels kick!
  for (const cb of actionCbs.get('lobby') || []) {
    cb({
      roomCode: 'BOX-GRAC',
      hostId: 'host-1',
      status: 'lobby',
      config: { totalLaps: 5, difficulty: 'chaos', fillWithAi: true },
      players: [
        { peerId: 'host-1', name: 'Host', teamId: 'ferrari', driverSlot: 1, compound: 'soft', ready: true, isHost: true },
        { peerId: 'phone-1', name: 'Phone', teamId: 'mclaren', driverSlot: 1, compound: 'soft', ready: false, isHost: false },
      ],
    }, 'host-1');
  }
  await delay(140);
  assert.equal(kicked, 0, 'host returning within grace window must cancel kick');
  assert.equal(session.getLobbyState().network.connectionState, 'connected');

  // Now host truly leaves and stays gone past 120ms -> kicked cleanly
  for (const cb of leaveCbs) cb('host-1');
  await delay(170);
  assert.equal(kicked, 1, 'host staying gone past grace window must trigger hostDisconnected');
  session.leave();
});

test('Step 21 — Compact snapshot omits unused pit minigame fields for non-pitting cars and decodes cleanly', () => {
  const fakeRace = {
    phase: 'racing',
    lightsOn: 0,
    lightsOutFlashTimer: 0,
    raceTime: 12.5,
    totalLaps: 5,
    flagSignal: 'GREEN',
    cars: [
      { id: 'c1', state: { x: 10, z: 20, heading: 0.5, speed: 60 }, pitState: { phase: 'none' } },
      { id: 'c2', state: { x: 15, z: 25, heading: 0.5, speed: 0 }, pitState: { phase: 'servicing', activeCornerIndex: 2, cornerResults: ['perfect', 'good', 'pending', 'pending'], cursor: 0.45, releaseLight: 'red', stopTimer: 1.4 } },
    ],
  };

  const encoded = encodeRaceSnapshot(fakeRace, 1, 12.5);
  assert.equal(encoded.cars[0].cornerResults, undefined, 'non-pitting car omits cornerResults');
  assert.deepEqual(encoded.cars[1].cornerResults, ['perfect', 'good', 'pending', 'pending']);

  const decoded = decodeRaceSnapshot(encoded);
  assert.equal(decoded.cars.length, 2);
  assert.deepEqual(decoded.cars[0].cornerResults, ['pending', 'pending', 'pending', 'pending']);
  assert.equal(decoded.cars[1].activeCornerIndex, 2);
});
