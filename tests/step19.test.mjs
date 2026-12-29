import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BoxGeometry, Group, Mesh, MeshStandardMaterial, PerspectiveCamera, Texture } from 'three';
import { disposeObject3D } from '../src/game/scene/disposeUtils.js';
import {
  addCameraTrauma,
  createCameraRigState,
  updateArcadeCamera,
} from '../src/game/scene/CameraRig.js';
import { createSoundEngine } from '../src/game/audio/soundEngine.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

test('Step 19 — disposeObject3D disposes geometries, materials & textures while honoring skipSet', () => {
  const root = new Group();
  const disposed = [];

  const geo1 = new BoxGeometry(1, 1, 1);
  geo1.dispose = () => disposed.push('geo1');
  const tex1 = new Texture();
  tex1.dispose = () => disposed.push('tex1');
  const mat1 = new MeshStandardMaterial({ map: tex1 });
  mat1.dispose = () => disposed.push('mat1');

  const sharedGeo = new BoxGeometry(1, 1, 1);
  sharedGeo.dispose = () => disposed.push('sharedGeo');
  const sharedMat = new MeshStandardMaterial();
  sharedMat.dispose = () => disposed.push('sharedMat');

  root.add(new Mesh(geo1, mat1));
  root.add(new Mesh(sharedGeo, sharedMat));

  disposeObject3D(root, new Set([sharedGeo, sharedMat]));

  assert.deepEqual(disposed.sort(), ['geo1', 'mat1', 'tex1']);
});

test('Step 19 — CameraRig quadratic impact trauma & slipstream FOV warp', () => {
  const cam = new PerspectiveCamera(48, 16 / 9, 0.1, 1000);
  const rig = createCameraRigState();

  const carState = {
    x: 0,
    y: 0,
    z: 0,
    heading: 0,
    speed: 85,
    steerAngle: 0,
    slipAngle: 0,
    surface: 'asphalt',
    wallScraping: false,
    ersMode: 'idle',
    activeAero: 0,
    slipstream: 0,
    damage: { lastImpactEvent: { seq: 0, severity: 0 } },
  };

  updateArcadeCamera(cam, 'chase', carState, 0.016, rig, 48);
  const baseFov = cam.fov;

  // Slipstream increases target FOV smoothly
  carState.slipstream = 1.0;
  for (let i = 0; i < 30; i += 1) {
    updateArcadeCamera(cam, 'chase', carState, 0.03, rig, 48);
  }
  assert.ok(cam.fov > baseFov + 1.2, `expected slipstream FOV boost (${cam.fov} > ${baseFov})`);

  // Impact event injects trauma that decays cleanly
  carState.damage.lastImpactEvent = { seq: 1, severity: 0.9 };
  updateArcadeCamera(cam, 'chase', carState, 0.016, rig, 48);
  assert.ok(rig.trauma > 0.5, `expected trauma > 0.5 after heavy impact, got ${rig.trauma}`);

  for (let i = 0; i < 40; i += 1) {
    updateArcadeCamera(cam, 'chase', carState, 0.03, rig, 48);
  }
  assert.equal(rig.trauma, 0, 'trauma should decay back to 0');

  addCameraTrauma(rig, 2.5);
  assert.equal(rig.trauma, 1, 'addCameraTrauma must clamp at 1');
});

test('Step 19 — soundEngine exposes Node-safe playGearShift & DrivingFx has instanced skid marks', () => {
  const sfx = createSoundEngine();
  assert.equal(typeof sfx.playGearShift, 'function');
  sfx.playGearShift('up');
  sfx.playGearShift('down');
  sfx.updateTelemetry({ rpm: 0.9, speedKmh: 280, gear: 7, throttle: 1 });
  sfx.dispose();

  const fxSrc = fs.readFileSync(path.join(ROOT, 'src/game/scene/DrivingFx.jsx'), 'utf8');
  assert.ok(fxSrc.includes('SKID_POOL_SIZE'), 'DrivingFx must define SKID_POOL_SIZE');
  assert.ok(fxSrc.includes('skidMeshRef'), 'DrivingFx must render instanced skidMeshRef');
});
