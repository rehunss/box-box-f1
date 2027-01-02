import React, { useEffect, useState } from 'react';
import {
  clearAllLocalGameData,
  loadAdConsent,
  saveAdConsent,
  updateGoogleConsent,
} from '../ads/adService.js';
import { clearAllGhosts } from '../sim/ghostRecorder.js';
import { clearAllLapDeltaTraces } from '../sim/lapDelta.js';
import { resetAchievements } from '../sim/achievements.js';
import { HUD_FONT, INK, SETTINGS_THEME, cardStyle, unskewStyle } from './hudTheme.js';

const TABS = [
  { id: 'rules', label: 'ABOUT & RULES' },
  { id: 'controls', label: 'CONTROLS' },
  { id: 'privacy', label: 'PRIVACY & COOKIES' },
];

export function InfoLegalModal({ open = false, onClose, onDataCleared }) {
  const [tab, setTab] = useState('rules');
  const [consent, setConsent] = useState(() => loadAdConsent());
  const [dataCleared, setDataCleared] = useState(false);

  useEffect(() => {
    if (!open) {
      setDataCleared(false);
      return undefined;
    }
    setConsent(loadAdConsent());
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

  const setAdConsent = (val) => {
    saveAdConsent(val);
    updateGoogleConsent(val);
    setConsent(val);
  };

  const handleClearData = () => {
    clearAllLocalGameData();
    clearAllGhosts();
    clearAllLapDeltaTraces();
    resetAchievements();
    onDataCleared?.();
    setConsent(loadAdConsent());
    setDataCleared(true);
  };

  return (
    <div
      data-testid="info-legal-modal"
      role="dialog"
      aria-modal="true"
      aria-label="About, Controls & Privacy"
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
          width: 'min(96vw, 560px)',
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
        <div
          style={{
            background: SETTINGS_THEME.headerBg,
            borderBottom: `3px solid ${SETTINGS_THEME.cardBorder}`,
            padding: '10px 16px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div>
            <div style={{ fontSize: '9px', fontWeight: 900, letterSpacing: '0.16em', color: '#38bdf8' }}>
              BOX BOX · INFO &amp; LEGAL
            </div>
            <div style={{ fontSize: '20px', fontWeight: 900, letterSpacing: '0.06em', lineHeight: 1.05 }}>
              GUIDE &amp; PRIVACY
            </div>
          </div>
          <button
            type="button"
            data-testid="info-close-btn"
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

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(3, 1fr)',
            gap: '4px',
            padding: '8px 12px',
            background: '#131a23',
            borderBottom: `2px solid ${INK}`,
          }}
        >
          {TABS.map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                style={{
                  minHeight: '34px',
                  padding: '5px 4px',
                  borderRadius: '6px',
                  border: `2px solid ${active ? '#ffd22b' : INK}`,
                  background: active ? '#ffd22b' : '#222c38',
                  color: active ? INK : '#cbd5e1',
                  fontFamily: 'inherit',
                  fontSize: '9.5px',
                  fontWeight: 900,
                  letterSpacing: '0.06em',
                  cursor: 'pointer',
                }}
              >
                {t.label}
              </button>
            );
          })}
        </div>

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
          {tab === 'rules' && (
            <>
              <div style={{ fontWeight: 900, color: '#ffd22b', letterSpacing: '0.06em' }}>
                SILVERSTONE 22-CAR ARCADE F1
              </div>
              <div>
                <strong>Mandatory 1 Pit Stop:</strong> All 22 cars must box once before the checkered flag or receive a <strong>+30s FIA penalty</strong>. Forgetting to press <strong>B</strong> before Vale means the pit crew won&apos;t be ready — drive through or hit <strong>B</strong> early for a frantic late scramble stop!
              </div>
              <div>
                <strong>Fresh Blanketed Tyres &amp; Damage:</strong> Every pit stop fits 100% fresh, optimal-temperature tyres and clears punctures. In <strong>Realistic Sim</strong> mode, wings and sidepods can crack or detach from heavy crashes and get repaired during your pit stop.
              </div>
              <div>
                <strong>Track Limits:</strong> 3 strikes earns a Black &amp; White flag; every strike after adds <strong>+5s</strong>. Invalid laps do not count toward your personal best.
              </div>
              <div style={{ fontSize: '11px', color: '#94a3b8' }}>
                Fan-made parody racing game. Not affiliated with Formula 1, FIA, or any constructor.
              </div>
            </>
          )}

          {tab === 'controls' && (
            <>
              <div><strong style={{ color: '#ffd22b' }}>WASD / Arrows</strong> — Drive, steer, and brake</div>
              <div><strong style={{ color: '#38bdf8' }}>Space / Shift</strong> — ERS boost &amp; hit pit wheel-guns</div>
              <div><strong style={{ color: '#f97316' }}>B</strong> — Request Box This Lap (or late scramble box)</div>
              <div><strong style={{ color: '#f5c842' }}>L</strong> — Toggle 80 km/h pit lane speed limiter</div>
              <div><strong style={{ color: '#f97316' }}>1 / 2 / 3</strong> — Queue Soft / Medium / Hard for next pit stop</div>
              <div><strong style={{ color: '#00d2be' }}>E / X</strong> — Toggle Auto/Manual X-Mode Active Aero</div>
              <div><strong style={{ color: '#a855f7' }}>Q</strong> — Trigger contextual 3D Comedy Team Radio</div>
              <div><strong style={{ color: '#ffffff' }}>C / V / RMB</strong> — Cycle camera, 180° Rearview, Right-Click free-look</div>
              <div><strong style={{ color: '#ffffff' }}>G / M / Esc</strong> — Gap mode, Mute audio, Pause</div>
              <div style={{ fontSize: '11px', color: '#94a3b8' }}>
                Full plug-and-play support for Xbox/XInput, PlayStation DualSense (USB-C WebHID adaptive triggers), Nintendo Switch Pro, DirectInput pads, and Mobile Touch controls.
              </div>
            </>
          )}

          {tab === 'privacy' && (
            <>
              <div>
                <strong>Local Storage Only:</strong> Your personal lap records, graphics/audio settings, and controller mappings stay locally in your browser.
              </div>
              <div>
                <strong>Peer-to-Peer Multiplayer (WebRTC):</strong> Lobbies connect directly between browsers over WebRTC (Trystero), which may expose your IP address to other players in the same lobby. No central game database stores your race history.
              </div>
              <div>
                <strong>Lazy QR Lookup:</strong> When you open the Support modal, no external QR request is made until you explicitly click &ldquo;SHOW MOBILE QR&rdquo;, which loads the code from <code style={{ color: '#38bdf8' }}>api.qrserver.com</code>.
              </div>
              <div>
                <strong>Feedback Inbox:</strong> Optional feedback submissions are only sent when you submit the Feedback modal form.
              </div>
              <div>
                <strong>External Support (SociaBuzz):</strong> Tip links such as SociaBuzz (<code style={{ color: '#ffd22b' }}>sociabuzz.com/rehuns</code>) open externally under that provider&apos;s own privacy policy.
              </div>
              <div
                style={{
                  background: SETTINGS_THEME.card,
                  border: `2px solid ${SETTINGS_THEME.cardBorder}`,
                  borderRadius: '8px',
                  padding: '10px 12px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '10px',
                  flexWrap: 'wrap',
                }}
              >
                <div>
                  <div style={{ fontSize: '11px', fontWeight: 900, color: '#38bdf8' }}>
                    OPTIONAL AD CONSENT
                  </div>
                  <div style={{ fontSize: '10.5px', color: '#cbd5e1' }}>
                    Current choice: <strong>{consent.toUpperCase()}</strong> (ads are never shown during racing)
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    onClick={() => setAdConsent('accepted')}
                    style={{
                      minHeight: '30px',
                      padding: '4px 10px',
                      borderRadius: '5px',
                      border: `2px solid ${INK}`,
                      background: consent === 'accepted' ? '#22c55e' : '#334155',
                      color: consent === 'accepted' ? INK : '#f8fafc',
                      fontFamily: 'inherit',
                      fontSize: '10px',
                      fontWeight: 900,
                      cursor: 'pointer',
                    }}
                  >
                    ALLOW
                  </button>
                  <button
                    type="button"
                    onClick={() => setAdConsent('declined')}
                    style={{
                      minHeight: '30px',
                      padding: '4px 10px',
                      borderRadius: '5px',
                      border: `2px solid ${INK}`,
                      background: consent === 'declined' ? '#ef4444' : '#334155',
                      color: '#f8fafc',
                      fontFamily: 'inherit',
                      fontSize: '10px',
                      fontWeight: 900,
                      cursor: 'pointer',
                    }}
                  >
                    LIMITED ONLY
                  </button>
                </div>
              </div>
              <div
                style={{
                  background: SETTINGS_THEME.card,
                  border: `2px solid ${SETTINGS_THEME.cardBorder}`,
                  borderRadius: '8px',
                  padding: '10px 12px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '10px',
                  flexWrap: 'wrap',
                }}
              >
                <div>
                  <div style={{ fontSize: '11px', fontWeight: 900, color: '#f97316' }}>
                    LOCAL DATA RESET
                  </div>
                  <div style={{ fontSize: '10.5px', color: dataCleared ? '#22c55e' : '#cbd5e1' }}>
                    {dataCleared
                      ? 'All local game records, settings, and consent data cleared.'
                      : 'Remove saved lap records, settings, and consent flags from this browser.'}
                  </div>
                </div>
                <button
                  type="button"
                  data-testid="clear-local-data-btn"
                  onClick={handleClearData}
                  style={{
                    minHeight: '30px',
                    padding: '4px 12px',
                    borderRadius: '5px',
                    border: `2px solid ${INK}`,
                    background: dataCleared ? '#22c55e' : '#ef4444',
                    color: dataCleared ? INK : '#ffffff',
                    fontFamily: 'inherit',
                    fontSize: '10px',
                    fontWeight: 900,
                    cursor: 'pointer',
                  }}
                >
                  {dataCleared ? 'CLEARED!' : 'CLEAR MY DATA'}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default InfoLegalModal;
