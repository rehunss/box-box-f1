import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_STUN_SERVERS,
  buildRtcIceServers,
  createLoopbackHub,
  createLoopbackTransport,
} from '../src/game/net/transport.js';
import { createMultiplayerSession } from '../src/game/net/multiplayerSession.js';
import { createRaceState } from '../src/game/sim/raceControl.js';

test('Step 14.1 — buildRtcIceServers returns default STUN servers and merges custom TURN without mutating inputs', () => {
  const defaults = buildRtcIceServers([]);
  assert.equal(defaults.length, 1);
  assert.deepEqual(defaults[0].urls, [
    'stun:stun.cloudflare.com:3478',
    'stun:stun.l.google.com:19302',
  ]);
  assert.ok(Array.isArray(DEFAULT_STUN_SERVERS));
  assert.equal(Object.isFrozen(DEFAULT_STUN_SERVERS), true);

  const customTurn = [
    {
      urls: ['turn:relay.example.com:3478', 'turns:relay.example.com:5349'],
      username: 'boxbox',
      credential: 'secret',
    },
    {
      urls: ['http://invalid.example.com'],
    },
    null,
  ];
  const snapshotBefore = JSON.stringify(customTurn);
  const merged = buildRtcIceServers(customTurn);

  assert.equal(merged.length, 2);
  assert.deepEqual(merged[1].urls, [
    'turn:relay.example.com:3478',
    'turns:relay.example.com:5349',
  ]);
  assert.equal(merged[1].username, 'boxbox');
  assert.equal(merged[1].credential, 'secret');

  // Mutating returned objects must not affect inputs or defaults.
  merged[0].urls.push('stun:mutated.example.com:3478');
  merged[1].urls.push('turn:mutated.example.com:3478');
  assert.equal(JSON.stringify(customTurn), snapshotBefore);
  assert.equal(DEFAULT_STUN_SERVERS[0].urls.length, 2);
});

test('Step 14.2 — createLoopbackTransport getConnectionInfo reports loopback defaults and tracks peers', () => {
  const hub = createLoopbackHub();
  const hostT = createLoopbackTransport(hub, 'host-info');
  assert.deepEqual(hostT.getConnectionInfo(), {
    mode: 'loopback',
    iceServerCount: 0,
    hasTurnRelay: false,
    peerCount: 0,
  });

  const client1 = createLoopbackTransport(hub, 'client-info-1');
  const client2 = createLoopbackTransport(hub, 'client-info-2');
  assert.equal(hostT.getConnectionInfo().peerCount, 2);
  assert.equal(client1.getConnectionInfo().peerCount, 2);

  client2.leave();
  assert.equal(hostT.getConnectionInfo().peerCount, 1);
  assert.deepEqual(client2.getConnectionInfo(), {
    mode: 'loopback',
    iceServerCount: 0,
    hasTurnRelay: false,
    peerCount: 0,
  });

  client1.leave();
  hostT.leave();
});

test('Step 14.3 — Multi-lobby isolation keeps BOX-AAAA and BOX-BBBB players and snapshots independent', () => {
  const hubA = createLoopbackHub();
  const hubB = createLoopbackHub();

  const hostA = createMultiplayerSession({
    role: 'host',
    roomCode: 'BOX-AAAA',
    playerName: 'HostA',
    teamId: 'ferrari',
    driverSlot: 1,
    transportFactory: () => createLoopbackTransport(hubA, 'host-a'),
  });
  const clientA = createMultiplayerSession({
    role: 'client',
    roomCode: 'BOX-AAAA',
    playerName: 'ClientA',
    teamId: 'mclaren',
    driverSlot: 1,
    transportFactory: () => createLoopbackTransport(hubA, 'client-a'),
  });

  const hostB = createMultiplayerSession({
    role: 'host',
    roomCode: 'BOX-BBBB',
    playerName: 'HostB',
    teamId: 'redbull',
    driverSlot: 1,
    transportFactory: () => createLoopbackTransport(hubB, 'host-b'),
  });
  const clientB = createMultiplayerSession({
    role: 'client',
    roomCode: 'BOX-BBBB',
    playerName: 'ClientB',
    teamId: 'mercedes',
    driverSlot: 1,
    transportFactory: () => createLoopbackTransport(hubB, 'client-b'),
  });

  assert.deepEqual(
    hostA.getLobbyState().players.map((p) => p.name),
    ['HostA', 'ClientA'],
  );
  assert.deepEqual(
    hostB.getLobbyState().players.map((p) => p.name),
    ['HostB', 'ClientB'],
  );

  const snapsA = [];
  const snapsB = [];
  clientA.onSnapshot((s) => snapsA.push(s));
  clientB.onSnapshot((s) => snapsB.push(s));

  const raceA = createRaceState({ totalLaps: 3 });
  const raceB = createRaceState({ totalLaps: 7 });
  hostA.broadcastRaceSnapshot(raceA, [{ type: 'roomA' }], { force: true, nowMs: 1000 });
  hostB.broadcastRaceSnapshot(raceB, [{ type: 'roomB' }], { force: true, nowMs: 1000 });

  assert.equal(snapsA.length, 1);
  assert.equal(snapsB.length, 1);
  assert.equal(snapsA[0].totalLaps, 3);
  assert.equal(snapsB[0].totalLaps, 7);
  assert.equal(snapsA[0].events[0].type, 'roomA');
  assert.equal(snapsB[0].events[0].type, 'roomB');

  clientA.leave();
  clientB.leave();
  hostA.leave();
  hostB.leave();
});

test('Step 14.4 — Client lobby.network.connectionState transitions connecting -> connected -> host_lost', () => {
  const hub = createLoopbackHub();
  const states = [];
  let disconnectInfo = null;

  const client = createMultiplayerSession({
    role: 'client',
    roomCode: 'BOX-DISC',
    playerName: 'Client',
    transportFactory: () => createLoopbackTransport(hub, 'client-disc'),
  });
  assert.equal(client.getLobbyState().network.connectionState, 'connecting');
  assert.equal(client.getLobbyState().network.mode, 'loopback');

  client.onLobbyChange((lobby) => states.push(lobby.network.connectionState));
  client.onHostDisconnected((info) => { disconnectInfo = info; });

  const host = createMultiplayerSession({
    role: 'host',
    roomCode: 'BOX-DISC',
    playerName: 'Host',
    transportFactory: () => createLoopbackTransport(hub, 'host-disc'),
  });
  assert.equal(client.getLobbyState().network.connectionState, 'connected');
  assert.ok(states.includes('connected'));

  host.leave();
  assert.equal(client.getLobbyState().network.connectionState, 'host_lost');
  assert.equal(disconnectInfo?.roomCode, 'BOX-DISC');
  assert.equal(disconnectInfo?.reason, 'host_left');

  client.leave();
  assert.equal(client.getLobbyState().network.connectionState, 'disconnected');
});

test('Step 14.5 — Ping/RTT telemetry populates player pingMs and lobby.network.avgPingMs', () => {
  const hub = createLoopbackHub();
  const hostT = createLoopbackTransport(hub, 'host-rtt');
  const client1T = createLoopbackTransport(hub, 'client-rtt-1');
  const client2T = createLoopbackTransport(hub, 'client-rtt-2');

  const host = createMultiplayerSession({
    role: 'host',
    roomCode: 'BOX-PING',
    playerName: 'Host',
    transportFactory: () => hostT,
  });
  const client1 = createMultiplayerSession({
    role: 'client',
    roomCode: 'BOX-PING',
    playerName: 'C1',
    transportFactory: () => client1T,
  });
  const client2 = createMultiplayerSession({
    role: 'client',
    roomCode: 'BOX-PING',
    playerName: 'C2',
    transportFactory: () => client2T,
  });

  const [sendPong1] = client1T.makeAction('pong');
  const [sendPong2] = client2T.makeAction('pong');
  const now = performance.now();
  sendPong1({ t: now - 40 }, 'host-rtt');
  sendPong2({ t: now - 80 }, 'host-rtt');

  const hostLobby = host.getLobbyState();
  const p1 = hostLobby.players.find((p) => p.peerId === 'client-rtt-1');
  const p2 = hostLobby.players.find((p) => p.peerId === 'client-rtt-2');
  assert.ok(p1.pingMs >= 30 && p1.pingMs <= 120, `unexpected p1 pingMs: ${p1.pingMs}`);
  assert.ok(p2.pingMs >= 70 && p2.pingMs <= 160, `unexpected p2 pingMs: ${p2.pingMs}`);

  const expectedAvg = Math.round((p1.pingMs + p2.pingMs) / 2);
  assert.equal(hostLobby.network.avgPingMs, expectedAvg);
  assert.equal(client1.getLobbyState().network.avgPingMs, expectedAvg);

  client1.leave();
  client2.leave();
  host.leave();
});
