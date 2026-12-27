import React from 'react';
import { CAMERA_LABELS } from '../scene/CameraRig.js';
import {
  DARK_PANEL,
  INK,
  PANEL_BG,
  cardStyle,
  getContrastTextColor,
  unskewStyle,
} from './hudTheme.js';

export function PauseOverlay({
  palette,
  aeroAuto = true,
  cameraMode = 'chase',
  volume = 0.55,
  muted = false,
  graphicsDetail = 'preview',
  showRacingLine = true,
  onVolumeChange,
  onMuteToggle,
  onGraphicsToggle,
  onRacingLineToggle,
  onResume,
  onRestartRace,
  onBackToGarage,
  onHome,
  onOpenSettings,
  onOpenSupport,
  onCameraCycle,
  onAeroModeToggle,
}) {
  const cameraLabel = CAMERA_LABELS[cameraMode] ?? 'CHASE CAM';
  const headerFg = getContrastTextColor(palette.primary);
  const handleAction = (fn) => (event) => {
    event.currentTarget.blur();
    if (fn) fn();
  };

  return (
    <div
      data-testid="pause-overlay"
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(10, 14, 20, 0.58)',
        backdropFilter: 'blur(4px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 60,
        pointerEvents: 'auto',
        padding: '20px',
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: '384px',
          background: DARK_PANEL,
          border: `4px solid ${INK}`,
          boxShadow: `8px 8px 0 ${INK}`,
          borderRadius: '10px',
          overflow: 'hidden',
          color: '#ffffff',
        }}
      >
        <div
          style={{
            background: palette.primary,
            color: headerFg,
            borderBottom: `3px solid ${INK}`,
            padding: '12px 18px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div>
            <div style={{ fontSize: '10px', fontWeight: 900, letterSpacing: '0.16em', opacity: 0.9 }}>
              SILVERSTONE GP
            </div>
            <div style={{ fontSize: '24px', fontWeight: 900, letterSpacing: '0.06em', lineHeight: 1.05 }}>
              RACE PAUSED
            </div>
          </div>
          <span
            style={{
              background: '#ffffff',
              color: INK,
              border: `2.5px solid ${INK}`,
              borderRadius: '5px',
              padding: '3px 8px',
              fontSize: '11px',
              fontWeight: 900,
            }}
          >
            ESC
          </span>
        </div>

        <div style={{ padding: '14px 18px 16px 18px', display: 'flex', flexDirection: 'column', gap: '9px' }}>
          <button
            type="button"
            onClick={handleAction(onResume)}
            style={{
              ...cardStyle,
              background: '#22c55e',
              color: INK,
              padding: '10px 16px',
              cursor: 'pointer',
              fontFamily: 'inherit',
              fontSize: '15px',
              fontWeight: 900,
              letterSpacing: '0.09em',
            }}
          >
            <span style={{ ...unskewStyle, display: 'inline-block' }}>RESUME RACE</span>
          </button>

          <button
            type="button"
            onClick={handleAction(onRestartRace)}
            style={{
              ...cardStyle,
              background: '#f5c842',
              color: INK,
              padding: '9px 16px',
              cursor: 'pointer',
              fontFamily: 'inherit',
              fontSize: '13.5px',
              fontWeight: 900,
              letterSpacing: '0.08em',
            }}
          >
            <span style={{ ...unskewStyle, display: 'inline-block' }}>RESTART SILVERSTONE GP</span>
          </button>

          <button
            type="button"
            data-testid="pause-settings-btn"
            onClick={handleAction(onOpenSettings)}
            style={{
              ...cardStyle,
              background: '#38bdf8',
              color: INK,
              padding: '9px 16px',
              cursor: 'pointer',
              fontFamily: 'inherit',
              fontSize: '13.5px',
              fontWeight: 900,
              letterSpacing: '0.08em',
            }}
          >
            <span style={{ ...unskewStyle, display: 'inline-block' }}>SETTINGS (GRAPHICS / PAD / AUDIO)</span>
          </button>

          <button
            type="button"
            data-testid="pause-support-btn"
            onClick={handleAction(onOpenSupport)}
            style={{
              ...cardStyle,
              background: '#ffdd00',
              color: INK,
              padding: '8px 14px',
              cursor: 'pointer',
              fontFamily: 'inherit',
              fontSize: '12px',
              fontWeight: 900,
              letterSpacing: '0.08em',
            }}
          >
            <span style={{ ...unskewStyle, display: 'inline-block' }}>☕ BUY ME A COFFEE</span>
          </button>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
            <button
              type="button"
              onClick={handleAction(onBackToGarage)}
              style={{
                ...cardStyle,
                background: PANEL_BG,
                color: INK,
                padding: '8px 10px',
                cursor: 'pointer',
                fontFamily: 'inherit',
                fontSize: '12px',
                fontWeight: 900,
                letterSpacing: '0.06em',
              }}
            >
              <span style={{ ...unskewStyle, display: 'inline-block' }}>TEAM GARAGE</span>
            </button>

            <button
              type="button"
              onClick={handleAction(onHome)}
              style={{
                ...cardStyle,
                background: '#cbd5e1',
                color: INK,
                padding: '8px 10px',
                cursor: 'pointer',
                fontFamily: 'inherit',
                fontSize: '12px',
                fontWeight: 900,
                letterSpacing: '0.06em',
              }}
            >
              <span style={{ ...unskewStyle, display: 'inline-block' }}>HOME</span>
            </button>
          </div>

          <div style={{ height: '2px', background: 'rgba(255,255,255,0.12)', margin: '2px 0' }} />

          {/* Audio Volume Slider + Mute */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: '10px', fontWeight: 900, letterSpacing: '0.1em', color: '#9fb0c4' }}>
                AUDIO VOLUME: {muted ? 'MUTED' : `${Math.round(volume * 100)}%`}
              </span>
              <button
                type="button"
                onClick={handleAction(onMuteToggle)}
                style={{
                  background: muted ? '#475569' : '#22c55e',
                  color: muted ? '#e2e8f0' : INK,
                  border: `2px solid ${INK}`,
                  borderRadius: '4px',
                  padding: '2px 7px',
                  fontSize: '9px',
                  fontWeight: 900,
                  fontFamily: 'inherit',
                  cursor: 'pointer',
                }}
              >
                {muted ? 'UNMUTE' : 'SFX ON'}
              </button>
            </div>
            <input
              type="range"
              min="0"
              max="100"
              value={Math.round(volume * 100)}
              onChange={(e) => onVolumeChange && onVolumeChange(Number(e.target.value) / 100)}
              style={{ width: '100%', accentColor: '#22c55e', cursor: 'pointer' }}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
            <button
              type="button"
              onClick={handleAction(onCameraCycle)}
              style={{
                background: '#243040',
                color: '#ffffff',
                border: `2px solid ${INK}`,
                borderRadius: '6px',
                padding: '6px 4px',
                cursor: 'pointer',
                fontFamily: 'inherit',
                fontSize: '9.5px',
                fontWeight: 900,
                letterSpacing: '0.04em',
              }}
            >
              CAM: <span style={{ color: '#ffd22b' }}>{cameraLabel.split(' ')[0]}</span>
            </button>

            <button
              type="button"
              onClick={handleAction(onAeroModeToggle)}
              style={{
                background: aeroAuto ? '#243040' : '#00d2be',
                color: aeroAuto ? '#ffffff' : INK,
                border: `2px solid ${INK}`,
                borderRadius: '6px',
                padding: '6px 4px',
                cursor: 'pointer',
                fontFamily: 'inherit',
                fontSize: '9.5px',
                fontWeight: 900,
                letterSpacing: '0.04em',
              }}
            >
              AERO: <span style={{ color: aeroAuto ? '#38bdf8' : INK }}>{aeroAuto ? 'AUTO' : 'MAN'}</span>
            </button>

            <button
              type="button"
              onClick={handleAction(onRacingLineToggle)}
              style={{
                background: showRacingLine ? '#22c55e' : '#243040',
                color: showRacingLine ? INK : '#e2e8f0',
                border: `2px solid ${INK}`,
                borderRadius: '6px',
                padding: '6px 4px',
                cursor: 'pointer',
                fontFamily: 'inherit',
                fontSize: '9.5px',
                fontWeight: 900,
                letterSpacing: '0.04em',
              }}
            >
              LINE: {showRacingLine ? 'ON' : 'OFF'}
            </button>

            <button
              type="button"
              onClick={handleAction(onGraphicsToggle)}
              style={{
                background: graphicsDetail === 'high' ? '#38bdf8' : '#243040',
                color: graphicsDetail === 'high' ? INK : '#ffffff',
                border: `2px solid ${INK}`,
                borderRadius: '6px',
                padding: '6px 4px',
                cursor: 'pointer',
                fontFamily: 'inherit',
                fontSize: '9.5px',
                fontWeight: 900,
                letterSpacing: '0.04em',
              }}
            >
              GFX: {graphicsDetail === 'high' ? 'HIGH' : 'PREV'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default PauseOverlay;
