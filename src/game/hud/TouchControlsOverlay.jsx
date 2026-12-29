import React, { useCallback, useEffect, useRef, useState } from 'react';
import { INK } from './hudTheme.js';

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function hapticTap() {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(12);
    }
  } catch {
    // ignore unsupported vibration errors
  }
}

export function TouchControlsOverlay({
  steerStyle = 'buttons',
  isPortrait = false,
  pitPhase = 'none',
  ersActive = false,
  pitRequested = false,
  limiterOn = false,
  autoGas = true,
  onToggleAutoGas,
  onTouchInput,
  onVirtualAction,
}) {
  const [leftHeld, setLeftHeld] = useState(false);
  const [rightHeld, setRightHeld] = useState(false);
  const [wheelSteer, setWheelSteer] = useState(0);
  const [gasValue, setGasValue] = useState(0);
  const [brakeValue, setBrakeValue] = useState(0);
  const [boostHeld, setBoostHeld] = useState(false);
  const [rearHeld, setRearHeld] = useState(false);

  const steerStateRef = useRef({ left: false, right: false, wheel: 0 });
  const pedalsRef = useRef({ gas: 0, brake: 0, boost: false, lookBack: false });
  const pointersRef = useRef({
    left: null,
    right: null,
    wheel: null,
    gas: null,
    brake: null,
    boost: null,
  });
  const wheelBoxRef = useRef(null);
  const gasBoxRef = useRef(null);
  const brakeBoxRef = useRef(null);

  const emitInput = useCallback(() => {
    const s = steerStateRef.current;
    const p = pedalsRef.current;
    const steer =
      steerStyle === 'wheel'
        ? s.wheel
        : (s.left ? 1 : 0) - (s.right ? 1 : 0);
    const brake = clamp(p.brake, 0, 1);
    let throttle = clamp(p.gas, 0, 1);
    if (brake > 0) {
      throttle = 0;
    } else if (autoGas && pitPhase === 'none') {
      throttle = 1;
    }
    onTouchInput?.({
      steer: clamp(steer, -1, 1),
      throttle,
      brake,
      boost: Boolean(p.boost),
      lookBack: Boolean(p.lookBack),
    });
  }, [onTouchInput, steerStyle, autoGas, pitPhase]);

  useEffect(() => {
    emitInput();
  }, [emitInput]);

  useEffect(() => {
    return () => {
      onTouchInput?.({ steer: 0, throttle: 0, brake: 0, boost: false, lookBack: false });
    };
  }, [onTouchInput]);

  const computeVerticalPedal = (event, el) => {
    if (!el) return 1;
    const rect = el.getBoundingClientRect();
    if (rect.height <= 4) return 1;
    const ratio = clamp((rect.bottom - event.clientY) / rect.height, 0, 1);
    return clamp(0.85 + ratio * 0.15, 0.85, 1);
  };

  const computeHorizontalWheel = (event, el) => {
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const half = Math.max(24, rect.width * 0.44);
    // Convention in sim: +1 = LEFT, -1 = RIGHT
    return clamp((cx - event.clientX) / half, -1, 1);
  };

  const bindDir = (dir) => ({
    onPointerDown: (e) => {
      e.preventDefault();
      hapticTap();
      e.currentTarget.setPointerCapture?.(e.pointerId);
      pointersRef.current[dir] = e.pointerId;
      steerStateRef.current[dir] = true;
      if (dir === 'left') setLeftHeld(true);
      else setRightHeld(true);
      emitInput();
    },
    onPointerUp: (e) => {
      if (pointersRef.current[dir] !== e.pointerId) return;
      pointersRef.current[dir] = null;
      steerStateRef.current[dir] = false;
      if (dir === 'left') setLeftHeld(false);
      else setRightHeld(false);
      emitInput();
    },
    onPointerCancel: () => {
      pointersRef.current[dir] = null;
      steerStateRef.current[dir] = false;
      if (dir === 'left') setLeftHeld(false);
      else setRightHeld(false);
      emitInput();
    },
  });

  const bindPedal = (kind, refObj, setter) => ({
    onPointerDown: (e) => {
      e.preventDefault();
      hapticTap();
      e.currentTarget.setPointerCapture?.(e.pointerId);
      pointersRef.current[kind] = e.pointerId;
      const val = computeVerticalPedal(e, refObj.current);
      pedalsRef.current[kind] = val;
      setter(val);
      emitInput();
    },
    onPointerMove: (e) => {
      if (pointersRef.current[kind] !== e.pointerId) return;
      const val = computeVerticalPedal(e, refObj.current);
      pedalsRef.current[kind] = val;
      setter(val);
      emitInput();
    },
    onPointerUp: (e) => {
      if (pointersRef.current[kind] !== e.pointerId) return;
      pointersRef.current[kind] = null;
      pedalsRef.current[kind] = 0;
      setter(0);
      emitInput();
    },
    onPointerCancel: () => {
      pointersRef.current[kind] = null;
      pedalsRef.current[kind] = 0;
      setter(0);
      emitInput();
    },
  });

  const wheelHandlers = {
    onPointerDown: (e) => {
      e.preventDefault();
      hapticTap();
      e.currentTarget.setPointerCapture?.(e.pointerId);
      pointersRef.current.wheel = e.pointerId;
      const v = computeHorizontalWheel(e, wheelBoxRef.current);
      steerStateRef.current.wheel = v;
      setWheelSteer(v);
      emitInput();
    },
    onPointerMove: (e) => {
      if (pointersRef.current.wheel !== e.pointerId) return;
      const v = computeHorizontalWheel(e, wheelBoxRef.current);
      steerStateRef.current.wheel = v;
      setWheelSteer(v);
      emitInput();
    },
    onPointerUp: (e) => {
      if (pointersRef.current.wheel !== e.pointerId) return;
      pointersRef.current.wheel = null;
      steerStateRef.current.wheel = 0;
      setWheelSteer(0);
      emitInput();
    },
    onPointerCancel: () => {
      pointersRef.current.wheel = null;
      steerStateRef.current.wheel = 0;
      setWheelSteer(0);
      emitInput();
    },
  };

  const quickBtnStyle = (bg, fg = '#ffffff') => ({
    minWidth: '46px',
    minHeight: '44px',
    padding: '0 8px',
    borderRadius: '10px',
    border: `2.5px solid ${INK}`,
    background: bg,
    color: fg,
    fontFamily: 'inherit',
    fontSize: '10.5px',
    fontWeight: 900,
    letterSpacing: '0.06em',
    boxShadow: `2px 2px 0 ${INK}`,
    touchAction: 'none',
    pointerEvents: 'auto',
  });

  const effectiveGasVisual = brakeValue > 0 ? 0 : (autoGas && pitPhase === 'none' ? 1 : gasValue);
  const pedalH = isPortrait ? 124 : 112;
  const bottomSafe = `calc(${isPortrait ? 12 : 14}px + env(safe-area-inset-bottom, 0px))`;
  const steerHeight = steerStyle === 'wheel' ? 92 : (isPortrait ? 74 : 78);

  return (
    <div
      data-testid="touch-controls-overlay"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 34,
        pointerEvents: 'none',
        touchAction: 'none',
      }}
    >
      {/* Compact Auto-Gas toggle pill above left steering zone */}
      <button
        type="button"
        data-testid="touch-autogas-toggle"
        aria-pressed={Boolean(autoGas)}
        onPointerDown={(e) => {
          e.preventDefault();
          hapticTap();
          onToggleAutoGas?.(!autoGas);
        }}
        style={{
          position: 'fixed',
          bottom: `calc(${steerHeight + (isPortrait ? 24 : 26)}px + env(safe-area-inset-bottom, 0px))`,
          left: `calc(14px + env(safe-area-inset-left, 0px))`,
          minHeight: '36px',
          padding: '0 11px',
          borderRadius: '999px',
          border: `2.5px solid ${INK}`,
          background: autoGas ? '#22c55e' : 'rgba(22,29,38,0.88)',
          color: autoGas ? INK : '#f1f5f9',
          fontFamily: 'inherit',
          fontSize: '10px',
          fontWeight: 900,
          letterSpacing: '0.07em',
          boxShadow: `2px 2px 0 ${INK}`,
          touchAction: 'none',
          pointerEvents: 'auto',
        }}
      >
        AUTO GAS: {autoGas ? 'ON' : 'OFF'}
      </button>

      {/* Big tap-anywhere wheel-gun button during pit servicing */}
      {pitPhase === 'servicing' && (
        <button
          type="button"
          onPointerDown={(e) => {
            e.preventDefault();
            hapticTap();
            onVirtualAction?.('pitAction');
          }}
          style={{
            position: 'fixed',
            bottom: isPortrait ? '156px' : '142px',
            left: '50%',
            transform: 'translateX(-50%)',
            minWidth: '220px',
            minHeight: '58px',
            borderRadius: '14px',
            border: `3.5px solid ${INK}`,
            boxShadow: `5px 5px 0 ${INK}`,
            background: '#22c55e',
            color: INK,
            fontFamily: 'inherit',
            fontSize: '17px',
            fontWeight: 900,
            letterSpacing: '0.1em',
            pointerEvents: 'auto',
            touchAction: 'none',
          }}
        >
          FIRE WHEEL GUN!
        </button>
      )}

      {/* Quick ergonomic pill row */}
      <div
        style={{
          position: 'fixed',
          bottom: isPortrait ? `calc(${pedalH + 26}px + env(safe-area-inset-bottom, 0px))` : bottomSafe,
          left: '50%',
          transform: 'translateX(-50%)',
          display: 'flex',
          gap: '8px',
          alignItems: 'center',
        }}
      >
        <button
          type="button"
          onPointerDown={(e) => {
            e.preventDefault();
            hapticTap();
            onVirtualAction?.('box');
          }}
          style={quickBtnStyle(pitRequested ? '#f97316' : 'rgba(22,29,38,0.88)')}
        >
          BOX
        </button>
        <button
          type="button"
          onPointerDown={(e) => {
            e.preventDefault();
            hapticTap();
            onVirtualAction?.('limiter');
          }}
          style={quickBtnStyle(limiterOn ? '#f5c842' : 'rgba(22,29,38,0.88)', limiterOn ? INK : '#f1f5f9')}
        >
          80
        </button>
        <button
          type="button"
          onPointerDown={(e) => {
            e.preventDefault();
            hapticTap();
            onVirtualAction?.('radio');
          }}
          style={quickBtnStyle('#a855f7')}
        >
          RADIO
        </button>
        <button
          type="button"
          onPointerDown={(e) => {
            e.preventDefault();
            hapticTap();
            onVirtualAction?.('camera');
          }}
          style={quickBtnStyle('rgba(22,29,38,0.88)')}
        >
          CAM
        </button>
        <button
          type="button"
          data-testid="touch-rear-btn"
          onPointerDown={(e) => {
            e.preventDefault();
            hapticTap();
            e.currentTarget.setPointerCapture?.(e.pointerId);
            pedalsRef.current.lookBack = true;
            setRearHeld(true);
            emitInput();
          }}
          onPointerUp={() => {
            pedalsRef.current.lookBack = false;
            setRearHeld(false);
            emitInput();
          }}
          onPointerCancel={() => {
            pedalsRef.current.lookBack = false;
            setRearHeld(false);
            emitInput();
          }}
          style={quickBtnStyle(rearHeld ? '#38bdf8' : 'rgba(22,29,38,0.88)', rearHeld ? INK : '#38bdf8')}
        >
          REAR
        </button>
        <button
          type="button"
          onPointerDown={(e) => {
            e.preventDefault();
            hapticTap();
            onVirtualAction?.('pause');
          }}
          style={quickBtnStyle('rgba(22,29,38,0.88)')}
        >
          ⏸
        </button>
      </div>

      {/* LEFT STEERING */}
      <div
        style={{
          position: 'fixed',
          bottom: bottomSafe,
          left: `calc(14px + env(safe-area-inset-left, 0px))`,
          display: 'flex',
          gap: '10px',
          alignItems: 'flex-end',
          pointerEvents: 'auto',
        }}
      >
        {steerStyle === 'wheel' ? (
          <div
            ref={wheelBoxRef}
            {...wheelHandlers}
            style={{
              width: '148px',
              height: '92px',
              borderRadius: '18px',
              border: `3px solid ${INK}`,
              background: 'rgba(18, 24, 33, 0.78)',
              boxShadow: `3px 3px 0 ${INK}`,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              position: 'relative',
              touchAction: 'none',
            }}
          >
            <div style={{ fontSize: '9px', fontWeight: 900, color: '#9fb0c4', letterSpacing: '0.12em', marginBottom: '6px' }}>
              DRAG STEER
            </div>
            <div
              style={{
                width: '112px',
                height: '10px',
                borderRadius: '5px',
                background: '#26303d',
                position: 'relative',
              }}
            >
              <div
                style={{
                  position: 'absolute',
                  top: '50%',
                  left: `${(50 - wheelSteer * 44).toFixed(1)}%`,
                  transform: 'translate(-50%, -50%)',
                  width: '28px',
                  height: '28px',
                  borderRadius: '50%',
                  background: '#ffd22b',
                  border: `2.5px solid ${INK}`,
                }}
              />
            </div>
          </div>
        ) : (
          <>
            <button
              type="button"
              {...bindDir('left')}
              style={{
                width: isPortrait ? '74px' : '78px',
                height: isPortrait ? '74px' : '78px',
                borderRadius: '16px',
                border: `3px solid ${INK}`,
                background: leftHeld ? '#ffd22b' : 'rgba(18,24,33,0.78)',
                color: leftHeld ? INK : '#f8fafc',
                fontSize: '26px',
                fontWeight: 900,
                boxShadow: `3px 3px 0 ${INK}`,
                touchAction: 'none',
              }}
            >
              ◀
            </button>
            <button
              type="button"
              {...bindDir('right')}
              style={{
                width: isPortrait ? '74px' : '78px',
                height: isPortrait ? '74px' : '78px',
                borderRadius: '16px',
                border: `3px solid ${INK}`,
                background: rightHeld ? '#ffd22b' : 'rgba(18,24,33,0.78)',
                color: rightHeld ? INK : '#f8fafc',
                fontSize: '26px',
                fontWeight: 900,
                boxShadow: `3px 3px 0 ${INK}`,
                touchAction: 'none',
              }}
            >
              ▶
            </button>
          </>
        )}
      </div>

      {/* RIGHT PEDALS: ERS + Continuous BRAKE + Continuous GAS */}
      <div
        style={{
          position: 'fixed',
          bottom: bottomSafe,
          right: `calc(14px + env(safe-area-inset-right, 0px))`,
          display: 'flex',
          gap: '10px',
          alignItems: 'flex-end',
          pointerEvents: 'auto',
        }}
      >
        <button
          type="button"
          onPointerDown={(e) => {
            e.preventDefault();
            hapticTap();
            e.currentTarget.setPointerCapture?.(e.pointerId);
            pointersRef.current.boost = e.pointerId;
            pedalsRef.current.boost = true;
            setBoostHeld(true);
            emitInput();
          }}
          onPointerUp={(e) => {
            if (pointersRef.current.boost !== e.pointerId) return;
            pointersRef.current.boost = null;
            pedalsRef.current.boost = false;
            setBoostHeld(false);
            emitInput();
          }}
          onPointerCancel={() => {
            pointersRef.current.boost = null;
            pedalsRef.current.boost = false;
            setBoostHeld(false);
            emitInput();
          }}
          style={{
            width: '60px',
            height: '62px',
            borderRadius: '14px',
            border: `3px solid ${INK}`,
            background: boostHeld || ersActive ? '#38bdf8' : 'rgba(18,24,33,0.8)',
            color: boostHeld || ersActive ? INK : '#38bdf8',
            fontFamily: 'inherit',
            fontSize: '12px',
            fontWeight: 900,
            boxShadow: `3px 3px 0 ${INK}`,
            touchAction: 'none',
          }}
        >
          ERS
        </button>

        <div
          ref={brakeBoxRef}
          {...bindPedal('brake', brakeBoxRef, setBrakeValue)}
          style={{
            width: isPortrait ? '64px' : '68px',
            height: `${pedalH - 18}px`,
            borderRadius: '14px',
            border: `3px solid ${INK}`,
            background: 'rgba(18, 24, 33, 0.78)',
            position: 'relative',
            overflow: 'hidden',
            boxShadow: `3px 3px 0 ${INK}`,
            touchAction: 'none',
          }}
        >
          <div
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              bottom: 0,
              height: `${Math.round(brakeValue * 100)}%`,
              background: '#ef4444',
            }}
          />
          <div
            style={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '10px',
              fontWeight: 900,
              letterSpacing: '0.08em',
              color: '#ffffff',
            }}
          >
            BRK
          </div>
        </div>

        <div
          ref={gasBoxRef}
          {...bindPedal('gas', gasBoxRef, setGasValue)}
          style={{
            width: isPortrait ? '66px' : '72px',
            height: `${pedalH}px`,
            borderRadius: '14px',
            border: `3px solid ${INK}`,
            background: 'rgba(18, 24, 33, 0.78)',
            position: 'relative',
            overflow: 'hidden',
            boxShadow: `3px 3px 0 ${INK}`,
            touchAction: 'none',
          }}
        >
          <div
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              bottom: 0,
              height: `${Math.round(effectiveGasVisual * 100)}%`,
              background: autoGas && gasValue === 0 && brakeValue === 0 && pitPhase === 'none'
                ? 'rgba(34, 197, 94, 0.65)'
                : '#22c55e',
            }}
          />
          <div
            style={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '11px',
              fontWeight: 900,
              letterSpacing: '0.08em',
              color: '#ffffff',
            }}
          >
            GAS
          </div>
        </div>
      </div>
    </div>
  );
}

export default TouchControlsOverlay;
