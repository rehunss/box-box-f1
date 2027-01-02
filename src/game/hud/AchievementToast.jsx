import React from 'react';
import { HUD_FONT, INK, SETTINGS_THEME, cardStyle, unskewStyle } from './hudTheme.js';
import { useViewport } from './useViewport.js';

export function AchievementToast({ achievement = null }) {
  const vp = useViewport();

  if (!achievement) return null;

  const topOffset = vp.isPortrait
    ? 'calc(116px + env(safe-area-inset-top, 0px))'
    : 'calc(58px + env(safe-area-inset-top, 0px))';

  return (
    <div
      data-testid="achievement-toast"
      role="status"
      aria-live="polite"
      style={{
        position: 'fixed',
        top: topOffset,
        left: '50%',
        transform: 'translateX(-50%)',
        zIndex: 75,
        pointerEvents: 'none',
        width: 'min(90vw, 360px)',
        fontFamily: HUD_FONT,
        userSelect: 'none',
      }}
    >
      <div
        style={{
          ...cardStyle,
          background: SETTINGS_THEME.surface,
          border: '3px solid #f5c842',
          boxShadow: `6px 6px 0 ${INK}, 0 10px 24px rgba(0, 0, 0, 0.55)`,
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            background: '#f5c842',
            color: INK,
            padding: '3px 12px',
            borderBottom: `2px solid ${INK}`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <span
            style={{
              ...unskewStyle,
              display: 'inline-block',
              fontSize: '10px',
              fontWeight: 900,
              letterSpacing: '0.14em',
            }}
          >
            🏆 TROPHY UNLOCKED
          </span>
        </div>

        <div
          style={{
            ...unskewStyle,
            padding: '9px 14px',
            display: 'flex',
            alignItems: 'center',
            gap: '11px',
          }}
        >
          <div
            aria-hidden="true"
            style={{
              width: '40px',
              height: '40px',
              borderRadius: '8px',
              background: 'rgba(245, 200, 66, 0.16)',
              border: '2px solid #f5c842',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '22px',
              lineHeight: 1,
              flexShrink: 0,
            }}
          >
            {achievement.icon || '🏅'}
          </div>

          <div style={{ minWidth: 0, flex: 1 }}>
            <div
              style={{
                fontSize: '14.5px',
                fontWeight: 900,
                letterSpacing: '0.04em',
                color: SETTINGS_THEME.textPrimary,
                lineHeight: 1.15,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {achievement.title}
            </div>
            {achievement.subtitle && (
              <div
                style={{
                  marginTop: '2px',
                  fontSize: '11px',
                  fontWeight: 700,
                  color: SETTINGS_THEME.textMuted,
                  lineHeight: 1.25,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {achievement.subtitle}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default AchievementToast;
