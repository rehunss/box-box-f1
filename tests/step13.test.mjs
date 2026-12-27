import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  createSiteConfig,
  sanitizeHttpUrl,
  normalizeAdsMode,
  parseTurnIceServers,
  SITE_CONFIG,
} from '../src/game/config/siteConfig.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

function readProjectFile(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

test('Step 13 — siteConfig defaults & deeply frozen structure', () => {
  const cfg = createSiteConfig({});

  assert.equal(cfg.app.name, 'BOX BOX');
  assert.equal(cfg.app.basePath, './');
  assert.equal(typeof cfg.app.version, 'string');
  assert.ok(cfg.app.version.length > 0);
  assert.equal(cfg.ads.mode, 'off');

  assert.equal(cfg.features.hasTurnRelay, false);
  assert.equal(cfg.features.hasFeedback, false);
  assert.equal(cfg.features.hasSupport, true);
  assert.equal(cfg.support.url, 'https://sociabuzz.com/rehuns');
  assert.equal(cfg.features.hasAds, false);

  assert.deepEqual(cfg.multiplayer.turnIceServers, []);

  assert.equal(Object.isFrozen(cfg), true, 'root config must be frozen');
  assert.equal(Object.isFrozen(cfg.app), true, 'cfg.app must be frozen');
  assert.equal(Object.isFrozen(cfg.multiplayer), true, 'cfg.multiplayer must be frozen');
  assert.equal(Object.isFrozen(cfg.feedback), true, 'cfg.feedback must be frozen');
  assert.equal(Object.isFrozen(cfg.support), true, 'cfg.support must be frozen');
  assert.equal(Object.isFrozen(cfg.ads), true, 'cfg.ads must be frozen');
  assert.equal(Object.isFrozen(cfg.ads.slots), true, 'cfg.ads.slots must be frozen');
  assert.equal(Object.isFrozen(cfg.features), true, 'cfg.features must be frozen');

  assert.ok(SITE_CONFIG && typeof SITE_CONFIG === 'object');
  assert.equal(Object.isFrozen(SITE_CONFIG), true, 'SITE_CONFIG must be frozen');
});

test('Step 13 — siteConfig URL sanitization, ads mode normalization & feature flags', () => {
  assert.equal(
    sanitizeHttpUrl('  https://buymeacoffee.com/boxbox  '),
    'https://buymeacoffee.com/boxbox',
  );
  assert.equal(
    sanitizeHttpUrl('http://example.com/feedback'),
    'http://example.com/feedback',
  );
  assert.equal(sanitizeHttpUrl('javascript:alert(1)'), '');
  assert.equal(sanitizeHttpUrl('data:text/html,hi'), '');
  assert.equal(sanitizeHttpUrl('ftp://example.com'), '');
  assert.equal(sanitizeHttpUrl('not a valid url'), '');
  assert.equal(sanitizeHttpUrl(''), '');
  assert.equal(sanitizeHttpUrl(null), '');

  assert.equal(normalizeAdsMode('ADSENSE'), 'adsense');
  assert.equal(normalizeAdsMode('  placeholder '), 'placeholder');
  assert.equal(normalizeAdsMode('custom'), 'custom');
  assert.equal(normalizeAdsMode('off'), 'off');
  assert.equal(normalizeAdsMode('banner-popups'), 'off');
  assert.equal(normalizeAdsMode(''), 'off');

  const cfg = createSiteConfig({
    VITE_FEEDBACK_ENDPOINT: 'https://api.example.com/feedback',
    VITE_FEEDBACK_URL: 'https://example.com/form',
    VITE_SUPPORT_URL: 'https://buymeacoffee.com/boxbox',
    VITE_SUPPORT_LABEL: 'Fuel the Pit Crew',
    VITE_ADS_MODE: 'ADSENSE',
    VITE_ADSENSE_CLIENT: 'ca-pub-1234567890',
    VITE_ADSENSE_SLOT_LANDING: '111',
    VITE_ADSENSE_SLOT_LOBBY: '222',
    VITE_ADSENSE_SLOT_FINISH: '333',
  });

  assert.equal(cfg.features.hasFeedback, true);
  assert.equal(cfg.features.hasSupport, true);
  assert.equal(cfg.features.hasAds, true);
  assert.equal(cfg.support.label, 'Fuel the Pit Crew');
  assert.equal(cfg.ads.mode, 'adsense');
  assert.equal(cfg.ads.slots.landing, '111');
  assert.equal(cfg.ads.slots.lobby, '222');
  assert.equal(cfg.ads.slots.finish, '333');
});

test('Step 13 — siteConfig TURN ICE server parsing & hasTurnRelay feature flag', () => {
  const parsed = parseTurnIceServers({
    VITE_TURN_URLS:
      'turn:relay.example.com:3478, turns:relay.example.com:5349, stun:stun.l.google.com:19302, http://bogus.example.com, ftp://bad',
    VITE_TURN_USERNAME: 'pitcrew',
    VITE_TURN_CREDENTIAL: 'secret-token',
  });

  assert.equal(parsed.length, 1);
  assert.deepEqual(parsed[0].urls, [
    'turn:relay.example.com:3478',
    'turns:relay.example.com:5349',
    'stun:stun.l.google.com:19302',
  ]);
  assert.equal(parsed[0].username, 'pitcrew');
  assert.equal(parsed[0].credential, 'secret-token');

  const cfg = createSiteConfig({
    VITE_TURN_URLS: 'turn:relay.example.com:3478, invalid://foo',
    VITE_TURN_USERNAME: 'u',
    VITE_TURN_CREDENTIAL: 'p',
  });
  assert.equal(cfg.features.hasTurnRelay, true);
  assert.deepEqual(cfg.multiplayer.turnIceServers[0].urls, ['turn:relay.example.com:3478']);

  const empty = parseTurnIceServers({ VITE_TURN_URLS: 'http://nope.example.com, , ' });
  assert.deepEqual(empty, []);
});

test('Step 13 — static deployment & hygiene files integrity', () => {
  const gitignore = readProjectFile('.gitignore');
  for (const entry of ['node_modules/', 'dist/', '.env', '.env.local']) {
    assert.ok(gitignore.includes(entry), `.gitignore must ignore ${entry}`);
  }

  const envExample = readProjectFile('.env.example');
  const requiredKeys = [
    'VITE_APP_NAME',
    'VITE_APP_VERSION',
    'VITE_SITE_URL',
    'VITE_BASE_PATH',
    'VITE_TURN_URLS',
    'VITE_TURN_USERNAME',
    'VITE_TURN_CREDENTIAL',
    'VITE_FEEDBACK_ENDPOINT',
    'VITE_FEEDBACK_URL',
    'VITE_SUPPORT_URL',
    'VITE_SUPPORT_LABEL',
    'VITE_ADS_MODE',
    'VITE_ADSENSE_CLIENT',
    'VITE_ADSENSE_SLOT_LANDING',
    'VITE_ADSENSE_SLOT_LOBBY',
    'VITE_ADSENSE_SLOT_FINISH',
  ];
  for (const key of requiredKeys) {
    assert.ok(envExample.includes(`${key}=`), `.env.example must document ${key}`);
  }

  const manifestRaw = readProjectFile('public/manifest.webmanifest');
  const manifest = JSON.parse(manifestRaw);
  assert.equal(manifest.short_name, 'BOX BOX');
  assert.equal(manifest.display, 'standalone');
  assert.ok(Array.isArray(manifest.icons) && manifest.icons.length > 0);

  const headers = readProjectFile('public/_headers');
  assert.ok(headers.includes('X-Content-Type-Options: nosniff'), '_headers missing nosniff');
  assert.ok(headers.includes('/assets/*') && headers.includes('immutable'), '_headers missing immutable rule for /assets/*');
  assert.ok(headers.includes('/index.html') && headers.includes('must-revalidate'), '_headers missing must-revalidate for /index.html');
  assert.equal(headers.includes('gamepad=()'), false, '_headers must NOT block gamepad');
  assert.equal(headers.includes('hid=()'), false, '_headers must NOT block hid');

  const robots = readProjectFile('public/robots.txt');
  assert.ok(robots.includes('User-agent: *'), 'robots.txt missing User-agent');
  assert.ok(robots.includes('Allow: /'), 'robots.txt missing Allow: /');

  const deploy = readProjectFile('DEPLOY.md');
  assert.ok(deploy.includes('Cloudflare Pages'), 'DEPLOY.md must mention Cloudflare Pages');
});

test('Step 13 — index.html production SEO, Open Graph, Twitter & PWA metadata', () => {
  const html = readProjectFile('index.html');

  assert.ok(
    html.includes('<title>BOX BOX — Browser Formula 1 Racing</title>'),
    'index.html missing production title',
  );
  assert.ok(html.includes('og:title'), 'index.html missing og:title');
  assert.ok(html.includes('og:image'), 'index.html missing og:image');
  assert.ok(html.includes('twitter:card'), 'index.html missing twitter:card');
  assert.ok(html.includes('manifest.webmanifest'), 'index.html missing manifest link');
  assert.ok(html.includes('viewport-fit=cover'), 'index.html missing viewport-fit=cover');
});
