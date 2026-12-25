import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { createFacetTexture, decorateRealAsphalt, decorateRealCover, REAL_COVERS, REAL_ROAD_DEFAULTS, realRoadOptions, updateRealGround, updateRealRoadLamps } from '../src/game/three/real/road';
import { createRealNoiseTexture, REAL_GROUND_GLSL, realGroundUniforms, shareRealGroundUniforms } from '../src/game/three/real/road-glsl';
import { TyreWater } from '../src/game/three/real/tyre-water';
import { configureReal, realOptionDefaults } from '../src/game/three/real/options';
import { StreetPoolField } from '../src/game/three/street-pools';
import { realGlossFragment, realSsrOn } from '../src/game/three/real/gloss';
import { realGroundSlope, realSoakedTailSetting } from '../src/game/three/real/ground-detail';
import { useRealLight } from '../src/game/three/real/frame';
import { decorateRoadFinish } from '../src/game/three/road-finish';
import { decorateKerb, pavingUniforms } from '../src/game/three/paving-joints';
import { guardrailGeometry } from '../src/game/three/infrastructure';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const renderer = {} as THREE.WebGLRenderer;
function program() {
  return { vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader,
    uniforms: {} } as unknown as Parameters<THREE.Material['onBeforeCompile']>[0];
}
const count = (source: string, text: string) => source.split(text).length - 1;
// Before any test touches the real picture: importing the modules bakes nothing.
const bakedAtImport = [realGroundUniforms.soraRealNoise.value];

test('the real asphalt composes after the road finish and hands its gloss to PIPELINE\'s helper', () => {
  const arm = new THREE.Texture();
  const material = new THREE.MeshStandardMaterial({ map: new THREE.Texture(), normalMap: new THREE.Texture(), roughnessMap: arm, aoMap: arm, metalnessMap: arm });
  const finish = decorateRoadFinish(material);
  finish.setEnabled(false);
  const before = material.customProgramCacheKey();
  decorateRealAsphalt(material);
  assert.equal(realGroundUniforms.soraRealMotion.value, REAL_ROAD_DEFAULTS.motion, 'initial shutter before any live adjustment');
  assert.equal(realSoakedTailSetting.x, REAL_ROAD_DEFAULTS.soakedTail, 'initial reflection strength before any live adjustment');
  assert.notEqual(material.customProgramCacheKey(), before);
  assert.ok(material.customProgramCacheKey().endsWith(':sora-real-asphalt-v3'));
  const shader = program(); material.onBeforeCompile(shader, renderer);
  const f = shader.fragmentShader, v = shader.vertexShader;
  assert.equal(count(f, 'soraRealBasin(sW.xz, sFoot)'), 1, 'reuse the standing water sample for lamp streaks');
  assert.match(f, /soraFilmContinuity\(sBasin\)/);
  const facets = f.indexOf('soraLightFacets(sW.xz, sFoot, max(sDepth, sPool))');
  const exposure = f.indexOf('soraRealGroundGloss *= 1. - .135 * sExposed');
  assert.ok(facets > 0 && exposure > facets);
  assert.ok(exposure < f.indexOf('sSlope += soraRealWaterSlope('), 'the lighting and traced reflection see the same film');
  for (const chunk of ['map_fragment', 'normal_fragment_maps', 'roughnessmap_fragment', 'lights_physical_fragment', 'lights_fragment_begin',
    'lights_fragment_end', 'opaque_fragment', 'dithering_fragment']) assert.equal(count(f, `#include <${chunk}>`), 1, chunk);
  // decorateRealGloss is a no-op outside the real picture (as here); applied to this source it writes the gloss after
  // the road finish's metadata alpha, and the variable names do not collide.
  const composed = realGlossFragment(f, 'soraRealGroundGloss');
  const finishAlpha = composed.indexOf('gl_FragColor.a = .875;'), gloss = composed.indexOf('gl_FragColor.a = 1.0 - soraRealGloss;');
  assert.ok(finishAlpha > 0 && gloss > finishAlpha, 'gloss alpha is written after every other alpha');
  assert.equal(count(composed, 'float soraRealGloss'), 1);
  assert.equal(count(composed, 'uniform float soraRealSsrOn'), 1);
  assert.equal(count(f, 'gl_FragColor.a = 1.'), 0, 'the asphalt itself leaves the alpha to the helper');
  // The ground state is set before the physical material reads it.
  assert.ok(f.indexOf('roughnessFactor = sRough;') < f.indexOf('#include <lights_physical_fragment>'));
  assert.ok(f.indexOf('material.specularColor = vec3(mix(.04, soraRealFilmF0') < f.indexOf('#include <lights_fragment_begin>'));
  // Road space and the scan at its authored 3 m.
  assert.ok(v.includes('attribute float roadWidth;') && v.includes('soraRealRoad = vec3(uv * 6.'));
  assert.ok(v.includes('uv.y * 2.'), 'the 3 m scan along a 6 m ribbon UV');
  for (const name of Object.keys(realGroundUniforms)) assert.equal(shader.uniforms[name], realGroundUniforms[name as keyof typeof realGroundUniforms]);
  assert.ok(shader.uniforms.soraRealManhole && shader.uniforms.soraRealGrate, 'decals bound');
  assert.equal(material.transparent, false);
  // The water's slope comes from the final gloss through the function PIPELINE's reflections call (one mask, not two).
  assert.ok(f.indexOf('soraRealGroundGloss = (1. - sRough)') < f.indexOf('sSlope += soraRealWaterSlope(sRings, sPockets, sW.xz, sFoot, soraRealGroundGloss);'));
});

test('the asphalt reads live tyre tracks across shader rebuilds and keeps separate races isolated', () => {
  const road = new THREE.MeshStandardMaterial(), other = new THREE.MeshStandardMaterial();
  const water = new TyreWater();
  decorateRealAsphalt(road, water);
  decorateRealAsphalt(other);
  const first = program(), rebuilt = program(), separate = program();
  road.onBeforeCompile(first, renderer);
  road.onBeforeCompile(rebuilt, renderer);
  other.onBeforeCompile(separate, renderer);
  for (const [name, uniform] of Object.entries(water.uniforms)) {
    assert.equal(first.uniforms[name], uniform, name);
    assert.equal(rebuilt.uniforms[name], uniform, name);
    assert.notEqual(separate.uniforms[name], uniform, name);
  }
  const f = rebuilt.fragmentShader;
  const wake = f.indexOf('sWake = tyreWater(');
  const depth = f.search(/sDepth\s*=[^;]*sWake\.x/);
  const gloss = f.indexOf('soraRealGroundGloss = (1. - sRough)');
  assert.ok(wake >= 0 && wake < depth && depth < gloss, 'a passing tyre changes the film before reflections read its gloss');
});

test('ground covers wet only what faces up and keep their own film roughness', () => {
  // As infrastructure.ts composes it: decorateKerb's joints, then the real cover.
  const material = new THREE.MeshStandardMaterial({ map: new THREE.Texture() });
  decorateKerb(material);
  decorateRealCover(material, REAL_COVERS.kerb);
  const shader = program(); material.onBeforeCompile(shader, renderer);
  // The real kerb draws its own wet flags in place of decorateKerb's tone.
  assert.ok(shader.fragmentShader.includes('diffuseColor.rgb *= mix(1., soraTone, soraPavingStrength * 0.);'));
  assert.ok(shader.fragmentShader.includes('cFilm = max(cFilm, sPuddle);'));
  assert.ok(shader.fragmentShader.includes('vec2 cSlope = cSlabSlope + soraRealGroundSlope(cW, cFoot, soraRealGroundGloss);'));
  assert.ok(shader.fragmentShader.includes('float cUp = smoothstep(.55, .85, cGeo.y);'));
  assert.ok(shader.fragmentShader.includes(`roughnessFactor = mix(${REAL_COVERS.kerb.dry.toFixed(3)}, ${REAL_COVERS.kerb.wet.toFixed(3)}, cFilm);`));
  // (Round 27, seventh pass: a wet joint's groove takes most of the film's mirror away.)
  assert.ok(shader.fragmentShader.includes('soraRealGroundGloss = (1. - roughnessFactor) * cUp * (1. - .75 * soraRealCoverGroove);'));
  assert.ok(material.customProgramCacheKey().includes('sora-real-cover-kerb'));
  for (const cover of Object.values(REAL_COVERS)) {
    assert.ok(cover.wet < cover.dry, `${cover.key}: a film is smoother than the dry surface`);
    assert.ok(cover.darken > 0 && cover.darken < 1);
  }
});

test('wet street glints follow visible lamps and shop colours and reset across cuts', () => {
  const material = new THREE.MeshStandardMaterial();
  decorateRealAsphalt(material);
  const shader = program(); material.onBeforeCompile(shader, renderer);
  const u = shader.uniforms;
  const camera = new THREE.PerspectiveCamera();
  camera.position.set(6, 2, 5);
  const lamps = [{ lens: new THREE.Vector3(6, 8, 10) }, { lens: new THREE.Vector3(9, 8, 1) }];
  const fixture = { colour: new THREE.Color(1, .6, .1), intensity: 420 };
  const shop = new THREE.SpotLight(new THREE.Color(.2, .3, 1), 120);
  shop.position.set(10, 3, -7);
  const update = () => updateRealRoadLamps(camera, lamps, fixture, [shop]);
  updateRealGround(1, 0, 0);
  update();
  assert.equal(u.soraLampCount.value, 1, 'only the lamp ahead of the eye');
  assert.deepEqual(u.soraLampDirections.value[0].toArray(), [.6, -.8, 6, .2], 'horizontal bearing, lens height and inverse range');
  assert.equal(u.soraShopCount.value, 1);
  const colour = u.soraShopScatter.value[0] as THREE.Color;
  assert.ok(colour.b > 0 && Math.abs(colour.r / colour.b - .2) < 1e-6);
  configureReal('road', { strokes: -1 });
  assert.equal(u.soraRoadStrokes.value, 0, 'the pigment wash can be removed independently');
  assert.equal(u.soraLampCount.value, 1);
  configureReal('road', { strokes: REAL_ROAD_DEFAULTS.strokes, lampScatter: 0 });
  update();
  assert.equal(u.soraRoadStrokes.value, 1);
  assert.equal(u.soraLampCount.value + u.soraShopCount.value, 0, 'disabled scatter clears both light lists');
  configureReal('road', { lampScatter: REAL_ROAD_DEFAULTS.lampScatter });
  update();
  camera.rotation.y = Math.PI;
  update();
  assert.equal(u.soraShopCount.value, 0);
  assert.equal(colour.b, 0, 'cleared the earlier shop');
  assert.deepEqual(u.soraLampDirections.value[0].toArray(), [0, 1, 6, .2]);
  updateRealGround(0, 0, 0);
  update();
  assert.equal(u.soraLampCount.value, 0);
  assert.ok(u.soraLampDirections.value.every((dir: THREE.Vector4) => dir.lengthSq() === 0), 'a dry scene keeps no old slots');
  material.dispose();
});

test('dry sunrise catches the dim lamp lenses without enabling water, and clears at noon', () => {
  const material = new THREE.MeshStandardMaterial();
  decorateRealAsphalt(material);
  const shader = program();
  material.onBeforeCompile(shader, renderer);
  const u = shader.uniforms, camera = new THREE.PerspectiveCamera();
  const fixture = { colour: new THREE.Color(1, .6, .1), intensity: 0, lens: 109 };
  const update = () => updateRealRoadLamps(camera, [{ lens: new THREE.Vector3(-4, 6, -22) }], fixture, []);
  updateRealGround(0, 0, 0);
  update();
  assert.equal(u.soraLampCount.value, 1);
  assert.ok(u.soraLampScatter.value.r > 0 && u.soraLampScatter.value.r < 1);
  assert.equal(realGroundUniforms.soraRealWet.value, 0);
  fixture.lens = 0;
  update();
  assert.equal(u.soraLampCount.value, 0);
  assert.equal(u.soraLampScatter.value.r, 0);
  assert.equal(u.soraRoadSunrise.value, 0);
  material.dispose();
});

test('the ground uniforms follow the game and the live options, clamped', () => {
  realRoadOptions();
  assert.deepEqual(realOptionDefaults().road, REAL_ROAD_DEFAULTS);
  updateRealGround(.85, 0, 12.5);
  assert.equal(realGroundUniforms.soraRealWet.value, .85);
  assert.equal(realGroundUniforms.soraRealRain.value, 0);
  assert.equal(realGroundUniforms.soraRealTime.value, 12.5);
  // Where it rains the road is soaked.
  updateRealGround(.4, 1, 12.5);
  assert.deepEqual([realGroundUniforms.soraRealWet.value, realGroundUniforms.soraRealRain.value], [1, 1]);
  updateRealGround(Number.NaN, 4, Number.POSITIVE_INFINITY);
  assert.deepEqual([realGroundUniforms.soraRealWet.value, realGroundUniforms.soraRealRain.value, realGroundUniforms.soraRealTime.value], [1, 1, 0]);
  updateRealGround(Number.NaN, Number.NaN, 0);
  assert.deepEqual([realGroundUniforms.soraRealWet.value, realGroundUniforms.soraRealRain.value], [0, 0]);
  // LIGHT's rain in the picture (its object registered with the pipeline) wets the road on a dry race.
  const light = { exposure: 1, white: new THREE.Vector3(1, 1, 1), bloom: 1, haze: new THREE.Color(), rain: .6 };
  useRealLight(light);
  updateRealGround(.3, 0, 0);
  assert.equal(realGroundUniforms.soraRealRain.value, .6);
  assert.equal(realGroundUniforms.soraRealWet.value, 1);
  // Even a drizzle in the picture soaks a road the dawn has half dried.
  light.rain = .2;
  updateRealGround(.2, 0, 0);
  assert.ok(realGroundUniforms.soraRealWet.value > .7);
  light.rain = 0;
  updateRealGround(.3, 0, 0);
  assert.equal(realGroundUniforms.soraRealWet.value, .3);
  configureReal('road', { wetBias: -.5, puddles: 0, ripples: .5 });
  updateRealGround(.85, 0, 1);
  assert.ok(Math.abs(realGroundUniforms.soraRealWet.value - .35) < 1e-9);
  assert.equal(realGroundUniforms.soraRealPuddleGain.value, 0);
  assert.equal(realGroundUniforms.soraRealRippleGain.value, .5);
  configureReal('road', { wetBias: 0, puddles: 1, ripples: 1 });
  assert.throws(() => configureReal('road', { puddle: 1 }), /Unknown real picture option road.puddle/);
  // Time wraps well inside float precision.
  updateRealGround(1, 1, 5000);
  assert.ok(realGroundUniforms.soraRealTime.value < 4096);
});

test('the shared reflection GLSL exposes the slope PIPELINE bends its rays by', () => {
  for (const fn of ['vec2 soraRealGroundSlope(vec3 world, float footprint, float gloss)', 'vec3 soraRealRipples(vec2 xz, float footprint)',
    'vec2 soraRealWaterSlope(vec3 rings, vec2 xz, float footprint, float gloss)',
    'vec2 soraRealUndulationSlope(vec2 xz, float footprint)']) assert.ok(REAL_GROUND_GLSL.includes(fn), fn);
  // No uniform shares a name with a function (GLSL would reject the program).
  const uniforms = [...REAL_GROUND_GLSL.matchAll(/uniform (?:float|vec2|sampler2D) (\w+);/g)].map(m => m[1]!);
  const functions = [...REAL_GROUND_GLSL.matchAll(/^\w+ (\w+)\(/gm)].map(m => m[1]!);
  assert.equal(uniforms.filter(u => functions.includes(u)).length, 0);
  assert.deepEqual(uniforms.sort(), Object.keys(realGroundUniforms).sort());
  const shader = { uniforms: {} as Record<string, THREE.IUniform> };
  shareRealGroundUniforms(shader);
  assert.equal(shader.uniforms.soraRealWet, realGroundUniforms.soraRealWet);
  // Registered with PIPELINE's reflection pass (two-argument form) when the road's options are first used.
  realRoadOptions();
  assert.equal(realGroundSlope().glsl, REAL_GROUND_GLSL);
  // Review (round 27): the two-argument form guessed gloss .95, inside the soaked band, for any standing water; gone,
  // so no caller can take its guess for the material's gloss (PIPELINE calls the three-argument form).
  assert.ok(!/vec2 soraRealGroundSlope\(vec3 world, float footprint\)/.test(REAL_GROUND_GLSL));
  assert.equal(REAL_GROUND_GLSL.split('vec2 soraRealGroundSlope(').length - 1, 1);
  assert.equal(realGroundSlope().uniforms, realGroundUniforms);
});

test('the baked ground noise tiles, and its gradient channels are the slope of its value channel', () => {
  const texture = createRealNoiseTexture(), data = texture.image.data as Uint8Array, size = texture.image.width;
  assert.equal(size, 256); assert.equal(texture.wrapS, THREE.RepeatWrapping); assert.equal(texture.generateMipmaps, true);
  const at = (x: number, y: number, c: number) => data[((((y % size) + size) % size) * size + (((x % size) + size) % size)) * 4 + c]! / 255;
  let mean = 0, error = 0, n = 0;
  for (let y = 3; y < size; y += 17) for (let x = 5; x < size; x += 13) {
    mean += at(x, y, 0);
    // Central difference over two texels (a quarter lattice cell) against the stored gradient (lattice units).
    const slopeX = (at(x + 1, y, 0) - at(x - 1, y, 0)) / (2 / 8), slopeY = (at(x, y + 1, 0) - at(x, y - 1, 0)) / (2 / 8);
    error += Math.abs(slopeX - (at(x, y, 1) * 3 - 1.5)) + Math.abs(slopeY - (at(x, y, 2) * 3 - 1.5)); n++;
  }
  assert.ok(Math.abs(mean / n - .5) < .08, `mean ${mean / n}`);
  assert.ok(error / (2 * n) < .06, `gradient error ${error / (2 * n)}`);
  // Seamless: the last texel column continues into the first.
  let seam = 0;
  for (let y = 0; y < size; y++) seam = Math.max(seam, Math.abs(at(size - 1, y, 0) - at(0, y, 0)));
  assert.ok(seam < .12, `seam ${seam}`);
});

test('street pools keep their pixel and clean programs outside the real picture', () => {
  const field = new StreetPoolField(), material = new THREE.MeshStandardMaterial();
  field.enabled = true;
  field.decorate(material);
  assert.equal(material.customProgramCacheKey().endsWith(':sora-street-pools-diffuse-1'), true);
  const shader = program(); material.onBeforeCompile(shader, renderer);
  assert.ok(shader.fragmentShader.includes('vec3 poolIrradiance = vec3(0.);'), 'the diffuse gather, as before');
  field.dispose();
});

test('the pixel and clean pictures build the guard rail as before: only the real picture rolls its folds', () => {
  // world.ts keeps its pinned construction line (tests/finish-pass-r22-daylight.test.ts); the profile keys itself on
  // the picture, so outside the real picture the beam is the same faceted geometry, vertex for vertex.
  const world = readFileSync(new URL('../src/game/three/world.ts', import.meta.url), 'utf8');
  assert.match(world, /this\.rails = new THREE\.InstancedMesh\(guardrailGeometry\(\), railMaterial, 200\);/);
  assert.match(world, /if \(isRealPicture\(\)\) for \(const material of \[railMaterial, this\.railBeam\]\) decorateRealRail\(material\);/);
  const infrastructure = readFileSync(new URL('../src/game/three/infrastructure.ts', import.meta.url), 'utf8');
  assert.match(infrastructure, /export function guardrailGeometry\(rolled = isRealPicture\(\)\)/);
  const plain = guardrailGeometry(), faceted = guardrailGeometry(false), rolled = guardrailGeometry(true);
  // Pinned: the digest of claude/r26-base's guardrailGeometry() (positions, normals, uvs, index), so the pixel and clean
  // beam cannot drift together with this code. The default (outside the real picture) is that same beam.
  const digest = (geometry: THREE.BufferGeometry) => {
    const hash = createHash('sha256');
    for (const name of ['position', 'normal', 'uv']) {
      const attribute = geometry.getAttribute(name);
      if (attribute) hash.update(name).update(Buffer.from(new Float32Array(attribute.array as ArrayLike<number>).buffer));
    }
    if (geometry.index) hash.update('index').update(Buffer.from(new Uint32Array(geometry.index.array as ArrayLike<number>).buffer));
    return hash.digest('hex').slice(0, 32);
  };
  assert.equal(digest(faceted), 'f850cc3fa3bd6697e3944a019b225039');
  assert.equal(digest(plain), 'f850cc3fa3bd6697e3944a019b225039');
  assert.notEqual(digest(rolled), digest(faceted));
});

test('road paint returns the lights toward the eye (glass beads) and keeps a sky-glow floor; the asphalt does not', () => {
  const material = new THREE.MeshStandardMaterial({ map: new THREE.Texture() });
  decorateRoadFinish(material).setEnabled(false);
  decorateRealAsphalt(material);
  const shader = program(); material.onBeforeCompile(shader, renderer);
  const f = shader.fragmentShader;
  // The wrapper sits before main, after the physical chunk and the road finish's own wrapper, so every direct light
  // (three's spots, the street pools' RE_Direct calls) passes through it; it calls the earlier RE_Direct first.
  const wrapper = f.indexOf('void soraRealPaintDirect('), main = f.indexOf('void main() {');
  assert.ok(f.indexOf('#include <lights_physical_pars_fragment>') < wrapper && wrapper < main);
  assert.ok(f.indexOf('#define RE_Direct soraRoadDirect') < wrapper, 'after the road finish wrapper');
  assert.ok(f.indexOf('#define RE_Direct soraRealPaintDirect') > wrapper && f.indexOf('#define RE_Direct soraRealPaintDirect') < main);
  assert.ok(f.slice(wrapper, main).includes('RE_Direct(directLight, geometryPosition'), 'the material response first');
  // Only painted pixels: the mask is the paint's, set before the lights, and cleared under a cover or grate.
  assert.ok(f.indexOf('soraRealPaintMask = sMarked;') > f.indexOf('float sMarked = max(sPaint, sYellow);'));
  assert.ok(f.indexOf('soraRealPaintMask = sMarked;') < f.indexOf('#include <lights_physical_fragment>'));
  // A cover, a kerb grate, and (round 27, fourth pass) a gutter lid's steel grating.
  assert.equal(count(f, 'soraRealPaintMask *= 1. - sIn;'), 3);
  assert.ok(f.indexOf('soraRealGlowGain * soraRealPaintMask * BRDF_Lambert(material.diffuseColor);') < f.indexOf('#include <lights_fragment_end>'));
  assert.equal(shader.uniforms.soraRealPaintRetro.value, REAL_ROAD_DEFAULTS.paintRetro);
  assert.equal(shader.uniforms.soraRealPaintGlow.value, REAL_ROAD_DEFAULTS.paintGlow);
});

test('a real course makes no lane-ribbon materials, so none stays registered with the street pools', () => {
  // The teardown finds a course's materials through the road; paint and yellow exist only with their ribbons.
  const world = readFileSync('src/game/three/world.ts', 'utf8');
  const legacy = world.indexOf("if (!isRealPicture()) {\n      const stripes =");
  assert.ok(legacy > 0, 'paint made inside the legacy-ribbon branch');
  const material = world.indexOf("new THREE.MeshStandardMaterial({ color: colour === 'white' ? '#d7cebe' : '#c2a368'");
  assert.ok(material > legacy && world.indexOf('if (!stripes[colour].length) continue;', legacy) < material);
  assert.ok(world.indexOf('this.streetPools.decorate(paint);', material) > material);
  assert.ok(!world.includes('[ground, shoulder, paint, yellow]'));
});

test('the road never sets PIPELINE\'s realSsrOn: the local cube capture keeps its environment specular', () => {
  realSsrOn.value = 0;
  realRoadOptions();
  updateRealGround(1, 1, 3);
  assert.equal(realSsrOn.value, 0);
  assert.ok(!('ssrPreview' in REAL_ROAD_DEFAULTS));
});

test('the wet asphalt sparkles and its film breaks into dashes at the pixel\'s own scale, with small sparse rings', () => {
  // The stones: a stationary white-noise mask, one cell in four, mipmapped and anisotropy filtered (a pixel reads the
  // share in its own footprint), no lattice of its own. The other channels are glyphs, pigment and warmth.
  const facets = createFacetTexture(), rgba = facets.image.data as Uint8Array, size = facets.image.width;
  const data = rgba.filter((_, i) => i % 4 === 0);
  assert.equal(size, 512); assert.equal(facets.format, THREE.RGBAFormat); assert.equal(facets.generateMipmaps, true);
  assert.deepEqual([...rgba.slice(1, 4)], [0, 51, 128], 'blank lettering and neutral pigment while the painting loads');
  assert.equal(facets.minFilter, THREE.LinearMipmapLinearFilter); assert.ok(facets.anisotropy >= 8);
  let on = 0, along = 0, across = 0;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const v = data[y * size + x]! > 0 ? 1 : 0, right = data[y * size + ((x + 1) % size)]! > 0 ? 1 : 0, below = data[((y + 1) % size) * size + x]! > 0 ? 1 : 0;
    on += v; along += v * right; across += v * below;
  }
  const share = on / (size * size);
  assert.ok(Math.abs(share - .25) < .01, `share ${share}`);
  // Neighbours independent: the joint share of two stones side by side is the share squared.
  for (const pair of [along, across]) assert.ok(Math.abs(pair / (size * size) - share * share) < .006, `pair ${pair / (size * size)}`);
  assert.deepEqual([...rgba.slice(0, 128)], [...(createFacetTexture().image.data as Uint8Array).slice(0, 128)], 'the same stones every build');

  const material = new THREE.MeshStandardMaterial({ map: new THREE.Texture() });
  decorateRoadFinish(material).setEnabled(false);
  decorateRealAsphalt(material);
  const shader = program(); material.onBeforeCompile(shader, renderer);
  const f = shader.fragmentShader;
  assert.equal(shader.uniforms.soraRealFacets.value.name, 'Real road facets');
  assert.equal(shader.uniforms.soraRealSparkleGain.value, REAL_ROAD_DEFAULTS.sparkle);
  // Each direct light's specular takes the sparkle inside the wrapper (the paint's beads add to the diffuse).
  const wrapper = f.slice(f.indexOf('void soraRealPaintDirect('), f.indexOf('void main() {'));
  assert.ok(wrapper.includes('reflectedLight.directSpecular = specularBefore + specularAdded * soraRealSparkle;'));
  // Set before the lights, never on paint or standing water; the film's gloss loses up to .45 where the stones crowd.
  const sparkle = f.indexOf('soraRealSparkle = mix(1., min(sStones, 4.), sBare);');
  assert.ok(sparkle > f.indexOf('float sMarked = max(sPaint, sYellow);') && sparkle < f.indexOf('#include <lights_fragment_begin>'));
  assert.ok(f.includes('float sBare = soraRealSparkleGain * (1. - sPool) * (1. - sMarked);'));
  assert.ok(f.indexOf('soraRealGroundGloss *= 1. - .45 * sBare * sCover') > f.indexOf('soraRealGroundGloss = (1. - sRough)'));
  assert.ok(f.indexOf('soraRealGroundGloss *= 1. - .45 * sBare * sCover') < f.indexOf('soraRealWaterSlope(sRings, sPockets, sW.xz, sFoot, soraRealGroundGloss)'),
    'the slope reads the final gloss, as PIPELINE does');

  // The fine band follows the pixel (octaves of 4 cm and up, cross-faded) at a fixed slope, on the shared option.
  const undulation = REAL_GROUND_GLSL.slice(REAL_GROUND_GLSL.indexOf('vec2 soraRealUndulationSlope('), REAL_GROUND_GLSL.indexOf('float soraRealBasin('));
  assert.ok(undulation.includes('float fineLod = log2(max(footprint * 3., .04) / .04)'));
  assert.ok(undulation.includes('.016 * soraRealFineGain'));
  // Nothing fixed between the grain (2.5 cm) and the slow wander (0.7 m): no 10-20 cm cells to fold a reflection.
  const fixed = [...undulation.matchAll(/soraRGNoise(?:Tex|Moving)\(xz \/ ([\d.]+) /g)].map(m => Number(m[1]));
  assert.ok(fixed.length >= 3, 'the bands are found');
  assert.deepEqual(fixed.filter(l => l > .03 && l < .6), []);
  realRoadOptions();
  configureReal('road', { fine: .5, sparkle: 3 });
  assert.equal(realGroundUniforms.soraRealFineGain.value, .5);
  assert.equal(shader.uniforms.soraRealSparkleGain.value, 1, 'clamped to 0-1');
  configureReal('road', { fine: 1, sparkle: 1 });

  // Rain rings: 7.5 and 12 cm, in at most a third of the cells, about 0.4 s, anywhere in their cell.
  assert.ok(REAL_GROUND_GLSL.includes('soraRGRingLayer(xz, .7, 3.7, 2.7, .0033 * gain, rain * (.15 + .18 * rain), .075, .15, fx, fz)'));
  assert.ok(REAL_GROUND_GLSL.includes('soraRGRingLayer(xz + vec2(.21, .13), 1.1, 17.3, 2.2, .0055 * gain, rain * (.12 + .15 * rain), .12, .15, fx, fz)'));
  assert.ok(REAL_GROUND_GLSL.includes('vec2 centre = margin + (1. - 2. * margin) * vec2('));
  // Their rings stay inside the cell with room to spare (the edge cap never binds): 1.3 reach under .15 of the cell.
  for (const [cell, reach] of [[.7, .075], [1.1, .12]] as const) assert.ok(1.3 * reach <= .15 * cell, `cell ${cell}`);
});

test('a world keeps its picture family: its road and rails are built once for it, never switched in place (review 2 #9)', () => {
  // A change between real and not real disposes the world and builds a fresh one (the race world's getter; the
  // pipeline tests), so the world's road and rails never switch family in place: that path is gone.
  const world = readFileSync(new URL('../src/game/three/world.ts', import.meta.url), 'utf8');
  const at = world.indexOf('  private setCourse(course: Course): void {');
  const setCourse = world.slice(at, world.indexOf('    this.invalidateShaderWarmup();', at));
  assert.ok(setCourse.includes('if (this.course === course) return;'), 'the same course is not rebuilt');
  assert.ok(!setCourse.includes('useRoadPicture'), 'no in-place switch of the road');
  for (const gone of ['railSets', 'finishRails(']) assert.ok(!world.includes(gone), `${gone} (the other family's rails) is gone`);
  assert.ok(world.includes('get roadMaterial(): THREE.MeshStandardMaterial { return this.roadReal ? this.roadMaterials.real! : this.roadMaterials.legacy; }'));
  // The real road's roadWidth with the real material only; the legacy lane ribbons only outside the real picture.
  assert.ok(world.includes('realRoad = this.roadReal && material === this.roadMaterial'));
  // Neither picture's road material is disposed with a course; the finish the kerbs share is off in real.
  assert.ok(world.includes('if (material !== this.roadMaterials.legacy && material !== this.roadMaterials.real) oldMaterials.add(material);'));
  const use = world.slice(world.indexOf('  private useRoadPicture(real: boolean): void {'), at);
  assert.ok(use.includes('this.roadFinish.setEnabled(!real);'));
  // The real road decorated as before: the finish (off) under the wet asphalt.
  const finish = use.indexOf('decorateRoadFinish(road).setEnabled(false);');
  assert.ok(finish >= 0 && finish < use.indexOf('decorateRealAsphalt(road, this.tyreWater);'));
  // The rails are finished where the course builds them (bounce light, zinc in the real picture, pools).
  for (const step of ["decorateWorldGi(material, { fill: .6, shops: .35, wrap: .55, floor: .1, key: 'rail-v6' })",
    'if (isRealPicture()) for (const material of [railMaterial, this.railBeam]) decorateRealRail(material);',
    "this.streetPools.decorate(material, 'steel')"]) assert.ok(world.includes(step), step);
});

test('the old pictures pay nothing for the real ground: its noise and stones bake on first real use', () => {
  assert.deepEqual(bakedAtImport, [null]);
  realRoadOptions();
  assert.equal(realGroundUniforms.soraRealNoise.value?.image.width, 256);
  const shader = { uniforms: {} as Record<string, THREE.IUniform> };
  shareRealGroundUniforms(shader);
  assert.equal(shader.uniforms.soraRealNoise!.value, realGroundUniforms.soraRealNoise.value, 'one texture, made once');
  assert.equal(realGroundSlope().uniforms.soraRealNoise!.value, realGroundUniforms.soraRealNoise.value);
});

test('a damp road keeps a few wet patches, not a mirror; a soaked one films everywhere', () => {
  // The filmed share from the shader's own curve (asphalt and covers alike) over the baked noise's patch channel.
  const material = new THREE.MeshStandardMaterial({ map: new THREE.Texture() });
  decorateRoadFinish(material).setEnabled(false);
  decorateRealAsphalt(material);
  const shader = program(); material.onBeforeCompile(shader, renderer);
  const curve = /sLift = ([\d.]+) \* smoothstep\(([\d.]+), ([\d.]+), sWet\) - ([\d.]+);/.exec(shader.fragmentShader);
  assert.ok(curve, 'the asphalt curve');
  const [gain, from, to, drop] = curve!.slice(1).map(Number) as [number, number, number, number];
  const cover = new THREE.MeshStandardMaterial({ map: new THREE.Texture() }); decorateKerb(cover); decorateRealCover(cover, REAL_COVERS.kerb);
  const coverShader = program(); cover.onBeforeCompile(coverShader, renderer);
  assert.ok(coverShader.fragmentShader.includes(`cLift = ${curve![1]} * smoothstep(${curve![2]}, ${curve![3]}, soraRealWet) - ${curve![4]};`), 'the covers dry alike');
  const noise = createRealNoiseTexture().image.data as Uint8Array, n = noise.length / 4;
  const smooth = (x: number) => { const u = Math.min(1, Math.max(0, (x - from) / (to - from))); return u * u * (3 - 2 * u); };
  const share = (wet: number) => { const lift = gain * smooth(wet) - drop; let c = 0; for (let i = 0; i < n; i++) if (noise[i * 4 + 3]! / 255 + lift > 0) c++; return c / n; };
  assert.equal(share(.45), 0);
  assert.ok(share(.6) > .05 && share(.6) < .25, `damp .6: ${share(.6)}`);
  assert.ok(share(.75) > .8, `.75: ${share(.75)}`);
  assert.equal(share(.85), 1, 'Tokyo\'s damp default films everywhere');
});

test('runoff gathers on the crown side of each wheel path and deep water submerges both shoulders', () => {
  const material = new THREE.MeshStandardMaterial();
  decorateRealAsphalt(material);
  const shader = program(); material.onBeforeCompile(shader, renderer);
  const f = shader.fragmentShader;
  // Probe a resolved rut in a downpour, with no local grain variation.
  const slope = /sBankSlope = ([\d.]+) \* sRutQ \* sRut \* sign\(sAcross - sLane\)/.exec(f);
  const lift = /sDrain = sRelief \+ ([\d.]+) \* sBankSlope \+ ([\d.]+) \* max\(sBankSlope, 0\.\)/.exec(f);
  const limit = /sLowRest -= max\((-?[\d.]+), sDrain\) \* sSoaked/.exec(f);
  const shoulder = /sPool = smoothstep\(sLevel - sBank, sLevel \+ sBank \+ ([\d.]+) \* sSoaked, sLow\)/.exec(f);
  assert.ok(slope && lift && limit && shoulder);
  const pooled = (q: number, wheel: number, depth: number) => {
    const grade = Number(slope[1]) * q * Math.exp(-q * q) * wheel;
    const drain = Number(lift[1]) * grade + Number(lift[2]) * Math.max(grade, 0);
    return THREE.MathUtils.smoothstep(depth - Math.max(Number(limit[1]), drain), -.015, .015 + Number(shoulder[1]));
  };
  for (const wheel of [-1, 1]) {
    const lip = Math.SQRT1_2 * wheel;
    assert.ok(pooled(-lip, wheel, .04) > .75);
    assert.ok(pooled(lip, wheel, .04) < .1);
    assert.equal(pooled(lip, wheel, .2), 1);
    assert.equal(pooled(-lip, wheel, -.1), 0);
  }
  assert.equal(count(f, 'soraRGNoiseTex(sInkUV / vec2(.29, .23)'), 1, 'the paint and wet stone share their texture');
  assert.ok(f.includes('float sScour = sSoaked * smoothstep('), 'dry sunrise lamps keep their original spread');
  material.dispose();
});

test('wet city repairs and their tar seams break the same film for lamps and reflections', t => {
  const material = new THREE.MeshStandardMaterial();
  t.after(() => material.dispose());
  decorateRealAsphalt(material);
  const shader = program(); material.onBeforeCompile(shader, renderer);
  const f = shader.fragmentShader;
  const start = f.indexOf('float sGlaze =');
  const end = f.indexOf('float sFilmRough =');
  assert.ok(start > f.indexOf('sTar = max(sTar, sURim)') && end > start);
  const film = f.slice(start, end);
  assert.doesNotMatch(film, /(?:texture|texelFetch|soraRGNoise)\w*\s*\(/);
  assert.match(film, /soraArcadeNight \+ soraWetStreet.*sSoaked \* \(1\. - sPool\)/);
  assert.match(film, /sDepth = clamp\(sDepth \+ sGlaze \* sFill, 0\., 1\.\)/);
  for (const use of ['sRough = mix(mix(sDry, sFilmRough', 'soraLightFacets(sW.xz, sFoot, max(sDepth, sPool))',
    'sMirror = max(sDepth, sPool)']) assert.ok(f.indexOf(use) > end, use);

  // Compare the full range of the wash with a wheel path and a distant
  // pixel. The sealed edge stays below the standing-water gloss band.
  const contrast = /sContrast = ([\d.]+) \* \(1\. - ([\d.]+) \* sRut\) \* \(1\. - smoothstep\(([\d.]+), ([\d.]+), sShutter\)\)/.exec(film);
  const seam = /sFill = mix\(sVariation \+ sRepair, ([\d.]+) - sDepth, sTar\)/.exec(film);
  const rough = /mix\(([\d.]+), ([\d.]+), sDepth\)/.exec(f);
  assert.ok(contrast && seam && rough);
  const [, amount, polish, near, far] = contrast.map(Number);
  const spread = (rut: number, shutter: number) => amount * (1 - polish * rut) * (1 - THREE.MathUtils.smoothstep(shutter, near, far));
  const gloss = (depth: number) => 1 - THREE.MathUtils.lerp(Number(rough[1]), Number(rough[2]), depth);
  assert.ok(gloss(.5 + spread(0,.02)) - gloss(.5 - spread(0,.02)) > .06);
  assert.ok(spread(1,.02) < .5 * spread(0,.02));
  assert.equal(spread(0,1), 0);
  assert.ok(gloss(Number(seam[1])) > .9 && gloss(Number(seam[1])) < .97);
});

test('wet asphalt is near black under its film, the paint far less so; heavy rain rings it densely; tops glint', () => {
  // The diffuse under a complete film: wet asphalt keeps a small share of its albedo, the paint most of its own.
  const material = new THREE.MeshStandardMaterial({ map: new THREE.Texture() });
  decorateRoadFinish(material).setEnabled(false);
  decorateRealAsphalt(material);
  const shader = program(); material.onBeforeCompile(shader, renderer);
  const f = shader.fragmentShader;
  // (Round 27, fifth pass: the dry road's lift gives way to wetAlbedo alone under a complete film.)
  assert.ok(f.includes('sAlbedo = mix(sAlbedo * mix(sDryLift, vec3(soraRealWetAlbedo), sCover) * mix(1., .78, sPool),'));
  assert.ok(f.includes('sPaintColour * mix(sZone.z > .5 ? soraRealPaintWear : 1., soraRealPaintSoakedBase, sCover), sMarked);'));
  assert.ok(REAL_ROAD_DEFAULTS.paintSoakedBase / REAL_ROAD_DEFAULTS.wetAlbedo >= 3, 'wet, the lines stand out at least three times more than dry');
  assert.equal(shader.uniforms.soraRealWetAlbedo.value, REAL_ROAD_DEFAULTS.wetAlbedo);

  // Dense small rings in heavy rain: 8 cm cells, six in ten firing, nine frames each, 1.4-2.5 cm, behind the same keeps.
  assert.ok(REAL_GROUND_GLSL.includes('float denseOn = soraRGKeep(max(sharpest, slide), .025) * soraRealDenseGain;'));
  assert.ok(REAL_GROUND_GLSL.includes('layers += denseOn * soraRGRingLayer(xz + vec2(.37, .71), .08, 29.3, 6.7, .0025 * gain, .6 * rain, .025, .25, fx, fz);'));
  // Each drop in its cell's middle half: the edge cap (its distance to the edge over 1.3) leaves at least 1.5 cm.
  assert.ok(.25 * .08 / 1.3 >= .015 && .025 * .55 >= .0135, 'dense rings reach 1.4-2.5 cm');
  // Each ring filtered by the pixel's footprint along its radius (a box adds f^2 / 6 to w^2; slope x (w / w')^3), so
  // on the grazing road its arcs toward the eye stay sharp and those facing it blur; the asphalt passes its footprint
  // as two vectors, PIPELINE and NATURE the isotropic form.
  assert.ok(REAL_GROUND_GLSL.includes('float wide = sqrt(width * width + along / 6.);'));
  assert.ok(REAL_GROUND_GLSL.includes('* width * width / (wide * wide * wide);'));
  assert.ok(REAL_GROUND_GLSL.includes('vec3 soraRealRipples(vec2 xz, float footprint) { return soraRealRipples(xz, footprint, vec2(footprint, 0.), vec2(0., footprint)); }'));
  assert.ok(f.includes('sRings = soraRealRipples(sW.xz, sFoot, sFx2, sFz2, sCrest);') && f.includes('vec2 sFx2 = sStepX.xz, sFz2 = sStepY.xz;'));
  // The ridges' share of the pixel comes back with the slope (all of a ridge wider than the pixel, its width otherwise).
  assert.ok(REAL_GROUND_GLSL.includes('vec3 soraRealRipples(vec2 xz, float footprint, vec2 fx, vec2 fz, out float crest) {'));
  assert.ok(REAL_GROUND_GLSL.includes('return r > 1e-5 ? vec3(n * dh, crest * width / wide) : vec3(0.);'));
  assert.ok(REAL_GROUND_GLSL.includes('crest = min(layers.z, 1.);'));
  assert.ok(REAL_GROUND_GLSL.includes('vec3 soraRealRipples(vec2 xz, float footprint, vec2 fx, vec2 fz) { float crest; return soraRealRipples(xz, footprint, fx, fz, crest); }'));
  // The filter keeps a ring's slope integral (energy) to within the Gaussian model: the blurred peak falls as (w / w')^3.
  const peak = (w: number, f: number) => { const wide = Math.sqrt(w * w + f * f / 6); return w * w / wide ** 3; };
  assert.ok(Math.abs(peak(.005, 0) - 1 / .005) < 1e-9 && peak(.005, .024) < .15 * peak(.005, 0), 'a crest a pixel cannot hold fades');
  assert.ok(REAL_GROUND_GLSL.includes('reach = min(reach * (.55 + .45 * soraRGHash(id + seed + 23.9)), min(toEdge.x, toEdge.y) / 1.3);'),
    'a drop near its cell edge splashes smaller: no ring is cut by its cell');
  assert.ok(60 / 6.7 >= 3, 'each ring lives at least three 60 Hz frames (a one-frame life reads as static)');
  // With the dense layer off the unresolved share is the two-layer one.
  assert.ok(REAL_GROUND_GLSL.includes('(1. - (nearKeep + farKeep + denseKeep) / (2. + soraRealDenseGain))'));

  // Glints: two draws of the stones (the sparkle's, and one turned 48 degrees at 1.37 times the size) meet in 1 of 16
  // close-up cells; a pixel's share over its mean, less one, over 15: 1 on a tilted top close up, 0 once averaged.
  const facets = createFacetTexture(), data = facets.image.data as Uint8Array, size = facets.image.width;
  const at = (u: number, v: number) => data[4 * ((((Math.floor(v) % size) + size) % size) * size + (((Math.floor(u) % size) + size) % size))]! > 0 ? 1 : 0;
  let both = 0, samples = 0;
  for (let i = 0; i < 200000; i++) {
    const x = (i * 0.6180339887 % 1) * 40, z = (i * 0.7548776662 % 1) * 40, k = 1 / (512 * .007);
    const u1 = (.921 * x - .391 * z) * k * size, v1 = (.391 * x + .921 * z) * k * size;
    const u2 = ((.669 * x + .743 * z) * k / 1.37 + .31) * size, v2 = ((-.743 * x + .669 * z) * k / 1.37 + .77) * size;
    both += at(u1, v1) * at(u2, v2); samples++;
  }
  assert.ok(Math.abs(both / samples - 1 / 16) < .006, `glinting share ${both / samples}`);
  assert.ok(/float sTops = sStones \* soraRealFacetShare\(sTurn \* sW\.xz \* [\d.]+ \+ vec2\(\.31, \.77\),\s+sTurn \* sTravel \/ 1\.37\)/.test(f), 'world-anchored, travel-aware');
  assert.ok(/soraRealGlint = soraRealGlintGain \* 8\.0 \* \(smoothstep\(\.35, \.8, sTops \/ 16\.\) \* sCover \* \(1\. - sPool\)\s+\+ soraRealRidgeGlint \* sCrest \* max\(sCover, sPool\)\) \* \(1\. - sMarked\);/.test(f),
    'sparse points: the tops only on the film, the rings\' ridges on film and standing water; never on dry stone or paint');
  const glint = f.indexOf('soraRealGlint = soraRealGlintGain');
  assert.ok(glint > f.indexOf('float sMarked = max(sPaint, sYellow);') && glint < f.indexOf('#include <lights_fragment_begin>'));
  // In the light wrapper: each lamp through a lobe wider than the film's (roughness .2) of the same film reflectance.
  const wrapper = f.slice(f.indexOf('void soraRealPaintDirect('), f.indexOf('void main() {'));
  assert.ok(wrapper.includes('glintFacets.roughness = .2;'));
  assert.ok(wrapper.includes('BRDF_GGX(directLight.direction, geometryViewDir, geometryNormal, glintFacets)'));
  realRoadOptions();
  configureReal('road', { dense: 2, glints: 0 });
  assert.equal(realGroundUniforms.soraRealDenseGain.value, 1, 'clamped to 0-1');
  assert.equal(shader.uniforms.soraRealGlintGain.value, 0);
  // A ring's ridge glints at 3 times a top (water is the smoother mirror); never below 0.
  assert.equal(shader.uniforms.soraRealRidgeGlint.value, REAL_ROAD_DEFAULTS.ridges);
  assert.equal(REAL_ROAD_DEFAULTS.ridges, 3);
  configureReal('road', { ridges: -1 });
  assert.equal(shader.uniforms.soraRealRidgeGlint.value, 0);
  configureReal('road', { dense: 1, glints: 1, ridges: REAL_ROAD_DEFAULTS.ridges });
});

test('in motion every ground band is averaged along the frame\'s travel; standing, nothing changes', () => {
  // The travel is the paving joints' own uniform (world.ts sets it each tick's worth): one object, no copy to forget.
  assert.equal(realGroundUniforms.soraRealTravel, pavingUniforms.soraPavingTravel);
  assert.ok(REAL_GROUND_GLSL.includes('vec2 soraRGTravel() { return soraRealTravel * (.5 * soraRealMotion); }'), 'a 60 Hz frame of a 30 Hz tick');
  // The moving read is the standing one, its filter widened analytically along the travel: one sample, no taps along
  // the travel (textureGrad with 16 anisotropic taps cost 1.6-1.8 ms a frame, p10). Standing it returns the read as is.
  const moving = REAL_GROUND_GLSL.slice(REAL_GROUND_GLSL.indexOf('vec4 soraRGNoiseMoving('), REAL_GROUND_GLSL.indexOf('/**', REAL_GROUND_GLSL.indexOf('vec4 soraRGNoiseMoving(')));
  assert.ok(moving.includes('vec4 n = soraRGNoiseTex(p, footprint);') && moving.includes('if (t <= footprint) return n;'));
  assert.equal(count(moving, 'soraRGNoiseTex('), 1, 'one read per band');
  assert.ok(!/texture(Grad|Lod)?\(/.test(moving.replace('soraRGNoiseTex(', '')));
  assert.ok(moving.includes('along * soraRGKeep(t, 1.) + (n.yz - along) * across'), 'fades along the travel, keeps a shutter\'s share across');
  assert.ok(!/textureGrad\(soraRealNoise/.test(REAL_GROUND_GLSL));
  assert.equal(createRealNoiseTexture().anisotropy, 1, 'every noise read picks its level');
  // Across, a value-noise band averaged over t wavelengths keeps about sqrt(.45 / t) of its spread: continuous where
  // the along component has just faded (t = .45), a tenth at 45 wavelengths (grain at 250 km/h).
  const across = (t: number) => Math.min(1, Math.sqrt(.45 / t));
  assert.equal(across(.45), 1); assert.ok(Math.abs(across(45) - .1) < 1e-9);
  // Every band of the film's slope reads through it, its travel scaled exactly as its position.
  const undulation = REAL_GROUND_GLSL.slice(REAL_GROUND_GLSL.indexOf('vec2 soraRealUndulationSlope('), REAL_GROUND_GLSL.indexOf('float soraRealBasin('));
  assert.ok(!undulation.includes('soraRGNoiseTex('), 'no band reads the noise standing only');
  // The bands' own keeps and levels stay the standing footprint's: the motion is all in the read's analytic filter.
  assert.ok(undulation.includes('float grain = soraRGSpeck(footprint, .025), grit = soraRGSpeck(footprint, .016);'));
  // The ground (and PIPELINE's rays, through the slope) take the frame's travel; a caller that wants the world-anchored
  // film as it stands (CARS's streak filters its own motion) passes vec2(0.).
  assert.ok(REAL_GROUND_GLSL.includes('vec2 soraRealUndulationSlope(vec2 xz, float footprint, vec2 travel) {'));
  assert.ok(REAL_GROUND_GLSL.includes('vec2 soraRealUndulationSlope(vec2 xz, float footprint) { return soraRealUndulationSlope(xz, footprint, soraRGTravel()); }'));
  const reads = [...undulation.matchAll(/soraRGNoiseMoving\(([^;]+?)\)\.yz/g)].map(m => m[1]!);
  assert.equal(reads.length, 6, 'fine x2, grain, grit, mid, broad');
  for (const read of reads) {
    const scale = /xz \/ ([\w.]+)/.exec(read)?.[1];
    assert.ok(scale && read.includes(`footprint / ${scale}`) && read.includes(`travel / ${scale}`), read);
  }
  // Rings: world-anchored too, faded once a frame's travel is many times their size (their slope becomes roughness;
  // tests/real-picture-road-r27.test.ts runs them at 63 km/h).
  assert.ok(REAL_GROUND_GLSL.includes('float slide = .04 * length(soraRGTravel()), moving = max(footprint, slide), sharpest = min(length(fx), length(fz));'));
  assert.ok(REAL_GROUND_GLSL.includes('float nearOn = soraRGKeep(max(sharpest, slide), .065), farOn = soraRGKeep(max(sharpest, slide), .11);'));
  assert.ok(REAL_GROUND_GLSL.includes('float nearKeep = soraRGKeep(moving, .065), farKeep = soraRGKeep(moving, .11);'));
  // The stones' sparkle and the gutter's flow on the asphalt alike; standing, the implicit read as before.
  const material = new THREE.MeshStandardMaterial({ map: new THREE.Texture() });
  decorateRoadFinish(material).setEnabled(false);
  decorateRealAsphalt(material);
  const shader = program(); material.onBeforeCompile(shader, renderer);
  const f = shader.fragmentShader;
  const facets = f.slice(f.indexOf('float soraRealFacetShare('), f.indexOf('\n}\n', f.indexOf('float soraRealFacetShare(')));
  assert.ok(facets.includes('float share = texture(soraRealFacets, uv).r;') && facets.includes('if (travel == vec2(0.)) return share;'));
  assert.equal(count(facets, 'texture'), 1, 'one read, standing or moving');
  assert.ok(facets.includes('mix(0.25, share, sqrt(stones / crossed))'), 'its spread about the mean narrows as averaging over the crossed stones would');
  assert.ok(/sStones = soraRealFacetShare\(sTurn \* sW\.xz \* [\d.]+, sTurn \* sTravel\)/.test(f));
  assert.ok(f.includes('soraRGNoiseMoving(sFlowAt, sFoot * 9., vec2(0., length(soraRGTravel()) * 3.5))'));
  assert.equal(shader.uniforms.soraRealTravel, pavingUniforms.soraPavingTravel);
  realRoadOptions();
  configureReal('road', { motion: 3 });
  assert.equal(realGroundUniforms.soraRealMotion.value, 1, 'clamped to 0-1');
  configureReal('road', { motion: 0 });
  assert.equal(realGroundUniforms.soraRealMotion.value, 0);
  configureReal('road', { motion: 1 });
});
