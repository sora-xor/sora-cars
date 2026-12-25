import assert from 'node:assert/strict';
import test from 'node:test';
import { Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { courseDrawing } from '../src/game/drive/course';
import { arcadeCourse, localArcadeCourse } from '../src/game/drive/setup';
import { getPicture, setPicture, type Picture } from '../src/game/three/graphics';
import { steelFootbridge } from '../src/game/three/period-city/footbridge';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { arcadePeriodScenery, createPeriodCityLayout, poseAt } from '../src/game/three/period-city/layout';
import { roadPlantingClear } from '../src/game/three/period-city/planting';
import { buildStreet } from '../src/game/three/period-city/street';

test('the Real footbridge has open rails and stepped access, retaining the three printed plates', () => {
  const original = getPicture(), width = 11;
  const poses = [0, 100].map(p => ({ p, x: 0, y: 0, z: p, width, heading: 0 }));
  const layout = createPeriodCityLayout({ poses, length: 100, circuit: false }, {
    street: { footbridges: [50], guides: [{ p: 20, sign: 2 }] }, districtAt: () => 'forest', groundHeightAt: () => 0,
  });
  const build = (picture: Picture) => {
    setPicture(picture);
    const b = new CityMeshBuilder(0, 50);
    buildStreet(b, layout, 49, 50);
    assert.equal(b.triangles, 0);
    buildStreet(b, layout, 50, 51);
    assert.ok(b.triangles < 5000);
    const pieces = b.finish();
    assert.deepEqual([...pieces.keys()], ['metal', 'sign']);
    return pieces;
  };
  try {
    const old = build('pixel'), real = build('real'), clean = build('clean');
    const signs = real.get('sign')!;
    assert.equal(signs.getAttribute('position').count, 12);
    for (const attribute of ['position', 'uv']) {
      assert.deepEqual(old.get('metal')!.getAttribute(attribute).array, clean.get('metal')!.getAttribute(attribute).array);
      assert.deepEqual(signs.getAttribute(attribute).array, old.get('sign')!.getAttribute(attribute).array);
    }
    const mesh = new Mesh(real.get('metal')!, new MeshBasicMaterial());
    const ray = new Raycaster(new Vector3(), new Vector3(0, 0, 1), 0, 2);
    // Across the centre five metres, count both the pickets and the gaps.
    let posts = 0;
    for (let i = -100; i <= 100; i++) {
      ray.ray.origin.set(i * .025, 6.18, -2);
      if (ray.intersectObject(mesh).length) posts++;
    }
    assert.ok(posts > 15 && posts < 70, `front railing blocked ${posts} of 201 rays`);
    ray.ray.direction.set(0, -1, 0); ray.far = 10;
    for (const side of [-1, 1]) {
      const heights = new Set<number>();
      for (let i = 0; i < 100; i++) {
        ray.ray.origin.set(side * (width + 2.4), 8, 1.35 + i * .1);
        const hit = ray.intersectObject(mesh)[0];
        assert.ok(hit);
        heights.add(Math.round(hit.point.y * 100));
      }
      assert.equal(heights.size, 32);
    }
    mesh.material.dispose();
    for (const pieces of [old, clean, real]) for (const piece of pieces.values()) piece.dispose();
  } finally { setPicture(original); }
});

test('the Yokohama stairs follow the bend and stay outside the guardrails at both road widths', () => {
  for (const drive of [arcadeCourse(1), localArcadeCourse(1)]) {
    const course = { length: drive.finish, circuit: false, poses: courseDrawing(drive) };
    for (const p of arcadePeriodScenery(1, drive.roadRevision).street!.footbridges) {
      const at = poseAt(course, p), b = new CityMeshBuilder(at.x, at.z);
      b.frame(at.x, at.y, at.z, at.heading);
      steelFootbridge(b, course, p, at.width + 3.2, 5.1);
      const mesh = b.finish().get('metal')!, v = mesh.getAttribute('position');
      for (let i = 0; i < v.count; i++) {
        if (v.getY(i) >= at.y + 5.099) continue;
        assert.ok(roadPlantingClear(course, at.x + v.getX(i), at.z + v.getZ(i), 1), `stair or support at ${p} m`);
      }
      mesh.dispose();
    }
  }
});
