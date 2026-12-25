import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { runnerImport } from 'vite';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import test from 'node:test';
import * as THREE from 'three';
import { KERB_STONE, KERB_STONE_END, PAVING_JOINTS_GLSL, WALK_SLAB, decorateKerb, pavingUniforms } from '../src/game/three/paving-joints';

const compile = (material: THREE.Material) => {
  const shader = { uniforms: {} as Record<string, THREE.IUniform>,
    vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
  material.onBeforeCompile(shader as never, null as never);
  return shader;
};

test('the kerb is stones and slabs: joints, a tone each, and the live controls', () => {
  const material = new THREE.MeshStandardMaterial();
  decorateKerb(material);
  const shader = compile(material);
  assert.equal(material.customProgramCacheKey(), 'sora-kerb-stones-v1');
  assert.ok(shader.vertexShader.includes('attribute float roadEdge;') && shader.vertexShader.includes('soraKerbAlong = uv.x * 2.4;'));
  assert.ok(shader.fragmentShader.includes(PAVING_JOINTS_GLSL) && shader.fragmentShader.includes('soraJoint('));
  // One shared pair of uniforms drives every jointed material.
  assert.equal(shader.uniforms.soraPavingStrength, pavingUniforms.soraPavingStrength);
  assert.equal(shader.uniforms.soraPavingTravel, pavingUniforms.soraPavingTravel);
  assert.equal(pavingUniforms.soraPavingStrength.value, 1);
  // Kerb stones longer than the walkway's slabs; three rows of slabs fit the walkway (1.6 m less the kerb).
  assert.ok(KERB_STONE > WALK_SLAB[0] && Math.abs((1.6 - KERB_STONE_END) / WALK_SLAB[1] - 3) < 0.01);
});

test('cross joints fade at speed, and joints stay about a cell wide', () => {
  // Under 0.3 slab lengths per tick everything shows; over 0.6 the cross joints are gone.
  assert.ok(PAVING_JOINTS_GLSL.includes('1. - smoothstep(.3, .6, abs(travel))'));
  // A joint spans at least two scene pixels (one art cell at the least supersample), fading where slabs are small.
  assert.ok(PAVING_JOINTS_GLSL.includes('max(width, footprint * 2.)') && PAVING_JOINTS_GLSL.includes('smoothstep(.1, .22, footprint)'));
});

test('the roadside kerb carries its distance beyond the road edge; the urban frontage draws flags', async () => {
  // Both modules load scanned textures on import of their materials, so their wiring is checked in the source.
  const read = (file: string) => readFile(new URL(`../src/game/three/${file}`, import.meta.url), 'utf8');
  const [infrastructure, paving, world] = await Promise.all([read('infrastructure.ts'), read('urban-paving.ts'), read('world.ts')]);
  assert.ok(infrastructure.includes('decorateKerb(concrete);'));
  assert.ok(infrastructure.includes("geometry.setAttribute('roadEdge', new THREE.Float32BufferAttribute(edges, 1));"));
  assert.ok(paving.includes('sharePavingUniforms(shader);') && paving.includes("'sora-urban-frontage-paving-v2'"));
  assert.ok(paving.includes('soraUrbanWorld = (modelMatrix * vec4(position, 1.0)).xz;'));
  // The world feeds the travel per tick each frame.
  assert.ok(world.includes('pavingUniforms.soraPavingTravel.value.set(Math.sin(at.heading), Math.cos(at.heading)).multiplyScalar(player.speed / 30);'));
});

test('the full kerb profile narrows on the bridge and drops only across the carriage entrance', async t => {
  const { module: { createRoadsideInfrastructure } } = await runnerImport<typeof import('../src/game/three/infrastructure')>(
    fileURLToPath(new URL('../src/game/three/infrastructure.ts', import.meta.url)));
  t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 404 }));
  const { streetScene } = await import('../src/game/three/period-city/street-scenes');
  const site = streetScene('tokyo-1986')!.landmarks.find(l => l.kind === 'tokyo-kaikan')!;
  const decks = streetScene('irohazaka-1986')!.crossings;
  const profile = [[.25, -.04], [.25, .12], [.31, .18], [1.6, .18], [1.67, .1], [1.67, -.04]];
  for (const width of [6.5, 11]) {
    const poses = [0, 100, 140, 165, 195, 220, 610, 655, 690, 720, 4600, 4605, 4610, 4615, 4620, 4625]
      .map(p => ({ p, x: 0, y: 0, z: p, heading: 0, width: p < 1000 ? 4 : width }));
    const group = createRoadsideInfrastructure(poses, true, false, undefined, () => true, decks, [site]);
    const kerbs = group.children.filter(m => m.name === 'Beveled curb and sidewalk');
    assert.equal(kerbs.length, 2);
    for (const mesh of kerbs) {
      assert.ok(mesh instanceof THREE.Mesh);
      const vertices = mesh.geometry.getAttribute('position');
      const rows = new Map<number, Set<string>>();
      for (let i = 0; i < vertices.count; i++) {
        const z = Math.round(vertices.getZ(i) * 10) / 10;
        const x = Math.abs(vertices.getX(i)) - (z < 1000 ? 4 : width);
        if (!rows.has(z)) rows.set(z, new Set());
        rows.get(z)!.add(x.toFixed(3) + ',' + vertices.getY(i).toFixed(3));
      }
      const shape = (inset = 0, low = false) => new Set(profile.map(([x, y]) =>
        (x! - (x! >= 1.6 ? inset : 0)).toFixed(3) + ',' + (low && y! > 0 ? -.015 : y!).toFixed(3)));
      for (const p of [0, 100, 220, 720, 4600, 4620]) assert.deepEqual(rows.get(p), shape());
      for (const p of [140, 165, 195, 655, 690]) assert.deepEqual(rows.get(p), shape(1));
      const right = vertices.getX(0) < 0;
      for (const p of [4610, 4615]) assert.deepEqual(rows.get(p), shape(0, right));
      if (right) {
        for (const p of [4608.1, 4616.7]) assert.deepEqual(rows.get(p), shape(0, true));
        for (const p of [4607.1, 4617.7]) assert.deepEqual(rows.get(p), shape());
      }
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
  }
});

test('roadside poles and sagging conductors retain their transformed vertex data on a graded bend', async t => {
  const { module: { createRoadsideInfrastructure } } = await runnerImport<typeof import('../src/game/three/infrastructure')>(
    fileURLToPath(new URL('../src/game/three/infrastructure.ts', import.meta.url)));
  t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 404 }));
  const poses = [
    { p: 0, x: -24, y: 1.5, z: 152, heading: -.45, width: 4 },
    { p: 48, x: -38, y: 4.1, z: 197, heading: -.11, width: 5.2 },
    { p: 98, x: -32, y: 9.1, z: 245, heading: .38, width: 4.5 },
  ];
  const group = createRoadsideInfrastructure(poses, true, false);
  const foot = (p: typeof poses[number], arm: number, up: number) => {
    const lateral = -(p.width + 2.4) + arm;
    return new THREE.Vector3(p.x + Math.cos(p.heading) * lateral, p.y + up, p.z - Math.sin(p.heading) * lateral);
  };
  const poles = poses.map(p => new THREE.CylinderGeometry(.095, .19, 9.2, 10).applyMatrix4(new THREE.Matrix4().compose(
    foot(p, 0, 4.6), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.heading), new THREE.Vector3(1, 1, 1))));
  const wires = [];
  for (let i = 1; i < poses.length; i++) for (const arm of [-.6, 0, .6]) {
    const a = foot(poses[i - 1]!, arm, 8.8), b = foot(poses[i]!, arm, 8.8);
    const mid = a.clone().lerp(b, .5); mid.y -= .9;
    wires.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([a, mid, b]), 12, .012, 5, false));
  }
  const fittings = group.children.filter(object => !object.name) as THREE.Mesh[];
  assert.equal(fittings.length, 4);
  for (const [actual, expected] of [[fittings[0]!.geometry, mergeGeometries(poles)], [fittings[3]!.geometry, mergeGeometries(wires)]] as const) {
    assert.deepEqual(actual.index!.array, expected.index!.array);
    for (const attribute of ['position', 'normal', 'uv']) {
      assert.deepEqual(actual.getAttribute(attribute).array, expected.getAttribute(attribute).array);
    }
  }
});
