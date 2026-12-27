import React, { useEffect, useRef, useState } from 'react';
import { SITE_CONFIG } from '../config/siteConfig.js';
import {
  AD_SLOT_SPECS,
  loadAdConsent,
  needsAdConsentBanner,
  saveAdConsent,
  shouldRenderAdSlot,
  updateGoogleConsent,
} from '../ads/adService.js';
import { INK } from './hudTheme.js';

const ADSENSE_SCRIPT_ID = 'boxbox-adsense-sdk';

function ensureAdsenseScript(client) {
  if (typeof document === 'undefined' || !client) return;
  if (document.getElementById(ADSENSE_SCRIPT_ID)) return;
  if (document.querySelector('script[src*="pagead2.googlesyndication.com/pagead/js/adsbygoogle.js"]')) return;
  const script = document.createElement('script');
  script.id = ADSENSE_SCRIPT_ID;
  script.async = true;
  script.crossOrigin = 'anonymous';
  script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(client)}`;
  document.head.appendChild(script);
}

export function AdSlot({ slotId = 'landing-footer', screen = 'landing', compact = false }) {
  const [consent, setConsent] = useState(() => loadAdConsent());
  const pushedRef = useRef(false);
  const mode = SITE_CONFIG?.ads?.mode || 'off';
  const adsenseClient = SITE_CONFIG?.ads?.adsenseClient || '';
  const slotMap = {
    'landing-footer': SITE_CONFIG?.ads?.slots?.landing,
    'lobby-banner': SITE_CONFIG?.ads?.slots?.lobby,
    'finish-banner': SITE_CONFIG?.ads?.slots?.finish,
  };
  const adSlotId = slotMap[slotId] || '';

  useEffect(() => {
    setConsent(loadAdConsent());
  }, []);

  useEffect(() => {
    if (
      mode !== 'adsense' ||
      consent !== 'accepted' ||
      screen === 'race' ||
      screen === 'tutorial' ||
      !adsenseClient ||
      !adSlotId ||
      pushedRef.current
    ) {
      return;
    }
    try {
      ensureAdsenseScript(adsenseClient);
      window.adsbygoogle = window.adsbygoogle || [];
      window.adsbygoogle.push({});
      pushedRef.current = true;
    } catch {
      // Ignore ad-blocker or script load errors
    }
  }, [mode, consent, screen, adsenseClient, adSlotId]);

  if (mode === 'off' || screen === 'race' || screen === 'tutorial') {
    return null;
  }

  const showConsentBanner = needsAdConsentBanner(SITE_CONFIG, consent);
  const canRender = shouldRenderAdSlot(slotId, { config: SITE_CONFIG, screen, consent });

  const handleConsent = (choice) => {
    saveAdConsent(choice);
    updateGoogleConsent(choice);
    setConsent(choice);
  };

  if (showConsentBanner) {
    return (
      <div
        data-testid="ad-consent-banner"
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '8px',
          background: 'rgba(15, 22, 32, 0.90)',
          border: `1.5px solid rgba(255,255,255,0.22)`,
          borderRadius: '8px',
          padding: '5px 10px',
          color: '#e2e8f0',
          fontSize: '10px',
          fontWeight: 700,
          pointerEvents: 'auto',
          maxWidth: '420px',
        }}
      >
        <span>Allow optional ads outside racing?</span>
        <button
          type="button"
          onClick={() => handleConsent('accepted')}
          style={{
            background: '#22c55e',
            color: INK,
            border: `1.5px solid ${INK}`,
            borderRadius: '4px',
            padding: '2px 8px',
            fontSize: '9.5px',
            fontWeight: 900,
            cursor: 'pointer',
            fontFamily: 'inherit',
          }}
        >
          ALLOW
        </button>
        <button
          type="button"
          onClick={() => handleConsent('declined')}
          style={{
            background: '#334155',
            color: '#f8fafc',
            border: `1.5px solid ${INK}`,
            borderRadius: '4px',
            padding: '2px 8px',
            fontSize: '9.5px',
            fontWeight: 900,
            cursor: 'pointer',
            fontFamily: 'inherit',
          }}
        >
          NO THANKS
        </button>
      </div>
    );
  }

  if (!canRender) {
    return null;
  }

  const spec = AD_SLOT_SPECS?.[slotId] ?? { width: 320, height: 50, label: 'SPONSOR / AD SPACE' };
  const w = compact ? Math.min(spec.width || 320, 300) : Math.min(spec.width || 320, 468);
  const h = compact ? 44 : Math.min(spec.height || 50, 60);

  if (mode === 'placeholder' || mode === 'custom') {
    return (
      <div
        data-testid={`ad-slot-${slotId}`}
        style={{
          width: `${w}px`,
          maxWidth: '92vw',
          height: `${h}px`,
          background: 'rgba(15, 22, 32, 0.72)',
          border: '1.5px dashed rgba(148, 163, 184, 0.45)',
          borderRadius: '6px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: '#94a3b8',
          fontSize: '9.5px',
          fontWeight: 900,
          letterSpacing: '0.14em',
          pointerEvents: 'auto',
        }}
      >
        {spec.label || 'SPONSOR / AD SPACE'}
      </div>
    );
  }

  // AdSense mode (only reached when consent === 'accepted' and IDs are configured)
  if (!adSlotId || !adsenseClient) return null;

  return (
    <div
      data-testid={`ad-slot-${slotId}`}
      style={{
        minWidth: `${w}px`,
        minHeight: `${h}px`,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        pointerEvents: 'auto',
      }}
    >
      <ins
        className="adsbygoogle"
        style={{ display: 'inline-block', width: `${w}px`, height: `${h}px` }}
        data-ad-client={SITE_CONFIG.ads.adsenseClient}
        data-ad-slot={adSlotId}
      />
    </div>
  );
}

export default AdSlot;
