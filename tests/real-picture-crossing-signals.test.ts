import assert from 'node:assert/strict';
import test from 'node:test';
import { Color, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { getPicture, setPicture, type Picture } from '../src/game/three/graphics';
import { crossingSignals, STOP_FIGURE, STOP_GLASS } from '../src/game/three/period-city/crossing-signals';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { createPeriodCityLayout } from '../src/game/three/period-city/layout';
import { buildStreet, streetCrossings } from '../src/game/three/period-city/street';

test('from Nara to Tokyo the two signal heads stay separate with round green lamps on the driver’s left', () => {
  for (const width of [2.5, 3, 3.5, 6, 12]) {
    const b = new CityMeshBuilder(0, 0);
    const animation: [number, number] = [.42, 1];
    b.animation = animation;
    crossingSignals(b, width);
    assert.equal(b.animation, animation);
    assert.ok(b.triangles < 1800);
    const pieces = b.finish();
    assert.deepEqual([...pieces.keys()], ['metal', 'lamp']);
    const material = new MeshBasicMaterial();
    const lamps = new Mesh(pieces.get('lamp')!, material), metal = new Mesh(pieces.get('metal')!, material);
    const uv = lamps.geometry.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) assert.equal(uv.getY(i), 3, 'steady in daylight and at night');
    const aspect = (x: number, y: number) => {
      const ray = new Raycaster(new Vector3(x, y, -10), new Vector3(0, 0, 1));
      const hit = ray.intersectObjects<Mesh>([lamps, metal])[0];
      assert.ok(hit?.face);
      const colour = hit.object.geometry.getAttribute('color');
      return new Color().fromBufferAttribute(colour, hit.face.a).getHexString();
    };
    const p = lamps.geometry.getAttribute('position'), centres = new Set<number>();
    for (let i = 0; i < p.count; i++) if (p.getZ(i) < -1.397) centres.add(p.getX(i));
    assert.equal(centres.size, 2);
    const [right, left] = [...centres].sort((a, c) => a - c);
    assert.ok(left! - right! > 2);
    if (width >= 3.5) {
      assert.ok(Math.abs(left! - (width + 1 - 2.6 + .42)) < .001);
      assert.ok(Math.abs(right! - (-width - 1 + 4.2 + .42)) < .001);
    }
    for (const x of centres) {
      assert.equal(aspect(x + .01, 5.11), '3cf0a0');
      assert.equal(aspect(x - .41, 5.11), '4a3a18');
      assert.equal(aspect(x - .83, 5.11), '40141a');
      assert.equal(aspect(x + .124, 5.12 - .124), '171c21', 'the old square corner lies on the rubber seal');
    }
    for (const mesh of [metal, lamps]) {
      const pos = mesh.geometry.getAttribute('position');
      for (let i = 0; i < pos.count; i++) {
        if (pos.getY(i) > 4.8) continue;
        assert.ok(Math.abs(pos.getX(i)) > width + .67 && pos.getZ(i) < -.5, 'fixtures clear the road and zebra');
      }
    }
    for (const side of [-1, 1]) {
      const ray = new Raycaster(new Vector3(0, 3, -.82), new Vector3(side, 0, 0));
      assert.equal(ray.intersectObjects([metal, lamps])[0]?.object, lamps, 'red figure faces the opposite kerb');
      // A filament head: the whole glass is lit red round a clear white figure. A red figure on black is an LED's.
      const colourAt = (y: number, z: number) => {
        const hit = new Raycaster(new Vector3(0, y, z), new Vector3(side, 0, 0)).intersectObjects<Mesh>([metal, lamps])[0]!;
        return [hit.object, new Color().fromBufferAttribute(hit.object.geometry.getAttribute('color'), hit.face!.a).getHexString()] as const;
      };
      assert.deepEqual(colourAt(3, -.82), [lamps, new Color(STOP_FIGURE).getHexString()]);
      for (const [y, z] of [[2.89, -.94], [3.11, -.94], [2.89, -.70], [3.11, -.70]] as const)
        assert.deepEqual(colourAt(y, z), [lamps, new Color(STOP_GLASS).getHexString()]);
      assert.equal(colourAt(2.64, -.82)[0], metal, 'the walking aspect stays unlit');
    }
    material.dispose(); lamps.geometry.dispose(); metal.geometry.dispose();
  }
});

test('the crossing still belongs to one street chunk and only Real leaves the paint to the road shader', () => {
  const previous = getPicture();
  const course = { length: 200, circuit: false, poses: [0, 200].map(p => ({ p, x: 0, z: p, y: 0, width: 6, heading: 0 })) };
  const layout = createPeriodCityLayout(course, { districtAt: () => 'town', groundHeightAt: () => 0 });
  const p = streetCrossings(layout)[0]!;
  const build = (picture: Picture) => {
    setPicture(picture);
    const b = new CityMeshBuilder(0, p);
    buildStreet(b, layout, p - .5, p);
    assert.equal(b.triangles, 0);
    buildStreet(b, layout, p, p + .5);
    return b.finish();
  };
  try {
    const pixel = build('pixel'), real = build('real'), clean = build('clean');
    assert.deepEqual([...real.keys()], ['metal', 'lamp']);
    assert.ok(pixel.has('wall'));
    for (const [key, mesh] of pixel) {
      assert.deepEqual(mesh.getAttribute('position').array, clean.get(key)!.getAttribute('position').array);
    }
    for (const set of [pixel, clean, real]) for (const mesh of set.values()) mesh.dispose();
  } finally { setPicture(previous); }
});
