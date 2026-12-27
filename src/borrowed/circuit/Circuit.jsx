import React, { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import {
  Color, DataTexture, DoubleSide, LinearFilter, LinearMipmapLinearFilter,
  Object3D, RepeatWrapping, RGBAFormat, UnsignedByteType,
} from 'three';
import { createBuildings, createGround, createPitLaneMesh, createRandom, createWoodland } from './environment.js';
import { createCircuitSurfaces } from './surfaces.js';

function makeAggregateTexture() {
  const size = 128;
  const bytes = new Uint8Array(size * size * 4);
  const random = createRandom(944);
  for (let i = 0; i < bytes.length; i += 4) {
    const tone = 227 + random() * 25 + (random() < 0.07 ? -20 : 0);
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

function Instances({ name, items, shape = 'box', detail = 'preview' }) {
  const meshRef = useRef(null);
  useLayoutEffect(() => {
    const mesh = meshRef.current;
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
    mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [items]);
  return (
    <instancedMesh ref={meshRef} name={name} args={[undefined, undefined, items.length]} receiveShadow>
      {shape === 'foliage'
        ? <icosahedronGeometry args={[1, detail === 'high' ? 1 : 0]} />
        : <boxGeometry args={[1, 1, 1]} />}
      <meshStandardMaterial roughness={0.95} />
    </instancedMesh>
  );
}

export function Circuit({ detail = 'preview', pitSurface = true, startGantry = true }) {
  const ground = useMemo(createGround, []);
  const aggregate = useMemo(makeAggregateTexture, []);
  const groundTexture = useMemo(() => {
    const texture = aggregate.clone();
    texture.repeat.set(400, 400);
    texture.needsUpdate = true;
    return texture;
  }, [aggregate]);
  const surfaces = useMemo(() => createCircuitSurfaces(detail), [detail]);
  const pitLaneMesh = useMemo(() => (pitSurface ? createPitLaneMesh() : null), [pitSurface]);
  const { buildings, roof } = useMemo(() => createBuildings(detail, { pitSurface, startGantry }), [detail, pitSurface, startGantry]);
  const { foliage, trunks } = useMemo(() => createWoodland(detail), [detail]);

  useEffect(() => () => {
    ground.dispose();
    aggregate.dispose();
    groundTexture.dispose();
  }, [ground, aggregate, groundTexture]);
  useEffect(() => () => {
    surfaces.forEach(({ geometry }) => geometry.dispose());
    if (pitLaneMesh) pitLaneMesh.dispose();
    roof.dispose();
  }, [surfaces, pitLaneMesh, roof]);

  return (
    <group name="Silverstone Grand Prix Circuit">
      <mesh name="Surrounding fields" geometry={ground} receiveShadow>
        <meshStandardMaterial map={groundTexture} vertexColors roughness={1} />
      </mesh>
      {surfaces.map(({ name, texture, geometry }) => (
        <mesh key={name} name={name} geometry={geometry} receiveShadow>
          <meshStandardMaterial vertexColors map={texture ? aggregate : null} roughness={0.98} />
        </mesh>
      ))}
      {pitLaneMesh && (
        <mesh name="Silverstone Wing pit lane and apron" geometry={pitLaneMesh} receiveShadow>
          <meshStandardMaterial vertexColors map={aggregate} side={DoubleSide} roughness={0.82} />
        </mesh>
      )}
      <Instances name="Circuit buildings and infield" items={buildings} />
      <mesh name="Silverstone Wing angular roof" geometry={roof} receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.66} side={DoubleSide} />
      </mesh>
      <Instances name="Tree trunks" items={trunks} />
      <Instances name="Woodland" items={foliage} shape="foliage" detail={detail} />
    </group>
  );
}

export default Circuit;
