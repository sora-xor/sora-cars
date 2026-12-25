import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { addDetailLevels, detailLevels, levelForView } from '../src/game/three/detail-levels';
import { refineDriverSkin } from '../src/game/three/real/driver-surface';
import { dressDriver } from '../src/game/three/real/driver-seat';
import { ACTORS } from '../src/game/three/driver-actors';

const lip = new THREE.Vector3(-.3528, 1.013, -.096);
function patch(tiles = 1, seam = false) {
  const size = .0036 * tiles;
  const g = new THREE.PlaneGeometry(size, size, tiles, tiles).translate(lip.x, lip.y, lip.z);
  // Split the common diagonal into two UV islands, keeping the same skin at each endpoint.
  const surface = seam ? g.toNonIndexed() : g;
  if (seam) surface.setIndex([0, 1, 2, 3, 4, 5]);
  const p = surface.getAttribute('position'), uv = surface.getAttribute('uv');
  const joints: number[] = [], weights: number[] = [];
  for (let i = 0; i < p.count; i++) {
    const left = p.getX(i) < lip.x;
    joints.push(...(left ? [7, 4, 3, 11] : [4, 7, 9, 13]));
    weights.push(...(left ? [16, 8, 5, 3] : [14, 10, 6, 2]).map(v => v / 32));
    if (seam) uv.setX(i, uv.getX(i) * .4 + (i < 3 ? 0 : .6));
  }
  surface.setAttribute('skinIndex', new THREE.Uint8BufferAttribute(joints, 4));
  surface.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weights, 4));
  return surface;
}

test('lip triangles keep their winding and share a midpoint except at a UV seam', () => {
  for (const seam of [false, true]) {
    const g = refineDriverSkin(patch(1, seam)), p = g.getAttribute('position'), uv = g.getAttribute('uv');
    const bones = g.getAttribute('skinIndex'), w = g.getAttribute('skinWeight');
    const midpoints: number[] = [], a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      if (a.fromBufferAttribute(p, i).distanceTo(lip) > 1e-6) continue;
      midpoints.push(i);
      // Shared joints occupy different channels at the endpoints. Keep the four strongest of six.
      const expected = new Map([[7, 26], [4, 22], [9, 6], [3, 5]]);
      for (let k = 0; k < 4; k++) {
        const id = bones.getComponent(i, k);
        assert.ok(Math.abs(w.getComponent(i, k) - expected.get(id)! / 59) < 1e-6);
        assert.ok(expected.delete(id));
      }
    }
    assert.equal(midpoints.length, seam ? 2 : 1);
    if (seam) assert.ok(Math.abs(uv.getX(midpoints[0]!) - uv.getX(midpoints[1]!)) > .5);
    assert.ok(g.drawRange.count <= g.index!.count);
    const sides = new Set<number>();
    let area = 0;
    for (let i = 0; i < g.drawRange.count; i += 3) {
      a.fromBufferAttribute(p, g.index!.getX(i));
      b.fromBufferAttribute(p, g.index!.getX(i+1));
      c.fromBufferAttribute(p, g.index!.getX(i+2));
      if (midpoints.some(id => id === g.index!.getX(i) || id === g.index!.getX(i+1) || id === g.index!.getX(i+2))) {
        sides.add(Math.sign(a.x + b.x + c.x - a.y - b.y - c.y - 3 * (lip.x - lip.y)));
      }
      const twiceArea = b.sub(a).cross(c.sub(a)).z;
      assert.ok(twiceArea > 0);
      area += twiceArea / 2;
    }
    assert.deepEqual(sides, new Set([-1, 1]), 'both neighbours use the split edge');
    assert.ok(Math.abs(area - .0036 ** 2) < 1e-9);
  }
});

test('orbital folds subdivide on both cheeks without moving the fitted corneal aperture', () => {
  for (const side of [-1,1]) {
    const orbit = (up:number,depth=-.024) => patch().translate(.03152*side,.0728+up,depth);
    for (const up of [.009,-.007]) {
      const source=orbit(up), refined=refineDriverSkin(source);
      assert.ok(refined.getAttribute('position').count>source.getAttribute('position').count);
      assert.ok(refined.drawRange.count>source.index!.count);
    }
    for (const source of [orbit(0),orbit(.009,-.07)]) assert.equal(refineDriverSkin(source),source);
  }
});

test('the close surface is cached and retains every original level for distance selection', async () => {
  const source = patch(10);
  assert.ok(await addDetailLevels(source, { lockBorder: true }));
  const old = detailLevels(source)!, original = source.index!.array.slice(), range = { ...source.drawRange };
  const g = refineDriverSkin(source), levels = detailLevels(g)!;
  assert.notEqual(g, source);
  assert.equal(refineDriverSkin(source), g);
  assert.deepEqual(source.index!.array, original);
  assert.deepEqual(source.drawRange, range);
  for (const [key, attribute] of Object.entries(source.attributes)) {
    const refined = g.getAttribute(key);
    assert.equal(refined.array.constructor, attribute.array.constructor);
    assert.deepEqual(refined.array.slice(0, attribute.array.length), attribute.array);
  }
  assert.deepEqual(g.drawRange, { start: 0, count: levels[0]!.count });
  assert.ok(g.drawRange.count > range.count);
  assert.equal(levels.length, old.length + 1);
  assert.deepEqual(g.index!.array.slice(g.drawRange.count), original);
  for (const [i, prev] of old.entries()) {
    assert.equal(levels[i+1]!.count, prev.count);
    assert.equal(levels[i+1]!.start, g.drawRange.count + prev.start);
  }
  g.computeBoundingSphere();
  const mesh = new THREE.Mesh(g), camera = new THREE.PerspectiveCamera(45, 1, .01, 500);
  camera.position.copy(lip).z += 300;
  camera.updateMatrixWorld();
  assert.equal(levelForView(levels, mesh, camera, 1080), levels.at(-1));
});

test('only the named body gets the close surface, including when a seat changes hands', () => {
  const source = patch();
  function car(detailed: boolean) {
    const root = new THREE.Group();
    const body = new THREE.SkinnedMesh(source, new THREE.MeshStandardMaterial());
    body.material.name = 'GenericDriver.body';
    const sleeve = new THREE.SkinnedMesh(source, new THREE.MeshStandardMaterial());
    sleeve.material.name = 'GenericDriver.male_casualsuit01';
    root.add(body,sleeve);
    const rig = dressDriver(root,0,new THREE.Matrix4(),undefined,{value:1},()=>{},detailed);
    return {body,sleeve,rig};
  }
  const a = car(true), b = car(true), distant = car(false);
  a.rig.setDriver(ACTORS.aki);
  assert.notEqual(a.body.geometry,source);
  assert.equal(a.sleeve.geometry,source);
  b.rig.setDriver(ACTORS.toru);
  assert.equal(a.body.geometry,b.body.geometry);
  a.rig.setDriver(-1);
  assert.equal(a.body.geometry,source);
  assert.notEqual(a.body.geometry,b.body.geometry);
  distant.rig.setDriver(ACTORS.ren);
  assert.equal(distant.body.geometry,source);
});
