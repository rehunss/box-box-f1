import { SITE_CONFIG, sanitizeHttpUrl } from '../config/siteConfig.js';

export const DEFAULT_SUPPORT_LABEL = 'Support on SociaBuzz';

export function detectSupportProvider(rawUrl) {
  const clean = sanitizeHttpUrl(rawUrl);
  if (!clean) {
    return Object.freeze({
      id: 'unconfigured',
      name: 'Buy Me a Coffee',
      accentColor: '#ffdd00',
      textColor: '#0e1319',
      badge: 'SETUP READY',
    });
  }

  try {
    const parsed = new URL(clean);
    const host = parsed.hostname.toLowerCase();
    const path = parsed.pathname.toLowerCase();

    if (host === 'sociabuzz.com' || host.endsWith('.sociabuzz.com')) {
      return Object.freeze({
        id: 'sociabuzz',
        name: 'SociaBuzz',
        accentColor: '#10b981',
        textColor: '#0e1319',
        badge: 'SOCIABUZZ',
      });
    }
    if (host === 'saweria.co' || host.endsWith('.saweria.co')) {
      return Object.freeze({
        id: 'saweria',
        name: 'Saweria',
        accentColor: '#f59e0b',
        textColor: '#0e1319',
        badge: 'SAWERIA',
      });
    }
    if (host === 'trakteer.id' || host.endsWith('.trakteer.id')) {
      return Object.freeze({
        id: 'trakteer',
        name: 'Trakteer',
        accentColor: '#be1e2d',
        textColor: '#ffffff',
        badge: 'TRAKTEER',
      });
    }
    if (host === 'buymeacoffee.com' || host.endsWith('.buymeacoffee.com')) {
      return Object.freeze({
        id: 'buymeacoffee',
        name: 'Buy Me a Coffee',
        accentColor: '#ffdd00',
        textColor: '#0e1319',
        badge: 'BUY ME A COFFEE',
      });
    }
    if (host === 'ko-fi.com' || host.endsWith('.ko-fi.com')) {
      return Object.freeze({
        id: 'kofi',
        name: 'Ko-fi',
        accentColor: '#29abe0',
        textColor: '#0e1319',
        badge: 'KO-FI',
      });
    }
    if ((host === 'github.com' || host.endsWith('.github.com')) && path.includes('/sponsors')) {
      return Object.freeze({
        id: 'github',
        name: 'GitHub Sponsors',
        accentColor: '#f472b6',
        textColor: '#0e1319',
        badge: 'GITHUB SPONSORS',
      });
    }
    if (host === 'patreon.com' || host.endsWith('.patreon.com')) {
      return Object.freeze({
        id: 'patreon',
        name: 'Patreon',
        accentColor: '#ff424d',
        textColor: '#ffffff',
        badge: 'PATREON',
      });
    }
  } catch {
    // Fall through to custom provider for valid sanitized URL
  }

  return Object.freeze({
    id: 'custom',
    name: 'Support BOX BOX',
    accentColor: '#ffdd00',
    textColor: '#0e1319',
    badge: 'SUPPORTER',
  });
}

export function getSupportInfo(config = SITE_CONFIG) {
  const url = sanitizeHttpUrl(config?.support?.url || '');
  const rawLabel = typeof config?.support?.label === 'string' ? config.support.label.trim() : '';
  const label = rawLabel || DEFAULT_SUPPORT_LABEL;
  const globalUrl = sanitizeHttpUrl(config?.support?.globalUrl || '');
  const globalLabel = typeof config?.support?.globalLabel === 'string' ? config.support.globalLabel.trim() : '';

  return Object.freeze({
    configured: Boolean(url),
    url,
    label,
    globalUrl,
    globalLabel,
    provider: detectSupportProvider(url),
    headline: 'FUEL THE NEXT TRACK',
    subtitle:
      'BOX BOX is 100% free & serverless. Tips via QRIS/e-wallets & global cards on SociaBuzz help cover domain fees and build new circuits!',
  });
}

export function buildSupportLinkProps(rawUrl) {
  const clean = sanitizeHttpUrl(rawUrl);
  if (!clean) return null;
  return {
    href: clean,
    target: '_blank',
    rel: 'noopener noreferrer',
  };
}

export function buildQrImageUrl(rawUrl) {
  const clean = sanitizeHttpUrl(rawUrl);
  if (!clean) return '';
  return `https://api.qrserver.com/v1/create-qr-code/?size=160x160&margin=6&data=${encodeURIComponent(clean)}`;
}
