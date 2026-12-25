import assert from 'node:assert/strict';
import test from 'node:test';
import { publishedStreetBundle } from './helpers/published-street';
import { getPicture, setPicture, type Picture } from '../src/game/three/graphics';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { FLORA_KIND, FLORA_STRIDE } from '../src/game/three/period-city/flora';
import { SAKAIMACHI, createPeriodCityLayout, periodCityPlantingClear, periodCityRouteFrame } from '../src/game/three/period-city/layout';
import { buildOpenGround } from '../src/game/three/period-city/open-ground';
import { streetScene } from '../src/game/three/period-city/street-scenes';

const { track } = publishedStreetBundle('kyoto-1986');
const course = {
  circuit: false, length: track.lengthMm / 1000,
  poses: track.samples.map(s => ({ p: s.progressMm! / 1000, x: -s.eastMm! / 1000, z: s.northMm! / 1000,
    y: s.elevationMm! / 1000, heading: -s.headingMicroturn! * Math.PI * 2 / 1e6, width: s.halfWidthMm! / 1000 })),
};
const frame = periodCityRouteFrame(course, 70);
const park = { district: 'park', side: -1, start: 7928, end: 8732 } as const;
const layout = createPeriodCityLayout(course, {
  real: true, open: [park], districtAt: () => 'forest', groundHeightAt: () => null,
  landmarks: streetScene('kyoto-1986', false, true)!.landmarks,
});

function build(picture: Picture, from = 8200, to = 8400, summer = false) {
  const old = getPicture(), b = new CityMeshBuilder(0, 0);
  try {
    setPicture(picture);
    buildOpenGround(b, summer ? { ...layout, course: { ...course, storySummer: true } } : layout, from, to);
    const meshes = b.finish();
    for (const [key, mesh] of meshes) {
      const positions = mesh.getAttribute('position');
      assert.ok(positions.array.every(Number.isFinite));
      if (key !== 'ground') for (let i = 0; i < positions.count; i++) {
        const x = positions.getX(i), z = positions.getZ(i), at = frame(x, z)!;
        assert.ok(at.side === -1 && at.beyond > 3.4, 'leave the pavement open');
        if (key === 'roof') {
          assert.ok(Math.abs(at.p - SAKAIMACHI) < 22 && at.beyond > 18 && at.beyond < 29);
          assert.ok(!periodCityPlantingClear(layout, x, z, .25), 'no wild trees inside the gate or wing walls');
        }
      }
      mesh.dispose();
    }
    if (picture === 'real') for (let i = 0; i < b.flora.length; i += FLORA_STRIDE) {
      const at = frame(b.flora[i + 1]!, b.flora[i + 3]!)!;
      assert.ok(at.side === -1 && at.beyond > 4 && at.beyond < 56);
      if (at.p > SAKAIMACHI - 49 && at.p <= SAKAIMACHI && at.beyond < 27)
        assert.equal(b.flora[i], FLORA_KIND.bush, 'keep the approach in view');
    }
    return { roof: Array.from(meshes.get('roof')?.getAttribute('position').array ?? []),
      lamp: Array.from(meshes.get('lamp')?.getAttribute('position').array ?? []),
      bank: Array.from(meshes.get('granite')?.getAttribute('position').array ?? []), flora: b.flora };
  } finally { setPicture(old); }
}

test('the Gyoen gate and planting stay in place when a scenery chunk breaks at the gate', () => {
  const whole = build('real'), left = build('real', 8200, SAKAIMACHI), right = build('real', SAKAIMACHI);
  for (const key of ['roof', 'lamp', 'flora'] as const) {
    assert.ok(whole[key].length > 0);
    assert.deepEqual(whole[key], [...left[key], ...right[key]]);
  }
  assert.ok(whole.bank.length > 0);
  assert.deepEqual(whole.bank, [...build('real', 8200, 8300).bank, ...build('real', 8300).bank]);
});

test('the gate stays open in summer, while the extra scenery is absent from Clean and Pixel', () => {
  const autumn = build('real'), summer = build('real', 8200, 8400, true), pixel = build('pixel');
  assert.deepEqual(summer.roof, autumn.roof);
  assert.notDeepEqual(summer.flora, autumn.flora);
  assert.equal(pixel.roof.length, 0);
  assert.deepEqual(build('clean'), pixel);
  for (const season of [true, false]) {
    const scene = streetScene('kyoto-1986', season, true)!;
    assert.ok(scene.overrides?.some(o => o.side === -1 && o.from === park.end && o.district === 'office'));
    assert.ok(!streetScene('kyoto-1986', season)?.overrides?.some(o => o.side === -1 && o.from === park.end));
  }
});
