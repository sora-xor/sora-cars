import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { CAR_DEFAULTS, createCars } from '../src/game/three/pixel-art/cars';
import { pixelArtGrid } from '../src/game/three/pixel-art/grid';
import { createLinework, LINEWORK_DEFAULTS } from '../src/game/three/pixel-art/linework';
import { PIXEL_PALETTE } from '../src/game/three/pixel-art/palette';
import { createQuantizeStage, createSharedUniforms, type PixelArtFrame } from '../src/game/three/pixel-art/stages';
import { createMovers } from '../src/game/three/pixel-art/surfaces';

test('direct masks retain feature boxes and plate history while deferring linework until the first painted frame', t => {
  const scene = new THREE.Scene(), car = new THREE.Group(), movers = createMovers(true);
  const geometry = new THREE.BoxGeometry(.3, .14, .05).translate(0, .6, 1.975);
  const materials = ['LicensePlate', 'TailightFrame', 'Windows'].map(name => new THREE.MeshStandardMaterial({ name }));
  for (const material of materials) car.add(new THREE.Mesh(geometry, material));
  scene.add(car);
  car.position.set(.03, 0, -12);
  scene.updateMatrixWorld();
  movers.set([car]); movers.update();
  let walks = 0, projections = 0;
  const traverse = car.traverse.bind(car);
  car.traverse = callback => { walks++; traverse(callback); };

  const shared = createSharedUniforms(), band = createQuantizeStage(shared), exposure = { value: 1 };
  shared.artSize.value.set(400, 400);
  const lines = createLinework(shared, PIXEL_PALETTE, exposure, { value: 1 });
  const cars = createCars(shared, PIXEL_PALETTE, {
    directDepth: true, movers, exposure, key: lines.carHandoff, band: band.uniforms,
    lampHeads: { positions: [], radiance: [], level: new Float32Array(), get count() { projections++; return 0; } },
  });
  t.after(() => {
    for (const stage of [band.stage, ...lines.stages, ...Object.values(cars.stages)]) stage.dispose();
    geometry.dispose(); for (const material of materials) material.dispose();
  });
  cars.configure({ ...CAR_DEFAULTS, emitterThreshold: LINEWORK_DEFAULTS.emitterThreshold });
  const uniforms = new Map<string, THREE.RawShaderMaterial['uniforms']>();
  const frame: PixelArtFrame = {
    renderer: {} as THREE.WebGLRenderer, scene, camera: new THREE.PerspectiveCamera(90, 1), time: 0,
    uniforms: shared, grid: pixelArtGrid(400, 400), targets: {} as PixelArtFrame['targets'],
    draw(material) { uniforms.set(material.name, material.uniforms); },
    beginImageWrite() { throw Error('unused'); }, endImageWrite() {},
  };

  for (const single of [false, true]) cars.renderLinearMask(frame, single);
  assert.deepEqual([walks, projections], [1, 0], 'one box walk, no detailed geometry fit or street lamp projection');
  const mask = uniforms.get('SORA pixel-art car mask')!;
  for (const box of ['carPlateMin', 'carTailMin', 'carCabinMin']) assert.equal(mask[box]!.value[0].w, 1);

  // The left edge moves from 196.1 to 196.6 cells. A fresh measurement
  // rounds it to 197, but plate tracking holds 196 until it crosses 196.75.
  car.position.x = .055;
  scene.updateMatrixWorld(); movers.update();
  cars.stages.mask.render(frame); cars.stages.lines.render(frame);
  assert.deepEqual([walks, projections], [2, 1]);
  assert.equal(uniforms.get('SORA pixel-art car lines')!.carPlateRect!.value[0].x, 196);
  cars.renderLinearMask(frame, false);
  cars.stages.mask.render(frame);
  assert.deepEqual([walks, projections], [2, 2], 'the painted path reuses the fit and projects only on painted frames');
});
