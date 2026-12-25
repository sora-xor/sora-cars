import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as THREE from 'three';
import { getPicture, setPicture } from '../src/game/three/graphics';
import { decodeModel } from '../src/game/three/period-city/baked-model';
import { CityMeshBuilder, WALL_LAMP_STRIDE } from '../src/game/three/period-city/geometry';
import { createPeriodCityLayout } from '../src/game/three/period-city/layout';
import { neonPrint, noboriIndex, SORA_NOBORI } from '../src/game/three/period-city/signs';
import { buildStreet } from '../src/game/three/period-city/street';
import { Wayside } from '../src/game/three/period-city/wayside';

async function fitting(path: string) {
  const bytes = await readFile(new URL('../public/assets/models/' + path + '.glb', import.meta.url));
  return decodeModel(new Uint8Array(bytes).buffer);
}

function kanda() {
  const poses = [-100, 460].map(p => ({ p, x: 0, z: p, y: 0, heading: 0, width: 5 }));
  return createPeriodCityLayout({ length: 460, poses, circuit: false }, {
    districtAt: () => 'kanda', real: true, groundHeightAt: () => 0,
  });
}

test('the opal bulbs and both inward flag arms share one mesh with the cast foot', async () => {
  const g = await fitting('suzuran/suzuran');
  const p = g.getAttribute('position'), finish = g.getAttribute('_finish');
  const index = g.index!;
  assert.ok(index && index.count / 3 < 3600);
  const triangle = new THREE.Triangle();
  for (let i = 0; i < index.count; i += 3) {
    triangle.a.fromBufferAttribute(p, index.getX(i));
    triangle.b.fromBufferAttribute(p, index.getX(i + 1));
    triangle.c.fromBufferAttribute(p, index.getX(i + 2));
    assert.ok(triangle.getArea() > 0, 'collapsed face at ' + i / 3);
  }
  const bulbs = [new THREE.Box3(), new THREE.Box3()];
  for (let i = 0; i < p.count; i++) {
    if (finish.getZ(i) > 1) bulbs[Number(p.getX(i) > 0)]!.expandByPoint(new THREE.Vector3().fromBufferAttribute(p, i));
  }
  for (const [i, box] of bulbs.entries()) {
    const c = box.getCenter(new THREE.Vector3());
    assert.ok(c.distanceTo(new THREE.Vector3(i - .5, 3.74, 0)) < .03);
    assert.ok(Math.abs(box.getSize(new THREE.Vector3()).x - .44) < .002);
  }
  g.computeBoundingBox();
  assert.ok(g.boundingBox!.min.y < 0 && Math.abs(g.boundingBox!.max.y - 4.208) < .002);
  g.dispose();
});

test('the paired lights stay with their beacons, flags and opposite kerbs when the hardware arrives', async t => {
  const previous = getPicture();
  t.after(() => setPicture(previous));
  setPicture('real');
  const layout = kanda();
  const scenery = new Wayside(layout, 'tokyo', { value: .9 }, async name =>
    name === 'suzuran' ? fitting('suzuran/suzuran') : new THREE.BufferGeometry());
  t.after(() => scenery.dispose());
  const fallback = new CityMeshBuilder(-4, 22);
  assert.equal(scenery.chunk(fallback), undefined);
  buildStreet(fallback, layout, 0, 320);
  await scenery.ready;
  const street = new CityMeshBuilder(-4, 22);
  const batch = scenery.chunk(street)!;
  buildStreet(street, layout, 0, 320);
  const group = new THREE.Group();
  batch.finish(group, 0, 320);
  const poles = group.getObjectByName('Wayside / suzuran') as THREE.InstancedMesh;
  assert.ok(poles?.isInstancedMesh && poles.count >= 8 && poles.userData.sharedGeometry);
  const frame = new THREE.Matrix4();
  const { beacons, wallLamps } = street;
  const beaconsAt = (b: number[]) => Array.from({ length: b.length / 7 }, (_, i) => b.slice(i * 7, i * 7 + 7))
    .filter(row => row[1] === 3.74);
  const glowing = beaconsAt(beacons);
  assert.equal(glowing.length, poles.count * 2);
  assert.deepEqual(glowing, beaconsAt(fallback.beacons));
  for (let i = 0; i < poles.count; i++) {
    poles.getMatrixAt(i, frame);
    assert.equal(frame.determinant(), 1);
    const { x, z } = new THREE.Vector3().setFromMatrixPosition(frame);
    const side = Math.sign(x + street.originX);
    assert.equal(frame.elements[0], side, 'the arm faces into the street');
    // The instanced matrices have been through float32, the beacon list has not.
    for (const dx of [-.5, .5]) assert.ok(glowing.some(b => Math.hypot(b[0]! - x - dx, b[2]! - z) < .00002));
    assert.ok(wallLamps.some((v, j) => j % WALL_LAMP_STRIDE === 0 && wallLamps[j + 1] === 3.74
      && Math.hypot(v - street.originX - x - side * .5, wallLamps[j + 2]! - z - street.originZ) < .00002));
  }
  const cloth = street.finish().get('flag')!, before = fallback.finish().get('flag')!;
  for (const key of ['position', 'uv']) assert.deepEqual(cloth.getAttribute(key).array, before.getAttribute(key).array);
  poles.dispose();
});

test('Kanda street cloth keeps one club and one local trade per pair across streaming boundaries', t => {
  const previous = getPicture();
  t.after(() => setPicture(previous));
  setPicture('real');
  const layout = kanda();
  const signs = ['大売出し', 'コーヒー', 'そば', '大特価', 'カレー', 'セール', '営業中', '新装開店'].map(noboriIndex);
  function flagRun(from: number, to: number) {
    const b = new CityMeshBuilder(0, 0);
    const flags: number[] = [];
    const front = b.front.bind(b);
    b.front = (key, x0, x1, y0, y1, z, face) => {
      if (key === 'flag' && y0 === 1.8 && y1 === 3.42) {
        const id = [...SORA_NOBORI, ...signs].find(i => neonPrint('nobori', i).every((v, j) => v === b.print[j]));
        assert.ok(id !== undefined, 'no spa or harbour adverts in Kanda');
        flags.push(id);
      }
      front(key, x0, x1, y0, y1, z, face);
    };
    buildStreet(b, layout, from, to);
    return flags;
  }
  const whole = flagRun(16, 400);
  assert.deepEqual([...flagRun(16, 160), ...flagRun(160, 400)], whole);
  assert.ok(new Set(whole.filter(i => signs.includes(i))).size >= 5);
  for (let i = 0; i < whole.length; i += 2)
    assert.equal(whole.slice(i, i + 2).filter(j => SORA_NOBORI.includes(j)).length, 1);
});

test('the ceramic return projects beyond the hi-fi shop wall after mesh compression', async () => {
  const g = await fitting('roads/sound');
  const pos = g.getAttribute('position');
  // Front edge of the upper tile and top corner of the shop side panel.
  for (const side of [-1, 1]) {
    let tile = 0, wall = 0;
    for (let i = 0; i < pos.count; i++) {
      const x = side * pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      if (Math.abs(z + .009) < .002 && Math.abs(y - 3.264) < .002) tile = Math.max(tile, x);
      if (Math.abs(z + .02) < .002 && Math.abs(y - 3.585) < .002) wall = Math.max(wall, x);
    }
    assert.ok(wall > 3.59 && tile - wall > .007 && tile - wall < .014, JSON.stringify({ wall, tile }));
  }
  g.dispose();
});
