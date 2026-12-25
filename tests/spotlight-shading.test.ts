import assert from 'node:assert/strict';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { runnerImport } from 'vite';
import { installSpotlightEarlyOut } from '../src/game/three/spotlight-shading';

const directCall = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );';
const guard = `if ( directLight.visible ) { ${directCall} }`;
const rectAreaCall = 'RE_Direct_RectArea( rectAreaLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );';
const rectAreaGuard = `if ( rectAreaLight.color != vec3( 0.0 ) ) { ${rectAreaCall} }`;
const spotFetch = 'spotLight = spotLights[ i ];';
const spotBodyGuard = `${spotFetch} if ( spotLight.color != vec3( 0.0 ) ) {`;

function fixture() {
  const calls: unknown[][] = [];
  const renderer = { renderBufferDirect(...args: unknown[]) {
    assert.equal(this, renderer);
    calls.push(args);
  } } as unknown as THREE.WebGLRenderer;
  const camera = new THREE.PerspectiveCamera(), scene = new THREE.Scene(), geometry = new THREE.BoxGeometry();
  const submit = (material: THREE.Material) => {
    const mesh = new THREE.Mesh(geometry, material);
    const group = { start: 0, count: geometry.index!.count, materialIndex: 0 };
    renderer.renderBufferDirect(camera, scene, geometry, material, mesh, group);
    assert.deepEqual(calls.at(-1), [camera, scene, geometry, material, mesh, group]);
  };
  const shader = () => ({ fragmentShader: '#include <lights_fragment_begin>', vertexShader: '', uniforms: {} }) as Parameters<THREE.Material['onBeforeCompile']>[0];
  return { renderer, submit, shader };
}

test('light guards preserve the entire Three light chunk except the black spot body, the spot BRDF and rect area calls', () => {
  const f = fixture(), material = new THREE.MeshPhysicalMaterial({ clearcoat: 1, sheen: 1 });
  const original = THREE.ShaderChunk.lights_fragment_begin;
  installSpotlightEarlyOut(f.renderer);
  f.submit(material);
  const shader = f.shader();
  material.onBeforeCompile(shader, f.renderer);
  assert.equal(shader.fragmentShader.split(guard).length, 2);
  assert.equal(shader.fragmentShader.split(rectAreaGuard).length, 2);
  assert.equal(shader.fragmentShader.split(spotBodyGuard).length, 2);
  // A black spot light skips its whole body (direction, attenuation, cookie, shadow, BRDF); the guard closes just
  // before the loop does, so Three's loop unrolling still finds the loop's own closing brace.
  const restored = shader.fragmentShader.replace(guard, directCall).replace(rectAreaGuard, rectAreaCall).replace(spotBodyGuard, spotFetch);
  const close = restored.indexOf('} }', restored.indexOf(spotFetch));
  assert.ok(close > restored.indexOf(directCall) && close < restored.indexOf('#pragma unroll_loop_end', restored.indexOf(spotFetch)));
  assert.equal(restored.slice(0, close) + restored.slice(close + 2), original);
  const spots = shader.fragmentShader.indexOf('#if ( NUM_SPOT_LIGHTS > 0 )');
  assert.ok(shader.fragmentShader.indexOf(spotBodyGuard) > spots
    && shader.fragmentShader.indexOf(spotBodyGuard) < shader.fragmentShader.indexOf('getSpotLightInfo(', spots));
  // Each guard sits inside its own light loop.
  for (const [marker, guarded] of [['#if ( NUM_SPOT_LIGHTS > 0 )', guard], ['#if ( NUM_RECT_AREA_LIGHTS > 0 )', rectAreaGuard]] as const) {
    const start = shader.fragmentShader.indexOf(marker);
    const end = shader.fragmentShader.indexOf('#pragma unroll_loop_end', start);
    const at = shader.fragmentShader.indexOf(guarded);
    assert.ok(start >= 0 && at > start && at < end, marker);
  }
  assert.equal(THREE.ShaderChunk.lights_fragment_begin, original);
});

test('one directional shadow reads its live matrix and multiple shadows keep the array path', () => {
  const f = fixture(), material = new THREE.MeshStandardMaterial();
  installSpotlightEarlyOut(f.renderer); f.submit(material);
  const shader = f.shader(), first = new THREE.Matrix4(), next = new THREE.Matrix4().makeTranslation(1, 2, 3);
  shader.vertexShader = THREE.ShaderLib.standard.vertexShader;
  shader.uniforms.directionalShadowMatrix = { value: [first] };
  material.onBeforeCompile(shader, f.renderer);
  assert.match(shader.vertexShader, /#if NUM_DIR_LIGHT_SHADOWS == 1\s+uniform mat4 soraDirectionalShadow;/);
  assert.match(shader.vertexShader, /soraDirectionalShadow \* shadowWorldPosition;/);
  assert.match(shader.vertexShader, /#else\s+#include <shadowmap_vertex>/);
  assert.equal(shader.uniforms.soraDirectionalShadow!.value, first);
  shader.uniforms.directionalShadowMatrix.value = [next];
  assert.equal(shader.uniforms.soraDirectionalShadow!.value, next);
});

test('late materials preserve their existing hooks and keys, decorate once, and remain renderer scoped', () => {
  const f = fixture(), other = fixture(), material = new THREE.MeshStandardMaterial();
  let compiled = 0;
  material.onBeforeCompile = function (shader) {
    assert.equal(this, material);
    compiled++;
    shader.uniforms.existingDissolve = { value: 0.4 };
    shader.fragmentShader = '// existing AO, oil or dissolve hook\n' + shader.fragmentShader;
  };
  material.customProgramCacheKey = () => 'existing-material-variant';
  installSpotlightEarlyOut(f.renderer);
  const wrapper = f.renderer.renderBufferDirect;
  installSpotlightEarlyOut(f.renderer);
  assert.equal(f.renderer.renderBufferDirect, wrapper);
  f.submit(material);
  const version = material.version, compile = material.onBeforeCompile;
  f.submit(material);
  assert.equal(material.version, version);
  assert.equal(material.onBeforeCompile, compile);
  assert.equal(material.customProgramCacheKey(), 'existing-material-variant:sora-spotlight-early-out-v3');
  const shader = f.shader();
  material.onBeforeCompile(shader, f.renderer);
  assert.equal(compiled, 1);
  assert.equal(shader.uniforms.existingDissolve!.value, 0.4);
  assert.ok(shader.fragmentShader.startsWith('// existing AO, oil or dissolve hook\n'));
  assert.ok(shader.fragmentShader.includes(guard));
  const elsewhere = f.shader();
  material.onBeforeCompile(elsewhere, other.renderer);
  assert.ok(elsewhere.fragmentShader.endsWith('#include <lights_fragment_begin>'));
  assert.ok(!elsewhere.fragmentShader.includes(guard));
});

test('the detailed coupe caps incident light and keeps the zero-light guards in its physical paint', async () => {
  const { module: { addDissolve, CAR_SPOT_CAP } } = await runnerImport<typeof import('../src/game/three/asset-car')>(
    fileURLToPath(new URL('../src/game/three/asset-car.ts', import.meta.url)));
  const f = fixture(), opacity = { value: .5 };
  installSpotlightEarlyOut(f.renderer);
  for (const [material, source] of [[new THREE.MeshPhysicalMaterial({ clearcoat: 1 }), THREE.ShaderLib.physical],
    [new THREE.MeshBasicMaterial(), THREE.ShaderLib.basic]] as const) {
    addDissolve(material, opacity);
    f.submit(material);
    const shader = f.shader();
    shader.fragmentShader = source.fragmentShader;
    material.onBeforeCompile(shader, f.renderer);
    assert.equal(shader.uniforms.soraAssetOpacity, opacity);
    assert.ok(shader.fragmentShader.includes('soraBayer4(gl_FragCoord.xy) >= soraAssetOpacity'));
    if (material instanceof THREE.MeshBasicMaterial) {
      assert.ok(!shader.fragmentShader.includes('soraCarSpotInfo'));
      continue;
    }
    assert.equal(shader.uniforms.soraCarSpotCap, CAR_SPOT_CAP);
    const wrapper = shader.fragmentShader.indexOf('void soraCarSpotInfo(');
    const original = shader.fragmentShader.indexOf('getSpotLightInfo( spot, position, light );', wrapper);
    const limit = shader.fragmentShader.indexOf('light.color *= soraCarSpotCap / luma;', original);
    const macro = shader.fragmentShader.indexOf('#define getSpotLightInfo(');
    const guarded = shader.fragmentShader.indexOf(guard, macro);
    const restore = shader.fragmentShader.indexOf('#undef getSpotLightInfo', macro);
    assert.ok(wrapper >= 0 && wrapper < original && original < limit && limit < macro && macro < guarded && guarded < restore);
    assert.ok(shader.fragmentShader.includes(rectAreaGuard));
  }
});

test('the coupe lens shares its colour sample with emission without a second texture unit', async () => {
  const { module: { addDissolve } } = await runnerImport<typeof import('../src/game/three/asset-car')>(
    fileURLToPath(new URL('../src/game/three/asset-car.ts', import.meta.url)));
  const f = fixture(), map = new THREE.Texture(), normalMap = new THREE.Texture();
  const unique = new THREE.Texture();
  const compile = (emissiveMap: THREE.Texture | null) => {
    const cover = new THREE.MeshPhysicalMaterial({ name: 'LampCovers', map, emissiveMap, normalMap, clearcoat: .7 });
    addDissolve(cover, { value: 1 });
    const shader = f.shader();
    shader.fragmentShader = THREE.ShaderLib.physical.fragmentShader;
    cover.onBeforeCompile(shader, f.renderer);
    assert.equal(cover.map, map);
    assert.equal(cover.normalMap, normalMap);
    return { cover, fragment: shader.fragmentShader };
  };
  const shared = compile(map), separate = compile(unique), plain = compile(null);
  assert.equal(shared.cover.emissiveMap, null);
  assert.equal(separate.cover.emissiveMap, unique);
  assert.notEqual(shared.cover.customProgramCacheKey(), plain.cover.customProgramCacheKey());
  const emission = 'totalEmissiveRadiance *= sampledDiffuseColor.rgb;';
  const sample = shared.fragment.indexOf('#include <map_fragment>');
  assert.match(THREE.ShaderChunk.map_fragment, /vec4 sampledDiffuseColor\s*=/);
  assert.ok(sample >= 0 && shared.fragment.indexOf(emission) > sample);
  assert.ok(!separate.fragment.includes(emission) && !plain.fragment.includes(emission));
  assert.ok(shared.fragment.includes('#include <emissivemap_fragment>'), 'preserve parked glow hook');
});

test('depth, basic, and custom shader passes retain their original material behavior', () => {
  const f = fixture();
  installSpotlightEarlyOut(f.renderer);
  for (const material of [new THREE.MeshDepthMaterial(), new THREE.MeshBasicMaterial(), new THREE.ShaderMaterial()]) {
    const compile = material.onBeforeCompile, key = material.customProgramCacheKey, version = material.version;
    f.submit(material);
    assert.equal(material.onBeforeCompile, compile);
    assert.equal(material.customProgramCacheKey, key);
    assert.equal(material.version, version);
  }
});

test('distinct original default hooks retain distinct keys and custom keys remain dynamic', () => {
  const f = fixture(), first = new THREE.MeshStandardMaterial(), second = new THREE.MeshStandardMaterial();
  first.onBeforeCompile = shader => { shader.fragmentShader = '// first\n' + shader.fragmentShader; };
  second.onBeforeCompile = shader => { shader.fragmentShader = '// second\n' + shader.fragmentShader; };
  const keys = [first.customProgramCacheKey(), second.customProgramCacheKey()];
  assert.notEqual(keys[0], keys[1]);
  installSpotlightEarlyOut(f.renderer);
  f.submit(first); f.submit(second);
  assert.equal(first.customProgramCacheKey(), `${keys[0]}:sora-spotlight-early-out-v3`);
  assert.equal(second.customProgramCacheKey(), `${keys[1]}:sora-spotlight-early-out-v3`);
  assert.notEqual(first.customProgramCacheKey(), second.customProgramCacheKey());

  const dynamic = new THREE.MeshStandardMaterial();
  dynamic.userData.shaderVariant = 'dry';
  dynamic.customProgramCacheKey = function () { return `wet-road:${this.userData.shaderVariant}`; };
  f.submit(dynamic);
  assert.equal(dynamic.customProgramCacheKey(), 'wet-road:dry:sora-spotlight-early-out-v3');
  dynamic.userData.shaderVariant = 'wet';
  assert.equal(dynamic.customProgramCacheKey(), 'wet-road:wet:sora-spotlight-early-out-v3');
});

test('a material shared by two worlds\' renderers is wrapped once: one key suffix, the guard for each installed renderer', () => {
  // Round 26: a Settings change across real and not real builds a fresh world (its own renderer) while module-level
  // materials are shared; a wrapper per renderer chained another layer and suffix onto them at every switch.
  const first = fixture(), second = fixture(), outsider = fixture(), material = new THREE.MeshStandardMaterial();
  material.customProgramCacheKey = () => 'shared-city-material';
  installSpotlightEarlyOut(first.renderer); first.submit(material);
  const compile = material.onBeforeCompile, version = material.version;
  installSpotlightEarlyOut(second.renderer); second.submit(material);
  assert.equal(material.onBeforeCompile, compile);
  assert.equal(material.version, version);
  assert.equal(material.customProgramCacheKey(), 'shared-city-material:sora-spotlight-early-out-v3');
  for (const renderer of [first.renderer, second.renderer]) {
    const shader = first.shader();
    material.onBeforeCompile(shader, renderer);
    assert.equal(shader.fragmentShader.split(guard).length, 2);
  }
  const elsewhere = outsider.shader();
  material.onBeforeCompile(elsewhere, outsider.renderer);
  assert.ok(!elsewhere.fragmentShader.includes(guard));
});

test('a clone that chains a wrapped source\'s hook (ArchitectureAmbient) is edited once: no second soraDirectionalShadow', () => {
  // Round 26: in a rebuilt world the shared source was already wrapped, its clone's hook called that wrapper and was
  // wrapped again, and the single-shadow edit ran twice ("'soraDirectionalShadow' : redefinition", program invalid).
  const first = fixture(), second = fixture(), source = new THREE.MeshStandardMaterial();
  installSpotlightEarlyOut(first.renderer); first.submit(source);
  const clone = source.clone(), chained = source.onBeforeCompile;
  clone.onBeforeCompile = function (shader, renderer) {
    chained.call(clone, shader, renderer);
    shader.vertexShader = 'attribute float architectureVisibility;\n' + shader.vertexShader;
  };
  installSpotlightEarlyOut(second.renderer); second.submit(clone);
  const shader = second.shader(), matrix = new THREE.Matrix4();
  shader.vertexShader = THREE.ShaderLib.standard.vertexShader;
  shader.uniforms.directionalShadowMatrix = { value: [matrix] };
  clone.onBeforeCompile(shader, second.renderer);
  assert.equal(shader.vertexShader.split('uniform mat4 soraDirectionalShadow;').length, 2);
  assert.equal(shader.vertexShader.split('soraDirectionalShadow * shadowWorldPosition;').length, 2);
  assert.equal(shader.fragmentShader.split(guard).length, 2);
  assert.ok(shader.vertexShader.startsWith('attribute float architectureVisibility;\n'));
  assert.equal(shader.uniforms.soraDirectionalShadow!.value, matrix);
});

test('a clone keyed after a wrapped source shares the key and the shader of one keyed before (no extra program)', () => {
  // Round 26: ArchitectureAmbient keys its clone `${source key}:sora-architecture-ambient-v1`. A fresh world's clones
  // are made before their sources are first drawn (unwrapped), a rebuilt world's after (wrapped): the stacked key
  // `...:early-out:ambient:early-out` compiled the same shader again as another program.
  const first = fixture(), second = fixture();
  const ambient = (source: THREE.MeshStandardMaterial) => {
    const clone = source.clone(), chained = source.onBeforeCompile, key = source.customProgramCacheKey();
    clone.onBeforeCompile = function (shader, renderer) {
      chained.call(clone, shader, renderer);
      shader.vertexShader = 'attribute float architectureVisibility;\n' + shader.vertexShader;
      shader.fragmentShader = shader.fragmentShader.replace('#include <aomap_fragment>', '#include <aomap_fragment>\n// ambient');
    };
    clone.customProgramCacheKey = () => `${key}:sora-architecture-ambient-v1`;
    return clone;
  };
  const plaster = () => {
    const material = new THREE.MeshStandardMaterial();
    material.customProgramCacheKey = () => 'sora-maintained-plaster-v1';
    return material;
  };
  installSpotlightEarlyOut(first.renderer); installSpotlightEarlyOut(second.renderer);
  const before = ambient(plaster());
  first.submit(before);
  const source = plaster();
  first.submit(source);
  const after = ambient(source);
  second.submit(after);
  assert.equal(before.customProgramCacheKey(), 'sora-maintained-plaster-v1:sora-architecture-ambient-v1:sora-spotlight-early-out-v3');
  assert.equal(after.customProgramCacheKey(), before.customProgramCacheKey());
  const unwrapped = ambient(new THREE.MeshStandardMaterial()), wrapped = new THREE.MeshStandardMaterial();
  first.submit(unwrapped); first.submit(wrapped);
  const later = ambient(wrapped);
  second.submit(later);
  assert.equal(later.customProgramCacheKey(), unwrapped.customProgramCacheKey());
  const shaders = [before, after].map(material => {
    const shader = first.shader(), matrix = new THREE.Matrix4();
    shader.vertexShader = THREE.ShaderLib.standard.vertexShader;
    shader.fragmentShader = THREE.ShaderLib.standard.fragmentShader;
    shader.uniforms.directionalShadowMatrix = { value: [matrix] };
    material.onBeforeCompile(shader, first.renderer);
    return shader;
  });
  assert.equal(shaders[1]!.vertexShader, shaders[0]!.vertexShader);
  assert.equal(shaders[1]!.fragmentShader, shaders[0]!.fragmentShader);
});

test('a late empty range leaves the program alone and the next view draws normally', () => {
  let draws = 0;
  const renderer = { renderBufferDirect() { draws++; } } as unknown as THREE.WebGLRenderer;
  installSpotlightEarlyOut(renderer);
  const scene = new THREE.Scene(), camera = new THREE.Camera();
  const geometry = new THREE.BoxGeometry(), material = new THREE.MeshStandardMaterial();
  const instances = new THREE.InstancedMesh(geometry,material,3);
  const batch = new THREE.BatchedMesh(1,24,36,material);
  const draw = (m: THREE.Mesh) => renderer.renderBufferDirect(camera,scene,m.geometry,material,m,
    { start: 0, count: geometry.index!.count, materialIndex: 0 });
  instances.count = 0;
  draw(instances);
  instances.count = 2;
  geometry.setDrawRange(0,0);
  draw(instances);
  draw(batch);
  assert.equal(draws,0);
  geometry.setDrawRange(0,Infinity);
  draw(instances);
  batch.addInstance(batch.addGeometry(geometry));
  batch.perObjectFrustumCulled = batch.sortObjects = false;
  batch.onBeforeRender(renderer,scene,camera,batch.geometry,material,null as unknown as THREE.Group);
  draw(batch);
  assert.equal(draws,2);
  batch.dispose(); instances.dispose(); material.dispose(); geometry.dispose();
});
