import assert from 'node:assert/strict';
import test from 'node:test';
import { Mesh, MeshBasicMaterial, Raycaster, ShaderLib, Vector3 } from 'three';
import { getPicture, setPicture } from '../src/game/three/graphics';
import { buildCurveMirror, MIRROR_ANCHOR_BIAS, MIRROR_HEIGHT_BIAS } from '../src/game/three/period-city/curve-mirror';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { createPeriodCityLayout } from '../src/game/three/period-city/layout';
import { buildStreet } from '../src/game/three/period-city/street';
import { realMetalShader } from '../src/game/three/real/city';

test('the silver face curves around one centre and the pole stays behind the glass on either side', () => {
  for (const side of [-1, 1] as const) {
    const b = new CityMeshBuilder(300, -600), x = side * 5.3, yaw = side * 1.21;
    b.frame(289, 1032.7, -584, yaw);
    buildCurveMirror(b, x, side);
    const pieces = b.finish();
    assert.deepEqual([...pieces.keys()], ['metal']);
    const geometry = pieces.get('metal')!, position = geometry.getAttribute('position'), colour = geometry.getAttribute('color');
    const mesh = new Mesh(geometry, new MeshBasicMaterial());
    const centre = new Vector3();
    let silver = 0;
    for (let i = 0; i < colour.count; i++) {
      if (colour.getY(i) >= 0) continue;
      const origin = new Vector3(colour.getX(i), -MIRROR_HEIGHT_BIAS - colour.getY(i), colour.getZ(i));
      if (!silver++) centre.copy(origin);
      assert.ok(centre.equals(origin));
      const r = new Vector3().fromBufferAttribute(position, i).distanceTo(centre);
      assert.ok(Math.abs(r - 1.06) < .001, 'projected normal follows the sphere in chunk space');
    }
    assert.ok(silver > 0 && silver < colour.count);
    const vertical = new Vector3(0, 1, 0);
    const face = new Vector3(-side * .55, -.08, -1).normalize().applyAxisAngle(vertical, yaw);
    const right = vertical.cross(face).normalize(), up = face.clone().cross(right);
    const probe = (u: number, v: number) => {
      const eye = centre.clone().addScaledVector(face, 3).addScaledVector(right, u).addScaledVector(up, v);
      const hit = new Raycaster(eye, face.clone().negate()).intersectObject(mesh)[0];
      assert.ok(hit?.face && colour.getY(hit.face.a) < -1024, 'unobstructed mirror');
      return hit.distance;
    };
    const centreDistance = probe(.003, .001);
    for (const sign of [-1, 1]) {
      assert.ok(probe(.01, sign * .32) > centreDistance + .04);
      assert.ok(probe(sign * .32, .01) > centreDistance + .04);
    }
    geometry.dispose(); mesh.material.dispose();
  }
});

test('an Iroha mirror fades as one fitting without hiding the next item in the metal batch', () => {
  const b = new CityMeshBuilder(275, -710);
  b.frame(285, 740, -700, 1.34);
  const base = b.world(new Vector3(-5.3, 0, 0));
  buildCurveMirror(b, -5.3, -1, true);
  b.front('metal', 1, 2, 1, 2, 0);
  const metal = b.finish().get('metal')!, uv = metal.getAttribute('uv');
  for (let i = 0; i < uv.count - 4; i++) {
    assert.ok(Math.abs(uv.getX(i) - MIRROR_ANCHOR_BIAS + b.originX - base.x) < .001);
    assert.ok(Math.abs(uv.getY(i) + b.originZ - base.z) < .001);
  }
  assert.ok(Math.abs(uv.getX(uv.count - 1)) < 10);
  metal.dispose();
});

test('only the Real hairpin sends a sphere centre to the city metal shader', () => {
  const original = getPicture();
  const poses = [0, 35, 50, 65, 100].map(p => ({
    p, x: 0, y: 0, z: p, width: 4, heading: Math.max(-.85, Math.min(.85, (p - 50) * .85 / 15)),
  }));
  const layout = createPeriodCityLayout({ length: 100, poses, circuit: false }, {
    districtAt: () => 'forest', groundHeightAt: () => 0, street: { guides: [], footbridges: [], litter: [[0, 100]] },
  });
  try {
    for (const picture of ['pixel', 'real', 'clean'] as const) {
      setPicture(picture);
      const b = new CityMeshBuilder(0, 0);
      buildStreet(b, layout, 50, 51);
      const pieces = b.finish(), metal = pieces.get('metal')!;
      assert.equal(metal.getAttribute('color').array.some(n => n < -1024), picture === 'real');
      for (const piece of pieces.values()) piece.dispose();
    }
  } finally { setPicture(original); }
  const { vertexShader, fragmentShader } = ShaderLib.standard;
  const shader = { vertexShader, fragmentShader, uniforms: {} };
  realMetalShader(shader);
  assert.match(shader.vertexShader, /if \(color\.g < -1024\.\)[^}]*objectNormal = normalize\(position - rcCentre\)/);
  assert.match(shader.fragmentShader, /if \(vColor\.g < -1024\.\)[^}]*reflect\(-normalize\(vViewPosition\), normal\)[^}]*rcGlossOut = 0\./);
});
