import { useEffect, useState } from 'react';

function readViewport() {
  if (typeof window === 'undefined') {
    return {
      width: 1280,
      height: 720,
      isPortrait: false,
      isLandscape: true,
      isTouch: false,
      isCompact: false,
    };
  }
  const width = window.innerWidth || 1280;
  const height = window.innerHeight || 720;
  const isPortrait = height > width;
  const isLandscape = !isPortrait;
  let isCoarse = false;
  try {
    isCoarse = Boolean(window.matchMedia?.('(pointer: coarse)')?.matches);
  } catch {
    isCoarse = false;
  }
  const isTouch =
    isCoarse || (typeof navigator !== 'undefined' && (navigator.maxTouchPoints ?? 0) > 0);
  const isCompact = width < 820 || height < 520;
  return { width, height, isPortrait, isLandscape, isTouch, isCompact };
}

export function useViewport() {
  const [viewport, setViewport] = useState(readViewport);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const update = () => setViewport(readViewport());
    window.addEventListener('resize', update, { passive: true });
    window.addEventListener('orientationchange', update, { passive: true });
    const mq = window.matchMedia?.('(pointer: coarse)');
    if (mq?.addEventListener) mq.addEventListener('change', update);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
      if (mq?.removeEventListener) mq.removeEventListener('change', update);
    };
  }, []);

  return viewport;
}

export default useViewport;
