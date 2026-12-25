import assert from 'node:assert/strict';
import test from 'node:test';
import { periodStreetTrack } from '../src/game/street/period-road';
import { streetSampleIndexAtPosition } from '../src/game/street/track';
import { getPicture, setPicture, type Picture } from '../src/game/three/graphics';
import { buildLot } from '../src/game/three/period-city/buildings';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { gionGallery, gionInn } from '../src/game/three/period-city/gion-gallery';
import { createPeriodCityLayout, type PeriodLot } from '../src/game/three/period-city/layout';
import { SIGN_REGIONS } from '../src/game/three/period-city/signs';
import { streetScene } from '../src/game/three/period-city/street-scenes';
import { lanternBays } from '../src/game/three/period-city/town-eaves';
import { publishedStreetBundle } from './helpers/published-street';

const house: PeriodLot = {
  id: 'gion', character: 'gion', seed: 3325481810, typology: 'machiya', district: 'nikko', row: 1, side: 1, p: 3459,
  x: 0, z: 0, yaw: 0, base: 0, rise: 0, clearance: 3.3, width: 8.8, depth: 10, storeys: 2,
  footprint: { x: 0, z: 5, yaw: 0, halfX: 4.4, halfZ: 5 },
};

test('Shijō’s upper paper lights and corner windows are reserved for Real street frontage', () => {
  const was = getPicture();
  const corners = (mode: Picture, row: PeriodLot['row'] = 1) => {
    setPicture(mode);
    const b = new CityMeshBuilder(0, 0);
    b.signs = SIGN_REGIONS.kyoto;
    buildLot(b, { ...house, row }, []);
    const meshes = b.finish();
    try {
      const lights = meshes.get('lamp')?.getAttribute('position');
      const painted = meshes.get('painted');
      let sides = 0, top = 0;
      if (lights) for (let i = 0; i < lights.count; i++) {
        if (Math.abs(lights.getZ(i) + .62) < .001) top = Math.max(top, lights.getY(i));
      }
      if (painted) {
        const p = painted.getAttribute('position'), n = painted.getAttribute('normal');
        for (let i = 0; i < p.count; i++)
          if (p.getZ(i) < 0 && p.getY(i) > 3.4 && Math.abs(n.getX(i)) === 1) sides |= n.getX(i) > 0 ? 2 : 1;
      }
      return top > 5.66 && sides === 3;
    } finally { for (const mesh of meshes.values()) mesh.dispose(); }
  };
  try {
    assert.ok(corners('real'));
    assert.ok(!corners('pixel') && !corners('clean') && !corners('real', 2));
  } finally { setPicture(was); }
});

test('all three Horikawa blocks fit opposite the temple on both Kyoto road widths', () => {
  const id = 'kyoto-1986', source = publishedStreetBundle(id).track;
  const scene = streetScene(id, false, true)!;
  assert.equal(streetScene(id)!.street?.realBlocks, undefined);
  for (const road of [source, periodStreetTrack(source)]) {
    const poses = road.samples.map(s => ({
      p: s.progressMm / 1000, x: -s.eastMm / 1000, y: s.elevationMm / 1000, z: s.northMm / 1000,
      width: s.halfWidthMm / 1000, heading: -s.headingMicroturn * 2 * Math.PI / 1e6,
    }));
    const layout = createPeriodCityLayout({ poses, length: road.lengthMm / 1000, circuit: true }, {
      ...scene, real: true, groundHeightAt: () => 0,
      districtAt: (p, side) => {
        const override = scene.overrides?.find(run => run.side === side && p >= run.from && p < run.to);
        if (override) return override.district;
        const district = scene.districts[road.samples[streetSampleIndexAtPosition(road, p * 1000)]!.sector]!;
        return side < 0 ? district.right : district.left;
      },
    });
    const blocks = layout.lots.filter(l => l.style && l.p >= 12240 && l.p < 12402);
    assert.deepEqual(blocks.map(l => l.style), ['glass-boutique', 'glass-shops', 'glass-shops']);
    assert.ok(blocks.every(l => l.row === 1 && l.side === 1 && l.clearance >= 3 && l.width > 24));
  }
});

test('Gion inn signs clear the roof, footpath and paper lanterns on odd and even frontages', () => {
  for (const width of [12, 14.4, 16.5, 17.6, 22.5]) for (const side of [-1, 1] as const) {
    const b = new CityMeshBuilder(0, 0);
    const lot = { ...house, side, width, clearance: 3.2, typology: 'ryokan' as const };
    gionInn(b, lot, 0);
    const meshes = b.finish();
    try {
      const sign = meshes.get('sign')!, normals = sign.getAttribute('normal');
      assert.equal(normals.getX(0) * normals.getX(4), -1);
      assert.ok(sign.boundingBox!.min.y > 2.3 && sign.boundingBox!.max.z < -1.63);
      const x = (sign.boundingBox!.min.x + sign.boundingBox!.max.x) / 2, bays = lanternBays(width);
      for (let i = 0; i < bays; i++) {
        const lampX = width * ((i + .5) / bays - .5);
        assert.ok(Math.abs(lampX - x) > .336 + .088, 'rafter clears lantern body');
      }
      for (const mesh of meshes.values()) assert.ok(mesh.boundingBox!.min.z >= -lot.clearance + .24);
    } finally { for (const mesh of meshes.values()) mesh.dispose(); }
  }
});

test('Shijō signs remain above head height, behind the kerb and face both directions', () => {
  let signs = 0;
  for (const seed of [124, 254695089, 1848846799, 64536178, 1339778707, 607147844, 3308543441, 338098605, 2032484009, 4190687361]) {
    const b = new CityMeshBuilder(0, 0);
    b.animation = [.7, 1];
    gionGallery(b, { ...house, seed }, 6.35);
    assert.deepEqual(b.animation, [.7, 1]);
    const meshes = b.finish();
    try {
      for (const mesh of meshes.values()) assert.ok(mesh.boundingBox!.min.z >= -house.clearance + .83);
      const sign = meshes.get('sign');
      if (!sign) continue;
      assert.ok(sign.boundingBox!.min.y >= 2.3);
      const normals = sign.getAttribute('normal');
      assert.equal(normals.count, 8);
      assert.equal(normals.getX(0) * normals.getX(4), -1);
      signs++;
    } finally { for (const mesh of meshes.values()) mesh.dispose(); }
  }
  assert.ok(signs > 0 && signs < 10);
});
