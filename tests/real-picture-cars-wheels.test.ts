import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as THREE from 'three';
import { emblemMarkAt } from '../src/game/three/pixel-art/cars';
import { detailLevels } from '../src/game/three/detail-levels';
import { ALLOY_ALPHA, BRAKE_ALPHA, RUBBER_ALPHA, WheelExposure, wheelExposure, wheelSweep } from '../src/game/three/real/wheel-exposure';
import { enamelLight, lensLighting } from '../src/game/three/real/car-enamel';
import { realFrame } from '../src/game/three/real/frame';
import { brakeFinish, discFinish, garageRimFinish, loadCoupeWheels, wheelFinish } from '../src/game/three/real/car-wheels';

test('a partial install keeps the original wheel pair and a fleet shares the replacement meshes', async t => {
  const paths: string[] = [];
  t.mock.method(console, 'warn', () => {});
  t.mock.method(globalThis, 'fetch', async (path: string, init?: RequestInit) => {
    assert.equal(init?.cache, 'no-cache', 'the unversioned rim and tyre should revalidate on a warm reload');
    paths.push(path);
    if (path.startsWith('/old/') && path.endsWith('alloy.glb')) return new Response(null, { status: 404 });
    const file = new URL('../public' + path.replace('/old/', '/'), import.meta.url);
    return new Response(new Uint8Array(await readFile(file)));
  });
  assert.equal(await loadCoupeWheels('/old/'), undefined);
  const [pair, other] = await Promise.all([loadCoupeWheels('/'), loadCoupeWheels('/')]);
  assert.ok(pair);
  assert.equal(pair, other);
  assert.deepEqual(paths.filter(path => path.startsWith('/assets')).sort(),
    ['/assets/models/komachi/alloy.glb', '/assets/models/komachi/radial.glb']);

  const { radial, alloy } = pair;
  for (const part of [radial, alloy]) {
    const levels = detailLevels(part)!;
    assert.ok(levels.length >= 2 && levels.at(-1)!.count <= levels[0]!.count * .6);
    for (const name of ['normal', 'color', '_finish']) {
      const attribute = part.getAttribute(name);
      assert.equal(attribute.count, part.getAttribute('position').count);
      assert.ok(attribute.array.every(Number.isFinite));
    }
  }
  assert.ok(Math.abs(pair.radius - .3075) < .0005);
  assert.ok(Math.abs(radial.boundingBox!.getSize(new THREE.Vector3()).x - .195) < .002);
  // Eight cast spokes with clear sightlines to the disc between them.
  const material = new THREE.MeshBasicMaterial();
  const rim = new THREE.Mesh(alloy, material);
  const hit = (angle: number) => new THREE.Raycaster(
    new THREE.Vector3(.2, .121 * Math.cos(angle), .121 * Math.sin(angle)), new THREE.Vector3(-1, 0, 0), 0, .2,
  ).intersectObject(rim).length > 0;
  for (let i = 0; i < 8; i++) {
    assert.ok(hit((i + .5) * Math.PI / 4));
    assert.ok(!hit(i * Math.PI / 4));
  }

  // A sightline past the rotor catches the shield behind the caliper.
  const shield = new THREE.Raycaster(new THREE.Vector3(.2, .159, 0), new THREE.Vector3(-1, 0, 0)).intersectObject(rim);
  assert.ok(shield.some(hit => Math.abs(hit.point.x + .121) < .0001));
  // The caliper swept volume of the detailed coupe extends to 174.6 mm.
  // Probe the barrel radially through the full depth of that casting.
  for (const x of [-.11, -.08, -.04]) {
    const ray = new THREE.Raycaster(new THREE.Vector3(x, 0, 0), new THREE.Vector3(0, 1, 0));
    assert.ok(ray.intersectObject(rim).every(({ distance }) => distance > .1746));
  }
  for (const side of [-1, 1]) {
    const axle = new THREE.Vector3(side * .706, .309453, 1.238);
    const tyre = new THREE.Mesh(radial, material);
    pair.fit(tyre, axle);
    tyre.position.copy(axle);
    const bounds = new THREE.Box3().setFromObject(tyre);
    assert.ok(Math.abs(bounds.min.y) < 1e-6, 'the tyre rests on the road');
    assert.equal(tyre.scale.x, 1);
    assert.ok(new THREE.Vector3(1, 0, 0).applyQuaternion(tyre.quaternion).x * side > .999, 'lettering faces outward');
  }
  await t.test('the raised sidewall carries SORA and its circular mark between the original mould ribs', () => {
    // Isolate the tops of the raised strokes, allowing for meshopt's
    // quantisation of the 98.7 mm outer face. The roundel bed sits below it.
    const position = radial.getAttribute('position'), index = radial.index!, triangles: number[] = [];
    for (let i = 0; i < radial.drawRange.count; i += 3) {
      const tri = [index.getX(i), index.getX(i+1), index.getX(i+2)];
      if (tri.every(k => position.getX(k) > .0986 && position.getY(k) > .21)) triangles.push(...tri);
    }
    const face = new THREE.BufferGeometry().setAttribute('position', position).setIndex(triangles);
    const stamp = new THREE.Mesh(face, material);
    const ray = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(-1,0,0));
    const raised = (a: number, r: number, tangent = 0) => {
      ray.ray.origin.set(.1, r*Math.cos(a) + tangent*Math.sin(a), r*Math.sin(a) - tangent*Math.cos(a));
      return ray.intersectObject(stamp).length > 0;
    };
    // Four letter tops separated by clear rubber on the curved baseline.
    for (const u of [-31, 3, 34, 67]) assert.ok(raised(-u/249, .259), `letter at ${u} mm`);
    for (const u of [-16, 22, 55]) assert.ok(!raised(-u/249, .259), `gap at ${u} mm`);
    // The symbol is tangent to the tyre. Skip samples touching an edge
    // where compression can shift the intersection by a fraction of a mm.
    for (let j = 0; j < 24; j++) for (let i = 0; i < 24; i++) {
      const u = (i+.5)/24, v = (j+.5)/24;
      if (Math.hypot(u-.5, v-.5) > .49) continue;
      const mark = emblemMarkAt(u,v);
      if ([-.004,.004].some(dx => [-.004,.004].some(dy => emblemMarkAt(u+dx,v+dy) !== mark))) continue;
      assert.equal(raised(Math.PI/12, .249 + (.5-v)*.0284, (u-.5)*.0284), mark, `sidewall at ${u}, ${v}`);
    }
    face.dispose();
  });
  await t.test('both outboard faces match the SORA artwork inside a thin metal bezel', () => {
    // Probe just the cap triangles ahead of the lug nuts. This checks the
    // exported mesh, winding and fitted orientation without a GPU fixture.
    const face = new THREE.BufferGeometry();
    const position = alloy.getAttribute('position'), colour = alloy.getAttribute('color');
    const index = alloy.index!, triangles: number[] = [];
    for (let i = 0; i < alloy.drawRange.count; i += 3) {
      const a = index.getX(i), b = index.getX(i+1), c = index.getX(i+2);
      if (Math.min(position.getX(a), position.getX(b), position.getX(c)) > .0565 &&
          Math.hypot(position.getY(a),position.getZ(a)) < .034) triangles.push(a,b,c);
    }
    face.setAttribute('position', position);
    face.setIndex(triangles);
    for (const side of [-1, 1]) {
      const cap = new THREE.Mesh(face, material);
      pair.fit(cap, new THREE.Vector3(side * .706, .309453, 1.238));
      cap.updateMatrixWorld();
      const ray = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(-side,0,0));
      const probe = (u: number, v: number) => {
        ray.ray.origin.set(side * .1, (.5-v) * .063 * cap.scale.y, side * (.5-u) * .063 * cap.scale.z);
        const hit = ray.intersectObject(cap)[0];
        assert.ok(hit?.face, `missing cap at ${side}, ${u}, ${v}`);
        return hit.face.a;
      };
      for (let y = 0; y < 48; y++) for (let x = 0; x < 48; x++) {
        const u = (x+.5)/48, v = (y+.5)/48;
        if (Math.hypot(u-.5, v-.5) > .498) continue;
        const vertex = probe(u,v);
        assert.ok(colour.getX(vertex) > .32);
        assert.equal(colour.getY(vertex) > .25, emblemMarkAt(u,v), `side ${side} at ${u}, ${v}`);
      }
      const silver = probe(.5 + 32.2 / 63,.5);
      assert.ok(alloy.getAttribute('_finish').getX(silver) > .75);
    }
    face.dispose();
  });
  material.dispose();
});

test('a shutter tracks tyre travel across frame rates and reverse without blurring stops or cuts', () => {
  const sweep = (speed: number, elapsed: number, shutter = 1 / 210) => wheelSweep(speed, .309, elapsed, shutter);
  const expected = 36 / (210 * .309);
  for (const hz of [30, 60, 120]) {
    assert.ok(Math.abs(sweep(36, 1 / hz) - expected) < 1e-8);
    assert.ok(Math.abs(sweep(-36, 1 / hz) - expected) < 1e-8);
    assert.equal(sweep(0, 1 / hz), 0);
  }
  assert.equal(sweep(100, 1 / 60), Math.PI / 4);
  assert.equal(sweep(30, 1 / 60, 0), 0);
  assert.equal(wheelSweep(30, 0, 1 / 60, 1 / 210), 0);
  for (const elapsed of [0, .1, -.03, Infinity, NaN]) assert.equal(sweep(30, elapsed), 0);
});

test('wheel exposure follows each build’s axle pivots and steering independently of body drop', () => {
  const a = new THREE.Group(), b = new THREE.Group();
  const motion = new THREE.Vector3(), hubs = new THREE.Vector4();
  const state = new WheelExposure(a, new THREE.Vector3(-.74,.309,1.22), new THREE.Vector3(-.74,.309,-1.14), .309, .07);
  state.elapsed = 1 / 60;
  state.speed = 24;
  state.steering = -.45;
  assert.equal(wheelExposure(b), undefined);
  wheelExposure(a)!.feed(motion, hubs, 1 / 210);
  assert.deepEqual(hubs.toArray(), [.74,.309,1.22,-1.14]);
  assert.deepEqual(motion.toArray(), [wheelSweep(24,.309,1 / 60,1 / 210),-.45,.07]);
  state.speed = 0;
  state.feed(motion, hubs, 1 / 210);
  assert.equal(motion.x, 0);
});

test('wheel surfaces share the street lamps and keep wet and dry tags outside both ground coverage bands', () => {
  const shader = () => ({ ...THREE.ShaderLib.standard, uniforms: {} }) as Parameters<THREE.Material['onBeforeCompile']>[0];
  const wheel = shader(), brake = shader(), disc = shader(), garage = shader();
  wheelFinish.compile(wheel);
  brakeFinish.compile(brake);
  discFinish.compile(disc);
  garageRimFinish.compile(garage);
  assert.equal(wheel.uniforms.layerStreetLights, lensLighting.layerStreetLights);
  assert.equal(garage.uniforms.layerStreetLights, lensLighting.layerStreetLights);
  assert.equal(garage.uniforms.wheelWater, wheel.uniforms.wheelWater);
  assert.ok(!garage.vertexShader.includes('attribute vec3 _finish'));
  assert.ok(wheel.vertexShader.includes('attribute vec3 _finish'));
  for (const material of [wheel, brake, disc, garage]) assert.equal(material.uniforms.wheelLight, enamelLight);
  const tags = [RUBBER_ALPHA, ALLOY_ALPHA, BRAKE_ALPHA];
  assert.equal(new Set(tags).size, 3);
  for (const a of tags) {
    assert.ok(a > .75 && a < .84);
    assert.equal(THREE.DataUtils.fromHalfFloat(THREE.DataUtils.toHalfFloat(a)), a);
  }
  assert.ok(wheel.fragmentShader.includes(String(RUBBER_ALPHA)));
  assert.ok(wheel.fragmentShader.includes(String(ALLOY_ALPHA)));
  assert.ok(brake.fragmentShader.includes(String(BRAKE_ALPHA)));
  assert.ok(disc.fragmentShader.includes(String(BRAKE_ALPHA)));
  assert.ok(garage.fragmentShader.includes(String(ALLOY_ALPHA)));
  const { wetness, rain } = realFrame;
  try {
    realFrame.rain = .9;
    realFrame.wetness = .7;
    assert.equal(wheel.uniforms.wheelWater!.value, .9);
    realFrame.rain = 0;
    assert.equal(wheel.uniforms.wheelWater!.value, .7);
    realFrame.wetness = 0;
    assert.equal(wheel.uniforms.wheelWater!.value, 0);
  } finally { Object.assign(realFrame, { wetness, rain }); }
});
