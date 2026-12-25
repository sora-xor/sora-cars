import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as THREE from 'three';
import { COUPE_WINDOW_LIMITS, fitGlazing, GLASS_ALPHA, ENAMEL_ALPHA, TRIM_ALPHA, illustratedPart } from '../src/game/three/real/car-enamel';
import { BEAM_ALPHA } from '../src/game/three/period-cars/beam-optics';
import { STOP_GLASS_ALPHA, PASSIVE_GLASS_ALPHA } from '../src/game/three/period-cars/tail-lamps';
import { RUBBER_ALPHA, ALLOY_ALPHA, BRAKE_ALPHA } from '../src/game/three/real/wheel-exposure';
import { FITTING_ALPHA } from '../src/game/three/real/car-fittings';
import { loadShelf } from '../src/game/three/real/car-hatch';
import { tintGlass } from '../src/game/three/period-cars/model';

test('all four tints preserve the pane tag while still transmitting the cabin', () => {
  const coverage: number[] = [];
  for (const tint of ['stock', 'light', 'gold', 'dark'] as const) {
    const m = new THREE.MeshPhysicalMaterial({ transparent: true, depthWrite: false });
    assert.equal(m.defines?.SORA_COUPE_GLASS, undefined);
    tintGlass(m, tint);
    fitGlazing(m);
    assert.equal(m.defines?.SORA_COUPE_GLASS, 1);
    assert.ok('PHYSICAL' in m.defines!);
    assert.equal(m.depthWrite, true);
    assert.equal(m.blending, THREE.CustomBlending);
    assert.equal(m.blendSrcAlpha, THREE.OneFactor);
    assert.equal(m.blendDstAlpha, THREE.ZeroFactor);
    assert.equal(m.blendSrc, THREE.ConstantAlphaFactor);
    assert.equal(m.blendDst, THREE.OneMinusConstantAlphaFactor);
    assert.ok(m.blendAlpha > 0 && m.blendAlpha < 1);
    // The driver should remain visible through the stock pane while the
    // darkest film should still show a faint instrument or lamp silhouette.
    const through = 1 - m.blendAlpha;
    if (tint === 'stock') assert.ok(through > .5 && through < .65);
    if (tint === 'dark') assert.ok(through > .08 && through < .16);
    coverage.push(m.blendAlpha);
    m.dispose();
  }
  assert.ok(coverage.every((v, i) => i === 0 || coverage[i - 1] < v));
  // Outside both intervals used for coverage in the surface resolve.
  assert.ok(GLASS_ALPHA > .75 && GLASS_ALPHA < .84);
  assert.ok([ENAMEL_ALPHA, FITTING_ALPHA].every(tag => Math.abs(tag - GLASS_ALPHA) > .002));
  assert.equal(THREE.DataUtils.fromHalfFloat(THREE.DataUtils.toHalfFloat(GLASS_ALPHA)), GLASS_ALPHA);
});

test('the period windows write glass depth without enabling coupe geometry or losing tint', () => {
  const material = new THREE.MeshPhysicalMaterial({ transparent: true, depthWrite: false });
  tintGlass(material, 'light');
  const opacity = material.opacity;
  fitGlazing(material, false);
  assert.equal(material.defines?.SORA_COUPE_GLASS, undefined);
  assert.equal(material.depthWrite, true);
  assert.equal(material.blendSrc, THREE.ConstantAlphaFactor);
  assert.ok(Math.abs(1 - material.blendAlpha - .88 * (1 - opacity)) < 1e-5);
  material.dispose();
});

test('race covers, mouldings and wheel materials stay distinct after the half-float round trip', () => {
  const tags = [GLASS_ALPHA, ENAMEL_ALPHA, FITTING_ALPHA, TRIM_ALPHA, BEAM_ALPHA, STOP_GLASS_ALPHA,
    PASSIVE_GLASS_ALPHA, RUBBER_ALPHA, ALLOY_ALPHA, BRAKE_ALPHA].sort((a,b) => a - b);
  tags.forEach((tag,i) => {
    assert.equal(THREE.DataUtils.fromHalfFloat(THREE.DataUtils.toHalfFloat(tag)),tag);
    assert.ok(tag > .75 && tag < .84 && (!i || tag - tags[i-1] > .002));
  });
});

test('both silvered inserts and clear glazing use the moving street probe', () => {
  const part = (key: 'glass' | 'mirror') => {
    const shader = { ...THREE.ShaderLib.standard, uniforms: {} } as Parameters<THREE.Material['onBeforeCompile']>[0];
    illustratedPart(key).compile(shader);
    return shader;
  };
  const mirror = part('mirror'), pane = part('glass');
  assert.ok(mirror.uniforms.soraStreetProbe);
  assert.equal(mirror.uniforms.soraStreetProbe, pane.uniforms.soraStreetProbe);
  assert.equal(mirror.uniforms.soraLamps, pane.uniforms.soraLamps);
  assert.notEqual(mirror.vertexShader, pane.vertexShader);
});

test('glazing and mirror optics bypass only the unused lighting result in the private pass', () => {
  const accumulation = '#include <lights_fragment_begin>', output = '#include <opaque_fragment>';
  for (const template of [THREE.ShaderLib.standard,THREE.ShaderLib.physical]) {
    const original = template.fragmentShader;
    const expected = original.slice(original.indexOf(accumulation),original.indexOf(output)+output.length);
    for (const part of ['glass','mirror'] as const) {
      const shader = { ...template, uniforms:{} } as THREE.WebGLProgramParametersWithUniforms;
      illustratedPart(part).compile(shader);
      const text = shader.fragmentShader;
      const split = text.indexOf('if (soraEnamel.x > 0.)',text.indexOf('void main()'));
      const start = text.indexOf(accumulation), end = text.indexOf(output)+output.length;
      assert.ok(text.indexOf('#include <alphatest_fragment>') < split);
      assert.ok(text.indexOf('#include <normal_fragment_maps>') < split);
      assert.ok(text.indexOf('#include <lights_physical_fragment>') < split);
      assert.ok(split < start && end < text.indexOf('#include <tonemapping_fragment>'));
      const optics = text.slice(split,start);
      assert.match(optics,/streetMirror\(/);
      assert.match(optics,/gl_FragColor = vec4\(coatShoulder\((pane|silver)\)/);
      assert.doesNotMatch(optics,/outgoingLight|totalDiffuse|totalSpecular|reflectedLight|geometryViewDir/);
      assert.match(optics,/\} else \{\s*$/);
      assert.equal(text.slice(start,end),expected);
      assert.match(text.slice(end),/^\s*\}\s*#include <tonemapping_fragment>/);
    }
    // Rubber and vinyl continue to use Three's lights in the race.
    for (const part of ['moulding','transfer'] as const) {
      const shader = { ...template, uniforms:{} } as THREE.WebGLProgramParametersWithUniforms;
      illustratedPart(part).compile(shader);
      assert.ok(shader.fragmentShader.indexOf(output) < shader.fragmentShader.indexOf('if (soraEnamel.x > 0.)'));
    }
  }
});

test('the coupe keeps whole instrument cover triangles below the windscreen cut', () => {
  const { height, side } = COUPE_WINDOW_LIMITS;
  // Outermost cluster vertices and innermost low side glass,
  // measured after applying the coupe's 4.18 m normalisation.
  assert.ok(.8426 < height && height < .8682);
  assert.ok(.5162 < side && side < .5425);
  const shader = { ...THREE.ShaderLib.physical, uniforms: {} } as Parameters<THREE.Material['onBeforeCompile']>[0];
  illustratedPart('glass').compile(shader);
  assert.ok(shader.vertexShader.includes(`position.y >= ${height} || abs(position.x) >= ${side}`));
  assert.ok(shader.fragmentShader.includes(`max(step(${height},y),step(${side},x))`));
});

test('only a camera inside the moving coupe looks out through the window openings', () => {
  const shader = { ...THREE.ShaderLib.physical, uniforms: {} } as Parameters<THREE.Material['onBeforeCompile']>[0];
  illustratedPart('glass').compile(shader);
  const planes = shader.uniforms.soraCabinPlanes!.value as THREE.Vector4[];
  const body = new THREE.Matrix4().compose(new THREE.Vector3(45, 7, -131),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(.08, 2.61, -.14)), new THREE.Vector3(.98, 1.02, 1.04));
  const camera = new THREE.PerspectiveCamera();
  function inside(x: number, y: number, z: number) {
    const local = new THREE.Vector3(x,y,z);
    camera.position.copy(local).applyMatrix4(body);
    camera.lookAt(new THREE.Vector3(0, .77, .57).applyMatrix4(body));
    camera.updateMatrixWorld();
    const view = new THREE.Matrix4().multiplyMatrices(camera.matrixWorldInverse,body);
    const eye = new THREE.Vector3().setFromMatrixPosition(view).negate()
      .applyMatrix3(new THREE.Matrix3().getNormalMatrix(view).transpose());
    assert.ok(eye.distanceTo(local) < 1e-8);
    const point = new THREE.Vector4(Math.abs(eye.x), eye.y, eye.z, 1);
    return planes.every(plane => plane.dot(point) < 0);
  }
  assert.ok(inside(.19, 1.045, -.48));
  assert.ok(inside(-.35, 1.08, -.2));
  assert.ok(!inside(0, 1.3, -.48)); // above the roof
  assert.ok(!inside(0, 1.11, .38)); // outside the raked windscreen
  assert.ok(!inside(0, 1.11, -1.44)); // behind the liftback
  assert.ok(!inside(.68, 1.09, -.2) && !inside(-.68, 1.09, -.2));
  assert.ok(!inside(0, 1.18, -3.66));
});

test('the shared shelf clears the rear pane and limits brake light to the central lens', async t => {
  let requests = 0;
  t.mock.method(console, 'warn', () => {});
  t.mock.method(globalThis, 'fetch', async (url: string) => {
    if (++requests === 1) return new Response(null, { status: 404 });
    return new Response(new Uint8Array(await readFile(new URL('../public' + url, import.meta.url))));
  });
  assert.equal(await loadShelf('/'), undefined);
  const fleet = await Promise.all(Array.from({ length: 8 }, () => loadShelf('/')));
  const shelf = fleet[0];
  assert.ok(shelf && fleet.every(g => g === shelf));
  assert.equal(requests, 2);
  assert.ok(shelf.index && shelf.index.count / 3 < 5000);
  const p = shelf.getAttribute('position'), finish = shelf.getAttribute('_finish');
  let emitting = 0;
  for (let i = 0; i < p.count; i++) {
    const x = Math.abs(p.getX(i)), y = p.getY(i), z = p.getZ(i);
    // Lower envelope measured on the more steeply curved outer edges.
    assert.ok(x < .52 && z < -1.24 && z > -1.67 && y >= .845);
    assert.ok(y < .913 + .38 * (z + 1.74), 'housing below glass');
    if (finish.getZ(i) > 0) {
      assert.ok(x <= .106 && z < -1.49 && y > .928 && y < .97);
      // At the parked wiper, 1.74 m aft, even the bottom edge of the
      // lens must clear the sill from a low trailing eye height.
      const atWiper = y + (1.18 - y) * (1.74 + z) / (3.66 + z);
      assert.ok(atWiper > .95);
      emitting++;
    }
  }
  assert.ok(emitting > 100);
  const object = new THREE.Mesh(shelf, new THREE.MeshBasicMaterial());
  for (const x of [-.34, .34]) {
    const beam = new THREE.Raycaster(new THREE.Vector3(x, 1.1, -1.41), new THREE.Vector3(0,-1,0));
    assert.ok(beam.intersectObject(object)[0].point.y > .94);
  }
  object.material.dispose();
});
