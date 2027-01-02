import test from 'node:test';
import assert from 'node:assert/strict';

import workerDefault, { GlobalHubDO } from '../worker/relay/index.js';
import {
  createLobbyHostToken,
  pickQuickMatchLobby,
  fetchPublicLobbies,
  heartbeatPublicLobby,
  unregisterPublicLobby,
} from '../src/game/net/globalHubClient.js';
import { createLoopbackHub, createLoopbackTransport } from '../src/game/net/transport.js';
import { createMultiplayerSession } from '../src/game/net/multiplayerSession.js';

function createMockSql() {
  const publicLobbies = new Map();
  const leaderboard = [];

  function exec(rawQuery, ...params) {
    const sql = rawQuery.replace(/\s+/g, ' ').trim();

    if (/^CREATE (TABLE|INDEX)/i.test(sql)) {
      return { toArray: () => [] };
    }

    // --- public_lobbies ---
    if (/^DELETE FROM public_lobbies WHERE expires_at <= \?/i.test(sql)) {
      const now = Number(params[0]);
      for (const [code, row] of publicLobbies.entries()) {
        if (Number(row.expires_at) <= now) {
          publicLobbies.delete(code);
        }
      }
      return { toArray: () => [] };
    }

    if (/^DELETE FROM public_lobbies WHERE room_code = \?/i.test(sql)) {
      publicLobbies.delete(params[0]);
      return { toArray: () => [] };
    }

    if (/^SELECT host_token, expires_at FROM public_lobbies WHERE room_code = \?/i.test(sql)) {
      const row = publicLobbies.get(params[0]);
      return {
        toArray: () => (row ? [{ host_token: row.host_token, expires_at: row.expires_at }] : []),
      };
    }

    if (/^INSERT INTO public_lobbies/i.test(sql)) {
      const [
        room_code,
        host_name,
        host_team_id,
        host_token,
        track,
        physics_mode,
        difficulty,
        total_laps,
        fill_with_ai,
        player_count,
        max_players,
        status,
        updated_at,
        expires_at,
      ] = params;
      publicLobbies.set(room_code, {
        room_code,
        host_name,
        host_team_id,
        host_token,
        track,
        physics_mode,
        difficulty,
        total_laps,
        fill_with_ai,
        player_count,
        max_players,
        status,
        updated_at,
        expires_at,
      });
      return { toArray: () => [] };
    }

    if (/^SELECT room_code, host_name,/i.test(sql) && /FROM public_lobbies/i.test(sql)) {
      let idx = 0;
      const now = Number(params[idx++]);
      let trackFilter = null;
      let modeFilter = null;
      if (sql.includes('track = ?')) {
        trackFilter = params[idx++];
      }
      if (sql.includes('physics_mode = ?')) {
        modeFilter = params[idx++];
      }
      const excludeFull = sql.includes('player_count < max_players') && !sql.includes('CASE WHEN player_count < max_players')
        ? true
        : /WHERE .*player_count < max_players.*ORDER BY/i.test(sql);
      const limit = Number(params[idx++]);

      let rows = Array.from(publicLobbies.values()).filter((r) => {
        if (r.status !== 'lobby') return false;
        if (Number(r.expires_at) <= now) return false;
        if (trackFilter && r.track !== trackFilter) return false;
        if (modeFilter && r.physics_mode !== modeFilter) return false;
        if (excludeFull && Number(r.player_count) >= Number(r.max_players)) return false;
        return true;
      });

      rows.sort((a, b) => {
        const aNotFull = Number(a.player_count) < Number(a.max_players) ? 1 : 0;
        const bNotFull = Number(b.player_count) < Number(b.max_players) ? 1 : 0;
        if (bNotFull !== aNotFull) return bNotFull - aNotFull;
        if (Number(b.player_count) !== Number(a.player_count)) {
          return Number(b.player_count) - Number(a.player_count);
        }
        return Number(b.updated_at) - Number(a.updated_at);
      });

      rows = rows.slice(0, limit).map((r) => ({
        room_code: r.room_code,
        host_name: r.host_name,
        host_team_id: r.host_team_id,
        track: r.track,
        physics_mode: r.physics_mode,
        difficulty: r.difficulty,
        total_laps: r.total_laps,
        fill_with_ai: r.fill_with_ai,
        player_count: r.player_count,
        max_players: r.max_players,
        status: r.status,
        updated_at: r.updated_at,
        expires_at: r.expires_at,
      }));
      return { toArray: () => rows };
    }

    // --- leaderboard ---
    if (/^SELECT driver_name, team_id, time_ms, updated_at FROM leaderboard WHERE track = \? AND mode = \? AND type = \? AND driver_key = \?/i.test(sql)) {
      const [track, mode, type, driverKey] = params;
      const found = leaderboard.find(
        (r) => r.track === track && r.mode === mode && r.type === type && r.driver_key === driverKey,
      );
      return { toArray: () => (found ? [{ ...found }] : []) };
    }

    if (/^INSERT INTO leaderboard/i.test(sql)) {
      const [track, mode, type, driver_key, driver_name, team_id, time_ms, updated_at] = params;
      leaderboard.push({
        track,
        mode,
        type,
        driver_key,
        driver_name,
        team_id,
        time_ms,
        updated_at,
      });
      return { toArray: () => [] };
    }

    if (/^UPDATE leaderboard SET driver_name = \?, team_id = \?, time_ms = \?, updated_at = \?/i.test(sql)) {
      const [driver_name, team_id, time_ms, updated_at, track, mode, type, driver_key] = params;
      const found = leaderboard.find(
        (r) => r.track === track && r.mode === mode && r.type === type && r.driver_key === driver_key,
      );
      if (found) {
        found.driver_name = driver_name;
        found.team_id = team_id;
        found.time_ms = time_ms;
        found.updated_at = updated_at;
      }
      return { toArray: () => [] };
    }

    if (/^SELECT COUNT\(\*\) AS faster_count FROM leaderboard/i.test(sql)) {
      const [track, mode, type, timeMs] = params;
      const faster = leaderboard.filter(
        (r) => r.track === track && r.mode === mode && r.type === type && Number(r.time_ms) < Number(timeMs),
      ).length;
      return { toArray: () => [{ faster_count: faster }] };
    }

    if (/^SELECT COUNT\(\*\) AS total FROM leaderboard/i.test(sql)) {
      const [track, mode, type] = params;
      const total = leaderboard.filter(
        (r) => r.track === track && r.mode === mode && r.type === type,
      ).length;
      return { toArray: () => [{ total }] };
    }

    if (/^SELECT driver_name, team_id, time_ms, updated_at FROM leaderboard WHERE track = \? AND mode = \? AND type = \? ORDER BY/i.test(sql)) {
      const [track, mode, type, limit] = params;
      const rows = leaderboard
        .filter((r) => r.track === track && r.mode === mode && r.type === type)
        .sort((a, b) => Number(a.time_ms) - Number(b.time_ms) || Number(a.updated_at) - Number(b.updated_at))
        .slice(0, Number(limit))
        .map((r) => ({
          driver_name: r.driver_name,
          team_id: r.team_id,
          time_ms: r.time_ms,
          updated_at: r.updated_at,
        }));
      return { toArray: () => rows };
    }

    throw new Error(`Unhandled mock SQL query: ${sql}`);
  }

  return { exec, publicLobbies, leaderboard };
}

function createHubEnv() {
  const sql = createMockSql();
  const hub = new GlobalHubDO({ storage: { sql } }, {});
  const env = {
    GLOBAL_HUB: {
      idFromName: (name) => name,
      get: () => hub,
    },
    ROOMS: {
      idFromName: (name) => name,
      get: () => ({
        fetch: async () => new Response(JSON.stringify({ ok: true }), { status: 200 }),
      }),
    },
  };
  return { hub, sql, env };
}

test('GlobalHubDO: POST /lobbies/heartbeat registers, updates, sanitizes XSS/profanity, clamps values, and sets 45s TTL', async () => {
  const { hub, sql } = createHubEnv();
  const before = Date.now();

  const res = await hub.fetch(
    new Request('https://hub.test/lobbies/heartbeat', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        roomCode: 'box-1234',
        hostName: '<b>fuck</b>   Max',
        hostTeamId: 'redbull',
        hostToken: 'tok_alpha_1234567890',
        track: 'silverstone',
        physicsMode: 'realistic',
        difficulty: 'chaos',
        totalLaps: 99,
        fillWithAi: false,
        playerCount: 15,
        maxPlayers: 12,
        status: 'lobby',
      }),
    }),
  );

  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.ok, true);
  assert.equal(data.listed, true);
  assert.equal(data.roomCode, 'BOX-1234');
  assert.equal(data.ttlMs, 45_000);
  assert.ok(data.expiresAt >= before + 45_000);

  const stored = sql.publicLobbies.get('BOX-1234');
  assert.ok(stored);
  assert.equal(stored.host_name, 'DRIVER Max');
  assert.equal(stored.total_laps, 20);
  assert.equal(stored.max_players, 8);
  assert.equal(stored.player_count, 8);
  assert.equal(stored.fill_with_ai, 0);

  // Update same room with same token and lower bounds clamping + XSS stripping
  const res2 = await hub.fetch(
    new Request('https://hub.test/lobbies/heartbeat', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        roomCode: 'BOX-1234',
        hostName: '<script></script>!',
        hostTeamId: 'ferrari',
        hostToken: 'tok_alpha_1234567890',
        totalLaps: 0,
        playerCount: 0,
        maxPlayers: 1,
      }),
    }),
  );
  assert.equal(res2.status, 200);
  const updated = sql.publicLobbies.get('BOX-1234');
  assert.equal(updated.host_name, 'Host');
  assert.equal(updated.total_laps, 1);
  assert.equal(updated.max_players, 2);
  assert.equal(updated.player_count, 1);
  assert.equal(updated.host_team_id, 'ferrari');
});

test('GlobalHubDO: GET /lobbies sorts non-full first, playerCount DESC, updatedAt DESC, hides host_token, filters mode/includeFull, and purges expired', async () => {
  const { hub, sql } = createHubEnv();
  const now = Date.now();

  const postHeartbeat = (payload) =>
    hub.fetch(
      new Request('https://hub.test/lobbies/heartbeat', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      }),
    );

  await postHeartbeat({
    roomCode: 'BOX-FULL',
    hostName: 'FullHost',
    hostToken: 'secret_full_token',
    physicsMode: 'arcade',
    playerCount: 8,
    maxPlayers: 8,
  });
  await postHeartbeat({
    roomCode: 'BOX-LOW1',
    hostName: 'LowOlder',
    hostToken: 'secret_low1_token',
    physicsMode: 'arcade',
    playerCount: 2,
    maxPlayers: 8,
  });
  await postHeartbeat({
    roomCode: 'BOX-HIGH',
    hostName: 'HighOpen',
    hostToken: 'secret_high_token',
    physicsMode: 'realistic',
    playerCount: 5,
    maxPlayers: 8,
  });
  await postHeartbeat({
    roomCode: 'BOX-LOW2',
    hostName: 'LowNewer',
    hostToken: 'secret_low2_token',
    physicsMode: 'arcade',
    playerCount: 2,
    maxPlayers: 8,
  });
  await postHeartbeat({
    roomCode: 'BOX-EXPR',
    hostName: 'ExpiredHost',
    hostToken: 'secret_expr_token',
    physicsMode: 'arcade',
    playerCount: 4,
    maxPlayers: 8,
  });

  // Control timestamps deterministically and expire BOX-EXPR
  sql.publicLobbies.get('BOX-LOW1').updated_at = now - 5000;
  sql.publicLobbies.get('BOX-LOW2').updated_at = now - 1000;
  sql.publicLobbies.get('BOX-HIGH').updated_at = now - 3000;
  sql.publicLobbies.get('BOX-FULL').updated_at = now;
  sql.publicLobbies.get('BOX-EXPR').expires_at = now - 1;

  const listRes = await hub.fetch(new Request('https://hub.test/lobbies'));
  assert.equal(listRes.status, 200);
  const listData = await listRes.json();

  assert.equal(listData.ok, true);
  assert.equal(listData.count, 4);
  assert.deepEqual(
    listData.lobbies.map((l) => l.roomCode),
    ['BOX-HIGH', 'BOX-LOW2', 'BOX-LOW1', 'BOX-FULL'],
  );
  // Expired room purged from storage
  assert.equal(sql.publicLobbies.has('BOX-EXPR'), false);

  // Never expose host_token or hostToken
  for (const lobby of listData.lobbies) {
    assert.equal('host_token' in lobby, false);
    assert.equal('hostToken' in lobby, false);
  }

  // Filter by ?mode=realistic
  const realisticRes = await hub.fetch(new Request('https://hub.test/lobbies?mode=realistic'));
  const realisticData = await realisticRes.json();
  assert.deepEqual(
    realisticData.lobbies.map((l) => l.roomCode),
    ['BOX-HIGH'],
  );

  // Filter by ?includeFull=false
  const openOnlyRes = await hub.fetch(new Request('https://hub.test/lobbies?includeFull=false'));
  const openOnlyData = await openOnlyRes.json();
  assert.deepEqual(
    openOnlyData.lobbies.map((l) => l.roomCode),
    ['BOX-HIGH', 'BOX-LOW2', 'BOX-LOW1'],
  );
});

test('GlobalHubDO: hostToken ownership guard blocks hijack on heartbeat and delete with 403 ROOM_OWNED_BY_ANOTHER_HOST', async () => {
  const { hub } = createHubEnv();

  const createRes = await hub.fetch(
    new Request('https://hub.test/lobbies/heartbeat', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        roomCode: 'BOX-OWN1',
        hostName: 'OriginalHost',
        hostToken: 'owner_token_12345',
      }),
    }),
  );
  assert.equal(createRes.status, 200);

  // Another host attempts to overwrite via heartbeat
  const hijackHeartbeat = await hub.fetch(
    new Request('https://hub.test/lobbies/heartbeat', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        roomCode: 'BOX-OWN1',
        hostName: 'Hijacker',
        hostToken: 'intruder_token_999',
      }),
    }),
  );
  assert.equal(hijackHeartbeat.status, 403);
  const hijackBody = await hijackHeartbeat.json();
  assert.equal(hijackBody.ok, false);
  assert.equal(hijackBody.code, 'ROOM_OWNED_BY_ANOTHER_HOST');

  // Another host attempts DELETE /lobbies/:code with wrong token
  const hijackDelete = await hub.fetch(
    new Request('https://hub.test/lobbies/BOX-OWN1?hostToken=intruder_token_999', {
      method: 'DELETE',
    }),
  );
  assert.equal(hijackDelete.status, 403);
  const hijackDeleteBody = await hijackDelete.json();
  assert.equal(hijackDeleteBody.code, 'ROOM_OWNED_BY_ANOTHER_HOST');

  // Another host attempts POST /lobbies/:code/close with wrong token
  const hijackClose = await hub.fetch(
    new Request('https://hub.test/lobbies/BOX-OWN1/close', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ hostToken: 'wrong_token' }),
    }),
  );
  assert.equal(hijackClose.status, 403);
  const hijackCloseBody = await hijackClose.json();
  assert.equal(hijackCloseBody.code, 'ROOM_OWNED_BY_ANOTHER_HOST');
});

test('GlobalHubDO: status racing unlists immediately; DELETE and POST /close with valid hostToken delete cleanly', async () => {
  const { hub } = createHubEnv();

  // 1. status: 'racing' immediately unlists
  await hub.fetch(
    new Request('https://hub.test/lobbies/heartbeat', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        roomCode: 'BOX-RACE',
        hostName: 'RacerHost',
        hostToken: 'tok_race_1234',
        status: 'lobby',
      }),
    }),
  );
  const racingRes = await hub.fetch(
    new Request('https://hub.test/lobbies/heartbeat', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        roomCode: 'BOX-RACE',
        hostName: 'RacerHost',
        hostToken: 'tok_race_1234',
        status: 'racing',
      }),
    }),
  );
  assert.equal(racingRes.status, 200);
  const racingData = await racingRes.json();
  assert.equal(racingData.ok, true);
  assert.equal(racingData.listed, false);

  // 2. DELETE /lobbies/:code with valid hostToken
  await hub.fetch(
    new Request('https://hub.test/lobbies/heartbeat', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        roomCode: 'BOX-DEL1',
        hostName: 'DelHost',
        hostToken: 'tok_del_1111',
      }),
    }),
  );
  const delRes = await hub.fetch(
    new Request('https://hub.test/lobbies/BOX-DEL1?hostToken=tok_del_1111', {
      method: 'DELETE',
    }),
  );
  assert.equal(delRes.status, 200);
  const delData = await delRes.json();
  assert.equal(delData.ok, true);
  assert.equal(delData.deleted, true);

  // 3. POST /lobbies/:code/close with valid hostToken in JSON body
  await hub.fetch(
    new Request('https://hub.test/lobbies/heartbeat', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        roomCode: 'BOX-CLS1',
        hostName: 'CloseHost',
        hostToken: 'tok_cls_2222',
      }),
    }),
  );
  const closeRes = await hub.fetch(
    new Request('https://hub.test/lobbies/BOX-CLS1/close', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ hostToken: 'tok_cls_2222' }),
    }),
  );
  assert.equal(closeRes.status, 200);
  const closeData = await closeRes.json();
  assert.equal(closeData.ok, true);
  assert.equal(closeData.deleted, true);

  // Confirm none remain listed
  const finalList = await (await hub.fetch(new Request('https://hub.test/lobbies'))).json();
  assert.equal(finalList.count, 0);
});

test('Worker router: /health includes lobbies, CORS includes DELETE, and /leaderboard works with zero regression', async () => {
  const { env } = createHubEnv();

  const healthRes = await workerDefault.fetch(new Request('https://box-box-relay.test/health'), env);
  assert.equal(healthRes.status, 200);
  assert.match(healthRes.headers.get('access-control-allow-methods') || '', /DELETE/);
  const healthJson = await healthRes.json();
  assert.equal(healthJson.ok, true);
  assert.deepEqual(healthJson.features, ['relay', 'leaderboard', 'lobbies']);

  const optionsRes = await workerDefault.fetch(
    new Request('https://box-box-relay.test/lobbies/BOX-ABCD', { method: 'OPTIONS' }),
    env,
  );
  assert.equal(optionsRes.status, 204);
  assert.match(optionsRes.headers.get('access-control-allow-methods') || '', /DELETE/);

  // Leaderboard POST & GET through router still work
  const postLb = await workerDefault.fetch(
    new Request('https://box-box-relay.test/leaderboard', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'cf-connecting-ip': '203.0.113.10' },
      body: JSON.stringify({
        driverName: 'Lando4',
        teamId: 'mclaren',
        track: 'silverstone',
        mode: 'arcade',
        type: 'lap',
        timeSec: 84.321,
      }),
    }),
    env,
  );
  assert.equal(postLb.status, 200);
  const postLbJson = await postLb.json();
  assert.equal(postLbJson.ok, true);
  assert.equal(postLbJson.rank, 1);

  const getLb = await workerDefault.fetch(
    new Request('https://box-box-relay.test/leaderboard?track=silverstone&mode=arcade&type=lap'),
    env,
  );
  assert.equal(getLb.status, 200);
  const getLbJson = await getLb.json();
  assert.equal(getLbJson.ok, true);
  assert.equal(getLbJson.totalCount, 1);
  assert.equal(getLbJson.entries[0].driverName, 'Lando4');
});

test('globalHubClient: createLobbyHostToken returns 16-24 char URL-safe unique tokens', () => {
  const seen = new Set();
  for (let i = 0; i < 40; i += 1) {
    const token = createLobbyHostToken();
    assert.equal(typeof token, 'string');
    assert.ok(token.length >= 16 && token.length <= 24, `Unexpected token length: ${token.length}`);
    assert.match(token, /^[A-Za-z0-9_-]+$/);
    assert.equal(seen.has(token), false);
    seen.add(token);
  }
});

test('globalHubClient: pickQuickMatchLobby filters, prefers mode with fallback, and ranks properly', () => {
  const lobbies = [
    { roomCode: 'BOX-FULL', status: 'lobby', physicsMode: 'arcade', playerCount: 8, maxPlayers: 8, updatedAt: 5000 },
    { roomCode: 'BOX-RACE', status: 'racing', physicsMode: 'arcade', playerCount: 4, maxPlayers: 8, updatedAt: 6000 },
    { roomCode: 'BOX-ARC1', status: 'lobby', physicsMode: 'arcade', playerCount: 3, maxPlayers: 8, updatedAt: 1000 },
    { roomCode: 'BOX-ARC2', status: 'lobby', physicsMode: 'arcade', playerCount: 3, maxPlayers: 8, updatedAt: 2000 },
    { roomCode: 'BOX-REAL', status: 'lobby', physicsMode: 'realistic', playerCount: 6, maxPlayers: 8, updatedAt: 1500 },
  ];

  // Prefers arcade over higher-populated realistic when preferredMode='arcade', breaks tie by updatedAt DESC
  assert.equal(pickQuickMatchLobby(lobbies, { preferredMode: 'arcade' })?.roomCode, 'BOX-ARC2');

  // Excludes own room and picks next best arcade room
  assert.equal(
    pickQuickMatchLobby(lobbies, { preferredMode: 'arcade', excludeRoomCode: 'box-arc2' })?.roomCode,
    'BOX-ARC1',
  );

  // Prefers realistic when preferredMode='realistic'
  assert.equal(pickQuickMatchLobby(lobbies, { preferredMode: 'realistic' })?.roomCode, 'BOX-REAL');

  // Falls back to any open room if preferredMode has none
  const arcadeOnly = lobbies.filter((l) => l.physicsMode === 'arcade');
  assert.equal(pickQuickMatchLobby(arcadeOnly, { preferredMode: 'realistic' })?.roomCode, 'BOX-ARC2');

  // Without preferredMode, picks highest playerCount across all open rooms
  assert.equal(pickQuickMatchLobby(lobbies)?.roomCode, 'BOX-REAL');

  // Returns null when none joinable
  assert.equal(
    pickQuickMatchLobby([
      { roomCode: 'BOX-FULL', status: 'lobby', physicsMode: 'arcade', playerCount: 8, maxPlayers: 8, updatedAt: 1 },
      { roomCode: 'BOX-RACE', status: 'racing', physicsMode: 'arcade', playerCount: 2, maxPlayers: 8, updatedAt: 2 },
    ]),
    null,
  );
  assert.equal(pickQuickMatchLobby([]), null);
});

test('globalHubClient: fetchPublicLobbies, heartbeatPublicLobby, and unregisterPublicLobby handle 200, 4xx, and offline/timeout cleanly', async () => {
  const cfg = { multiplayer: { relayUrl: 'wss://relay.test.dev' } };

  // 200 responses
  const okFetch = async (url, opts) => {
    if (opts.method === 'GET') {
      assert.match(url, /^https:\/\/relay\.test\.dev\/lobbies\?/);
      return {
        ok: true,
        status: 200,
        async json() {
          return {
            ok: true,
            count: 1,
            serverTime: 1700000000000,
            lobbies: [{ roomCode: 'BOX-1111', hostName: 'Max', playerCount: 2, maxPlayers: 8, status: 'lobby' }],
          };
        },
      };
    }
    if (opts.method === 'POST') {
      assert.equal(url, 'https://relay.test.dev/lobbies/heartbeat');
      return {
        ok: true,
        status: 200,
        async json() {
          return { ok: true, listed: true, roomCode: 'BOX-1111', ttlMs: 45_000, expiresAt: 1700000045000 };
        },
      };
    }
    if (opts.method === 'DELETE') {
      assert.equal(url, 'https://relay.test.dev/lobbies/BOX-1111?hostToken=tok123');
      return {
        ok: true,
        status: 200,
        async json() {
          return { ok: true, deleted: true, roomCode: 'BOX-1111' };
        },
      };
    }
    throw new Error('Unexpected method');
  };

  const fetched = await fetchPublicLobbies({ mode: 'arcade', includeFull: false, config: cfg, fetchImpl: okFetch });
  assert.equal(fetched.ok, true);
  assert.equal(fetched.count, 1);
  assert.equal(fetched.lobbies[0].roomCode, 'BOX-1111');

  const hb = await heartbeatPublicLobby({ roomCode: 'box-1111', hostName: 'Max', hostToken: 'tok123', config: cfg, fetchImpl: okFetch });
  assert.equal(hb.ok, true);
  assert.equal(hb.listed, true);
  assert.equal(hb.ttlMs, 45_000);

  const unreg = await unregisterPublicLobby('box-1111', { hostToken: 'tok123', config: cfg, fetchImpl: okFetch });
  assert.equal(unreg.ok, true);
  assert.equal(unreg.deleted, true);

  // 4xx responses
  const err403Fetch = async () => ({
    ok: false,
    status: 403,
    async json() {
      return { ok: false, code: 'ROOM_OWNED_BY_ANOTHER_HOST', error: 'Room is owned by another host.' };
    },
  });

  const fetched403 = await fetchPublicLobbies({ config: cfg, fetchImpl: err403Fetch });
  assert.equal(fetched403.ok, false);
  assert.deepEqual(fetched403.lobbies, []);

  const hb403 = await heartbeatPublicLobby({ roomCode: 'BOX-1111', hostToken: 'bad', config: cfg, fetchImpl: err403Fetch });
  assert.equal(hb403.ok, false);
  assert.equal(hb403.status, 403);
  assert.equal(hb403.code, 'ROOM_OWNED_BY_ANOTHER_HOST');

  const unreg403 = await unregisterPublicLobby('BOX-1111', { hostToken: 'bad', config: cfg, fetchImpl: err403Fetch });
  assert.equal(unreg403.ok, false);
  assert.equal(unreg403.status, 403);

  // Offline / timeout (AbortError) responses do not throw
  const abortFetch = async () => {
    const err = new Error('The operation was aborted');
    err.name = 'AbortError';
    throw err;
  };

  const fetchedTimeout = await fetchPublicLobbies({ config: cfg, fetchImpl: abortFetch });
  assert.equal(fetchedTimeout.ok, false);
  assert.match(fetchedTimeout.error, /timed out/i);

  const hbTimeout = await heartbeatPublicLobby({ roomCode: 'BOX-1111', config: cfg, fetchImpl: abortFetch });
  assert.equal(hbTimeout.ok, false);
  assert.equal(hbTimeout.status, 0);
  assert.match(hbTimeout.error, /timed out/i);

  const unregTimeout = await unregisterPublicLobby('BOX-1111', { config: cfg, fetchImpl: abortFetch });
  assert.equal(unregTimeout.ok, false);
  assert.equal(unregTimeout.status, 0);
  assert.match(unregTimeout.error, /timed out/i);
});

test('multiplayerSession: isPublic and physicsMode sync from host to client in lobby.config and startRace payload', () => {
  const hub = createLoopbackHub();

  const host = createMultiplayerSession({
    role: 'host',
    roomCode: 'BOX-SYNC',
    playerName: 'HostDriver',
    teamId: 'ferrari',
    driverSlot: 1,
    isPublic: true,
    physicsMode: 'realistic',
    transportFactory: () => createLoopbackTransport(hub, 'host-sync'),
  });

  const client = createMultiplayerSession({
    role: 'client',
    roomCode: 'BOX-SYNC',
    playerName: 'ClientDriver',
    teamId: 'mclaren',
    driverSlot: 1,
    transportFactory: () => createLoopbackTransport(hub, 'client-sync'),
  });

  // Initial sync from host to client
  assert.equal(host.getLobbyState().config.isPublic, true);
  assert.equal(host.getLobbyState().config.physicsMode, 'realistic');
  assert.equal(client.getLobbyState().config.isPublic, true);
  assert.equal(client.getLobbyState().config.physicsMode, 'realistic');

  // Host updates isPublic and physicsMode -> synced to client
  host.updateLobbyConfig({ isPublic: false, physicsMode: 'arcade' });
  assert.equal(client.getLobbyState().config.isPublic, false);
  assert.equal(client.getLobbyState().config.physicsMode, 'arcade');

  host.updateLobbyConfig({ isPublic: true, physicsMode: 'realistic' });
  assert.equal(client.getLobbyState().config.isPublic, true);
  assert.equal(client.getLobbyState().config.physicsMode, 'realistic');

  // startRace payload carries both isPublic and physicsMode to client
  let clientStartPayload = null;
  client.onRaceStart((payload) => {
    clientStartPayload = payload;
  });

  const hostStartPayload = host.startRace({ seed: 4242 });
  assert.ok(hostStartPayload);
  assert.equal(hostStartPayload.config.isPublic, true);
  assert.equal(hostStartPayload.config.physicsMode, 'realistic');

  assert.ok(clientStartPayload);
  assert.equal(clientStartPayload.config.isPublic, true);
  assert.equal(clientStartPayload.config.physicsMode, 'realistic');

  client.leave();
  host.leave();
});
