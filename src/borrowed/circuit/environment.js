import { BufferGeometry, CatmullRomCurve3, Color, Float32BufferAttribute, PlaneGeometry, Vector3 } from 'three';
import { CORNERS, sampleTrack, TRACK_LENGTH } from './path.js';

export function createRandom(seed) {
  let state = seed;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function groundHeight(x, z) {
  const distance = Math.max(0, Math.abs(x) - 740, Math.abs(z) - 1080);
  const variation = 8 + 6 * Math.sin(x * 0.0028 + z * 0.0019) + 7 * Math.cos(z * 0.0048 - x * 0.0023);
  return -0.24 + variation * Math.min(1.35, distance / 570) ** 1.35;
}

export function createGround() {
  const size = 6000;
  const geometry = new PlaneGeometry(size, size, 120, 120).rotateX(-Math.PI / 2);
  const position = geometry.attributes.position;
  const fields = new Color('#566f42');
  const dark = new Color('#3b5939');
  const dry = new Color('#797e4b');
  const shade = new Color();
  const colors = [];
  for (let i = 0; i < position.count; i += 1) {
    const x = position.getX(i);
    const z = position.getZ(i);
    position.setY(i, groundHeight(x, z));
    const warpX = x + 24 * Math.sin(z / 160);
    const warpZ = z - 46 * Math.sin(x / 270);
    const fieldX = Math.floor((warpX + warpZ * 0.21) / 240);
    const fieldZ = Math.floor((warpZ - warpX * 0.16) / 290);
    const parcel = Math.sin(fieldX * 49.66 + fieldZ * 187.91) * 8934.2;
    const value = parcel - Math.floor(parcel);
    const edge = Math.max(Math.abs(x) - 475, Math.abs(z) - 790);
    const strength = Math.min(1, Math.max(0, edge / 220));
    shade.copy(fields).lerp(value < 0.44 ? dark : dry, strength * (0.28 + value * 0.53));
    const variation = Math.sin(x * 0.022 + z * 0.014) * 0.055 + Math.sin(z * 0.029 - x * 0.03) * 0.05;
    shade.multiplyScalar(1 + variation);
    colors.push(shade.r, shade.g, shade.b);
  }
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

function trackFrame(progress) {
  const road = sampleTrack(progress);
  return (x, y, z, size, color, yaw = 0) => ({
    position: [road.x + road.forwardZ * x + road.forwardX * z, y, road.z - road.forwardX * x + road.forwardZ * z],
    size,
    yaw: road.heading + yaw,
    color,
  });
}

function addGrandstand(items, progress, offset, length, rows, covered) {
  const at = trackFrame(progress);
  const outward = Math.sign(offset);
  const width = rows * 1.45;
  const rear = offset + outward * (width + 1.2);
  const top = rows * 0.60;
  items.push(at(offset + outward * width / 2, 0.1, 0, [width + 4, 0.35, length + 5], '#8b8b82'));
  for (let row = 0; row < rows; row += 1) {
    const x = offset + outward * (row + 0.5) * 1.45;
    const y = (row + 1) * 0.60;
    items.push(at(x, y / 2, 0, [1.45, y, length], '#626866'));
    const bays = Math.ceil(length / 14);
    const bayLength = length / bays;
    for (let bay = 0; bay < bays; bay += 1) {
      const color = (Math.floor(bay / 2) + row) % 3 === 0 ? '#526c81' : '#748495';
      items.push(at(x + outward * 0.12, y + 0.19, (bay + 0.5) * bayLength - length / 2, [0.92, 0.38, bayLength - 1.55], color));
    }
  }
  if (covered) {
    items.push(at(offset + outward * width / 2, top + 5.9, 0, [width + 5, 0.55, length + 1], '#a1a9a8'));
    items.push(at(offset - outward * 2.5, top + 5.66, 0, [0.3, 0.5, length + 1], '#505959'));
    for (let z = -length / 2 + 2; z < length / 2; z += 12.5) {
      items.push(at(rear, (top + 6) / 2, z, [0.35, top + 6, 0.35], '#555c5b'));
      items.push(at(offset + outward * width / 2, top + 5.47, z, [width + 5, 0.29, 0.3], '#60686a'));
    }
  }
}

function addStraightLink(items, from, to, width, color) {
  const yaw = Math.atan2(to[0] - from[0], to[1] - from[1]);
  items.push({
    position: [(from[0] + to[0]) / 2, -0.054, (from[1] + to[1]) / 2],
    yaw,
    size: [width, 0.025, Math.hypot(to[0] - from[0], to[1] - from[1])],
    color,
  });
}

function findPoint(progress, offset) {
  const p = sampleTrack(progress);
  return [p.x + p.forwardZ * offset, p.z - p.forwardX * offset];
}

function addServiceLinks(items) {
  // Muted remnants stay within the airfield corridors visible in the scaled reference.
  addStraightLink(items, findPoint(0.027, -128), [348, 98], 13, '#626a56');
  addStraightLink(items, [-23, 740], [348, 98], 12, '#616953');
  addStraightLink(items, [317, -786], [190, -421], 10, '#626a56');
}

const wingLength = 360;
const wingWidth = 22;
const wingCentreProgress = 145 / TRACK_LENGTH;

function createWingRoof() {
  const at = trackFrame(wingCentreProgress);
  const stations = [
    [-180,15.2,12.4], [-159,27.8,16.8], [-125,21.5,16.0], [-86,14.9,13.4],
    [-44,18.2,12.7], [-8,15.0,12.4], [28,21.6,16.4], [62,18.9,15.0],
    [104,14.8,12.2], [143,17.9,14.0], [180,12.6,11.8],
  ];
  const vertices = [];
  const colors = [];
  const triangles = [];
  const aluminum = new Color('#b9c0be');
  const fascia = new Color('#363e45');
  const trim = new Color('#8d2937');
  const endPanels = new Color('#626d70');
  function panel(a, b, c, d, aColor, bColor = aColor) {
    const index = vertices.length / 3;
    vertices.push(...a, ...b, ...c, ...d);
    for (const color of [aColor,aColor,bColor,bColor]) colors.push(color.r,color.g,color.b);
    triangles.push(index,index+1,index+2,index+2,index+1,index+3);
  }
  function roofFrame([z, front, rear]) {
    return [at(-28, front, z).position, at(-53.5, rear, z).position,
      at(-28, front - 1.1, z).position, at(-28.04, front - 1.43, z).position];
  }
  for (let i = 1; i < stations.length; i += 1) {
    const [af, ar, ab, atip] = roofFrame(stations[i - 1]);
    const [bf, br, bb, btip] = roofFrame(stations[i]);
    panel(ar, br, af, bf, aluminum);
    panel(ab, bb, af, bf, fascia);
    panel(atip, btip, ab, bb, trim);
    const az = stations[i - 1][0];
    const bz = stations[i][0];
    panel(at(-52, 10.5, az).position, at(-52, 10.5, bz).position, ar, br, endPanels);
    panel(at(-30.1, 10.5, az).position, at(-30.1, 10.5, bz).position, af, bf, endPanels);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geometry.setIndex(triangles);
  geometry.computeVertexNormals();
  return geometry;
}

function addWing(items) {
  const at = trackFrame(wingCentreProgress);
  items.push(at(-42, 5.12, 0, [wingWidth, 10.25, wingLength], '#808888'));
  items.push(at(-30.85, 7.4, 2, [0.24, 4.6, 338], '#333f49'));
  items.push(at(-53.1, 7.55, 0, [0.25, 3.9, 346], '#3b4851'));
  items.push(at(-29.4, 4.55, 0, [1.1, 0.26, 360], '#b0b4ad'));
  items.push(at(-43.3, 0.04, 0, [35, 0.18, 380], '#898d87'));
  items.push(at(-87.2, -0.05, 10, [60, 0.07, 370], '#6a6e68'));
  for (let index = 0; index < 41; index += 1) {
    const z = -163 + 8.1 * index;
    const color = index % 6 >= 3 ? '#626969' : '#424a4f';
    items.push(at(-30.82, 1.92, z, [0.42, 3.85, 6.35], color));
    items.push(at(-30.63, 4.22, z, [0.28, 0.71, 6.28], '#a6a8a2'));
    items.push(at(-30.66, 7.3, z - 3.72, [0.29, 4.32, 0.24], '#7f8a8d'));
  }
  for (let z = -142; z < 170; z += 29) {
    items.push(at(-71.1, 2.7, z, [14.3, 5.4, 18.4], '#b0b1a6'));
    items.push(at(-87.1, 2.2, z + 6.5, [10.5, 4.4, 18.4], '#8d9894'));
  }
}

// Accurate Silverstone GP pit lane spline:
// peels off right before Vale (T16), cuts cleanly inside Vale & Club (T17-18),
// runs parallel to Hamilton Straight in front of The Wing, and exits inside Abbey (T1).
export const PIT_LANE_ANCHORS = Object.freeze([
  [0.918, -7.2], [0.931, -24.0], [0.972, -108.0], [0.991, -44.0],
  [0.998, -21.5], [1.049, -21.5], [1.061, -19.5], [1.077, -16.2], [1.090, -12.4], [1.103, -5.6],
]);

export function createPitLaneMesh() {
  const fullAnchors = [[0.907, 0], [0.909, 0], ...PIT_LANE_ANCHORS, [1.1065, 0], [1.108, 0]];
  const pts = fullAnchors.map(([progress, offset]) => {
    const p = progress >= 1 ? progress - 1 : progress;
    const [x, z] = findPoint(p, offset);
    return new Vector3(x, 0, z);
  });
  const curve = new CatmullRomCurve3(pts);
  curve.arcLengthDivisions = 4000;
  const totalLen = curve.getLength();
  const steps = Math.ceil(totalLen / 3.0);
  const positions = [];
  const colors = [];
  const indices = [];
  const fastLane = new Color('#42464c');
  const apronColor = new Color('#4b5057');
  const lineWhite = new Color('#e5e3d7');
  const smooth = (v, a, b) => {
    const u = Math.min(1, Math.max(0, (v - a) / (b - a)));
    return u * u * (3 - 2 * u);
  };
  for (let i = 0; i <= steps; i += 1) {
    const u = i / steps;
    const pt = curve.getPointAt(u);
    const t = curve.getTangentAt(u);
    const rx = -t.z;
    const rz = t.x;
    const wingBlend = smooth(u, 0.34, 0.42) * (1 - smooth(u, 0.72, 0.80));
    const leftW = 4.6 + 1.8 * wingBlend;
    const rightW = 4.6 + 9.4 * wingBlend;
    // Keep pit lane strictly at y = -0.005 so main track (y = 0) wins cleanly at entry/exit with zero z-fighting!
    const y = -0.005;
    const profile = [
      [-leftW, fastLane],
      [0, fastLane],
      [4.2, fastLane],
      [rightW, apronColor],
    ];
    for (const [off, col] of profile) {
      positions.push(pt.x + rx * off, y, pt.z + rz * off);
      colors.push(col.r, col.g, col.b);
    }
    if (i < steps) {
      const base = i * 4;
      for (let c = 0; c < 3; c += 1) {
        const a = base + c;
        const b = a + 4;
        indices.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
  }
  // Append smooth curved white pit-lane edge lines (+0.016 m proud, zero crooked boxes!)
  const addCurvedLine = (uStart, uEnd, offset, halfW, col = lineWhite, yVal = 0.016) => {
    const s0 = Math.floor(uStart * steps);
    const s1 = Math.ceil(uEnd * steps);
    const baseIdx = positions.length / 3;
    for (let i = s0; i <= s1; i += 1) {
      const u = i / steps;
      const pt = curve.getPointAt(u);
      const t = curve.getTangentAt(u);
      const rx = -t.z;
      const rz = t.x;
      for (const off of [offset - halfW, offset + halfW]) {
        positions.push(pt.x + rx * off, yVal, pt.z + rz * off);
        colors.push(col.r, col.g, col.b);
      }
      if (i < s1) {
        const k = baseIdx + (i - s0) * 2;
        indices.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
      }
    }
  };
  // Outer right white line connects seamlessly from main track edge at grass border (u=0.040); inner left line starts at V-apex (u=0.096)
  addCurvedLine(0.096, 0.37, -4.35, 0.14);
  addCurvedLine(0.040, 0.37, 4.35, 0.14);
  addCurvedLine(0.75, 0.94, -4.35, 0.14);
  addCurvedLine(0.75, 0.985, 4.35, 0.14);

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function addPitLane(items, includeSurface, includeGantry) {
  const at = trackFrame(wingCentreProgress);
  // Concrete pit wall separating Hamilton Straight from the Silverstone Wing pit lane
  items.push(at(-10.7, 0.50, 0, [0.62, 1.0, 340], '#babbb2'));
  items.push(at(-10.65, 1.03, 0, [0.63, 0.11, 340], '#626765'));
  // Pit wall team command stands / canopies mounted behind the concrete wall
  for (let z = -128; z <= 128; z += 32) {
    items.push(at(-12.3, 1.35, z, [2.1, 1.6, 8.5], '#2c333b'));
    items.push(at(-12.3, 2.55, z, [2.4, 0.14, 9.2], '#475059'));
    items.push(at(-11.2, 1.65, z, [0.16, 0.22, 8.2], z === -32 ? '#cd1d35' : '#586573'));
  }
  // White fast-lane / working-lane divider line (+0.018 m proud of pit asphalt)
  items.push(at(-20.8, 0.018, 0, [0.22, 0.02, 336], '#e5e3d7'));
  // White 80 km/h pit-entry speed-limit line across pit lane entrance
  items.push(at(-20.2, 0.018, -162, [19.2, 0.02, 0.45], '#f4efe5'));
  // Painted pit box outlines along The Wing
  for (let z = -146; z < 146; z += 13.1) {
    items.push(at(-22.2, 0.018, z, [0.18, 0.02, 5.4], '#dfdbca'));
  }
  // Remove old floating straight entryFork boxes — curved edge lines are now swept directly along the spline!
  // Pit-exit white blend line running alongside Abbey (T1)
  for (let p = 0.060; p <= 0.098; p += 0.008) {
    const ex = trackFrame(p);
    items.push(ex(-11.2, 0.018, 0, [0.22, 0.02, 22], '#e5e3d7'));
  }
  // Spline-aligned concrete pit-entry / pit-exit guardrails, pit-entry kerbs, and Vale split bollard
  const fullAnchors = [[0.907, 0], [0.909, 0], ...PIT_LANE_ANCHORS, [1.1065, 0], [1.108, 0]];
  const pitSpline = new CatmullRomCurve3(fullAnchors.map(([progress, offset]) => {
    const p = progress >= 1 ? progress - 1 : progress;
    const [px, pz] = findPoint(p, offset);
    return new Vector3(px, 0, pz);
  }));
  pitSpline.arcLengthDivisions = 2000;
  for (let i = 0; i < 20; i += 1) {
    const u = 0.135 + (i / 19) * (0.37 - 0.135);
    const pt = pitSpline.getPointAt(u);
    const tg = pitSpline.getTangentAt(u);
    const yaw = Math.atan2(tg.x, tg.z);
    const rx = -tg.z;
    const rz = tg.x;
    for (const off of [-5.2, 5.2]) {
      items.push({ position: [pt.x + rx * off, 0.45, pt.z + rz * off], yaw, size: [0.46, 0.90, 14.5], color: '#babbb2' });
    }
    if (i < 8) {
      items.push({ position: [pt.x + rx * -4.65, 0.032, pt.z + rz * -4.65], yaw, size: [0.85, 0.04, 13.0], color: i % 2 === 0 ? '#bd2936' : '#e5e3d7' });
    }
  }
  for (let i = 0; i < 12; i += 1) {
    const u = 0.74 + (i / 11) * (0.93 - 0.74);
    const pt = pitSpline.getPointAt(u);
    const tg = pitSpline.getTangentAt(u);
    const yaw = Math.atan2(tg.x, tg.z);
    const rx = -tg.z;
    const rz = tg.x;
    items.push({ position: [pt.x + rx * 5.2, 0.45, pt.z + rz * 5.2], yaw, size: [0.46, 0.90, 18.0], color: '#babbb2' });
  }
  const bolPt = pitSpline.getPointAt(0.13);
  const bolTg = pitSpline.getTangentAt(0.13);
  const bolX = bolPt.x + (-bolTg.z) * -5.2;
  const bolZ = bolPt.z + bolTg.x * -5.2;
  items.push({ position: [bolX, 0.40, bolZ], yaw: 0, size: [0.22, 0.80, 0.22], color: '#f57c1f' });
  items.push({ position: [bolX, 0.56, bolZ], yaw: 0, size: [0.24, 0.16, 0.24], color: '#ffffff' });
  if (!includeGantry) return;
  const gantry = trackFrame(7.8 / TRACK_LENGTH);
  for (const side of [-1, 1]) {
    items.push(gantry(side * 10.5, 3.35, 0, [0.50, 6.7, 0.55], '#626a6f'));
  }
  items.push(gantry(0, 6.73, 0, [21.5, 0.65, 1.10], '#495158'));
  items.push(gantry(0, 6.19, 0, [8.0, 0.45, 0.5], '#2e343a'));
  for (let i = -2; i <= 2; i += 1) {
    items.push(gantry(i * 1.31, 6.12, -0.28, [0.4, 0.23, 0.11], '#64343e'));
  }
}

export function createBuildings(detail, { pitSurface = true, startGantry = true } = {}) {
  const buildings = [];
  addServiceLinks(buildings);
  addPitLane(buildings, pitSurface, startGantry);
  addWing(buildings);
  const previewRows = detail === 'high' ? 9 : 6;
  addGrandstand(buildings, 0.024, 35, 222, previewRows + 3, true);
  addGrandstand(buildings, 0.061, 36, 94, previewRows - 2, false);
  addGrandstand(buildings, CORNERS[2].progress - 0.012, 54, 65, previewRows - 1, true);
  addGrandstand(buildings, CORNERS[6].progress + 0.016, 61, 76, previewRows, true);
  addGrandstand(buildings, 0.476, 34, 125, previewRows + 1, true);
  addGrandstand(buildings, 0.492, -51, 130, previewRows, false);
  addGrandstand(buildings, CORNERS[8].progress - 0.012, 42, 73, previewRows, true);
  addGrandstand(buildings, CORNERS[12].progress + 0.003, 62, 59, previewRows + 1, true);
  addGrandstand(buildings, CORNERS[14].progress - 0.022, 43, 88, previewRows - 2, false);
  addGrandstand(buildings, CORNERS[17].progress - 0.003, 48, 67, previewRows, true);

  const national = trackFrame(0.491);
  buildings.push(national(-22.6, 2.45, 0, [13.7, 4.9, 150], '#8f938f'));
  buildings.push(national(-22.6, 5.1, 0, [15, 0.52, 153], '#a6a9a3'));
  for (let z = -68; z < 73; z += 7.2) {
    buildings.push(national(-15.6, 1.65, z, [0.22, 3.28, 5.87], '#4a5355'));
  }
  return { buildings, roof: createWingRoof() };
}

export function createWoodland(detail) {
  const foliage = [];
  const trunks = [];
  const random = createRandom(6204);
  const route = Array.from({ length: 191 }, (_, index) => sampleTrack(index / 191));
  const swatches = ['#334f38', '#3d5940', '#516943', '#43603f', '#586b43'];
  const groves = [
    [-610, 320, 104, 118], [-715,-170,126,130], [-480,-915,120,97],
    [459,-945,113,88], [615,-470,105,120], [690,200,75,172],
    [510,899,112,130], [-391,985,63,170], [263,-240,63,101],
    [32,482,98,74], [-185,146,77,56], [249,1131,145,62],
    [-840,760,127,137], [1020,-690,190,280], [-956,-591,149,193],
  ];
  const treesPerGrove = detail === 'high' ? 55 : 29;
  for (const [centerX, centerZ, spreadX, spreadZ] of groves) {
    for (let i = 0; i < treesPerGrove; i += 1) {
      const x = centerX + (random() + random() - 1) * spreadX;
      const z = centerZ + (random() + random() - 1) * spreadZ;
      const height = 6 + random() * 9;
      const radius = height * (0.27 + random() * 0.13);
      const yaw = random() * Math.PI * 2;
      const swatch = swatches[Math.floor(random() * swatches.length)];
      if (route.some((road) => (road.x - x) ** 2 + (road.z - z) ** 2 < 82 ** 2)) continue;
      const base = groundHeight(x, z);
      trunks.push({ position: [x,base + height * 0.24,z], size: [0.35,height * 0.50,0.35], yaw, color: '#595641' });
      foliage.push({ position: [x,base + height * 0.70,z], size: [radius,height * 0.42,radius], yaw, color: swatch });
    }
  }
  return { foliage, trunks };
}
