import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { StreetWalkers } from '../src/game/three/period-city/walkers';
import { finishWalkers } from '../src/game/three/real/walker-finish';
import { fitThroat, neckSections } from '../src/game/three/period-city/neck';

function finish() {
  const shader = { ...THREE.ShaderLib.standard, uniforms: {} } as THREE.WebGLProgramParametersWithUniforms;
  finishWalkers(shader);
  return shader;
}

test('the skin around every portrait uses the same dye as the ears, neck and flag hand', () => {
  const { vertexShader, fragmentShader } = finish();
  const palette = (s: string) => s.match(/const vec3 complexionFit\[16\][^;]+;/)?.[0];
  const table = palette(fragmentShader);
  assert.ok(table);
  assert.equal(table, palette(vertexShader));
  assert.equal(table.match(/vec3\(/g)?.length, 16);
  assert.match(vertexShader, /complexionFit\[castId\] \* portraitBalance/);
  assert.match(fragmentShader, /skin\.rgb \* portraitBalance/);
  assert.match(fragmentShader, /diffuseColor\.rgb \* complexionFit\[index\] \* portraitBalance/);
});

test('the neck enters the jaw and hair without twisting at either level of detail', () => {
  for (const slim of [false,true]) {
    const rings = (fine: boolean) => {
      const sides = fine ? 28 : 10;
      const points: number[] = [], uv: number[] = [];
      const sections = neckSections(fine);
      for (const [y,width,depth,centre] of sections) {
        for (let i = 0; i < sides; ++i) {
          const theta = 2 * Math.PI * i / sides, x = Math.sin(theta), z = Math.cos(theta);
          points.push(width*x, y, centre+depth*z);
          uv.push(.5+.5*x, 0, z);
        }
      }
      fitThroat(points, uv, 0, slim);
      const stride = 3 * sides;
      for (let j = 0; j < points.length; j += stride) {
        for (let i = 3; i < stride/2; i += 3) {
          const a = j+i, b = j+stride-i;
          assert.ok(Math.abs(points[a]! + points[b]!) < 1e-8);
          assert.ok(Math.abs(points[a+1]! - points[b+1]!) < 1e-8);
        }
        if (j) for (let i = 1; i < stride; i += 3) assert.ok(points[j+i]! > points[j+i-stride]!);
      }
      return new Map(sections.map(([y],i) => [y,[points[i*stride+2]!,points[i*stride+stride/2+2]!]]));
    };
    const close = rings(true), far = rings(false);
    for (const [y,frontBack] of far) assert.deepEqual(close.get(y),frontBack);
    assert.ok(close.get(1.515)![1]! < close.get(1.443)![1]!, 'nape extends under the hair');
    assert.ok(close.get(1.515)![0]! > close.get(1.443)![0]!, 'throat meets the jaw');
    for (const sections of [close, far]) {
      const y = Math.max(...sections.keys());
      assert.ok(y >= 1.54 && sections.get(y)![1]! > -.05, 'the open back rim is inside the skull');
    }
  }
});

test('neck contact follows a continuous circular coordinate on every outfit', t => {
  const { mesh } = new StreetWalkers(1);
  t.after(() => { mesh.dispose(); });
  const pose = mesh.geometry.getAttribute('position'), part = mesh.geometry.getAttribute('garment');
  const pattern = mesh.geometry.getAttribute('pattern');
  const sectors = new Set<number>();
  for (let i = 0; i < pose.count; i++) {
    if (part.getW(i) !== 19 || part.getX(i) === 4 || pose.getY(i) <= 1.36 || Math.abs(pose.getX(i)) >= .1) continue;
    const x = 2 * pattern.getX(i) - 1, z = pattern.getZ(i);
    assert.ok(Math.abs(Math.hypot(x, z) - 1) < 1e-6);
    assert.ok(Math.abs(x) < 1e-6 || Math.sign(x) === Math.sign(pose.getX(i)));
    sectors.add(Math.round(100 * Math.atan2(x, z)));
  }
  assert.ok(sectors.size >= 8);
});

test('skin softens the boundary of direct light without tinting a uniform light field', () => {
  const { fragmentShader } = finish();
  const radii = fragmentShader.match(/const vec3 skinRadius = vec3\(([^)]+)\)/)?.[1]?.split(',').map(Number);
  assert.ok(radii && radii.length === 3 && radii[0]! > radii[1]! && radii[1]! > radii[2]!);
  assert.match(fragmentShader, /skinScatter \* wrap \* light\.color/);
  assert.match(fragmentShader, /directDiffuse \/= 1\. \+ skinScatter \* skinRadius \* skinRadius \/ 3\./);
  // Uniform directions on a sphere have uniformly distributed cosines.
  // Integrate the filtered lobes against the original cosine in each channel.
  for (const radius of radii) for (const amount of [0, .25, .8, 1]) {
    assert.ok(radius > 0 && radius < 1);
    let diffuse = 0;
    const n = 2048;
    for (let i = 0; i < n; i++) {
      const cosine = (i + .5) * 2 / n - 1;
      const wrap = Math.max(0, radius - Math.abs(cosine)) ** 2 / (4 * radius);
      diffuse += (Math.max(0, cosine) + amount * wrap) / (1 + amount * radius ** 2 / 3);
    }
    assert.ok(Math.abs(diffuse / n - .25) < 1e-6);
  }
});

test('skin and clothes use the same shop, with specular reflection only in the colour pass', t => {
  const { mesh } = new StreetWalkers(1);
  t.after(() => mesh.dispose());
  const program = (material: THREE.Material) => {
    const shader = { ...THREE.ShaderLib.standard, uniforms: {} } as THREE.WebGLProgramParametersWithUniforms;
    material.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
    return shader;
  };
  const { vertexShader, fragmentShader } = program(mesh.material as THREE.Material);
  assert.match(vertexShader, /shopLight = dot\(nWorld, toShop\)/);
  assert.match(vertexShader, /vDistrictLight = mat3\(viewMatrix\) \* toShop/);
  assert.match(fragmentShader, /vec3 halfway = toWindow \+ sight/);
  assert.match(fragmentShader, /gloss \* power \* wrap \* clearSkin/);
  // The two-bit intensity can be zero. Skip normalising the direction
  // when there is no lit window beside this spectator.
  const branch = fragmentShader.indexOf('if (windowPower >');
  assert.ok(branch >= 0 && fragmentShader.indexOf('vWindowLight / windowPower') > branch);
  const shadow = program(mesh.customDepthMaterial!);
  assert.doesNotMatch(shadow.vertexShader + shadow.fragmentShader, /vWindowLight/);
});

test('the moving portrait keeps its own contact light when the street shadow history lags behind', () => {
  const { fragmentShader } = finish();
  const ao = fragmentShader.indexOf('#include <aomap_fragment>');
  // A moving face receives the full contact correction. Woven cloth
  // shares its distance falloff but uses a separate partial correction.
  const near = fragmentShader.match(/float localContact = \(movingHead \? 1\. : woven \? \.47 : 0\.\) \* \(1\. - smoothstep\(([\d.]+),([\d.]+),vViewPosition\.z\)\)/);
  assert.ok(near);
  const contact = (d: number) => 1 - THREE.MathUtils.smoothstep(d, Number(near[1]), Number(near[2]));
  assert.equal(contact(3.5),1,'a close face should receive none of the old shadow');
  assert.ok(contact(6) > 0 && contact(6) < 1,'a gradual transition');
  assert.equal(contact(10),0,'keep the original street lighting at distance');
  assert.ok(ao > fragmentShader.indexOf('bool movingHead') && ao > 0);
  for (const term of ['indirectDiffuse', 'indirectSpecular']) {
    const save = fragmentShader.indexOf('= reflectedLight.' + term + ';');
    assert.ok(save > 0 && save < ao);
    assert.ok(fragmentShader.indexOf('mix(reflectedLight.' + term + ',posed') > ao);
  }
  assert.ok(fragmentShader.indexOf('flagTransmission * walkNight') > ao);
});
