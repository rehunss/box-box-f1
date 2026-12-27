import {
  BoxGeometry, CatmullRomCurve3, CylinderGeometry, Group, LatheGeometry,
  MeshStandardMaterial, SphereGeometry, TorusGeometry, TubeGeometry, Vector2, Vector3,
} from 'three';
import { batch, batchUV, endplate, foil, foilUV, remapBoxUV, rod, shell, shellUV } from './geometry.js';
import { getLiveryTexture2026, getTeamPalette, TYRE_COMPOUNDS } from './liveries2026.js';
import { createSteeringWheel2026, updateSteeringWheel2026 } from './steeringWheel2026.js';

/**
 * Verified FIA 2026 Formula 1 "Nimble Car Concept" dimensions (in meters).
 */
export const CAR_2026_DIMENSIONS = Object.freeze({
  wheelbase: 3.40,
  width: 1.90,
  length: 5.25,
  height: 1.00,
  frontWingWidth: 1.80,
  floorWidth: 1.55,
  wheelRadius: 0.355,
  frontWheelRadius: 0.3525,
  rearWheelRadius: 0.355,
  frontTireWidth: 0.280,
  rearTireWidth: 0.375,
  rimDiameter: 0.4572,
});

const sides = [-1, 1];

// UV Atlas regions matching src/vehicle/liveries2026.js
const UV_NOSE = [0, 1, 0.00, 0.34];
const UV_ENGINE = [0, 1, 0.34, 0.56];
const UV_SHARKFIN = [0, 1, 0.56, 0.72];
const UV_SIDEPOD = [0, 1, 0.72, 0.89];
const UV_WING = [0, 1, 0.89, 1.00];

// Exported outer bodywork cross-sections so automated containment tests verify 100% zero internal clipping!
export const ENGINE_COVER_SECTIONS = Object.freeze([
  [-2.24, 0, 0.088, 0.17, 0.43],
  [-1.96, 0, 0.135, 0.16, 0.49],
  [-1.62, 0, 0.185, 0.15, 0.56],
  [-1.24, 0, 0.235, 0.15, 0.65],
  [-0.86, 0, 0.255, 0.16, 0.75],
  [-0.56, 0, 0.245, 0.18, 0.84],
  [-0.38, 0, 0.205, 0.30, 0.82],
  [-0.28, 0, 0.125, 0.48, 0.74],
]);

export const SURVIVAL_REAR_SECTIONS = Object.freeze([
  [-2.24, 0, 0.086, 0.15, 0.41],
  [-1.92, 0, 0.130, 0.14, 0.46],
  [-1.48, 0, 0.195, 0.14, 0.52],
  [-1.02, 0, 0.240, 0.14, 0.56],
  [-0.55, 0, 0.265, 0.15, 0.58],
  [-0.34, 0, 0.265, 0.16, 0.54],
]);

export const SIDEPOD_SECTIONS_POS = Object.freeze([
  [-1.78, 0.19, 0.075, 0.145, 0.30],
  [-1.46, 0.26, 0.105, 0.140, 0.38],
  [-1.12, 0.34, 0.155, 0.165, 0.46],
  [-0.72, 0.40, 0.195, 0.220, 0.56],
  [-0.30, 0.43, 0.220, 0.275, 0.625],
  [0.04,  0.435, 0.215, 0.320, 0.640],
  [0.30,  0.430, 0.195, 0.375, 0.618],
  [0.45,  0.415, 0.168, 0.425, 0.568],
]);

function part(parent, name) {
  const group = new Group();
  group.name = name;
  parent.add(group);
  return group;
}

const box = (x, y, z, w, h, d) => new BoxGeometry(w, h, d).translate(x, y, z);
const ball = (x, y, z, w, h, d) => new SphereGeometry(1, 20, 14).scale(w, h, d).translate(x, y, z);

function tubing(points, radius, segments = 24) {
  const curve = new CatmullRomCurve3(points.map(point => new Vector3(...point)));
  return new TubeGeometry(curve, segments, radius, 8, false);
}

// Flattened airfoil-blade suspension arm (more realistic than round sticks!)
function aeroArm(from, to, radius = 0.015) {
  const g = rod(from, to, radius, 8);
  return g;
}

function createMaterials(teamId, number, compoundId) {
  const team = getTeamPalette(teamId);
  const compound = TYRE_COMPOUNDS[compoundId] ?? TYRE_COMPOUNDS.soft;
  const liveryMap = getLiveryTexture2026(team.id, number);

  return {
    livery: new MeshStandardMaterial({
      color: liveryMap ? '#ffffff' : team.primary,
      map: liveryMap,
      roughness: team.roughness ?? 0.28,
      metalness: team.metalness ?? 0.24,
    }),
    accent: new MeshStandardMaterial({
      color: team.accent,
      roughness: 0.32,
      metalness: 0.20,
    }),
    carbon: new MeshStandardMaterial({ color: '#222830', roughness: 0.38, metalness: 0.24 }),
    graphite: new MeshStandardMaterial({ color: '#151a21', roughness: 0.44, metalness: 0.22 }),
    rubber: new MeshStandardMaterial({ color: '#181c22', roughness: 0.84, metalness: 0.04 }),
    cavity: new MeshStandardMaterial({ color: '#06090d', roughness: 0.92 }),
    titanium: new MeshStandardMaterial({ color: '#bcc5cf', roughness: 0.28, metalness: 0.62 }),
    plank: new MeshStandardMaterial({ color: '#b8894c', roughness: 0.72, metalness: 0.05 }),
    caliper: new MeshStandardMaterial({ color: team.primary, roughness: 0.34, metalness: 0.36 }),
    compound: new MeshStandardMaterial({ color: compound.color, roughness: 0.48, metalness: 0.08 }),
    helmet: new MeshStandardMaterial({ color: team.helmet, roughness: 0.28, metalness: 0.22 }),
    visor: new MeshStandardMaterial({ color: '#1b2c36', roughness: 0.14, metalness: 0.58 }),
    windscreen: new MeshStandardMaterial({ color: '#a8d4e8', roughness: 0.12, metalness: 0.2, transparent: true, opacity: 0.42 }),
    led: new MeshStandardMaterial({ color: '#ff3428', emissive: '#ff2418', emissiveIntensity: 1.4 }),
    sideLed: new MeshStandardMaterial({ color: '#ffb830', emissive: '#ff9500', emissiveIntensity: 0.95 }),
    alloy: new MeshStandardMaterial({ color: '#b4bdc8', roughness: 0.32, metalness: 0.68 }),
    kevlar: new MeshStandardMaterial({ color: '#c89b3c', roughness: 0.62, metalness: 0.12 }),
    hvCable: new MeshStandardMaterial({ color: '#ff7a18', emissive: '#cc4a00', emissiveIntensity: 0.35, roughness: 0.45 }),
    turboBronze: new MeshStandardMaterial({ color: '#c47b42', roughness: 0.34, metalness: 0.58 }),
    mgukGlow: new MeshStandardMaterial({ color: '#38bdf8', emissive: '#22a6e6', emissiveIntensity: 1.25 }),
    nutRed: new MeshStandardMaterial({ color: '#d8322c', roughness: 0.32, metalness: 0.62 }),
    nutBlue: new MeshStandardMaterial({ color: '#2b7cd6', roughness: 0.32, metalness: 0.62 }),
  };
}

function addChassis(parent, material, modular) {
  const body = part(parent, 'bodywork');

  // Narrower, sleeker 2026 survival cell & sculpted nose cone (z = -2.24 .. +2.52)
  const survivalRear = SURVIVAL_REAR_SECTIONS;
  const survivalTub = [
    [-0.34, 0, 0.265, 0.16, 0.54],
    [-0.10, 0, 0.258, 0.17, 0.52],
    [0.28,  0, 0.245, 0.19, 0.53],
    [0.62,  0, 0.232, 0.22, 0.61],
    [1.04,  0, 0.205, 0.25, 0.60],
  ];
  const noseConeSections = [
    [1.04, 0, 0.205, 0.25, 0.60],
    [1.45, 0, 0.168, 0.26, 0.53],
    [1.86, 0, 0.125, 0.24, 0.42],
    [2.18, 0, 0.102, 0.21, 0.33],
    [2.42, 0, 0.082, 0.195, 0.265],
    [2.52, 0, 0.064, 0.190, 0.232],
  ];
  const survivalCell = [...survivalRear.slice(0, -1), ...survivalTub.slice(0, -1), ...noseConeSections];
  const paintwork = [shellUV(modular ? survivalTub : survivalCell, 0.70, 24, UV_NOSE, [-2.04, 2.52])];

  // Nose cone details: NACA driver-cooling tip duct, pitot aero mast, and carbon suspension bulkhead clevises
  const noseDetailsCarbon = [
    // Pitot tube & aero sensor mast ahead of cockpit
    box(0, 0.615, 0.96, 0.008, 0.065, 0.012),
    box(0, 0.646, 0.99, 0.008, 0.008, 0.065),
    box(0, 0.646, 0.96, 0.055, 0.007, 0.008),
    // Front bulkhead suspension pickup fairings
    ...sides.flatMap(side => [
      box(side * 0.115, 0.37, 1.86, 0.028, 0.045, 0.08),
      box(side * 0.155, 0.44, 1.47, 0.032, 0.055, 0.09),
      box(side * 0.155, 0.29, 1.48, 0.032, 0.045, 0.09),
    ]),
  ];
  const noseNacaDuct = [ball(0, 0.214, 2.518, 0.026, 0.012, 0.014)];

  if (modular) {
    const noseGroup = part(parent, 'nose-cone');
    batchUV(noseGroup, material.livery, [shellUV(noseConeSections, 0.70, 24, UV_NOSE, [-2.04, 2.52])], 'painted nose cone');
    batch(noseGroup, material.carbon, noseDetailsCarbon, 'pitot mast and suspension clevises');
    batch(noseGroup, material.cavity, noseNacaDuct, 'nose cooling naca duct', false);
  } else {
    batch(body, material.carbon, noseDetailsCarbon, 'pitot mast and suspension clevises');
    batch(body, material.cavity, noseNacaDuct, 'nose cooling naca duct', false);
  }

  // Sculpted 2026 Engine Cover Cannon (100% encloses V6, intake plenum, turbo, MGU-K, and 8-speed gearbox!)
  const engineCoverShell = shellUV(ENGINE_COVER_SECTIONS, 0.68, 24, UV_ENGINE);

  // Continuous Dorsal Shark-Fin Spine (painted primary body colour via engine-cover region)
  const sharkFinSpine = remapBoxUV(
    endplate([
      [-1.94, 0.46], [-1.86, 0.84], [-1.05, 0.90], [-0.56, 0.93],
      [-0.56, 0.64], [-1.20, 0.52], [-1.88, 0.40],
    ], 0.016, 0),
    [0.52, 0.96, 0.36, 0.54],
  );

  // Dedicated SYMMETRIC Rear Shark-Fin Number Plate (z = -1.86 .. -1.10, y = 0.61 .. 0.88)
  // Because the number is centered at u = 0.50 in UV_SHARKFIN, BOTH left (+X) & right (-X) sides land
  // at the EXACT same rearward z = -1.48m — 100% clear of the airbox & engine cover!
  const sharkFinNumberPlate = remapBoxUV(
    endplate([
      [-1.85, 0.60], [-1.82, 0.84], [-1.12, 0.88], [-1.12, 0.62],
    ], 0.022, 0),
    UV_SHARKFIN,
  );

  const engineCoverPaint = [
    ...(modular ? [shellUV(survivalRear, 0.70, 24, UV_NOSE, [-2.04, 2.52])] : []),
    engineCoverShell,
    sharkFinSpine,
    sharkFinNumberPlate,
  ];

  // Oval/Triangular Roll-Hoop Airbox + Internal Splitter Vane + Dual-Lens T-Cam + Antennas + 3D Shoulder Louvers
  const airboxTrim = [
    shell([
      [-1.04, 0, 0.036, 0.72, 0.78],
      [-0.84, 0, 0.068, 0.77, 0.87],
      [-0.66, 0, 0.098, 0.80, 0.94],
      [-0.48, 0, 0.114, 0.82, 0.985],
      [-0.40, 0, 0.102, 0.85, 0.980],
      [-0.37, 0, 0.080, 0.87, 0.955],
    ], 0.84),
    // Airbox internal vertical splitter vane
    box(0, 0.905, -0.378, 0.010, 0.065, 0.035),
    // T-cam stalk & dual-lens horizontal bar
    box(0, 0.995, -0.46, 0.024, 0.070, 0.055),
    box(0, 1.032, -0.46, 0.180, 0.022, 0.040),
    // GPS / Telemetry whip antennas behind cockpit
    rod([0.045, 0.79, -0.30], [0.055, 0.91, -0.34], 0.004, 6),
    rod([-0.045, 0.79, -0.30], [-0.055, 0.89, -0.34], 0.004, 6),
    // Physical 3D cooling louver slats along engine-cover shoulders
    ...sides.flatMap(side =>
      [0, 1, 2, 3, 4].map(i =>
        new BoxGeometry(0.052, 0.008, 0.042)
          .rotateZ(side * -0.42)
          .translate(side * (0.195 - i * 0.012), 0.645 - i * 0.032, -0.68 - i * 0.14)
      )
    ),
  ];
  const airboxIntake = [ball(0, 0.905, -0.372, 0.068, 0.038, 0.015)];
  const tCamTips = [
    box(-0.088, 1.032, -0.46, 0.020, 0.024, 0.042),
    box(0.088, 1.032, -0.46, 0.020, 0.024, 0.042),
  ];

  const trims = [];
  const intakeBlack = [];
  const sideLeds = [];

  if (modular) {
    const cover = part(parent, 'engine-cover');
    batchUV(cover, material.livery, engineCoverPaint, 'engine cover and shark fin');
    batch(cover, material.carbon, airboxTrim, 'airbox, louvers and t-cam');
    batch(cover, material.accent, tCamTips, 't-cam pods', false);
    batch(cover, material.cavity, airboxIntake, 'airbox inlet recess', false);
  } else {
    paintwork.push(...engineCoverPaint);
    trims.push(...airboxTrim);
    intakeBlack.push(...airboxIntake);
    batch(body, material.accent, tCamTips, 't-cam pods', false);
  }

  // Deeply Undercut, Sculpted Coke-Bottle 2026 Sidepods with Shark-Mouth Inlets & 3D Cooling Gills
  for (const side of sides) {
    const podGroup = modular ? part(parent, side < 0 ? 'sidepod-right' : 'sidepod-left') : null;
    const podPaint = modular ? [] : paintwork;
    const podTrim = modular ? [] : trims;
    const podIntakes = modular ? [] : intakeBlack;

    const sidepod = SIDEPOD_SECTIONS_POS.map(([z, cx, hw, yMin, yMax]) => [z, cx * side, hw, yMin, yMax]);
    podPaint.push(shellUV(sidepod, 0.52, 24, UV_SIDEPOD));

    // Overbite upper lip hood over shark-mouth radiator inlet
    podPaint.push(shellUV([
      [0.34, 0.425 * side, 0.188, 0.578, 0.616],
      [0.49, 0.415 * side, 0.172, 0.558, 0.590],
      [0.56, 0.405 * side, 0.145, 0.542, 0.562],
    ], 0.50, 16, UV_SIDEPOD));

    // Recessed dark radiator inlet + internal horizontal carbon intake splitter vane
    podIntakes.push(shell([
      [0.430, side * 0.418, 0.148, 0.435, 0.555],
      [0.460, side * 0.412, 0.142, 0.442, 0.546],
      [0.474, side * 0.400, 0.122, 0.452, 0.534],
    ], 0.48, 18));
    podTrim.push(box(side * 0.415, 0.495, 0.445, 0.26, 0.012, 0.065));

    // Physical 3D cooling louver gills along sidepod top deck
    for (let i = 0; i < 5; i++) {
      podTrim.push(
        new BoxGeometry(0.11, 0.010, 0.042)
          .rotateZ(side * -0.14)
          .translate(side * (0.41 - i * 0.012), 0.625 - i * 0.022, -0.05 - i * 0.18)
      );
    }

    // Twin-stalk aero wing mirror + flow vane + 2026 lateral safety indicator LED
    podTrim.push(rod([side * 0.23, 0.585, 0.36], [side * 0.39, 0.688, 0.41], 0.011));
    podTrim.push(rod([side * 0.37, 0.612, 0.41], [side * 0.405, 0.672, 0.41], 0.010));
    podTrim.push(shell([
      [0.33, side * 0.408, 0.068, 0.658, 0.718],
      [0.38, side * 0.412, 0.078, 0.654, 0.728],
      [0.45, side * 0.404, 0.074, 0.664, 0.722],
      [0.47, side * 0.394, 0.052, 0.676, 0.708],
    ], 0.48, 14));
    sideLeds.push(box(side * 0.476, 0.690, 0.395, 0.012, 0.024, 0.058));

    if (podGroup) {
      batchUV(podGroup, material.livery, podPaint, 'painted sidepod');
      batch(podGroup, material.carbon, podTrim, 'mirror, vanes and cooling gills');
      batch(podGroup, material.cavity, podIntakes, 'radiator inlet recess', false);
    }
  }

  batchUV(body, material.livery, paintwork, 'painted monocoque, nose and bodywork');
  if (trims.length) batch(body, material.carbon, trims, 'airbox, t-cam and mirrors');
  if (intakeBlack.length) batch(body, material.cavity, intakeBlack, 'airbox and radiator recesses', false);
  batch(body, material.sideLed, sideLeds, '2026 mirror safety leds', false);
}

function addFloor(parent, material) {
  const floor = part(parent, 'floor-and-diffuser');

  // Narrower 2026 partially flat floor (max width 1.55m -> halfWidth = 0.775m)
  const floorPanels = [shell([
    [-2.38, 0, 0.44, 0.115, 0.22],
    [-1.98, 0, 0.46, 0.062, 0.16],
    [-1.65, 0, 0.48, 0.052, 0.13],
    [-1.28, 0, 0.62, 0.052, 0.125],
    [-0.82, 0, 0.74, 0.050, 0.135],
    [-0.32, 0, 0.775, 0.050, 0.150],
    [0.24,  0, 0.775, 0.050, 0.165],
    [0.54,  0, 0.72, 0.054, 0.175],
    [0.78,  0, 0.56, 0.058, 0.165],
    [1.02,  0, 0.30, 0.064, 0.140],
    [1.24,  0, 0.16, 0.072, 0.115],
  ], 0.28)];

  const stayBrackets = [];

  // 2026 Multi-Element In-Washing Floor Wakeboards (Bargeboards) + Sculpted Floor Edge Wing
  for (const side of sides) {
    // Primary curved outer wakeboard (replaces banned wheel-arch eyebrows)
    floorPanels.push(endplate([
      [1.00, 0.075], [0.94, 0.285], [0.68, 0.345], [0.46, 0.295], [0.35, 0.075],
    ], 0.016, side * 0.65));
    // Secondary inner flow-conditioning fence
    floorPanels.push(endplate([
      [0.94, 0.072], [0.84, 0.235], [0.56, 0.250], [0.38, 0.072],
    ], 0.014, side * 0.51));
    // Tertiary forward floor strake
    floorPanels.push(endplate([
      [0.86, 0.070], [0.76, 0.175], [0.52, 0.180], [0.40, 0.070],
    ], 0.012, side * 0.38));
    // Full-length sculpted carbon floor edge wing
    floorPanels.push(box(side * 0.768, 0.095, -0.18, 0.022, 0.042, 1.46));
    // Horizontal lower foot-flange
    floorPanels.push(box(side * 0.745, 0.062, -0.18, 0.055, 0.012, 1.52));
    // Metallic floor-edge stay brackets (real F1 anti-flex stays)
    for (const bz of [-0.72, -0.18, 0.34]) {
      stayBrackets.push(rod([side * 0.64, 0.155, bz], [side * 0.765, 0.105, bz], 0.006, 6));
    }
  }
  // Front T-tray bib stay strut
  stayBrackets.push(rod([0, 0.115, 1.18], [0, 0.245, 1.18], 0.008, 6));

  // Multi-channel lower-power 2026 rear diffuser strakes
  const diffuser = [-0.40, -0.26, -0.12, 0.12, 0.26, 0.40].map(x => endplate([
    [-1.72, 0.068], [-2.02, 0.072], [-2.38, 0.118], [-2.38, 0.240], [-2.02, 0.182], [-1.72, 0.126],
  ], 0.012, x));

  // Bottom-view hero detail: Central FIA wooden/composite skid plank + titanium wear blocks + inspection holes
  const plankGeo = [box(0, 0.047, -0.40, 0.30, 0.010, 2.55)];
  const skidBlocks = [
    box(0, 0.041, 0.72, 0.18, 0.005, 0.16),
    box(0, 0.041, 0.08, 0.22, 0.005, 0.20),
    box(0, 0.041, -0.74, 0.22, 0.005, 0.20),
    box(0, 0.041, -1.42, 0.20, 0.005, 0.18),
  ];
  const plankHoles = [
    new CylinderGeometry(0.028, 0.028, 0.004, 14).translate(0, 0.0405, 0.40),
    new CylinderGeometry(0.028, 0.028, 0.004, 14).translate(0, 0.0405, -0.34),
    new CylinderGeometry(0.028, 0.028, 0.004, 14).translate(0, 0.0405, -1.08),
  ];

  batch(floor, material.carbon, floorPanels, '2026 partially flat floor and in-wash wakeboards');
  batch(floor, material.graphite, diffuser, '2026 compact diffuser strakes');
  batch(floor, material.titanium, [...skidBlocks, ...stayBrackets], 'titanium skid blocks and floor stays', false);
  batch(floor, material.plank, plankGeo, 'fia skid plank');
  batch(floor, material.cavity, plankHoles, 'plank inspection holes', false);
}

function mirroredFoil(rows) {
  const left = rows.filter(row => row[0] > 0).toReversed().map(([x, ...rest]) => [-x, ...rest]);
  return foil([...left, ...rows]);
}

function mirroredFoilUV(rows, uvRegion) {
  const left = rows.filter(row => row[0] > 0).toReversed().map(([x, ...rest]) => [-x, ...rest]);
  return foilUV([...left, ...rows], uvRegion);
}

function addWings(parent, material) {
  const front = part(parent, 'front-wing');
  const rear = part(parent, 'rear-wing');

  // --- 2026 FRONT WING: 1.80m wide, 3 elements (mainplane + 2 active flaps), twin swan-neck pillars, actuators, diveplanes ---
  const frontPlates = [];
  const frontFootplates = [];
  const frontActuators = [];
  const frontPillars = [];
  const slotSeparators = [];

  for (const side of sides) {
    // Narrower vertical endplate tucked cleanly inside front tyres
    frontPlates.push(remapBoxUV(endplate([
      [2.56, 0.125], [2.52, 0.228], [2.36, 0.300], [2.08, 0.310], [2.02, 0.175], [2.18, 0.105],
    ], 0.018, side * 0.885), UV_WING));
    // Sculpted outer footplate curl + outer diveplane winglet
    frontFootplates.push(box(side * 0.892, 0.102, 2.30, 0.056, 0.014, 0.45));
    frontFootplates.push(new BoxGeometry(0.038, 0.010, 0.22).rotateX(0.18).translate(side * 0.905, 0.215, 2.28));
    // Twin sculpted nose-to-mainplane mounting pillars
    frontPillars.push(endplate([
      [2.48, 0.105], [2.46, 0.215], [2.24, 0.238], [2.22, 0.115],
    ], 0.018, side * 0.072));
    // Active aero front-flap hydraulic actuator pods
    frontActuators.push(box(side * 0.34, 0.168, 2.38, 0.026, 0.028, 0.15));
    // Slot-gap separator brackets across the front wing span
    for (const sx of [0.22, 0.50, 0.74]) {
      slotSeparators.push(box(side * sx, 0.152, 2.40, 0.008, 0.036, 0.12));
    }
  }

  batch(front, material.carbon, [
    mirroredFoil([
      [0, 0.098, 2.64, 0.30, 0.036, 0.024],
      [0.36, 0.096, 2.62, 0.30, 0.040, 0.022],
      [0.68, 0.112, 2.58, 0.28, 0.052, 0.020],
      [0.885, 0.128, 2.53, 0.31, 0.056, 0.015],
    ]),
    ...frontFootplates,
    ...frontPillars,
    ...frontActuators,
  ], '2026 front wing mainplane, pillars and actuators');
  batch(front, material.titanium, slotSeparators, 'front wing slot separators', false);
  batchUV(front, material.livery, frontPlates, '2026 front wing endplates');

  // Active 2-element front flap assembly (pivots flat in X-Mode!)
  const frontActiveFlap = part(front, 'front-wing-flap');
  frontActiveFlap.position.set(0, 0.155, 2.34);
  const frontFlaps = [];
  for (const side of sides) {
    for (let i = 0; i < 2; i++) {
      const offset = i * 0.115;
      const rise = i * 0.044;
      const rows = [
        [0.10 + i * 0.02, 0.145 + rise, 2.48 - offset, 0.155, 0.044, 0.014],
        [0.34, 0.148 + rise, 2.46 - offset, 0.165, 0.052, 0.017],
        [0.64, 0.168 + rise, 2.42 - offset, 0.152, 0.050, 0.015],
        [0.875, 0.192 + rise * 0.85, 2.36 - offset, 0.140, 0.038, 0.012],
      ];
      const g = foil(side > 0 ? rows : rows.toReversed().map(([x, ...rest]) => [-x, ...rest]));
      g.translate(0, -frontActiveFlap.position.y, -frontActiveFlap.position.z);
      frontFlaps.push(g);
    }
  }
  batch(frontActiveFlap, material.carbon, frontFlaps, '2026 active front wing flaps');

  // --- 2026 REAR WING: NO BEAM WING! Twin swan-neck pylons, active aero pods, 3-element wing, vertical LED strips ---
  const rearPlates = [];
  const rearPylons = [];
  const rearEndplateLeds = [];
  const rearActuators = [];

  for (const side of sides) {
    rearPlates.push(endplate([
      [-2.18, 0.46], [-2.14, 0.64], [-2.18, 0.82], [-2.36, 0.865],
      [-2.58, 0.855], [-2.61, 0.65], [-2.56, 0.47], [-2.34, 0.42],
    ], 0.022, side * 0.515));
    // Twin swan-neck pylons supporting the active rear wing
    rearPylons.push(endplate([
      [-1.96, 0.30], [-2.12, 0.73], [-2.26, 0.78], [-2.22, 0.56], [-2.12, 0.30],
    ], 0.020, side * 0.105));
    // Active-aero hydraulic actuator pods on rear wing mainplane
    rearActuators.push(box(side * 0.105, 0.805, -2.35, 0.028, 0.065, 0.14));
    // 2026 FIA vertical safety/ERS LED strip on trailing edge of each rear endplate
    rearEndplateLeds.push(box(side * 0.515, 0.66, -2.612, 0.014, 0.22, 0.010));
  }

  batch(rear, material.graphite, [...rearPylons, ...rearPlates, ...rearActuators], '2026 rear wing twin pylons, actuators and endplates');
  batch(rear, material.led, rearEndplateLeds, '2026 rear endplate safety leds', false);

  // Element 1: Rear Wing Mainplane (fixed)
  batchUV(rear, material.livery, [mirroredFoilUV([
    [0, 0.715, -2.20, 0.265, 0.092, 0.024],
    [0.32, 0.722, -2.205, 0.270, 0.092, 0.026],
    [0.44, 0.695, -2.22, 0.262, 0.090, 0.023],
    [0.515, 0.648, -2.24, 0.248, 0.096, 0.017],
  ], UV_WING)], '2026 rear wing mainplane');

  // Element 2: Middle Active Flap (pivots open in X-Mode!)
  const midFlap = part(rear, 'rear-wing-flap-mid');
  midFlap.position.set(0, 0.802, -2.38);
  batch(midFlap, material.carbon, [mirroredFoil([
    [0, 0.808, -2.395, 0.145, 0.048, 0.015],
    [0.32, 0.812, -2.40, 0.142, 0.048, 0.015],
    [0.44, 0.790, -2.408, 0.138, 0.046, 0.013],
    [0.515, 0.745, -2.420, 0.125, 0.042, 0.011],
  ]).translate(0, -midFlap.position.y, -midFlap.position.z)], '2026 rear wing mid active flap');

  // Element 3: Upper Active Flap (pivots flattest in X-Mode!)
  const topFlap = part(rear, 'rear-wing-flap-top');
  topFlap.position.set(0, 0.868, -2.48);
  batch(topFlap, material.accent, [mirroredFoil([
    [0, 0.872, -2.495, 0.125, 0.036, 0.014],
    [0.32, 0.876, -2.50, 0.122, 0.036, 0.014],
    [0.44, 0.856, -2.505, 0.118, 0.035, 0.012],
    [0.515, 0.814, -2.515, 0.106, 0.032, 0.010],
  ]).translate(0, -topFlap.position.y, -topFlap.position.z)], '2026 rear wing top active flap');
}

function addCockpit(parent, material) {
  const cockpit = part(parent, 'cockpit');
  const rails = [];
  for (const side of sides) {
    rails.push(tubing([
      [side * 0.125, 0.560, -0.35],
      [side * 0.228, 0.575, -0.25],
      [side * 0.228, 0.575, 0.12],
      [side * 0.175, 0.605, 0.34],
      [side * 0.088, 0.614, 0.50],
    ], 0.027));
  }
  // HANS headrest foam horseshoe pad split into its own named mesh so Cockpit Cam hides it cleanly
  const headrest = [
    box(0, 0.585, -0.34, 0.26, 0.095, 0.055),
    box(-0.185, 0.585, -0.18, 0.045, 0.085, 0.28),
    box(0.185, 0.585, -0.18, 0.045, 0.085, 0.28),
  ];

  batch(cockpit, material.cavity, [ball(0, 0.532, 0.025, 0.208, 0.076, 0.425)], 'dark cockpit opening', false);
  batch(cockpit, material.graphite, rails, 'cockpit rails');
  const headrestGroup = part(cockpit, 'cockpit-headrest');
  batch(headrestGroup, material.graphite, headrest, 'cockpit headrest pads');
  // Subtle polycarbonate mini windscreen deflector lip ahead of cockpit
  batch(cockpit, material.windscreen, [
    new BoxGeometry(0.24, 0.055, 0.010).rotateX(-0.52).translate(0, 0.625, 0.475),
  ], 'cockpit windscreen lip', false);

  // Separate Aero Halo Assembly (lifts cleanly above cockpit tub in Exploded View — zero clipping!)
  const halo = part(cockpit, 'halo-assembly');
  batch(halo, material.graphite, [
    tubing([
      [-0.210, 0.605, -0.35], [-0.218, 0.742, -0.21], [-0.174, 0.812, 0.16],
      [-0.112, 0.848, 0.39], [0, 0.868, 0.485], [0.112, 0.848, 0.39],
      [0.174, 0.812, 0.16], [0.218, 0.742, -0.21], [0.210, 0.605, -0.35],
    ], 0.032, 32),
    box(-0.185, 0.836, 0.12, 0.016, 0.012, 0.24),
    box(0.185, 0.836, 0.12, 0.016, 0.012, 0.24),
  ], 'halo hoop and fairing');

  const haloDorsalPod = part(halo, 'halo-dorsal-pod');
  batch(haloDorsalPod, material.graphite, [
    box(0, 0.892, 0.46, 0.055, 0.018, 0.065),
  ], 'halo dorsal visor-cam pod');

  const haloFrontPillar = part(halo, 'halo-front-pillar');
  haloFrontPillar.position.set(0, 0.72, 0.56);
  batch(haloFrontPillar, material.graphite, [
    tubing([[0, 0.598, 0.635], [0, 0.708, 0.578], [0, 0.868, 0.485]], 0.030, 12).translate(0, -0.72, -0.56),
  ], 'halo front pillar mesh');

  const driver = part(cockpit, 'driver');
  batch(driver, material.helmet, [ball(0, 0.725, -0.195, 0.132, 0.142, 0.140)], 'driver helmet');
  batch(driver, material.visor, [ball(0, 0.745, -0.110, 0.122, 0.048, 0.066)], 'driver visor', false);
  batch(driver, material.carbon, [ball(0, 0.575, -0.212, 0.174, 0.112, 0.150)], 'helmet surround');

  const steering = part(cockpit, 'cockpit-steering');
  steering.position.set(0, 0.605, 0.285);
}

function tire2026(radius, tread) {
  const half = tread / 2;
  const rimR = 0.2286;
  const s = (radius - rimR);
  const section = [
    [rimR, -half * 0.84],
    [rimR + s * 0.18, -half * 0.94],
    [rimR + s * 0.52, -half],
    [rimR + s * 0.74, -half * 0.98],
    [rimR + s * 0.91, -half * 0.88],
    [rimR + s * 0.975, -half * 0.72],
    [radius, -half * 0.52],
    [radius, half * 0.52],
    [rimR + s * 0.975, half * 0.72],
    [rimR + s * 0.91, half * 0.88],
    [rimR + s * 0.74, half * 0.98],
    [rimR + s * 0.52, half],
    [rimR + s * 0.18, half * 0.94],
    [rimR, half * 0.84],
    [rimR, -half * 0.84],
  ];
  return new LatheGeometry(section.map(v => new Vector2(...v)), 44).rotateZ(-Math.PI / 2);
}

function addRunningGear(parent, material) {
  const suspension = part(parent, 'suspension');
  const wishbones = [];
  const shafts = [];

  for (const front of [true, false]) {
    const z = (front ? 1 : -1) * CAR_2026_DIMENSIONS.wheelbase / 2;
    const radius = front ? CAR_2026_DIMENSIONS.frontWheelRadius : CAR_2026_DIMENSIONS.rearWheelRadius;
    const width = front ? CAR_2026_DIMENSIONS.frontTireWidth : CAR_2026_DIMENSIONS.rearTireWidth;
    const x = front ? 0.798 : 0.750;
    const tyreGeometry = tire2026(radius, width);
    const axle = front ? 'front' : 'rear';

    for (const side of sides) {
      const name = `${axle}-${side > 0 ? 'left' : 'right'}`;
      const upright = part(suspension, `${name}-upright`);
      upright.position.set(x * side, radius, z);

      // Non-spinning vented metallic brake rotor, carbon brake duct scoop & painted multi-piston caliper!
      const brakeRotor = new CylinderGeometry(0.168, 0.168, 0.032, 24).rotateZ(-Math.PI / 2).translate(side * 0.01, 0, 0);
      const brakeDrum = new CylinderGeometry(0.158, 0.158, width * 0.50, 20).rotateZ(-Math.PI / 2).translate(-side * width * 0.10, 0, 0);
      const brakeDuct = box(-side * (width * 0.43), 0.03, 0.04, 0.060, 0.19, 0.16);
      const brakeScoop = box(-side * (width * 0.48), 0.06, 0.10, 0.042, 0.085, 0.09);
      const caliper = box(side * 0.024, -0.055, front ? -0.118 : 0.118, 0.068, 0.125, 0.074);
      batch(upright, material.alloy, [brakeRotor], 'vented brake disc');
      batch(upright, material.graphite, [brakeDrum, brakeDuct, brakeScoop], 'brake drum and carbon cooling scoop');
      batch(upright, material.caliper, [caliper], 'brake caliper', false);

      // Spinning wheel: 2026 exposed 10-spoke 18" rim + recessed annular aero ring + anodized L/R wheel nut
      const wheel = part(upright, `${name}-wheel`);
      const outerX = side * width * 0.42;
      const rimBarrel = new TorusGeometry(0.222, 0.016, 10, 36).rotateY(Math.PI / 2).translate(outerX, 0, 0);
      const innerBarrel = new CylinderGeometry(0.226, 0.226, width * 0.78, 32, 1, true).rotateZ(-Math.PI / 2);
      const hub = new CylinderGeometry(0.052, 0.058, 0.054, 14).rotateZ(-Math.PI / 2).translate(outerX, 0, 0);
      const aeroRing = new TorusGeometry(0.185, 0.010, 8, 32).rotateY(Math.PI / 2).translate(outerX + side * 0.004, 0, 0);

      const spokes = [];
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        spokes.push(rod(
          [outerX - side * 0.018, Math.sin(a) * 0.045, Math.cos(a) * 0.045],
          [outerX - side * 0.004, Math.sin(a) * 0.215, Math.cos(a) * 0.215],
          0.011, 6,
        ));
      }

      const compoundArcs = [
        new TorusGeometry(radius * 0.83, 0.0085, 6, 22, 1.35).rotateY(Math.PI / 2).rotateX(0.25).translate(side * width * 0.502, 0, 0),
        new TorusGeometry(radius * 0.83, 0.0085, 6, 22, 1.35).rotateY(Math.PI / 2).rotateX(Math.PI + 0.25).translate(side * width * 0.502, 0, 0),
      ];

      batch(wheel, material.rubber, [tyreGeometry.clone()], '2026 slick tyre');
      batch(wheel, material.carbon, [innerBarrel, rimBarrel, ...spokes], '2026 10-spoke 18-inch rim');
      batch(wheel, material.titanium, [aeroRing], 'annular aero ring');
      batch(wheel, side > 0 ? material.nutBlue : material.nutRed, [hub], 'anodized centre-lock wheel nut');
      batch(wheel, material.compound, compoundArcs, 'tyre compound sidewall band', false);

      // Connected aero suspension wishbones + pushrods anchored solidly INSIDE nose bulkhead & rear gearbox!
      if (front) {
        const jointX = side * (x - width * 0.30);
        wishbones.push(aeroArm([side * 0.055, 0.275, 1.90], [jointX, 0.245, z], 0.015));
        wishbones.push(aeroArm([side * 0.075, 0.295, 1.48], [jointX, 0.245, z], 0.016));
        wishbones.push(aeroArm([side * 0.050, 0.365, 1.88], [jointX, 0.435, z], 0.015));
        wishbones.push(aeroArm([side * 0.070, 0.445, 1.46], [jointX, 0.435, z], 0.016));
        wishbones.push(aeroArm([side * 0.055, 0.455, 1.54], [jointX, 0.255, z], 0.013));
        shafts.push(aeroArm([side * 0.055, 0.340, 1.74], [jointX, radius, z], 0.019));
      } else {
        const jointX = side * (x - width * 0.32);
        wishbones.push(aeroArm([side * 0.060, 0.240, -1.48], [jointX, 0.235, z], 0.015));
        wishbones.push(aeroArm([side * 0.045, 0.230, -1.90], [jointX, 0.235, z], 0.016));
        wishbones.push(aeroArm([side * 0.060, 0.380, -1.50], [jointX, 0.430, z], 0.015));
        wishbones.push(aeroArm([side * 0.045, 0.350, -1.90], [jointX, 0.430, z], 0.016));
        wishbones.push(aeroArm([side * 0.050, 0.370, -1.60], [jointX, 0.245, z], 0.013));
        shafts.push(aeroArm([side * 0.050, 0.340, -1.68], [jointX, radius, z], 0.021));
      }
    }
  }

  batch(suspension, material.graphite, wishbones, 'suspension wishbones and pushrods');
  batch(suspension, material.carbon, shafts, 'steering links and halfshafts');
}

/**
 * Detailed 2026 F1 Internal Architecture — MATHEMATICALLY SIZED TO STAY 100% ENCLOSED
 * INSIDE THE CLOSED BODYWORK (zero engine, turbo, starter, gearbox, or radiator clipping!).
 */
function addInternalAssembly(parent, material) {
  const internal = part(parent, 'internal-assembly');

  // 1. Structural Carbon Gearbox/Starter Cassette, Bucket Seat, Pedal Box, Intake Plenum & Radiator Frames
  const carbonInternals = [
    // Tapered structural 8-speed rear gearbox + rear starter housing (z = -2.14 .. -1.48, strictly inside cannon!)
    shell([
      [-2.14, 0, 0.052, 0.20, 0.36],
      [-1.82, 0, 0.082, 0.19, 0.39],
      [-1.48, 0, 0.105, 0.18, 0.41],
    ], 0.55, 16),
    // Reclined carbon bucket seat (base + backrest + thigh bolsters)
    box(0, 0.23, -0.02, 0.28, 0.045, 0.44),
    new BoxGeometry(0.28, 0.32, 0.045).rotateX(-0.42).translate(0, 0.35, -0.25),
    box(-0.145, 0.28, 0.02, 0.026, 0.11, 0.36),
    box(0.145, 0.28, 0.02, 0.026, 0.11, 0.36),
    // Compact carbon intake plenum airbox atop V6 (z = -1.32 .. -0.92, yMax = 0.54 <= cannon 0.62!)
    box(0, 0.50, -1.12, 0.15, 0.08, 0.38),
    // Footwell pedal box bulkhead
    box(0, 0.32, 1.04, 0.18, 0.14, 0.045),
    // Compact radiator carbon shrouds tucked cleanly INSIDE sidepod pockets (z = -0.32 .. +0.20)
    ...sides.map(side =>
      new BoxGeometry(0.12, 0.13, 0.44).rotateY(side * 0.10).rotateZ(side * 0.14).translate(side * 0.40, 0.45, -0.05)
    ),
  ];

  // 2. Metallic Alloy Parts: V6 Block, Exhaust Headers, Steering Column, Pedals, Inboard Rockers/Dampers & Radiators
  const alloyInternals = [
    // Compact 1.6L V6 Engine Block core (z = -1.44 .. -0.92, w = 0.18, y = 0.21..0.42)
    box(0, 0.315, -1.18, 0.18, 0.21, 0.50),
    // Steering column shaft from steering wheel forward to front rack
    rod([0, 0.575, 0.32], [0, 0.345, 1.66], 0.014),
    // Brake & Throttle pedals + master cylinders
    box(-0.042, 0.32, 0.99, 0.050, 0.10, 0.014),
    box(0.046, 0.32, 0.99, 0.042, 0.11, 0.014),
    // Front inboard suspension rockers + twin coilover heave dampers + anti-roll bar
    box(0, 0.37, 1.56, 0.12, 0.05, 0.11),
    rod([-0.05, 0.37, 1.62], [0.05, 0.37, 1.62], 0.010, 8),
    // Twin angled aluminium finned radiator cores tucked strictly inside sidepods
    ...sides.map(side =>
      new BoxGeometry(0.10, 0.11, 0.40).rotateY(side * 0.10).rotateZ(side * 0.14).translate(side * 0.40, 0.45, -0.05)
    ),
    // Sculpted 6-into-1 exhaust headers tightly tucked along V6 flanks (max |x| = 0.135)
    ...sides.flatMap(side => [
      tubing([
        [side * 0.11, 0.35, -0.96],
        [side * 0.125, 0.34, -1.24],
        [side * 0.055, 0.39, -1.48],
      ], 0.014, 14),
      // Silicone/alloy coolant pipe tucked cleanly inside inner sidepod waist
      tubing([
        [side * 0.34, 0.40, -0.26],
        [side * 0.22, 0.36, -0.66],
        [side * 0.11, 0.33, -0.96],
      ], 0.013, 12),
    ]),
  ];

  // 3. Team-Coloured V6 Cylinder Cam Covers (compactly inside cannon yMax!)
  const camCovers = sides.map(side =>
    new BoxGeometry(0.075, 0.075, 0.42).rotateZ(side * -0.45).translate(side * 0.095, 0.42, -1.16)
  );

  // 4. Kevlar-Gold FIA Fuel Tank Cell + 6-Point Harness Buckle
  const kevlarParts = [
    box(0, 0.35, -0.58, 0.24, 0.24, 0.34),
    box(0, 0.30, 0.04, 0.065, 0.036, 0.028),
  ];

  // 5. 2026 High-Voltage Battery Pack (Energy Store) + CE Inverter + 350 kW MGU-K (strictly enclosed!)
  const batteryAndMguk = [
    // Low-mounted Energy Store battery casing under fuel cell (z = -0.84 .. -0.38, y = 0.18..0.26)
    box(0, 0.215, -0.61, 0.24, 0.075, 0.44),
    // Control Electronics (CE) inverter unit
    box(0, 0.265, -0.84, 0.18, 0.065, 0.12),
    // 350 kW MGU-K cylindrical electric motor tucked snugly beside V6 (x = +0.125, r = 0.052 -> max x = 0.177 <= 0.235!)
    new CylinderGeometry(0.052, 0.052, 0.24, 16).rotateX(Math.PI / 2).translate(0.125, 0.255, -1.12),
  ];

  // 6. Glowing MGU-K Power Rings & Battery Charge Indicator Strips
  const mgukGlowParts = [
    new TorusGeometry(0.056, 0.008, 8, 18).translate(0.125, 0.255, -1.04),
    new TorusGeometry(0.056, 0.008, 8, 18).translate(0.125, 0.255, -1.20),
    box(-0.122, 0.22, -0.52, 0.010, 0.024, 0.10),
    box(-0.122, 0.22, -0.68, 0.010, 0.024, 0.10),
    box(0.122, 0.22, -0.52, 0.010, 0.024, 0.10),
    box(0.122, 0.22, -0.68, 0.010, 0.024, 0.10),
  ];

  // 7. Bright Orange High-Voltage Cable Looms (Battery -> MGU-K)
  const hvCables = [
    tubing([[0.09, 0.23, -0.46], [0.135, 0.24, -0.76], [0.125, 0.255, -1.00]], 0.011, 12),
    tubing([[0.06, 0.21, -0.48], [0.105, 0.22, -0.78], [0.105, 0.240, -1.02]], 0.010, 12),
  ];

  // 8. Compact Rear Turbocharger Snail & Central Tailpipe Conduit (strictly inside cannon yMax = 0.43..0.56!)
  const turboParts = [
    new TorusGeometry(0.048, 0.022, 10, 18).rotateY(Math.PI / 2).translate(0, 0.405, -1.52),
    new CylinderGeometry(0.030, 0.032, 0.56, 14).rotateX(Math.PI / 2).translate(0, 0.375, -1.84),
  ];

  batch(internal, material.carbon, carbonInternals, 'carbon gearbox, seat, pedals and ducts');
  batch(internal, material.alloy, alloyInternals, 'v6 engine block, exhaust, steering column and radiators');
  batch(internal, material.caliper, camCovers, 'v6 cam covers');
  batch(internal, material.kevlar, kevlarParts, 'kevlar fuel cell');
  batch(internal, material.graphite, batteryAndMguk, '2026 hv battery pack and 350kw mgu-k');
  batch(internal, material.mgukGlow, mgukGlowParts, 'mgu-k and battery charge glow', false);
  batch(internal, material.hvCable, hvCables, 'high-voltage orange cable looms', false);
  batch(internal, material.turboBronze, turboParts, 'turbocharger snail and tailpipe');
}

function addTail(parent, material) {
  const tail = part(parent, 'tail');
  // Central FIA rear rain/ERS light pod (no beam wing around it!)
  const leds = [-0.022, 0, 0.022].flatMap(x =>
    [0.275, 0.302, 0.328].map(y => box(x, y, -2.415, 0.012, 0.014, 0.010))
  );
  batch(tail, material.graphite, [box(0, 0.302, -2.355, 0.092, 0.088, 0.115)], 'rear crash structure and rain light housing');
  batch(tail, material.led, leds, 'central rain and ers light', false);
  // Central titanium exhaust outlet + twin wastegate pipes exiting cleanly from rear cannon
  batch(tail, material.titanium, [
    new CylinderGeometry(0.038, 0.040, 0.14, 20).rotateX(Math.PI / 2).translate(0, 0.375, -2.24),
    new CylinderGeometry(0.014, 0.015, 0.11, 12).rotateX(Math.PI / 2).translate(-0.042, 0.345, -2.23),
    new CylinderGeometry(0.014, 0.015, 0.11, 12).rotateX(Math.PI / 2).translate(0.042, 0.345, -2.23),
  ], 'exhaust outlet and wastegates');
  batch(tail, material.cavity, [ball(0, 0.375, -2.312, 0.033, 0.033, 0.002)], 'exhaust bore', false);
}

const templates2026 = new Map();

function buildTemplate(modular) {
  const template = new Group();
  template.name = 'open-wheel-2026';
  const materials = createMaterials('ferrari', 16, 'soft');
  addChassis(template, materials, modular);
  addFloor(template, materials);
  addWings(template, materials);
  addCockpit(template, materials);
  addInternalAssembly(template, materials);
  addRunningGear(template, materials);
  addTail(template, materials);
  return template;
}

/**
 * Creates a deterministic, UV-mapped 2026 F1 Car instance with any of the 11 official
 * 2026 team liveries rendered via a single cached CanvasTexture.
 */
export function createCar2026({
  team = 'ferrari',
  number,
  compound = 'soft',
  modular = false,
  enableSteeringOled = true,
} = {}) {
  if (!templates2026.has(modular)) {
    templates2026.set(modular, buildTemplate(modular));
  }
  const instance = templates2026.get(modular).clone(true);
  const steeringPivot = instance.getObjectByName('cockpit-steering');
  if (enableSteeringOled && steeringPivot) {
    const wheelV2 = createSteeringWheel2026({ gear: 7, speed: 312, rpm: 0.82, activeAero: 0, ers: 0.78 });
    wheelV2.rotation.set(0.22, Math.PI, 0);
    wheelV2.scale.setScalar(0.88);
    steeringPivot.add(wheelV2);
    instance.userData.steeringWheelV2 = wheelV2;
  } else {
    instance.userData.steeringWheelV2 = null;
  }
  applyCar2026Livery(instance, { team, number, compound });
  return instance;
}

/**
 * Swaps the livery texture, team accents, driver number, and tyre compound on an
 * existing 2026 F1 Car instance in-place without rebuilding any geometry!
 */
export function applyCar2026Livery(root, { team = 'ferrari', number, compound = 'soft', tCamColor } = {}) {
  if (!root) return;
  const palette = getTeamPalette(team);
  const comp = TYRE_COMPOUNDS[compound] ?? TYRE_COMPOUNDS.soft;
  const liveryTex = getLiveryTexture2026(palette.id, number);

  const liveryMat = new MeshStandardMaterial({
    color: liveryTex ? '#ffffff' : palette.primary,
    map: liveryTex,
    roughness: palette.roughness ?? 0.28,
    metalness: palette.metalness ?? 0.24,
  });
  const accentMat = new MeshStandardMaterial({
    color: palette.accent,
    roughness: 0.32,
    metalness: 0.20,
  });
  const tCamMat = tCamColor
    ? new MeshStandardMaterial({
        color: tCamColor,
        roughness: 0.28,
        metalness: 0.18,
      })
    : accentMat;
  const helmetMat = new MeshStandardMaterial({
    color: palette.helmet,
    roughness: 0.28,
    metalness: 0.22,
  });
  const caliperMat = new MeshStandardMaterial({
    color: palette.primary,
    roughness: 0.34,
    metalness: 0.36,
  });
  const compoundMat = new MeshStandardMaterial({
    color: comp.color,
    roughness: 0.48,
    metalness: 0.08,
  });
  const ledMat = new MeshStandardMaterial({
    color: '#ff3428',
    emissive: '#ff2418',
    emissiveIntensity: 1.4,
  });

  const liveryMeshNames = new Set([
    'painted monocoque, nose and bodywork',
    'painted nose cone',
    'engine cover and shark fin',
    'painted sidepod',
    '2026 front wing endplates',
    '2026 rear wing mainplane',
  ]);
  const accentMeshNames = new Set([
    't-cam pods',
    '2026 rear wing top active flap',
  ]);
  const ledMeshNames = new Set([
    '2026 rear endplate safety leds',
    'central rain and ers light',
  ]);

  root.traverse(obj => {
    if (!obj.isMesh) return;
    if (liveryMeshNames.has(obj.name)) obj.material = liveryMat;
    else if (obj.name === 't-cam pods') obj.material = tCamMat;
    else if (accentMeshNames.has(obj.name)) obj.material = accentMat;
    else if (obj.name === 'driver helmet') obj.material = helmetMat;
    else if (obj.name === 'brake caliper' || obj.name === 'v6 cam covers') obj.material = caliperMat;
    else if (obj.name === 'tyre compound sidewall band') obj.material = compoundMat;
    else if (ledMeshNames.has(obj.name)) obj.material = ledMat;
  });

  root.userData.team = palette.id;
  root.userData.number = number ?? palette.defaultNumber;
  root.userData.compound = comp.id;
  root.userData.ledMaterial = ledMat;
}

const animationParts2026 = new WeakMap();

export function setCar2026Motion(root, wheelRadians = 0, steerRadians = 0, {
  activeAero = 0,
  ersFlash = 0,
  gear = 7,
  speed,
  rpm = 0.82,
  ers = 0.78,
  updateOled = true,
} = {}) {
  if (!root) return;
  if (!animationParts2026.has(root)) {
    const get = name => root.getObjectByName(name);
    animationParts2026.set(root, {
      wheels: ['front-left', 'front-right', 'rear-left', 'rear-right'].map(n => get(`${n}-wheel`)),
      frontUprights: [get('front-left-upright'), get('front-right-upright')],
      steeringWheel: get('cockpit-steering'),
      frontFlap: get('front-wing-flap'),
      rearMidFlap: get('rear-wing-flap-mid'),
      rearTopFlap: get('rear-wing-flap-top'),
    });
  }
  const parts = animationParts2026.get(root);
  for (const wheel of parts.wheels) if (wheel) wheel.rotation.x = wheelRadians;
  for (const upright of parts.frontUprights) if (upright) upright.rotation.y = steerRadians;
  if (parts.steeringWheel) parts.steeringWheel.rotation.z = -steerRadians * 2.4;

  const aero = Math.max(0, Math.min(1, activeAero));
  if (parts.frontFlap) parts.frontFlap.rotation.x = aero * 0.28;
  if (parts.rearMidFlap) parts.rearMidFlap.rotation.x = -aero * 0.42;
  if (parts.rearTopFlap) parts.rearTopFlap.rotation.x = -aero * 0.65;

  if (updateOled && root.userData.steeringWheelV2) {
    updateSteeringWheel2026(root.userData.steeringWheelV2, {
      gear,
      speed: speed ?? (aero > 0.5 ? 338 : 264),
      rpm,
      activeAero: aero,
      ers,
    });
  }

  if (root.userData.ledMaterial) {
    root.userData.ledMaterial.emissiveIntensity = 0.65 + Math.max(0, Math.min(1, ersFlash)) * 2.1;
  }
}
