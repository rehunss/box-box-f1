import {
  BufferAttribute, BufferGeometry, CylinderGeometry, ExtrudeGeometry, Mesh,
  Quaternion, Shape, Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Interpolate the measured design sections without overshooting the extremes.
// Each row has an axis coordinate followed by the section's shape parameters.
function smoothSections(sections, subdivisions = 3) {
  function slope(index, field) {
    const current = sections[index];
    const before = sections[index - 1];
    const after = sections[index + 1];
    if (!before) return (after[field] - current[field]) / (after[0] - current[0]);
    if (!after) return (current[field] - before[field]) / (current[0] - before[0]);
    const a = (current[field] - before[field]) / (current[0] - before[0]);
    const b = (after[field] - current[field]) / (after[0] - current[0]);
    return a * b > 0 ? 2 * a * b / (a + b) : 0;
  }

  const samples = [];
  for (let i = 0; i < sections.length - 1; i++) {
    const start = sections[i];
    const end = sections[i + 1];
    const distance = end[0] - start[0];
    for (let j = 0; j < subdivisions; j++) {
      const t = j / subdivisions;
      const t2 = t * t;
      const t3 = t2 * t;
      samples.push(start.map((value, field) => field === 0
        ? value + distance * t
        : (2 * t3 - 3 * t2 + 1) * value
          + (t3 - 2 * t2 + t) * distance * slope(i, field)
          + (-2 * t3 + 3 * t2) * end[field]
          + (t3 - t2) * distance * slope(i + 1, field)));
    }
  }
  samples.push(sections.at(-1));
  return samples;
}

function closedLoft(sections, segments, vertexAt, reverse = false) {
  const vertices = [];
  const indices = [];
  const addFace = (a, b, c) => indices.push(a, reverse ? c : b, reverse ? b : c);

  for (const section of sections) {
    for (let i = 0; i < segments; i++) vertices.push(...vertexAt(section, i / segments * 2 * Math.PI));
  }
  for (let row = 0; row < sections.length - 1; row++) {
    for (let i = 0; i < segments; i++) {
      const a = row * segments + i;
      const b = row * segments + (i + 1) % segments;
      addFace(a, b, a + segments);
      addFace(b, b + segments, a + segments);
    }
  }
  const last = (sections.length - 1) * segments;
  for (let i = 1; i < segments - 1; i++) {
    addFace(0, i + 1, i);
    addFace(last, last + i, last + i + 1);
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(vertices), 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function closedLoftUV(sections, segments, vertexAt, uvRegion = [0, 1, 0, 1], reverse = false, zRange = null) {
  const [u0, u1, v0, v1] = uvRegion;
  const vertices = [];
  const uvs = [];
  const indices = [];
  const addFace = (a, b, c) => indices.push(a, reverse ? c : b, reverse ? b : c);
  const cols = segments + 1;
  const rowCount = sections.length;
  const zMin = zRange ? zRange[0] : sections[0][0];
  const zMax = zRange ? zRange[1] : sections[rowCount - 1][0];
  const zSpan = Math.max(1e-5, zMax - zMin);

  for (let row = 0; row < rowCount; row++) {
    const section = sections[row];
    const tu = zRange
      ? Math.max(0, Math.min(1, (section[0] - zMin) / zSpan))
      : (rowCount > 1 ? row / (rowCount - 1) : 0);
    const u = u0 + (u1 - u0) * tu;
    for (let i = 0; i <= segments; i++) {
      const tv = i / segments;
      vertices.push(...vertexAt(section, tv * 2 * Math.PI));
      uvs.push(u, v0 + (v1 - v0) * tv);
    }
  }
  for (let row = 0; row < rowCount - 1; row++) {
    for (let i = 0; i < segments; i++) {
      const a = row * cols + i;
      const b = a + 1;
      addFace(a, b, a + cols);
      addFace(b, b + cols, a + cols);
    }
  }
  const last = (rowCount - 1) * cols;
  for (let i = 1; i < segments - 1; i++) {
    addFace(0, i + 1, i);
    addFace(last, last + i, last + i + 1);
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(vertices), 3));
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array(uvs), 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

const signedPower = (n, power) => Math.sign(n) * Math.pow(Math.abs(n), power);

function shellVertex([z, x, halfWidth, yMin, yMax], angle, power, offset = 0) {
  return [
    x + (halfWidth + offset) * signedPower(Math.cos(angle), power),
    (yMin + yMax) / 2 + ((yMax - yMin) / 2 + offset) * signedPower(Math.sin(angle), power),
    z,
  ];
}

// Sections are ordered by increasing Z and use [z, centerX, halfWidth, yMin, yMax].
export function shell(sections, power = 0.72, segments = 24) {
  return closedLoft(smoothSections(sections), segments, (section, angle) => shellVertex(section, angle, power));
}

export function shellUV(sections, power = 0.72, segments = 24, uvRegion = [0, 1, 0, 1], zRange = null) {
  return closedLoftUV(smoothSections(sections), segments, (section, angle) => shellVertex(section, angle, power), uvRegion, false, zRange);
}

// A painted detail follows the same sections as its panel with a small surface offset.
export function shellStripe(sections, power, from, to, angle, halfAngle) {
  const positions = [];
  const indices = [];
  const rows = smoothSections(sections).filter(([z]) => z >= from && z <= to);
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const fade = 0.12 + 0.88 * Math.min(1, i / 2, (rows.length - i - 1) / 2);
    positions.push(...shellVertex(row, angle - halfAngle * fade, power, 0.0045));
    positions.push(...shellVertex(row, angle + halfAngle * fade, power, 0.0045));
    const a = i * 2;
    if (i < rows.length - 1) indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

// Cross-sections of an airfoil are [x, yLE, zLE, chord, rearRise, thickness].
export function foil(sections) {
  return closedLoft(smoothSections(sections), 14, ([x, y, z, chord, rise, thickness], angle) => {
    const u = (1 - Math.cos(angle)) / 2;
    return [x, y + u * rise + 0.04 * chord * Math.sin(Math.PI * u) + thickness / 2 * Math.sin(angle), z - u * chord];
  }, true);
}

export function foilUV(sections, uvRegion = [0, 1, 0, 1]) {
  return closedLoftUV(smoothSections(sections), 14, ([x, y, z, chord, rise, thickness], angle) => {
    const u = (1 - Math.cos(angle)) / 2;
    return [x, y + u * rise + 0.04 * chord * Math.sin(Math.PI * u) + thickness / 2 * Math.sin(angle), z - u * chord];
  }, uvRegion, true);
}

// Rounded endplate in the Y/Z plane defined by quadratic transitions around a polygon.
export function endplate(outline, thickness, x) {
  const shape = new Shape();
  for (let i = 0; i < outline.length; i++) {
    const current = outline[i];
    const previous = outline[(i + outline.length - 1) % outline.length];
    const next = outline[(i + 1) % outline.length];
    const approach = current.map((value, j) => value + (previous[j] - value) * 0.18);
    const depart = current.map((value, j) => value + (next[j] - value) * 0.18);
    if (i === 0) shape.moveTo(-approach[0], approach[1]);
    else shape.lineTo(-approach[0], approach[1]);
    shape.quadraticCurveTo(-current[0], current[1], -depart[0], depart[1]);
  }
  shape.closePath();
  return new ExtrudeGeometry(shape, {
    depth: thickness, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.002,
    bevelSegments: 1, curveSegments: 4,
  }).rotateY(Math.PI / 2).translate(x - thickness / 2, 0, 0);
}

const cylinderAxis = new Vector3(0, 1, 0);

export function rod(from, to, radius, segments = 8) {
  const start = new Vector3(...from);
  const end = new Vector3(...to);
  const direction = end.clone().sub(start);
  const rotation = new Quaternion().setFromUnitVectors(cylinderAxis, direction.clone().normalize());
  const midpoint = start.lerp(end, 0.5);
  return new CylinderGeometry(radius, radius, direction.length(), segments)
    .applyQuaternion(rotation).translate(midpoint.x, midpoint.y, midpoint.z);
}

// Batching preserves animation groups and materials while keeping draw calls low.
export function batch(parent, material, geometries, name, castShadow = true) {
  const compatible = geometries.map(geometry => {
    const buffer = geometry.index ? geometry.toNonIndexed() : geometry;
    for (const attribute of Object.keys(buffer.attributes)) {
      if (attribute !== 'position' && attribute !== 'normal') buffer.deleteAttribute(attribute);
    }
    return buffer;
  });
  const mesh = new Mesh(mergeGeometries(compatible), material);
  mesh.name = name;
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

// Planar Y/Z UV remap for extruded endplates/fins; flips U on +X faces so text reads left-to-right on BOTH sides!
export function remapBoxUV(geometry, uvRegion = [0, 1, 0, 1]) {
  const [u0, u1, v0, v1] = uvRegion;
  const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  g.computeBoundingBox();
  g.computeVertexNormals();
  const bb = g.boundingBox;
  const dz = Math.max(1e-5, bb.max.z - bb.min.z);
  const dy = Math.max(1e-5, bb.max.y - bb.min.y);
  const pos = g.attributes.position;
  const norm = g.attributes.normal;
  const uvs = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const rawTu = (pos.getZ(i) - bb.min.z) / dz;
    const tu = norm && norm.getX(i) > 0.25 ? 1 - rawTu : rawTu;
    const tv = (pos.getY(i) - bb.min.y) / dy;
    uvs[i * 2] = u0 + (u1 - u0) * tu;
    uvs[i * 2 + 1] = v0 + (v1 - v0) * tv;
  }
  g.setAttribute('uv', new BufferAttribute(uvs, 2));
  return g;
}

export function batchUV(parent, material, geometries, name, castShadow = true) {
  const compatible = geometries.map(geometry => {
    const buffer = geometry.index ? geometry.toNonIndexed() : geometry;
    if (!buffer.attributes.uv) {
      const count = buffer.attributes.position.count;
      buffer.setAttribute('uv', new BufferAttribute(new Float32Array(count * 2), 2));
    }
    for (const attribute of Object.keys(buffer.attributes)) {
      if (attribute !== 'position' && attribute !== 'normal' && attribute !== 'uv') {
        buffer.deleteAttribute(attribute);
      }
    }
    return buffer;
  });
  const mesh = new Mesh(mergeGeometries(compatible), material);
  mesh.name = name;
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}
