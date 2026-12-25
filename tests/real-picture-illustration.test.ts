import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { ManagedTextureLoader } from '../src/game/three/asset-texture-loader';
import { createDrivingEffects } from '../src/game/three/driving-effects';
import { getPicture, setPicture } from '../src/game/three/graphics';
import { carsOptions } from '../src/game/three/real/car-layer';
import { startingLens } from '../src/game/three/real/chase';
import { petalWake } from '../src/game/three/real/cherry-wind';
import { REAL_LATE_LAYER } from '../src/game/three/real/late';
import { selectPaintings, storyPalette } from '../src/game/three/real/story-ink';
import { PASS_SUN, projectSunrise } from '../src/game/three/real/sunrise';

test('mountain preparation settles on decode, failure or disposal and ignores a late decode', async () => {
  class FakeLoader extends ManagedTextureLoader {
    complete?: (texture: THREE.Texture<HTMLImageElement>) => void;
    fail?: (error: unknown) => void;
    override load(...args: Parameters<ManagedTextureLoader['load']>) {
      this.complete = args[1];
      this.fail = args[3];
      return new THREE.Texture<HTMLImageElement>();
    }
  }
  for (const outcome of ['decoded', 'failed', 'disposed']) {
    const loader = new FakeLoader();
    let shown = 0;
    const { map, ready } = loader.loadOptional('mountain.webp', () => { shown++; });
    if (outcome === 'decoded') loader.complete!(map);
    else if (outcome === 'failed') loader.fail!(new Error('offline'));
    else map.dispose();
    await ready;
    if (outcome === 'disposed') loader.complete!(map);
    assert.equal(shown, outcome === 'decoded' ? 1 : 0);
    map.dispose();
  }
});

test('each painting has a distinct continuous tonal range with headroom for glare', () => {
  const lut = storyPalette();
  try {
    assert.equal(lut.minFilter, THREE.LinearFilter);
    assert.equal(lut.magFilter, THREE.LinearFilter);
    const { data, width, height, depth } = lut.image;
    assert.equal(height, width);
    assert.equal(depth, width * 13);
    assert.ok(data instanceof Uint8Array);
    const midtones = new Set<string>();
    for (let course = 0; course < depth / width; course++) {
      let last = 0;
      for (let k = 0; k < width; k++) {
        const index = 4 * ((course * width + k) * width * width + k * width + k);
        const rgb = data.slice(index, index + 3);
        assert.equal(data[index + 3], 255);
        const value = .213 * rgb[0]! + .715 * rgb[1]! + .072 * rgb[2]!;
        assert.ok(value > last && value < 250);
        last = value;
        if (k === Math.floor(width / 2)) midtones.add(rgb.join(','));
      }
    }
    assert.equal(midtones.size, 13);
  } finally { lut.dispose(); }
});

test('each illustrated route has its own grade and Tokyo meets at dusk in both directions', () => {
  const choose = (daylight: number) => selectPaintings(new THREE.Vector3(), { route: 'tokyo-1986', daylight });
  const night = choose(0), dusk = choose(.45), dawn = choose(1);
  assert.equal(night.z, 0);
  assert.equal(night.y, dusk.x);
  assert.equal(dusk.z, 0);
  assert.equal(dawn.z, 1);
  assert.equal(dusk.y, dawn.y);
  assert.ok(choose(.449).z > .999 && choose(.451).z < .001);
  assert.deepEqual(choose(.45), dusk);
  const slots = new Set([night.x, dusk.x, dawn.y]);
  const result = new THREE.Vector3();
  for (const courseStyle of [0, 1, 2]) {
    const { x, y, z } = selectPaintings(result, { courseStyle, openRoad: .67 });
    assert.equal(z, .67);
    slots.add(x);
    slots.add(y);
  }
  for (const route of ['kyoto-1986', 'aizu-wakamatsu-1986', 'nara-1986', 'irohazaka-1986']) {
    selectPaintings(result, { route });
    assert.equal(result.x, result.y);
    assert.equal(result.z, 0);
    slots.add(result.x);
  }
  assert.deepEqual(slots, new Set(Array.from({ length: 13 }, (_, i) => i)));
  assert.equal(selectPaintings(result, {}).x, -1);
});

test('sunlight stays on the same bearing as the car travels and disappears behind the camera', () => {
  const camera = new THREE.PerspectiveCamera(55, 1.77, .1, 600);
  const project = (strength: number) => {
    camera.updateMatrixWorld();
    const transform = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    return projectSunrise(new THREE.Vector4(), transform, strength);
  };
  camera.lookAt(PASS_SUN);
  const centered = project(.8);
  assert.ok(Math.abs(centered.x - .5) + Math.abs(centered.y - .5) < 1e-6);
  assert.equal(centered.z, .8);
  camera.position.set(200, 4, 613);
  assert.deepEqual(project(.8), centered);
  assert.equal(project(0).z, 0);
  camera.rotateY(Math.PI);
  assert.equal(project(.8).z, 0);
});

test('petals lift in two trails behind a passing car and settle beyond its wake', () => {
  const car = { p: 100, lateral: 1, speed: 39 };
  const p = car.p - 1.9 - 19 / 3;
  for (const side of [-1, 1]) {
    const x = car.lateral + side * (.78 + .68 / 3);
    assert.ok(Math.abs(petalWake([car], p, x) - 1) < 1e-6);
    assert.equal(petalWake([car], 101, x), 0);
    assert.equal(petalWake([car], 76, x), 0);
    assert.equal(petalWake([{ ...car, speed: 0 }], p, x), 0);
    assert.equal(petalWake([{ ...car, retired: true }], p, x), 0);
  }
  assert.equal(petalWake([car], p, 6), 0);
});

test('the opening tracks the whole grille from either starting lane as it crosses the grid', () => {
  for (const style of [0, 1, 2]) for (const side of [1, -1]) for (const t of [0, .25, .5, .75, 1]) {
    const lens = startingLens(style, t);
    const camera = new THREE.PerspectiveCamera(lens.fov, 1.36, .1, 600);
    camera.position.set(side * lens.offset, lens.height, lens.distance);
    camera.lookAt(side * lens.pan, lens.aim, 0);
    camera.updateMatrixWorld();
    const lateral = (style === 1 ? 2.125 : 1.625) * side;
    for (const x of [-.87, .87]) for (const y of [.14, 1.05]) {
      const point = new THREE.Vector3(lateral + x, y, 2.1).project(camera);
      assert.ok(Math.abs(point.x) < 1 && Math.abs(point.y) < 1 && point.z < 1,
        JSON.stringify({style, side, t, point}));
    }
  }
});

test('the tyre fans share live contacts, hide on a dry road or with reduced motion, and reset on seek', () => {
  const saved = getPicture(), prev = carsOptions.plume;
  setPicture('real');
  carsOptions.plume = 1;
  const scene = new THREE.Scene(), effects = createDrivingEffects(scene);
  const car = { rearTyres: [new THREE.Vector3(-.7, 0, -1), new THREE.Vector3(.7, 0, -1)],
    heading: 0, braking: false, speed: 32, slip: 0, visible: true };
  try {
    const drops = scene.getObjectByName('Rear tyre droplets') as THREE.Mesh;
    const mist = drops.parent as THREE.Mesh;
    assert.ok(drops.layers.isEnabled(REAL_LATE_LAYER));
    for (const attribute of ['motion','particleBirth','origin']) {
      assert.equal(drops.geometry.getAttribute(attribute), mist.geometry.getAttribute(attribute));
    }
    effects.setPainted(false);
    effects.setRealSpray(true, new THREE.Color(), .5, 0, 1, 0);
    effects.update([car], 1, false, false, 0);
    assert.equal(drops.visible, false);
    effects.update([car], 2, false, false, 1);
    assert.equal(drops.visible, true);
    const m = drops.geometry.getAttribute('motion');
    const sides = Array.from({ length: m.count }, (_, i) => m.getY(i)).filter(Boolean);
    assert.deepEqual(sides.sort(), [-1, 1]);
    effects.update([car], 2.1, false, true, 1);
    assert.equal(drops.visible, false);
    effects.update([], 1.8, false, false, 1);
    assert.equal(drops.visible, false);
    effects.setRealSpray(false, new THREE.Color(), 0);
    effects.update([car], 2.4, false, false, 1);
    assert.equal(drops.visible, false);
  } finally {
    effects.dispose(); setPicture(saved); carsOptions.plume = prev;
  }
});
