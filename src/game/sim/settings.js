export const GRAPHICS_PRESETS = Object.freeze({
  low: Object.freeze({
    id: 'low',
    label: 'LOW',
    graphicsDetail: 'preview',
    resolutionScale: 0.75,
    shadows: false,
    spectators: 'off',
    antialias: false,
    radioPortraitMode: '2d_snapshot',
  }),
  medium: Object.freeze({
    id: 'medium',
    label: 'MEDIUM',
    graphicsDetail: 'preview',
    resolutionScale: 1.0,
    shadows: true,
    spectators: 'half',
    antialias: true,
    radioPortraitMode: '3d_lite',
  }),
  high: Object.freeze({
    id: 'high',
    label: 'HIGH',
    graphicsDetail: 'high',
    resolutionScale: 1.25,
    shadows: true,
    spectators: 'full',
    antialias: true,
    radioPortraitMode: '3d_lite',
  }),
  ultra: Object.freeze({
    id: 'ultra',
    label: 'ULTRA',
    graphicsDetail: 'high',
    resolutionScale: 1.5,
    shadows: true,
    spectators: 'full',
    antialias: true,
    radioPortraitMode: '3d_high',
  }),
});

export const DEFAULT_SETTINGS = Object.freeze({
  graphicsPreset: 'medium',
  graphicsDetail: 'preview',
  resolutionScale: 1.0,
  adaptiveDpr: true,
  shadows: true,
  spectators: 'full',
  antialias: true,
  radioPortraitMode: '3d_lite',
  cameraFov: 50,
  showPerfOverlay: false,
  steerSensitivity: 1.0,
  steerLinearity: 1.35,
  speedSteerDamping: 1.0,
  counterSteerAssist: 0.55,
  gamepadDeadzone: 0.08,
  triggerCurve: 'progressive',
  adaptiveTriggersEnabled: true,
  adaptiveTriggerStrength: 0.8,
  rumbleStrength: 0.7,
  touchControlsMode: 'auto',
  touchSteerStyle: 'buttons',
  touchAutoGas: true,
  masterVolume: 0.55,
  engineVolume: 0.85,
  sfxVolume: 0.9,
  radioVolume: 1.0,
  muted: false,
  speedUnit: 'kmh',
  showMiniMap: true,
  showRacingLine: true,
  colorblindMode: false,
  radioFrequency: 'normal',
  physicsMode: 'arcade',
  tutorialCompleted: false,
});

const clampNum = (value, min, max, fallback) => {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
};

const pickEnum = (value, allowed, fallback) => (allowed.includes(value) ? value : fallback);

export function normalizeSettings(raw = {}) {
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    graphicsPreset: pickEnum(src.graphicsPreset, ['low', 'medium', 'high', 'ultra'], DEFAULT_SETTINGS.graphicsPreset),
    graphicsDetail: pickEnum(src.graphicsDetail, ['preview', 'high'], DEFAULT_SETTINGS.graphicsDetail),
    resolutionScale: clampNum(src.resolutionScale, 0.5, 2.0, DEFAULT_SETTINGS.resolutionScale),
    adaptiveDpr: typeof src.adaptiveDpr === 'boolean' ? src.adaptiveDpr : DEFAULT_SETTINGS.adaptiveDpr,
    shadows: typeof src.shadows === 'boolean' ? src.shadows : DEFAULT_SETTINGS.shadows,
    spectators: pickEnum(src.spectators, ['off', 'half', 'full'], DEFAULT_SETTINGS.spectators),
    antialias: typeof src.antialias === 'boolean' ? src.antialias : DEFAULT_SETTINGS.antialias,
    radioPortraitMode: pickEnum(src.radioPortraitMode, ['2d_snapshot', '3d_lite', '3d_high'], DEFAULT_SETTINGS.radioPortraitMode),
    cameraFov: clampNum(src.cameraFov, 42, 72, DEFAULT_SETTINGS.cameraFov),
    showPerfOverlay: typeof src.showPerfOverlay === 'boolean' ? src.showPerfOverlay : DEFAULT_SETTINGS.showPerfOverlay,
    steerSensitivity: clampNum(src.steerSensitivity, 0.5, 2.0, DEFAULT_SETTINGS.steerSensitivity),
    steerLinearity: clampNum(src.steerLinearity, 1.0, 2.2, DEFAULT_SETTINGS.steerLinearity),
    speedSteerDamping: clampNum(src.speedSteerDamping, 0.5, 1.6, DEFAULT_SETTINGS.speedSteerDamping),
    counterSteerAssist: clampNum(src.counterSteerAssist, 0, 1.0, DEFAULT_SETTINGS.counterSteerAssist),
    gamepadDeadzone: clampNum(src.gamepadDeadzone, 0.02, 0.25, DEFAULT_SETTINGS.gamepadDeadzone),
    triggerCurve: pickEnum(src.triggerCurve, ['linear', 'progressive', 'precision'], DEFAULT_SETTINGS.triggerCurve),
    adaptiveTriggersEnabled: typeof src.adaptiveTriggersEnabled === 'boolean'
      ? src.adaptiveTriggersEnabled
      : DEFAULT_SETTINGS.adaptiveTriggersEnabled,
    adaptiveTriggerStrength: clampNum(src.adaptiveTriggerStrength, 0, 1.0, DEFAULT_SETTINGS.adaptiveTriggerStrength),
    rumbleStrength: clampNum(src.rumbleStrength, 0, 1.0, DEFAULT_SETTINGS.rumbleStrength),
    touchControlsMode: pickEnum(src.touchControlsMode, ['auto', 'on', 'off'], DEFAULT_SETTINGS.touchControlsMode),
    touchSteerStyle: pickEnum(src.touchSteerStyle, ['buttons', 'slider'], DEFAULT_SETTINGS.touchSteerStyle),
    touchAutoGas: typeof src.touchAutoGas === 'boolean' ? src.touchAutoGas : DEFAULT_SETTINGS.touchAutoGas,
    masterVolume: clampNum(src.masterVolume, 0, 1.0, DEFAULT_SETTINGS.masterVolume),
    engineVolume: clampNum(src.engineVolume, 0, 1.0, DEFAULT_SETTINGS.engineVolume),
    sfxVolume: clampNum(src.sfxVolume, 0, 1.0, DEFAULT_SETTINGS.sfxVolume),
    radioVolume: clampNum(src.radioVolume, 0, 1.0, DEFAULT_SETTINGS.radioVolume),
    muted: typeof src.muted === 'boolean' ? src.muted : DEFAULT_SETTINGS.muted,
    speedUnit: pickEnum(src.speedUnit, ['kmh', 'mph'], DEFAULT_SETTINGS.speedUnit),
    showMiniMap: typeof src.showMiniMap === 'boolean' ? src.showMiniMap : DEFAULT_SETTINGS.showMiniMap,
    showRacingLine: src.showRacingLine !== undefined ? Boolean(src.showRacingLine) : DEFAULT_SETTINGS.showRacingLine,
    colorblindMode: typeof src.colorblindMode === 'boolean' ? src.colorblindMode : DEFAULT_SETTINGS.colorblindMode,
    radioFrequency: pickEnum(src.radioFrequency, ['quiet', 'normal', 'chatty'], DEFAULT_SETTINGS.radioFrequency),
    physicsMode: pickEnum(src.physicsMode, ['arcade', 'realistic'], DEFAULT_SETTINGS.physicsMode),
    tutorialCompleted: typeof src.tutorialCompleted === 'boolean'
      ? src.tutorialCompleted
      : DEFAULT_SETTINGS.tutorialCompleted,
  };
}

export function applyGraphicsPreset(current, presetId) {
  const base = normalizeSettings(current);
  const preset = GRAPHICS_PRESETS[presetId] ?? GRAPHICS_PRESETS.medium;
  return normalizeSettings({
    ...base,
    graphicsPreset: preset.id,
    graphicsDetail: preset.graphicsDetail,
    resolutionScale: preset.resolutionScale,
    shadows: preset.shadows,
    spectators: preset.spectators,
    antialias: preset.antialias,
    radioPortraitMode: preset.radioPortraitMode,
  });
}
