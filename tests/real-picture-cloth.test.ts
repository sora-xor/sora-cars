import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { lanternIndex, neonPrint, printSlice } from '../src/game/three/period-city/signs';
import { prepareBannerCloth } from '../src/game/three/real/banner-cloth';

test('one continuous cloth surface carries a crest cut from three atlas strips on either side of the road', () => {
  const crest = neonPrint('lantern', lanternIndex('SORA'));
  for (const side of [-1, 1] as const) {
    const b = new CityMeshBuilder(7, -5);
    b.frame(11, 2, 1, .46);
    b.colour.setRGB(.375, .68, side > 0 ? 1 : 0);
    for (const [lo, hi, a, c] of [[.4, 1.2, .86, .87], [1.2, 2.1, .4, .85], [2.1, 2.8, .86, .87]]) {
      b.print = printSlice(crest, a, c);
      b.side('flag', 1.2, 0, .9, lo, hi, side);
    }
    const g = b.finish().get('flag')!, radius = g.boundingSphere!.radius;
    prepareBannerCloth(g);
    const p = g.getAttribute('position'), uv = g.getAttribute('uv'), cloth = g.getAttribute('cityCloth');
    assert.ok(g.boundingSphere!.radius >= radius + .21);
    const rows = new Map<string, number>();
    let joins = 0, sway = 0;
    for (let i = 0; i < p.count; i++) {
      const u = cloth.getX(i), v = cloth.getY(i), travel = cloth.getW(i);
      assert.ok(Math.abs(v - (p.getY(i) - 2.4) / 2.4) < 1e-6);
      if (u === (side > 0 ? 1 : 0) || v === 1) assert.equal(travel, 0);
      sway = Math.max(sway, travel);
      const key = [p.getX(i), p.getY(i), p.getZ(i)].join();
      const other = rows.get(key);
      if (other !== undefined) {
        assert.equal(travel, cloth.getW(other));
        assert.equal(v, cloth.getY(other));
        assert.notEqual(uv.getY(i), uv.getY(other), 'print changes without opening a gap');
        joins++;
      }
      rows.set(key, i);
    }
    assert.ok(joins >= 12 && sway > .065 && sway < .16);
    const index = g.index!, normal = g.getAttribute('normal');
    const at = (i: number) => new THREE.Vector3().fromBufferAttribute(p, index.getX(i));
    for (let i = 0; i < index.count; i += 3) {
      const face = new THREE.Triangle(at(i), at(i + 1), at(i + 2));
      assert.ok(face.getNormal(new THREE.Vector3()).dot(new THREE.Vector3().fromBufferAttribute(normal, index.getX(i))) > .999);
    }
    g.dispose();
  }
});

test('overhead banners stay tied at both ends and shopfront battens stay against the facade', () => {
  const b = new CityMeshBuilder(0, 0);
  b.print = neonPrint('banner', 0);
  b.colour.setRGB(.1, .7, 2);
  b.front('flag', -5, 5, 5.55, 6.8, 0);
  b.print = neonPrint('nobori', 3);
  b.colour.setRGB(.8, 1, 0);
  b.front('flag', 2, 4, 2, 10, -.09);
  const g = b.finish().get('flag')!;
  prepareBannerCloth(g);
  const cloth = g.getAttribute('cityCloth'), p = g.getAttribute('position');
  let sag = 0;
  for (let i = 0; i < cloth.count; i++) {
    const u = cloth.getX(i), v = cloth.getY(i), travel = cloth.getW(i);
    if (p.getZ(i) === 0) {
      if (u === 0 || u === 1) assert.equal(travel, 0);
      sag = Math.max(sag, travel);
    } else {
      if (v === 0 || v === 1) assert.equal(travel, 0);
      assert.ok(p.getZ(i) + travel < 0, 'clear of the wall in a gust');
    }
  }
  assert.ok(sag > .14 && sag < .16);
  g.dispose();
});
