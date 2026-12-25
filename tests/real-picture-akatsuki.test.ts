import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as THREE from 'three';
import { courseDrawing } from '../src/game/drive/course';
import { arcadeCourse, localArcadeCourse } from '../src/game/drive/setup';
import { getPicture, setPicture } from '../src/game/three/graphics';
import { Akatsuki, hasBridgeGuides } from '../src/game/three/period-city/akatsuki';
import { decodeModel } from '../src/game/three/period-city/baked-model';
import { BEACON_STRIDE } from '../src/game/three/period-city/far-lights';
import { CityMeshBuilder, WALL_LAMP_STRIDE } from '../src/game/three/period-city/geometry';
import { arcadePeriodScenery, createPeriodCityLayout, poseAt } from '../src/game/three/period-city/layout';
import { illustratedPort } from '../src/game/three/period-city/port-fronts';
import { guideIndex, signPrint, STREET_PRINT_SCALE } from '../src/game/three/period-city/signs';
import { buildStreet } from '../src/game/three/period-city/street';
import { REAL_BRIDGE_GUIDE, realSignShader, type CityUniformSet, type RealShader } from '../src/game/three/real/city';

async function assembly() {
  const bytes = await readFile(new URL('../public/assets/models/akatsuki/akatsuki.glb', import.meta.url));
  const shape = await decodeModel(new Uint8Array(bytes).buffer);
  shape.computeBoundingBox();
  return shape;
}

test('Akatsuki clears the 5.10 m soffit and both destination plates stand just ahead of their steel backing', async t => {
  const shape = await assembly(), material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  t.after(() => { shape.dispose(); material.dispose(); });
  assert.ok(shape.index && shape.index.count > 0 && shape.index.count / 3 < 16000);
  assert.equal(shape.groups.length, 0);
  const { position, normal, color, _finish: finish } = shape.attributes;
  for (const attr of [position, normal, color, finish]) {
    assert.equal(attr.count, position.count);
    assert.ok(attr.array.every(Number.isFinite));
  }
  const { min, max } = shape.boundingBox!;
  assert.ok(min.x > -6.95 && min.x < -6.49 && max.x > 6.49 && max.x < 6.95);
  assert.ok(min.y >= 5.10 && min.y < 5.20 && max.y > 8.9 && max.y < 9.4);
  assert.ok(min.z < -2.1 && min.z > -2.5 && max.z > 1.3 && max.z < 1.6);
  const mesh = new THREE.Mesh(shape, material);
  const ray = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0, 0, 1));
  for (const side of [-1, 1]) {
    for (const dx of [-1.95, 0, 1.95]) {
      ray.ray.origin.set(side * 2.19 + dx, 5.807, -4);
      const hit = ray.intersectObject(mesh)[0];
      assert.ok(hit && hit.point.z > -1.646 && hit.point.z < -1.61);
    }
    // Only the driver's left aperture in each three-lens head is lit.
    for (const offset of [-.487, 0, .487]) {
      ray.ray.origin.set(side * 5.57 + offset, 5.88, -4);
      const hit = ray.intersectObject(mesh)[0];
      assert.ok(hit?.face);
      assert.equal(finish.getZ(hit.face.a) > 0, offset > 0);
    }
  }
});

for (const drive of [localArcadeCourse(1), arcadeCourse(1)]) {
  test('Both bridges share one assembly and follow their own grade and heading on ' + (drive.roadRevision ?? 'Harbor Run'), async t => {
    const previous = getPicture();
    t.after(() => setPicture(previous));
    setPicture('real');
    const course = { length: drive.finish, circuit: false, poses: courseDrawing(drive) };
    const options = illustratedPort(arcadePeriodScenery(1, drive.roadRevision, drive.periodWidths));
    const city = createPeriodCityLayout(course, { ...options, real: true, groundHeightAt: () => 0 });
    assert.ok(hasBridgeGuides(city));
    assert.equal(city.street.footbridges.length, 2);
    assert.ok(!hasBridgeGuides({ ...city, street: { ...city.street, guides: [] } }));
    const shape = await assembly();
    let releases = 0;
    shape.addEventListener('dispose', () => releases++);
    const kit = new Akatsuki({ value: 1 }, async () => shape);
    await kit.ready;
    for (const p of city.street.footbridges) {
      const at = poseAt(course, p), chunk = new THREE.Group();
      const b = new CityMeshBuilder(at.x - 35, at.z + 72);
      chunk.position.set(b.originX, 0, b.originZ);
      kit.attach(b, chunk);
      buildStreet(b, city, p - .001, p);
      assert.equal(chunk.children.length, 0, 'the preceding chunk does not own the bridge');
      buildStreet(b, city, p, p + .001);
      assert.equal(chunk.children.length, 1);
      const mesh = chunk.children[0];
      assert.ok(mesh instanceof THREE.InstancedMesh && mesh.count === 1 && mesh.geometry === shape);
      assert.ok(mesh.userData.sharedGeometry && mesh.castShadow && mesh.receiveShadow && !Array.isArray(mesh.material));
      const parts = b.finish(), signs = parts.get('sign')!, metal = parts.get('metal')!;
      t.after(() => { for (const g of parts.values()) g.dispose(); });
      assert.equal(b.triangles, (shape.index!.count + signs.index!.count + metal.index!.count) / 3);
      const matrix = new THREE.Matrix4();
      chunk.updateMatrixWorld(true);
      mesh.getMatrixAt(0, matrix);
      matrix.premultiply(mesh.matrixWorld);
      const expected = new THREE.Matrix4().makeRotationY(at.heading).setPosition(at.x, at.y, at.z);
      matrix.elements.forEach((v, i) => assert.ok(Math.abs(v - expected.elements[i]) < 1e-5));

      // The second crossing climbs. Compare its fitted parts with the
      // existing level deck's lowest clearance over the rising carriageway.
      const deck = 5.10 + at.y - Math.max(poseAt(course, p - 1.3).y, poseAt(course, p + 1.3).y);
      const pos = shape.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        if (pos.getY(i) < 5.2)
          assert.ok(pos.getY(i) + at.y - poseAt(course, p + pos.getZ(i)).y >= deck);
      }
      const { position, normal, color, uv } = signs.attributes;
      assert.equal(position.count, 8, 'the two faces replace all three original plates');
      const atlas = signPrint('guide', guideIndex('山下公園'));
      const inverse = expected.clone().invert();
      const local = (i: number) => new THREE.Vector3().fromBufferAttribute(position, i).add(chunk.position).applyMatrix4(inverse);
      assert.equal(b.wallLamps.length, 2 * WALL_LAMP_STRIDE);
      assert.equal(b.beacons.length, 4 * BEACON_STRIDE);
      for (const side of [1, -1]) {
        const i = side === 1 ? 0 : 4;
        const low = local(i), high = local(i + 2);
        assert.ok(low.distanceTo(new THREE.Vector3(side * 2.19 + 2.088, 5.219, -1.646)) < 1e-4);
        assert.ok(high.distanceTo(new THREE.Vector3(side * 2.19 - 2.088, 6.395, -1.646)) < 1e-4);
        assert.ok(new THREE.Vector3().fromBufferAttribute(normal, i).transformDirection(inverse).z < -.999);
        assert.deepEqual(new THREE.Vector3().fromBufferAttribute(color, i).toArray(), REAL_BRIDGE_GUIDE.map(Math.fround));
        // The first destination is on the driver's left. Inset the
        // original border and keep both language lines inside one row.
        const u = (j: number) => (uv.getX(j) - atlas[0]) / (atlas[2] - atlas[0]);
        const v = (j: number) => (uv.getY(j) - atlas[1]) / (atlas[3] - atlas[1]);
        assert.ok(u(i) > .025 && u(i) < .06 && u(i + 2) > .94 && u(i + 2) < .975);
        assert.ok(side === 1 ? v(i) > .5 && v(i + 2) > .92 && v(i + 2) < 1 : v(i) > 0 && v(i) < .08 && v(i + 2) < .5);
        assert.ok(v(i + 2) - v(i) > .41);
        const lamp = new THREE.Vector3(side * 6.49, 8.72, -.455).applyMatrix4(matrix);
        const offset = side === 1 ? 0 : WALL_LAMP_STRIDE;
        assert.ok(lamp.distanceTo(new THREE.Vector3().fromArray(b.wallLamps, offset)) < 1e-4);
        assert.equal(b.wallLamps[offset + 4], p);
        const lens = new THREE.Vector3(side * 5.57 + .487, 5.88, -2.037).applyMatrix4(matrix).sub(chunk.position);
        assert.ok(lens.distanceTo(new THREE.Vector3().fromArray(b.beacons, (side === 1 ? 1 : 3) * BEACON_STRIDE)) < 1e-4);
      }
      mesh.dispose();
      assert.equal(releases, 0);
    }
    kit.dispose();
    assert.equal(releases, 1);
  });
}

test('The guide lighting recovers the original half-cell before measuring the distance from the battens', () => {
  const { vertexShader, fragmentShader } = THREE.ShaderLib.standard;
  const shader: RealShader = { uniforms: {}, vertexShader, fragmentShader };
  realSignShader(shader, { signs: { value: 1 } } as CityUniformSet);
  const scale = /1\. - \(1\. - vMapUv\.y\) \/ ([\d.]+)/.exec(shader.fragmentShader);
  assert.ok(scale && Math.abs(Number(scale[1]) - STREET_PRINT_SCALE) < 1e-7);
  assert.match(shader.fragmentShader, /float down = fract\(2\. .* - printUv\.y\)/);
});

test('Narrow, unready or failed bridges retain the original plates and omit the new lights', async t => {
  const previous = getPicture();
  t.after(() => setPicture(previous));
  setPicture('real');
  const warning = t.mock.method(console, 'warn', () => {});
  const fallback = (kit: Akatsuki, width: number) => {
    const poses = [0, 100].map(p => ({ p, x: 0, y: 0, z: p, width, heading: 0 }));
    const layout = createPeriodCityLayout({ length: 100, circuit: false, poses }, {
      street: { footbridges: [50], guides: [{ p: 20, sign: 2 }] }, districtAt: () => 'forest', groundHeightAt: () => 0,
    });
    assert.equal(hasBridgeGuides(layout), width + 3.2 >= 6.95);
    const b = new CityMeshBuilder(0, 50), group = new THREE.Group();
    kit.attach(b, group);
    buildStreet(b, layout, 50, 51);
    assert.equal(group.children.length, 0);
    assert.equal(b.wallLamps.length + b.beacons.length, 0);
    const parts = b.finish();
    assert.equal(parts.get('sign')!.attributes.position.count, 12);
    for (const g of parts.values()) g.dispose();
  };
  const kit = new Akatsuki({ value: 1 }, async () => new THREE.BoxGeometry());
  fallback(kit, 6);
  await kit.ready;
  fallback(kit, 3.74);
  const b = new CityMeshBuilder(0, 0), group = new THREE.Group();
  kit.attach(b, group);
  kit.dispose();
  assert.equal(b.bridgeModel?.(9.2, 50, 2), false, 'an old builder cannot revive the disposed geometry');
  const failed = new Akatsuki({ value: 1 }, async () => { throw Error('unavailable'); });
  await failed.ready;
  fallback(failed, 6);
  failed.dispose();
  assert.equal(warning.mock.callCount(), 1);
});

test('Changing courses aborts the request and releases a late decode exactly once', async () => {
  const shape = new THREE.BufferGeometry();
  let releases = 0, request: AbortSignal | undefined;
  shape.addEventListener('dispose', () => releases++);
  const kit = new Akatsuki({ value: 1 }, async signal => { request = signal; return shape; });
  kit.dispose();
  await kit.ready;
  assert.ok(request?.aborted);
  assert.equal(releases, 1);
  const b = new CityMeshBuilder(0, 0);
  kit.attach(b, new THREE.Group());
  assert.equal(b.bridgeModel, undefined);
});
