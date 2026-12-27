import test from 'node:test';
import assert from 'node:assert/strict';

import {
  DEFAULT_GITHUB_ISSUES_URL,
  FEEDBACK_COOLDOWN_MS,
  FEEDBACK_CATEGORIES,
  collectDiagnostics,
  formatFeedbackText,
  buildFeedbackPayload,
  buildExternalFeedbackUrl,
  submitFeedback,
} from '../src/game/feedback/feedbackService.js';
import { createSiteConfig } from '../src/game/config/siteConfig.js';

test('Step 15 — validation, character caps & category normalization', () => {
  assert.equal(FEEDBACK_CATEGORIES.length, 5);

  const shortRes = buildFeedbackPayload({ category: 'bug', message: ' hi ' });
  assert.equal(shortRes.ok, false);
  assert.equal(shortRes.code, 'MESSAGE_TOO_SHORT');
  assert.equal(shortRes.error, 'Please write at least 5 characters.');

  const longMsg = 'A'.repeat(2000);
  const longContact = 'x'.repeat(200);
  const diag = { appVersion: '0.13.0', physicsMode: 'realistic' };
  const built = buildFeedbackPayload({
    category: 'UNKNOWN_CAT',
    message: longMsg,
    contact: longContact,
    includeDiagnostics: false,
    diagnostics: diag,
  });

  assert.equal(built.ok, true);
  assert.equal(built.payload.category, 'other');
  assert.equal(built.payload.message.length, 1500);
  assert.equal(built.payload.contact.length, 120);
  assert.equal(built.payload.includeDiagnostics, false);
  assert.equal(built.payload.diagnostics, null);
});

test('Step 15 — Node-safe collectDiagnostics & formatFeedbackText', () => {
  const diag = collectDiagnostics({
    appVersion: '0.13.0',
    physicsMode: 'realistic',
    screen: 'race',
    glyphFamily: 'xbox',
    viewport: '1280x720',
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
  });

  assert.equal(diag.appVersion, '0.13.0');
  assert.equal(diag.physicsMode, 'realistic');
  assert.equal(diag.screen, 'race');
  assert.equal(diag.glyphFamily, 'xbox');
  assert.equal(diag.viewport, '1280x720');
  assert.equal(diag.platform, 'windows');
  assert.ok(typeof diag.timestamp === 'string' && diag.timestamp.length > 10);

  const withDiag = formatFeedbackText({
    category: 'bug',
    message: 'Pit wall bollard looks slightly shiny.',
    contact: '@racer',
    includeDiagnostics: true,
    diagnostics: diag,
  });
  assert.ok(withDiag.includes('BUG'));
  assert.ok(withDiag.includes('Pit wall bollard looks slightly shiny.'));
  assert.ok(withDiag.includes('Contact: @racer'));
  assert.ok(withDiag.includes('--- Diagnostics ---'));
  assert.ok(withDiag.includes('v0.13.0'));

  const withoutDiag = formatFeedbackText({
    category: 'track',
    message: 'Please add Spa next season!',
    includeDiagnostics: false,
    diagnostics: diag,
  });
  assert.equal(withoutDiag.includes('--- Diagnostics ---'), false);
});

test('Step 15 — 15s cooldown & mocked Formspree endpoint POST', async () => {
  const cfg = createSiteConfig({
    VITE_FEEDBACK_ENDPOINT: 'https://formspree.io/f/test1234',
  });

  const cooldownRes = await submitFeedback(
    { category: 'bug', message: 'Sending way too quickly!' },
    { config: cfg, nowMs: 25000, lastSubmittedMs: 18000, cooldownMs: FEEDBACK_COOLDOWN_MS },
  );
  assert.equal(cooldownRes.ok, false);
  assert.equal(cooldownRes.code, 'COOLDOWN');
  assert.equal(cooldownRes.retryAfterSec, 8);

  let capturedUrl = null;
  let capturedInit = null;
  const mockFetch = async (url, init) => {
    capturedUrl = url;
    capturedInit = init;
    return { ok: true, status: 200 };
  };

  const diag = collectDiagnostics({ appVersion: '0.13.0', viewport: '1280x720' });
  const okRes = await submitFeedback(
    {
      category: 'balance',
      message: 'Medium tyres feel great through Maggotts!',
      contact: 'driver@example.com',
      includeDiagnostics: true,
      diagnostics: diag,
    },
    { config: cfg, fetchImpl: mockFetch, nowMs: 40000, lastSubmittedMs: 18000 },
  );

  assert.equal(okRes.ok, true);
  assert.equal(okRes.mode, 'endpoint');
  assert.equal(okRes.status, 200);
  assert.equal(okRes.submittedAt, 40000);
  assert.equal(capturedUrl, 'https://formspree.io/f/test1234');
  assert.equal(capturedInit.method, 'POST');
  assert.equal(capturedInit.headers.Accept, 'application/json');
  assert.equal(capturedInit.headers['Content-Type'], 'application/json');

  const body = JSON.parse(capturedInit.body);
  assert.equal(body.source, 'box-box-web');
  assert.equal(body.category, 'balance');
  assert.equal(body.contact, 'driver@example.com');
  assert.equal(body.diagnostics.viewport, '1280x720');
});

test('Step 15 — HTTP 500 error handling', async () => {
  const cfg = createSiteConfig({
    VITE_FEEDBACK_ENDPOINT: 'https://formspree.io/f/fail500',
  });
  const res = await submitFeedback(
    { category: 'bug', message: 'Testing server failure path.' },
    {
      config: cfg,
      fetchImpl: async () => ({ ok: false, status: 500 }),
      nowMs: 50000,
    },
  );
  assert.equal(res.ok, false);
  assert.equal(res.code, 'HTTP_ERROR');
  assert.equal(res.status, 500);
});

test('Step 15 — external URL & zero-config GitHub Issue prefill fallback', async () => {
  const extCfg = createSiteConfig({
    VITE_FEEDBACK_URL: 'https://tally.so/r/boxbox-demo',
  });
  const extRes = await submitFeedback(
    { category: 'track', message: 'Monza would be awesome for slipstream battles!' },
    { config: extCfg, nowMs: 1000 },
  );
  assert.equal(extRes.ok, true);
  assert.equal(extRes.mode, 'external');
  assert.equal(extRes.url, 'https://tally.so/r/boxbox-demo');

  const defaultCfg = createSiteConfig({});
  const ghRes = await submitFeedback(
    {
      category: 'bug',
      message: 'Rearwing camera vibration at Stowe corner.',
      includeDiagnostics: true,
      diagnostics: collectDiagnostics({ appVersion: '0.13.0', viewport: '1280x720' }),
    },
    { config: defaultCfg, nowMs: 2000 },
  );
  assert.equal(ghRes.ok, true);
  assert.equal(ghRes.mode, 'github_issue');
  assert.ok(ghRes.url.startsWith(DEFAULT_GITHUB_ISSUES_URL));
  assert.ok(ghRes.url.includes('title='));
  assert.ok(ghRes.url.includes('body='));

  const longUrl = buildExternalFeedbackUrl(DEFAULT_GITHUB_ISSUES_URL, {
    category: 'bug',
    message: 'Z'.repeat(1500),
    includeDiagnostics: true,
    diagnostics: collectDiagnostics({ appVersion: '0.13.0' }),
  });
  assert.ok(longUrl.length <= 1820, `Expected capped GitHub URL, got ${longUrl.length}`);
});
