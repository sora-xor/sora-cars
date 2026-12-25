import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { RealHalos } from '../src/game/three/real/light-halos';
import { streetGlass, streetLampGeometry } from '../src/game/three/real/street-lamp';
import bowl from '../src/game/three/real/rosen.json';
import { STREET_LAMP } from '../src/game/three/world-gi';

test('Kyoto panes face the approach between bronze stiles on the same batched light axis', () => {
  const { housing, lens } = streetLampGeometry(true);
  const material = new THREE.MeshBasicMaterial();
  const glass = new THREE.Mesh(lens, material), metal = new THREE.Mesh(housing, material);
  try {
    const eye = new THREE.Vector3(0, STREET_LAMP.headHeight, -STREET_LAMP.arm);
    lens.computeBoundingBox();
    assert.ok(lens.boundingBox!.getCenter(new THREE.Vector3()).distanceTo(eye) < 1e-5);
    for (let i = 0; i < 6; i++) {
      const a = (i + .5) * Math.PI / 3;
      const toward = new THREE.Vector3(-Math.sin(a), 0, -Math.cos(a));
      const ray = new THREE.Raycaster(eye.clone().addScaledVector(toward, -1), toward);
      assert.ok(ray.intersectObject(glass).length > 0);
      assert.ok((ray.intersectObject(metal)[0]?.distance ?? Infinity) > 1);
    }
    assert.equal(housing.getAttribute('color').count, housing.getAttribute('position').count);
    const uv = lens.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) assert.ok(uv.getY(i) <= 1, 'the bronze lantern bypasses the glass bake');
    assert.ok((housing.index!.count + lens.index!.count) / 3 <= 500);
  } finally {
    housing.dispose(); lens.dispose(); material.dispose();
  }
});

test('the prismatic road bowl concentrates light near the arc without gaining power across its actual surface', () => {
  const { housing, lens } = streetLampGeometry();
  const material = new THREE.MeshStandardMaterial();
  streetGlass(material);
  const map = material.emissiveMap as THREE.DataTexture;
  try {
    assert.equal(map.format, THREE.RedFormat);
    assert.equal(map.wrapS, THREE.MirroredRepeatWrapping);
    assert.ok(map.generateMipmaps && map.minFilter === THREE.LinearMipmapLinearFilter);
    const { width, height, data } = map.image;
    assert.ok(data instanceof Uint8Array);
    assert.equal(data.length, width * height);
    assert.ok(data.length <= 8192);
    // The two axes see different parts of the tube. Measure each ring
    // around the glass, including the brightest and darkest directions.
    const rings = Array.from({ length: height }, (_, row) =>
      data.subarray(row * width, (row + 1) * width).reduce((a, b) => a + b, 0) / (width * bowl.unity));
    assert.ok(rings[0]! > 1.8, 'bright arc at the bottom');
    assert.ok(rings.at(-1)! < .4, 'dark compression seal');
    const rises = rings.filter((gain, i) => i > 0 && gain > rings[i - 1]! + .5);
    assert.ok(rises.length >= 8, 'the shallow prism ramps separate from their steep returns');

    // The three rings have unequal surface area. Sample barycentrically
    // on each triangle and integrate over the actual elliptical bowl.
    const positions = lens.getAttribute('position'), uv = lens.getAttribute('uv'), index = lens.index!;
    let area = 0, sum = 0;
    const steps = 32;
    const point = (id: number) => new THREE.Vector3().fromBufferAttribute(positions, id);
    for (let k = 0; k < index.count; k += 3) {
      const i = index.getX(k), j = index.getX(k + 1), l = index.getX(k + 2);
      const weight = new THREE.Triangle(point(i), point(j), point(l)).getArea();
      for (let a = 0; a < steps; a++) for (let b = 0; b < steps - a; b++) {
        const u = (a + 1 / 3) / steps, v = (b + 1 / 3) / steps;
        const angle = (1 - u - v) * uv.getX(i) + u * uv.getX(j) + v * uv.getX(l);
        const radial = (1 - u - v) * uv.getY(i) + u * uv.getY(j) + v * uv.getY(l) - 2;
        assert.ok(angle >= 0 && angle < 4 && radial >= 0 && radial < 1);
        const quarter = 1 - Math.abs(angle % 2 - 1);
        const x = Math.min(width - 1, Math.floor(width * quarter)), y = Math.floor(height * radial);
        sum += weight * data[x + width * y]!;
        area += weight;
      }
    }
    assert.ok(Math.abs(sum / (area * bowl.unity) - 1) < .02);
  } finally {
    map.dispose(); material.dispose(); lens.dispose(); housing.dispose();
  }
});

test('the curved glass stays visible below the rim and aligned to the lamp emitting the road light', () => {
  const { housing, lens } = streetLampGeometry();
  const axis = new THREE.Vector3(0, STREET_LAMP.headHeight, -STREET_LAMP.arm);
  lens.computeBoundingBox();
  assert.ok(lens.boundingBox!.containsPoint(axis));
  const hit = (mesh: THREE.BufferGeometry, x: number) => {
    const ray = new THREE.Raycaster(new THREE.Vector3(x, 0, axis.z), new THREE.Vector3(0, 1, 0));
    const object = new THREE.Mesh(mesh, new THREE.MeshBasicMaterial());
    const point = ray.intersectObject(object)[0]?.point;
    object.material.dispose();
    return point?.y;
  };
  const centre = hit(lens, 0)!, edge = hit(lens, .155)!, rim = hit(housing, .21)!;
  assert.ok(centre + .038 < edge && edge < rim && rim < 6.7);
  assert.equal(hit(housing, 0), undefined, 'no metal over the light aperture');
  assert.equal(housing.getAttribute('color').count, housing.getAttribute('position').count);
  assert.ok((housing.index!.count + lens.index!.count) / 3 <= 500);
  housing.dispose(); lens.dispose();
});

test('only the distant core gives way to the resolved lamp, leaving atmospheric scatter in place', () => {
  const halos = new RealHalos(), shader = halos.mesh.material as THREE.ShaderMaterial;
  assert.match(shader.vertexShader, /vUnresolved = 1\. - smoothstep\(3\., 8\., 0\.400 \/ pixelMetres\)/);
  assert.match(shader.fragmentShader, /haloCore \* vUnresolved/);
  assert.match(shader.fragmentShader, /hot \* lens \+ haloColour \* shell \* haloGain/);
  halos.dispose();
});
