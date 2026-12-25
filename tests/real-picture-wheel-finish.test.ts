import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as THREE from 'three';
import { wheelGeometry } from '../src/game/three/period-cars/kit';
import { decodeModel } from '../src/game/three/period-city/baked-model';
import { garageRimFinish, wheelFinish } from '../src/game/three/real/car-wheels';

test('the nut highlights and recessed shadows line up on both four-stud patterns', async t => {
  const bytes = await readFile(new URL('../public/assets/models/komachi/alloy.glb', import.meta.url));
  const coupe = await decodeModel(new Uint8Array(bytes).buffer);
  const cast = wheelGeometry('star', .29, .19).spin.filter(p => p.material === 'rim' || p.material === 'wheelTrim');
  const material = new THREE.MeshBasicMaterial();
  t.after(() => { material.dispose(); coupe.dispose(); });
  const centres = (shader: string) => Array.from(
    shader.matchAll(/const vec2 (?:first|second) = vec2\(([^,]+),([^)]+)\)/g),
    ([,y,z]) => new THREE.Vector2(Number(y),Number(z)));
  for (const [finish, parts] of [[wheelFinish,[coupe]], [garageRimFinish,cast.map(p => p.geometry)]] as const) {
    const shader = { ...THREE.ShaderLib.standard, uniforms: {} } as THREE.WebGLProgramParametersWithUniforms;
    finish.compile(shader);
    const axes = centres(shader.fragmentShader);
    assert.equal(axes.length, 2);
    assert.deepEqual(axes, centres(shader.vertexShader));
    const meshes = parts.map(part => new THREE.Mesh(part,material));
    for (const axis of axes) for (const side of [-1,1]) {
      const pin = axis.clone().multiplyScalar(side);
      const tangent = new THREE.Vector2(-pin.y,pin.x).normalize();
      const face = (offset: number) => {
        const p = pin.clone().addScaledVector(tangent,offset);
        const ray = new THREE.Raycaster(new THREE.Vector3(.25,p.x,p.y), new THREE.Vector3(-1,0,0));
        return ray.intersectObjects(meshes)[0]!.point.x;
      };
      // Stay off the crown's central triangle fan. At 11 mm the ray
      // lands on the dark washer, then comes back up onto the flange.
      assert.ok(face(.004) > face(.011) + .009);
      assert.ok(face(.014) > face(.011));
    }
  }
});
