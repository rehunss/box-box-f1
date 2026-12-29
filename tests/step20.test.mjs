import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createAdaptiveDprState, stepAdaptiveDpr } from '../src/game/scene/adaptiveDpr.js';
import {
  LAP_DELTA_BINS,
  createLapDeltaTracker,
  recordLapSample,
  commitCompletedLap,
  getLiveDeltaSeconds,
  resetCurrentLapTrace,
} from '../src/game/sim/lapDelta.js';
import {
  PIT_INPUT_BUFFER_S,
  PIT_COYOTE_TIME_S,
  createCarPitState,
  triggerPitWheelAction,
} from '../src/game/sim/pitStop.js';
import { createSoundEngine } from '../src/game/audio/soundEngine.js';
import { createWebSocketRelayTransport } from '../src/game/net/transport.js';
import { extrapolateSnapshot } from '../src/game/net/snapshotCodec.js';
import { DEFAULT_SETTINGS, normalizeSettings } from '../src/game/sim/settings.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

test('adaptiveDpr steps down on >23ms frames for 1.5s and steps up with hysteresis on <15ms for 4.0s', () => {
  const state = createAdaptiveDprState({ maxDpr: 1.5, minDpr: 0.85 });
  assert.equal(state.dpr, 1.5);
  assert.deepEqual(state.levels, [1.5, 1.0, 0.85]);

  // Tab-switch / huge dt spike should be ignored cleanly without changing DPR
  const spike = stepAdaptiveDpr(state, 0.8);
  assert.equal(spike.changed, false);
  assert.equal(spike.dpr, 1.5);

  // Feed slow 30ms frames: should step down 1.5 -> 1.0 after >= 1.5s
  let steppedTo1 = false;
  for (let i = 0; i < 60; i += 1) {
    const res = stepAdaptiveDpr(state, 0.03);
    if (res.changed && res.dpr === 1.0) {
      steppedTo1 = true;
      break;
    }
  }
  assert.equal(steppedTo1, true, 'expected adaptive DPR to step down from 1.5 to 1.0');

  // Continue slow frames: should step down 1.0 -> 0.85
  let steppedToMin = false;
  for (let i = 0; i < 60; i += 1) {
    const res = stepAdaptiveDpr(state, 0.03);
    if (res.changed && res.dpr === 0.85) {
      steppedToMin = true;
      break;
    }
  }
  assert.equal(steppedToMin, true, 'expected adaptive DPR to step down from 1.0 to 0.85');

  // Middle dead-zone (18ms) must NOT trigger step-up or step-down
  for (let i = 0; i < 300; i += 1) {
    const res = stepAdaptiveDpr(state, 0.018);
    assert.equal(res.changed, false);
  }
  assert.equal(state.dpr, 0.85);

  // Fast frames (<15ms) held for >= 4.0s should step back up 0.85 -> 1.0
  let steppedUp = false;
  for (let i = 0; i < 500; i += 1) {
    const res = stepAdaptiveDpr(state, 0.01);
    if (res.changed && res.dpr === 1.0) {
      steppedUp = true;
      break;
    }
  }
  assert.equal(steppedUp, true, 'expected adaptive DPR to step back up from 0.85 to 1.0');
});

test('lapDelta records 100 bins, commits best lap, interpolates negative/positive deltas, and resets', () => {
  const tracker = createLapDeltaTracker({ loadPersisted: false });
  assert.equal(LAP_DELTA_BINS, 100);
  assert.equal(tracker.bestTrace, null);
  assert.equal(getLiveDeltaSeconds(tracker, 0.5, 50), null);

  // Record a 100-second linear baseline lap with sparse samples to exercise backfill
  for (let i = 0; i <= 10; i += 1) {
    recordLapSample(tracker, i / 10, i * 10);
  }
  // Ignore backward bin regression
  recordLapSample(tracker, 0.2, 5);

  const committed = commitCompletedLap(tracker, 100, true);
  assert.equal(committed, true);
  assert.equal(tracker.bestLapTime, 100);
  assert.equal(tracker.bestTrace.length, 100);
  assert.equal(tracker.lastBin, -1, 'current trace should reset after commit');

  // Faster lap at progress 0.5 (best is ~50s, current is 49.5s -> negative delta)
  const fasterDelta = getLiveDeltaSeconds(tracker, 0.5, 49.5);
  assert.ok(Number.isFinite(fasterDelta) && fasterDelta < -0.4 && fasterDelta > -0.6, `unexpected fasterDelta=${fasterDelta}`);

  // Slower lap at progress 0.5 (best is ~50s, current is 50.8s -> positive delta)
  const slowerDelta = getLiveDeltaSeconds(tracker, 0.5, 50.8);
  assert.ok(Number.isFinite(slowerDelta) && slowerDelta > 0.7 && slowerDelta < 0.9, `unexpected slowerDelta=${slowerDelta}`);

  // Invalid or slower lap must NOT overwrite bestTrace
  recordLapSample(tracker, 0.5, 40);
  assert.equal(commitCompletedLap(tracker, 80, false), false);
  assert.equal(tracker.bestLapTime, 100);

  resetCurrentLapTrace(tracker);
  assert.equal(tracker.lastBin, -1);
  assert.equal(tracker.lastTime, 0);
});

test('pitStop applies 80ms input buffer and 55ms coyote time forgiveness around the green zone', () => {
  assert.equal(PIT_INPUT_BUFFER_S, 0.08);
  assert.equal(PIT_COYOTE_TIME_S, 0.055);

  // Input buffer: moving right, just before SWEET_MIN (0.38) within 0.08 * speed
  const bufferPit = createCarPitState();
  bufferPit.phase = 'servicing';
  bufferPit.cursorSpeed = 2.0; // bufferDist = 0.16, coyoteDist = 0.11
  bufferPit.cursorDir = 1;
  bufferPit.cursor = 0.25; // between 0.22 and 0.38 -> buffer!
  const bufRes = triggerPitWheelAction(bufferPit);
  assert.equal(bufRes, 'good');
  assert.equal(bufferPit.lastActionForgiven, 'buffer');

  // Coyote time: moving right, just past SWEET_MAX (0.62) within 0.055 * speed
  const coyotePit = createCarPitState();
  coyotePit.phase = 'servicing';
  coyotePit.cursorSpeed = 2.0;
  coyotePit.cursorDir = 1;
  coyotePit.cursor = 0.69; // between 0.62 and 0.73 -> coyote!
  const coyRes = triggerPitWheelAction(coyotePit);
  assert.equal(coyRes, 'good');
  assert.equal(coyotePit.lastActionForgiven, 'coyote');

  // Strict red-zone fumble far outside buffer/coyote windows
  const fumblePit = createCarPitState();
  fumblePit.phase = 'servicing';
  fumblePit.cursorSpeed = 2.0;
  fumblePit.cursorDir = 1;
  fumblePit.cursor = 0.05;
  const fumRes = triggerPitWheelAction(fumblePit);
  assert.equal(fumRes, 'fumble');
  assert.equal(fumblePit.lastActionForgiven, null);
});

test('soundEngine is Node-safe for playPassByWhoosh and rev-limiter updateTelemetry', () => {
  const engine = createSoundEngine({ muted: false, volume: 0.7 });
  assert.equal(typeof engine.playPassByWhoosh, 'function');
  assert.doesNotThrow(() => engine.playPassByWhoosh(-0.8, 220));
  assert.doesNotThrow(() => engine.playPassByWhoosh(NaN, NaN));
  assert.doesNotThrow(() =>
    engine.updateTelemetry({
      rpm: 0.99,
      speedKmh: 332,
      gear: 8,
      throttle: 1.0,
      ersMode: 'deploy',
      active: true,
      paused: false,
    }),
  );
  assert.doesNotThrow(() => engine.dispose());
});

test('createWebSocketRelayTransport handles welcome, peer_join, targeted/broadcast actions, and peer_leave', async () => {
  const sent = [];
  let mockInstance = null;

  class MockWebSocket {
    constructor(url) {
      this.url = url;
      this.readyState = 1;
      this.listeners = new Map();
      mockInstance = this;
      queueMicrotask(() => {
        this._emit('message', {
          data: JSON.stringify({ type: 'welcome', peerId: 'self-1', peers: ['peer-a'] }),
        });
      });
    }
    addEventListener(type, cb) {
      if (!this.listeners.has(type)) this.listeners.set(type, new Set());
      this.listeners.get(type).add(cb);
    }
    send(payload) {
      sent.push(JSON.parse(payload));
    }
    close() {
      this.readyState = 3;
      this._emit('close', {});
    }
    _emit(type, ev) {
      const set = this.listeners.get(type);
      if (!set) return;
      for (const cb of set) cb(ev);
    }
  }

  const transport = await createWebSocketRelayTransport('ab12cd', {
    relayUrl: 'https://relay.example.workers.dev/',
    WebSocketImpl: MockWebSocket,
  });

  assert.equal(mockInstance.url, 'wss://relay.example.workers.dev/room/AB12CD');
  assert.equal(transport.selfId, 'self-1');
  assert.deepEqual(transport.getPeers(), ['peer-a']);
  assert.equal(transport.getConnectionInfo().mode, 'ws_relay');
  assert.equal(transport.getConnectionInfo().hasTurnRelay, true);

  const joined = [];
  const left = [];
  const received = [];
  transport.onPeerJoin((id) => joined.push(id));
  transport.onPeerLeave((id) => left.push(id));
  assert.deepEqual(joined, ['peer-a']);

  const [sendSnap, onSnap] = transport.makeAction('snap');
  onSnap((data, from) => received.push({ data, from }));

  // Broadcast & targeted action
  await sendSnap({ seq: 1 });
  await sendSnap({ seq: 2 }, 'peer-a');
  assert.deepEqual(sent[0], { type: 'action', name: 'snap', data: { seq: 1 } });
  assert.deepEqual(sent[1], { type: 'action', name: 'snap', data: { seq: 2 }, target: 'peer-a' });

  // Inbound peer_join, action, peer_leave
  mockInstance._emit('message', { data: JSON.stringify({ type: 'peer_join', peerId: 'peer-b' }) });
  mockInstance._emit('message', {
    data: JSON.stringify({ type: 'action', name: 'snap', from: 'peer-b', data: { seq: 9 } }),
  });
  mockInstance._emit('message', { data: JSON.stringify({ type: 'peer_leave', peerId: 'peer-a' }) });

  assert.deepEqual(joined, ['peer-a', 'peer-b']);
  assert.deepEqual(received, [{ data: { seq: 9 }, from: 'peer-b' }]);
  assert.deepEqual(left, ['peer-a']);
  assert.deepEqual(transport.getPeers(), ['peer-b']);

  transport.leave();
  assert.deepEqual(transport.getPeers(), []);
});

test('extrapolateSnapshot is bounded to <= 0.22s and produces zero NaN on malformed input', () => {
  const snap = {
    seq: 42,
    serverTime: 10,
    raceTime: 5,
    phase: 'racing',
    cars: [
      { id: 'c1', x: 0, z: 0, heading: 0, speed: 100, wheelRad: 1 },
      { id: 'c2', x: NaN, z: Infinity, heading: NaN, speed: NaN, wheelRad: NaN },
    ],
  };

  // Large dtSec must clamp strictly to 0.22s
  const ex = extrapolateSnapshot(snap, 5.0);
  assert.equal(ex.serverTime, 10.22);
  assert.equal(ex.raceTime, 5.22);
  assert.ok(Math.abs(ex.cars[0].z - 22) < 1e-6, `expected z=22, got ${ex.cars[0].z}`);
  assert.equal(Number.isFinite(ex.cars[0].x), true);
  assert.equal(Number.isFinite(ex.cars[0].wheelRad), true);

  // Malformed car fields must sanitize to finite numbers (zero NaN)
  const c2 = ex.cars[1];
  for (const field of ['x', 'z', 'heading', 'speed', 'wheelRad']) {
    assert.equal(Number.isFinite(c2[field]), true, `expected finite ${field}, got ${c2[field]}`);
  }

  // Negative dtSec clamps to 0
  const exZero = extrapolateSnapshot(snap, -1);
  assert.equal(exZero.cars[0].z, 0);
  assert.equal(exZero.serverTime, 10);
});

test('every key in DEFAULT_SETTINGS is mapped in SettingsModal TAB_DEFAULT_KEYS (zero dead settings)', () => {
  const modalSrc = fs.readFileSync(
    path.join(ROOT, 'src', 'game', 'hud', 'SettingsModal.jsx'),
    'utf8',
  );
  const blockMatch = modalSrc.match(/const\s+TAB_DEFAULT_KEYS\s*=\s*\{([\s\S]*?)\n\};/);
  assert.ok(blockMatch, 'Could not locate TAB_DEFAULT_KEYS in SettingsModal.jsx');

  const mappedKeys = new Set();
  for (const m of blockMatch[1].matchAll(/'([a-zA-Z0-9_]+)'/g)) {
    mappedKeys.add(m[1]);
  }

  const defaultKeys = Object.keys(DEFAULT_SETTINGS);
  const missing = defaultKeys.filter((k) => !mappedKeys.has(k));
  const extra = [...mappedKeys].filter((k) => !defaultKeys.includes(k));
  assert.deepEqual(missing, [], `DEFAULT_SETTINGS keys missing from TAB_DEFAULT_KEYS: ${missing.join(', ')}`);
  assert.deepEqual(extra, [], `Extra unknown keys in TAB_DEFAULT_KEYS: ${extra.join(', ')}`);

  // Confirm Step 20 settings normalize properly
  const norm = normalizeSettings({
    touchAutoGas: false,
    adaptiveDpr: false,
    showPerfOverlay: true,
    colorblindMode: true,
  });
  assert.equal(norm.touchAutoGas, false);
  assert.equal(norm.adaptiveDpr, false);
  assert.equal(norm.showPerfOverlay, true);
  assert.equal(norm.colorblindMode, true);
});

test('public/sw.js exists and implements stale-while-revalidate caching', () => {
  const swPath = path.join(ROOT, 'public', 'sw.js');
  assert.equal(fs.existsSync(swPath), true, 'public/sw.js must exist');
  const src = fs.readFileSync(swPath, 'utf8');
  assert.match(src, /caches\.open/);
  assert.match(src, /cache\.match/);
  assert.match(src, /cache\.put/);
  assert.match(src, /\/assets\//);
  assert.match(src, /\/data\//);
});
