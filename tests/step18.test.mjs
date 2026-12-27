import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  AD_CONSENT_STORAGE_KEY,
  PRIVACY_STORAGE_KEY,
  loadPrivacyAccepted,
  savePrivacyAccepted,
  needsPrivacyGate,
  updateGoogleConsent,
  clearAllLocalGameData,
} from '../src/game/ads/adService.js';
import { createSiteConfig } from '../src/game/config/siteConfig.js';
import {
  detectSupportProvider,
  getSupportInfo,
} from '../src/game/support/supportService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');

function createMockLocalStorage(initial = {}) {
  const store = new Map(Object.entries(initial));
  return {
    get length() {
      return store.size;
    },
    key(index) {
      return Array.from(store.keys())[index] ?? null;
    },
    getItem(key) {
      return store.has(key) ? store.get(key) : null;
    },
    setItem(key, value) {
      store.set(String(key), String(value));
    },
    removeItem(key) {
      store.delete(String(key));
    },
    clear() {
      store.clear();
    },
  };
}

describe('Step 18 — adService privacy helpers', () => {
  let originalLocalStorage;
  let originalWindow;

  beforeEach(() => {
    originalLocalStorage = globalThis.localStorage;
    originalWindow = globalThis.window;
    Object.defineProperty(globalThis, 'localStorage', {
      value: createMockLocalStorage(),
      configurable: true,
      writable: true,
    });
  });

  afterEach(() => {
    if (originalLocalStorage === undefined) {
      delete globalThis.localStorage;
    } else {
      Object.defineProperty(globalThis, 'localStorage', {
        value: originalLocalStorage,
        configurable: true,
        writable: true,
      });
    }
    if (originalWindow === undefined) {
      delete globalThis.window;
    } else {
      Object.defineProperty(globalThis, 'window', {
        value: originalWindow,
        configurable: true,
        writable: true,
      });
    }
  });

  it('exports PRIVACY_STORAGE_KEY as boxbox_privacy_policy_v1', () => {
    assert.equal(PRIVACY_STORAGE_KEY, 'boxbox_privacy_policy_v1');
  });

  it('loadPrivacyAccepted / savePrivacyAccepted round-trips correctly', () => {
    assert.equal(loadPrivacyAccepted(), false);
    assert.equal(savePrivacyAccepted(true), true);
    assert.equal(globalThis.localStorage.getItem(PRIVACY_STORAGE_KEY), 'true');
    assert.equal(loadPrivacyAccepted(), true);

    assert.equal(savePrivacyAccepted(false), false);
    assert.equal(globalThis.localStorage.getItem(PRIVACY_STORAGE_KEY), 'false');
    assert.equal(loadPrivacyAccepted(), false);

    globalThis.localStorage.setItem(PRIVACY_STORAGE_KEY, '1');
    assert.equal(loadPrivacyAccepted(), true);
  });

  it('needsPrivacyGate returns inverse of acceptance', () => {
    assert.equal(needsPrivacyGate(false), true);
    assert.equal(needsPrivacyGate(true), false);
    assert.equal(needsPrivacyGate(), true);
    savePrivacyAccepted(true);
    assert.equal(needsPrivacyGate(), false);
  });

  it('updateGoogleConsent is a safe no-op without window.gtag and calls gtag when present', () => {
    assert.doesNotThrow(() => updateGoogleConsent('accepted'));
    assert.doesNotThrow(() => updateGoogleConsent('declined'));

    const calls = [];
    Object.defineProperty(globalThis, 'window', {
      value: {
        localStorage: globalThis.localStorage,
        gtag: (...args) => calls.push(args),
      },
      configurable: true,
      writable: true,
    });

    updateGoogleConsent('accepted');
    updateGoogleConsent('declined');

    assert.equal(calls.length, 2);
    assert.deepEqual(calls[0], [
      'consent',
      'update',
      {
        ad_storage: 'granted',
        ad_user_data: 'granted',
        ad_personalization: 'granted',
        analytics_storage: 'granted',
      },
    ]);
    assert.deepEqual(calls[1], [
      'consent',
      'update',
      {
        ad_storage: 'denied',
        ad_user_data: 'denied',
        ad_personalization: 'denied',
        analytics_storage: 'denied',
      },
    ]);
  });

  it('clearAllLocalGameData removes boxbox_ keys and preserves unrelated keys', () => {
    globalThis.localStorage.setItem(AD_CONSENT_STORAGE_KEY, 'accepted');
    globalThis.localStorage.setItem(PRIVACY_STORAGE_KEY, 'true');
    globalThis.localStorage.setItem('boxbox_best_times_v1', '{}');
    globalThis.localStorage.setItem('other_app_key', 'keep-me');

    const removed = clearAllLocalGameData();
    assert.ok(removed.includes(AD_CONSENT_STORAGE_KEY));
    assert.ok(removed.includes(PRIVACY_STORAGE_KEY));
    assert.ok(removed.includes('boxbox_best_times_v1'));
    assert.equal(globalThis.localStorage.getItem(AD_CONSENT_STORAGE_KEY), null);
    assert.equal(globalThis.localStorage.getItem(PRIVACY_STORAGE_KEY), null);
    assert.equal(globalThis.localStorage.getItem('boxbox_best_times_v1'), null);
    assert.equal(globalThis.localStorage.getItem('other_app_key'), 'keep-me');
  });
});

describe('Step 18 — siteConfig support defaults & overrides', () => {
  it('defaults support.url to https://sociabuzz.com/rehuns and label to Support on SociaBuzz', () => {
    const cfg = createSiteConfig({});
    assert.equal(cfg.support.url, 'https://sociabuzz.com/rehuns');
    assert.equal(cfg.support.label, 'Support on SociaBuzz');
    assert.equal(cfg.support.globalUrl, '');
    assert.equal(cfg.support.globalLabel, '');
    assert.equal(cfg.features.hasSupport, true);
  });

  it('honors VITE_SUPPORT_URL override and exposes optional globalUrl/globalLabel', () => {
    const cfg = createSiteConfig({
      VITE_SUPPORT_URL: 'https://saweria.co/boxbox',
      VITE_SUPPORT_LABEL: 'Tip on Saweria',
      VITE_SUPPORT_GLOBAL_URL: 'https://ko-fi.com/boxbox',
      VITE_SUPPORT_GLOBAL_LABEL: 'Support on Ko-fi',
    });
    assert.equal(cfg.support.url, 'https://saweria.co/boxbox');
    assert.equal(cfg.support.label, 'Tip on Saweria');
    assert.equal(cfg.support.globalUrl, 'https://ko-fi.com/boxbox');
    assert.equal(cfg.support.globalLabel, 'Support on Ko-fi');
  });

  it('sanitizes invalid globalUrl to empty string', () => {
    const cfg = createSiteConfig({
      VITE_SUPPORT_GLOBAL_URL: 'javascript:alert(1)',
    });
    assert.equal(cfg.support.globalUrl, '');
  });
});

describe('Step 18 — supportService Indonesian providers', () => {
  it('detects sociabuzz.com', () => {
    const provider = detectSupportProvider('https://sociabuzz.com/rehuns');
    assert.equal(provider.id, 'sociabuzz');
    assert.equal(provider.name, 'SociaBuzz');
    assert.equal(provider.badge, 'SOCIABUZZ');
    assert.equal(provider.accentColor, '#10b981');
    assert.equal(provider.textColor, '#0e1319');
  });

  it('detects saweria.co', () => {
    const provider = detectSupportProvider('https://saweria.co/boxbox');
    assert.equal(provider.id, 'saweria');
    assert.equal(provider.name, 'Saweria');
    assert.equal(provider.badge, 'SAWERIA');
    assert.equal(provider.accentColor, '#f59e0b');
    assert.equal(provider.textColor, '#0e1319');
  });

  it('detects trakteer.id', () => {
    const provider = detectSupportProvider('https://trakteer.id/boxbox');
    assert.equal(provider.id, 'trakteer');
    assert.equal(provider.name, 'Trakteer');
    assert.equal(provider.badge, 'TRAKTEER');
    assert.equal(provider.accentColor, '#be1e2d');
    assert.equal(provider.textColor, '#ffffff');
  });

  it('getSupportInfo returns default SociaBuzz info plus global fields', () => {
    const cfg = createSiteConfig({});
    const info = getSupportInfo(cfg);
    assert.equal(info.configured, true);
    assert.equal(info.url, 'https://sociabuzz.com/rehuns');
    assert.equal(info.provider.id, 'sociabuzz');
    assert.equal(info.globalUrl, '');
    assert.equal(info.globalLabel, '');
  });
});

describe('Step 18 — public/_headers CSP', () => {
  it('contains Content-Security-Policy header without unsafe-eval', () => {
    const headersPath = path.join(REPO_ROOT, 'public', '_headers');
    const content = fs.readFileSync(headersPath, 'utf8');
    assert.match(content, /^\s*Content-Security-Policy:\s+/m);
    assert.doesNotMatch(content, /'unsafe-eval'/);
    assert.match(content, /default-src 'self'/);
    assert.match(content, /pagead2\.googlesyndication\.com/);
  });
});
