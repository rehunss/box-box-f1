import React from 'react';
import {
  COMPOUND_BUTTONS,
  COMPOUND_META,
  DARK_PANEL,
  INK,
  LED_COUNT,
  TYRE_CORNERS,
  cardStyle,
  getAeroDisplay,
  getContrastTextColor,
  getErsDisplay,
  getSurfaceDisplay,
  getTyreBlockColors,
  ledColorForIndex,
  unskewStyle,
} from './hudTheme.js';

const ARC_RADIUS = 58;
const ARC_CIRCUMFERENCE = Math.PI * ARC_RADIUS;

function getDamageColor(pct, punctured = false) {
  if (punctured || pct >= 75) return '#ef4444';
  if (pct >= 45) return '#f97316';
  if (pct >= 15) return '#f5c842';
  return '#22c55e';
}

function getAeroWakeBadge(aeroState) {
  if (aeroState === 'slipstream') {
    return { label: 'SLIPSTREAM', bg: '#00d2be', fg: INK };
  }
  if (aeroState === 'dirty') {
    return { label: 'DIRTY AIR', bg: '#f97316', fg: '#ffffff' };
  }
  return { label: 'CLEAN AIR', bg: '#166534', fg: '#dcfce7' };
}

function DamageSchematic({ damage }) {
  const fw = damage?.frontWing ?? 0;
  const rw = damage?.rearWing ?? 0;
  const sp = Math.max(damage?.sidepods ?? 0, damage?.floor ?? 0);
  const bodyDmg = damage?.body ?? 0;
  const detached = damage?.detached ?? {};
  const fwLost = Boolean(detached.frontWing);
  const rwLost = Boolean(detached.rearWing);
  const spLeftLost = Boolean(detached.sidepodLeft);
  const spRightLost = Boolean(detached.sidepodRight);
  const susp = damage?.suspension ?? {};
  const punc = damage?.punctures ?? {};
  const anyPunc = Boolean(punc.fl || punc.fr || punc.rl || punc.rr);

  return (
    <div
      data-testid="damage-schematic"
      style={{
        ...cardStyle,
        background: DARK_PANEL,
        padding: '6px 8px',
        width: '72px',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: '3px',
      }}
    >
      <div style={{ ...unskewStyle, fontSize: '8px', fontWeight: 900, letterSpacing: '0.1em', color: anyPunc || fwLost || rwLost ? '#ff5252' : '#9fb0c4' }}>
        {anyPunc ? 'PUNCTURE!' : fwLost ? 'F-WING LOST' : rwLost ? 'R-WING LOST' : 'DAMAGE'}
      </div>
      <svg width="46" height="72" viewBox="0 0 46 72" style={unskewStyle}>
        {/* Front Wing */}
        <rect
          x="7"
          y="4"
          width="32"
          height="6"
          rx="2"
          fill={fwLost ? '#7f1d1d' : getDamageColor(fw)}
          stroke={fwLost ? '#ff5252' : INK}
          strokeDasharray={fwLost ? '3 2' : 'none'}
          strokeWidth="1.5"
        />
        {/* Nose + Tub + Body */}
        <rect x="17" y="10" width="12" height="46" rx="4" fill={getDamageColor(Math.max(bodyDmg, sp * 0.6))} stroke={INK} strokeWidth="1.5" />
        {/* Left & Right Sidepods */}
        <rect x="11" y="25" width="7" height="22" rx="2" fill={getDamageColor(sp, spLeftLost)} stroke={INK} strokeWidth="1.4" />
        <rect x="28" y="25" width="7" height="22" rx="2" fill={getDamageColor(sp, spRightLost)} stroke={INK} strokeWidth="1.4" />
        {/* Rear Wing */}
        <rect
          x="9"
          y="58"
          width="28"
          height="7"
          rx="2"
          fill={rwLost ? '#7f1d1d' : getDamageColor(rw)}
          stroke={rwLost ? '#ff5252' : INK}
          strokeDasharray={rwLost ? '3 2' : 'none'}
          strokeWidth="1.5"
        />
        {/* 4 Wheels */}
        <rect x="3" y="12" width="7" height="12" rx="2" fill={getDamageColor(susp.fl ?? 0, punc.fl)} stroke={INK} strokeWidth="1.4" />
        <rect x="36" y="12" width="7" height="12" rx="2" fill={getDamageColor(susp.fr ?? 0, punc.fr)} stroke={INK} strokeWidth="1.4" />
        <rect x="3" y="43" width="7" height="13" rx="2" fill={getDamageColor(susp.rl ?? 0, punc.rl)} stroke={INK} strokeWidth="1.4" />
        <rect x="36" y="43" width="7" height="13" rx="2" fill={getDamageColor(susp.rr ?? 0, punc.rr)} stroke={INK} strokeWidth="1.4" />
      </svg>
    </div>
  );
}

export function TelemetryCluster({
  hud,
  palette,
  nextPitCompound = 'medium',
  pitState,
  physicsMode = 'arcade',
  speedUnit = 'kmh',
  compact = false,
  onCompoundSelect,
  onPitRequestToggle,
  onPitLimiterToggle,
}) {
  const rawSpeedKmh = hud?.speedKmh ?? 0;
  const speedDisplay = speedUnit === 'mph' ? Math.round(rawSpeedKmh * 0.621371) : rawSpeedKmh;
  const unitLabel = speedUnit === 'mph' ? 'MPH' : 'KM/H';
  const speed = hud?.speed ?? 0;
  const gearDisplay = speed < -0.5 ? 'R' : String(hud?.gear ?? 1);
  const rpm = Math.max(0, Math.min(1, hud?.rpm ?? 0.18));
  const activeAero = hud?.activeAero ?? 0;
  const inAeroZone = Boolean(hud?.inAeroZone);
  const aeroDisplay = getAeroDisplay(activeAero, inAeroZone);
  const wakeBadge = getAeroWakeBadge(hud?.aeroState ?? 'clean');
  const ers = Math.max(0, Math.min(1, hud?.ers ?? 1));
  const ersDisplay = getErsDisplay(hud?.ersMode ?? 'idle', ers);
  const surfaceInfo = getSurfaceDisplay(hud?.surface, hud?.wallScraping);

  // Fitted compound is read-only from live car telemetry (never changes until pit stop!)
  const fittedCompound = hud?.compound || 'soft';
  const fittedMeta = COMPOUND_META[fittedCompound] ?? COMPOUND_META.soft;
  const plannedNext = pitState?.nextCompound || nextPitCompound || 'medium';
  const pitRequested = Boolean(pitState?.pitRequested);
  const limiterOn = Boolean(pitState?.limiterOn);

  const tyreCorners = hud?.tyres?.corners ?? {};
  const litLeds = Math.max(0, Math.min(LED_COUNT, Math.round(((rpm - 0.22) / 0.74) * LED_COUNT)));

  const rpmFillLength = rpm * ARC_CIRCUMFERENCE;
  const arcStrokeColor = rpm > 0.84 ? '#ff2f4e' : rpm > 0.62 ? '#ffd22b' : '#22e568';

  const handleActionClick = (fn) => (event) => {
    event.currentTarget.blur();
    if (fn) fn();
  };

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'flex-end',
        gap: '10px',
        transform: compact ? 'scale(0.82)' : 'none',
        transformOrigin: 'bottom right',
      }}
    >
      {/* Realistic Sim Damage Schematic (hidden in Arcade Mode) */}
      {physicsMode === 'realistic' && <DamageSchematic damage={hud?.damage} />}

      {/* 4-Wheel Tyre Wear & Temp + Read-Only Fitted Badge + NEXT PIT Strategy */}
      <div
        style={{
          ...cardStyle,
          background: DARK_PANEL,
          color: '#ffffff',
          padding: '7px 10px 8px 10px',
          width: '170px',
          pointerEvents: 'auto',
        }}
      >
        <div style={unskewStyle}>
          {/* Fitted compound read-only header */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: '5px',
            }}
          >
            <span style={{ fontSize: '9px', fontWeight: 900, letterSpacing: '0.11em', color: '#9fb0c4' }}>
              FITTED
            </span>
            <span
              data-testid="fitted-compound-badge"
              style={{
                background: fittedMeta.bg,
                color: fittedMeta.fg,
                border: `1.5px solid ${INK}`,
                borderRadius: '4px',
                padding: '0.5px 6px',
                fontSize: '9px',
                fontWeight: 900,
                letterSpacing: '0.07em',
              }}
            >
              {fittedMeta.label}
            </span>
          </div>

          {/* 4-Wheel Wear/Temp Grid */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: '4px',
              marginBottom: '6px',
            }}
          >
            {TYRE_CORNERS.map(({ key, label }) => {
              const corner = tyreCorners[key] ?? { life: 1, temp: 68 };
              const life = Math.max(0, Math.min(1, corner.life ?? 1));
              const temp = corner.temp ?? 68;
              const pct = Math.round(life * 100);
              const isPunctured = Boolean(hud?.damage?.punctures?.[key]);
              const isFreshOptimal =
                !isPunctured && (hud?.tyres?.status === 'optimal' || life >= 0.85) && temp <= 114;
              const colors = isPunctured
                ? { bg: '#ef4444', fg: '#ffffff' }
                : isFreshOptimal
                  ? { bg: '#22c55e', fg: INK }
                  : getTyreBlockColors(life, temp);
              return (
                <div
                  key={key}
                  style={{
                    background: colors.bg,
                    color: colors.fg,
                    border: `2px solid ${INK}`,
                    borderRadius: '4px',
                    padding: '2.5px 4.5px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '1px',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'baseline',
                      justifyContent: 'space-between',
                      lineHeight: 1.05,
                    }}
                  >
                    <span style={{ fontSize: '8.5px', fontWeight: 900, opacity: 0.85 }}>{label}</span>
                    <span style={{ fontSize: '11.5px', fontWeight: 900 }}>{pct}%</span>
                  </div>
                  <div
                    style={{
                      fontSize: '8.5px',
                      fontWeight: 800,
                      lineHeight: 1,
                      opacity: 0.88,
                      textAlign: 'right',
                    }}
                  >
                    {Math.round(temp)}°C
                  </div>
                </div>
              );
            })}
          </div>

          {/* NEXT PIT Strategy Selector (never swaps tyres mid-lap!) */}
          <div
            style={{
              borderTop: '1.5px solid rgba(255,255,255,0.12)',
              paddingTop: '5px',
              display: 'flex',
              flexDirection: 'column',
              gap: '4px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '3px' }}>
              <span
                style={{
                  fontSize: '8px',
                  fontWeight: 900,
                  letterSpacing: '0.07em',
                  color: '#9fb0c4',
                  marginRight: '1px',
                }}
              >
                NEXT:
              </span>
              {COMPOUND_BUTTONS.map((btn) => {
                const isSelected = btn.id === plannedNext;
                return (
                  <button
                    key={btn.id}
                    type="button"
                    data-testid={`next-pit-btn-${btn.id}`}
                    onClick={handleActionClick(() => onCompoundSelect && onCompoundSelect(btn.id))}
                    title={`Select ${btn.label} for next pit stop (${btn.keyNum})`}
                    style={{
                      flex: 1,
                      padding: '2px 1px',
                      borderRadius: '4px',
                      border: `1.5px solid ${isSelected ? btn.color : INK}`,
                      background: isSelected ? btn.color : '#222b37',
                      color: isSelected ? btn.textOnActive : '#e2e8f0',
                      cursor: 'pointer',
                      fontFamily: 'inherit',
                      fontSize: '8.5px',
                      fontWeight: 900,
                      letterSpacing: '0.02em',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {btn.keyNum}:{btn.short}
                  </button>
                );
              })}
            </div>

            {/* BOX + 80 KM/H Pit Limiter Toggles */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px' }}>
              <button
                type="button"
                data-testid="pit-box-toggle"
                onClick={handleActionClick(onPitRequestToggle)}
                title="Request pit stop this lap (B)"
                style={{
                  padding: '3px 2px',
                  borderRadius: '4px',
                  border: `2px solid ${pitRequested ? '#00d2be' : INK}`,
                  background: pitRequested ? '#f97316' : '#222b37',
                  color: pitRequested ? '#ffffff' : '#cbd5e1',
                  cursor: 'pointer',
                  fontFamily: 'inherit',
                  fontSize: '8.5px',
                  fontWeight: 900,
                  letterSpacing: '0.06em',
                  boxShadow: pitRequested ? '0 0 8px rgba(249, 115, 22, 0.7)' : 'none',
                }}
              >
                {pitRequested ? 'B: BOX ON' : 'B: BOX'}
              </button>

              <button
                type="button"
                data-testid="pit-limiter-toggle"
                onClick={handleActionClick(onPitLimiterToggle)}
                title="Toggle 80 km/h pit lane speed limiter (L)"
                style={{
                  padding: '3px 2px',
                  borderRadius: '4px',
                  border: `2px solid ${limiterOn ? '#ffd22b' : INK}`,
                  background: limiterOn ? '#f5c842' : '#222b37',
                  color: limiterOn ? INK : '#cbd5e1',
                  cursor: 'pointer',
                  fontFamily: 'inherit',
                  fontSize: '8.5px',
                  fontWeight: 900,
                  letterSpacing: '0.06em',
                }}
              >
                {limiterOn ? 'L: 80 ON' : 'L: 80'}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Right Column: Aero Wake + Active Aero + Surface Pills + Curved Arc Tachometer Cluster */}
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '7px' }}>
        <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
          <div
            data-testid="aero-wake-pill"
            style={{
              ...cardStyle,
              background: wakeBadge.bg,
              color: wakeBadge.fg,
              padding: '3px 9px',
              fontSize: '10px',
              fontWeight: 900,
              letterSpacing: '0.09em',
            }}
          >
            <span style={{ ...unskewStyle, display: 'inline-block' }}>
              {wakeBadge.label}
            </span>
          </div>

          <div
            style={{
              ...cardStyle,
              border: `3px solid ${aeroDisplay.borderColor}`,
              boxShadow:
                aeroDisplay.glow !== 'none'
                  ? `4px 4px 0 ${INK}, ${aeroDisplay.glow}`
                  : `4px 4px 0 ${INK}`,
              background: aeroDisplay.bg,
              color: aeroDisplay.fg,
              padding: '3px 11px',
              fontSize: '11px',
              fontWeight: 900,
              letterSpacing: '0.1em',
            }}
          >
            <span style={{ ...unskewStyle, display: 'inline-block' }}>
              {aeroDisplay.label}
            </span>
          </div>

          <div
            style={{
              ...cardStyle,
              background: surfaceInfo.bg,
              color: surfaceInfo.fg,
              padding: '3px 11px',
              fontSize: '11px',
              fontWeight: 900,
              letterSpacing: '0.1em',
            }}
          >
            <span style={{ ...unskewStyle, display: 'inline-block' }}>
              {surfaceInfo.label}
            </span>
          </div>
        </div>

        {/* Main Broadcast Pod with Curved SVG Arc Tachometer */}
        <div
          data-testid="telemetry-cluster"
          style={{
            ...cardStyle,
            background: DARK_PANEL,
            color: '#ffffff',
            padding: '8px 14px 10px 14px',
            minWidth: '252px',
          }}
        >
          <div style={unskewStyle}>
            <div style={{ display: 'flex', gap: '4px', marginBottom: '4px' }}>
              {Array.from({ length: LED_COUNT }, (_, idx) => {
                const active = idx < litLeds;
                const ledColor = ledColorForIndex(idx);
                return (
                  <div
                    key={idx}
                    style={{
                      flex: 1,
                      height: '7px',
                      borderRadius: '2px',
                      border: `1.5px solid ${INK}`,
                      background: active ? ledColor : '#283240',
                      boxShadow: active ? `0 0 7px ${ledColor}` : 'none',
                    }}
                  />
                );
              })}
            </div>

            <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: '10px' }}>
              <div style={{ position: 'relative', width: '150px', height: '74px', flexShrink: 0 }}>
                <svg
                  width="150"
                  height="74"
                  viewBox="0 0 150 74"
                  data-testid="rpm-arc-tach"
                  style={{ display: 'block', overflow: 'visible' }}
                >
                  <path
                    d="M 17 66 A 58 58 0 0 1 133 66"
                    fill="none"
                    stroke="#24303e"
                    strokeWidth="12"
                    strokeLinecap="round"
                  />
                  <path
                    d="M 17 66 A 58 58 0 0 1 133 66"
                    fill="none"
                    stroke={INK}
                    strokeWidth="14"
                    strokeLinecap="round"
                    strokeOpacity="0.45"
                    strokeDasharray="2 12"
                  />
                  <path
                    d="M 17 66 A 58 58 0 0 1 133 66"
                    fill="none"
                    stroke={arcStrokeColor}
                    strokeWidth="9"
                    strokeLinecap="round"
                    strokeDasharray={`${rpmFillLength.toFixed(1)} ${ARC_CIRCUMFERENCE.toFixed(1)}`}
                    style={{
                      filter: `drop-shadow(0 0 5px ${arcStrokeColor})`,
                      transition: 'stroke-dasharray 50ms linear, stroke 80ms linear',
                    }}
                  />
                </svg>

                <div
                  style={{
                    position: 'absolute',
                    left: 0,
                    right: 0,
                    bottom: '2px',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    lineHeight: 0.9,
                  }}
                >
                  <span
                    style={{
                      fontSize: '42px',
                      fontWeight: 900,
                      letterSpacing: '-0.025em',
                      color: '#ffffff',
                    }}
                  >
                    {speedDisplay}
                  </span>
                  <span
                    style={{
                      fontSize: '10px',
                      fontWeight: 800,
                      color: '#9fb0c4',
                      letterSpacing: '0.12em',
                      marginTop: '2px',
                    }}
                  >
                    {unitLabel}
                  </span>
                </div>
              </div>

              <div
                style={{
                  background: palette.primary,
                  color: getContrastTextColor(palette.primary),
                  border: `3px solid ${INK}`,
                  borderRadius: '7px',
                  width: '56px',
                  height: '58px',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                  marginBottom: '2px',
                }}
              >
                <span style={{ fontSize: '9px', fontWeight: 900, letterSpacing: '0.1em', opacity: 0.9, lineHeight: 1 }}>
                  GEAR
                </span>
                <span style={{ fontSize: '32px', fontWeight: 900, lineHeight: 1 }}>
                  {gearDisplay}
                </span>
              </div>
            </div>

            <div style={{ marginTop: '6px', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span
                style={{
                  fontSize: '9.5px',
                  fontWeight: 900,
                  letterSpacing: '0.09em',
                  color: ersDisplay.labelColor,
                  textShadow: ersDisplay.labelGlow,
                  animation: ersDisplay.pulse ? 'f1HudHarvestPulse 0.55s ease-in-out infinite' : 'none',
                  whiteSpace: 'nowrap',
                }}
              >
                {ersDisplay.label}
              </span>
              <div
                style={{
                  flex: 1,
                  height: '7px',
                  background: '#242e3b',
                  border: `2px solid ${INK}`,
                  borderRadius: '4px',
                  overflow: 'hidden',
                }}
              >
                <div
                  style={{
                    width: `${Math.round(ers * 100)}%`,
                    height: '100%',
                    background: ersDisplay.barColor,
                    boxShadow: ersDisplay.barGlow,
                    transition: 'width 60ms linear',
                  }}
                />
              </div>
              <span style={{ fontSize: '9.5px', fontWeight: 800, color: '#9fb0c4', minWidth: '28px', textAlign: 'right' }}>
                {Math.round(ers * 100)}%
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default TelemetryCluster;
