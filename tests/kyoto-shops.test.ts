import assert from 'node:assert/strict';
import test from 'node:test';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { buildLandmark } from '../src/game/three/period-city/landmarks';
import { seeded } from '../src/game/three/period-city/layout';
import { shopArt } from '../src/game/three/period-city/shop-tiles';
import { streetScene } from '../src/game/three/period-city/street-scenes';

test('Shijō reserves both southern corners as far as Kawaramachi, with the street open between the shops', () => {
  for (const summer of [false, true]) for (const real of [false, true]) {
    const sites = streetScene('kyoto-1986', summer, real)!.landmarks;
    const west = sites.find(site => site.kind === 'takashimaya')!;
    const east = sites.find(site => site.kind === 'kawaramachi-hankyu')!;
    assert.equal(west.p + west.length / 2, 2822);
    assert.equal(east.p - east.length / 2, 2822);
    assert.equal(west.side, -1);
    assert.equal(east.side, -1);
  }
  for (const kind of ['takashimaya', 'kawaramachi-hankyu'] as const) {
    const site = streetScene('kyoto-1986')!.landmarks.find(l => l.kind === kind)!;
    const b = new CityMeshBuilder(0, 0);
    buildLandmark(b, kind, seeded(10));
    const meshes = b.finish();
    for (const [material, geometry] of meshes) {
      geometry.computeBoundingBox();
      const { min, max } = geometry.boundingBox!;
      assert.ok(min.x >= -site.length / 2 && max.x <= site.length / 2);
      assert.ok(min.z >= 0 && max.z <= site.depth);
      assert.ok(kind === 'takashimaya' ? max.x + site.p <= 2808 : min.x + site.p >= 2836, material);
      if (material === 'wall') assert.ok(min.y < 0 && max.y >= 30);
      geometry.dispose();
    }
    for (const material of ['wall', 'metal', 'shop', 'lamp', 'glass'] as const) assert.ok(meshes.has(material), material);
  }
});

test('Kawaramachi keeps ground-floor glazing when painted display windows are off', () => {
  const prior = shopArt.value;
  try {
    shopArt.value = 0;
    for (const kind of ['takashimaya', 'kawaramachi-hankyu'] as const) {
      const b = new CityMeshBuilder(0, 0);
      buildLandmark(b, kind, seeded(10));
      const meshes = b.finish();
      assert.ok(!meshes.has('shop'));
      const glass = meshes.get('glass')!;
      glass.computeBoundingBox();
      assert.ok(glass.boundingBox!.min.y < .1);
      for (const geometry of meshes.values()) geometry.dispose();
    }
  } finally { shopArt.value = prior; }
});
