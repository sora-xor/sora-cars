import assert from 'node:assert/strict';
import test from 'node:test';
import { Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { BEACON_STRIDE } from '../src/game/three/period-city/far-lights';
import { FLORA_STRIDE } from '../src/game/three/period-city/flora';
import { CityMeshBuilder, WALL_PATTERN } from '../src/game/three/period-city/geometry';
import { kiyotakiShrine } from '../src/game/three/period-city/kiyotaki-shrine';

test('Kiyotaki has an open curved gate and two even flights to the shrine', () => {
  const b = new CityMeshBuilder(0, 0);
  kiyotakiShrine(b, false);
  assert.ok(b.triangles <= 6600, `${b.triangles} triangles`);
  const material = new MeshBasicMaterial(), pieces = b.finish();
  const meshes = [...pieces.values()].map(piece => new Mesh(piece, material));
  try {
    for (const piece of pieces.values()) {
      const { min, max } = piece.boundingBox!;
      assert.ok(min.x >= -15 && max.x <= 15 && min.z >= 0 && max.z <= 29);
      assert.ok(piece.getAttribute('normal').array.every(Number.isFinite));
    }
    const hit = (origin: Vector3, dir: Vector3) => {
      const first = new Raycaster(origin, dir.normalize()).intersectObjects(meshes)[0];
      assert.ok(first?.object instanceof Mesh);
      return { piece: first.object.geometry, point: first.point };
    };
    const below = (x: number, y: number, z: number) => hit(new Vector3(x, y, z), new Vector3(0, -1, 0)).point.y;
    const middle = below(0, 11, 3.14);
    for (const x of [-6.88, 6.88]) assert.ok(below(x, 11, 3.14) > middle + .62);
    for (const x of [-1.85, 0, 1.85]) {
      const axis = hit(new Vector3(x, 2.86, -10), new Vector3(0, 0, 1));
      assert.ok(axis.point.z > 9, 'the lower landing is unobstructed');
      for (let i = 0; i < 24; i++) {
        const z = 5.675 + i * .43 + (i >= 12 ? 1.98 : 0);
        assert.ok(Math.abs(below(x, 7, z) - (.86 + .18 * (i + 1))) < .001);
      }
    }
    const eye = new Vector3(-28, 1.6, -20);
    const lantern = hit(eye, new Vector3(-6.77, 2.73, 1.62).sub(eye));
    assert.ok(lantern.piece === pieces.get('lamp'));
    const crest = hit(eye, new Vector3(0, 6.95, 2.65).sub(eye));
    assert.ok(crest.piece === pieces.get('floodlit') && crest.point.z > 2.61);
    assert.ok(below(0, 16, 24) > 12);
  } finally {
    for (const piece of pieces.values()) piece.dispose();
    material.dispose();
  }
});

test('the lanterns and rooted plants keep their places through the seasons', () => {
  const build = (summer: boolean) => {
    const b = new CityMeshBuilder(0, 0);
    b.print = [.13, .53, .75, .89]; b.animation = [.8, 1]; b.pattern = WALL_PATTERN.brick;
    kiyotakiShrine(b, summer);
    assert.deepEqual(b.print, [.13, .53, .75, .89]);
    assert.deepEqual(b.animation, [.8, 1]);
    assert.equal(b.pattern, WALL_PATTERN.brick);
    assert.equal(b.beacons.length, 6 * BEACON_STRIDE);
    assert.ok(b.flora.length > 0 && b.flora.length <= 60 * FLORA_STRIDE);
    const roots = [], shades = [];
    for (let i = 0; i < b.flora.length; i += FLORA_STRIDE) {
      const [x, y, z] = b.flora.slice(i + 1, i + 4);
      assert.ok(Math.abs(x) >= 3 && Math.abs(x) <= 15 && z > 0 && z <= 29);
      roots.push([x, y, z]);
      shades.push(b.flora.slice(i + 6, i + 9));
    }
    return { roots, shades, lights: b.beacons };
  };
  const spring = build(false), summer = build(true);
  assert.deepEqual(spring.roots, summer.roots);
  assert.deepEqual(spring.lights, summer.lights);
  assert.notDeepEqual(spring.shades, summer.shades);
});
