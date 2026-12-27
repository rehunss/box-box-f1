import React, { useEffect, useState } from 'react';
import { SITE_CONFIG } from '../config/siteConfig.js';
import {
  buildQrImageUrl,
  buildSupportLinkProps,
  getSupportInfo,
} from '../support/supportService.js';
import { HUD_FONT, INK, SETTINGS_THEME, cardStyle, unskewStyle } from './hudTheme.js';

export function SupportModal({
  open = false,
  onClose,
  supportInfo,
}) {
  const [copied, setCopied] = useState(false);
  const [showQr, setShowQr] = useState(false);

  const support = supportInfo || getSupportInfo(SITE_CONFIG);

  useEffect(() => {
    if (!open) {
      setShowQr(false);
      return undefined;
    }
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        event.preventDefault();
        onClose?.();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open, onClose]);

  if (!open) return null;

  const linkProps = support.configured ? buildSupportLinkProps(support.url) : null;
  const globalLinkProps = support.globalUrl ? buildSupportLinkProps(support.globalUrl) : null;
  const isSociaBuzz = support.provider?.id === 'sociabuzz';
  const qrUrl = showQr && support.configured ? buildQrImageUrl(support.url) : '';

  const handleCopy = () => {
    if (!support.url) return;
    navigator.clipboard?.writeText?.(support.url).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div
      data-testid="support-modal"
      role="dialog"
      aria-modal="true"
      aria-label="Support BOX BOX"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
      onKeyDown={(e) => e.stopPropagation()}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 96,
        background: 'rgba(8, 12, 18, 0.76)',
        backdropFilter: 'blur(5px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '14px',
        fontFamily: HUD_FONT,
        userSelect: 'none',
      }}
    >
      <div
        style={{
          width: 'min(96vw, 480px)',
          maxHeight: 'min(92dvh, 620px)',
          background: SETTINGS_THEME.surface,
          border: `4px solid ${SETTINGS_THEME.cardBorder}`,
          boxShadow: `8px 8px 0 ${INK}`,
          borderRadius: '10px',
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
          color: SETTINGS_THEME.textPrimary,
        }}
      >
        {/* Header */}
        <div
          style={{
            background: SETTINGS_THEME.headerBg,
            borderBottom: `3px solid ${SETTINGS_THEME.cardBorder}`,
            padding: '11px 16px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px',
          }}
        >
          <div>
            <div style={{ fontSize: '9px', fontWeight: 900, letterSpacing: '0.16em', color: '#ffdd00' }}>
              BOX BOX · SUPPORTER GARAGE
            </div>
            <div style={{ fontSize: '20px', fontWeight: 900, letterSpacing: '0.06em', lineHeight: 1.05 }}>
              {support.headline}
            </div>
          </div>
          <button
            type="button"
            data-testid="support-close-btn"
            onClick={() => onClose?.()}
            style={{
              ...cardStyle,
              background: '#ef4444',
              color: '#ffffff',
              padding: '6px 14px',
              cursor: 'pointer',
              fontFamily: 'inherit',
              fontSize: '11.5px',
              fontWeight: 900,
              letterSpacing: '0.08em',
            }}
          >
            <span style={{ ...unskewStyle, display: 'inline-block' }}>CLOSE</span>
          </button>
        </div>

        {/* Body */}
        <div
          className="boxbox-scroll"
          style={{
            flex: 1,
            minHeight: 0,
            overflowY: 'auto',
            padding: '16px',
            display: 'flex',
            flexDirection: 'column',
            gap: '13px',
          }}
        >
          <div style={{ fontSize: '13.5px', fontWeight: 700, color: '#e2e8f0', lineHeight: 1.42 }}>
            {support.subtitle}
          </div>

          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            {['100% Free Browser F1', 'New Tracks Coming', 'Zero Pay-to-Win'].map((pill) => (
              <span
                key={pill}
                style={{
                  background: SETTINGS_THEME.card,
                  border: `1.5px solid ${SETTINGS_THEME.cardBorder}`,
                  borderRadius: '14px',
                  padding: '3px 10px',
                  fontSize: '9.5px',
                  fontWeight: 900,
                  letterSpacing: '0.06em',
                  color: '#38bdf8',
                }}
              >
                {pill}
              </span>
            ))}
          </div>

          {isSociaBuzz && (
            <div
              data-testid="support-sociabuzz-note"
              style={{
                background: SETTINGS_THEME.card,
                border: `2px solid ${support.provider?.accentColor || '#38bdf8'}`,
                borderRadius: '8px',
                padding: '9px 12px',
                display: 'flex',
                flexDirection: 'column',
                gap: '4px',
              }}
            >
              <div style={{ fontSize: '10px', fontWeight: 900, letterSpacing: '0.1em', color: support.provider?.accentColor || '#38bdf8' }}>
                {support.provider?.badge || 'SOCIABUZZ'} · LOCAL &amp; GLOBAL TIPS
              </div>
              <div style={{ fontSize: '11.5px', fontWeight: 600, color: '#e2e8f0', lineHeight: 1.4 }}>
                Supports Indonesian QRIS, GoPay, OVO, DANA, bank transfer &amp; global cards.
              </div>
            </div>
          )}

          {support.configured && linkProps ? (
            <>
              <a
                data-testid="support-external-link"
                {...linkProps}
                style={{
                  ...cardStyle,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px',
                  background: support.provider?.accentColor || '#ffdd00',
                  color: support.provider?.textColor || '#0e1319',
                  padding: '12px 18px',
                  fontFamily: 'inherit',
                  fontSize: '14.5px',
                  fontWeight: 900,
                  letterSpacing: '0.08em',
                  textDecoration: 'none',
                  cursor: 'pointer',
                  boxShadow: `5px 5px 0 ${INK}`,
                }}
              >
                <span style={{ ...unskewStyle, display: 'inline-block' }}>
                  ☕ {String(support.label || 'Buy Me a Coffee').toUpperCase()}
                </span>
              </a>

              {globalLinkProps && (
                <a
                  data-testid="support-global-link"
                  {...globalLinkProps}
                  style={{
                    ...cardStyle,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px',
                    background: '#334155',
                    color: '#f8fafc',
                    padding: '9px 14px',
                    fontFamily: 'inherit',
                    fontSize: '12px',
                    fontWeight: 900,
                    letterSpacing: '0.07em',
                    textDecoration: 'none',
                    cursor: 'pointer',
                  }}
                >
                  <span style={{ ...unskewStyle, display: 'inline-block' }}>
                    {String(support.globalLabel || 'Global Support').toUpperCase()} →
                  </span>
                </a>
              )}

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                <button
                  type="button"
                  data-testid="support-copy-btn"
                  onClick={handleCopy}
                  style={{
                    minHeight: '36px',
                    padding: '6px 12px',
                    borderRadius: '6px',
                    border: `2px solid ${INK}`,
                    background: copied ? '#22c55e' : '#334155',
                    color: copied ? INK : '#f8fafc',
                    fontFamily: 'inherit',
                    fontSize: '10.5px',
                    fontWeight: 900,
                    letterSpacing: '0.07em',
                    cursor: 'pointer',
                  }}
                >
                  {copied ? 'COPIED!' : 'COPY LINK'}
                </button>

                <button
                  type="button"
                  data-testid="support-qr-toggle"
                  onClick={() => setShowQr((v) => !v)}
                  style={{
                    minHeight: '36px',
                    padding: '6px 12px',
                    borderRadius: '6px',
                    border: `2px solid ${showQr ? '#38bdf8' : INK}`,
                    background: showQr ? '#38bdf8' : '#1f2937',
                    color: showQr ? INK : '#f8fafc',
                    fontFamily: 'inherit',
                    fontSize: '10.5px',
                    fontWeight: 900,
                    letterSpacing: '0.07em',
                    cursor: 'pointer',
                  }}
                >
                  {showQr ? 'HIDE MOBILE QR' : 'SHOW MOBILE QR'}
                </button>
              </div>

              {showQr && qrUrl && (
                <div
                  style={{
                    background: '#ffffff',
                    border: `3px solid ${INK}`,
                    borderRadius: '8px',
                    padding: '10px',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: '6px',
                    alignSelf: 'center',
                  }}
                >
                  <img
                    src={qrUrl}
                    alt="Support QR code"
                    width={160}
                    height={160}
                    style={{ display: 'block', borderRadius: '4px' }}
                  />
                  <span style={{ fontSize: '9.5px', fontWeight: 900, color: INK, letterSpacing: '0.08em' }}>
                    SCAN TO TIP ON MOBILE
                  </span>
                </div>
              )}
            </>
          ) : (
            <div
              style={{
                background: SETTINGS_THEME.card,
                border: `2px solid ${SETTINGS_THEME.cardBorder}`,
                borderRadius: '8px',
                padding: '12px 14px',
                display: 'flex',
                flexDirection: 'column',
                gap: '9px',
              }}
            >
              <div style={{ fontSize: '11px', fontWeight: 900, letterSpacing: '0.09em', color: '#ffdd00' }}>
                SUPPORTER LINK NOT CONFIGURED YET
              </div>
              <div style={{ fontSize: '12px', fontWeight: 600, color: '#cbd5e1', lineHeight: 1.4 }}>
                Set <code style={{ color: '#38bdf8', fontWeight: 900 }}>VITE_SUPPORT_URL</code> in Cloudflare Pages → Environment Variables (for example your Buy Me a Coffee, Ko-fi, GitHub Sponsors, or Patreon URL) and redeploy to activate live tips and QR codes.
              </div>
              <a
                data-testid="support-setup-link"
                href="https://buymeacoffee.com"
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  ...cardStyle,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  background: '#ffdd00',
                  color: '#0e1319',
                  padding: '9px 14px',
                  fontFamily: 'inherit',
                  fontSize: '12px',
                  fontWeight: 900,
                  letterSpacing: '0.06em',
                  textDecoration: 'none',
                  cursor: 'pointer',
                }}
              >
                <span style={{ ...unskewStyle, display: 'inline-block' }}>
                  CREATE A BUY ME A COFFEE PAGE →
                </span>
              </a>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default SupportModal;
