const VALID_ADS_MODES = new Set(['off', 'placeholder', 'adsense', 'custom']);

function deepFreeze(obj) {
  if (!obj || typeof obj !== 'object' || Object.isFrozen(obj)) return obj;
  Object.freeze(obj);
  for (const value of Object.values(obj)) {
    deepFreeze(value);
  }
  return obj;
}

export function sanitizeHttpUrl(raw) {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
    return parsed.href;
  } catch {
    return '';
  }
}

export function sanitizeRelayUrl(raw) {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') {
      parsed.protocol = 'wss:';
    } else if (parsed.protocol !== 'wss:' && parsed.protocol !== 'ws:') {
      return '';
    }
    return parsed.href.replace(/\/+$/, '');
  } catch {
    return '';
  }
}

const DEFAULT_RELAY_URL = 'wss://box-box-relay.mraihanr0511.workers.dev';

export function normalizeAdsMode(raw) {
  if (typeof raw !== 'string') return 'off';
  const normalized = raw.trim().toLowerCase();
  return VALID_ADS_MODES.has(normalized) ? normalized : 'off';
}

export function parseTurnIceServers(env = {}) {
  const rawUrls = typeof env?.VITE_TURN_URLS === 'string' ? env.VITE_TURN_URLS : '';
  if (!rawUrls.trim()) return [];
  const urls = rawUrls
    .split(',')
    .map((entry) => entry.trim())
    .filter((entry) => /^(turns?|stuns?):/i.test(entry));
  if (!urls.length) return [];

  const username = typeof env?.VITE_TURN_USERNAME === 'string' ? env.VITE_TURN_USERNAME.trim() : '';
  const credential = typeof env?.VITE_TURN_CREDENTIAL === 'string' ? env.VITE_TURN_CREDENTIAL.trim() : '';

  const server = {
    urls,
    ...(username ? { username } : {}),
    ...(credential ? { credential } : {}),
  };
  return [server];
}

export function createSiteConfig(env = {}) {
  const src = env && typeof env === 'object' ? env : {};
  const defaultVersion = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '0.13.0';

  const name = (typeof src.VITE_APP_NAME === 'string' && src.VITE_APP_NAME.trim())
    ? src.VITE_APP_NAME.trim()
    : 'BOX BOX';
  const version = (typeof src.VITE_APP_VERSION === 'string' && src.VITE_APP_VERSION.trim())
    ? src.VITE_APP_VERSION.trim()
    : defaultVersion;
  const siteUrl = sanitizeHttpUrl(src.VITE_SITE_URL);
  const basePath = (typeof src.VITE_BASE_PATH === 'string' && src.VITE_BASE_PATH.trim())
    ? src.VITE_BASE_PATH.trim()
    : './';

  const turnIceServers = parseTurnIceServers(src);
  const relayUrl = sanitizeRelayUrl(src.VITE_MP_RELAY_URL) || DEFAULT_RELAY_URL;

  const feedbackEndpoint = sanitizeHttpUrl(src.VITE_FEEDBACK_ENDPOINT);
  const feedbackUrl = sanitizeHttpUrl(src.VITE_FEEDBACK_URL);

  const supportUrl = sanitizeHttpUrl(src.VITE_SUPPORT_URL) || 'https://sociabuzz.com/rehuns';
  const supportLabel = (typeof src.VITE_SUPPORT_LABEL === 'string' && src.VITE_SUPPORT_LABEL.trim())
    ? src.VITE_SUPPORT_LABEL.trim()
    : 'Support on SociaBuzz';
  const supportGlobalUrl = sanitizeHttpUrl(src.VITE_SUPPORT_GLOBAL_URL);
  const supportGlobalLabel = (typeof src.VITE_SUPPORT_GLOBAL_LABEL === 'string' && src.VITE_SUPPORT_GLOBAL_LABEL.trim())
    ? src.VITE_SUPPORT_GLOBAL_LABEL.trim()
    : '';

  const adsMode = normalizeAdsMode(src.VITE_ADS_MODE);
  const adsenseClient = typeof src.VITE_ADSENSE_CLIENT === 'string' ? src.VITE_ADSENSE_CLIENT.trim() : '';
  const slotLanding = typeof src.VITE_ADSENSE_SLOT_LANDING === 'string' ? src.VITE_ADSENSE_SLOT_LANDING.trim() : '';
  const slotLobby = typeof src.VITE_ADSENSE_SLOT_LOBBY === 'string' ? src.VITE_ADSENSE_SLOT_LOBBY.trim() : '';
  const slotFinish = typeof src.VITE_ADSENSE_SLOT_FINISH === 'string' ? src.VITE_ADSENSE_SLOT_FINISH.trim() : '';

  const hasTurnRelay = turnIceServers.length > 0;
  const hasFeedback = Boolean(feedbackEndpoint || feedbackUrl);
  const hasSupport = Boolean(supportUrl);
  const hasAds = adsMode !== 'off';

  return deepFreeze({
    app: {
      name,
      version,
      siteUrl,
      basePath,
    },
    multiplayer: {
      turnIceServers,
      relayUrl,
    },
    feedback: {
      endpoint: feedbackEndpoint,
      url: feedbackUrl,
    },
    support: {
      url: supportUrl,
      label: supportLabel,
      globalUrl: supportGlobalUrl,
      globalLabel: supportGlobalLabel,
    },
    ads: {
      mode: adsMode,
      adsenseClient,
      slots: {
        landing: slotLanding,
        lobby: slotLobby,
        finish: slotFinish,
      },
    },
    features: {
      hasTurnRelay,
      hasFeedback,
      hasSupport,
      hasAds,
    },
  });
}

const runtimeEnv = (typeof import.meta !== 'undefined' && import.meta.env) ? import.meta.env : {};
export const SITE_CONFIG = createSiteConfig(runtimeEnv);
