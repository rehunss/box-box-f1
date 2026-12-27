import React, { useEffect, useState } from 'react';
import {
  saveAdConsent,
  savePrivacyAccepted,
  updateGoogleConsent,
} from '../ads/adService.js';
import { HUD_FONT, INK, SETTINGS_THEME, cardStyle, unskewStyle } from './hudTheme.js';

export function PrivacyConsentGate({ open = false, onComplete }) {
  const [checked, setChecked] = useState(false);
  const [policyExpanded, setPolicyExpanded] = useState(false);

  useEffect(() => {
    if (!open) {
      setChecked(false);
      setPolicyExpanded(false);
    }
  }, [open]);

  if (!open) return null;

  const handleChoice = (choice) => {
    if (!checked) return;
    const normalized = choice === 'accepted' ? 'accepted' : 'declined';
    savePrivacyAccepted(true);
    saveAdConsent(normalized);
    updateGoogleConsent(normalized);
    onComplete?.(normalized);
  };

  return (
    <div
      data-testid="privacy-consent-gate"
      role="dialog"
      aria-modal="true"
      aria-label="Privacy Notice & Consent"
      onKeyDown={(e) => e.stopPropagation()}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 110,
        background: 'rgba(8, 12, 18, 0.86)',
        backdropFilter: 'blur(6px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '12px',
        fontFamily: HUD_FONT,
        userSelect: 'none',
      }}
    >
      <div
        style={{
          width: 'min(96vw, 540px)',
          maxHeight: 'min(94dvh, 650px)',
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
            flexDirection: 'column',
            gap: '2px',
          }}
        >
          <div style={{ fontSize: '9.5px', fontWeight: 900, letterSpacing: '0.16em', color: '#38bdf8' }}>
            BOX BOX · PRIVACY &amp; FAN-GAME NOTICE
          </div>
          <div style={{ fontSize: '20px', fontWeight: 900, letterSpacing: '0.05em', lineHeight: 1.1 }}>
            BEFORE YOU HIT THE TRACK
          </div>
        </div>

        {/* Scrollable body */}
        <div
          className="boxbox-scroll"
          style={{
            flex: 1,
            minHeight: 0,
            overflowY: 'auto',
            padding: '14px 16px',
            display: 'flex',
            flexDirection: 'column',
            gap: '10px',
            fontSize: '12.5px',
            lineHeight: 1.45,
            color: '#e2e8f0',
          }}
        >
          <div style={{ fontSize: '12px', color: SETTINGS_THEME.textMuted }}>
            BOX BOX is a free, fan-made parody racing game. Review how data is handled before continuing:
          </div>

          <div
            style={{
              background: SETTINGS_THEME.card,
              border: `2px solid ${SETTINGS_THEME.cardBorder}`,
              borderRadius: '8px',
              padding: '10px 12px',
              display: 'flex',
              flexDirection: 'column',
              gap: '7px',
              fontSize: '12px',
            }}
          >
            <div>
              <strong style={{ color: '#38bdf8' }}>• Local Browser Saves Only:</strong>{' '}
              Personal lap records, graphics/audio settings, and controller mappings are saved locally in your browser.
            </div>
            <div>
              <strong style={{ color: '#ffd22b' }}>• P2P WebRTC Multiplayer:</strong>{' '}
              Multiplayer lobbies connect peer-to-peer between browsers, which may expose your IP address to other players in the same lobby.
            </div>
            <div>
              <strong style={{ color: '#f97316' }}>• Optional Feedback:</strong>{' '}
              Bug reports or suggestions are only transmitted when you voluntarily submit the Feedback form.
            </div>
            <div>
              <strong style={{ color: '#22c55e' }}>• Optional Ads Outside Racing:</strong>{' '}
              Ads may appear on menu/lobby/finish screens depending on your choice below, and are never shown during racing or the tutorial.
            </div>
          </div>

          <button
            type="button"
            data-testid="privacy-policy-toggle"
            onClick={() => setPolicyExpanded((v) => !v)}
            aria-expanded={policyExpanded}
            style={{
              alignSelf: 'flex-start',
              background: 'transparent',
              border: `1.5px solid ${SETTINGS_THEME.cardBorder}`,
              borderRadius: '6px',
              padding: '5px 10px',
              color: '#38bdf8',
              fontFamily: 'inherit',
              fontSize: '11px',
              fontWeight: 900,
              letterSpacing: '0.06em',
              cursor: 'pointer',
            }}
          >
            {policyExpanded ? 'HIDE PRIVACY POLICY ▲' : 'READ PRIVACY POLICY ▼'}
          </button>

          {policyExpanded && (
            <div
              data-testid="privacy-policy-details"
              style={{
                background: '#0f1621',
                border: `2px solid ${SETTINGS_THEME.cardBorder}`,
                borderRadius: '8px',
                padding: '10px 12px',
                display: 'flex',
                flexDirection: 'column',
                gap: '6px',
                fontSize: '11.5px',
                color: '#cbd5e1',
                lineHeight: 1.45,
              }}
            >
              <div>
                <strong>localStorage:</strong> We store game settings, lap records, privacy acknowledgement, and ad consent preference solely in your browser&apos;s <code style={{ color: '#38bdf8' }}>localStorage</code>. You can clear all local data anytime inside Info &amp; Legal → Privacy &amp; Cookies.
              </div>
              <div>
                <strong>Optional Tip Links (SociaBuzz):</strong> Clicking Support links opens external services such as SociaBuzz (<code style={{ color: '#ffd22b' }}>sociabuzz.com/rehuns</code>) in a new tab under their own privacy policy.
              </div>
              <div>
                <strong>Lazy QR Code Lookup:</strong> If you click &ldquo;SHOW MOBILE QR&rdquo; in the Support modal, your browser requests a QR image from <code style={{ color: '#38bdf8' }}>api.qrserver.com</code>. No QR request is made until you toggle it on.
              </div>
              <div>
                <strong>Ad Consent:</strong> Choosing &ldquo;ACCEPT &amp; PLAY&rdquo; enables optional personalized/standard ads outside racing. Choosing &ldquo;LIMITED ADS ONLY&rdquo; declines ad storage and personalized ads.
              </div>
              <div style={{ color: '#94a3b8' }}>
                Not affiliated with Formula 1, FIA, or any real-world constructor or driver.
              </div>
            </div>
          )}

          {/* Required checkbox */}
          <label
            htmlFor="privacy-gate-checkbox"
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              gap: '10px',
              background: checked ? 'rgba(34, 197, 94, 0.12)' : SETTINGS_THEME.card,
              border: `2px solid ${checked ? '#22c55e' : SETTINGS_THEME.cardBorder}`,
              borderRadius: '8px',
              padding: '10px 12px',
              cursor: 'pointer',
              fontSize: '12px',
              fontWeight: 700,
              color: SETTINGS_THEME.textPrimary,
              lineHeight: 1.35,
            }}
          >
            <input
              id="privacy-gate-checkbox"
              data-testid="privacy-checkbox"
              type="checkbox"
              checked={checked}
              onChange={(e) => setChecked(e.target.checked)}
              style={{
                width: '18px',
                height: '18px',
                marginTop: '1px',
                accentColor: '#22c55e',
                cursor: 'pointer',
                flexShrink: 0,
              }}
            />
            <span>I have read and accept the Privacy Policy &amp; Fan-Game Notice</span>
          </label>
        </div>

        {/* Action footer */}
        <div
          style={{
            background: SETTINGS_THEME.headerBg,
            borderTop: `2px solid ${SETTINGS_THEME.cardBorder}`,
            padding: '12px 16px',
            display: 'flex',
            flexWrap: 'wrap',
            gap: '10px',
            justifyContent: 'flex-end',
          }}
        >
          <button
            type="button"
            data-testid="privacy-accept-limited"
            disabled={!checked}
            onClick={() => handleChoice('declined')}
            style={{
              ...cardStyle,
              flex: '1 1 160px',
              minHeight: '42px',
              background: checked ? '#334155' : '#1e293b',
              color: checked ? '#f8fafc' : '#64748b',
              padding: '8px 14px',
              fontFamily: 'inherit',
              fontSize: '12px',
              fontWeight: 900,
              letterSpacing: '0.07em',
              cursor: checked ? 'pointer' : 'not-allowed',
              opacity: checked ? 1 : 0.65,
            }}
          >
            <span style={{ ...unskewStyle, display: 'inline-block' }}>LIMITED ADS ONLY</span>
          </button>

          <button
            type="button"
            data-testid="privacy-accept-all"
            disabled={!checked}
            onClick={() => handleChoice('accepted')}
            style={{
              ...cardStyle,
              flex: '1 1 160px',
              minHeight: '42px',
              background: checked ? '#22c55e' : '#1e293b',
              color: checked ? INK : '#64748b',
              padding: '8px 14px',
              fontFamily: 'inherit',
              fontSize: '12px',
              fontWeight: 900,
              letterSpacing: '0.07em',
              cursor: checked ? 'pointer' : 'not-allowed',
              opacity: checked ? 1 : 0.65,
            }}
          >
            <span style={{ ...unskewStyle, display: 'inline-block' }}>ACCEPT &amp; PLAY</span>
          </button>
        </div>
      </div>
    </div>
  );
}

export default PrivacyConsentGate;
