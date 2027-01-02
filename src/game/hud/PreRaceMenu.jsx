import React, { useEffect } from 'react';
import { TEAMS_2026, getTeamPalette } from '../../borrowed/vehicle/liveries2026.js';
import { DIFFICULTY_PRESETS } from '../sim/aiDriver.js';
import { PIT_GARAGE_TEAM_ORDER, getRosterEntry, getTeamDrivers } from '../sim/roster.js';
import { ShowcaseCarScene } from '../scene/ShowcaseCarScene.jsx';
import { RivalChallengeBanner } from './RivalChallengeBanner.jsx';
import { useViewport } from './useViewport.js';
import {
  COMPOUND_BUTTONS,
  DARK_PANEL,
  HUD_FONT,
  INK,
  cardStyle,
  getSafeColorOnDark,
  unskewStyle,
} from './hudTheme.js';

const GRID_SLOTS = [
  { pos: 1, label: 'P1', sub: 'POLE' },
  { pos: 11, label: 'P11', sub: 'MIDFIELD' },
  { pos: 22, label: 'P22', sub: 'BACK' },
];

const LAP_PRESETS = [1, 3, 5, 10, 20];

const DIFFICULTY_ORDER = ['rookie', 'pro', 'chaos'];

const DIFFICULTY_SUB = {
  rookie: 'CHILL ARCADE',
  pro: 'BALANCED GP',
  chaos: 'ELBOWS OUT',
};

export function PreRaceMenu({
  teamId = 'ferrari',
  driverSlot = 1,
  compound = 'soft',
  difficulty = 'pro',
  gridPosition = 11,
  totalLaps = 5,
  physicsMode = 'arcade',
  sessionMode = 'race',
  showRacingLine = true,
  rivalChallenge = null,
  onDismissRivalChallenge,
  onTeamSelect,
  onDriverSlotSelect,
  onCompoundSelect,
  onDifficultySelect,
  onGridPositionSelect,
  onTotalLapsChange,
  onPhysicsModeSelect,
  onSessionModeChange,
  onRacingLineToggle,
  onBackHome,
  onOpenSettings,
  onStartRace,
}) {
  const isTimeTrial = sessionMode === 'time_trial';
  const vp = useViewport();
  const isNarrowBanner = vp.isPortrait || vp.width < 1100;
  const isMobilePortrait = vp.isPortrait || vp.width < 760;
  const palette = getTeamPalette(teamId);
  const teamDrivers = getTeamDrivers(teamId);
  const selectedRoster = getRosterEntry(teamId, driverSlot);
  const orderedTeamIds = Array.isArray(PIT_GARAGE_TEAM_ORDER) && PIT_GARAGE_TEAM_ORDER.length > 0
    ? PIT_GARAGE_TEAM_ORDER
    : TEAMS_2026.map((t) => t.id);
  const orderedTeams = orderedTeamIds
    .map((id) => TEAMS_2026.find((t) => t.id === id))
    .filter(Boolean);
  const safeAccent = getSafeColorOnDark(palette.accent || '#ffd22b', DARK_PANEL);
  const currentTeamIdx = Math.max(0, orderedTeams.findIndex((t) => t.id === teamId));
  const stepTeam = (dir) => {
    if (orderedTeams.length === 0) return;
    const nextIdx = (currentTeamIdx + dir + orderedTeams.length) % orderedTeams.length;
    const nextTeam = orderedTeams[nextIdx];
    if (nextTeam && onTeamSelect) onTeamSelect(nextTeam.id);
  };

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.repeat) return;
      if (event.code === 'Enter') {
        event.preventDefault();
        if (onStartRace) onStartRace();
      } else if (event.code === 'Digit1' && onCompoundSelect) {
        onCompoundSelect('soft');
      } else if (event.code === 'Digit2' && onCompoundSelect) {
        onCompoundSelect('medium');
      } else if (event.code === 'Digit3' && onCompoundSelect) {
        onCompoundSelect('hard');
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onStartRace, onCompoundSelect]);

  return (
    <main
      data-testid="pre-race-menu"
      style={{
        width: '100vw',
        height: '100vh',
        position: 'relative',
        overflow: 'hidden',
        background: '#121822',
        fontFamily: HUD_FONT,
        fontVariantNumeric: 'tabular-nums',
        userSelect: 'none',
      }}
    >
      {/* Live Silverstone Wing Garage Showcase (glides smoothly along pit lane!) */}
      <div style={{ position: 'absolute', inset: 0, zIndex: 1 }}>
        <ShowcaseCarScene
          mode="garage"
          teamId={teamId}
          compound={compound}
          number={selectedRoster.number}
          tCamColor={selectedRoster.tCamColor}
        />
      </div>

      {/* Subtle radial edge vignette so cards pop without darkening the hero car */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background:
            'radial-gradient(ellipse at 50% 52%, transparent 34%, rgba(10, 14, 20, 0.58) 100%)',
          pointerEvents: 'none',
          zIndex: 2,
        }}
      />

      {/* Overlay UI Shell */}
      <div
        style={{
          position: 'relative',
          zIndex: 10,
          height: '100%',
          boxSizing: 'border-box',
          padding: isMobilePortrait ? '12px 12px 20px' : '18px 24px',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: isMobilePortrait ? 'flex-start' : 'space-between',
          gap: isMobilePortrait ? '10px' : '0px',
          overflowY: isMobilePortrait ? 'auto' : 'visible',
          overflowX: 'hidden',
          pointerEvents: isMobilePortrait ? 'auto' : 'none',
        }}
      >
        {/* TOP HEADER BADGE */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: isMobilePortrait ? 'wrap' : 'nowrap',
            gap: isMobilePortrait ? '8px' : '12px',
            flexShrink: 0,
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              flexWrap: isMobilePortrait ? 'wrap' : 'nowrap',
              gap: isMobilePortrait ? '8px' : '10px',
              width: isMobilePortrait ? '100%' : 'auto',
            }}
          >
            <button
              type="button"
              data-testid="menu-home-btn"
              onClick={() => onBackHome && onBackHome()}
              style={{
                ...cardStyle,
                background: '#f7f9fc',
                color: INK,
                padding: isMobilePortrait ? '7px 10px' : '9px 13px',
                cursor: 'pointer',
                fontFamily: 'inherit',
                fontSize: isMobilePortrait ? '11px' : '12px',
                fontWeight: 900,
                letterSpacing: '0.08em',
                pointerEvents: 'auto',
              }}
            >
              <span style={{ ...unskewStyle, display: 'inline-block' }}>← HOME</span>
            </button>

            <button
              type="button"
              data-testid="menu-settings-btn"
              onClick={() => onOpenSettings && onOpenSettings()}
              style={{
                ...cardStyle,
                background: '#38bdf8',
                color: INK,
                padding: isMobilePortrait ? '7px 10px' : '9px 12px',
                cursor: 'pointer',
                fontFamily: 'inherit',
                fontSize: isMobilePortrait ? '11px' : '11.5px',
                fontWeight: 900,
                letterSpacing: '0.08em',
                pointerEvents: 'auto',
              }}
            >
              <span style={{ ...unskewStyle, display: 'inline-block' }}>SETTINGS</span>
            </button>

            <div
              style={{
                ...cardStyle,
                background: DARK_PANEL,
                color: '#ffffff',
                display: 'flex',
                alignItems: 'stretch',
                overflow: 'hidden',
                boxShadow: `6px 6px 0 ${INK}`,
                flex: isMobilePortrait ? '1 1 100%' : '0 0 auto',
                boxSizing: 'border-box',
              }}
            >
              <div style={{ width: isMobilePortrait ? '8px' : '12px', background: palette.primary, flexShrink: 0 }} />
              <div style={{ ...unskewStyle, padding: isMobilePortrait ? '6px 12px' : '8px 18px 8px 14px', minWidth: 0 }}>
                <div
                  style={{
                    fontSize: isMobilePortrait ? '8.5px' : '9.5px',
                    fontWeight: 900,
                    letterSpacing: isMobilePortrait ? '0.12em' : '0.18em',
                    color: isTimeTrial ? '#38bdf8' : safeAccent,
                  }}
                >
                  {isTimeTrial
                    ? '2026 SPEC · SOLO HOTLAP · 3D PB GHOST'
                    : `2026 SPEC · 22-CAR GRID · ${totalLaps}-LAP SPRINT`}
                </div>
                <div
                  style={{
                    fontSize: isMobilePortrait ? '16px' : '23px',
                    fontWeight: 900,
                    letterSpacing: '0.04em',
                    lineHeight: 1.05,
                  }}
                >
                  TEAM GARAGE <span style={{ color: '#ffd22b' }}>·</span> SILVERSTONE GP
                </div>
              </div>
            </div>
          </div>

          <div
            style={{
              ...cardStyle,
              background: isTimeTrial ? '#0ea5e9' : '#ef4444',
              color: isTimeTrial ? INK : '#ffffff',
              padding: isMobilePortrait ? '6px 10px' : '7px 14px',
              boxShadow: `5px 5px 0 ${INK}`,
              width: isMobilePortrait ? '100%' : 'auto',
              boxSizing: 'border-box',
            }}
          >
            <div style={{ ...unskewStyle, textAlign: 'center' }}>
              <div style={{ fontSize: '9px', fontWeight: 900, letterSpacing: '0.12em', color: isTimeTrial ? '#e0f2fe' : '#fef08a' }}>
                {isTimeTrial ? 'SOLO HOTLAP MODE' : 'MANDATORY FIA RULE'}
              </div>
              <div style={{ fontSize: '11.5px', fontWeight: 900, letterSpacing: '0.05em' }}>
                {isTimeTrial ? '⏱️ TIME TRIAL · HOTLAP SESSION' : '1 PIT STOP · OR +30s PENALTY'}
              </div>
            </div>
          </div>

          {!isMobilePortrait && (
          <div
            style={{
              ...cardStyle,
              background: 'rgba(22, 29, 38, 0.90)',
              color: '#ffffff',
              padding: '8px 16px',
            }}
          >
            <div style={{ ...unskewStyle, textAlign: 'right' }}>
              <div style={{ fontSize: '9.5px', fontWeight: 900, letterSpacing: '0.14em', color: '#9fb0c4' }}>
                SELECTED ENTRY
              </div>
              <div style={{ fontSize: '16px', fontWeight: 900, letterSpacing: '0.05em', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                <span
                  title={driverSlot === 1 ? 'Black T-Cam (Car 1)' : 'Yellow T-Cam (Car 2)'}
                  style={{
                    width: '10px',
                    height: '6px',
                    borderRadius: '2px',
                    background: selectedRoster.tCamColor || '#1a2028',
                    border: '1px solid #ffffff',
                    display: 'inline-block',
                  }}
                />
                <span style={{ color: safeAccent }}>#{selectedRoster.number}</span>
                <span>{selectedRoster.driverName}</span>
              </div>
            </div>
          </div>
          )}
        </div>

        {/* NARROW / MOBILE PORTRAIT RIVAL CHALLENGE STRIP (in normal flex flow — zero overlap!) */}
        {rivalChallenge && isNarrowBanner && (
          <div
            style={{
              alignSelf: 'center',
              flexShrink: 0,
              margin: '6px auto 2px',
              maxWidth: '100%',
              display: 'flex',
              justifyContent: 'center',
              pointerEvents: 'none',
            }}
          >
            <RivalChallengeBanner
              variant="menu"
              challenge={rivalChallenge}
              onDismiss={onDismissRivalChallenge}
              isPortrait={vp.isPortrait}
            />
          </div>
        )}

        {/* MIDDLE ROW: Left 11-Team Picker | Open Hero Center | Right Driver/Setup + CTA */}
        <div
          style={{
            position: 'relative',
            flex: isMobilePortrait ? 'none' : 1,
            minHeight: 0,
            display: 'flex',
            flexDirection: isMobilePortrait ? 'column' : 'row',
            alignItems: isMobilePortrait || isNarrowBanner ? 'stretch' : 'center',
            justifyContent: 'space-between',
            gap: isMobilePortrait ? '10px' : '20px',
            margin: isMobilePortrait ? '0' : (isNarrowBanner ? '6px 0 8px 0' : '12px 0 8px 0'),
          }}
        >
          {rivalChallenge && !isNarrowBanner && (
            <div
              style={{
                position: 'absolute',
                top: '2px',
                left: '50%',
                transform: 'translateX(-50%)',
                zIndex: 12,
                maxWidth: 'min(92vw, 560px)',
                display: 'flex',
                justifyContent: 'center',
                pointerEvents: 'none',
              }}
            >
              <RivalChallengeBanner
                variant="menu"
                challenge={rivalChallenge}
                onDismiss={onDismissRivalChallenge}
                isPortrait={false}
              />
            </div>
          )}
          {/* LEFT COLUMN: 11-Constructor Grid Picker */}
          <div
            style={{
              width: isMobilePortrait ? '100%' : '300px',
              boxSizing: 'border-box',
              maxHeight: isMobilePortrait ? '220px' : '100%',
              order: isMobilePortrait ? 2 : 0,
              background: 'rgba(18, 24, 33, 0.88)',
              border: `3px solid ${INK}`,
              boxShadow: `6px 6px 0 ${INK}`,
              borderRadius: '10px',
              overflow: 'hidden',
              display: 'flex',
              flexDirection: 'column',
              pointerEvents: 'auto',
            }}
          >
            <div
              style={{
                background: '#0f141b',
                borderBottom: `2.5px solid ${INK}`,
                padding: '6px 10px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '6px',
              }}
            >
              <span style={{ fontSize: '10px', fontWeight: 900, letterSpacing: '0.12em', color: '#f1f5f9' }}>
                PIT LANE GARAGES
              </span>
              <div style={{ display: 'flex', gap: '4px' }}>
                <button
                  type="button"
                  data-testid="garage-prev-team"
                  onClick={() => stepTeam(-1)}
                  style={{
                    background: '#222c38',
                    color: '#f8fafc',
                    border: `1.5px solid ${INK}`,
                    borderRadius: '4px',
                    padding: '2px 6px',
                    fontFamily: 'inherit',
                    fontSize: '9px',
                    fontWeight: 900,
                    cursor: 'pointer',
                  }}
                >
                  ◀ PREV
                </button>
                <button
                  type="button"
                  data-testid="garage-next-team"
                  onClick={() => stepTeam(1)}
                  style={{
                    background: '#222c38',
                    color: '#f8fafc',
                    border: `1.5px solid ${INK}`,
                    borderRadius: '4px',
                    padding: '2px 6px',
                    fontFamily: 'inherit',
                    fontSize: '9px',
                    fontWeight: 900,
                    cursor: 'pointer',
                  }}
                >
                  NEXT ▶
                </button>
              </div>
            </div>

            <div
              style={{
                padding: '5px',
                display: 'flex',
                flexDirection: 'column',
                gap: '3.5px',
                overflowY: 'auto',
              }}
            >
              {orderedTeams.map((team) => {
                const tp = getTeamPalette(team.id);
                const selected = team.id === teamId;
                const pair = getTeamDrivers(team.id);
                const rowSafeAccent = getSafeColorOnDark(tp.accent || '#ffd22b', DARK_PANEL);
                return (
                  <button
                    key={team.id}
                    type="button"
                    data-testid={`team-card-${team.id}`}
                    onClick={() => onTeamSelect && onTeamSelect(team.id)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '9px',
                      width: '100%',
                      padding: '5px 8px',
                      borderRadius: '6px',
                      border: selected ? `2.5px solid ${rowSafeAccent}` : `2px solid ${INK}`,
                      background: selected
                        ? 'rgba(255, 255, 255, 0.17)'
                        : 'rgba(255, 255, 255, 0.04)',
                      color: '#ffffff',
                      cursor: 'pointer',
                      fontFamily: 'inherit',
                      textAlign: 'left',
                      boxShadow: selected ? `0 0 12px ${tp.primary}55` : 'none',
                    }}
                  >
                    <span
                      style={{
                        width: '6px',
                        height: '26px',
                        borderRadius: '3px',
                        background: tp.primary,
                        border: `1.5px solid ${INK}`,
                        flexShrink: 0,
                      }}
                    />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div
                        style={{
                          fontSize: '12px',
                          fontWeight: 900,
                          letterSpacing: '0.03em',
                          lineHeight: 1.05,
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        {tp.gridName || tp.shortName}
                      </div>
                      <div
                        style={{
                          fontSize: '9.5px',
                          fontWeight: 700,
                          color: selected ? '#f8fafc' : '#9fb0c4',
                          lineHeight: 1.15,
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        {pair.map((d) => `${d.code} #${d.number}`).join('  ·  ')}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* RIGHT COLUMN: 2-Driver Picker + Race Setup Card + Start CTA */}
          <div
            style={{
              width: isMobilePortrait ? '100%' : '296px',
              maxHeight: isMobilePortrait ? 'none' : '100%',
              overflowY: isMobilePortrait ? 'visible' : 'auto',
              order: isMobilePortrait ? 1 : 0,
              boxSizing: 'border-box',
              background: 'rgba(18, 24, 33, 0.89)',
              border: `3px solid ${INK}`,
              boxShadow: `6px 6px 0 ${INK}`,
              borderRadius: '10px',
              padding: '12px 13px',
              display: 'flex',
              flexDirection: 'column',
              gap: '11px',
              color: '#ffffff',
              pointerEvents: 'auto',
            }}
          >
            {/* Session Mode Segmented Toggle: GRAND PRIX vs TIME TRIAL */}
            <div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '5px' }}>
                <button
                  type="button"
                  data-testid="session-mode-gp"
                  onClick={() => onSessionModeChange && onSessionModeChange('race')}
                  style={{
                    padding: '6px 4px',
                    borderRadius: '6px',
                    border: `2.5px solid ${!isTimeTrial ? '#ffd22b' : INK}`,
                    background: !isTimeTrial ? '#ffd22b' : '#222c38',
                    color: !isTimeTrial ? INK : '#e2e8f0',
                    cursor: 'pointer',
                    fontFamily: 'inherit',
                    fontSize: '10px',
                    fontWeight: 900,
                    letterSpacing: '0.04em',
                    whiteSpace: 'nowrap',
                  }}
                >
                  🏁 GRAND PRIX
                </button>
                <button
                  type="button"
                  data-testid="session-mode-tt"
                  onClick={() => onSessionModeChange && onSessionModeChange('time_trial')}
                  style={{
                    padding: '6px 4px',
                    borderRadius: '6px',
                    border: `2.5px solid ${isTimeTrial ? '#38bdf8' : INK}`,
                    background: isTimeTrial ? '#38bdf8' : '#222c38',
                    color: isTimeTrial ? INK : '#e2e8f0',
                    cursor: 'pointer',
                    fontFamily: 'inherit',
                    fontSize: '10px',
                    fontWeight: 900,
                    letterSpacing: '0.04em',
                    whiteSpace: 'nowrap',
                  }}
                >
                  ⏱️ TIME TRIAL
                </button>
              </div>
            </div>

            {/* 2-Driver Selector (Black T-Cam vs Yellow T-Cam) */}
            <div>
              <div style={{ fontSize: '9.5px', fontWeight: 900, letterSpacing: '0.14em', color: '#9fb0c4', marginBottom: '5px' }}>
                SELECT DRIVER · {palette.shortName}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                {teamDrivers.map((drv) => {
                  const active = drv.carSlot === driverSlot;
                  const tCamHex = drv.tCamColor || (drv.carSlot === 1 ? '#1a2028' : '#f5e628');
                  return (
                    <button
                      key={`${drv.teamId}-${drv.number}`}
                      type="button"
                      data-testid={`driver-slot-${drv.carSlot}`}
                      onClick={() => onDriverSlotSelect && onDriverSlotSelect(drv.carSlot)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '8px',
                        padding: '7px 9px',
                        borderRadius: '6px',
                        border: active ? `2.5px solid ${safeAccent}` : `2px solid ${INK}`,
                        background: active ? 'rgba(255, 255, 255, 0.16)' : '#222c38',
                        color: '#ffffff',
                        cursor: 'pointer',
                        fontFamily: 'inherit',
                        textAlign: 'left',
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: '12.5px', fontWeight: 900, lineHeight: 1.05 }}>
                          <span style={{ color: safeAccent }}>#{drv.number}</span>{' '}
                          {drv.driverName}
                        </div>
                        <div style={{ fontSize: '9px', fontWeight: 800, color: '#9fb0c4', marginTop: '1px' }}>
                          {drv.code} · {drv.carSlot === 1 ? 'BLACK T-CAM' : 'YELLOW T-CAM'}
                        </div>
                      </div>
                      <span
                        title="T-Cam Pod Color"
                        style={{
                          width: '14px',
                          height: '9px',
                          borderRadius: '3px',
                          background: tCamHex,
                          border: '1.5px solid #ffffff',
                          flexShrink: 0,
                        }}
                      />
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Physics Mode Selector: ARCADE vs REALISTIC SIM */}
            <div>
              <div style={{ fontSize: '9.5px', fontWeight: 900, letterSpacing: '0.14em', color: '#9fb0c4', marginBottom: '5px' }}>
                PHYSICS MODE
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
                <button
                  type="button"
                  data-testid="physics-btn-arcade"
                  onClick={() => onPhysicsModeSelect && onPhysicsModeSelect('arcade')}
                  style={{
                    padding: '6px 4px',
                    borderRadius: '6px',
                    border: `2.5px solid ${physicsMode === 'arcade' ? '#22c55e' : INK}`,
                    background: physicsMode === 'arcade' ? '#22c55e' : '#222c38',
                    color: physicsMode === 'arcade' ? INK : '#ffffff',
                    cursor: 'pointer',
                    fontFamily: 'inherit',
                    fontSize: '10.5px',
                    fontWeight: 900,
                    letterSpacing: '0.05em',
                  }}
                >
                  ARCADE MODE
                </button>
                <button
                  type="button"
                  data-testid="physics-btn-realistic"
                  onClick={() => onPhysicsModeSelect && onPhysicsModeSelect('realistic')}
                  style={{
                    padding: '6px 4px',
                    borderRadius: '6px',
                    border: `2.5px solid ${physicsMode === 'realistic' ? '#f59e0b' : INK}`,
                    background: physicsMode === 'realistic' ? '#f59e0b' : '#222c38',
                    color: physicsMode === 'realistic' ? INK : '#ffffff',
                    cursor: 'pointer',
                    fontFamily: 'inherit',
                    fontSize: '10.5px',
                    fontWeight: 900,
                    letterSpacing: '0.05em',
                  }}
                >
                  REALISTIC SIM
                </button>
              </div>
              <div style={{ fontSize: '8.5px', fontWeight: 700, color: '#cbd5e1', lineHeight: 1.25, marginTop: '4px' }}>
                {physicsMode === 'realistic'
                  ? 'Weight transfer, wheelspin, lockups, strong dirty air, full wing/sidepod damage, punctures & pit repairs.'
                  : 'Forgiving high-grip handling, auto stabilization, indestructible car, pure 350 km/h fun.'}
              </div>
            </div>

            {/* Starting Compound */}
            <div>
              <div style={{ fontSize: '9.5px', fontWeight: 900, letterSpacing: '0.14em', color: '#9fb0c4', marginBottom: '5px' }}>
                STARTING COMPOUND
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '6px' }}>
                {COMPOUND_BUTTONS.map((btn) => {
                  const active = compound === btn.id;
                  return (
                    <button
                      key={btn.id}
                      type="button"
                      data-testid={`compound-btn-${btn.id}`}
                      onClick={() => onCompoundSelect && onCompoundSelect(btn.id)}
                      style={{
                        padding: '7px 4px',
                        borderRadius: '6px',
                        border: `2.5px solid ${active ? btn.color : INK}`,
                        background: active ? btn.color : '#222c38',
                        color: active ? btn.textOnActive : '#e2e8f0',
                        cursor: 'pointer',
                        fontFamily: 'inherit',
                        fontSize: '11px',
                        fontWeight: 900,
                        letterSpacing: '0.05em',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: '1px',
                      }}
                    >
                      <span style={{ fontSize: '13.5px', lineHeight: 1 }}>{btn.short}</span>
                      <span style={{ fontSize: '8.5px', opacity: active ? 0.9 : 0.7 }}>{btn.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {isTimeTrial ? (
              <div
                data-testid="tt-setup-info"
                style={{
                  background: 'rgba(14, 165, 233, 0.14)',
                  border: `2px solid #38bdf8`,
                  borderRadius: '7px',
                  padding: '9px 10px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '4px',
                }}
              >
                <div style={{ fontSize: '10px', fontWeight: 900, letterSpacing: '0.12em', color: '#38bdf8' }}>
                  ⏱️ SILVERSTONE HOTLAP SESSION
                </div>
                <div style={{ fontSize: '10px', fontWeight: 800, color: '#e0f2fe', lineHeight: 1.35, letterSpacing: '0.03em' }}>
                  EMPTY TRACK · ROLLING START · 3D PB GHOST · PRESS R TO RESET LAP
                </div>
              </div>
            ) : (
              <>
            {/* AI Difficulty */}
            <div>
              <div style={{ fontSize: '9.5px', fontWeight: 900, letterSpacing: '0.14em', color: '#9fb0c4', marginBottom: '5px' }}>
                AI DIFFICULTY
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '6px' }}>
                {DIFFICULTY_ORDER.map((id) => {
                  const preset = DIFFICULTY_PRESETS?.[id] ?? { id, label: id.toUpperCase() };
                  const active = difficulty === id;
                  const accent = id === 'chaos' ? '#ef4444' : id === 'pro' ? '#38bdf8' : '#22c55e';
                  return (
                    <button
                      key={id}
                      type="button"
                      data-testid={`difficulty-btn-${id}`}
                      onClick={() => onDifficultySelect && onDifficultySelect(id)}
                      style={{
                        padding: '7px 4px',
                        borderRadius: '6px',
                        border: `2.5px solid ${active ? accent : INK}`,
                        background: active ? accent : '#222c38',
                        color: active && id !== 'chaos' ? INK : '#ffffff',
                        cursor: 'pointer',
                        fontFamily: 'inherit',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: '1px',
                      }}
                    >
                      <span style={{ fontSize: '10.5px', fontWeight: 900, letterSpacing: '0.06em' }}>
                        {preset.label}
                      </span>
                      <span style={{ fontSize: '7.5px', fontWeight: 800, opacity: 0.85 }}>
                        {DIFFICULTY_SUB[id]}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Starting Grid Position (P1 / P11 / P22) */}
            <div>
              <div style={{ fontSize: '9.5px', fontWeight: 900, letterSpacing: '0.14em', color: '#9fb0c4', marginBottom: '5px' }}>
                STARTING GRID
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '6px' }}>
                {GRID_SLOTS.map((slot) => {
                  const active = gridPosition === slot.pos;
                  return (
                    <button
                      key={slot.pos}
                      type="button"
                      data-testid={`grid-btn-${slot.pos}`}
                      onClick={() => onGridPositionSelect && onGridPositionSelect(slot.pos)}
                      style={{
                        padding: '6px 4px',
                        borderRadius: '6px',
                        border: `2.5px solid ${active ? '#ffd22b' : INK}`,
                        background: active ? '#ffd22b' : '#222c38',
                        color: active ? INK : '#ffffff',
                        cursor: 'pointer',
                        fontFamily: 'inherit',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: '1px',
                      }}
                    >
                      <span style={{ fontSize: '13.5px', fontWeight: 900, lineHeight: 1.05 }}>{slot.label}</span>
                      <span style={{ fontSize: '8px', fontWeight: 800, opacity: 0.85 }}>{slot.sub}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Race Laps (Single Player) */}
            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '5px' }}>
                <span style={{ fontSize: '9.5px', fontWeight: 900, letterSpacing: '0.14em', color: '#9fb0c4' }}>
                  RACE LAPS
                </span>
                <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <button
                    type="button"
                    data-testid="laps-dec-btn"
                    onClick={() => onTotalLapsChange?.(Math.max(1, totalLaps - 1))}
                    style={{
                      width: '22px',
                      height: '20px',
                      borderRadius: '4px',
                      border: `2px solid ${INK}`,
                      background: '#222c38',
                      color: '#ffffff',
                      cursor: 'pointer',
                      fontFamily: 'inherit',
                      fontSize: '12px',
                      fontWeight: 900,
                      lineHeight: 1,
                      padding: 0,
                    }}
                  >
                    −
                  </button>
                  <span
                    data-testid="laps-value"
                    style={{
                      minWidth: '28px',
                      textAlign: 'center',
                      fontSize: '12px',
                      fontWeight: 900,
                      color: '#ffd22b',
                    }}
                  >
                    {totalLaps}
                  </span>
                  <button
                    type="button"
                    data-testid="laps-inc-btn"
                    onClick={() => onTotalLapsChange?.(Math.min(52, totalLaps + 1))}
                    style={{
                      width: '22px',
                      height: '20px',
                      borderRadius: '4px',
                      border: `2px solid ${INK}`,
                      background: '#222c38',
                      color: '#ffffff',
                      cursor: 'pointer',
                      fontFamily: 'inherit',
                      fontSize: '12px',
                      fontWeight: 900,
                      lineHeight: 1,
                      padding: 0,
                    }}
                  >
                    +
                  </button>
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: '5px' }}>
                {LAP_PRESETS.map((laps) => {
                  const active = totalLaps === laps;
                  return (
                    <button
                      key={laps}
                      type="button"
                      data-testid={`laps-btn-${laps}`}
                      onClick={() => onTotalLapsChange?.(laps)}
                      style={{
                        padding: '5px 2px',
                        borderRadius: '5px',
                        border: `2px solid ${active ? '#38bdf8' : INK}`,
                        background: active ? '#38bdf8' : '#222c38',
                        color: active ? INK : '#e2e8f0',
                        cursor: 'pointer',
                        fontFamily: 'inherit',
                        fontSize: '11px',
                        fontWeight: 900,
                      }}
                    >
                      {laps}
                    </button>
                  );
                })}
              </div>
            </div>
              </>
            )}

            {/* Compact Racing Line Toggle */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
              <span style={{ fontSize: '9.5px', fontWeight: 900, letterSpacing: '0.12em', color: '#cbd5e1' }}>
                DYNAMIC RACING LINE
              </span>
              <button
                type="button"
                data-testid="menu-racing-line-toggle"
                onClick={() => onRacingLineToggle && onRacingLineToggle()}
                style={{
                  padding: '4px 10px',
                  borderRadius: '5px',
                  border: `2px solid ${showRacingLine ? '#22c55e' : INK}`,
                  background: showRacingLine ? '#22c55e' : '#222c38',
                  color: showRacingLine ? INK : '#e2e8f0',
                  cursor: 'pointer',
                  fontFamily: 'inherit',
                  fontSize: '9.5px',
                  fontWeight: 900,
                }}
              >
                RACING LINE: {showRacingLine ? 'ON' : 'OFF'}
              </button>
            </div>

            {/* CTA */}
            <button
              type="button"
              data-testid="start-race-btn"
              onClick={() => onStartRace && onStartRace()}
              style={{
                ...cardStyle,
                background: isTimeTrial ? '#38bdf8' : '#22c55e',
                color: INK,
                padding: '12px 10px',
                cursor: 'pointer',
                fontFamily: 'inherit',
                fontSize: '13.5px',
                fontWeight: 900,
                letterSpacing: '0.07em',
                boxShadow: isTimeTrial
                  ? `5px 5px 0 ${INK}, 0 0 18px rgba(56, 189, 248, 0.35)`
                  : `5px 5px 0 ${INK}, 0 0 18px rgba(34, 197, 94, 0.35)`,
                marginTop: '2px',
              }}
            >
              <span style={{ ...unskewStyle, display: 'inline-block' }}>
                {isTimeTrial ? 'START TIME TRIAL [ENTER]' : 'LIGHTS OUT — START RACE [ENTER]'}
              </span>
            </button>
          </div>
        </div>

        {/* Subtle Bottom Footer Hint (desktop only) */}
        {!isMobilePortrait && (
        <div style={{ display: 'flex', justifyContent: 'center' }}>
          <div
            style={{
              background: 'rgba(18, 24, 33, 0.82)',
              border: `2px solid ${INK}`,
              borderRadius: '6px',
              padding: '4.5px 14px',
              color: '#cbd5e1',
              fontSize: '10.5px',
              fontWeight: 800,
              letterSpacing: '0.05em',
            }}
          >
            <strong style={{ color: '#ffd22b' }}>WASD</strong> Drive ·{' '}
            <strong style={{ color: '#38bdf8' }}>Space</strong> Boost/Pit ·{' '}
            <strong style={{ color: '#f97316' }}>B</strong> Box ·{' '}
            <strong style={{ color: '#f5c842' }}>L</strong> 80 Limiter ·{' '}
            <strong style={{ color: '#f97316' }}>1/2/3</strong> Tyre ·{' '}
            <strong style={{ color: '#00d2be' }}>E</strong> Aero ·{' '}
            <strong style={{ color: '#ffffff' }}>C</strong> Cam ·{' '}
            <strong style={{ color: '#ffffff' }}>G</strong> Gap ·{' '}
            <strong style={{ color: '#ffffff' }}>Esc</strong> Pause
          </div>
        </div>
        )}
      </div>
    </main>
  );
}

export default PreRaceMenu;
