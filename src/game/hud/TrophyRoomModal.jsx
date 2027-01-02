import React, { useEffect, useState } from 'react';
import {
  ACHIEVEMENTS,
  ACHIEVEMENT_CATEGORIES,
  getEquippedBadge,
} from '../sim/achievements.js';
import {
  HUD_FONT,
  INK,
  SETTINGS_THEME,
  cardStyle,
  unskewStyle,
} from './hudTheme.js';
import { useViewport } from './useViewport.js';

const CATEGORY_LABELS = Object.freeze({
  all: 'ALL',
  pace: 'PACE',
  pitwall: 'PIT WALL',
  chaos: 'CHAOS',
  mastery: 'MASTERY',
});

export function TrophyRoomModal({
  open = false,
  achievementState = null,
  onEquipBadge,
  onClose,
}) {
  const vp = useViewport();
  const [category, setCategory] = useState('all');

  useEffect(() => {
    if (!open) return undefined;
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

  const unlockedMap = achievementState?.unlocked ?? {};
  const totalCount = ACHIEVEMENTS.length;
  const unlockedCount = ACHIEVEMENTS.reduce(
    (sum, item) => sum + (unlockedMap[item.id] ? 1 : 0),
    0,
  );
  const progressPct = totalCount > 0 ? Math.round((unlockedCount / totalCount) * 100) : 0;
  const equippedBadge = getEquippedBadge(achievementState);
  const equippedId = equippedBadge?.id ?? achievementState?.equippedBadgeId ?? null;

  const visibleAchievements =
    category === 'all'
      ? ACHIEVEMENTS
      : ACHIEVEMENTS.filter((item) => item.category === category);

  const isSingleCol = vp.isPortrait || vp.width < 640;

  return (
    <div
      data-testid="trophy-room-modal"
      role="dialog"
      aria-modal="true"
      aria-label="Trophy Room"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
      onKeyDown={(e) => e.stopPropagation()}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 96,
        background: 'rgba(8, 12, 18, 0.78)',
        backdropFilter: 'blur(5px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '12px',
        boxSizing: 'border-box',
        fontFamily: HUD_FONT,
        userSelect: 'none',
      }}
    >
      <div
        style={{
          width: 'min(96vw, 660px)',
          maxHeight: 'min(92dvh, 690px)',
          background: SETTINGS_THEME.surface,
          border: `4px solid ${SETTINGS_THEME.cardBorder}`,
          boxShadow: `8px 8px 0 ${INK}`,
          borderRadius: '10px',
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
          color: SETTINGS_THEME.textPrimary,
          boxSizing: 'border-box',
        }}
      >
        {/* HEADER */}
        <div
          style={{
            background: SETTINGS_THEME.headerBg,
            borderBottom: `3px solid ${SETTINGS_THEME.cardBorder}`,
            padding: '10px 14px',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '8px',
              flexWrap: 'wrap',
            }}
          >
            <div style={{ minWidth: 0 }}>
              <div
                style={{
                  fontSize: '9px',
                  fontWeight: 900,
                  letterSpacing: '0.16em',
                  color: '#f5c842',
                }}
              >
                BOX BOX · CAREER MILESTONES
              </div>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px',
                  flexWrap: 'wrap',
                }}
              >
                <span
                  style={{
                    fontSize: '20px',
                    fontWeight: 900,
                    letterSpacing: '0.06em',
                    lineHeight: 1.08,
                  }}
                >
                  🏅 TROPHY ROOM
                </span>
                <span
                  data-testid="trophy-progress-badge"
                  style={{
                    padding: '2px 8px',
                    borderRadius: '12px',
                    border: '1.5px solid #f5c842',
                    background: 'rgba(245, 200, 66, 0.16)',
                    color: '#f5c842',
                    fontSize: '10.5px',
                    fontWeight: 900,
                    letterSpacing: '0.08em',
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {unlockedCount} / {totalCount} UNLOCKED
                </span>
              </div>
            </div>

            <button
              type="button"
              data-testid="trophy-close-btn"
              aria-label="Close Trophy Room"
              onClick={() => onClose?.()}
              style={{
                ...cardStyle,
                background: '#ef4444',
                color: '#ffffff',
                padding: '6px 13px',
                cursor: 'pointer',
                fontFamily: 'inherit',
                fontSize: '12px',
                fontWeight: 900,
                letterSpacing: '0.08em',
                flexShrink: 0,
              }}
            >
              <span style={{ ...unskewStyle, display: 'inline-block' }}>✕</span>
            </button>
          </div>

          {/* Progress Bar */}
          <div
            aria-label={`Unlocked ${unlockedCount} of ${totalCount} trophies`}
            style={{
              width: '100%',
              height: '7px',
              borderRadius: '999px',
              background: '#1e293b',
              border: `1px solid ${SETTINGS_THEME.cardBorder}`,
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                width: `${progressPct}%`,
                height: '100%',
                background: 'linear-gradient(90deg, #f5c842 0%, #22c55e 100%)',
                borderRadius: '999px',
                transition: 'width 220ms ease',
              }}
            />
          </div>
        </div>

        {/* EQUIPPED BADGE BAR + CATEGORY TABS */}
        <div
          style={{
            background: '#131a23',
            borderBottom: `2px solid ${INK}`,
            padding: '8px 12px',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
          }}
        >
          {/* Currently Equipped Badge Pill */}
          <div
            data-testid="equipped-badge-bar"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '8px',
              flexWrap: 'wrap',
              padding: '6px 10px',
              borderRadius: '7px',
              background: SETTINGS_THEME.card,
              border: `1.5px solid ${equippedBadge ? '#22c55e' : SETTINGS_THEME.cardBorder}`,
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                minWidth: 0,
                flex: 1,
              }}
            >
              <span
                style={{
                  fontSize: '9.5px',
                  fontWeight: 900,
                  letterSpacing: '0.1em',
                  color: equippedBadge ? '#22c55e' : SETTINGS_THEME.textMuted,
                  flexShrink: 0,
                }}
              >
                EQUIPPED BADGE
              </span>
              {equippedBadge ? (
                <span
                  data-testid="equipped-badge-pill"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                    padding: '2px 9px',
                    borderRadius: '14px',
                    background: 'rgba(34, 197, 94, 0.16)',
                    border: '1.5px solid #22c55e',
                    color: '#f8fafc',
                    fontSize: '11px',
                    fontWeight: 900,
                    letterSpacing: '0.04em',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  <span aria-hidden="true">{equippedBadge.icon}</span>
                  <span>{equippedBadge.title}</span>
                </span>
              ) : (
                <span
                  style={{
                    fontSize: '11px',
                    fontWeight: 700,
                    color: SETTINGS_THEME.textMuted,
                  }}
                >
                  None — equip any unlocked trophy to display on Share Cards
                </span>
              )}
            </div>

            {equippedBadge && (
              <button
                type="button"
                data-testid="unequip-badge-btn"
                onClick={() => onEquipBadge?.(null)}
                style={{
                  minHeight: '26px',
                  padding: '3px 10px',
                  borderRadius: '5px',
                  border: `1.5px solid ${SETTINGS_THEME.cardBorder}`,
                  background: '#222c38',
                  color: '#cbd5e1',
                  fontFamily: 'inherit',
                  fontSize: '9.5px',
                  fontWeight: 900,
                  letterSpacing: '0.08em',
                  cursor: 'pointer',
                  flexShrink: 0,
                }}
              >
                UNEQUIP
              </button>
            )}
          </div>

          {/* Category Filter Tabs */}
          <div
            role="tablist"
            aria-label="Trophy Categories"
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(5, minmax(0, 1fr))',
              gap: '5px',
            }}
          >
            {ACHIEVEMENT_CATEGORIES.map((cat) => {
              const active = category === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  data-testid={`trophy-tab-${cat}`}
                  onClick={() => setCategory(cat)}
                  style={{
                    minHeight: '32px',
                    padding: '5px 4px',
                    borderRadius: '6px',
                    border: `2px solid ${active ? '#f5c842' : INK}`,
                    background: active ? '#f5c842' : '#222c38',
                    color: active ? INK : '#cbd5e1',
                    fontFamily: 'inherit',
                    fontSize: isSingleCol ? '9px' : '10px',
                    fontWeight: 900,
                    letterSpacing: '0.06em',
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {CATEGORY_LABELS[cat] || cat.toUpperCase()}
                </button>
              );
            })}
          </div>
        </div>

        {/* TROPHY GRID BODY */}
        <div
          className="boxbox-scroll"
          data-testid="trophy-grid"
          style={{
            flex: 1,
            minHeight: '220px',
            overflowY: 'auto',
            overflowX: 'hidden',
            padding: '12px',
            display: 'grid',
            gridTemplateColumns: isSingleCol ? '1fr' : 'repeat(2, minmax(0, 1fr))',
            gap: '9px',
            alignContent: 'start',
          }}
        >
          {visibleAchievements.map((ach) => {
            const unlocked = Boolean(unlockedMap[ach.id]);
            const isEquipped = unlocked && equippedId === ach.id;

            return (
              <div
                key={ach.id}
                data-testid={`trophy-card-${ach.id}`}
                data-unlocked={unlocked ? 'true' : 'false'}
                style={{
                  background: unlocked ? SETTINGS_THEME.card : '#141c28',
                  border: `2px solid ${
                    isEquipped
                      ? '#22c55e'
                      : unlocked
                        ? '#f5c842'
                        : SETTINGS_THEME.cardBorder
                  }`,
                  borderRadius: '8px',
                  padding: '10px 11px',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  gap: '8px',
                  boxSizing: 'border-box',
                  minWidth: 0,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', minWidth: 0 }}>
                  <div
                    aria-hidden="true"
                    style={{
                      width: '38px',
                      height: '38px',
                      borderRadius: '8px',
                      background: unlocked
                        ? isEquipped
                          ? 'rgba(34, 197, 94, 0.16)'
                          : 'rgba(245, 200, 66, 0.14)'
                        : '#0f1622',
                      border: `1.5px solid ${
                        isEquipped
                          ? '#22c55e'
                          : unlocked
                            ? '#f5c842'
                            : SETTINGS_THEME.cardBorder
                      }`,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: '20px',
                      lineHeight: 1,
                      flexShrink: 0,
                      opacity: unlocked ? 1 : 0.45,
                      filter: unlocked ? 'none' : 'grayscale(0.75)',
                    }}
                  >
                    {ach.icon}
                  </div>

                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '6px',
                      }}
                    >
                      <span
                        style={{
                          fontSize: '13px',
                          fontWeight: 900,
                          color: unlocked ? SETTINGS_THEME.textPrimary : '#e2e8f0',
                          lineHeight: 1.2,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {ach.title}
                      </span>
                      {!unlocked && (
                        <span
                          style={{
                            padding: '1px 5px',
                            borderRadius: '4px',
                            background: '#222c38',
                            border: `1px solid ${SETTINGS_THEME.cardBorder}`,
                            color: '#cbd5e1',
                            fontSize: '8.5px',
                            fontWeight: 900,
                            letterSpacing: '0.08em',
                            flexShrink: 0,
                          }}
                        >
                          LOCKED
                        </span>
                      )}
                    </div>

                    <div
                      style={{
                        marginTop: '3px',
                        fontSize: '11px',
                        fontWeight: 600,
                        color: '#cbd5e1',
                        lineHeight: 1.35,
                      }}
                    >
                      {ach.subtitle || ach.hint}
                    </div>
                  </div>
                </div>

                {unlocked && (
                  <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                    <button
                      type="button"
                      data-testid="equip-badge-btn"
                      data-achievement-id={ach.id}
                      aria-pressed={isEquipped}
                      onClick={() => onEquipBadge?.(isEquipped ? null : ach.id)}
                      style={{
                        minHeight: '28px',
                        padding: '4px 11px',
                        borderRadius: '6px',
                        border: `2px solid ${isEquipped ? '#22c55e' : '#f5c842'}`,
                        background: isEquipped ? '#22c55e' : 'rgba(245, 200, 66, 0.16)',
                        color: isEquipped ? INK : '#f5c842',
                        fontFamily: 'inherit',
                        fontSize: '10px',
                        fontWeight: 900,
                        letterSpacing: '0.08em',
                        cursor: 'pointer',
                      }}
                    >
                      {isEquipped ? 'EQUIPPED ✓' : 'EQUIP BADGE'}
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* FOOTER */}
        <div
          style={{
            background: SETTINGS_THEME.headerBg,
            borderTop: `2px solid ${SETTINGS_THEME.cardBorder}`,
            padding: '7px 14px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
            fontSize: '10px',
            fontWeight: 800,
            color: SETTINGS_THEME.textMuted,
            letterSpacing: '0.07em',
          }}
        >
          <span>EQUIPPED BADGES APPEAR ON SHARE CARDS</span>
          <span>{progressPct}% COMPLETE</span>
        </div>
      </div>
    </div>
  );
}

export default TrophyRoomModal;
