import assert from 'node:assert/strict';
import test from 'node:test';
import { Raycaster, Vector3 } from 'three';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { buildLandmark } from '../src/game/three/period-city/landmarks';
import { ARCADE_1986_STREET, createPeriodCityLayout, seeded, type PeriodDistrict, type PeriodStreetPlan }
  from '../src/game/three/period-city/layout';
import { streetScene } from '../src/game/three/period-city/street-scenes';
import { PeriodSkyline } from '../src/game/three/period-city/skyline';

// Compare the neighbourhoods on the same level street. One open side tests that a profile
// cannot replace a park, temple or mountain verge with another row of buildings.
function sample(plan: PeriodStreetPlan, from: number, to: number, district: PeriodDistrict) {
  const poses = [from, to].map(p => ({ p, x: 0, y: 0, z: p, heading: 0, width: 5 }));
  const { lots } = createPeriodCityLayout({ length: to, poses, circuit: false }, {
    street: { footbridges: [], guides: [], buildings: plan.buildings, realRise: plan.realRise },
    groundHeightAt: () => 0, real: true, districtAt: (_, side) => side === -1 ? district : 'park',
  });
  assert.ok(lots.length > 4);
  for (const lot of lots) {
    assert.equal(lot.side, -1);
    assert.ok(lot.footprint.x + lot.footprint.halfZ <= -8.3 + 1e-6);
  }
  return lots;
}

test('Gion retains a continuous two-storey machiya frontage in both seasons', () => {
  for (const summer of [false, true]) {
    const lots = sample(streetScene('kyoto-1986', summer, true)!.street!, 3180, 3500, 'nikko');
    const front = lots.filter(l => l.row === 1), timber = front.filter(l => l.typology === 'machiya');
    assert.ok(front.length >= 30 && timber.length > front.length / 2);
    assert.ok(timber.every(l => l.storeys === 2 && l.clearance <= 3.55));
    assert.ok(lots.every(l => l.storeys <= (l.row === 1 ? 4 : 3)));
  }
});

test('Sanjō’s bank keeps its four stone columns and fits the lot reserved for it', () => {
  const bank = streetScene('nara-1986')!.landmarks.find(l => l.kind === 'nanto-bank')!;
  assert.ok(bank && bank.side === 1 && bank.p > 800 && bank.p < 950);
  const builder = new CityMeshBuilder(0, 0);
  builder.frame(0, 0, 0, 0);
  buildLandmark(builder, 'nanto-bank', seeded(3));
  const meshes = builder.finish(), shafts = new Set<number>();
  try {
    for (const [key, geometry] of meshes) {
      const points = geometry.getAttribute('position');
      for (let i = 0; i < points.count; i++) {
        const x = points.getX(i), z = points.getZ(i), y = points.getY(i);
        assert.ok(Math.abs(x) <= bank.length / 2 && z >= 0 && z <= bank.depth && y > -.5 && y <= 17);
        // At the top of each shaft the front of the ring crosses its centreline.
        if (key === 'stone' && Math.abs(y - 7.78) < .01 && Math.abs(z - .89) < .01) shafts.add(Math.round(x * 10));
      }
    }
    assert.deepEqual([...shafts].sort((a, b) => a - b), [-57, -19, 19, 57]);
  } finally {
    for (const geometry of meshes.values()) geometry.dispose();
  }
});

test('Marunouchi office blocks and the lower Kannai bank street have distinct envelopes', () => {
  const tokyo = sample(streetScene('tokyo-1986')!.street!, 4400, 4850, 'office');
  assert.ok(tokyo.filter(l => l.row === 1).every(l => l.typology === 'office' && l.storeys === 8 && l.clearance >= 5.8));
  const port = sample(ARCADE_1986_STREET[1]!, 1760, 2100, 'office');
  assert.ok(port.every(l => l.storeys <= (l.row === 1 ? 7 : 8)));
});

test('the Tokyo roofline meets the base of the distant towers across the open parks', () => {
  const tokyo = new PeriodSkyline({ lat: 35.6938, lon: 139.7535 }), other = new PeriodSkyline(null);
  try {
    const roofs = tokyo.group.getObjectByName('Tokyo distant rooftops')!;
    assert.ok(roofs && !other.group.getObjectByName(roofs.name));
    const eye = new Vector3(870, 26, -510);
    tokyo.update(eye, .6);
    tokyo.group.updateMatrixWorld(true);
    for (let i = 0; i < 64; i++) {
      const yaw = i * Math.PI / 32;
      const ray = new Raycaster(eye, new Vector3(Math.sin(yaw), (10 - eye.y) / 5600, Math.cos(yaw)).normalize());
      const hit = ray.intersectObject(roofs)[0];
      assert.ok(hit && hit.distance > 400 && hit.distance < 520);
    }
  } finally { tokyo.dispose(); other.dispose(); }
});

test('merchant streets, inn towns and the mountain outskirts retain different mixes and density', () => {
  const aizu = streetScene('aizu-wakamatsu-1986')!.street!;
  const shops = sample(aizu, 750, 1150, 'nikko');
  assert.ok(shops.every(l => l.storeys <= 3));
  const nara = sample(streetScene('nara-1986')!.street!, 225, 625, 'town');
  assert.ok(nara.every(l => l.storeys <= 4));
  const houses = sample(aizu, 6200, 6600, 'town');
  assert.ok(houses.every(l => l.row <= 2 && l.storeys <= 2 && l.clearance >= 5.2));
  const pass = sample(streetScene('irohazaka-1986')!.street!, 6900, 7178, 'rural');
  assert.ok(pass.every(l => l.row === 1 && l.p >= 7080 && l.typology === 'parking'));
  const hakone = sample(ARCADE_1986_STREET[0]!, 1000, 1330, 'onsen');
  assert.ok(hakone.filter(l => l.row === 1 && l.typology === 'ryokan').length >= 4);
  const nikko = sample(ARCADE_1986_STREET[2]!, 150, 520, 'nikko');
  assert.ok(nikko.every(l => l.row === 1 || l.storeys <= 3));
});
