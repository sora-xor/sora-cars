import assert from 'node:assert/strict';
import { irohaParapet } from '../src/game/three/period-city/mountain-walls';
import { test } from 'node:test';
import { getPicture, setPicture, type Picture } from '../src/game/three/graphics';
import { FLORA_KIND, FLORA_STRIDE } from '../src/game/three/period-city/flora';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { createPeriodCityLayout } from '../src/game/three/period-city/layout';
import { roadPlantingClear } from '../src/game/three/period-city/planting';
import { buildStreet } from '../src/game/three/period-city/street';

// A climb between a cut and a drop with a return leg through the wood.
const poses = Array.from({ length: 49 }, (_, i) => ({ p: 5 * i, x: 0, y: .3 * i, z: 5 * i, heading: 0, width: 5 }));
const course = { length: 504, circuit: false, poses: [...poses,
  ...poses.slice().reverse().map(at => ({ ...at, x: 24, p: 504 - at.p, heading: Math.PI }))] };
const layout = createPeriodCityLayout(course, {
  districtAt: () => 'forest', groundHeightAt: (x, z) => .06 * z + (x > 0 ? 4 : -3),
  street: { footbridges: [], guides: [], litter: [[65, 145]], autumn: true },
});
const ox = 13, oz = -8;

function street(from: number, to: number, picture: Picture) {
  const previous = getPicture();
  try {
    setPicture(picture);
    const b = new CityMeshBuilder(ox, oz);
    buildStreet(b, layout, from, to);
    return b;
  } finally { setPicture(previous); }
}

function build(from: number, to: number, picture: Picture = 'real') {
  return street(from, to, picture).finish();
}

test('Iroha masonry follows the grade and stays under the four-centimetre coping lip', () => {
  const b = new CityMeshBuilder(0, 0);
  irohaParapet(b, 31, 1, [6.75, 8, 0], [6.75, 8.2, 1], [-1, 0, 0]);
  const wall = b.finish().get('wall')!, p = wall.getAttribute('position');
  assert.equal(wall.index!.count / 3, 40);
  for (let i = 0; i < p.count; i++) {
    const height = p.getY(i) - 8 - p.getZ(i) * .2;
    assert.ok(p.getX(i) >= 6.71 && p.getX(i) <= 6.75);
    assert.ok(p.getZ(i) > 0 && p.getZ(i) < 1);
    assert.ok(height > 0 && height < .95);
  }
  wall.dispose();
});

test('the climb retains both slopes without putting stone on the road or closing a chunk seam', () => {
  const whole = build(60, 150), first = build(60, 101.3), last = build(101.3, 150);
  for (const key of ['stone', 'wall', 'granite'] as const) {
    const vertices = (meshes: typeof whole) => {
      const mesh = meshes.get(key)!, pos = mesh.getAttribute('position'), tint = mesh.getAttribute('color');
      const result = [];
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i) + ox, y = pos.getY(i), z = pos.getZ(i) + oz;
        assert.ok(Number.isFinite(x + y + z));
        assert.ok(roadPlantingClear(course, x, z, key === 'granite' ? 3 : 1.5));
        result.push([x, y, z, tint.getX(i), tint.getY(i), tint.getZ(i)].join(','));
      }
      return result;
    };
    assert.deepEqual([...vertices(first), ...vertices(last)].sort(), vertices(whole).sort(), key);
  }
  const masonry = whole.get('stone')!, n = masonry.getAttribute('normal'), p = masonry.getAttribute('position');
  const ends = new Set<number>();
  for (let i = 0; i < n.count; i++) if (Math.abs(n.getZ(i)) > .99) ends.add(p.getZ(i) + oz);
  assert.deepEqual([...ends].sort((a, b) => a - b), [65, 145]);
});

test('Real adds weep holes on the batter and joint growth on coping within a fixed mesh budget', () => {
  const real = build(60, 150), clean = build(60, 150, 'clean');
  assert.ok(!clean.has('granite'));
  assert.equal(clean.get('wall')!.index!.count / 3, 80 * 2 * 4);
  const wall = real.get('wall')!, pos = wall.getAttribute('position');
  let holes = 0, growth = 0;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) + ox, z = pos.getZ(i) + oz, y = pos.getY(i) - z * .06;
    if (x > 0 && y < 1) {
      // Course stone slopes three in ten from its foot 15 cm below grade.
      assert.ok(Math.abs(x - (6.75 + (y + .15) * (.3 * 4.2 / 4.35))) < .026);
      holes++;
    }
    if (x < 0 && y > 1.12) {
      assert.ok(y < 1.36 && Math.abs(z - 3 * Math.round(z / 3)) < .17);
      growth++;
    }
  }
  assert.ok(holes > 100 && growth > 10);
  const triangles = (wall.index!.count + real.get('granite')!.index!.count) / 3;
  assert.ok(triangles < 80 * 2 * 24, 'under 24 triangles per metre and side for coping, weeds, drains and rocks');
});

test('tall grass stands outside the cap without shifting the trees', () => {
  const real = street(60, 150, 'real').flora, clean = street(60, 150, 'clean').flora;
  assert.equal(real.length, clean.length);
  let moved = 0;
  for (let i = 0; i < real.length; i += FLORA_STRIDE) {
    if (real[i] === FLORA_KIND.susuki && real[i + 1]! + ox < 0) {
      assert.ok(-real[i + 1]! - ox > 5 + 2.29 + .85 * real[i + 5]!);
      if (real[i + 1] !== clean[i + 1]) moved++;
    } else assert.deepEqual(real.slice(i, i + FLORA_STRIDE), clean.slice(i, i + FLORA_STRIDE));
  }
  assert.ok(moved > 0);
});
