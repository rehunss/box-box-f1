import { SITE_CONFIG } from '../config/siteConfig.js';

export const AD_CONSENT_STORAGE_KEY = 'boxbox_ad_consent_v1';

export const AD_SLOT_SPECS = Object.freeze({
  'landing-footer': Object.freeze({
    id: 'landing-footer',
    screen: 'landing',
    desktop: Object.freeze({ width: 728, height: 90 }),
    mobile: Object.freeze({ width: 320, height: 50 }),
    slotKey: 'landing',
  }),
  'lobby-banner': Object.freeze({
    id: 'lobby-banner',
    screen: 'lobby',
    desktop: Object.freeze({ width: 468, height: 60 }),
    mobile: Object.freeze({ width: 320, height: 50 }),
    slotKey: 'lobby',
  }),
  'finish-banner': Object.freeze({
    id: 'finish-banner',
    screen: 'finish',
    desktop: Object.freeze({ width: 728, height: 90 }),
    mobile: Object.freeze({ width: 320, height: 50 }),
    slotKey: 'finish',
  }),
});

const VALID_CONSENTS = new Set(['accepted', 'declined', 'unset']);

function getSafeStorage() {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
    if (typeof globalThis !== 'undefined' && globalThis.localStorage) {
      return globalThis.localStorage;
    }
  } catch {
    // Ignore storage access errors
  }
  return null;
}

export function loadAdConsent() {
  const storage = getSafeStorage();
  if (!storage) return 'unset';
  try {
    const val = storage.getItem(AD_CONSENT_STORAGE_KEY);
    return VALID_CONSENTS.has(val) ? val : 'unset';
  } catch {
    return 'unset';
  }
}

export function saveAdConsent(value) {
  const normalized = VALID_CONSENTS.has(value) ? value : 'unset';
  const storage = getSafeStorage();
  if (storage) {
    try {
      storage.setItem(AD_CONSENT_STORAGE_KEY, normalized);
    } catch {
      // Ignore quota errors
    }
  }
  return normalized;
}

export function shouldRenderAdSlot(
  slotId,
  { config = SITE_CONFIG, screen = 'landing', consent = 'unset' } = {},
) {
  if (screen === 'race' || screen === 'tutorial') return false;
  const spec = AD_SLOT_SPECS[slotId];
  if (!spec) return false;

  const mode = config?.ads?.mode || 'off';
  if (mode === 'off') return false;
  if (mode === 'placeholder' || mode === 'custom') return true;
  if (mode === 'adsense') {
    if (consent !== 'accepted') return false;
    const client = config?.ads?.adsenseClient || '';
    const slot = config?.ads?.slots?.[spec.slotKey] || '';
    return Boolean(client && slot);
  }
  return false;
}

export function needsAdConsentBanner(config = SITE_CONFIG, consent = 'unset') {
  return config?.ads?.mode === 'adsense' && consent === 'unset';
}
