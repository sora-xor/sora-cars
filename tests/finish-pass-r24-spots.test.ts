import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as THREE from 'three';
import { StreetPoolField } from '../src/game/three/street-pools';
import { decorateRoadFinish } from '../src/game/three/road-finish';
import { RAIL_DAY, RAIL_STEEL, setRailBeam } from '../src/game/three/rail-finish';
import { decorateWorldGi, giSpotLevel, setGiSpotLayers, worldGi } from '../src/game/three/world-gi';
import { compileFor, forWarmSpotLayouts, shadowCasterBatches } from '../src/game/three/shader-warmup';

test('a streamed chunk compiles only the visited spot layouts and restores racing lights before any promise settles', async () => {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
  const lights = Array.from({ length: 13 }, () => new THREE.SpotLight());
  scene.add(...lights);
  const shops = lights.slice(0, 5), lamps = lights.slice(5, 11);
  const apply = (level: 0 | 1 | 2) => setGiSpotLayers(level, shops, lamps);
  apply(2);
  const rail = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial(), 2);
  const plain = new THREE.Mesh(rail.geometry, rail.material);
  plain.castShadow = rail.castShadow = true;
  const chunk = new THREE.Group().add(rail, plain);
  const captured: { spots: number; instanced: boolean[]; depth: boolean }[] = [];
  let done!: () => void;
  const finish = new Promise<void>(resolve => { done = resolve; });
  const renderer = {
    compileAsync(group: THREE.Scene, cam: THREE.Camera, target: THREE.Scene) {
      const meshes: THREE.Mesh[] = [];
      group.traverse(object => meshes.push(object as THREE.Mesh));
      let spots = 0;
      target.traverseVisible(object => { if (object instanceof THREE.SpotLight && cam.layers.test(object.layers)) spots++; });
      captured.push({ spots, instanced: meshes.map(mesh => !!(mesh as THREE.InstancedMesh).isInstancedMesh),
        depth: meshes.every(mesh => mesh.material instanceof THREE.MeshDepthMaterial) });
      return finish;
    },
  } as unknown as THREE.WebGLRenderer;
  const pending: Promise<void>[] = [];
  forWarmSpotLayouts(2, [2, 0], apply, () => {
    pending.push(compileFor(renderer, scene, camera, [rail, plain]));
    for (const batch of shadowCasterBatches(chunk)) pending.push(compileFor(renderer, scene, camera, batch(), { fog: false }));
  });
  assert.equal(lights.filter(light => camera.layers.test(light.layers)).length, 2);
  assert.deepEqual(captured, [
    { spots: 2, instanced: [true, false], depth: false }, { spots: 2, instanced: [true, false], depth: true },
    { spots: 13, instanced: [true, false], depth: false }, { spots: 13, instanced: [true, false], depth: true },
  ]);
  done(); await Promise.all(pending);
});

test('the active spot layout survives a failed variant submission and a single layout needs no switch', () => {
  const changes: number[] = [];
  assert.throws(() => forWarmSpotLayouts(0, [1, 2], level => changes.push(level), () => { throw Error('compile'); }), /compile/);
  assert.deepEqual(changes, [1, 0]);
  let submissions = 0;
  forWarmSpotLayouts(0, [0], level => changes.push(level), () => { submissions++; });
  assert.equal(submissions, 1); assert.deepEqual(changes, [1, 0]);
});

test('the selected layout warms once per course and fleet, including probe, alternate beam and shadow programs', async () => {
  const world = await readFile(new URL('../src/game/three/world.ts', import.meta.url), 'utf8');
  assert.match(world, /private selectGiSpotLayout\([^]*?if \(this\.warmSpotLayout === level\) return;[^]*?this\.localCarReflections\.invalidate\(\)/);
  assert.match(world, /private invalidateShaderWarmup\(\)[^]*?this\.warmGeneration\+\+;\s+this\.spotWarmups\.clear\(\)/);
  assert.match(world, /private setCourse\(course: Course\)[^]*?this\.invalidateShaderWarmup\(\)/);
  assert.match(world, /if \(this\.carFleet\?\.sync\([^]*?this\.invalidateShaderWarmup\(\)/);
  const draw = world.slice(world.indexOf('private draw(course: Course'));
  const select = draw.indexOf('this.selectGiSpotLayout(spotLevel)');
  const guard = draw.indexOf("if (preparation && preparation.state !== 'ready') return;");
  assert.ok(0 < select && select < guard && guard < draw.indexOf('this.periodCity.update('));
  const compile = world.slice(world.indexOf('if (!this.spotWarmups.has(this.warmSpotLayout)) {'), world.indexOf('// Build a nearby radiance probe'));
  for (const requirement of ['this.spotWarmups.set(layout, job)', 'this.localCarReflections.warm', 'this.localCarReflections.prepare',
    'shadowCasterBatches(this.scene)', 'Object.create(this.rails)', 'this.posts.material : this.railBeam', "job.state = 'ready'"]) {
    assert.ok(compile.includes(requirement), requirement);
  }
  assert.match(draw, /\.render\(this\.scene, this\.camera,[^]*?this\.output\.dataset\.shaderAsset = 'detailed'/);
});

function compilePoolReceiver(material: THREE.MeshStandardMaterial) {
  const shader = { vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader,
    uniforms: {} as Record<string, THREE.IUniform> };
  material.onBeforeCompile(shader as THREE.WebGLProgramParametersWithUniforms, null as unknown as THREE.WebGLRenderer);
  return shader;
}

test('street pools preserve the exact disabled road program and share live uniforms across cached variants', () => {
  const field = new StreetPoolField(), road = new THREE.MeshStandardMaterial(), steel = new THREE.MeshStandardMaterial();
  decorateRoadFinish(road);
  const before = compilePoolReceiver(road), oldKey = road.customProgramCacheKey();
  const steelKey = steel.customProgramCacheKey();
  field.decorate(road); field.decorate(steel, 'steel');
  const off = compilePoolReceiver(road);
  assert.equal(off.fragmentShader, before.fragmentShader);
  assert.equal(off.vertexShader, before.vertexShader);
  assert.equal(road.customProgramCacheKey(), oldKey);
  assert.equal(steel.customProgramCacheKey(), steelKey);
  const version = road.version;
  field.enabled = true;
  assert.ok(road.version > version);
  const active = compilePoolReceiver(road), rail = compilePoolReceiver(steel);
  assert.equal(active.uniforms.soraStreetPools, off.uniforms.soraStreetPools);
  assert.equal(active.uniforms.soraPoolBounds, rail.uniforms.soraPoolBounds);
  assert.equal(rail.uniforms.soraStreetPools, active.uniforms.soraStreetPools);
  assert.match(active.fragmentShader, /BRDF_Lambert\(material.diffuseContribution\)/);
  const addition = active.fragmentShader.indexOf('reflectedLight.directDiffuse += poolIrradiance');
  assert.ok(addition >= 0 && addition < active.fragmentShader.indexOf('reflectedLight.directDiffuse *= 1.0 - soraRoadPoolDim'));
  assert.doesNotMatch(active.fragmentShader, /RE_Direct\(poolLight/);
  assert.match(rail.fragmentShader, /RE_Direct\(poolLight,/);
  assert.notEqual(road.customProgramCacheKey(), oldKey);
  field.enabled = false;
  assert.equal(road.customProgramCacheKey(), oldKey);
  assert.equal(compilePoolReceiver(road).fragmentShader, before.fragmentShader);
  field.dispose();
});

test('street pool tiles retain all eleven overlapping sources, follow world transforms and publish only changed data', () => {
  const field = new StreetPoolField(), receiver = new THREE.MeshStandardMaterial(), scene = new THREE.Scene();
  field.enabled = true; field.decorate(receiver);
  const uniforms = compilePoolReceiver(receiver).uniforms;
  const texture = uniforms.soraStreetPools.value as THREE.DataTexture, bounds = uniforms.soraPoolBounds.value as THREE.Vector4;
  const data = texture.image.data as Float32Array, width = texture.image.width;
  const texel = (x: number, z: number) => Array.from(data.subarray((z * width + x) * 4, (z * width + x + 1) * 4));
  const slots = (x: number, z: number) => {
    const tx = Math.floor(x / 8), tz = Math.floor(z / 8);
    if (tx < bounds.x || tx > bounds.z || tz < bounds.y || tz > bounds.w) return [];
    const packed = texel(tx & (width - 1), tz & (width - 1)), result: number[] = [];
    for (const part of packed.slice(0, 2))
      for (let list = part; list; list >>>= 4) result.push((list & 15) - 1);
    return result;
  };
  const mount = new THREE.Group();
  mount.position.set(-129, 4, 0); scene.add(mount);
  const lights = Array.from({ length: 11 }, (_, i) => {
    const light = new THREE.SpotLight('#ffb870', 170, 12, .96, .8, 2);
    mount.add(light, light.target); light.position.set(i * .1, 2, -1); light.target.position.set(i * .1, 0, -1);
    return light;
  });
  const update = () => { scene.updateMatrixWorld(); field.update(lights.slice(0, 5), lights.slice(5)); };
  update();
  assert.deepEqual(slots(-129, -1), lights.map((_, i) => i));
  assert.deepEqual(slots(-128, 0), lights.map((_, i) => i));
  assert.deepEqual(slots(0, 0), [], 'a distant wrapped address is outside the occupied bounds');
  assert.deepEqual(texel(0, width), [-129, 6, -1, Math.fround(1 / 144)]);
  assert.deepEqual(texel(0, width + 1).map(v => v + 0), [0, 1, 0, Math.fround(Math.cos(.96))]);
  assert.deepEqual(texel(0, width + 2), [...lights[0].color.toArray().map(c => Math.fround(c * 170)), Math.fround(Math.cos(.96 * (1 - .8)))]);
  const version = texture.version;
  update(); assert.equal(texture.version, version);
  lights[1].intensity = 0; update();
  assert.ok(!slots(-129, -1).includes(1));
  assert.equal(texture.version, version + 1);
  lights[0].position.x += 128; update();
  assert.ok(slots(-1, -1).includes(0));
  assert.equal(texel(0, width)[0], -1);
  field.update([], []); assert.deepEqual(slots(-1, -1), []);
  field.dispose();
});

test('round 24 selects 13, 8 or 2 camera-visible spots while keeping all wet-road fixture data', () => {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
  camera.layers.enable(1); // The race sky also belongs to the beauty camera.
  const lights = Array.from({ length: 13 }, (_, i) => new THREE.SpotLight(0xffa870, i + 1, 12, .96, .8, 2));
  scene.add(...lights);
  const lamps = lights.slice(0, 6), shops = lights.slice(6, 11), heads = lights.slice(11);
  for (const level of [0, 1, 2, 0] as const) {
    setGiSpotLayers(level, shops, lamps);
    const visible = lights.filter(light => camera.layers.test(light.layers));
    assert.deepEqual(visible, level === 2 ? heads : level === 1 ? [...lamps, ...heads] : lights);
    for (const [index, light] of lights.entries()) {
      assert.equal(light.parent, scene);
      assert.equal(light.visible, true);
      assert.equal(light.intensity, index + 1);
    }
  }
  assert.deepEqual([-1, 0, 1, 1.5, 2, 3, NaN, Infinity].map(n => giSpotLevel(n, true)), [0, 0, 1, 1, 2, 2, 0, 0]);
  assert.equal(giSpotLevel(2, false), 0);
});

test('daytime steel stays one-sided under a shop pool and the night beam still shares its posts', async () => {
  const world = await readFile(new URL('../src/game/three/world.ts', import.meta.url), 'utf8');
  assert.match(world, /for \(const material of \[railMaterial, this\.railBeam\]\) this\.streetPools\.decorate\(material, 'steel'\)/);
  const field = new StreetPoolField(), steel = new THREE.MeshStandardMaterial(RAIL_STEEL);
  const beam = new THREE.MeshStandardMaterial(RAIL_STEEL), geometry = new THREE.BoxGeometry();
  const posts = new THREE.InstancedMesh(geometry, steel, 1), rails = new THREE.InstancedMesh(geometry, steel, 1);
  const previousLevels = worldGi.level.value.clone();
  try {
    worldGi.level.value.set(0, 0, 0, 0); // Sanjō by day: the round-23 night fill and wrapped spill are off.
    const originals = [steel, beam].map(material => {
      decorateWorldGi(material, { fill: .6, shops: .35, wrap: .55, floor: .1, key: 'rail-v6' });
      const key = material.customProgramCacheKey(), shader = compilePoolReceiver(material);
      field.decorate(material, 'steel');
      return { material, key, shader };
    });
    for (const [enabled, day] of [[false, true], [true, true], [true, false], [true, true], [false, true]] as const) {
      field.enabled = enabled;
      setRailBeam(rails, posts.material, beam, Number(day));
      assert.equal(rails.material, day ? beam : steel);
      assert.equal(posts.material, steel);
      for (const { material, key, shader } of originals) {
        const finish = material === beam && day ? RAIL_DAY : RAIL_STEEL;
        if (material === rails.material || material === posts.material) {
          assert.equal(material.color.getHexString(), finish.color.slice(1));
          assert.equal(material.metalness, finish.metalness);
          assert.equal(material.roughness, finish.roughness);
        }
        const program = compilePoolReceiver(material);
        assert.equal(program.vertexShader, shader.vertexShader);
        assert.equal(program.uniforms.soraGiLevel, shader.uniforms.soraGiLevel);
        assert.deepEqual(program.uniforms.soraGiLevel.value.toArray(), [0, 0, 0, 0]);
        if (!enabled) {
          assert.equal(material.customProgramCacheKey(), key);
          assert.equal(program.fragmentShader, shader.fragmentShader);
          continue;
        }
        const end = '#include <lights_fragment_end>';
        assert.equal(program.fragmentShader.slice(program.fragmentShader.indexOf(end)), shader.fragmentShader.slice(shader.fragmentShader.indexOf(end)));
        const pool = program.fragmentShader.slice(program.fragmentShader.indexOf('vec3 poolWorld ='), program.fragmentShader.indexOf(end));
        assert.match(pool, /poolLight\.direction = directionView;[\s\S]*?RE_Direct\(poolLight, geometryPosition, geometryNormal, geometryViewDir,/);
        assert.doesNotMatch(pool, /totalEmissiveRadiance|soraGiShops|soraGiLevel|soraGiAlbedo/);
      }
    }
    // The unmodified Three BRDF rejects light on the back of the fold before applying the steel's specular.
    const physical = THREE.ShaderChunk.lights_physical_pars_fragment;
    assert.match(physical, /#define RE_Direct\s+RE_Direct_Physical/);
    assert.match(physical, /void RE_Direct_Physical\([\s\S]*?float dotNL = saturate\( dot\( geometryNormal, directLight.direction \) \);\s*vec3 irradiance = dotNL \* directLight.color;/);
  } finally {
    worldGi.level.value.copy(previousLevels);
    steel.dispose(); beam.dispose(); geometry.dispose(); field.dispose();
  }
});
