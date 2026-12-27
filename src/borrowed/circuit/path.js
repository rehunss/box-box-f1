import { CatmullRomCurve3, Vector3 } from 'three';
import { SILVERSTONE_SAMPLES } from './silverstone-data.js';

const samples = SILVERSTONE_SAMPLES;
const eastings = samples.map(([x]) => x);
const southings = samples.map(([, north]) => -north);
const originX = (Math.min(...eastings) + Math.max(...eastings)) / 2;
const originZ = (Math.min(...southings) + Math.max(...southings)) / 2;

const positions = samples.map(([x, north]) => new Vector3(x - originX, 0, -north - originZ));

// The source is already in driving order. Keep its scale and smooth the 5 m samples.
export const trackCurve = new CatmullRomCurve3(positions, true, 'centripetal');
trackCurve.arcLengthDivisions = 12_000;
export const TRACK_LENGTH = trackCurve.getLength();
export const TRACK_BOUNDS = Object.freeze({
  minX: Math.min(...eastings) - originX,
  maxX: Math.max(...eastings) - originX,
  minZ: Math.min(...southings) - originZ,
  maxZ: Math.max(...southings) - originZ,
});

const wrapProgress = (progress) => ((progress % 1) + 1) % 1;
const cornerAnchors = [
  ['Abbey', 82], ['Farm Curve', 125], ['Village', 180], ['The Loop', 210],
  ['Aintree', 251], ['Brooklands', 399], ['Luffield', 438], ['Woodcote', 509],
  ['Copse', 620], ['Maggotts', 722], ['Maggotts', 743], ['Becketts', 776],
  ['Becketts', 800], ['Chapel', 837], ['Stowe', 1015], ['Vale', 1103],
  ['Club', 1121], ['Club', 1156],
];

const arcLengths = trackCurve.getLengths();
export const CORNERS = Object.freeze(cornerAnchors.map(([name, row], index) => Object.freeze({
  name,
  number: index + 1,
  progress: arcLengths[Math.round(row / samples.length * trackCurve.arcLengthDivisions)] / TRACK_LENGTH,
})));

const position = new Vector3();
const tangent = new Vector3();
const tangentBefore = new Vector3();
const tangentAfter = new Vector3();
const curvatureSampleDistance = 2.5;

/** Samples progress in laps and returns metres, radians and signed radians per metre. */
export function sampleTrack(progress) {
  const distanceFraction = wrapProgress(Number.isFinite(progress) ? progress : 0);
  const t = trackCurve.getUtoTmapping(distanceFraction);
  trackCurve.getPoint(t, position);
  const deltaT = 0.00004;
  trackCurve.getPoint(wrapProgress(t - deltaT), tangentBefore);
  trackCurve.getPoint(wrapProgress(t + deltaT), tangentAfter);
  tangent.subVectors(tangentAfter, tangentBefore).normalize();

  const curvatureDelta = curvatureSampleDistance / TRACK_LENGTH;
  trackCurve.getTangentAt(wrapProgress(distanceFraction - curvatureDelta), tangentBefore);
  trackCurve.getTangentAt(wrapProgress(distanceFraction + curvatureDelta), tangentAfter);
  const curvature = Math.atan2(
    tangentBefore.z * tangentAfter.x - tangentBefore.x * tangentAfter.z,
    tangentBefore.dot(tangentAfter),
  ) / (2 * curvatureSampleDistance);

  const row = t * samples.length;
  const first = samples[Math.floor(row) % samples.length];
  const second = samples[(Math.floor(row) + 1) % samples.length];
  const blend = row - Math.floor(row);
  return {
    x: position.x,
    y: position.y,
    z: position.z,
    forwardX: tangent.x,
    forwardZ: tangent.z,
    heading: Math.atan2(tangent.x, tangent.z),
    curvature,
    widthLeft: first[3] + blend * (second[3] - first[3]),
    widthRight: first[2] + blend * (second[2] - first[2]),
  };
}
