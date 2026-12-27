import { useEffect, useRef, useState } from 'react';

const FOCUS_STYLE_ID = 'boxbox-gp-focus-style';

function ensureFocusStyles() {
  if (typeof document === 'undefined' || document.getElementById(FOCUS_STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = FOCUS_STYLE_ID;
  style.textContent = `
    [data-gp-active="true"] {
      outline: 3px solid #ffd22b !important;
      outline-offset: 2px !important;
      box-shadow: 0 0 14px rgba(255, 210, 43, 0.72) !important;
    }
  `;
  document.head.appendChild(style);
}

function getActiveRoot() {
  if (typeof document === 'undefined') return null;
  const selectors = [
    '[data-testid="settings-modal"]',
    '[data-testid="pause-overlay"]',
    '[data-testid="race-finish-overlay"]',
    '[data-testid="multiplayer-lobby"]',
    '[data-testid="pre-race-menu"]',
    '[data-testid="landing-page"]',
  ];
  for (const sel of selectors) {
    const el = document.querySelector(sel);
    if (el) return el;
  }
  return document.body;
}

function getFocusableElements(root) {
  if (!root) return [];
  const raw = Array.from(
    root.querySelectorAll('button:not(:disabled), input[type="range"]:not(:disabled), select:not(:disabled), [data-gp-focus]'),
  );
  return raw.filter((el) => {
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  });
}

function pickSpatialNeighbor(current, list, dir) {
  if (!current || list.length === 0) return list[0] || null;
  const c = current.getBoundingClientRect();
  const cx = c.left + c.width * 0.5;
  const cy = c.top + c.height * 0.5;
  let best = null;
  let bestScore = Infinity;

  for (const el of list) {
    if (el === current) continue;
    const r = el.getBoundingClientRect();
    const rx = r.left + r.width * 0.5;
    const ry = r.top + r.height * 0.5;
    const dx = rx - cx;
    const dy = ry - cy;

    let valid = false;
    let primary = 0;
    let perp = 0;
    if (dir === 'up') {
      valid = dy < -4;
      primary = -dy;
      perp = Math.abs(dx);
    } else if (dir === 'down') {
      valid = dy > 4;
      primary = dy;
      perp = Math.abs(dx);
    } else if (dir === 'left') {
      valid = dx < -4;
      primary = -dx;
      perp = Math.abs(dy);
    } else if (dir === 'right') {
      valid = dx > 4;
      primary = dx;
      perp = Math.abs(dy);
    }

    if (!valid) continue;
    const score = primary + perp * 1.9;
    if (score < bestScore) {
      bestScore = score;
      best = el;
    }
  }
  return best || current;
}

function nudgeRangeSlider(el, deltaDir) {
  const min = Number(el.min || 0);
  const max = Number(el.max || 1);
  const step = Number(el.step || 0.05) || 0.05;
  const current = Number(el.value || min);
  const next = Math.max(min, Math.min(max, current + step * deltaDir));
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')?.set;
  if (setter) setter.call(el, String(next));
  else el.value = String(next);
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
}

export function useGamepadMenuNav({
  enabled = false,
  inputController = null,
  onBack,
  onTabPrev,
  onTabNext,
}) {
  const [controllerActive, setControllerActive] = useState(false);
  const [glyphFamily, setGlyphFamily] = useState('xbox');
  const activeElRef = useRef(null);
  const callbacksRef = useRef({ onBack, onTabPrev, onTabNext });
  callbacksRef.current = { onBack, onTabPrev, onTabNext };

  useEffect(() => {
    ensureFocusStyles();
  }, []);

  useEffect(() => {
    const clearHighlight = () => {
      if (activeElRef.current) {
        activeElRef.current.removeAttribute('data-gp-active');
        activeElRef.current = null;
      }
    };

    if (!enabled) {
      clearHighlight();
      return undefined;
    }

    const setHighlight = (el) => {
      if (activeElRef.current && activeElRef.current !== el) {
        activeElRef.current.removeAttribute('data-gp-active');
      }
      activeElRef.current = el;
      if (el) {
        el.setAttribute('data-gp-active', 'true');
        el.scrollIntoView?.({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
      }
    };

    const timer = window.setInterval(() => {
      const nav = inputController?.pollMenuInput?.(performance.now());
      if (!nav) return;

      if (nav.connected && nav.glyphFamily) {
        setGlyphFamily((prev) => (prev === nav.glyphFamily ? prev : nav.glyphFamily));
      }
      if (nav.active) {
        setControllerActive(true);
      } else if (!nav.connected) {
        setControllerActive(false);
        clearHighlight();
        return;
      }

      const root = getActiveRoot();
      const focusables = getFocusableElements(root);
      if (focusables.length === 0) return;

      let curr = activeElRef.current;
      if (!curr || !root.contains(curr)) {
        curr = focusables[0];
        if (nav.active) setHighlight(curr);
      }

      if (nav.tabPrev) {
        callbacksRef.current.onTabPrev?.();
        return;
      }
      if (nav.tabNext) {
        callbacksRef.current.onTabNext?.();
        return;
      }
      if (nav.back) {
        callbacksRef.current.onBack?.();
        return;
      }
      if (nav.confirm && curr) {
        curr.click?.();
        return;
      }

      if (curr && curr.tagName === 'INPUT' && curr.type === 'range') {
        if (nav.left) {
          nudgeRangeSlider(curr, -1);
          return;
        }
        if (nav.right) {
          nudgeRangeSlider(curr, 1);
          return;
        }
      }

      const dir = nav.up ? 'up' : nav.down ? 'down' : nav.left ? 'left' : nav.right ? 'right' : null;
      if (dir) {
        const next = pickSpatialNeighbor(curr, focusables, dir);
        if (next) setHighlight(next);
      }
    }, 33);

    return () => {
      window.clearInterval(timer);
      clearHighlight();
    };
  }, [enabled, inputController]);

  return { controllerActive, glyphFamily };
}

export default useGamepadMenuNav;
