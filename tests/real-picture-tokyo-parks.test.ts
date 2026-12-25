import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3 } from 'three';
import { publishedStreetBundle } from './helpers/published-street';
import { periodStreetTrack } from '../src/game/street/period-road';
import { getPicture, setPicture, type Picture } from '../src/game/three/graphics';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { FLORA_KIND, FLORA_STRIDE } from '../src/game/three/period-city/flora';
import { fountainSpray, HIBIYA, hibiyaEntrance } from '../src/game/three/period-city/hibiya';
import { createPeriodCityLayout, poseAt, TOKYO_1986_LANDMARKS, TOKYO_1986_STREET, type PeriodOpenRun } from '../src/game/three/period-city/layout';
import { buildOpenGround } from '../src/game/three/period-city/open-ground';
import { roadPlantingClear } from '../src/game/three/period-city/planting';

const { track } = publishedStreetBundle('tokyo-1986');
const approaches: PeriodOpenRun[] = [
  { district: 'shrine', side: -1, start: 336, end: 728 },
  { district: 'park', side: 1, start: 336, end: 728 },
  { district: 'park', side: 1, start: 2440, end: 2960 },
  { district: 'park', side: -1, start: 3992, end: 4336 },
];

function tokyo(road = periodStreetTrack(track)) {
  const course = {
    circuit: true, length: road.lengthMm / 1000,
    poses: road.samples.map(s => ({ p: s.progressMm! / 1000, x: -s.eastMm! / 1000, z: s.northMm! / 1000,
      y: s.elevationMm! / 1000, heading: -s.headingMicroturn! * Math.PI * 2 / 1e6, width: s.halfWidthMm! / 1000 })),
  };
  return createPeriodCityLayout(course, {
    real: true, open: approaches, districtAt: () => 'forest', groundHeightAt: () => null,
    landmarks: TOKYO_1986_LANDMARKS, street: TOKYO_1986_STREET,
  });
}

const layout = tokyo();
function build(run: PeriodOpenRun, from: number, to: number, picture: Picture = 'real', summer = false, city = layout) {
  const old = getPicture(), b = new CityMeshBuilder(0, 0);
  try {
    setPicture(picture);
    // Test each frontage separately so that the landmark meshes don't affect the comparison.
    buildOpenGround(b, { ...city, open: [run], landmarks: [], course: { ...city.course, storySummer: summer } }, from, to);
    const meshes = b.finish();
    const positions = (key: 'water' | 'metal' | 'lamp' | 'sign') => Array.from(meshes.get(key)?.getAttribute('position').array ?? []);
    const model = { metal: positions('metal'), water: positions('water'), lamp: positions('lamp'), sign: positions('sign'), flora: b.flora };
    for (const [key, mesh] of meshes) {
      const pos = mesh.getAttribute('position');
      assert.ok(pos.array.every(Number.isFinite));
      if (picture === 'real') for (let i=0; i<pos.count; i++)
        assert.ok(roadPlantingClear(city.course, pos.getX(i), pos.getZ(i), 1.2), key + ' intrudes on the pavement at ' + from);
      mesh.dispose();
    }
    for (let i=0; i<b.flora.length; i+=FLORA_STRIDE) {
      assert.ok(roadPlantingClear(city.course, b.flora[i+1]!, b.flora[i+3]!, 3));
      if (summer) assert.notEqual(b.flora[i], FLORA_KIND.sakura);
    }
    return model;
  } finally { setPicture(old); }
}

test('the shrine, lamp walks and fountain stay in place at the city chunk boundaries', () => {
  for (const [index, from, split, to] of [[0,400,480,560],[1,400,480,560],[2,2480,2560,2640],[3,4080,4160,4240],[3,4240,4320,4336]]) {
    const run = approaches[index!]!;
    const whole = build(run,from!,to!), left = build(run,from!,split!), right = build(run,split!,to!);
    for (const key of ['water','metal','lamp','flora','sign'] as const) {
      assert.deepEqual(whole[key],[...left[key], ...right[key]]);
      if (key !== 'water' && key !== 'sign') assert.ok(whole[key].length > 0);
    }
    if (split === 4320) assert.ok(!left.sign.length && right.sign.length, 'the café opens exactly once on the bend');
  }
});

test('the new paths leave both road widths clear, respect summer, and stay out of Clean and Pixel', () => {
  const native = tokyo(track);
  for (const run of approaches) {
    const spring = build(run,run.start,run.end);
    build(run,run.start,run.end,'real',true,native);
    const clean = build(run,run.start,run.end,'clean');
    assert.deepEqual(clean,build(run,run.start,run.end,'pixel'));
    assert.ok(spring.flora.length > clean.flora.length);
    if (run.start === 3992) {
      assert.ok(spring.water.length > 0);
      assert.ok(spring.sign.length > 0);
      assert.equal(clean.sign.length,0);
      assert.equal(clean.water.length,0);
    }
  }
});

test('the shared clock drives the fountain, with every stream landing inside the basin', () => {
  const clock = { value: 5 }, night = { value: .5 }, origin = { x: -320, z: -2200 };
  const spray = fountainSpray(layout.course,origin,clock,night);
  assert.equal(spray.material.uniforms.clock,clock);
  assert.equal(spray.material.uniforms.night,night);
  const s = poseAt(layout.course,HIBIYA.fountain);
  assert.ok(Math.abs(Math.hypot(spray.position.x+origin.x-s.x,spray.position.z+origin.z-s.z)-s.width-HIBIYA.depth) < .001);
  const pos = spray.geometry.getAttribute('position'), jet = spray.geometry.getAttribute('jet');
  // The first nozzle lies along the basin's local X axis, parallel to the road.
  const start = new Vector3().fromBufferAttribute(pos,0).applyQuaternion(spray.quaternion);
  assert.ok(Math.abs(start.x - Math.sin(s.heading)*6.42) < .001);
  assert.ok(Math.abs(start.z - Math.cos(s.heading)*6.42) < .001);
  assert.equal(pos.count,jet.count);
  assert.ok(pos.count > 0 && pos.count <= 4096);
  for (let i=0; i<jet.count; i++) {
    assert.ok(jet.getW(i) >= 0 && jet.getW(i) < 1 && jet.getZ(i) > 0);
    assert.ok(Math.hypot(pos.getX(i)+jet.getX(i), pos.getZ(i)+jet.getY(i)) < 7.55);
  }
  for (const p of [HIBIYA.fountain,HIBIYA.stage]) {
    assert.ok(hibiyaEntrance(p-42) && hibiyaEntrance(p+9));
    assert.ok(!hibiyaEntrance(p-50) && !hibiyaEntrance(p+24));
  }
  let disposed = false;
  spray.material.addEventListener('dispose', () => { disposed = true; });
  spray.geometry.dispose();
  assert.ok(disposed);
});
