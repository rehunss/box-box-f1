import React, { useEffect, useState } from 'react';
import { DEFAULT_SETTINGS, GRAPHICS_PRESETS, applyGraphicsPreset } from '../sim/settings.js';
import { clearCustomGamepadMapping, detectControllerGlyphFamily } from '../sim/gamepadManager.js';
import { HUD_FONT, INK, SETTINGS_THEME, cardStyle, unskewStyle } from './hudTheme.js';

const TABS = [
  { id: 'graphics', label: 'GRAPHICS' },
  { id: 'controls', label: 'CONTROLS' },
  { id: 'controller', label: 'CONTROLLER' },
  { id: 'audio', label: 'AUDIO & HUD' },
];

const TAB_DEFAULT_KEYS = {
  graphics: ['graphicsPreset', 'graphicsDetail', 'resolutionScale', 'adaptiveDpr', 'shadows', 'spectators', 'antialias', 'radioPortraitMode', 'cameraFov', 'showRacingLine', 'showPerfOverlay'],
  controls: ['physicsMode', 'steerSensitivity', 'steerLinearity', 'speedSteerDamping', 'counterSteerAssist', 'touchControlsMode', 'touchSteerStyle', 'touchAutoGas', 'tutorialCompleted'],
  controller: ['gamepadDeadzone', 'triggerCurve', 'rumbleStrength', 'adaptiveTriggersEnabled', 'adaptiveTriggerStrength'],
  audio: ['masterVolume', 'engineVolume', 'sfxVolume', 'radioVolume', 'muted', 'speedUnit', 'showMiniMap', 'colorblindMode', 'radioFrequency'],
};

const REMAP_ACTIONS = [
  { key: 'steer', label: 'STEER AXIS' },
  { key: 'throttle', label: 'THROTTLE (0-100%)' },
  { key: 'brake', label: 'BRAKE (0-100%)' },
  { key: 'boost', label: 'ERS BOOST' },
  { key: 'box', label: 'BOX REQUEST' },
  { key: 'limiter', label: '80 PIT LIMITER' },
  { key: 'camera', label: 'CYCLE CAMERA' },
  { key: 'radio', label: 'TEAM RADIO' },
  { key: 'lookBack', label: 'R3 / REARVIEW' },
  { key: 'resetCar', label: 'L3 / RESET CAR' },
  { key: 'gapMode', label: 'GAP TOGGLE' },
  { key: 'pause', label: 'PAUSE' },
];

const FAMILY_LABELS = {
  xbox: { label: 'XBOX / XINPUT', bg: '#22c55e', fg: INK },
  playstation: { label: 'PLAYSTATION', bg: '#3b82f6', fg: '#ffffff' },
  nintendo: { label: 'NINTENDO', bg: '#ef4444', fg: '#ffffff' },
  generic: { label: 'GENERIC HID', bg: '#64748b', fg: '#ffffff' },
};

function SliderRow({ label, desc, valueText, min, max, step, value, onChange, accent = '#22c55e' }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span style={{ fontSize: '10.5px', fontWeight: 900, letterSpacing: '0.09em', color: '#e2e8f0' }}>
          {label}
        </span>
        <span style={{ fontSize: '11px', fontWeight: 900, color: '#ffd22b' }}>{valueText}</span>
      </div>
      {desc && (
        <div style={{ fontSize: '9.5px', fontWeight: 600, color: '#94a3b8', lineHeight: 1.25 }}>
          {desc}
        </div>
      )}
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        style={{ width: '100%', accentColor: accent, cursor: 'pointer', minHeight: '22px' }}
      />
    </div>
  );
}

function PillGroup({ label, desc, options, value, onChange, accent = '#38bdf8' }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
      <span style={{ fontSize: '10.5px', fontWeight: 900, letterSpacing: '0.09em', color: '#e2e8f0' }}>
        {label}
      </span>
      {desc && (
        <div style={{ fontSize: '9.5px', fontWeight: 600, color: '#94a3b8', lineHeight: 1.25 }}>
          {desc}
        </div>
      )}
      <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap' }}>
        {options.map((opt) => {
          const active = opt.id === value;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => onChange(opt.id)}
              style={{
                flex: '1 1 auto',
                minHeight: '34px',
                padding: '5px 8px',
                borderRadius: '6px',
                border: `2px solid ${active ? accent : INK}`,
                background: active ? accent : '#222c38',
                color: active ? INK : '#e2e8f0',
                fontFamily: 'inherit',
                fontSize: '10px',
                fontWeight: 900,
                letterSpacing: '0.06em',
                cursor: 'pointer',
              }}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function readBrowserGamepadFallback() {
  if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') {
    return null;
  }
  const raw = Array.from(navigator.getGamepads() || []).filter(Boolean);
  if (raw.length === 0) return null;
  const pad = raw[0];
  const rt = pad.buttons?.[7]?.value ?? 0;
  const lt = pad.buttons?.[6]?.value ?? 0;
  const lx = pad.axes?.[0] ?? 0;
  return {
    connected: true,
    glyphFamily: detectControllerGlyphFamily(pad),
    pads: raw.map((p) => ({ index: p.index, id: p.id, name: p.id || 'Controller', mapping: p.mapping || '' })),
    throttlePct: Math.round(Math.max(0, Math.min(1, rt)) * 100),
    brakePct: Math.round(Math.max(0, Math.min(1, lt)) * 100),
    steer: Math.max(-1, Math.min(1, -lx)),
    capturingAction: null,
  };
}

export function SettingsModal({
  settings,
  inputController = null,
  controlledTabIndex = null,
  onTabChange,
  onUpdateSettings,
  onResetDefaults,
  onOpenFeedback,
  onOpenSupport,
  onClose,
}) {
  const [internalTab, setInternalTab] = useState('graphics');
  const tab =
    controlledTabIndex != null && TABS[controlledTabIndex]
      ? TABS[controlledTabIndex].id
      : internalTab;
  const setTab = (nextId) => {
    setInternalTab(nextId);
    const idx = TABS.findIndex((t) => t.id === nextId);
    if (idx >= 0) onTabChange?.(idx);
  };
  const [resetFeedback, setResetFeedback] = useState('');
  const [diag, setDiag] = useState({
    connected: false,
    glyphFamily: 'xbox',
    pads: [],
    throttlePct: 0,
    brakePct: 0,
    steer: 0,
    capturingAction: null,
  });
  const [dsStatus, setDsStatus] = useState({
    supported: false,
    connected: false,
    deviceName: '',
    error: null,
  });

  // Poll live diagnostics directly from hardware even on Landing/Garage/Pause!
  useEffect(() => {
    if (tab !== 'controller') return undefined;
    const tick = () => {
      const ctrl = inputController;
      if (ctrl?.pollDiagnosticsOnly) {
        ctrl.pollDiagnosticsOnly();
      }
      if (ctrl?.getInputDiagnostics) {
        const raw = ctrl.getInputDiagnostics();
        const d = raw?.gamepad ?? raw;
        if (d?.connected || !readBrowserGamepadFallback()) {
          setDiag({
            connected: Boolean(d?.connected),
            glyphFamily: d?.glyphFamily || 'xbox',
            pads: Array.isArray(d?.pads) ? d.pads : [],
            throttlePct: Math.round(d?.throttlePct ?? 0),
            brakePct: Math.round(d?.brakePct ?? 0),
            steer: Number.isFinite(d?.steer) ? d.steer : 0,
            capturingAction: d?.capturingAction ?? null,
          });
        } else {
          const fb = readBrowserGamepadFallback();
          if (fb) setDiag(fb);
        }
      } else {
        const fb = readBrowserGamepadFallback();
        if (fb) setDiag(fb);
        else {
          setDiag({
            connected: false,
            pads: [],
            throttlePct: 0,
            brakePct: 0,
            steer: 0,
            capturingAction: null,
          });
        }
      }
      const ds = ctrl?.getDualSense?.();
      if (ds?.getStatus) {
        setDsStatus(ds.getStatus());
      }
    };
    tick();
    const id = window.setInterval(tick, 66);
    window.addEventListener('gamepadconnected', tick);
    window.addEventListener('gamepaddisconnected', tick);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('gamepadconnected', tick);
      window.removeEventListener('gamepaddisconnected', tick);
    };
  }, [tab, inputController]);

  const flashReset = (msg) => {
    setResetFeedback(msg);
    window.setTimeout(() => setResetFeedback(''), 1800);
  };

  const update = (patch) => onUpdateSettings?.(patch);

  const handlePreset = (presetId) => {
    if (applyGraphicsPreset && GRAPHICS_PRESETS) {
      onUpdateSettings?.(applyGraphicsPreset(settings, presetId));
    } else {
      update({ graphicsPreset: presetId });
    }
  };

  const handleResetTab = () => {
    const keys = TAB_DEFAULT_KEYS[tab] || [];
    const patch = {};
    for (const k of keys) {
      if (k in DEFAULT_SETTINGS) patch[k] = DEFAULT_SETTINGS[k];
    }
    onUpdateSettings?.(patch);
    flashReset(`${tab.toUpperCase()} RESET!`);
  };

  const handleResetAll = () => {
    onResetDefaults?.();
    flashReset('RESET TO DEFAULTS!');
  };

  const handleStartBind = (action) => {
    const gm = inputController?.getGamepadManager?.();
    if (!gm?.startBindingCapture) return;
    gm.startBindingCapture(action, () => {
      setDiag((prev) => ({ ...prev, capturingAction: null }));
    });
    setDiag((prev) => ({ ...prev, capturingAction: action }));
  };

  const handleClearCustomMap = () => {
    try {
      clearCustomGamepadMapping?.();
    } catch {
      // ignore
    }
    const gm = inputController?.getGamepadManager?.();
    gm?.cancelBindingCapture?.();
    gm?.clearCustomMapping?.();
    setDiag((prev) => ({ ...prev, capturingAction: null }));
    flashReset('CUSTOM MAP CLEARED!');
  };

  const handleConnectDualSense = async () => {
    const ds = inputController?.getDualSense?.();
    if (!ds) return;
    if (dsStatus.connected) {
      await ds.disconnect?.();
    } else {
      await ds.connect?.();
    }
    setDsStatus(ds.getStatus());
  };

  return (
    <div
      data-testid="settings-modal"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 90,
        background: 'rgba(8, 12, 18, 0.72)',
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
          width: 'min(96vw, 620px)',
          maxHeight: 'min(92dvh, 660px)',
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
        {/* Neutral Theme-Independent Header */}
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
            <div style={{ fontSize: '9px', fontWeight: 900, letterSpacing: '0.16em', color: '#ffd22b' }}>
              BOX BOX! · SILVERSTONE GP
            </div>
            <div style={{ fontSize: '20px', fontWeight: 900, letterSpacing: '0.06em', lineHeight: 1.05 }}>
              SETTINGS
            </div>
          </div>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <button
              type="button"
              onClick={handleResetTab}
              style={{
                minHeight: '30px',
                padding: '4px 10px',
                borderRadius: '6px',
                border: `2px solid ${INK}`,
                background: '#334155',
                color: '#f1f5f9',
                fontFamily: 'inherit',
                fontSize: '9.5px',
                fontWeight: 900,
                cursor: 'pointer',
              }}
            >
              RESET TAB
            </button>
            <button
              type="button"
              data-testid="settings-close-btn"
              onClick={() => onClose && onClose()}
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
        </div>

        {/* 4-Tab Bar */}
        <div
          role="tablist"
          aria-label="Settings categories"
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(4, 1fr)',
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
                role="tab"
                aria-selected={active}
                data-testid={`settings-tab-${t.id}`}
                onClick={() => setTab(t.id)}
                style={{
                  minHeight: '36px',
                  padding: '6px 4px',
                  borderRadius: '6px',
                  border: `2px solid ${active ? '#ffd22b' : INK}`,
                  background: active ? '#ffd22b' : '#222c38',
                  color: active ? INK : '#cbd5e1',
                  fontFamily: 'inherit',
                  fontSize: '10px',
                  fontWeight: 900,
                  letterSpacing: '0.07em',
                  cursor: 'pointer',
                }}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        {/* Scrollable Body */}
        <div
          className="boxbox-scroll"
          style={{
            flex: 1,
            minHeight: 0,
            overflowY: 'auto',
            padding: '13px 16px 16px 16px',
            display: 'flex',
            flexDirection: 'column',
            gap: '13px',
          }}
        >
          {tab === 'graphics' && (
            <>
              <PillGroup
                label="GRAPHICS PRESET"
                desc="One-click bundle adjusting shadows, spectators, resolution, antialiasing, and radio portraits."
                value={settings.graphicsPreset}
                onChange={handlePreset}
                accent="#22c55e"
                options={[
                  { id: 'low', label: 'LOW' },
                  { id: 'medium', label: 'MEDIUM' },
                  { id: 'high', label: 'HIGH' },
                  { id: 'ultra', label: 'ULTRA' },
                ]}
              />

              <PillGroup
                label="GRAPHICS DETAIL"
                desc="Selects trackside mesh and material complexity independently of the preset."
                value={settings.graphicsDetail || 'preview'}
                onChange={(v) => update({ graphicsDetail: v })}
                options={[
                  { id: 'preview', label: 'STANDARD' },
                  { id: 'high', label: 'HIGH DETAIL' },
                ]}
              />

              <PillGroup
                label="RESOLUTION SCALE"
                desc="Internal 3D pixel density. Lower values boost FPS on phones and laptops."
                value={settings.resolutionScale}
                onChange={(v) => update({ resolutionScale: v })}
                options={[
                  { id: 0.75, label: '0.75x' },
                  { id: 1.0, label: '1.0x' },
                  { id: 1.25, label: '1.25x' },
                  { id: 1.5, label: '1.5x' },
                ]}
              />

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                <div>
                  <button
                    type="button"
                    aria-pressed={Boolean(settings.adaptiveDpr)}
                    data-testid="settings-adaptive-dpr-toggle"
                    onClick={() => update({ adaptiveDpr: !settings.adaptiveDpr })}
                    style={{
                      width: '100%',
                      minHeight: '36px',
                      borderRadius: '6px',
                      border: `2px solid ${settings.adaptiveDpr ? '#22c55e' : INK}`,
                      background: settings.adaptiveDpr ? '#22c55e' : '#222c38',
                      color: settings.adaptiveDpr ? INK : '#cbd5e1',
                      fontFamily: 'inherit',
                      fontSize: '10.5px',
                      fontWeight: 900,
                      cursor: 'pointer',
                    }}
                  >
                    ADAPTIVE DPR: {settings.adaptiveDpr ? 'ON' : 'OFF'}
                  </button>
                  <div style={{ fontSize: '9px', color: '#94a3b8', marginTop: '3px', fontWeight: 600 }}>
                    Automatically adjusts resolution during heavy scenes to keep frame rate smooth.
                  </div>
                </div>
                <div>
                  <button
                    type="button"
                    aria-pressed={Boolean(settings.showPerfOverlay)}
                    data-testid="settings-perf-overlay-toggle"
                    onClick={() => update({ showPerfOverlay: !settings.showPerfOverlay })}
                    style={{
                      width: '100%',
                      minHeight: '36px',
                      borderRadius: '6px',
                      border: `2px solid ${settings.showPerfOverlay ? '#38bdf8' : INK}`,
                      background: settings.showPerfOverlay ? '#38bdf8' : '#222c38',
                      color: settings.showPerfOverlay ? INK : '#cbd5e1',
                      fontFamily: 'inherit',
                      fontSize: '10.5px',
                      fontWeight: 900,
                      cursor: 'pointer',
                    }}
                  >
                    PERF OVERLAY: {settings.showPerfOverlay ? 'ON' : 'OFF'}
                  </button>
                  <div style={{ fontSize: '9px', color: '#94a3b8', marginTop: '3px', fontWeight: 600 }}>
                    Shows a compact live FPS and frame-time badge while driving.
                  </div>
                </div>
              </div>

              <PillGroup
                label="GRANDSTAND SPECTATORS"
                desc="Number of animated fans cheering inside Silverstone's grandstands."
                value={settings.spectators}
                onChange={(v) => update({ spectators: v })}
                options={[
                  { id: 'off', label: 'OFF' },
                  { id: 'half', label: 'HALF' },
                  { id: 'full', label: 'FULL' },
                ]}
              />

              <PillGroup
                label="RADIO PORTRAIT MODE"
                desc="Controls the live Team Radio face window. 2D Snapshot uses cached frames for maximum FPS."
                value={settings.radioPortraitMode}
                onChange={(v) => update({ radioPortraitMode: v })}
                accent="#a855f7"
                options={[
                  { id: '3d_high', label: '3D SMOOTH 30FPS' },
                  { id: '3d_lite', label: '3D LITE 20FPS' },
                  { id: '2d_snapshot', label: '2D FAST SNAPSHOT' },
                ]}
              />

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                <div>
                  <button
                    type="button"
                    aria-pressed={Boolean(settings.shadows)}
                    onClick={() => update({ shadows: !settings.shadows })}
                    style={{
                      width: '100%',
                      minHeight: '36px',
                      borderRadius: '6px',
                      border: `2px solid ${settings.shadows ? '#22c55e' : INK}`,
                      background: settings.shadows ? '#22c55e' : '#222c38',
                      color: settings.shadows ? INK : '#cbd5e1',
                      fontFamily: 'inherit',
                      fontSize: '11px',
                      fontWeight: 900,
                      cursor: 'pointer',
                    }}
                  >
                    SHADOWS: {settings.shadows ? 'ON' : 'OFF'}
                  </button>
                  <div style={{ fontSize: '9px', color: '#94a3b8', marginTop: '3px', fontWeight: 600 }}>
                    Dynamic sunlight shadows under cars &amp; grandstands.
                  </div>
                </div>
                <div>
                  <button
                    type="button"
                    aria-pressed={Boolean(settings.antialias)}
                    onClick={() => update({ antialias: !settings.antialias })}
                    style={{
                      width: '100%',
                      minHeight: '36px',
                      borderRadius: '6px',
                      border: `2px solid ${settings.antialias ? '#22c55e' : INK}`,
                      background: settings.antialias ? '#22c55e' : '#222c38',
                      color: settings.antialias ? INK : '#cbd5e1',
                      fontFamily: 'inherit',
                      fontSize: '11px',
                      fontWeight: 900,
                      cursor: 'pointer',
                    }}
                  >
                    ANTIALIAS: {settings.antialias ? 'ON' : 'OFF'}
                  </button>
                  <div style={{ fontSize: '9px', color: '#94a3b8', marginTop: '3px', fontWeight: 600 }}>
                    Smooths jagged edges along wings and track lines.
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                <button
                  type="button"
                  aria-pressed={settings.showRacingLine !== false}
                  data-testid="settings-racing-line-toggle"
                  onClick={() => update({ showRacingLine: !(settings.showRacingLine !== false) })}
                  style={{
                    width: '100%',
                    minHeight: '36px',
                    borderRadius: '6px',
                    border: `2px solid ${settings.showRacingLine !== false ? SETTINGS_THEME.toggleOn : SETTINGS_THEME.cardBorder}`,
                    background: settings.showRacingLine !== false ? SETTINGS_THEME.toggleOn : SETTINGS_THEME.toggleOff,
                    color: settings.showRacingLine !== false ? INK : SETTINGS_THEME.textMuted,
                    fontFamily: 'inherit',
                    fontSize: '11px',
                    fontWeight: 900,
                    cursor: 'pointer',
                  }}
                >
                  DYNAMIC RACING LINE: {settings.showRacingLine !== false ? 'ON' : 'OFF'}
                </button>
                <div style={{ fontSize: '9px', color: '#94a3b8', fontWeight: 600 }}>
                  Subtle translucent brake/lift/accelerate racing ribbon projected on the Silverstone track.
                </div>
              </div>

              <SliderRow
                label="CAMERA FOV"
                desc="Wider field of view exaggerates speed sensation; narrower shows corners larger."
                valueText={`${Math.round(settings.cameraFov ?? 50)}°`}
                min={45}
                max={72}
                step={1}
                value={settings.cameraFov ?? 50}
                onChange={(v) => update({ cameraFov: v })}
                accent="#38bdf8"
              />
            </>
          )}

          {tab === 'controls' && (
            <>
              <PillGroup
                label="PHYSICS MODE"
                desc="Arcade = indestructible high-grip fun. Realistic Sim = wheelspin, lockups, stronger dirty air & full component damage."
                value={settings.physicsMode || 'arcade'}
                onChange={(v) => update({ physicsMode: v })}
                accent="#f59e0b"
                options={[
                  { id: 'arcade', label: 'ARCADE MODE' },
                  { id: 'realistic', label: 'REALISTIC SIM' },
                ]}
              />

              <SliderRow
                label="STEERING SENSITIVITY"
                desc="How sharply the front wheels turn for a given stick, touch, or key input."
                valueText={`${(settings.steerSensitivity ?? 1).toFixed(2)}x`}
                min={0.5}
                max={2.0}
                step={0.05}
                value={settings.steerSensitivity ?? 1}
                onChange={(v) => update({ steerSensitivity: v })}
              />
              <SliderRow
                label="STEERING LINEARITY"
                desc="1.0 is direct linear response. Higher values give finer precision near center on straights."
                valueText={`${(settings.steerLinearity ?? 1.35).toFixed(2)}`}
                min={1.0}
                max={2.2}
                step={0.05}
                value={settings.steerLinearity ?? 1.35}
                onChange={(v) => update({ steerLinearity: v })}
                accent="#38bdf8"
              />
              <SliderRow
                label="SPEED STEER DAMPING"
                desc="Calms steering sensitivity above 250 km/h to avoid twitchy straight-line weaving."
                valueText={`${(settings.speedSteerDamping ?? 1).toFixed(2)}x`}
                min={0.5}
                max={1.6}
                step={0.05}
                value={settings.speedSteerDamping ?? 1}
                onChange={(v) => update({ speedSteerDamping: v })}
                accent="#f5c842"
              />
              <SliderRow
                label="COUNTER-STEER ASSIST"
                desc="Automatically catches rear slides when pushing past peak tyre grip."
                valueText={`${Math.round((settings.counterSteerAssist ?? 0.55) * 100)}%`}
                min={0}
                max={1}
                step={0.05}
                value={settings.counterSteerAssist ?? 0.55}
                onChange={(v) => update({ counterSteerAssist: v })}
                accent="#a855f7"
              />

              <PillGroup
                label="MOBILE TOUCH CONTROLS"
                desc="Auto shows on-screen steering and pedals on phones/tablets only."
                value={settings.touchControlsMode}
                onChange={(v) => update({ touchControlsMode: v })}
                options={[
                  { id: 'auto', label: 'AUTO' },
                  { id: 'on', label: 'ALWAYS ON' },
                  { id: 'off', label: 'OFF' },
                ]}
              />

              <PillGroup
                label="MOBILE STEERING STYLE"
                desc="Choose crisp Left/Right buttons or a continuous analog Drag Wheel pad."
                value={settings.touchSteerStyle}
                onChange={(v) => update({ touchSteerStyle: v })}
                accent="#f5c842"
                options={[
                  { id: 'buttons', label: 'LEFT / RIGHT BUTTONS' },
                  { id: 'wheel', label: 'DRAG WHEEL' },
                ]}
              />

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                <div>
                  <button
                    type="button"
                    aria-pressed={Boolean(settings.touchAutoGas)}
                    data-testid="settings-touch-autogas-toggle"
                    onClick={() => update({ touchAutoGas: !settings.touchAutoGas })}
                    style={{
                      width: '100%',
                      minHeight: '36px',
                      borderRadius: '6px',
                      border: `2px solid ${settings.touchAutoGas ? '#22c55e' : INK}`,
                      background: settings.touchAutoGas ? '#22c55e' : '#222c38',
                      color: settings.touchAutoGas ? INK : '#cbd5e1',
                      fontFamily: 'inherit',
                      fontSize: '10.5px',
                      fontWeight: 900,
                      cursor: 'pointer',
                    }}
                  >
                    TOUCH AUTO-GAS: {settings.touchAutoGas ? 'ON' : 'OFF'}
                  </button>
                  <div style={{ fontSize: '9px', color: '#94a3b8', marginTop: '3px', fontWeight: 600 }}>
                    Automatically accelerates on mobile touch unless you press brake.
                  </div>
                </div>
                <div>
                  <button
                    type="button"
                    aria-pressed={Boolean(settings.tutorialCompleted)}
                    data-testid="settings-tutorial-toggle"
                    onClick={() => update({ tutorialCompleted: !settings.tutorialCompleted })}
                    style={{
                      width: '100%',
                      minHeight: '36px',
                      borderRadius: '6px',
                      border: `2px solid ${settings.tutorialCompleted ? '#38bdf8' : INK}`,
                      background: settings.tutorialCompleted ? '#38bdf8' : '#222c38',
                      color: settings.tutorialCompleted ? INK : '#cbd5e1',
                      fontFamily: 'inherit',
                      fontSize: '10.5px',
                      fontWeight: 900,
                      cursor: 'pointer',
                    }}
                  >
                    TUTORIAL: {settings.tutorialCompleted ? 'DONE' : 'SHOW NEXT RACE'}
                  </button>
                  <div style={{ fontSize: '9px', color: '#94a3b8', marginTop: '3px', fontWeight: 600 }}>
                    Toggle off to replay the quick on-track controls intro.
                  </div>
                </div>
              </div>
            </>
          )}

          {tab === 'controller' && (
            <>
              <div
                style={{
                  background: '#1e2734',
                  border: `2px solid ${diag.connected ? '#22c55e' : INK}`,
                  borderRadius: '8px',
                  padding: '9px 12px',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px', gap: '8px', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '10.5px', fontWeight: 900, letterSpacing: '0.08em', color: diag.connected ? '#22e568' : '#9fb0c4' }}>
                    {diag.connected ? `CONNECTED · ${diag.pads[0]?.name || 'Gamepad'}` : 'NO CONTROLLER DETECTED — PRESS ANY BUTTON'}
                  </span>
                  {diag.connected && (() => {
                    const badge = FAMILY_LABELS[diag.glyphFamily] ?? FAMILY_LABELS.generic;
                    return (
                      <span
                        data-testid="controller-family-badge"
                        style={{
                          background: badge.bg,
                          color: badge.fg,
                          border: `1.5px solid ${INK}`,
                          borderRadius: '4px',
                          padding: '1px 6px',
                          fontSize: '8.5px',
                          fontWeight: 900,
                          letterSpacing: '0.08em',
                        }}
                      >
                        {badge.label}
                      </span>
                    );
                  })()}
                </div>
                <div style={{ fontSize: '9px', color: '#94a3b8', marginBottom: '6px', fontWeight: 600 }}>
                  Live hardware monitor works instantly on every screen. Supports XInput, Xbox, DualSense, Switch Pro, and DirectInput pads.
                </div>
                <div style={{ fontSize: '8.5px', color: '#cbd5e1', marginBottom: '7px', fontWeight: 700, background: '#131a23', borderRadius: '5px', padding: '5px 7px' }}>
                  RT/LT Gas &amp; Brake · LS Steer · RS Look · R3 Rearview · L3 Reset · A/✕ ERS &amp; Pit · B/○ Box · X/□ 80 Limiter · Y/△ Cam · LB/L1 X-Aero · RB/R1 Radio · D-Pad Tyres/Gap · Menu Pause
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '8px', fontSize: '9.5px', fontWeight: 900 }}>
                  <div>
                    <div style={{ color: '#9fb0c4', marginBottom: '2px' }}>THROTTLE {diag.throttlePct}%</div>
                    <div style={{ height: '8px', background: '#0f141b', borderRadius: '4px', overflow: 'hidden', border: `1.5px solid ${INK}` }}>
                      <div style={{ width: `${diag.throttlePct}%`, height: '100%', background: '#22c55e' }} />
                    </div>
                  </div>
                  <div>
                    <div style={{ color: '#9fb0c4', marginBottom: '2px' }}>BRAKE {diag.brakePct}%</div>
                    <div style={{ height: '8px', background: '#0f141b', borderRadius: '4px', overflow: 'hidden', border: `1.5px solid ${INK}` }}>
                      <div style={{ width: `${diag.brakePct}%`, height: '100%', background: '#ef4444' }} />
                    </div>
                  </div>
                  <div>
                    <div style={{ color: '#9fb0c4', marginBottom: '2px' }}>STEER {Math.round(diag.steer * 100)}%</div>
                    <div style={{ height: '8px', background: '#0f141b', borderRadius: '4px', position: 'relative', border: `1.5px solid ${INK}` }}>
                      <div
                        style={{
                          position: 'absolute',
                          top: 0,
                          bottom: 0,
                          left: `${50 - Math.max(-1, Math.min(1, diag.steer)) * 45}%`,
                          width: '8px',
                          transform: 'translateX(-50%)',
                          background: '#ffd22b',
                          borderRadius: '3px',
                        }}
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <SliderRow
                  label="DEADZONE"
                  desc="Ignores tiny stick drift near center."
                  valueText={`${Math.round((settings.gamepadDeadzone ?? 0.08) * 100)}%`}
                  min={0.02}
                  max={0.25}
                  step={0.01}
                  value={settings.gamepadDeadzone ?? 0.08}
                  onChange={(v) => update({ gamepadDeadzone: v })}
                  accent="#38bdf8"
                />
                <SliderRow
                  label="RUMBLE"
                  desc="Kerb, gravel, and collision vibration strength."
                  valueText={`${Math.round((settings.rumbleStrength ?? 0.7) * 100)}%`}
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.rumbleStrength ?? 0.7}
                  onChange={(v) => update({ rumbleStrength: v })}
                  accent="#f97316"
                />
              </div>

              <PillGroup
                label="ANALOG TRIGGER CURVE"
                desc="Linear = 1:1 pedal feel. Progressive/Precision give softer feathering out of slow corners."
                value={settings.triggerCurve}
                onChange={(v) => update({ triggerCurve: v })}
                options={[
                  { id: 'linear', label: 'LINEAR' },
                  { id: 'progressive', label: 'PROGRESSIVE' },
                  { id: 'precision', label: 'PRECISION' },
                ]}
              />

              <div style={{ background: '#1e2734', border: `2px solid ${INK}`, borderRadius: '8px', padding: '9px 11px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                  <span style={{ fontSize: '10px', fontWeight: 900, letterSpacing: '0.1em', color: '#ffd22b' }}>
                    UNIVERSAL REMAP (DIRECTINPUT / SWITCH / GENERIC)
                  </span>
                  <button
                    type="button"
                    onClick={handleClearCustomMap}
                    style={{
                      background: '#334155',
                      color: '#f8fafc',
                      border: `1.5px solid ${INK}`,
                      borderRadius: '4px',
                      padding: '2px 7px',
                      fontSize: '9px',
                      fontWeight: 900,
                      cursor: 'pointer',
                    }}
                  >
                    CLEAR MAP
                  </button>
                </div>
                <div style={{ fontSize: '9px', color: '#94a3b8', marginBottom: '7px', fontWeight: 600 }}>
                  Click any action and press a button or move a trigger/stick on your controller to bind it permanently.
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '5px' }}>
                  {REMAP_ACTIONS.map((item) => {
                    const capturing = diag.capturingAction === item.key;
                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => handleStartBind(item.key)}
                        style={{
                          minHeight: '32px',
                          padding: '4px',
                          borderRadius: '5px',
                          border: `2px solid ${capturing ? '#ffd22b' : INK}`,
                          background: capturing ? '#f59e0b' : '#263242',
                          color: capturing ? INK : '#e2e8f0',
                          fontFamily: 'inherit',
                          fontSize: '8.5px',
                          fontWeight: 900,
                          cursor: 'pointer',
                        }}
                      >
                        {capturing ? 'PRESS INPUT...' : `BIND ${item.label}`}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div style={{ background: '#172030', border: `2px solid #38bdf8`, borderRadius: '8px', padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <div>
                    <div style={{ fontSize: '11px', fontWeight: 900, letterSpacing: '0.09em', color: '#38bdf8' }}>
                      SONY DUALSENSE ADAPTIVE TRIGGERS (WEBHID)
                    </div>
                    <div style={{ fontSize: '9.5px', fontWeight: 700, color: '#9fb0c4', marginTop: '2px' }}>
                      {dsStatus.connected
                        ? `Connected: ${dsStatus.deviceName}`
                        : dsStatus.supported
                          ? 'Adds R2 wheelspin/kerb feedback & L2 hydraulic brake weight over USB-C in Chrome/Edge.'
                          : 'WebHID not available in this browser.'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleConnectDualSense}
                    disabled={!dsStatus.supported}
                    style={{
                      minHeight: '34px',
                      padding: '5px 11px',
                      borderRadius: '6px',
                      border: `2px solid ${INK}`,
                      background: dsStatus.connected ? '#ef4444' : dsStatus.supported ? '#38bdf8' : '#334155',
                      color: dsStatus.connected ? '#ffffff' : dsStatus.supported ? INK : '#94a3b8',
                      fontFamily: 'inherit',
                      fontSize: '10px',
                      fontWeight: 900,
                      cursor: dsStatus.supported ? 'pointer' : 'not-allowed',
                    }}
                  >
                    {dsStatus.connected ? 'DISCONNECT' : 'CONNECT USB-C DUALSENSE'}
                  </button>
                </div>

                {dsStatus.error && (
                  <div style={{ fontSize: '9.5px', fontWeight: 800, color: '#fca5a5' }}>{dsStatus.error}</div>
                )}

                <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                  <button
                    type="button"
                    aria-pressed={Boolean(settings.adaptiveTriggersEnabled)}
                    onClick={() => update({ adaptiveTriggersEnabled: !settings.adaptiveTriggersEnabled })}
                    style={{
                      minHeight: '32px',
                      padding: '4px 10px',
                      borderRadius: '5px',
                      border: `2px solid ${settings.adaptiveTriggersEnabled ? '#22c55e' : INK}`,
                      background: settings.adaptiveTriggersEnabled ? '#22c55e' : '#263242',
                      color: settings.adaptiveTriggersEnabled ? INK : '#e2e8f0',
                      fontFamily: 'inherit',
                      fontSize: '9.5px',
                      fontWeight: 900,
                      cursor: 'pointer',
                      flexShrink: 0,
                    }}
                  >
                    {settings.adaptiveTriggersEnabled ? 'ADAPTIVE ON' : 'ADAPTIVE OFF'}
                  </button>
                  <div style={{ flex: 1 }}>
                    <SliderRow
                      label="TRIGGER FORCE"
                      desc="Overall resistance strength for DualSense motors."
                      valueText={`${Math.round((settings.adaptiveTriggerStrength ?? 0.8) * 100)}%`}
                      min={0}
                      max={1}
                      step={0.05}
                      value={settings.adaptiveTriggerStrength ?? 0.8}
                      onChange={(v) => update({ adaptiveTriggerStrength: v })}
                      accent="#38bdf8"
                    />
                  </div>
                </div>
              </div>
            </>
          )}

          {tab === 'audio' && (
            <>
              <SliderRow
                label="MASTER VOLUME"
                desc="Global loudness for engine, sound effects, and team radio."
                valueText={settings.muted ? 'MUTED' : `${Math.round((settings.masterVolume ?? 0.55) * 100)}%`}
                min={0}
                max={1}
                step={0.05}
                value={settings.masterVolume ?? 0.55}
                onChange={(v) => update({ masterVolume: v })}
              />
              <SliderRow
                label="ENGINE SYNTH"
                desc="F1 V6 hybrid turbo pitch and ERS whine."
                valueText={`${Math.round((settings.engineVolume ?? 0.85) * 100)}%`}
                min={0}
                max={1}
                step={0.05}
                value={settings.engineVolume ?? 0.85}
                onChange={(v) => update({ engineVolume: v })}
                accent="#38bdf8"
              />
              <SliderRow
                label="SFX (KERBS / GUNS / IMPACTS)"
                desc="Wheel-guns, start light beeps, kerb buzz, gravel, and barrier thuds."
                valueText={`${Math.round((settings.sfxVolume ?? 0.9) * 100)}%`}
                min={0}
                max={1}
                step={0.05}
                value={settings.sfxVolume ?? 0.9}
                onChange={(v) => update({ sfxVolume: v })}
                accent="#f5c842"
              />
              <SliderRow
                label="TEAM RADIO CHIMES"
                desc="Iconic F1 beep-boop squelch and engineer cadence blips."
                valueText={`${Math.round((settings.radioVolume ?? 1.0) * 100)}%`}
                min={0}
                max={1}
                step={0.05}
                value={settings.radioVolume ?? 1.0}
                onChange={(v) => update({ radioVolume: v })}
                accent="#a855f7"
              />

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                <button
                  type="button"
                  aria-pressed={Boolean(settings.muted)}
                  onClick={() => update({ muted: !settings.muted })}
                  style={{
                    minHeight: '38px',
                    borderRadius: '6px',
                    border: `2px solid ${settings.muted ? '#ef4444' : '#22c55e'}`,
                    background: settings.muted ? '#ef4444' : '#22c55e',
                    color: settings.muted ? '#ffffff' : INK,
                    fontFamily: 'inherit',
                    fontSize: '11px',
                    fontWeight: 900,
                    cursor: 'pointer',
                  }}
                >
                  AUDIO: {settings.muted ? 'MUTED' : 'ON'}
                </button>
                <button
                  type="button"
                  aria-pressed={Boolean(settings.showMiniMap)}
                  onClick={() => update({ showMiniMap: !settings.showMiniMap })}
                  style={{
                    minHeight: '38px',
                    borderRadius: '6px',
                    border: `2px solid ${settings.showMiniMap ? '#38bdf8' : INK}`,
                    background: settings.showMiniMap ? '#38bdf8' : '#222c38',
                    color: settings.showMiniMap ? INK : '#cbd5e1',
                    fontFamily: 'inherit',
                    fontSize: '11px',
                    fontWeight: 900,
                    cursor: 'pointer',
                  }}
                >
                  MINI-MAP: {settings.showMiniMap ? 'ON' : 'OFF'}
                </button>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                <button
                  type="button"
                  aria-pressed={Boolean(settings.colorblindMode)}
                  data-testid="settings-colorblind-toggle"
                  onClick={() => update({ colorblindMode: !settings.colorblindMode })}
                  style={{
                    width: '100%',
                    minHeight: '36px',
                    borderRadius: '6px',
                    border: `2px solid ${settings.colorblindMode ? '#f5c842' : INK}`,
                    background: settings.colorblindMode ? '#f5c842' : '#222c38',
                    color: settings.colorblindMode ? INK : '#cbd5e1',
                    fontFamily: 'inherit',
                    fontSize: '11px',
                    fontWeight: 900,
                    cursor: 'pointer',
                  }}
                >
                  COLORBLIND MODE: {settings.colorblindMode ? 'ON' : 'OFF'}
                </button>
                <div style={{ fontSize: '9px', color: '#94a3b8', fontWeight: 600 }}>
                  Adds distinct shape symbols to tyre compounds and sector delta indicators.
                </div>
              </div>

              <PillGroup
                label="SPEED UNIT"
                desc="Displays live speedometer in metric km/h or imperial mph."
                value={settings.speedUnit}
                onChange={(v) => update({ speedUnit: v })}
                options={[
                  { id: 'kmh', label: 'KM/H' },
                  { id: 'mph', label: 'MPH' },
                ]}
              />

              <PillGroup
                label="TEAM RADIO FREQUENCY"
                desc="How often your race engineer and stewards chime in automatically."
                value={settings.radioFrequency}
                onChange={(v) => update({ radioFrequency: v })}
                accent="#a855f7"
                options={[
                  { id: 'quiet', label: 'QUIET' },
                  { id: 'normal', label: 'NORMAL' },
                  { id: 'chatty', label: 'CHATTY' },
                ]}
              />
            </>
          )}
        </div>

        {/* Sticky Footer with Prominent RESET ALL DEFAULTS */}
        <div
          style={{
            background: '#0f141b',
            borderTop: `2.5px solid ${INK}`,
            padding: '9px 16px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px',
          }}
        >
          <span style={{ fontSize: '10.5px', fontWeight: 900, color: '#22e568', letterSpacing: '0.08em' }}>
            {resetFeedback}
          </span>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <button
              type="button"
              data-testid="settings-support-btn"
              onClick={() => onOpenSupport && onOpenSupport()}
              style={{
                minHeight: '34px',
                padding: '6px 12px',
                borderRadius: '6px',
                border: `2px solid ${INK}`,
                background: '#ffdd00',
                color: INK,
                fontFamily: 'inherit',
                fontSize: '10.5px',
                fontWeight: 900,
                letterSpacing: '0.07em',
                cursor: 'pointer',
              }}
            >
              ☕ SUPPORT
            </button>
            <button
              type="button"
              data-testid="settings-feedback-btn"
              onClick={() => onOpenFeedback && onOpenFeedback()}
              style={{
                minHeight: '34px',
                padding: '6px 13px',
                borderRadius: '6px',
                border: `2px solid ${INK}`,
                background: '#38bdf8',
                color: INK,
                fontFamily: 'inherit',
                fontSize: '10.5px',
                fontWeight: 900,
                letterSpacing: '0.08em',
                cursor: 'pointer',
              }}
            >
              SEND FEEDBACK
            </button>
            <button
              type="button"
              data-testid="settings-reset-btn"
              onClick={handleResetAll}
              style={{
                minHeight: '34px',
                padding: '6px 14px',
                borderRadius: '6px',
                border: `2px solid ${INK}`,
                background: '#ef4444',
                color: '#ffffff',
                fontFamily: 'inherit',
                fontSize: '10.5px',
                fontWeight: 900,
                letterSpacing: '0.08em',
                cursor: 'pointer',
              }}
            >
              RESET ALL DEFAULTS
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default SettingsModal;
