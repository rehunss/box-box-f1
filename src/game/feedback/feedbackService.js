import { SITE_CONFIG, sanitizeHttpUrl } from '../config/siteConfig.js';

export const DEFAULT_GITHUB_ISSUES_URL =
  'https://github.com/rehunss/box-box-f1/issues/new';

export const FEEDBACK_COOLDOWN_MS = 15000;

export const FEEDBACK_CATEGORIES = Object.freeze([
  Object.freeze({ id: 'bug', label: 'BUG' }),
  Object.freeze({ id: 'balance', label: 'BALANCE' }),
  Object.freeze({ id: 'track', label: 'TRACK IDEA' }),
  Object.freeze({ id: 'multiplayer', label: 'MULTIPLAYER' }),
  Object.freeze({ id: 'other', label: 'OTHER' }),
]);

const VALID_CATEGORY_IDS = new Set(FEEDBACK_CATEGORIES.map((c) => c.id));
const MAX_MESSAGE_LEN = 1500;
const MAX_CONTACT_LEN = 120;
const MAX_GITHUB_URL_LEN = 1800;

function detectPlatform(userAgent) {
  const ua = String(userAgent || '').toLowerCase();
  if (!ua) return 'unknown';
  if (ua.includes('iphone') || ua.includes('ipad') || ua.includes('ipod')) return 'ios';
  if (ua.includes('android')) return 'android';
  if (ua.includes('windows')) return 'windows';
  if (ua.includes('mac os') || ua.includes('macintosh')) return 'macos';
  if (ua.includes('linux')) return 'linux';
  return 'web';
}

export function collectDiagnostics({
  appVersion,
  physicsMode = 'arcade',
  screen = 'landing',
  glyphFamily = 'keyboard',
  viewport,
  userAgent,
} = {}) {
  const safeVersion =
    typeof appVersion === 'string' && appVersion.trim()
      ? appVersion.trim()
      : SITE_CONFIG?.app?.version || '0.13.0';

  const hasWindow = typeof window !== 'undefined';
  const hasNavigator = typeof navigator !== 'undefined';

  const safeViewport =
    typeof viewport === 'string' && viewport.trim()
      ? viewport.trim()
      : hasWindow
        ? `${window.innerWidth}x${window.innerHeight}`
        : 'unknown';

  const ua =
    typeof userAgent === 'string'
      ? userAgent
      : hasNavigator
        ? navigator.userAgent
        : '';

  return {
    appVersion: safeVersion,
    physicsMode: physicsMode === 'realistic' ? 'realistic' : 'arcade',
    screen: String(screen || 'landing'),
    glyphFamily: String(glyphFamily || 'keyboard'),
    viewport: safeViewport,
    platform: detectPlatform(ua),
    timestamp: new Date().toISOString(),
  };
}

export function formatFeedbackText(payload = {}) {
  const category = VALID_CATEGORY_IDS.has(payload.category)
    ? payload.category.toUpperCase()
    : 'OTHER';
  const message = String(payload.message || '').trim();
  const contact = String(payload.contact || '').trim();

  const lines = [
    `[BOX BOX Feedback — ${category}]`,
    '',
    message,
  ];

  if (contact) {
    lines.push('', `Contact: ${contact}`);
  }

  if (payload.includeDiagnostics && payload.diagnostics) {
    const d = payload.diagnostics;
    lines.push(
      '',
      '--- Diagnostics ---',
      `Version: v${d.appVersion || '0.13.0'}`,
      `Mode: ${d.physicsMode || 'arcade'}`,
      `Screen: ${d.screen || 'unknown'}`,
      `Controls: ${d.glyphFamily || 'keyboard'}`,
      `Viewport: ${d.viewport || 'unknown'}`,
      `Platform: ${d.platform || 'unknown'}`,
      `Timestamp: ${d.timestamp || ''}`,
    );
  }

  return lines.join('\n');
}

export function buildFeedbackPayload({
  category = 'other',
  message = '',
  contact = '',
  includeDiagnostics = true,
  diagnostics = null,
} = {}) {
  const normalizedCategory = String(category || '').trim().toLowerCase();
  const safeCategory = VALID_CATEGORY_IDS.has(normalizedCategory)
    ? normalizedCategory
    : 'other';

  const trimmedMessage = String(message ?? '').trim();
  if (trimmedMessage.length < 5) {
    return {
      ok: false,
      code: 'MESSAGE_TOO_SHORT',
      error: 'Please write at least 5 characters.',
    };
  }

  const safeMessage = trimmedMessage.slice(0, MAX_MESSAGE_LEN);
  const safeContact = String(contact ?? '').trim().slice(0, MAX_CONTACT_LEN);
  const includeDiag = Boolean(includeDiagnostics);
  const safeDiag = includeDiag ? diagnostics : null;

  const payload = {
    category: safeCategory,
    message: safeMessage,
    contact: safeContact,
    includeDiagnostics: includeDiag,
    diagnostics: safeDiag,
  };

  return {
    ok: true,
    payload,
    text: formatFeedbackText(payload),
  };
}

export function buildExternalFeedbackUrl(baseUrl, payload = {}) {
  const sanitized = sanitizeHttpUrl(baseUrl) || DEFAULT_GITHUB_ISSUES_URL;

  try {
    const parsed = new URL(sanitized);
    const isGithubNewIssue =
      parsed.hostname.toLowerCase().endsWith('github.com') &&
      parsed.pathname.includes('/issues/new');

    if (!isGithubNewIssue) {
      return parsed.href;
    }

    const catLabel = (
      FEEDBACK_CATEGORIES.find((c) => c.id === payload.category)?.label || 'OTHER'
    ).toUpperCase();
    const snippet = String(payload.message || '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 64);
    const title = `[${catLabel}] ${snippet || 'Player feedback'}`;
    parsed.searchParams.set('title', title);

    const fullBody = formatFeedbackText(payload);
    parsed.searchParams.set('body', fullBody);

    let href = parsed.href;
    if (href.length > MAX_GITHUB_URL_LEN) {
      const excess = href.length - MAX_GITHUB_URL_LEN;
      const trimmedBody = fullBody.slice(0, Math.max(80, fullBody.length - excess - 24));
      parsed.searchParams.set('body', `${trimmedBody}\n...(truncated)`);
      href = parsed.href;
    }
    return href;
  } catch {
    return DEFAULT_GITHUB_ISSUES_URL;
  }
}

export async function submitFeedback(rawInput = {}, options = {}) {
  const {
    config = SITE_CONFIG,
    fetchImpl = globalThis.fetch,
    nowMs = Date.now(),
    lastSubmittedMs = 0,
    cooldownMs = FEEDBACK_COOLDOWN_MS,
  } = options;

  if (lastSubmittedMs > 0 && cooldownMs > 0) {
    const elapsed = nowMs - lastSubmittedMs;
    if (elapsed >= 0 && elapsed < cooldownMs) {
      const retryAfterSec = Math.max(1, Math.ceil((cooldownMs - elapsed) / 1000));
      return {
        ok: false,
        code: 'COOLDOWN',
        retryAfterSec,
        error: `Please wait ${retryAfterSec}s before sending more feedback.`,
      };
    }
  }

  const built = buildFeedbackPayload(rawInput);
  if (!built.ok) {
    return built;
  }

  const endpoint = sanitizeHttpUrl(config?.feedback?.endpoint || '');
  if (endpoint) {
    if (typeof fetchImpl !== 'function') {
      return {
        ok: false,
        code: 'HTTP_ERROR',
        status: 0,
        error: 'Network fetch is unavailable in this environment.',
      };
    }
    try {
      const res = await fetchImpl(endpoint, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          category: built.payload.category,
          message: built.payload.message,
          contact: built.payload.contact,
          diagnostics: built.payload.diagnostics,
          source: 'box-box-web',
        }),
      });

      if (!res?.ok) {
        return {
          ok: false,
          code: 'HTTP_ERROR',
          status: res?.status ?? 0,
          error: `Feedback server returned HTTP ${res?.status ?? 'error'}.`,
        };
      }

      return {
        ok: true,
        mode: 'endpoint',
        status: res.status,
        submittedAt: nowMs,
      };
    } catch (err) {
      return {
        ok: false,
        code: 'HTTP_ERROR',
        status: 0,
        error: err?.message || 'Network error while sending feedback.',
      };
    }
  }

  const externalUrl = sanitizeHttpUrl(config?.feedback?.url || '');
  if (externalUrl) {
    return {
      ok: true,
      mode: 'external',
      url: buildExternalFeedbackUrl(externalUrl, built.payload),
      text: built.text,
      submittedAt: nowMs,
    };
  }

  return {
    ok: true,
    mode: 'github_issue',
    url: buildExternalFeedbackUrl(DEFAULT_GITHUB_ISSUES_URL, built.payload),
    text: built.text,
    submittedAt: nowMs,
  };
}
