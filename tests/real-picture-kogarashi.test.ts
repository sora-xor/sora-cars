import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as THREE from 'three';
import { periodStreetTrack } from '../src/game/street/period-road';
import { streetSampleIndexAtPosition } from '../src/game/street/track';
import { getPicture, setPicture } from '../src/game/three/graphics';
import { decodeModel } from '../src/game/three/period-city/baked-model';
import type { CityFixture } from '../src/game/three/period-city/buildings';
import { CityMeshBuilder, WALL_LAMP_STRIDE } from '../src/game/three/period-city/geometry';
import { hallBoard, hallFlags, pachinkoEntrance } from '../src/game/three/period-city/hall-front';
import { Kogarashi } from '../src/game/three/period-city/kogarashi';
import { createPeriodCityLayout, type PeriodSide } from '../src/game/three/period-city/layout';
import { streetScene } from '../src/game/three/period-city/street-scenes';
import { publishedStreetBundle } from './helpers/published-street';

async function entrance() {
  const buf = await readFile(new URL('../public/assets/models/kogarashi/hall.glb', import.meta.url));
  return decodeModel(new Uint8Array(buf).buffer);
}

test('The sign, six playfields and interior are visible in front of the old glazing', async t => {
  const shape = await entrance();
  const paint = new THREE.MeshStandardMaterial(), front = new THREE.Mesh(shape, paint);
  t.after(() => { shape.dispose(); paint.dispose(); });
  const { position, _surface: print } = shape.attributes;
  shape.computeBoundingBox();
  const { min, max } = shape.boundingBox!;
  assert.ok(min.x >= -4.11 && max.x <= 4.11 && min.z >= -1.15 && max.z < .7);
  assert.ok(min.y >= -.001 && max.y < 3.59);
  assert.ok(shape.index && shape.index.count / 3 < 18000);
  const hit = (x: number, y: number, role: number) => {
    const ray = new THREE.Raycaster(new THREE.Vector3(x, y, -5), new THREE.Vector3(0, 0, 1));
    const first = ray.intersectObject(front)[0];
    assert.ok(first?.face);
    const { a, b, c } = first.face;
    const at = (i: number) => new THREE.Vector3().fromBufferAttribute(position, i);
    const ink = (i: number) => new THREE.Vector3().fromBufferAttribute(print, i);
    const sample = THREE.Triangle.getInterpolation(first.point, at(a), at(b), at(c),
      ink(a), ink(b), ink(c), new THREE.Vector3());
    assert.ok(sample && Math.abs(sample.z - role) < .01, 'obstructed at ' + [x,y,role,sample?.z]);
    return sample;
  };
  // Positive local X goes to the left when seen from outside.
  assert.ok(hit(3,3,1).x < hit(-3,3,1).x);
  assert.ok(hit(.4,1.7,2).y > hit(.4,1.2,2).y);
  assert.ok(hit(.4,1.483,3).y > .5);
  for (const side of [-1, 1]) for (const offset of [-.694, 0, .694])
    assert.ok(hit(side * 2.851 + offset, 1.61, 4).y > .5);
});

function tokyoLots() {
  const id = 'tokyo-1986', track = periodStreetTrack(publishedStreetBundle(id).track);
  const scene = streetScene(id, false, true)!;
  const poses = track.samples.map(s => ({ p: s.progressMm / 1000, x: -s.eastMm / 1000, z: s.northMm / 1000,
    y: s.elevationMm / 1000, width: s.halfWidthMm / 1000, heading: -s.headingMicroturn * 2 * Math.PI / 1e6 }));
  const districtAt = (p: number, side: PeriodSide) => {
    const d = scene.districts[track.samples[streetSampleIndexAtPosition(track, p * 1000)]!.sector]!;
    return scene.overrides?.find(o => o.side === side && o.from <= p && p < o.to)?.district ?? (side === 1 ? d.left : d.right);
  };
  return createPeriodCityLayout({ poses, circuit: true, length: track.lengthMm / 1000 },
    { ...scene, real: true, groundHeightAt: () => 0, districtAt }).lots;
}

test('Tokyo halls share the model and atlas and release both on route change', async t => {
  const old = getPicture();
  t.after(() => setPicture(old));
  setPicture('real');
  const lots = tokyoLots(), sites = lots.filter(pachinkoEntrance);
  assert.ok(sites.length >= 2);
  assert.equal(pachinkoEntrance({ ...sites[0]!, clearance: 2.2 }), false);
  assert.equal(pachinkoEntrance({ ...sites[0]!, width: 9.8 }), false);
  const bill = new THREE.Texture(), shape = await entrance();
  let shapes = 0, bills = 0;
  shape.addEventListener('dispose', () => ++shapes);
  bill.addEventListener('dispose', () => ++bills);
  const clock = { value: 12.8 };
  const front = new Kogarashi({ value: 1 }, clock, async () => shape, async () => bill);
  const group = new THREE.Group(), warm = new THREE.Group(), b = new CityMeshBuilder(250, 80), fixtures: CityFixture[] = [];
  assert.equal(front.prepare(warm), false);
  await front.ready;
  assert.equal(front.prepare(warm), true);
  assert.equal(warm.children.length, 1);
  assert.equal(warm.children[0]!.visible, false);
  setPicture('pixel');
  front.attach(b, group, lots, fixtures);
  assert.equal(group.children.length, 0);
  assert.equal(fixtures.length, 0);
  setPicture('real');
  front.attach(b, group, lots, fixtures);
  assert.equal(group.children.length, sites.length);
  assert.equal(b.wallLamps.length, sites.length * 2 * WALL_LAMP_STRIDE);
  assert.equal(fixtures.length, sites.length * 2);
  group.children.forEach((child, index) => {
    assert.ok(child instanceof THREE.InstancedMesh);
    assert.equal(child.geometry, shape);
    assert.equal(child.material.userData.warmTextures[0], bill);
    const site = sites[index]!, mat = new THREE.Matrix4();
    child.getMatrixAt(0, mat);
    const world = new THREE.Vector3().setFromMatrixPosition(mat).add(new THREE.Vector3(b.originX,0,b.originZ));
    assert.ok(world.distanceTo(new THREE.Vector3(site.x,site.base + site.rise + .1,site.z)) < .001);
    child.dispose();
  });
  front.dispose();
  assert.equal(warm.children.length, 0);
  assert.equal(shapes, 1);
  assert.equal(bills, 1);
});

test('Reopening flags leave both banks of machines clear and the upper print keeps its 2:1 proportions', () => {
  const lot = tokyoLots().find(pachinkoEntrance)!;
  assert.ok(lot);
  for (const width of [11, 11.64, 13.44, 13.46, 13.76, 15.27, 19]) {
    const flags = hallFlags(width);
    assert.ok(flags.length >= 2 && flags.length <= 4);
    for (const x of flags) {
      // A pole has a 16 cm foot and the cloth is 50 cm wide.
      assert.ok(Math.abs(x) + .16 < width / 2);
      assert.ok(x < 0 ? x + .16 < -4.1 : x - .5 > 4.1);
    }
    for (const storeys of [2, 3, 4]) {
      const b = new CityMeshBuilder(0, 0), top = 4.2 + 3.4 * (storeys - 1) + 2.2;
      const board = hallBoard(b, { ...lot, width }, 4.2, top, true);
      assert.ok(board.sill > 4.5 && board.top < top - .24);
      assert.ok(board.half + .24 < width / 2);
      assert.ok(Math.abs(2 * board.half / (board.top - board.sill) - 2) < .001);
    }
  }
});
