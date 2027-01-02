// Minimal Cloudflare Worker + Hibernatable Durable Object WebSocket relay for BOX BOX multiplayer.
// Uses new_sqlite_classes (free tier), APAC locationHint, edge auto-ping, and stable peerId resume.

const CORS_HEADERS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, POST, DELETE, OPTIONS',
  'access-control-allow-headers': 'content-type',
};

const VALID_PEER_ID_RE = /^[A-Za-z0-9_-]{3,24}$/;

const VALID_TRACKS = new Set(['silverstone']);
const VALID_MODES = new Set(['arcade', 'realistic']);
const VALID_TYPES = new Set(['lap', 'pit']);
const VALID_TEAM_IDS = new Set([
  'ferrari',
  'mclaren',
  'mercedes',
  'redbull',
  'astonmartin',
  'alpine',
  'williams',
  'haas',
  'racingbulls',
  'audi',
  'cadillac',
]);
const LEADERBOARD_BOUNDS = {
  lap: { min: 52.0, max: 300.0 },
  pit: { min: 1.5, max: 15.0 },
};
const SUBMIT_COOLDOWN_MS = 10_000;
const PUBLIC_LOBBY_TTL_MS = 45_000;
const MAX_PUBLIC_LOBBIES_LIST = 30;
const VALID_ROOM_CODE_RE = /^[A-Z0-9-]{4,12}$/;
const VALID_DIFFICULTIES = new Set(['rookie', 'pro', 'chaos']);
const VALID_LOBBY_STATUSES = new Set(['lobby', 'racing']);
const PROFANITY_RE = /\b(fuck(?:ing|ed|er|s)?|shit(?:ty|s)?|bitch(?:es)?|asshole|bastard|cunt|dick(?:head)?|pussy|whore|slut|faggot|fag|nigger|nigga|retard(?:ed)?|kike|chink|spic|tranny|nazi|hitler|porn|cock|twat|wanker|anjing|bangsat|kontol|memek|ngentot|jancok|bajingan|tolol|goblok)\b/gi;

function sanitizeDriverName(raw) {
  if (typeof raw !== 'string') return '';
  const cleaned = raw
    .replace(/<[^>]*>/g, '')
    .replace(/[\x00-\x1f\x7f]/g, '')
    .replace(/[^A-Za-z0-9 _.-]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(PROFANITY_RE, 'DRIVER')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 16)
    .trim();
  return cleaned.length >= 2 ? cleaned : '';
}

function validateSubmissionPayload(body) {
  if (!body || typeof body !== 'object') {
    return { ok: false, code: 'INVALID_PAYLOAD', error: 'Expected JSON object.' };
  }

  const driverName = sanitizeDriverName(body.driverName);
  if (!driverName) {
    return { ok: false, code: 'INVALID_DRIVER_NAME', error: 'Driver name must be 2 to 16 valid characters.' };
  }

  const teamId = typeof body.teamId === 'string' ? body.teamId.trim().toLowerCase() : '';
  if (!VALID_TEAM_IDS.has(teamId)) {
    return { ok: false, code: 'INVALID_TEAM', error: 'Invalid 2026 team ID.' };
  }

  const track = typeof body.track === 'string' ? body.track.trim().toLowerCase() : 'silverstone';
  if (!VALID_TRACKS.has(track)) {
    return { ok: false, code: 'INVALID_TRACK', error: 'Unsupported track.' };
  }

  const mode = typeof body.mode === 'string' ? body.mode.trim().toLowerCase() : 'arcade';
  if (!VALID_MODES.has(mode)) {
    return { ok: false, code: 'INVALID_MODE', error: 'Unsupported physics mode.' };
  }

  const type = typeof body.type === 'string' ? body.type.trim().toLowerCase() : 'lap';
  if (!VALID_TYPES.has(type)) {
    return { ok: false, code: 'INVALID_TYPE', error: 'Unsupported leaderboard category.' };
  }

  const timeSec = body.timeSec;
  if (typeof timeSec !== 'number' || !Number.isFinite(timeSec)) {
    return { ok: false, code: 'INVALID_TIME', error: 'Time must be a finite number.' };
  }

  const bounds = LEADERBOARD_BOUNDS[type];
  if (timeSec < bounds.min || timeSec > bounds.max) {
    return {
      ok: false,
      code: 'OUT_OF_BOUNDS_TIME',
      error: `Time must be between ${bounds.min}s and ${bounds.max}s.`,
    };
  }

  const timeMs = Math.round(timeSec * 1000);
  return {
    ok: true,
    entry: {
      driverName,
      driverKey: driverName.toLowerCase(),
      teamId,
      track,
      mode,
      type,
      timeSec: timeMs / 1000,
      timeMs,
    },
  };
}

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      ...CORS_HEADERS,
    },
  });
}

function getPeerIdFromSocket(ws) {
  try {
    const attachment = ws.deserializeAttachment();
    if (attachment && typeof attachment.peerId === 'string' && attachment.peerId) {
      return attachment.peerId;
    }
  } catch {
    // Ignore malformed attachment.
  }
  return null;
}

function safeSend(ws, payloadStr) {
  try {
    ws.send(payloadStr);
    return true;
  } catch {
    return false;
  }
}

export class RoomRelayDO {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
    // Edge-level keep-alive ping/pong without waking the Durable Object from hibernation.
    if (typeof this.ctx.setWebSocketAutoResponse === 'function' && typeof WebSocketRequestResponsePair === 'function') {
      this.ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    }
  }

  async fetch(request) {
    const upgradeHeader = request.headers.get('Upgrade');
    if (!upgradeHeader || upgradeHeader.toLowerCase() !== 'websocket') {
      return jsonResponse({ error: 'Expected WebSocket upgrade' }, 426);
    }

    const reqUrl = new URL(request.url);
    const requestedPeerId = reqUrl.searchParams.get('peerId') || '';
    const peerId = VALID_PEER_ID_RE.test(requestedPeerId)
      ? requestedPeerId
      : crypto.randomUUID().slice(0, 8);

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);

    const existingSockets = this.ctx.getWebSockets();
    const existingPeersSet = new Set();
    const activeOtherSockets = [];
    let replacedZombie = false;

    for (const sock of existingSockets) {
      const id = getPeerIdFromSocket(sock);
      if (!id) continue;
      if (id === peerId) {
        // Reconnecting client reclaiming its seat: close stale socket silently without peer_leave.
        replacedZombie = true;
        try {
          sock.serializeAttachment({ peerId: null, replaced: true });
        } catch {}
        try {
          sock.close(4000, 'replaced');
        } catch {}
        continue;
      }
      existingPeersSet.add(id);
      activeOtherSockets.push(sock);
    }

    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ peerId });

    // Send welcome packet with stable peerId and currently connected peers.
    safeSend(server, JSON.stringify({
      type: 'welcome',
      peerId,
      peers: Array.from(existingPeersSet),
      resumed: replacedZombie,
    }));

    // Notify existing peers about this peer (even on resume so they can re-sync state).
    const joinMsg = JSON.stringify({ type: 'peer_join', peerId });
    for (const sock of activeOtherSockets) {
      safeSend(sock, joinMsg);
    }

    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws, message) {
    if (typeof message !== 'string') return;
    if (message === 'ping') {
      safeSend(ws, 'pong');
      return;
    }

    let parsed;
    try {
      parsed = JSON.parse(message);
    } catch {
      return;
    }
    if (!parsed || typeof parsed !== 'object') return;

    const senderId = getPeerIdFromSocket(ws);
    if (!senderId) return;

    if (parsed.type === 'ping') {
      safeSend(ws, JSON.stringify({ type: 'pong', t: parsed.t ?? Date.now() }));
      return;
    }

    if (parsed.type !== 'action' || typeof parsed.name !== 'string') return;

    const outbound = JSON.stringify({
      type: 'action',
      name: parsed.name,
      data: parsed.data,
      from: senderId,
    });

    const target = typeof parsed.target === 'string' && parsed.target ? parsed.target : null;
    const sockets = this.ctx.getWebSockets();

    if (target) {
      for (const sock of sockets) {
        if (getPeerIdFromSocket(sock) === target) {
          safeSend(sock, outbound);
          break;
        }
      }
      return;
    }

    for (const sock of sockets) {
      if (sock === ws) continue;
      safeSend(sock, outbound);
    }
  }

  async webSocketClose(ws, code, reason) {
    this._handleDisconnect(ws);
    try {
      ws.close(code, reason || 'closed');
    } catch {
      // Socket may already be closed.
    }
  }

  async webSocketError(ws) {
    this._handleDisconnect(ws);
    try {
      ws.close(1011, 'error');
    } catch {
      // Socket may already be closed.
    }
  }

  _handleDisconnect(ws) {
    const peerId = getPeerIdFromSocket(ws);
    if (!peerId) return;

    // If another socket already reclaimed this peerId, do not emit a false peer_leave!
    const sockets = this.ctx.getWebSockets();
    for (const sock of sockets) {
      if (sock !== ws && getPeerIdFromSocket(sock) === peerId) {
        return;
      }
    }

    const leaveMsg = JSON.stringify({ type: 'peer_leave', peerId });
    for (const sock of sockets) {
      if (sock === ws) continue;
      safeSend(sock, leaveMsg);
    }
  }
}

export class GlobalHubDO {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
    this.cooldowns = new Map();
    this._schemaReady = false;
  }

  _ensureSchema() {
    if (this._schemaReady) return;
    const sql = this.ctx.storage.sql;
    sql.exec(`
      CREATE TABLE IF NOT EXISTS leaderboard (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        track TEXT NOT NULL,
        mode TEXT NOT NULL,
        type TEXT NOT NULL,
        driver_key TEXT NOT NULL,
        driver_name TEXT NOT NULL,
        team_id TEXT NOT NULL,
        time_ms INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        UNIQUE(track, mode, type, driver_key)
      )
    `);
    sql.exec(`
      CREATE INDEX IF NOT EXISTS idx_lb_rank
      ON leaderboard(track, mode, type, time_ms ASC)
    `);
    sql.exec(`
      CREATE TABLE IF NOT EXISTS public_lobbies (
        room_code TEXT PRIMARY KEY,
        host_name TEXT NOT NULL,
        host_team_id TEXT NOT NULL,
        host_token TEXT NOT NULL,
        track TEXT NOT NULL,
        physics_mode TEXT NOT NULL,
        difficulty TEXT NOT NULL,
        total_laps INTEGER NOT NULL,
        fill_with_ai INTEGER NOT NULL,
        player_count INTEGER NOT NULL,
        max_players INTEGER NOT NULL,
        status TEXT NOT NULL,
        updated_at INTEGER NOT NULL,
        expires_at INTEGER NOT NULL
      )
    `);
    sql.exec(`
      CREATE INDEX IF NOT EXISTS idx_public_lobbies_active
      ON public_lobbies(status, expires_at DESC)
    `);
    this._schemaReady = true;
  }

  _getClientIp(request) {
    const cfIp = request.headers.get('cf-connecting-ip');
    if (cfIp && cfIp.trim()) return cfIp.trim();
    const xff = request.headers.get('x-forwarded-for');
    if (xff && xff.trim()) return xff.split(',')[0].trim();
    return 'unknown';
  }

  _pruneCooldowns(now) {
    if (this.cooldowns.size <= 500) return;
    for (const [key, ts] of this.cooldowns.entries()) {
      if (now - ts >= SUBMIT_COOLDOWN_MS) {
        this.cooldowns.delete(key);
      }
    }
  }

  async fetch(request) {
    this._ensureSchema();

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const url = new URL(request.url);
    const pathname = url.pathname;

    if (pathname === '/leaderboard' || pathname === '/leaderboard/') {
      if (request.method === 'GET') {
        return this._handleGetLeaderboard(request);
      }
      if (request.method === 'POST') {
        return this._handlePostLeaderboard(request);
      }
      return jsonResponse({ ok: false, error: 'Method not allowed' }, 405);
    }

    if (pathname === '/lobbies' || pathname === '/lobbies/') {
      if (request.method === 'GET') {
        return this._handleGetLobbies(request);
      }
      return jsonResponse({ ok: false, error: 'Method not allowed' }, 405);
    }

    if (pathname === '/lobbies/heartbeat' || pathname === '/lobbies/heartbeat/') {
      if (request.method === 'POST') {
        return this._handleHeartbeatLobby(request);
      }
      return jsonResponse({ ok: false, error: 'Method not allowed' }, 405);
    }

    const closeMatch = pathname.match(/^\/lobbies\/([^/]+)\/close\/?$/);
    if (closeMatch) {
      if (request.method === 'POST') {
        return this._handleDeleteLobby(request, decodeURIComponent(closeMatch[1]));
      }
      return jsonResponse({ ok: false, error: 'Method not allowed' }, 405);
    }

    const lobbyMatch = pathname.match(/^\/lobbies\/([^/]+)\/?$/);
    if (lobbyMatch) {
      if (request.method === 'DELETE') {
        return this._handleDeleteLobby(request, decodeURIComponent(lobbyMatch[1]));
      }
      return jsonResponse({ ok: false, error: 'Method not allowed' }, 405);
    }

    return jsonResponse({ ok: false, error: 'Not found' }, 404);
  }

  _handleGetLobbies(request) {
    const now = Date.now();
    const sql = this.ctx.storage.sql;
    sql.exec('DELETE FROM public_lobbies WHERE expires_at <= ?', now);

    const url = new URL(request.url);
    const rawTrack = (url.searchParams.get('track') || '').trim().toLowerCase();
    const track = VALID_TRACKS.has(rawTrack) ? rawTrack : null;
    const rawMode = (url.searchParams.get('mode') || '').trim().toLowerCase();
    const mode = VALID_MODES.has(rawMode) ? rawMode : null;
    const rawIncludeFull = (url.searchParams.get('includeFull') || '').trim().toLowerCase();
    const excludeFull = rawIncludeFull === 'false' || rawIncludeFull === '0';

    const whereClauses = ["status = 'lobby'", 'expires_at > ?'];
    const params = [now];

    if (track) {
      whereClauses.push('track = ?');
      params.push(track);
    }
    if (mode) {
      whereClauses.push('physics_mode = ?');
      params.push(mode);
    }
    if (excludeFull) {
      whereClauses.push('player_count < max_players');
    }

    params.push(MAX_PUBLIC_LOBBIES_LIST);

    const rows = sql.exec(
      `SELECT room_code, host_name, host_team_id, track, physics_mode, difficulty,
              total_laps, fill_with_ai, player_count, max_players, status,
              updated_at, expires_at
       FROM public_lobbies
       WHERE ${whereClauses.join(' AND ')}
       ORDER BY (CASE WHEN player_count < max_players THEN 1 ELSE 0 END) DESC,
                player_count DESC,
                updated_at DESC
       LIMIT ?`,
      ...params,
    ).toArray();

    const lobbies = rows.map((row) => ({
      roomCode: row.room_code,
      hostName: row.host_name,
      hostTeamId: row.host_team_id,
      track: row.track,
      physicsMode: row.physics_mode,
      difficulty: row.difficulty,
      totalLaps: Number(row.total_laps),
      fillWithAi: Boolean(row.fill_with_ai),
      playerCount: Number(row.player_count),
      maxPlayers: Number(row.max_players),
      status: row.status,
      updatedAt: Number(row.updated_at),
      expiresAt: Number(row.expires_at),
    }));

    return jsonResponse({
      ok: true,
      count: lobbies.length,
      serverTime: now,
      lobbies,
    });
  }

  async _handleHeartbeatLobby(request) {
    let body;
    try {
      body = await request.json();
    } catch {
      return jsonResponse({ ok: false, code: 'INVALID_JSON', error: 'Invalid JSON body.' }, 400);
    }
    if (!body || typeof body !== 'object') {
      return jsonResponse({ ok: false, code: 'INVALID_PAYLOAD', error: 'Expected JSON object.' }, 400);
    }

    const now = Date.now();
    const sql = this.ctx.storage.sql;
    sql.exec('DELETE FROM public_lobbies WHERE expires_at <= ?', now);

    const roomCode = typeof body.roomCode === 'string' ? body.roomCode.trim().toUpperCase() : '';
    if (!VALID_ROOM_CODE_RE.test(roomCode)) {
      return jsonResponse({ ok: false, code: 'INVALID_ROOM_CODE', error: 'Invalid room code.' }, 400);
    }

    const hostName = sanitizeDriverName(body.hostName) || 'Host';
    const rawTeamId = typeof body.hostTeamId === 'string' ? body.hostTeamId.trim().toLowerCase() : '';
    const hostTeamId = VALID_TEAM_IDS.has(rawTeamId) ? rawTeamId : 'ferrari';
    const rawTrack = typeof body.track === 'string' ? body.track.trim().toLowerCase() : '';
    const track = VALID_TRACKS.has(rawTrack) ? rawTrack : 'silverstone';
    const rawMode = typeof body.physicsMode === 'string' ? body.physicsMode.trim().toLowerCase() : '';
    const physicsMode = VALID_MODES.has(rawMode) ? rawMode : 'arcade';
    const rawDifficulty = typeof body.difficulty === 'string' ? body.difficulty.trim().toLowerCase() : '';
    const difficulty = VALID_DIFFICULTIES.has(rawDifficulty) ? rawDifficulty : 'pro';
    const rawTotalLaps = Number(body.totalLaps);
    const totalLaps = Number.isFinite(rawTotalLaps) ? Math.max(1, Math.min(20, Math.round(rawTotalLaps))) : 5;
    const fillWithAi = body.fillWithAi === undefined ? true : Boolean(body.fillWithAi);
    const rawMaxPlayers = Number(body.maxPlayers);
    const maxPlayers = Number.isFinite(rawMaxPlayers) ? Math.max(2, Math.min(8, Math.round(rawMaxPlayers))) : 8;
    const rawPlayerCount = Number(body.playerCount);
    const playerCount = Number.isFinite(rawPlayerCount)
      ? Math.max(1, Math.min(maxPlayers, Math.round(rawPlayerCount)))
      : 1;
    const rawStatus = typeof body.status === 'string' ? body.status.trim().toLowerCase() : '';
    const status = VALID_LOBBY_STATUSES.has(rawStatus) ? rawStatus : 'lobby';
    const hostToken = typeof body.hostToken === 'string' ? body.hostToken.trim().slice(0, 64) : '';

    const existingRows = sql.exec(
      `SELECT host_token, expires_at
       FROM public_lobbies
       WHERE room_code = ?
       LIMIT 1`,
      roomCode,
    ).toArray();

    if (existingRows.length > 0) {
      const existing = existingRows[0];
      const existingToken = typeof existing.host_token === 'string' ? existing.host_token : '';
      if (existingToken && Number(existing.expires_at) > now && hostToken !== existingToken) {
        return jsonResponse(
          {
            ok: false,
            code: 'ROOM_OWNED_BY_ANOTHER_HOST',
            error: 'Room is owned by another host.',
          },
          403,
        );
      }
    }

    if (status === 'racing') {
      sql.exec('DELETE FROM public_lobbies WHERE room_code = ?', roomCode);
      return jsonResponse({ ok: true, listed: false, roomCode });
    }

    const expiresAt = now + PUBLIC_LOBBY_TTL_MS;
    sql.exec(
      `INSERT INTO public_lobbies (
         room_code, host_name, host_team_id, host_token, track, physics_mode,
         difficulty, total_laps, fill_with_ai, player_count, max_players,
         status, updated_at, expires_at
       )
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(room_code) DO UPDATE SET
         host_name = excluded.host_name,
         host_team_id = excluded.host_team_id,
         host_token = excluded.host_token,
         track = excluded.track,
         physics_mode = excluded.physics_mode,
         difficulty = excluded.difficulty,
         total_laps = excluded.total_laps,
         fill_with_ai = excluded.fill_with_ai,
         player_count = excluded.player_count,
         max_players = excluded.max_players,
         status = excluded.status,
         updated_at = excluded.updated_at,
         expires_at = excluded.expires_at`,
      roomCode,
      hostName,
      hostTeamId,
      hostToken,
      track,
      physicsMode,
      difficulty,
      totalLaps,
      fillWithAi ? 1 : 0,
      playerCount,
      maxPlayers,
      status,
      now,
      expiresAt,
    );

    return jsonResponse({
      ok: true,
      listed: true,
      roomCode,
      ttlMs: PUBLIC_LOBBY_TTL_MS,
      expiresAt,
    });
  }

  async _handleDeleteLobby(request, rawRoomCode) {
    const roomCode = typeof rawRoomCode === 'string' ? rawRoomCode.trim().toUpperCase() : '';
    if (!VALID_ROOM_CODE_RE.test(roomCode)) {
      return jsonResponse({ ok: false, code: 'INVALID_ROOM_CODE', error: 'Invalid room code.' }, 400);
    }

    const url = new URL(request.url);
    let hostToken = (url.searchParams.get('hostToken') || '').trim().slice(0, 64);
    if (!hostToken) {
      try {
        const text = await request.text();
        if (text && text.trim()) {
          const parsed = JSON.parse(text);
          if (parsed && typeof parsed.hostToken === 'string') {
            hostToken = parsed.hostToken.trim().slice(0, 64);
          }
        }
      } catch {
        // Ignore missing or non-JSON body on DELETE/POST close.
      }
    }

    const now = Date.now();
    const sql = this.ctx.storage.sql;
    const existingRows = sql.exec(
      `SELECT host_token, expires_at
       FROM public_lobbies
       WHERE room_code = ?
       LIMIT 1`,
      roomCode,
    ).toArray();

    if (existingRows.length > 0) {
      const existing = existingRows[0];
      const existingToken = typeof existing.host_token === 'string' ? existing.host_token : '';
      if (existingToken && Number(existing.expires_at) > now && hostToken !== existingToken) {
        return jsonResponse(
          {
            ok: false,
            code: 'ROOM_OWNED_BY_ANOTHER_HOST',
            error: 'Room is owned by another host.',
          },
          403,
        );
      }
    }

    sql.exec('DELETE FROM public_lobbies WHERE room_code = ?', roomCode);
    return jsonResponse({ ok: true, deleted: true, roomCode });
  }

  _handleGetLeaderboard(request) {
    const url = new URL(request.url);
    const track = (url.searchParams.get('track') || 'silverstone').trim().toLowerCase();
    const mode = (url.searchParams.get('mode') || 'arcade').trim().toLowerCase();
    const type = (url.searchParams.get('type') || 'lap').trim().toLowerCase();
    const rawLimit = Number(url.searchParams.get('limit') || 50);
    const limit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(50, Math.floor(rawLimit))) : 50;

    if (!VALID_TRACKS.has(track) || !VALID_MODES.has(mode) || !VALID_TYPES.has(type)) {
      return jsonResponse({ ok: false, error: 'Invalid leaderboard query parameters.' }, 400);
    }

    const sql = this.ctx.storage.sql;
    const rows = sql.exec(
      `SELECT driver_name, team_id, time_ms, updated_at
       FROM leaderboard
       WHERE track = ? AND mode = ? AND type = ?
       ORDER BY time_ms ASC, updated_at ASC
       LIMIT ?`,
      track,
      mode,
      type,
      limit,
    ).toArray();

    const countRows = sql.exec(
      `SELECT COUNT(*) AS total
       FROM leaderboard
       WHERE track = ? AND mode = ? AND type = ?`,
      track,
      mode,
      type,
    ).toArray();
    const totalCount = Number(countRows[0]?.total ?? 0);

    const entries = rows.map((row, idx) => ({
      rank: idx + 1,
      driverName: row.driver_name,
      teamId: row.team_id,
      timeSec: Number(row.time_ms) / 1000,
      updatedAt: Number(row.updated_at),
    }));

    return jsonResponse({
      ok: true,
      track,
      mode,
      type,
      totalCount,
      entries,
    });
  }

  async _handlePostLeaderboard(request) {
    let body;
    try {
      body = await request.json();
    } catch {
      return jsonResponse({ ok: false, code: 'INVALID_JSON', error: 'Invalid JSON body.' }, 400);
    }

    const validation = validateSubmissionPayload(body);
    if (!validation.ok) {
      return jsonResponse(validation, 400);
    }

    const { driverName, driverKey, teamId, track, mode, type, timeMs } = validation.entry;
    const now = Date.now();
    const clientIp = this._getClientIp(request);
    const cooldownKey = `${clientIp}:${type}`;
    const lastSubmitAt = this.cooldowns.get(cooldownKey);

    if (typeof lastSubmitAt === 'number' && now - lastSubmitAt < SUBMIT_COOLDOWN_MS) {
      return jsonResponse(
        {
          ok: false,
          code: 'RATE_LIMITED',
          error: 'Please wait 10 seconds before submitting another score in this category.',
        },
        429,
      );
    }

    this._pruneCooldowns(now);
    this.cooldowns.set(cooldownKey, now);

    const sql = this.ctx.storage.sql;
    const existingRows = sql.exec(
      `SELECT driver_name, team_id, time_ms, updated_at
       FROM leaderboard
       WHERE track = ? AND mode = ? AND type = ? AND driver_key = ?
       LIMIT 1`,
      track,
      mode,
      type,
      driverKey,
    ).toArray();

    let improved = false;
    let bestDriverName = driverName;
    let bestTeamId = teamId;
    let bestTimeMs = timeMs;
    let bestUpdatedAt = now;

    if (existingRows.length === 0) {
      sql.exec(
        `INSERT INTO leaderboard (track, mode, type, driver_key, driver_name, team_id, time_ms, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        track,
        mode,
        type,
        driverKey,
        driverName,
        teamId,
        timeMs,
        now,
      );
      improved = true;
    } else {
      const existing = existingRows[0];
      const existingTimeMs = Number(existing.time_ms);
      if (timeMs < existingTimeMs) {
        sql.exec(
          `UPDATE leaderboard
           SET driver_name = ?, team_id = ?, time_ms = ?, updated_at = ?
           WHERE track = ? AND mode = ? AND type = ? AND driver_key = ?`,
          driverName,
          teamId,
          timeMs,
          now,
          track,
          mode,
          type,
          driverKey,
        );
        improved = true;
      } else {
        improved = false;
        bestDriverName = existing.driver_name;
        bestTeamId = existing.team_id;
        bestTimeMs = existingTimeMs;
        bestUpdatedAt = Number(existing.updated_at);
      }
    }

    const rankRows = sql.exec(
      `SELECT COUNT(*) AS faster_count
       FROM leaderboard
       WHERE track = ? AND mode = ? AND type = ? AND time_ms < ?`,
      track,
      mode,
      type,
      bestTimeMs,
    ).toArray();
    const rank = Number(rankRows[0]?.faster_count ?? 0) + 1;

    return jsonResponse({
      ok: true,
      improved,
      rank,
      entry: {
        rank,
        driverName: bestDriverName,
        driverKey,
        teamId: bestTeamId,
        track,
        mode,
        type,
        timeSec: bestTimeMs / 1000,
        timeMs: bestTimeMs,
        updatedAt: bestUpdatedAt,
      },
    });
  }
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const url = new URL(request.url);
    const pathname = url.pathname;

    if (pathname === '/health' || pathname === '/') {
      return jsonResponse({ ok: true, region: 'apac', features: ['relay', 'leaderboard', 'lobbies'] });
    }

    if (
      pathname === '/leaderboard' ||
      pathname === '/leaderboard/' ||
      pathname === '/lobbies' ||
      pathname === '/lobbies/' ||
      pathname === '/lobbies/heartbeat' ||
      pathname === '/lobbies/heartbeat/' ||
      /^\/lobbies\/[^/]+(?:\/close)?\/?$/.test(pathname)
    ) {
      const id = env.GLOBAL_HUB.idFromName('global-v1');
      const stub = env.GLOBAL_HUB.get(id, { locationHint: 'apac' });
      return stub.fetch(request);
    }

    const match = pathname.match(/^\/room\/([A-Za-z0-9_-]{1,32})\/?$/);
    if (match) {
      const roomCode = match[1].toUpperCase();
      const id = env.ROOMS.idFromName(roomCode);
      const stub = env.ROOMS.get(id, { locationHint: 'apac' });
      return stub.fetch(request);
    }

    return jsonResponse({ error: 'Not found' }, 404);
  },
};
