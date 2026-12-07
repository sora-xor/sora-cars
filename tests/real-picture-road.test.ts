import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { createFacetTexture, decorateRealAsphalt, decorateRealCover, REAL_COVERS, REAL_ROAD_DEFAULTS, realRoadOptions, updateRealGround } from '../src/game/three/real/road';
import { createRealNoiseTexture, REAL_GROUND_GLSL, realGroundUniforms, shareRealGroundUniforms } from '../src/game/three/real/road-glsl';
import { configureReal, realOptionDefaults } from '../src/game/three/real/options';
import { StreetPoolField } from '../src/game/three/street-pools';
import { realGlossFragment, realSsrOn } from '../src/game/three/real/gloss';
import { realGroundSlope } from '../src/game/three/real/ground-detail';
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
  assert.notEqual(material.customProgramCacheKey(), before);
  assert.ok(material.customProgramCacheKey().endsWith(':sora-real-asphalt-v1'));
  const shader = program(); material.onBeforeCompile(shader, renderer);
  const f = shader.fragmentShader, v = shader.vertexShader;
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
  assert.ok(f.indexOf('soraRealGroundGloss = (1. - sRough)') < f.indexOf('sSlope += soraRealWaterSlope(sRings, sW.xz, sFoot, soraRealGroundGloss);'));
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
  assert.ok(shader.fragmentShader.includes('soraRealGroundGloss = (1. - roughnessFactor) * cUp;'));
  assert.ok(material.customProgramCacheKey().includes('sora-real-cover-kerb'));
  for (const cover of Object.values(REAL_COVERS)) {
    assert.ok(cover.wet < cover.dry, `${cover.key}: a film is smoother than the dry surface`);
    assert.ok(cover.darken > 0 && cover.darken < 1);
  }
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
  assert.ok(/vec2 soraRealGroundSlope\(vec3 world, float footprint\) \{/.test(REAL_GROUND_GLSL));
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
  assert.equal(count(f, 'soraRealPaintMask *= 1. - sIn;'), 2);
  assert.ok(f.indexOf('soraRealPaintGlow * soraRealPaintMask * BRDF_Lambert(material.diffuseColor);') < f.indexOf('#include <lights_fragment_end>'));
  assert.equal(shader.uniforms.soraRealPaintRetro.value, REAL_ROAD_DEFAULTS.paintRetro);
  assert.equal(shader.uniforms.soraRealPaintGlow.value, REAL_ROAD_DEFAULTS.paintGlow);
});

test('a real course makes no lane-ribbon materials, so none stays registered with the street pools', () => {
  // The teardown finds a course's materials through the road; paint and yellow exist only with their ribbons.
  const world = readFileSync('src/game/three/world.ts', 'utf8');
  const legacy = world.indexOf("if (!isRealPicture()) {\n      const paint = new THREE.MeshStandardMaterial({ color: '#d7cebe', roughness: 0.89 });");
  assert.ok(legacy > 0, 'paint made inside the legacy-ribbon branch');
  assert.equal(count(world, "new THREE.MeshStandardMaterial({ color: '#d7cebe'"), 1);
  assert.equal(count(world, "new THREE.MeshStandardMaterial({ color: '#c2a368'"), 1);
  assert.ok(world.indexOf("for (const material of [paint, yellow]) { this.vehicleAmbient.decorate(material); this.streetPools.decorate(material); }") > legacy);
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
  // share in its own footprint), no lattice of its own.
  const facets = createFacetTexture(), data = facets.image.data as Uint8Array, size = facets.image.width;
  assert.equal(size, 512); assert.equal(facets.format, THREE.RedFormat); assert.equal(facets.generateMipmaps, true);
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
  assert.deepEqual([...data.slice(0, 64)], [...(createFacetTexture().image.data as Uint8Array).slice(0, 64)], 'the same stones every build');

  const material = new THREE.MeshStandardMaterial({ map: new THREE.Texture() });
  decorateRoadFinish(material).setEnabled(false);
  decorateRealAsphalt(material);
  const shader = program(); material.onBeforeCompile(shader, renderer);
  const f = shader.fragmentShader;
  assert.equal(shader.uniforms.soraRealFacets.value.name, 'Real road facets');
  assert.equal(shader.uniforms.soraRealSparkleGain.value, REAL_ROAD_DEFAULTS.sparkle);
  // Each direct light's specular takes the sparkle inside the wrapper (the paint's beads add to the diffuse).
  const wrapper = f.slice(f.indexOf('void soraRealPaintDirect('), f.indexOf('void main() {'));
  assert.ok(wrapper.includes('reflectedLight.directSpecular = specularBefore + (reflectedLight.directSpecular - specularBefore) * soraRealSparkle;'));
  // Set before the lights, never on paint or standing water; the film's gloss loses up to .45 where the stones crowd.
  const sparkle = f.indexOf('soraRealSparkle = mix(1., min(sStones, 4.), sBare);');
  assert.ok(sparkle > f.indexOf('float sMarked = max(sPaint, sYellow);') && sparkle < f.indexOf('#include <lights_fragment_begin>'));
  assert.ok(f.includes('float sBare = soraRealSparkleGain * (1. - sPool) * (1. - sMarked);'));
  assert.ok(f.indexOf('soraRealGroundGloss *= 1. - .45 * sBare * sCover') > f.indexOf('soraRealGroundGloss = (1. - sRough)'));
  assert.ok(f.indexOf('soraRealGroundGloss *= 1. - .45 * sBare * sCover') < f.indexOf('soraRealWaterSlope(sRings, sW.xz, sFoot, soraRealGroundGloss)'),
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

  // Rain rings: small (4.5 and 7 cm), in at most a third of the cells, about 0.4 s, anywhere in their cell.
  assert.ok(REAL_GROUND_GLSL.includes('soraRGRingLayer(xz, .5, 3.7, 2.7, .002 * gain, rain * (.15 + .18 * rain), .045)'));
  assert.ok(REAL_GROUND_GLSL.includes('soraRGRingLayer(xz + vec2(.21, .13), .9, 17.3, 2.2, .0032 * gain, rain * (.12 + .15 * rain), .07)'));
  assert.ok(REAL_GROUND_GLSL.includes('vec2 centre = .15 + .7 * vec2('));
});

test('the road and the rails follow the picture course by course, both ways (a Settings switch mixes nothing)', () => {
  // Checked in the page by tmp/road-switch.mjs (pixel -> real -> pixel, new and same course); here the wiring.
  const world = readFileSync(new URL('../src/game/three/world.ts', import.meta.url), 'utf8');
  assert.ok(world.includes('if (this.course === course && this.roadReal === isRealPicture()) return;'), 'a switch rebuilds the same course');
  assert.ok(world.includes('if (this.roadReal !== isRealPicture()) this.useRoadPicture(isRealPicture());'));
  assert.ok(world.includes('get roadMaterial(): THREE.MeshStandardMaterial { return this.roadReal ? this.roadMaterials.real! : this.roadMaterials.legacy; }'));
  // The real road's roadWidth with the real material only; the legacy lane ribbons only outside the real picture.
  assert.ok(world.includes('realRoad = this.roadReal && material === this.roadMaterial'));
  // Neither picture's road material is disposed with a course; the finish the kerbs share is off in real.
  assert.ok(world.includes('if (material !== this.roadMaterials.legacy && material !== this.roadMaterials.real) oldMaterials.add(material);'));
  const use = world.slice(world.indexOf('  private useRoadPicture(real: boolean): void {'), world.indexOf('  private setCourse(course: Course): void {'));
  assert.ok(use.includes('this.roadFinish.setEnabled(!real);'));
  // The real road decorated as before: the finish (off) under the wet asphalt.
  assert.ok(use.indexOf('decorateRoadFinish(road).setEnabled(false);') < use.indexOf('decorateRealAsphalt(road);'));
  assert.ok(use.includes('this.posts.material = rails.steel; this.rails.material = rails.steel; this.rails.geometry = rails.geometry;'));
  assert.ok(use.includes('guardrailGeometry(real)'));
  // A switched-to picture's rails are finished as the constructor finishes its own (bounce light, zinc, pools).
  const finish = world.slice(world.indexOf('  private finishRails('), world.indexOf('  private useRoadPicture('));
  for (const step of ["decorateWorldGi(material, { fill: .6, shops: .35, wrap: .55, floor: .1, key: 'rail-v6' })",
    'if (real) for (const material of [steel, beam]) decorateRealRail(material);', "this.streetPools.decorate(material, 'steel')"]) assert.ok(finish.includes(step), step);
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

test('in motion every ground band is averaged along the frame\'s travel; standing, nothing changes', () => {
  // The travel is the paving joints' own uniform (world.ts sets it each tick's worth): one object, no copy to forget.
  assert.equal(realGroundUniforms.soraRealTravel, pavingUniforms.soraPavingTravel);
  assert.ok(REAL_GROUND_GLSL.includes('vec2 soraRGTravel() { return soraRealTravel * (.5 * soraRealMotion); }'), 'a 60 Hz frame of a 30 Hz tick');
  // The moving read falls back to the standing one wherever the travel is under the footprint (always, standing).
  const moving = REAL_GROUND_GLSL.slice(REAL_GROUND_GLSL.indexOf('vec4 soraRGNoiseMoving('), REAL_GROUND_GLSL.indexOf('/**', REAL_GROUND_GLSL.indexOf('vec4 soraRGNoiseMoving(')));
  assert.ok(moving.includes('if (t <= footprint) return soraRGNoiseTex(p, footprint);'));
  assert.ok(/textureGrad\(soraRealNoise, p \* [\d.]+, along, across\)/.test(moving));
  assert.equal(createRealNoiseTexture().anisotropy, 16, 'anisotropic taps along the travel');
  // Every band of the film's slope reads through it, its travel scaled exactly as its position.
  const undulation = REAL_GROUND_GLSL.slice(REAL_GROUND_GLSL.indexOf('vec2 soraRealUndulationSlope('), REAL_GROUND_GLSL.indexOf('float soraRealBasin('));
  assert.ok(!undulation.includes('soraRGNoiseTex('), 'no band reads the noise standing only');
  const reads = [...undulation.matchAll(/soraRGNoiseMoving\(([^;]+?)\)\.yz/g)].map(m => m[1]!);
  assert.equal(reads.length, 6, 'fine x2, grain, grit, mid, broad');
  for (const read of reads) {
    const scale = /xz \/ ([\w.]+)/.exec(read)?.[1];
    assert.ok(scale && read.includes(`footprint / ${scale}`) && read.includes(`travel / ${scale}`), read);
  }
  // Rings: world-anchored too, faded once a frame's travel nears their size (their slope becomes roughness).
  assert.ok(REAL_GROUND_GLSL.includes('float moving = max(footprint, length(soraRGTravel()));'));
  assert.ok(REAL_GROUND_GLSL.includes('float nearKeep = soraRGKeep(moving, .04), farKeep = soraRGKeep(moving, .07);'));
  // The stones' sparkle and the gutter's flow on the asphalt alike; standing, the implicit read as before.
  const material = new THREE.MeshStandardMaterial({ map: new THREE.Texture() });
  decorateRoadFinish(material).setEnabled(false);
  decorateRealAsphalt(material);
  const shader = program(); material.onBeforeCompile(shader, renderer);
  const f = shader.fragmentShader;
  assert.ok(f.includes('if (travel == vec2(0.)) return texture(soraRealFacets, uv).r;'));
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
