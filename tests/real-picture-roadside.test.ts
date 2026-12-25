import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Color, PerspectiveCamera, Vector3 } from 'three';
import { getPicture, setPicture } from '../src/game/three/graphics';
import { parkedCar } from '../src/game/three/period-city/buildings';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { buildStreetTree, natureOptions, natureUniforms, updateRealNature } from '../src/game/three/real/nature-trees';

test('bark and needles take the live woodland setting independently of rain', () => {
  const camera = new PerspectiveCamera();
  const initial = natureOptions.woodland!, weather = natureUniforms.natureWet.value;
  const tick = (wet: number) => updateRealNature(0, camera, [], new Color(), 0, wet);
  try {
    for (const [amount, expected] of [[0, 0], [.43, .43], [1.2, 1]] as const) {
      natureOptions.woodland = amount;
      tick(.68);
      assert.equal(natureUniforms.natureWoodland.value, expected);
      assert.equal(natureUniforms.natureWet.value, .68);
    }
  } finally {
    natureOptions.woodland = initial;
    tick(weather);
  }
});

test('near sugi have exposed buttress roots within the original roadside envelope', () => {
  for (const variant of [0, 1]) for (const seed of [3, 7, 19, 71]) {
    const { bark, leaves } = buildStreetTree('sugi', seed, 0, variant);
    try {
      const p = bark.getAttribute('position');
      let tips = 0, shoulders = 0;
      for (let i = 0; i < p.count; i++) {
        const y = p.getY(i);
        if (y > 1.5) continue;
        const r = Math.hypot(p.getX(i), p.getZ(i));
        assert.ok(r <= .9);
        if (y < 0 && r > (variant ? .54 : .68)) tips++;
        if (y > .08 && y < .42 && r > (variant ? .37 : .49)) shoulders++;
      }
      assert.ok(tips >= 4 && shoulders >= 4, 'roots taper into the ground');
    } finally {
      bark.dispose();
      leaves.dispose();
    }
  }
});

test('forecourt silhouettes share a clearance and one street material, with the original pixel body retained', t => {
  const initial = getPicture();
  t.after(() => setPicture(initial));
  for (const picture of ['real', 'pixel'] as const) {
    setPicture(picture);
    const silhouettes = new Set<string>();
    for (const variant of [0, 1, 2, 3, 4, 5]) {
      const b = new CityMeshBuilder(0, 0);
      const paint = new Color('#795842'), original = paint.clone();
      b.frame(0, 0, 0, 0);
      parkedCar(b, 0, 0, paint, variant);
      assert.ok(paint.equals(original));
      const meshes = b.finish();
      assert.deepEqual([...meshes.keys()], ['metal']);
      const geometry = meshes.get('metal')!;
      geometry.computeBoundingBox();
      const { min, max } = geometry.boundingBox!;
      assert.ok(min.x >= -.88 && max.x <= .88 && min.y >= 0 && max.y < 1.53);
      assert.ok(min.z >= -.041 && max.z <= 4.441);
      const p = geometry.getAttribute('position');
      assert.ok(p.array.every(Number.isFinite));
      const point = new Vector3();
      for (let i = 0; i < p.count; i++) {
        point.fromBufferAttribute(p, i);
        if (point.y > 1.3 && point.z < 2) silhouettes.add(point.z.toFixed(2) + '/' + point.y.toFixed(2));
      }
      assert.ok(b.triangles <= 360, 'bound geometry cost in a full car park');
      geometry.dispose();
    }
    assert.ok(picture === 'real' ? silhouettes.size >= 6 : silhouettes.size === 1);
  }
});
