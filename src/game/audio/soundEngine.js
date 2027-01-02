// Pure Web Audio API procedural F1 V6 Hybrid Turbo sound engine (100% Node-safe).

function clamp01(value, fallback = 0.55) {
  return Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : fallback;
}

function createNoopEngine(initialMuted = false, initialVolumes = {}) {
  let muted = Boolean(initialMuted);
  let masterVolume = clamp01(
    initialVolumes.masterVolume ?? initialVolumes.volume,
    0.55
  );
  let engineVolume = clamp01(initialVolumes.engineVolume, 0.85);
  let sfxVolume = clamp01(initialVolumes.sfxVolume, 0.9);
  let radioVolume = clamp01(initialVolumes.radioVolume, 1.0);
  return {
    unlock() {},
    updateTelemetry() {},
    playStartBeep() {},
    playWheelGun() {},
    playImpact() {},
    playGearShift() {},
    playRadioSquelch() {},
    playPassByWhoosh() {},
    playAchievementChime() {},
    setMuted(next) {
      muted = Boolean(next);
    },
    isMuted() {
      return muted;
    },
    setVolume(v) {
      if (Number.isFinite(v)) masterVolume = clamp01(v, masterVolume);
    },
    getVolume() {
      return masterVolume;
    },
    setBusVolumes(partial = {}) {
      if (!partial || typeof partial !== 'object') return;
      if (Number.isFinite(partial.masterVolume)) masterVolume = clamp01(partial.masterVolume, masterVolume);
      if (Number.isFinite(partial.engineVolume)) engineVolume = clamp01(partial.engineVolume, engineVolume);
      if (Number.isFinite(partial.sfxVolume)) sfxVolume = clamp01(partial.sfxVolume, sfxVolume);
      if (Number.isFinite(partial.radioVolume)) radioVolume = clamp01(partial.radioVolume, radioVolume);
    },
    getBusVolumes() {
      return { masterVolume, engineVolume, sfxVolume, radioVolume };
    },
    dispose() {},
  };
}

function createNoiseBuffer(ctx, seconds = 1.5) {
  const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * seconds));
  const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let seed = 1337;
  for (let i = 0; i < sampleCount; i += 1) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    data[i] = (seed / 2147483648) - 1;
  }
  return buffer;
}

export function createSoundEngine({
  muted: initialMuted = false,
  volume: initialVolume = 0.55,
  masterVolume: initialMasterVolume,
  engineVolume: initialEngineVolume = 0.85,
  sfxVolume: initialSfxVolume = 0.9,
  radioVolume: initialRadioVolume = 1.0,
} = {}) {
  const hasAudio =
    typeof window !== 'undefined' &&
    (typeof window.AudioContext === 'function' || typeof window.webkitAudioContext === 'function');
  if (!hasAudio) {
    return createNoopEngine(initialMuted, {
      volume: initialVolume,
      masterVolume: initialMasterVolume,
      engineVolume: initialEngineVolume,
      sfxVolume: initialSfxVolume,
      radioVolume: initialRadioVolume,
    });
  }

  let muted = Boolean(initialMuted);
  let masterVolume = clamp01(initialMasterVolume ?? initialVolume, 0.55);
  let engineVolume = clamp01(initialEngineVolume, 0.85);
  let sfxVolume = clamp01(initialSfxVolume, 0.9);
  let radioVolume = clamp01(initialRadioVolume, 1.0);
  let ctx = null;
  let masterGain = null;
  let masterCompressor = null;
  let engineBus = null;
  let sfxBus = null;
  let radioBus = null;
  let oscMain = null;
  let oscSub = null;
  let oscTurbo = null;
  let engineFilter = null;
  let engineGain = null;
  let turboGain = null;
  let noiseBuffer = null;
  let surfaceSource = null;
  let surfaceFilter = null;
  let surfaceGain = null;
  let lastGear = 1;
  let lastShiftAt = -1;
  let disposed = false;

  function applyBusGains() {
    if (!ctx) return;
    const now = ctx.currentTime;
    if (masterGain) {
      const target = muted ? 0 : masterVolume;
      masterGain.gain.setTargetAtTime(target, now, 0.03);
    }
    if (engineBus) {
      engineBus.gain.setTargetAtTime(engineVolume, now, 0.03);
    }
    if (sfxBus) {
      sfxBus.gain.setTargetAtTime(sfxVolume, now, 0.03);
    }
    if (radioBus) {
      radioBus.gain.setTargetAtTime(radioVolume, now, 0.03);
    }
  }

  function applyMasterGain() {
    applyBusGains();
  }

  function ensureInitialized() {
    if (disposed || ctx) return Boolean(ctx);
    try {
      const AudioCtor = window.AudioContext || window.webkitAudioContext;
      ctx = new AudioCtor();

      masterGain = ctx.createGain();
      masterGain.gain.value = muted ? 0 : masterVolume;
      if (typeof ctx.createDynamicsCompressor === 'function') {
        masterCompressor = ctx.createDynamicsCompressor();
        masterCompressor.threshold.value = -10;
        masterCompressor.knee.value = 12;
        masterCompressor.ratio.value = 6;
        masterCompressor.attack.value = 0.003;
        masterCompressor.release.value = 0.12;
        masterGain.connect(masterCompressor);
        masterCompressor.connect(ctx.destination);
      } else {
        masterGain.connect(ctx.destination);
      }

      // Continuous F1 V6 Hybrid Turbo synth chain
      engineBus = ctx.createGain();
      engineBus.gain.value = engineVolume;
      engineBus.connect(masterGain);

      // Dedicated SFX bus (start lights, wheel gun, impacts)
      sfxBus = ctx.createGain();
      sfxBus.gain.value = sfxVolume;
      sfxBus.connect(masterGain);

      // Dedicated Radio bus (team radio squelch & cadence blips)
      radioBus = ctx.createGain();
      radioBus.gain.value = radioVolume;
      radioBus.connect(masterGain);

      engineFilter = ctx.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 520;
      engineFilter.Q.value = 2.4;

      engineGain = ctx.createGain();
      engineGain.gain.value = 0;

      oscMain = ctx.createOscillator();
      oscMain.type = 'sawtooth';
      oscMain.frequency.value = 95;

      oscSub = ctx.createOscillator();
      oscSub.type = 'triangle';
      oscSub.frequency.value = 190;

      const subGain = ctx.createGain();
      subGain.gain.value = 0.42;

      oscMain.connect(engineFilter);
      oscSub.connect(subGain);
      subGain.connect(engineFilter);
      engineFilter.connect(engineGain);
      engineGain.connect(engineBus);

      // Subtle high ERS / turbo whistle
      oscTurbo = ctx.createOscillator();
      oscTurbo.type = 'sine';
      oscTurbo.frequency.value = 620;
      turboGain = ctx.createGain();
      turboGain.gain.value = 0;
      oscTurbo.connect(turboGain);
      turboGain.connect(engineBus);

      // Continuous filtered noise for kerb / gravel / grass / tyre slip
      noiseBuffer = createNoiseBuffer(ctx, 1.5);
      surfaceSource = ctx.createBufferSource();
      surfaceSource.buffer = noiseBuffer;
      surfaceSource.loop = true;

      surfaceFilter = ctx.createBiquadFilter();
      surfaceFilter.type = 'bandpass';
      surfaceFilter.frequency.value = 340;
      surfaceFilter.Q.value = 1.6;

      surfaceGain = ctx.createGain();
      surfaceGain.gain.value = 0;

      surfaceSource.connect(surfaceFilter);
      surfaceFilter.connect(surfaceGain);
      surfaceGain.connect(engineBus);

      oscMain.start();
      oscSub.start();
      oscTurbo.start();
      surfaceSource.start();
      return true;
    } catch {
      ctx = null;
      return false;
    }
  }

  function unlock() {
    if (disposed) return;
    if (!ensureInitialized()) return;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    applyMasterGain();
  }

  function updateTelemetry({
    rpm = 0.18,
    speedKmh = 0,
    gear = 1,
    throttle = 0,
    surface = 'asphalt',
    wallScraping = false,
    slipAngle = 0,
    ersMode = 'idle',
    paused = false,
    active = true,
  } = {}) {
    if (!ctx || disposed || ctx.state !== 'running') return;
    const now = ctx.currentTime;

    if (paused || !active || muted) {
      engineGain.gain.setTargetAtTime(0, now, 0.05);
      turboGain.gain.setTargetAtTime(0, now, 0.05);
      surfaceGain.gain.setTargetAtTime(0, now, 0.05);
      return;
    }

    const safeGear = Number.isFinite(gear) ? Math.max(1, Math.min(8, Math.round(gear))) : lastGear;
    if (safeGear !== lastGear && speedKmh > 25 && now - lastShiftAt > 0.12) {
      playGearShift(safeGear > lastGear ? 'up' : 'down');
      lastShiftAt = now;
    }
    lastGear = safeGear;

    const clampedRpm = Math.max(0.14, Math.min(1.05, Number.isFinite(rpm) ? rpm : 0.18));
    const speedFactor = Math.max(0, Math.min(1, Math.abs(speedKmh) / 340));
    const throttleBoost = Math.max(0, Math.min(1, Number.isFinite(throttle) ? throttle : 0));

    // V6 turbo harmonic sweep (crisp cartoony F1 whine without harsh ear fatigue)
    let limiterGainMult = 1;
    let limiterPitchMult = 1;
    if (clampedRpm >= 0.965 && throttleBoost > 0.5) {
      // Subtle 18Hz staccato rev-limiter bounce
      const pulse = Math.sin(now * Math.PI * 2 * 18);
      limiterGainMult = pulse > 0 ? 1.0 : 0.72;
      limiterPitchMult = pulse > 0 ? 1.0 : 0.972;
    }

    const baseFreq = (86 + clampedRpm * 245 + speedFactor * 60) * limiterPitchMult;
    oscMain.frequency.setTargetAtTime(baseFreq, now, 0.035);
    oscSub.frequency.setTargetAtTime(baseFreq * 2.01, now, 0.035);
    engineFilter.frequency.setTargetAtTime(360 + clampedRpm * 1450 + throttleBoost * 380, now, 0.04);

    const targetEngineGain = (0.045 + clampedRpm * 0.075 + throttleBoost * 0.03) * limiterGainMult;
    engineGain.gain.setTargetAtTime(targetEngineGain, now, 0.045);

    const ersTurboBoost = ersMode === 'deploy' ? 0.034 : ersMode === 'harvest' ? 0.018 : 0.008;
    const turboFreq = ersMode === 'harvest' ? 520 + speedFactor * 420 : 720 + clampedRpm * 980;
    oscTurbo.frequency.setTargetAtTime(turboFreq, now, 0.04);
    turboGain.gain.setTargetAtTime(speedFactor > 0.04 ? ersTurboBoost * (0.4 + speedFactor * 0.6) : 0, now, 0.06);

    // Surface texture / slip noise
    let targetSurfGain = 0;
    let targetSurfFreq = 320;
    let targetSurfQ = 1.4;
    if (wallScraping && speedKmh > 6) {
      targetSurfGain = 0.11;
      targetSurfFreq = 1650;
      targetSurfQ = 3.2;
    } else if (surface === 'gravel' && speedKmh > 8) {
      targetSurfGain = 0.09 * Math.min(1, speedKmh / 90);
      targetSurfFreq = 580;
      targetSurfQ = 0.9;
    } else if (surface === 'kerb' && speedKmh > 12) {
      targetSurfGain = 0.065 * Math.min(1, speedKmh / 140);
      targetSurfFreq = 190 + (speedFactor * 120);
      targetSurfQ = 4.5;
    } else if (surface === 'grass' && speedKmh > 10) {
      targetSurfGain = 0.055 * Math.min(1, speedKmh / 120);
      targetSurfFreq = 420;
      targetSurfQ = 0.8;
    } else if (Math.abs(slipAngle) > 0.19 && speedKmh > 35) {
      targetSurfGain = 0.055 * Math.min(1, (Math.abs(slipAngle) - 0.18) * 3.5);
      targetSurfFreq = 1850;
      targetSurfQ = 5.5;
    }
    surfaceFilter.frequency.setTargetAtTime(targetSurfFreq, now, 0.04);
    surfaceFilter.Q.setTargetAtTime(targetSurfQ, now, 0.04);
    surfaceGain.gain.setTargetAtTime(targetSurfGain, now, 0.04);
  }

  function playStartBeep(isLightsOut = false) {
    if (disposed || muted || !ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = isLightsOut ? 'triangle' : 'sine';
    const freq = isLightsOut ? 880 : 440;
    const dur = isLightsOut ? 0.36 : 0.17;
    osc.frequency.setValueAtTime(freq, now);
    if (isLightsOut) {
      osc.frequency.exponentialRampToValueAtTime(1046, now + 0.08);
    }
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.22, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(gain);
    gain.connect(sfxBus);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  function playWheelGun(result = 'perfect') {
    if (disposed || muted || !ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    if (result === 'fumble') {
      // Low metallic clank-buzz fumble
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(165, now);
      osc.frequency.linearRampToValueAtTime(92, now + 0.24);
      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
      osc.connect(gain);
      gain.connect(sfxBus);
      osc.start(now);
      osc.stop(now + 0.28);
      return;
    }

    // Crisp pneumatic BRRRT-ZING burst
    if (noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer;
      const filt = ctx.createBiquadFilter();
      filt.type = 'bandpass';
      filt.frequency.setValueAtTime(result === 'perfect' ? 1400 : 1120, now);
      filt.frequency.exponentialRampToValueAtTime(2600, now + 0.16);
      filt.Q.value = 2.8;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.22, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      src.connect(filt);
      filt.connect(g);
      g.connect(sfxBus);
      src.start(now);
      src.stop(now + 0.24);
    }

    const zing = ctx.createOscillator();
    const zg = ctx.createGain();
    zing.type = 'triangle';
    zing.frequency.setValueAtTime(result === 'perfect' ? 620 : 520, now);
    zing.frequency.exponentialRampToValueAtTime(result === 'perfect' ? 1240 : 880, now + 0.12);
    zg.gain.setValueAtTime(0.11, now);
    zg.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    zing.connect(zg);
    zg.connect(sfxBus);
    zing.start(now);
    zing.stop(now + 0.16);
  }

  function playImpact(intensity = 0.6) {
    if (disposed || muted || !ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const strength = Math.max(0.2, Math.min(1, Number.isFinite(intensity) ? intensity : 0.6));
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.18);
    g.gain.setValueAtTime(0.24 * strength, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(g);
    g.connect(sfxBus);
    osc.start(now);
    osc.stop(now + 0.22);

    if (noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer;
      const filt = ctx.createBiquadFilter();
      filt.type = 'lowpass';
      filt.frequency.value = 950;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.14 * strength, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      src.connect(filt);
      filt.connect(ng);
      ng.connect(sfxBus);
      src.start(now);
      src.stop(now + 0.17);
    }
  }

  function playRadioSquelch(role = 'engineer', mood = 'deadpan') {
    if (disposed || muted || !ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;

    // Iconic F1 radio open beep-boop dual chime
    const beep = ctx.createOscillator();
    const bg = ctx.createGain();
    beep.type = 'square';
    const high = role === 'driver' ? 1480 : role === 'stewards' ? 1040 : 1220;
    const low = role === 'driver' ? 1120 : role === 'stewards' ? 780 : 940;
    beep.frequency.setValueAtTime(high, now);
    beep.frequency.setValueAtTime(low, now + 0.055);
    bg.gain.setValueAtTime(0.001, now);
    bg.gain.linearRampToValueAtTime(0.065, now + 0.01);
    bg.gain.setValueAtTime(0.055, now + 0.095);
    bg.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    beep.connect(bg);
    bg.connect(radioBus);
    beep.start(now);
    beep.stop(now + 0.13);

    // Playful short cartoon radio cadence blips
    const base = role === 'driver' ? 420 : role === 'stewards' ? 250 : 310;
    const urgent = mood === 'panic' || mood === 'hype';
    const steps = urgent ? 3 : 2;
    for (let i = 0; i < steps; i += 1) {
      const t0 = now + 0.13 + i * 0.068;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      const pitchShift = i % 2 === 0 ? 1.0 : urgent ? 1.24 : 0.92;
      osc.frequency.setValueAtTime(base * pitchShift, t0);
      osc.frequency.linearRampToValueAtTime(base * pitchShift * 1.08, t0 + 0.04);
      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(0.045, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.055);
      osc.connect(g);
      g.connect(radioBus);
      osc.start(t0);
      osc.stop(t0 + 0.06);
    }
  }

  function playGearShift(direction = 'up') {
    if (disposed || muted || !ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const isUp = direction !== 'down';

    // Seamless F1 ignition cut on upshift, or throttle rev-match blip on downshift
    if (engineGain) {
      const curGain = Math.max(0.03, engineGain.gain.value || 0.08);
      if (isUp) {
        engineGain.gain.cancelScheduledValues(now);
        engineGain.gain.setValueAtTime(curGain * 0.28, now);
        engineGain.gain.linearRampToValueAtTime(curGain, now + 0.055);
      } else if (oscMain) {
        const curFreq = Math.max(85, oscMain.frequency.value || 180);
        oscMain.frequency.cancelScheduledValues(now);
        oscMain.frequency.setValueAtTime(curFreq * 1.15, now);
        oscMain.frequency.exponentialRampToValueAtTime(curFreq, now + 0.085);
      }
    }

    // Subtle exhaust pop / bark on the SFX bus
    if (noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer;
      const filt = ctx.createBiquadFilter();
      filt.type = 'bandpass';
      filt.frequency.setValueAtTime(isUp ? 420 : 280, now);
      filt.Q.value = isUp ? 3.0 : 2.2;
      const g = ctx.createGain();
      g.gain.setValueAtTime(isUp ? 0.08 : 0.11, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + (isUp ? 0.055 : 0.095));
      src.connect(filt);
      filt.connect(g);
      g.connect(sfxBus);
      src.start(now);
      src.stop(now + 0.11);
    }
  }

  function setMuted(next) {
    muted = Boolean(next);
    applyMasterGain();
  }

  function isMuted() {
    return muted;
  }

  function setVolume(v) {
    if (Number.isFinite(v)) {
      masterVolume = clamp01(v, masterVolume);
      applyBusGains();
    }
  }

  function getVolume() {
    return masterVolume;
  }

  function setBusVolumes(partial = {}) {
    if (!partial || typeof partial !== 'object') return;
    if (Number.isFinite(partial.masterVolume)) masterVolume = clamp01(partial.masterVolume, masterVolume);
    if (Number.isFinite(partial.engineVolume)) engineVolume = clamp01(partial.engineVolume, engineVolume);
    if (Number.isFinite(partial.sfxVolume)) sfxVolume = clamp01(partial.sfxVolume, sfxVolume);
    if (Number.isFinite(partial.radioVolume)) radioVolume = clamp01(partial.radioVolume, radioVolume);
    applyBusGains();
  }

  function getBusVolumes() {
    return { masterVolume, engineVolume, sfxVolume, radioVolume };
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    try {
      oscMain?.stop();
      oscSub?.stop();
      oscTurbo?.stop();
      surfaceSource?.stop();
      ctx?.close();
    } catch {
      // Ignore teardown errors in restricted browser contexts.
    }
    ctx = null;
    masterGain = null;
    masterCompressor = null;
    engineBus = null;
    sfxBus = null;
    radioBus = null;
  }

  function playPassByWhoosh(pan = 0, relativeSpeedKmh = 180) {
    if (disposed || muted || !ctx || ctx.state !== 'running' || !noiseBuffer) return;
    const now = ctx.currentTime;
    const clampedPan = Math.max(-1, Math.min(1, Number.isFinite(pan) ? pan : 0));
    const relSpeed = Number.isFinite(relativeSpeedKmh) ? Math.abs(relativeSpeedKmh) : 180;
    const gainScale = Math.max(0.25, Math.min(1.2, relSpeed / 180));

    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;

    const filt = ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(900, now);
    filt.frequency.exponentialRampToValueAtTime(240, now + 0.28);
    filt.Q.value = 2.0;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.16 * gainScale, now + 0.065);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

    src.connect(filt);
    filt.connect(g);

    if (typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(clampedPan, now);
      g.connect(panner);
      panner.connect(sfxBus);
    } else {
      g.connect(sfxBus);
    }

    src.start(now);
    src.stop(now + 0.3);
  }

  function playAchievementChime() {
    if (disposed || muted || !ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    // Crisp upbeat 3-note F1 broadcast synth triad (triangle + soft sine arpeggio)
    const notes = [523.25, 659.25, 783.99]; // C5 -> E5 -> G5
    for (let i = 0; i < notes.length; i += 1) {
      const t0 = now + i * 0.085;
      const dur = i === notes.length - 1 ? 0.34 : 0.19;
      const freq = notes[i];

      const tri = ctx.createOscillator();
      const triGain = ctx.createGain();
      tri.type = 'triangle';
      tri.frequency.setValueAtTime(freq, t0);
      triGain.gain.setValueAtTime(0.001, t0);
      triGain.gain.linearRampToValueAtTime(0.14, t0 + 0.015);
      triGain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      tri.connect(triGain);
      triGain.connect(sfxBus);
      tri.start(t0);
      tri.stop(t0 + dur + 0.02);

      const sine = ctx.createOscillator();
      const sineGain = ctx.createGain();
      sine.type = 'sine';
      sine.frequency.setValueAtTime(freq * 2, t0);
      sineGain.gain.setValueAtTime(0.001, t0);
      sineGain.gain.linearRampToValueAtTime(0.055, t0 + 0.012);
      sineGain.gain.exponentialRampToValueAtTime(0.001, t0 + dur * 0.85);
      sine.connect(sineGain);
      sineGain.connect(sfxBus);
      sine.start(t0);
      sine.stop(t0 + dur + 0.02);
    }
  }

  return {
    unlock,
    updateTelemetry,
    playStartBeep,
    playWheelGun,
    playImpact,
    playGearShift,
    playRadioSquelch,
    playPassByWhoosh,
    playAchievementChime,
    setMuted,
    isMuted,
    setVolume,
    getVolume,
    setBusVolumes,
    getBusVolumes,
    dispose,
  };
}
