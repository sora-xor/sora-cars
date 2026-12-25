import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setPicture, type Picture } from '../src/game/three/graphics';
import { buildLot } from '../src/game/three/period-city/buildings';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import type { PeriodLot } from '../src/game/three/period-city/layout';
import { SIGN_REGIONS, type SignPools } from '../src/game/three/period-city/signs';

const house: PeriodLot = {
  id: 'house', seed: 267499624, typology: 'house', district: 'town', row: 1, side: 1, p: 1957,
  x: 0, z: 0, yaw: 0, base: 0, rise: 0, clearance: 6.94, width: 8.8, depth: 8.6, storeys: 1,
  footprint: { x: 0, z: 4.3, yaw: 0, halfX: 4.4, halfZ: 4.3 }, realFlankGap: [1.45, 1.45],
};

function build(lot: PeriodLot, picture: Picture = 'real', region: SignPools = SIGN_REGIONS.nara) {
  setPicture(picture);
  try {
    const b = new CityMeshBuilder(0, 0);
    b.signs = region;
    buildLot(b, lot, []);
    const meshes = b.finish();
    const faces = (key: 'glass' | 'sign' | 'painted') => {
      const mesh = meshes.get(key), rects = [];
      if (!mesh) return [];
      const p = mesh.getAttribute('position'), n = mesh.getAttribute('normal');
      for (let i = 0; i < p.count; i += 4) {
        if (n.getX(i) !== lot.side || p.getX(i) * lot.side <= lot.width / 2) continue;
        const z = [p.getZ(i), p.getZ(i + 2)], y = [p.getY(i), p.getY(i + 2)];
        rects.push({ a: Math.min(...z), c: Math.max(...z), sill: Math.min(...y), top: Math.max(...y) });
      }
      return rects;
    };
    return { meshes, panes: faces('glass'), boards: faces('sign'), art: faces('painted'), triangles: b.triangles };
  } finally { setPicture('pixel'); }
}

test('Nara houses have a sliding sash and a smaller kitchen window on the open approach side', () => {
  for (const side of [-1, 1] as const) {
    const exposed = build({ ...house, side });
    const closed = build({ ...house, side, realFlankGap: side < 0 ? [.2, 1.45] : [1.45, .2] });
    assert.equal(exposed.panes.length, 2);
    assert.ok(exposed.panes[0]!.sill < exposed.panes[1]!.sill);
    assert.equal(closed.panes.length, 0);
    assert.deepEqual([...exposed.meshes.keys()], [...closed.meshes.keys()]);
    assert.ok(exposed.triangles - closed.triangles < 200);
    for (const key of ['roof', 'lamp', 'flag'] as const)
      assert.deepEqual(exposed.meshes.get(key)?.getAttribute('position').array, closed.meshes.get(key)?.getAttribute('position').array);
  }
  assert.equal(build({ ...house, row: 2 }).panes.length, 0);
  for (const picture of ['pixel', 'clean'] as const) assert.equal(build(house, picture).panes.length, 0);
});

test('Aizu keeps the timber screens on unsigned houses and leaves enamel adverts clear on both floors', () => {
  const aizu = SIGN_REGIONS.aizu;
  const single = build({ ...house, seed: 1445014425, width: 9.9, depth: 7.5 }, 'real', aizu);
  assert.equal(single.art.length, 3);
  assert.equal(single.panes.length, 0);
  const lot = { ...house, seed: 3257030059, width: 7.6, depth: 8.2, storeys: 2 };
  const open = build(lot, 'real', aizu);
  const closed = build({ ...lot, realFlankGap: [0, 0] }, 'real', aizu);
  assert.ok(open.boards.length && open.panes.length);
  for (const attr of ['position', 'uv'])
    assert.deepEqual(open.meshes.get('sign')!.getAttribute(attr).array, closed.meshes.get('sign')!.getAttribute(attr).array);
  for (const pane of [...open.panes, ...open.art]) for (const ad of open.boards)
    assert.ok(pane.a > ad.c || pane.c < ad.a || pane.sill > ad.top || pane.top < ad.sill);
});
