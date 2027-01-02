import React, { useEffect, useState } from 'react';
import { getTeamPalette } from '../../borrowed/vehicle/liveries2026.js';
import { getRosterEntry } from '../sim/roster.js';
import { ShowcaseCarScene } from '../scene/ShowcaseCarScene.jsx';
import { HUD_FONT, INK } from './hudTheme.js';
import { useViewport } from './useViewport.js';
import { AdSlot } from './AdSlot.jsx';

export function LandingPage({
  teamId = 'ferrari',
  driverSlot = 1,
  compound = 'soft',
  settings,
  onEnterGarage,
  onOpenLobby,
  onStartTutorial,
  onOpenSettings,
  onOpenFeedback,
  onOpenSupport,
  onOpenInfo,
  onOpenLeaderboard,
  onOpenTrophies,
  unlockedTrophyCount = 0,
}) {
  const palette = getTeamPalette(teamId);
  const selectedRoster = getRosterEntry(teamId, driverSlot);
  const vp = useViewport();
  const [logoFailed, setLogoFailed] = useState(false);
  const showNewTutorialBadge = !settings?.tutorialCompleted;

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.repeat) return;
      const tag = event.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (document.querySelector('[role="dialog"]')) return;
      if (event.code === 'Enter') {
        event.preventDefault();
        if (onEnterGarage) onEnterGarage();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onEnterGarage]);

  const actions = [
    {
      id: 'enter-garage-btn',
      label: 'PLAY',
      primary: true,
      onClick: onEnterGarage,
    },
    {
      id: 'open-lobby-btn',
      label: 'MULTIPLAYER',
      onClick: onOpenLobby,
    },
    {
      id: 'start-tutorial-btn',
      label: 'TUTORIAL',
      badge: showNewTutorialBadge ? 'NEW' : null,
      onClick: onStartTutorial,
    },
    {
      id: 'open-settings-btn',
      label: 'SETTINGS',
      onClick: onOpenSettings,
    },
  ];

  const isPortrait = vp.isPortrait;
  const padX = isPortrait ? '24px' : 'clamp(28px, 5vw, 68px)';
  const padY = isPortrait ? '28px' : 'clamp(24px, 4.5vh, 52px)';

  return (
    <main
      data-testid="landing-page"
      style={{
        width: '100vw',
        height: '100dvh',
        position: 'relative',
        overflow: 'hidden',
        background: '#0f151e',
        fontFamily: HUD_FONT,
        userSelect: 'none',
      }}
    >
      {/* Full-bleed spinning 3D 2026 F1 hero car */}
      <div style={{ position: 'absolute', inset: 0, zIndex: 1 }}>
        <ShowcaseCarScene
          mode="landing"
          teamId={teamId}
          compound={compound}
          number={selectedRoster.number}
          tCamColor={selectedRoster.tCamColor}
        />
      </div>

      {/* Subtle studio vignette keeping the spinning car luminous */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background: isPortrait
            ? 'linear-gradient(180deg, rgba(10,14,20,0.72) 0%, rgba(10,14,20,0.08) 42%, rgba(10,14,20,0.84) 100%)'
            : 'linear-gradient(90deg, rgba(10,14,20,0.78) 0%, rgba(10,14,20,0.32) 36%, rgba(10,14,20,0.04) 68%, rgba(10,14,20,0.38) 100%)',
          pointerEvents: 'none',
          zIndex: 2,
        }}
      />

      {/* Minimal Clean Shell */}
      <div
        style={{
          position: 'relative',
          zIndex: 10,
          width: '100%',
          height: '100%',
          boxSizing: 'border-box',
          paddingTop: `calc(${padY} + env(safe-area-inset-top, 0px))`,
          paddingBottom: `calc(${padY} + env(safe-area-inset-bottom, 0px))`,
          paddingLeft: `calc(${padX} + env(safe-area-inset-left, 0px))`,
          paddingRight: `calc(${padX} + env(safe-area-inset-right, 0px))`,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: isPortrait ? 'space-between' : 'center',
          alignItems: 'flex-start',
          pointerEvents: 'none',
        }}
      >
        {/* Bespoke BOX BOX Logo */}
        <div>
          {!logoFailed ? (
            <img
              src="/assets/boxbox-logo.png"
              alt="BOX BOX"
              data-testid="landing-logo"
              onError={() => setLogoFailed(true)}
              style={{
                width: isPortrait ? 'clamp(190px, 56vw, 240px)' : 'clamp(240px, 34vw, 440px)',
                height: 'auto',
                display: 'block',
                filter: 'drop-shadow(0 8px 22px rgba(0,0,0,0.55))',
              }}
            />
          ) : (
            <h1
              data-testid="landing-logo-fallback"
              style={{
                margin: 0,
                fontSize: isPortrait ? 'clamp(48px, 14vw, 68px)' : 'clamp(60px, 8vw, 96px)',
                fontWeight: 900,
                lineHeight: 0.9,
                letterSpacing: '-0.02em',
                color: '#f8fafc',
                fontStyle: 'italic',
                textShadow: `4px 4px 0 ${INK}`,
              }}
            >
              BOX BOX
            </h1>
          )}
        </div>

        {/* Clean 4-Action Vertical Menu */}
        <nav
          aria-label="Main Menu"
          style={{
            marginTop: isPortrait ? '0' : 'clamp(22px, 4vh, 38px)',
            display: 'flex',
            flexDirection: 'column',
            gap: isPortrait ? '9px' : '10px',
            width: isPortrait ? '100%' : '268px',
            pointerEvents: 'auto',
          }}
        >
          {actions.map((item) => (
            <button
              key={item.id}
              type="button"
              data-testid={item.id}
              onClick={() => item.onClick && item.onClick()}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '12px',
                width: '100%',
                minHeight: '48px',
                padding: item.primary ? '12px 22px' : '10px 18px',
                border: item.primary
                  ? `3px solid ${INK}`
                  : '1.5px solid rgba(255, 255, 255, 0.16)',
                borderLeft: item.primary
                  ? `6px solid ${INK}`
                  : `4px solid ${palette.primary}`,
                borderRadius: '6px',
                background: item.primary
                  ? '#22c55e'
                  : 'rgba(15, 22, 32, 0.68)',
                backdropFilter: item.primary ? 'none' : 'blur(8px)',
                color: item.primary ? INK : '#f8fafc',
                boxShadow: item.primary ? `4px 4px 0 ${INK}` : 'none',
                fontFamily: 'inherit',
                fontSize: item.primary ? '17px' : '14px',
                fontWeight: 900,
                letterSpacing: '0.12em',
                textAlign: 'left',
                cursor: 'pointer',
              }}
            >
              <span>{item.label}</span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                {item.badge && (
                  <span
                    style={{
                      background: '#f5c842',
                      color: INK,
                      border: `1.5px solid ${INK}`,
                      borderRadius: '4px',
                      padding: '1px 6px',
                      fontSize: '9px',
                      fontWeight: 900,
                      letterSpacing: '0.09em',
                    }}
                  >
                    {item.badge}
                  </span>
                )}
                <span style={{ opacity: item.primary ? 0.9 : 0.65, fontSize: '15px' }}>→</span>
              </span>
            </button>
          ))}
        </nav>
      </div>

      {/* Subtle corner Trophies + Ranks + Info + Support + Feedback pills (clear of logo and 4 actions) */}
      <div
        data-testid="landing-corner-actions"
        style={{
          position: 'fixed',
          ...(isPortrait
            ? {
                top: `calc(${padY} + env(safe-area-inset-top, 0px))`,
                flexDirection: 'column',
                alignItems: 'flex-end',
                gap: '4px',
              }
            : {
                bottom: `calc(${padY} + env(safe-area-inset-bottom, 0px))`,
                flexDirection: 'row',
                alignItems: 'center',
                gap: '8px',
                flexWrap: 'wrap',
                justifyContent: 'flex-end',
              }),
          right: `calc(${padX} + env(safe-area-inset-right, 0px))`,
          zIndex: 15,
          display: 'flex',
          pointerEvents: 'auto',
        }}
      >
        <button
          type="button"
          data-testid="landing-trophies-btn"
          onClick={() => onOpenTrophies && onOpenTrophies()}
          style={{
            minHeight: isPortrait ? '26px' : '34px',
            padding: isPortrait ? '3px 9px' : '6px 13px',
            borderRadius: '18px',
            border: '1.5px solid #22c55e',
            background: 'rgba(15, 22, 32, 0.84)',
            backdropFilter: 'blur(8px)',
            color: '#86efac',
            fontFamily: 'inherit',
            fontSize: isPortrait ? '9px' : '10.5px',
            fontWeight: 900,
            letterSpacing: '0.08em',
            cursor: 'pointer',
            whiteSpace: 'nowrap',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '5px',
          }}
        >
          <span>🏅 TROPHIES</span>
          {unlockedTrophyCount > 0 && (
            <span
              style={{
                padding: '0 5px',
                borderRadius: '10px',
                background: '#22c55e',
                color: INK,
                fontSize: isPortrait ? '8px' : '9px',
                fontWeight: 900,
                lineHeight: '14px',
              }}
            >
              {unlockedTrophyCount}
            </span>
          )}
        </button>

        <button
          type="button"
          data-testid="landing-leaderboard-btn"
          onClick={() => onOpenLeaderboard && onOpenLeaderboard()}
          style={{
            minHeight: isPortrait ? '26px' : '34px',
            padding: isPortrait ? '3px 9px' : '6px 13px',
            borderRadius: '18px',
            border: '1.5px solid #f5c842',
            background: 'rgba(15, 22, 32, 0.84)',
            backdropFilter: 'blur(8px)',
            color: '#f5c842',
            fontFamily: 'inherit',
            fontSize: isPortrait ? '9px' : '10.5px',
            fontWeight: 900,
            letterSpacing: '0.09em',
            cursor: 'pointer',
            whiteSpace: 'nowrap',
          }}
        >
          🏆 RANKS
        </button>

        <button
          type="button"
          data-testid="landing-info-btn"
          onClick={() => onOpenInfo && onOpenInfo()}
          style={{
            minHeight: isPortrait ? '26px' : '34px',
            padding: isPortrait ? '3px 9px' : '6px 12px',
            borderRadius: '18px',
            border: '1.5px solid rgba(56, 189, 248, 0.45)',
            background: 'rgba(15, 22, 32, 0.78)',
            backdropFilter: 'blur(8px)',
            color: '#38bdf8',
            fontFamily: 'inherit',
            fontSize: isPortrait ? '9px' : '10.5px',
            fontWeight: 900,
            letterSpacing: '0.09em',
            cursor: 'pointer',
            whiteSpace: 'nowrap',
          }}
        >
          INFO
        </button>

        <button
          type="button"
          data-testid="landing-support-btn"
          onClick={() => onOpenSupport && onOpenSupport()}
          style={{
            minHeight: isPortrait ? '26px' : '34px',
            padding: isPortrait ? '3px 9px' : '6px 13px',
            borderRadius: '18px',
            border: '1.5px solid rgba(255, 221, 0, 0.55)',
            background: 'rgba(15, 22, 32, 0.82)',
            backdropFilter: 'blur(8px)',
            color: '#ffdd00',
            fontFamily: 'inherit',
            fontSize: isPortrait ? '9px' : '10.5px',
            fontWeight: 900,
            letterSpacing: '0.09em',
            cursor: 'pointer',
            whiteSpace: 'nowrap',
          }}
        >
          ☕ SUPPORT
        </button>

        <button
          type="button"
          data-testid="landing-feedback-btn"
          onClick={() => onOpenFeedback && onOpenFeedback()}
          style={{
            minHeight: isPortrait ? '26px' : '34px',
            padding: isPortrait ? '3px 9px' : '6px 13px',
            borderRadius: '18px',
            border: '1.5px solid rgba(255, 255, 255, 0.22)',
            background: 'rgba(15, 22, 32, 0.78)',
            backdropFilter: 'blur(8px)',
            color: '#f8fafc',
            fontFamily: 'inherit',
            fontSize: isPortrait ? '9px' : '10.5px',
            fontWeight: 900,
            letterSpacing: '0.09em',
            cursor: 'pointer',
            whiteSpace: 'nowrap',
          }}
        >
          FEEDBACK
        </button>
      </div>

      {/* Zero-interference bottom-center AdSlot (hidden when ads mode is 'off') */}
      <div
        style={{
          position: 'fixed',
          bottom: `calc(${isPortrait ? 12 : 18}px + env(safe-area-inset-bottom, 0px))`,
          left: '50%',
          transform: 'translateX(-50%)',
          zIndex: 14,
          pointerEvents: 'none',
        }}
      >
        <AdSlot slotId="landing-footer" screen="landing" compact={isPortrait} />
      </div>
    </main>
  );
}

export default LandingPage;
