// Minimal Cloudflare Worker + Hibernatable Durable Object WebSocket relay for BOX BOX multiplayer.
// Uses new_sqlite_classes (free tier), APAC locationHint, edge auto-ping, and stable peerId resume.

const CORS_HEADERS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, OPTIONS',
  'access-control-allow-headers': 'content-type',
};

const VALID_PEER_ID_RE = /^[A-Za-z0-9_-]{3,24}$/;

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

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const url = new URL(request.url);
    const pathname = url.pathname;

    if (pathname === '/health' || pathname === '/') {
      return jsonResponse({ ok: true, region: 'apac' });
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
