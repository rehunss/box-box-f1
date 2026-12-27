import { BufferGeometry, Color, Float32BufferAttribute } from 'three';
import { CORNERS, sampleTrack, TRACK_LENGTH } from './path.js';

function positionAt(road, offset, y) {
  return [road.x + road.forwardZ * offset, y, road.z - road.forwardX * offset];
}

class RoadMesh {
  positions = [];
  colors = [];
  uvs = [];
  indices = [];

  strip(start, length, step, crossSection) {
    const segments = Math.ceil(length / step);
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

  geometry() {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('color', new Float32BufferAttribute(this.colors, 3));
    geometry.setAttribute('uv', new Float32BufferAttribute(this.uvs, 2));
    geometry.setIndex(this.indices);
    geometry.computeVertexNormals();
    return geometry;
  }
}

const asphaltLight = new Color('#515860');
const asphalt = new Color('#41454b');
const asphaltCentre = new Color('#43484e');
const white = new Color('#e5e3d7');
const red = new Color('#bd2936');
const green = new Color('#557b67');
const black = new Color('#272a2d');
const apron = new Color('#72767a');
const gravel = new Color('#a79677');
const gravelDark = new Color('#908367');
const turf = new Color('#4a603c');
const turfLight = new Color('#596c42');
const metal = new Color('#868c8a');
const concrete = new Color('#abaea8');

// Approximate selected corner treatments, indexed by numbered turn.
const runoffZones = [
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

const kerbZones = [
  [1,-1,30,61], [1,1,-64,100], [2,1,39,37], [3,-1,27,47], [4,1,35,46],
  [5,1,34,37], [5,-1,-36,75], [6,1,35,37], [7,-1,42,52], [8,-1,27,39],
  [9,-1,42,56], [9,1,-32,104], [10,1,20,25], [11,-1,26,45], [12,1,22,30],
  [13,-1,29,45], [14,1,22,48], [15,-1,46,73], [15,1,-34,115],
  [16,1,22,27], [17,-1,15,45], [18,-1,43,42],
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

export function createCircuitSurfaces(detail) {
  const road = new RoadMesh();
  const escape = new RoadMesh();
  const grass = new RoadMesh();
  const paint = new RoadMesh();
  const barriers = new RoadMesh();
  const step = detail === 'high' ? 3 : 5;

  road.strip(0, TRACK_LENGTH, step, (sample) => [
    [-sample.widthRight, 0, asphaltLight], [-sample.widthRight * 0.60, 0, asphalt],
    [0, 0, asphaltCentre], [sample.widthLeft * 0.60, 0, asphalt], [sample.widthLeft, 0, asphaltLight],
  ]);

  for (const side of [-1, 1]) {
    grass.strip(0, TRACK_LENGTH, 8, (sample) => sortedPair(edge(sample, side), fromEdge(sample, side, 23), -0.059, turf, turfLight));
    if (side === 1) {
      paint.strip(0, TRACK_LENGTH, step, (sample) => sortedPair(fromEdge(sample, side, -0.37), fromEdge(sample, side, -0.16), 0.012, white));
    } else {
      // Break the right-hand track-limit line cleanly at Silverstone pit exit (0.092..0.110) and pit entry (0.914..0.927)
      const pitExitEnd = 0.110 * TRACK_LENGTH;
      const pitEntryStart = 0.914 * TRACK_LENGTH;
      const pitEntryEnd = 0.927 * TRACK_LENGTH;
      const pitExitStart = 0.092 * TRACK_LENGTH;
      paint.strip(pitExitEnd, pitEntryStart - pitExitEnd, step, (sample) =>
        sortedPair(fromEdge(sample, side, -0.37), fromEdge(sample, side, -0.16), 0.012, white));
      paint.strip(pitEntryEnd, TRACK_LENGTH - pitEntryEnd + pitExitStart, step, (sample) =>
        sortedPair(fromEdge(sample, side, -0.37), fromEdge(sample, side, -0.16), 0.012, white));
    }

    const railOffset = (sample, distance) => {
      let clearance = 17;
      for (const zone of runoffZones) {
        if (side !== zone.side) continue;
        const relative = distance - zone.distance;
        const spread = relative < 0 ? zone.before : zone.after;
        const fade = Math.cos(Math.min(1, Math.abs(relative) / spread) * Math.PI / 2) ** 1.2;
        clearance = Math.max(clearance, 8 + zone.width * fade);
      }
      const lap = distance / TRACK_LENGTH;
      // Leave room for pit entry, pit garages and merge on the inside.
      if (side === -1) {
        const distanceFromStart = Math.min(lap, 1 - lap);
        const pitClearance = Math.min(1, Math.max(0, (0.091 - distanceFromStart) / 0.014));
        clearance = Math.max(clearance, 17 + 52 * pitClearance);
      }
      return fromEdge(sample, side, clearance);
    };
    if (side === 1) {
      barriers.strip(0, TRACK_LENGTH, 7, (sample, distance) => {
        const offset = railOffset(sample, distance);
        return [[offset - 0.26, -0.05, concrete], [offset - 0.19, 0.87, metal], [offset + 0.19, 0.87, metal], [offset + 0.26, -0.05, concrete]];
      });
    } else {
      // Break the right-hand (inside) safety barrier cleanly across the pit complex (0.910..0.110)
      barriers.strip(0.110 * TRACK_LENGTH, (0.910 - 0.110) * TRACK_LENGTH, 7, (sample, distance) => {
        const offset = railOffset(sample, distance);
        return [[offset - 0.26, -0.05, concrete], [offset - 0.19, 0.87, metal], [offset + 0.19, 0.87, metal], [offset + 0.26, -0.05, concrete]];
      });
    }
  }

  for (const zone of runoffZones) {
    escape.strip(zone.distance - zone.before, zone.before + zone.after, 5, (sample, distance) => {
      const relative = distance - zone.distance;
      const spread = relative < 0 ? zone.before : zone.after;
      const taper = Math.cos(Math.min(1, Math.abs(relative) / spread) * Math.PI / 2) ** 1.6;
      const outside = fromEdge(sample, zone.side, 0.15 + taper * zone.width);
      return sortedPair(fromEdge(sample, zone.side, -0.06), outside, -0.025,
        zone.gravel ? gravelDark : asphaltLight, zone.gravel ? gravel : apron);
    });
  }

  for (const [turn, side, before, after] of kerbZones) {
    const start = CORNERS[turn - 1].progress * TRACK_LENGTH - before;
    const length = before + after;
    escape.strip(start, length, 5, (sample) => sortedPair(fromEdge(sample, side, 0.3), fromEdge(sample, side, 2.6), -0.011, green));
    const blocks = Math.ceil(length / 2.4);
    for (let i = 0; i < blocks; i += 1) {
      paint.strip(start + length * i / blocks, length / blocks, 4, (sample) => sortedPair(
        fromEdge(sample, side, 0.04), fromEdge(sample, side, 1.00), 0.032, i % 2 ? red : white,
      ));
    }
  }

  // The start/control marking is an approximate visual placement at progress 0.
  const checkerColumns = 20;
  for (let row = 0; row < 2; row += 1) {
    for (let column = 0; column < checkerColumns; column += 1) {
      paint.strip((row - 1) * 0.58, 0.58, 1, (sample) => {
        const span = sample.widthLeft + sample.widthRight - 0.82;
        const a = -sample.widthRight + 0.41 + span * column / checkerColumns;
        return sortedPair(a, a + span / checkerColumns, 0.025, (column + row) % 2 ? white : black);
      });
    }
  }
  for (let i = 0; i < 20; i += 1) {
    const signedLane = i % 2 ? -3.2 : 3.2;
    const distance = 99 - i * 7.5;
    paint.strip(distance, 0.18, 1, () => sortedPair(signedLane - 1.3, signedLane + 1.3, 0.02, white));
    for (const mark of [-1.3, 1.16]) {
      paint.strip(distance - 0.88, 1.06, 2, () => sortedPair(signedLane + mark, signedLane + mark + 0.14, 0.02, white));
    }
  }

  return [
    { name: 'GP circuit asphalt', geometry: road.geometry(), texture: 'aggregate' },
    { name: 'Runoff and gravel', geometry: escape.geometry(), texture: 'aggregate' },
    { name: 'Grass verge', geometry: grass.geometry(), texture: 'aggregate' },
    { name: 'Edge lines, kerbs and grid', geometry: paint.geometry() },
    { name: 'Safety barriers', geometry: barriers.geometry() },
  ];
}
