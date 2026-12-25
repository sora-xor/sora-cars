import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as THREE from 'three';
import { courseDrawing } from '../src/game/drive/course';
import { localArcadeCourse } from '../src/game/drive/setup';
import { getPicture, setPicture } from '../src/game/three/graphics';
import { guideFace } from '../src/game/three/period-city/asagiri';
import { decodeModel } from '../src/game/three/period-city/baked-model';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { arcadePeriodScenery, createPeriodCityLayout, poseAt } from '../src/game/three/period-city/layout';
import { illustratedApproach } from '../src/game/three/period-city/riverside';
import { guideIndex, signPrint } from '../src/game/three/period-city/signs';
import { buildStreet } from '../src/game/three/period-city/street';
import { Wayside } from '../src/game/three/period-city/wayside';
import { REAL_ROAD_GUIDE } from '../src/game/three/real/city';

async function hardware(name: 'gantry' | 'linepost') {
  const bytes = await readFile(new URL('../public/assets/models/asagiri/' + name + '.glb', import.meta.url));
  return decodeModel(new Uint8Array(bytes).buffer);
}

test('Asagiri keeps each fitting in one draw and the destination readable in front of all six backing strips', async t => {
  const gantry = await hardware('gantry'), post = await hardware('linepost');
  t.after(() => { gantry.dispose(); post.dispose(); });
  for (const [shape, budget] of [[gantry, 6500], [post, 1500]] as const) {
    assert.ok(shape.index && shape.index.count > 0 && shape.index.count / 3 < budget);
    assert.equal(shape.groups.length, 0);
    for (const key of ['position', 'normal', 'color', '_finish']) {
      const a = shape.getAttribute(key);
      assert.equal(a.count, shape.attributes.position.count);
      assert.ok(a.array.every(Number.isFinite));
    }
    shape.computeBoundingBox();
    assert.ok(shape.boundingBox!.min.y < 0, 'footing reaches below the pavement');
  }
  assert.ok(post.boundingBox!.max.y > 9 && post.boundingBox!.max.y < 10);
  const positions = gantry.getAttribute('position');
  // The station mast sits 78 cm outside the carriageway, closer than the ordinary sign.
  for (let i = 0; i < positions.count; i++) {
    if (positions.getX(i) >= .78) assert.ok(positions.getY(i) > 4.6, 'brace or sign hangs over the lane too low');
  }
  const b = new CityMeshBuilder(0, 0);
  const previous = b.print, colour = b.colour.clone();
  guideFace(b, 0, guideIndex('中禅寺湖'));
  assert.equal(b.print, previous);
  assert.ok(b.colour.equals(colour));
  const face = b.finish().get('sign')!, material = new THREE.MeshBasicMaterial();
  const board = new THREE.Mesh(face, material), backing = new THREE.Mesh(gantry, material);
  t.after(() => { face.dispose(); material.dispose(); });
  const pole = new THREE.Mesh(post, material);
  for (const [x, y] of [[-.6, 8.62], [0, 8.62], [.6, 8.62], [.18, 6.9]]) {
    const ray = new THREE.Raycaster(new THREE.Vector3(x, y, -1), new THREE.Vector3(0, 0, 1));
    const anchor = ray.intersectObject(pole)[0];
    assert.ok(anchor && Math.abs(anchor.point.z) < .14, 'wire meets its insulator or junction');
  }
  for (let row = 0; row < 6; row++) for (const x of [.65, 2.93, 5.22]) {
    const ray = new THREE.Raycaster(new THREE.Vector3(x, 5.1 + row * .4, -3), new THREE.Vector3(0, 0, 1));
    const print = ray.intersectObject(board)[0], metal = ray.intersectObject(backing)[0];
    assert.ok(print && metal);
    const gap = metal.distance - print.distance;
    assert.ok(gap > .01 && gap < .05, `sign clearance at x=${x}, row ${row}`);
  }
});

for (const [track, region, name] of [[0, 'hakone', '宮ノ下'], [2, 'nikko', '中禅寺湖']] as const) {
  test(`Asagiri places the ${name} sign and four-wire poles on the ${region} approach only in Real`, async t => {
    const previous = getPicture();
    t.after(() => setPicture(previous));
    setPicture('real');
    const drive = localArcadeCourse(track);
    const course = { length: drive.finish, circuit: false, poses: courseDrawing(drive) };
    const options = illustratedApproach(arcadePeriodScenery(track, drive.roadRevision, drive.periodWidths), track);
    const layout = createPeriodCityLayout(course, { ...options, real: true, groundHeightAt: () => 0 });
    // Omit building-specific assets. Street exclusions still use the full layout.
    const scenery = new Wayside({ ...layout, lots: [], landmarks: [] }, region, { value: 1 }, async key =>
      key === 'gantry' || key === 'linepost' ? hardware(key) : new THREE.BufferGeometry());
    t.after(() => scenery.dispose());
    const origin = poseAt(course, 183);
    function street(from: number, to: number) {
      const b = new CityMeshBuilder(origin.x + 9, origin.z - 17), group = new THREE.Group();
      const chunk = scenery.chunk(b);
      buildStreet(b, layout, from, to);
      chunk?.finish(group, 0, to - from);
      const geometry = b.finish();
      t.after(() => {
        for (const g of geometry.values()) g.dispose();
        for (const child of group.children) if (child instanceof THREE.InstancedMesh) child.dispose();
      });
      const model = (key: string) => group.getObjectByName('Wayside / ' + key) as THREE.InstancedMesh | undefined;
      return { b, model, sign: geometry.get('sign') };
    }
    const unloaded = street(0, 640);
    await scenery.ready;
    const real = street(0, 640), approach = street(100, 300);
    assert.deepEqual(real.b.wires, unloaded.b.wires);
    const guide = approach.model('gantry'), poles = real.model('linepost');
    assert.ok(guide?.isInstancedMesh && guide.count === 1 && guide.userData.sharedGeometry);
    assert.ok(poles?.isInstancedMesh && poles.count > 0 && poles.userData.sharedGeometry);
    assert.equal(real.model('gantry')?.geometry, guide.geometry);
    assert.equal(real.model('gantry')?.count, 1, 'only the approach owns this sign');
    // Search the surveyed stretch instead of fixing the advance board to one chainage.
    function atRoad(mesh: THREE.InstancedMesh, index: number, from: number, to: number, offsets: number[]) {
      const frame = new THREE.Matrix4();
      mesh.getMatrixAt(index, frame);
      for (let p = from; p < to; p++) {
        const at = poseAt(course, p);
        const road = new THREE.Matrix4().makeRotationY(at.heading)
          .setPosition(at.x - real.b.originX, at.y, at.z - real.b.originZ);
        for (const offset of offsets) {
          const x = Math.sign(offset) * (at.width + Math.abs(offset));
          const expected = road.clone().multiply(new THREE.Matrix4().makeTranslation(x, 0, 0));
          if (frame.elements.every((v, i) => Math.abs(v - expected.elements[i]) < 1e-4)) return frame;
        }
      }
      assert.fail(`${mesh.name} instance ${index} outside its chunk or off the kerb`);
    }
    for (let i = 0; i < poles.count; i++) atRoad(poles, i, 0, 640, [-.55, .55]);
    const mast = atRoad(guide, 0, 100, 300, [track === 2 ? -.78 : -1.2]);
    const [u0, v0, u1, v1] = signPrint('guide', guideIndex(name));
    const { position, uv, color } = approach.sign!.attributes;
    const inverse = mast.clone().invert();
    const corners = new Set<string>();
    for (let i = 0; i < position.count; i++) {
      if (!REAL_ROAD_GUIDE.every((c, j) => Math.abs(c - color.getComponent(i, j)) < 1e-5)) continue;
      const point = new THREE.Vector3().fromBufferAttribute(position, i).applyMatrix4(inverse);
      assert.ok(Math.abs(point.z + .432) < 1e-4);
      assert.ok(Math.abs(uv.getX(i) - (point.x > 3 ? u0 : u1)) < 1e-5);
      assert.ok(Math.abs(uv.getY(i) - (point.y > 6 ? v1 : v0)) < 1e-5);
      corners.add(uv.getX(i) + ',' + uv.getY(i));
    }
    assert.equal(corners.size, 4);
    // Hakone already had a procedural guide. Nikkō's advance board is additional.
    function checkOriginal(fallback: ReturnType<typeof street>) {
      assert.equal(fallback.model('gantry'), undefined);
      assert.equal(fallback.model('linepost'), undefined);
      const print = fallback.sign?.getAttribute('uv');
      let present = false;
      if (print) for (let i = 0; i < print.count; i++) {
        if (Math.abs(print.getX(i) - u0) < 1e-5 && Math.abs(print.getY(i) - v0) < 1e-5) present = true;
      }
      assert.equal(present, track === 0);
    }
    checkOriginal(unloaded);
    for (const mode of ['pixel', 'clean'] as const) {
      setPicture(mode);
      checkOriginal(street(0, 640));
    }
  });
}
