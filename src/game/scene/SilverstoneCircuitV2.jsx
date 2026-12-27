import React, { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import {
  BufferGeometry,
  CanvasTexture,
  Color,
  DataTexture,
  Float32BufferAttribute,
  LinearFilter,
  LinearMipmapLinearFilter,
  Object3D,
  RepeatWrapping,
  RGBAFormat,
  SRGBColorSpace,
  UnsignedByteType,
} from 'three';
import { CORNERS, sampleTrack, TRACK_LENGTH } from '../../borrowed/circuit/path.js';
import { createGround, createRandom, createWoodland } from '../../borrowed/circuit/environment.js';

/**
 * 1:1 scale-accurate Silverstone GP grandstands.
 * Realistic stadium tier geometry: 0.55 m riser x 0.95 m seat tread,
 * with roof clearance 5.5 m above the top row.
 *
 * NOTE: The old Wing building and old pit lane are intentionally omitted here;
 * SilverstonePitComplex.jsx owns the entire inside pit complex (0.902..0.112).
 */
export const SILVERSTONE_GRANDSTANDS = Object.freeze([
  Object.freeze({
    id: 'hamilton-straight-main',
    name: 'Hamilton Straight Main',
    progress: 0.022,
    offset: 25.5,
    length: 230,
    rows: 12,
    covered: true,
    rowTread: 0.95,
    rowRiser: 0.55,
    roofClearance: 5.5,
  }),
  Object.freeze({
    id: 'abbey',
    name: 'Abbey',
    progress: 0.064,
    offset: 32.0,
    length: 98,
    rows: 8,
    covered: false,
    rowTread: 0.95,
    rowRiser: 0.55,
    roofClearance: 5.5,
  }),
  Object.freeze({
    id: 'village',
    name: 'Village',
    progress: Math.max(0, CORNERS[2].progress - 0.012),
    offset: 48.0,
    length: 72,
    rows: 8,
    covered: true,
    rowTread: 0.95,
    rowRiser: 0.55,
    roofClearance: 5.5,
  }),
  Object.freeze({
    id: 'luffield',
    name: 'Luffield',
    progress: CORNERS[6].progress + 0.014,
    offset: 56.0,
    length: 84,
    rows: 9,
    covered: true,
    rowTread: 0.95,
    rowRiser: 0.55,
    roofClearance: 5.5,
  }),
  Object.freeze({
    id: 'woodcote',
    name: 'Woodcote',
    progress: 0.476,
    offset: 31.0,
    length: 128,
    rows: 10,
    covered: true,
    rowTread: 0.95,
    rowRiser: 0.55,
    roofClearance: 5.5,
  }),
  Object.freeze({
    id: 'copse',
    name: 'Copse',
    progress: CORNERS[8].progress - 0.012,
    offset: 40.0,
    length: 82,
    rows: 9,
    covered: true,
    rowTread: 0.95,
    rowRiser: 0.55,
    roofClearance: 5.5,
  }),
  Object.freeze({
    id: 'maggotts-becketts',
    name: 'Maggotts-Becketts',
    progress: CORNERS[12].progress + 0.003,
    offset: 58.0,
    length: 74,
    rows: 10,
    covered: true,
    rowTread: 0.95,
    rowRiser: 0.55,
    roofClearance: 5.5,
  }),
  Object.freeze({
    id: 'stowe',
    name: 'Stowe',
    progress: CORNERS[14].progress - 0.022,
    offset: 40.0,
    length: 92,
    rows: 8,
    covered: false,
    rowTread: 0.95,
    rowRiser: 0.55,
    roofClearance: 5.5,
  }),
  Object.freeze({
    id: 'club',
    name: 'Club',
    progress: CORNERS[17].progress - 0.003,
    offset: 46.0,
    length: 76,
    rows: 9,
    covered: true,
    rowTread: 0.95,
    rowRiser: 0.55,
    roofClearance: 5.5,
  }),
]);

// Break the inside (side = -1) barrier and edge line cleanly across the pit complex.
const PIT_COMPLEX_START = 0.902;
const PIT_COMPLEX_END = 0.112;

function positionAt(road, offset, y) {
  return [road.x + road.forwardZ * offset, y, road.z - road.forwardX * offset];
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

function findPoint(progress, offset) {
  const p = sampleTrack(progress);
  return [p.x + p.forwardZ * offset, p.z - p.forwardX * offset];
}

class RoadMesh {
  positions = [];
  colors = [];
  uvs = [];
  indices = [];

  strip(start, length, step, crossSection) {
    const segments = Math.max(1, Math.ceil(length / step));
    const base = this.positions.length / 3;
    let width = 0;
    for (let i = 0; i <= segments; i += 1) {
      const distance = start + length * i / segments;
      const road = sampleTrack(distance / TRACK_LENGTH);
      const profile = crossSection(road, distance, i);
      width = profile.length;
      for (const [offset, y, color] of profile) {
        const point = positionAt(road, offset, y);
        this.positions.push(...point);
        this.colors.push(color.r, color.g, color.b);
        this.uvs.push(point[0] / 6.5, point[2] / 6.5);
      }
    }
    for (let row = 0; row < segments; row += 1) {
      for (let column = 0; column < width - 1; column += 1) {
        const a = base + row * width + column;
        const b = a + width;
        this.indices.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
  }

  geometry(forceUpNormal = false) {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('color', new Float32BufferAttribute(this.colors, 3));
    geometry.setAttribute('uv', new Float32BufferAttribute(this.uvs, 2));
    geometry.setIndex(this.indices);
    if (forceUpNormal) {
      const vertCount = this.positions.length / 3;
      const normals = new Float32Array(vertCount * 3);
      for (let i = 0; i < vertCount; i += 1) {
        normals[i * 3 + 1] = 1;
      }
      geometry.setAttribute('normal', new Float32BufferAttribute(normals, 3));
    } else {
      geometry.computeVertexNormals();
    }
    return geometry;
  }
}

const asphaltLight = new Color('#515860');
const asphalt = new Color('#40454b');
const asphaltCentre = new Color('#444a50');
const white = new Color('#eae8dc');
const red = new Color('#c92a37');
const green = new Color('#4d7a64');
const black = new Color('#24272b');
const apron = new Color('#72767a');
const gravel = new Color('#a99878');
const gravelDark = new Color('#8f8265');
const turf = new Color('#49613a');
const turfLight = new Color('#586c41');
const metal = new Color('#8c9394');
const concrete = new Color('#aeb1ab');

// Silverstone runoff zones referenced from borrowed circuit/surfaces.js.
const RUNOFF_ZONES = [
  { turn: 1, side: 1, before: 70, after: 110, width: 41 },
  { turn: 3, side: 1, before: 58, after: 59, width: 27 },
  { turn: 4, side: -1, before: 40, after: 66, width: 15 },
  { turn: 6, side: -1, before: 73, after: 52, width: 28 },
  { turn: 7, side: 1, before: 38, after: 113, width: 37, gravel: true },
  { turn: 9, side: 1, before: 90, after: 136, width: 56 },
  { turn: 13, side: 1, before: 58, after: 84, width: 30 },
  { turn: 15, side: 1, before: 99, after: 144, width: 53, gravel: true },
  { turn: 16, side: -1, before: 58, after: 16, width: 26 },
  { turn: 17, side: 1, before: 15, after: 74, width: 25, gravel: true },
  { turn: 18, side: 1, before: 40, after: 80, width: 25 },
].map((zone) => ({ ...zone, distance: CORNERS[zone.turn - 1].progress * TRACK_LENGTH }));

// [turnNumber, side, beforeM, afterM, style ('redWhite' | 'blackWhite')]
const KERB_ZONES = [
  [1, -1, 30, 61, 'redWhite'], [1, 1, -64, 100, 'blackWhite'],
  [2, 1, 39, 37, 'redWhite'], [3, -1, 27, 47, 'redWhite'],
  [4, 1, 35, 46, 'blackWhite'], [5, 1, 34, 37, 'redWhite'],
  [5, -1, -36, 75, 'redWhite'], [6, 1, 35, 37, 'blackWhite'],
  [7, -1, 42, 52, 'redWhite'], [8, -1, 27, 39, 'redWhite'],
  [9, -1, 42, 56, 'redWhite'], [9, 1, -32, 104, 'blackWhite'],
  [10, 1, 20, 25, 'redWhite'], [11, -1, 26, 45, 'redWhite'],
  [12, 1, 22, 30, 'blackWhite'], [13, -1, 29, 45, 'redWhite'],
  [14, 1, 22, 48, 'redWhite'], [15, -1, 46, 73, 'redWhite'],
  [15, 1, -34, 115, 'blackWhite'], [16, 1, 22, 27, 'redWhite'],
  [17, -1, 15, 45, 'blackWhite'], [18, -1, 43, 42, 'redWhite'],
];

const BRAKING_ZONES = [
  { cornerIndex: 0, side: 1, name: 'Abbey' },
  { cornerIndex: 2, side: 1, name: 'Village' },
  { cornerIndex: 5, side: 1, name: 'Brooklands' },
  { cornerIndex: 14, side: 1, name: 'Stowe' },
  { cornerIndex: 15, side: 1, name: 'Vale' },
];

const OVERHEAD_BRIDGES = [
  { id: 'wellington-bridge', progress: 0.295, label: 'SILVERSTONE · BRITISH GP' },
  { id: 'hangar-bridge', progress: 0.785, label: 'SILVERSTONE · HANGAR STRAIGHT' },
];

function edge(road, side) {
  return side === 1 ? road.widthLeft : -road.widthRight;
}

function fromEdge(road, side, extra) {
  return edge(road, side) + extra * side;
}

function sortedPair(a, b, y, firstColor, secondColor = firstColor) {
  return a < b ? [[a, y, firstColor], [b, y, secondColor]] : [[b, y, secondColor], [a, y, firstColor]];
}

function makeAggregateTexture() {
  const size = 128;
  const bytes = new Uint8Array(size * size * 4);
  const random = createRandom(944);
  for (let i = 0; i < bytes.length; i += 4) {
    const tone = 228 + random() * 24 + (random() < 0.07 ? -22 : 0);
    bytes[i] = tone;
    bytes[i + 1] = tone;
    bytes[i + 2] = tone;
    bytes[i + 3] = 255;
  }
  const texture = new DataTexture(bytes, size, size, RGBAFormat, UnsignedByteType);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.generateMipmaps = true;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

function makeMarkerTexture(text) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 170;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#14191f';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = '#f2f4f7';
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, canvas.width - 16, canvas.height - 16);
  ctx.fillStyle = '#d92638';
  ctx.fillRect(14, 14, canvas.width - 28, 22);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 108px "Bahnschrift", "Arial Narrow", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(text), canvas.width / 2, canvas.height / 2 + 12);
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function makeBridgeSignTexture(label) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#11161d';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#cf1c2c';
  ctx.fillRect(0, 0, canvas.width, 18);
  ctx.fillRect(0, canvas.height - 18, canvas.width, 18);
  ctx.fillStyle = '#e5e9ef';
  ctx.fillRect(28, 34, 16, canvas.height - 68);
  ctx.fillRect(canvas.width - 44, 34, 16, canvas.height - 68);
  ctx.fillStyle = '#f5f7fa';
  ctx.font = '900 54px "Bahnschrift", "Arial Narrow", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, canvas.width / 2, canvas.height / 2 + 2);
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export function createCircuitSurfacesV2(detail = 'preview') {
  const road = new RoadMesh();
  const escape = new RoadMesh();
  const grass = new RoadMesh();
  const paint = new RoadMesh();
  const kerbs = new RoadMesh();
  const barriers = new RoadMesh();
  const step = detail === 'high' ? 3 : 5;

  // Exact TUMFTM Silverstone asphalt width (13.1m - 15.5m) at y = 0.0
  road.strip(0, TRACK_LENGTH, step, (sample) => [
    [-sample.widthRight, 0, asphaltLight],
    [-sample.widthRight * 0.6, 0, asphalt],
    [0, 0, asphaltCentre],
    [sample.widthLeft * 0.6, 0, asphalt],
    [sample.widthLeft, 0, asphaltLight],
  ]);

  const vergeWidth = (sample) => {
    const curv = Math.abs(sample.curvature || 0);
    return curv > 0.002 ? Math.min(8.5, 0.42 / curv) : 8.5;
  };

  for (const side of [-1, 1]) {
    if (side === 1) {
      grass.strip(0, TRACK_LENGTH, 8, (sample) =>
        sortedPair(edge(sample, side), fromEdge(sample, side, vergeWidth(sample)), -0.095, turf, turfLight)
      );
    } else {
      // Omit inside (side = -1) grass verge across pit complex (0.902..0.112)
      const start = PIT_COMPLEX_END * TRACK_LENGTH;
      const length = (PIT_COMPLEX_START - PIT_COMPLEX_END) * TRACK_LENGTH;
      grass.strip(start, length, 8, (sample) =>
        sortedPair(edge(sample, side), fromEdge(sample, side, vergeWidth(sample)), -0.095, turf, turfLight)
      );
    }

    if (side === 1) {
      paint.strip(0, TRACK_LENGTH, step, (sample) =>
        sortedPair(fromEdge(sample, side, -0.37), fromEdge(sample, side, -0.15), 0.022, white)
      );
    } else {
      // Break right-hand track-limit line cleanly across the pit complex (0.902..0.112)
      const start = PIT_COMPLEX_END * TRACK_LENGTH;
      const length = (PIT_COMPLEX_START - PIT_COMPLEX_END) * TRACK_LENGTH;
      paint.strip(start, length, step, (sample) =>
        sortedPair(fromEdge(sample, side, -0.37), fromEdge(sample, side, -0.15), 0.022, white)
      );
    }

    const railOffset = (sample, distance) => {
      let clearance = 17;
      for (const zone of RUNOFF_ZONES) {
        if (side !== zone.side) continue;
        const relative = distance - zone.distance;
        const spread = relative < 0 ? zone.before : zone.after;
        const fade = Math.cos(Math.min(1, Math.abs(relative) / spread) * Math.PI / 2) ** 1.2;
        clearance = Math.max(clearance, 8 + zone.width * fade);
      }
      return fromEdge(sample, side, clearance);
    };

    if (side === 1) {
      barriers.strip(0, TRACK_LENGTH, 7, (sample, distance) => {
        const offset = railOffset(sample, distance);
        return [
          [offset - 0.28, -0.05, concrete],
          [offset - 0.20, 0.92, metal],
          [offset + 0.20, 0.92, metal],
          [offset + 0.28, -0.05, concrete],
        ];
      });
    } else {
      // Inside safety barrier cleanly omitted from progress 0.902 through 0.112
      const start = PIT_COMPLEX_END * TRACK_LENGTH;
      const length = (PIT_COMPLEX_START - PIT_COMPLEX_END) * TRACK_LENGTH;
      barriers.strip(start, length, 7, (sample, distance) => {
        const offset = railOffset(sample, distance);
        return [
          [offset - 0.28, -0.05, concrete],
          [offset - 0.20, 0.92, metal],
          [offset + 0.20, 0.92, metal],
          [offset + 0.28, -0.05, concrete],
        ];
      });
    }
  }

  // Runoff and gravel stratified strictly at y = -0.045
  for (const zone of RUNOFF_ZONES) {
    escape.strip(zone.distance - zone.before, zone.before + zone.after, 5, (sample, distance) => {
      const relative = distance - zone.distance;
      const spread = relative < 0 ? zone.before : zone.after;
      const taper = Math.cos(Math.min(1, Math.abs(relative) / spread) * Math.PI / 2) ** 1.6;
      const outside = fromEdge(sample, zone.side, 0.15 + taper * zone.width);
      return sortedPair(
        fromEdge(sample, zone.side, -0.06),
        outside,
        -0.045,
        zone.gravel ? gravelDark : asphaltLight,
        zone.gravel ? gravel : apron
      );
    });
  }

  // Raised bevelled kerbs (0.045 m high) + green kerb apron stratified at y = -0.022
  for (const [turn, side, before, after, style] of KERB_ZONES) {
    const start = CORNERS[turn - 1].progress * TRACK_LENGTH - before;
    const length = before + after;
    escape.strip(start, length, 5, (sample) =>
      sortedPair(fromEdge(sample, side, 0.28), fromEdge(sample, side, 2.7), -0.022, green)
    );
    const blocks = Math.ceil(length / 2.4);
    const altColor = style === 'blackWhite' ? black : red;
    for (let i = 0; i < blocks; i += 1) {
      const color = i % 2 === 0 ? altColor : white;
      const s = start + length * i / blocks;
      const len = length / blocks;
      kerbs.strip(s, len, 4, (sample) => {
        const inner = fromEdge(sample, side, 0.02);
        const crestIn = fromEdge(sample, side, 0.18);
        const crestOut = fromEdge(sample, side, 0.96);
        const outer = fromEdge(sample, side, 1.12);
        const pts = [
          [inner, 0.008, color],
          [crestIn, 0.045, color],
          [crestOut, 0.045, color],
          [outer, 0.004, color],
        ];
        return side === 1 ? pts : pts.reverse();
      });
    }
  }

  // Start / finish chequered line at progress 0 (y = +0.024)
  const checkerColumns = 20;
  for (let row = 0; row < 2; row += 1) {
    for (let column = 0; column < checkerColumns; column += 1) {
      paint.strip((row - 1) * 0.58, 0.58, 1, (sample) => {
        const span = sample.widthLeft + sample.widthRight - 0.82;
        const a = -sample.widthRight + 0.41 + span * column / checkerColumns;
        return sortedPair(a, a + span / checkerColumns, 0.024, (column + row) % 2 ? white : black);
      });
    }
  }

  // White Start Line across the track at 184m right under the Start Light Gantry
  paint.strip(184, 0.45, 1, (sample) =>
    sortedPair(-sample.widthRight + 0.3, sample.widthLeft - 0.3, 0.024, white)
  );

  // 22 FIA-spec painted starting grid boxes strictly on straight Hamilton Straight (matching raceControl.js)
  const fiaYellow = new Color('#f5c842');
  for (let i = 0; i < 22; i += 1) {
    const signedLane = i % 2 === 1 ? -3.2 : 3.2;
    const distance = 178 - i * 8.0;
    // Crisp 2.60m wide white front bar (0.20m thick)
    paint.strip(distance, 0.20, 1, () => sortedPair(signedLane - 1.3, signedLane + 1.3, 0.022, white));
    // Authentic 1.20m FIA front corner side brackets (distance - 1.00 to distance + 0.20)
    for (const mark of [-1.3, 1.16]) {
      paint.strip(distance - 1.00, 1.20, 2, () => sortedPair(signedLane + mark, signedLane + mark + 0.14, 0.022, white));
    }
    // High-visibility Yellow FIA front-tyre contact-patch guide line on driver-sightline side
    paint.strip(distance - 0.98, 0.18, 1, () => sortedPair(signedLane + 1.32, signedLane + 1.70, 0.023, fiaYellow));
  }

  return [
    { name: 'GP circuit asphalt', geometry: road.geometry(true), texture: 'aggregate', roughness: 0.96, polygonOffset: false },
    { name: 'Runoff and gravel', geometry: escape.geometry(true), texture: 'aggregate', roughness: 0.98, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2 },
    { name: 'Grass verge', geometry: grass.geometry(true), texture: 'aggregate', roughness: 1.0, polygonOffset: true, polygonOffsetFactor: 3, polygonOffsetUnits: 3 },
    { name: 'Edge lines and 22-car grid', geometry: paint.geometry(true), roughness: 0.82, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 },
    { name: 'Raised bevelled kerbs', geometry: kerbs.geometry(false), roughness: 0.72, polygonOffset: false },
    { name: 'Safety barriers', geometry: barriers.geometry(false), roughness: 0.84, polygonOffset: false },
  ];
}

function addGrandstand(items, stand) {
  const { progress, offset, length, rows, covered, rowTread = 0.95, rowRiser = 0.55, roofClearance = 5.5 } = stand;
  const at = trackFrame(progress);
  const outward = Math.sign(offset);
  const width = rows * rowTread;
  const rear = offset + outward * (width + 1.1);
  const top = rows * rowRiser;

  // Concrete base slab
  items.push(at(offset + outward * width / 2, 0.10, 0, [width + 3.2, 0.30, length + 4.0], '#8b8f89'));

  // Tiered concrete risers + blue/slate seat banks
  for (let row = 0; row < rows; row += 1) {
    const x = offset + outward * (row + 0.5) * rowTread;
    const y = (row + 1) * rowRiser;
    items.push(at(x, y / 2, 0, [rowTread, y, length], '#5e6568'));

    const bays = Math.ceil(length / 13);
    const bayLength = length / bays;
    for (let bay = 0; bay < bays; bay += 1) {
      const seatColor = (Math.floor(bay / 2) + row) % 3 === 0 ? '#3f5f82' : '#5f768c';
      items.push(at(
        x + outward * 0.16,
        y + 0.17,
        (bay + 0.5) * bayLength - length / 2,
        [0.52, 0.34, bayLength - 1.15],
        seatColor
      ));
    }
  }

  // Front safety railing + crisp rear/side guardrails
  const frontRailX = offset - outward * 0.25;
  items.push(at(frontRailX, rowRiser + 0.55, 0, [0.10, 0.95, length], '#cfd6da'));
  items.push(at(frontRailX, rowRiser + 1.05, 0, [0.14, 0.10, length + 0.4], '#d62432'));
  const sideRailX = offset + outward * (width / 2);
  for (const endSign of [-1, 1]) {
    items.push(at(sideRailX, top * 0.5 + 0.65, endSign * (length / 2 + 0.15), [width, top + 1.1, 0.24], '#4b5359'));
  }
  items.push(at(rear - outward * 0.4, top + 0.55, 0, [0.22, 1.15, length + 0.4], '#50585e'));

  // Optional canopy roof (5.5 m clearance above top row)
  if (covered) {
    const roofY = top + roofClearance;
    items.push(at(offset + outward * width / 2, roofY, 0, [width + 4.4, 0.42, length + 1.2], '#a7b0b2'));
    items.push(at(offset - outward * 2.1, roofY - 0.18, 0, [0.36, 0.46, length + 1.2], '#cf1c2c'));
    for (let z = -length / 2 + 2; z <= length / 2 - 1; z += 12.0) {
      items.push(at(rear, roofY / 2, z, [0.36, roofY, 0.36], '#4d5458'));
      items.push(at(offset + outward * width / 2, roofY - 0.34, z, [width + 4.4, 0.26, 0.28], '#5c666a'));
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

function createCircuitStructures() {
  const items = [];

  // Muted airfield service roads matching Silverstone infield
  addStraightLink(items, findPoint(0.027, -128), [348, 98], 13, '#626a56');
  addStraightLink(items, [-23, 740], [348, 98], 12, '#616953');
  addStraightLink(items, [317, -786], [190, -421], 10, '#626a56');

  // 1:1 grandstands (shared directly with SpectatorCrowd.jsx)
  for (const stand of SILVERSTONE_GRANDSTANDS) {
    addGrandstand(items, stand);
  }

  // Historic National Pit Building on the National Straight (Woodcote/Copse side)
  const national = trackFrame(0.491);
  items.push(national(-22.6, 2.45, 0, [13.7, 4.9, 150], '#8f938f'));
  items.push(national(-22.6, 5.1, 0, [15, 0.52, 153], '#a6a9a3'));
  for (let z = -68; z < 73; z += 7.2) {
    items.push(national(-15.6, 1.65, z, [0.22, 3.28, 5.87], '#4a5355'));
  }

  return items;
}

function Instances({ name, items, shape = 'box', detail = 'preview' }) {
  const meshRef = useRef(null);
  useLayoutEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const transform = new Object3D();
    const color = new Color();
    items.forEach((item, i) => {
      transform.position.set(...item.position);
      transform.rotation.y = item.yaw;
      transform.scale.set(...item.size);
      transform.updateMatrix();
      mesh.setMatrixAt(i, transform.matrix);
      mesh.setColorAt(i, color.set(item.color));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [items]);

  if (!items.length) return null;
  return (
    <instancedMesh ref={meshRef} name={name} args={[undefined, undefined, items.length]} receiveShadow>
      {shape === 'foliage'
        ? <icosahedronGeometry args={[1, detail === 'high' ? 1 : 0]} />
        : <boxGeometry args={[1, 1, 1]} />}
      <meshStandardMaterial roughness={0.94} />
    </instancedMesh>
  );
}

function BrakingBoards() {
  const textures = useMemo(() => ({
    150: makeMarkerTexture(150),
    100: makeMarkerTexture(100),
    50: makeMarkerTexture(50),
  }), []);

  useEffect(() => () => {
    Object.values(textures).forEach((tex) => tex?.dispose());
  }, [textures]);

  const boards = useMemo(() => {
    const list = [];
    for (const zone of BRAKING_ZONES) {
      const cornerDist = CORNERS[zone.cornerIndex].progress * TRACK_LENGTH;
      for (const dist of [150, 100, 50]) {
        const road = sampleTrack((cornerDist - dist) / TRACK_LENGTH);
        const latOffset = fromEdge(road, zone.side, 2.35);
        const x = road.x + road.forwardZ * latOffset;
        const z = road.z - road.forwardX * latOffset;
        list.push({
          key: `${zone.name}-${dist}`,
          x,
          z,
          heading: road.heading,
          dist,
        });
      }
    }
    return list;
  }, []);

  return (
    <group name="FIA braking distance marker boards">
      {boards.map((b) => (
        <group key={b.key} position={[b.x, 0, b.z]} rotation={[0, b.heading + Math.PI, 0]}>
          <mesh position={[-0.42, 0.52, 0]}>
            <cylinderGeometry args={[0.032, 0.032, 1.04, 6]} />
            <meshStandardMaterial color="#8b949e" roughness={0.5} metalness={0.5} />
          </mesh>
          <mesh position={[0.42, 0.52, 0]}>
            <cylinderGeometry args={[0.032, 0.032, 1.04, 6]} />
            <meshStandardMaterial color="#8b949e" roughness={0.5} metalness={0.5} />
          </mesh>
          <mesh position={[0, 1.28, 0]}>
            <boxGeometry args={[1.2, 0.8, 0.08]} />
            <meshStandardMaterial
              map={textures[b.dist] ?? undefined}
              color={textures[b.dist] ? '#ffffff' : '#181e24'}
              roughness={0.55}
            />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function OverheadBridges() {
  const textures = useMemo(() => (
    OVERHEAD_BRIDGES.map((b) => ({ id: b.id, tex: makeBridgeSignTexture(b.label) }))
  ), []);

  useEffect(() => () => {
    textures.forEach(({ tex }) => tex?.dispose());
  }, [textures]);

  const placed = useMemo(() => OVERHEAD_BRIDGES.map((b, idx) => {
    const road = sampleTrack(b.progress);
    return {
      ...b,
      x: road.x,
      z: road.z,
      heading: road.heading,
      tex: textures[idx].tex,
    };
  }), [textures]);

  return (
    <group name="Silverstone overhead track bridges">
      {placed.map((b) => (
        <group key={b.id} name={b.id} position={[b.x, 0, b.z]} rotation={[0, b.heading, 0]}>
          {/* Twin steel bridge piers outside the 18m span */}
          {[-9.5, 9.5].map((px) => (
            <group key={px} position={[px, 0, 0]}>
              <mesh position={[0, 3.3, 0]} receiveShadow>
                <boxGeometry args={[1.1, 6.6, 2.8]} />
                <meshStandardMaterial color="#2f3740" roughness={0.62} metalness={0.35} />
              </mesh>
              <mesh position={[0, 0.45, 0]}>
                <boxGeometry args={[1.5, 0.9, 3.2]} />
                <meshStandardMaterial color="#adb4b8" roughness={0.85} />
              </mesh>
            </group>
          ))}
          {/* Main enclosed deck beam (6.2 m clear height above asphalt) */}
          <mesh position={[0, 7.25, 0]} receiveShadow>
            <boxGeometry args={[19.8, 2.1, 3.2]} />
            <meshStandardMaterial color="#20262e" roughness={0.54} metalness={0.32} />
          </mesh>
          {/* Upper fascia trim strip */}
          <mesh position={[0, 8.38, 0]}>
            <boxGeometry args={[20.2, 0.22, 3.45]} />
            <meshStandardMaterial color="#cf1c2c" roughness={0.45} />
          </mesh>
          {/* Front and rear signage boards */}
          {[1.63, -1.63].map((sz) => (
            <mesh key={sz} position={[0, 7.28, sz]} rotation={[0, sz > 0 ? 0 : Math.PI, 0]}>
              <planeGeometry args={[17.2, 1.75]} />
              <meshStandardMaterial
                map={b.tex ?? undefined}
                color={b.tex ? '#ffffff' : '#14191f'}
                roughness={0.45}
              />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}

export const SilverstoneCircuitV2 = React.memo(function SilverstoneCircuitV2({ detail = 'preview' }) {
  const ground = useMemo(createGround, []);
  const aggregate = useMemo(makeAggregateTexture, []);
  const groundTexture = useMemo(() => {
    const texture = aggregate.clone();
    texture.repeat.set(400, 400);
    texture.needsUpdate = true;
    return texture;
  }, [aggregate]);

  const surfaces = useMemo(() => createCircuitSurfacesV2(detail), [detail]);
  const structures = useMemo(createCircuitStructures, []);
  const { foliage, trunks } = useMemo(() => createWoodland(detail), [detail]);

  useEffect(() => () => {
    ground.dispose();
    aggregate.dispose();
    groundTexture.dispose();
  }, [ground, aggregate, groundTexture]);

  useEffect(() => () => {
    surfaces.forEach(({ geometry }) => geometry.dispose());
  }, [surfaces]);

  return (
    <group name="Silverstone Grand Prix Circuit V2">
      <mesh name="Surrounding fields" geometry={ground} receiveShadow>
        <meshStandardMaterial
          map={groundTexture}
          vertexColors
          roughness={1}
          polygonOffset
          polygonOffsetFactor={4}
          polygonOffsetUnits={4}
        />
      </mesh>
      {surfaces.map(({ name, texture, geometry, roughness, polygonOffset, polygonOffsetFactor, polygonOffsetUnits }) => (
        <mesh key={name} name={name} geometry={geometry} receiveShadow>
          <meshStandardMaterial
            vertexColors
            map={texture ? aggregate : null}
            roughness={roughness}
            polygonOffset={Boolean(polygonOffset)}
            polygonOffsetFactor={polygonOffsetFactor ?? 0}
            polygonOffsetUnits={polygonOffsetUnits ?? 0}
          />
        </mesh>
      ))}
      <Instances name="Circuit grandstands and infield" items={structures} />
      <BrakingBoards />
      <OverheadBridges />
      <Instances name="Tree trunks" items={trunks} />
      <Instances name="Woodland" items={foliage} shape="foliage" detail={detail} />
    </group>
  );
});

export default SilverstoneCircuitV2;
