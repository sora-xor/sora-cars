import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as THREE from 'three';
import { courseDrawing } from '../src/game/drive/course';
import { localArcadeCourse } from '../src/game/drive/setup';
import { getPicture, setPicture } from '../src/game/three/graphics';
import { decodeModel } from '../src/game/three/period-city/baked-model';
import { buildLot } from '../src/game/three/period-city/buildings';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { arcadePeriodScenery, createPeriodCityLayout } from '../src/game/three/period-city/layout';
import { illustratedApproach } from '../src/game/three/period-city/riverside';
import { Wayside } from '../src/game/three/period-city/wayside';

test('the shared soda cabinet fits the old bay and separates light, paint and shadow', async t => {
  const data = await readFile(new URL('../public/assets/models/ramune/ramune.glb', import.meta.url));
  const g = await decodeModel(Uint8Array.from(data).buffer);
  t.after(() => g.dispose());
  assert.ok(g.index && g.index.count / 3 < 8000 && data.length < 240000);
  const f = g.getAttribute('_finish');
  const p = g.getAttribute('position');
  const colours = g.getAttribute('color');
  const buttonRows = new Set<number>();
  let paint = 0, sample = 0;
  for (let j = 0; j < p.count; j++) {
    assert.ok(Math.abs(p.getX(j)) < .51 && p.getZ(j) > -.81 && p.getZ(j) < -.01);
    assert.ok(p.getY(j) >= -.001 && p.getY(j) <= 1.87);
    if (f.getY(j) < 0) {
      assert.equal(f.getZ(j), 0);
      paint++;
    }
    if (p.getZ(j) < -.77 && f.getZ(j) > 1.5) buttonRows.add(Math.round(p.getY(j) * 2));
    if (colours.getY(j) > .08 && f.getZ(j) > .4 && p.getZ(j) > -.73 && p.getY(j) > 1) sample++;
  }
  assert.ok(paint > 150 && sample > 150);
  assert.ok(buttonRows.has(2) && buttonRows.has(3));
});

for (const track of [0,2] as const) test('the cabinet sits against the shop front on route ' + track, async t => {
  const previous = getPicture();
  t.after(() => setPicture(previous));
  setPicture('real');
  const d = localArcadeCourse(track);
  const course = { length: d.finish, circuit: false, poses: courseDrawing(d) };
  const plan = illustratedApproach(arcadePeriodScenery(track, d.roadRevision, d.periodWidths), track);
  const layout = createPeriodCityLayout(course, { ...plan, real: true, groundHeightAt: () => 0 });
  const lots = layout.lots.filter(l => l.row === 1 && !l.roadFront && l.p >= 0 && l.p < 480);
  // Exclude stations, the test concerns the shops alone.
  let loads = 0;
  const wayside = new Wayside({ ...layout, lots, landmarks: [] }, track ? 'nikko' : 'hakone', {value: 1}, async name => {
    if (name === 'ramune') {
      loads++;
      const data = await readFile(new URL('../public/assets/models/ramune/ramune.glb', import.meta.url));
      return decodeModel(Uint8Array.from(data).buffer);
    }
    return new THREE.BufferGeometry();
  });
  t.after(() => wayside.dispose());
  await wayside.ready;
  const b = new CityMeshBuilder(-70,52), group = new THREE.Group();
  const chunk = wayside.chunk(b)!;
  for (const l of lots) buildLot(b,l,[]);
  chunk.finish(group, 0, 480);
  const mesh = group.getObjectByName('Wayside / ramune') as THREE.InstancedMesh;
  assert.equal(loads, 1);
  assert.ok(mesh?.isInstancedMesh && mesh.count >= 3);
  assert.ok(mesh.instanceColor && !Array.isArray(mesh.material));
  const mat = new THREE.Matrix4();
  const placements = new Set<string>();
  for (let i=0; i<mesh.count; i++) {
    mesh.getMatrixAt(i,mat);
    assert.ok(Math.abs(mat.determinant()-1) < .001);
    const world = new THREE.Vector3().setFromMatrixPosition(mat).add(new THREE.Vector3(b.originX,0,b.originZ));
    assert.ok(lots.some(l => {
      const local = world.clone().sub(new THREE.Vector3(l.x,0,l.z)).applyAxisAngle(new THREE.Vector3(0,1,0),-l.yaw);
      return Math.abs(local.z) < .002 && Math.abs(local.x) < l.width/2 - .495;
    }));
    placements.add(world.toArray().map(x=>x.toFixed(3)).join(','));
  }
  assert.equal(placements.size, mesh.count);
  mesh.dispose();
});
