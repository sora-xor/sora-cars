import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { runnerImport } from 'vite';

// Round 26 (Codex review #3): the period city's materials are kept a set per picture family, the real picture's apart
// from the pixel and clean pictures' one, so a course entered after Settings -> Picture draws the new picture's set.

// The pixel neon's program text (sha256) as c69e000 and ce35b6f's sources compile it (round 27, CITY's fifth pass).
const PIXEL_NEON_VERTEX = '11eb2ef3498b8493bd2b143ecc3b00bdfea3cfae83cb4dceff935334169463ad';
const PIXEL_NEON_FRAGMENT = '627e638dbb002e951d3f8c2fc70ad2320d9e2ff288a765431a7ec1d87745af5a';

/** A canvas whose 2D context takes every call (the sign and neon atlases draw into it; nothing reads the pixels back). */
function stubCanvas() {
  const context = new Proxy({} as Record<string | symbol, unknown>, {
    get: (target, key) => key in target ? target[key] : key === 'measureText' ? () => ({ width: 8, actualBoundingBoxAscent: 8, actualBoundingBoxDescent: 2 })
      : key === 'getImageData' || key === 'createImageData' ? (...a: number[]) => {
        const w = a.length >= 4 ? a[2]! : a[0]!, h = a.length >= 4 ? a[3]! : a[1]!;
        return { width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h * 4)) };
      }
      : key === 'createLinearGradient' || key === 'createRadialGradient' || key === 'createPattern' ? () => ({ addColorStop() {} }) : () => undefined,
    set: (target, key, value) => { target[key] = value; return true; },
  });
  return { width: 1, height: 1, style: {}, getContext: () => context, addEventListener() {}, toDataURL: () => '' };
}

test('the city keeps one material set per picture family and lights the set in use', async t => {
  t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 404 }));
  const never = () => new Promise(() => undefined);
  const globals = globalThis as { document?: unknown; Image?: unknown };
  const saved = { document: globals.document, Image: globals.Image };
  globals.document = { createElement: () => stubCanvas(), createElementNS: () => stubCanvas(), fonts: { load: never, ready: never() } };
  globals.Image = class { src = ''; width = 0; height = 0; onload: unknown = null; onerror: unknown = null; addEventListener() {} removeEventListener() {} decode() { return never(); } };
  try {
    const { module: m } = await runnerImport<typeof import('./helpers/city-materials')>(fileURLToPath(new URL('./helpers/city-materials.ts', import.meta.url)));
    m.setPicture('pixel');
    const pixel = m.periodCityMaterials('emblem.png');
    const keys = (set: Record<string, THREE.Material>) => Object.fromEntries(Object.entries(set).map(([k, v]) => [k, v.customProgramCacheKey()]));
    const pixelKeys = keys(pixel);
    m.setPicture('real');
    const real = m.periodCityMaterials('emblem.png');
    assert.notEqual(real, pixel);
    for (const key of Object.keys(pixel) as (keyof typeof pixel)[]) assert.notEqual(real[key], pixel[key], `${key}: its own material in each set`);
    assert.equal(real.wall.name, 'real-city-wall'); assert.equal(pixel.wall.name, 'period-city-wall');
    // The real set's in-place decorations (stone, roof, neon, awning) never reach the pixel set's materials.
    assert.deepEqual(keys(pixel), pixelKeys, 'the pixel set is as it was');
    assert.notEqual(real.stone.customProgramCacheKey(), pixel.stone.customProgramCacheKey());
    const compiled = (material: THREE.Material) => {
      const shader = { ...THREE.ShaderLib.standard, uniforms: {} } as THREE.WebGLProgramParametersWithUniforms;
      material.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
      return shader;
    };
    const roof = compiled(real.roof), stone = compiled(real.stone);
    // The stone grid is for dressed masonry alone. It must not cut the
    // plaster bands on Nara's enclosure into 1.2 m long blocks.
    const plaster = compiled(real.tsuiji);
    assert.ok('tsuijiWet' in plaster.uniforms);
    assert.match(plaster.fragmentShader, /tsuijiNoise\(clay/);
    assert.match(plaster.fragmentShader, /float shade = cityLeafShade/);
    assert.doesNotMatch(plaster.fragmentShader, /floor\(m.y \/ .6\)/);
    for (const original of [pixel.tsuiji, pixel.floodlit, real.floodlit]) {
      const rock = compiled(original);
      assert.match(rock.fragmentShader, /floor\(m.y \/ .6\)/);
      assert.ok(!('tsuijiWet' in rock.uniforms));
    }
    // On the photographed courses (photo-course.ts) no floodlight stands at a bridge pier: Real's masonry can drop most of
    // its fixed glow, and the pixel stone never sees the switch.
    const filmed = compiled(real.floodlit), drawn = compiled(pixel.floodlit);
    assert.ok('soraFloodPhoto' in filmed.uniforms && !('soraFloodPhoto' in drawn.uniforms));
    assert.match(filmed.fragmentShader, /wash \* vec3\(1\., \.8, \.58\) \* \(1\. - \.68 \* soraFloodPhoto\);/);
    assert.match(drawn.fragmentShader, /wash \* vec3\(1\., \.8, \.58\);/);
    assert.doesNotMatch(drawn.fragmentShader, /soraFloodPhoto/);
    // Nor are Hakone's poured arches built from blocks: the joints go there, and the marks of the forms and the rain come.
    assert.match(filmed.fragmentShader, /\* \.24\) \* fade \* \(1\. - soraFloodPhoto\);/);
    assert.match(filmed.fragmentShader, /if \(soraFloodPhoto > 0\.\) diffuseColor\.rgb \*= mix\(1\., castConcrete\(m, vColor\.rgb\), soraFloodPhoto\);/);
    assert.doesNotMatch(drawn.fragmentShader, /castConcrete/);
    const cloth = compiled(real.flag);
    assert.notEqual(real.flag.customProgramCacheKey(), pixel.flag.customProgramCacheKey());
    assert.match(cloth.vertexShader, /attribute vec4 cityCloth/);
    assert.match(cloth.vertexShader, /transformed \+= normal \* \(travel \* wave\)/);
    assert.match(cloth.fragmentShader, /fwidth\(vCloth.xy\)/);
    assert.doesNotMatch(compiled(pixel.flag).vertexShader, /cityCloth/);
    assert.match(roof.vertexShader, /vTile = vec3/);
    assert.match(roof.fragmentShader, /rcBump\(-vViewPosition/);
    assert.doesNotMatch(compiled(pixel.roof).vertexShader, /vTile/);
    assert.match(compiled(pixel.stone).fragmentShader, /float course = \.9/);
    assert.doesNotMatch(stone.fragmentShader, /float course = \.9/, 'only the scan defines the joints');
    assert.equal((real.stone as THREE.MeshStandardMaterial).aoMap, (real.stone as THREE.MeshStandardMaterial).roughnessMap);
    assert.match(stone.fragmentShader, /texelRoughness\.r/);
    for (const { fragmentShader, uniforms } of [roof, stone]) {
      assert.ok('rcWeather' in uniforms && 'soraRealSsrOn' in uniforms);
      const finish = fragmentShader.lastIndexOf('rcGlossOut =');
      assert.ok(finish > fragmentShader.indexOf('#include <normal_fragment_maps>'));
      assert.ok(finish < fragmentShader.indexOf('#include <lights_physical_fragment>'));
    }
    // Back and forth: the same sets; the clean picture shares the pixel picture's.
    m.setPicture('clean'); assert.equal(m.periodCityMaterials('emblem.png'), pixel);
    m.setPicture('real'); assert.equal(m.periodCityMaterials('emblem.png'), real);
    // The night's lights drive the set the city asked for last.
    const neon = (set: typeof pixel) => (set.neon as THREE.MeshStandardMaterial).emissiveIntensity;
    const pixelNeon = neon(pixel);
    m.setPeriodCityLighting(.9, .95, 4, .3, 1.9, 1);
    assert.equal(neon(real), 1.9 * 1.6 + .25); assert.equal(neon(pixel), pixelNeon, 'the set not in use is left alone');
    assert.equal(real.pool.visible, true);
    m.setPicture('pixel'); m.periodCityMaterials('emblem.png');
    m.setPeriodCityLighting(0, 0, 0, 0, 0, 0);
    assert.equal(neon(pixel), 0); assert.equal(pixel.pool.visible, false); assert.equal(neon(real), 1.9 * 1.6 + .25);
  } finally {
    globals.document = saved.document; globals.Image = saved.Image;
  }
});

test('the pixel and clean pictures\' neon compiles to the program it did before round 27 (byte for byte); the real one turns it off by day', async t => {
  t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 404 }));
  const never = () => new Promise(() => undefined);
  const globals = globalThis as { document?: unknown; Image?: unknown };
  const saved = { document: globals.document, Image: globals.Image };
  globals.document = { createElement: () => stubCanvas(), createElementNS: () => stubCanvas(), fonts: { load: never, ready: never() } };
  globals.Image = class { src = ''; width = 0; height = 0; onload: unknown = null; onerror: unknown = null; addEventListener() {} removeEventListener() {} decode() { return never(); } };
  try {
    const { module: m } = await runnerImport<typeof import('./helpers/city-materials')>(fileURLToPath(new URL('./helpers/city-materials.ts', import.meta.url)));
    const compiled = (material: THREE.Material) => {
      const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader } as THREE.WebGLProgramParametersWithUniforms;
      material.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
      return shader;
    };
    const sha = (text: string) => createHash('sha256').update(text).digest('hex');
    m.setPicture('pixel');
    const pixel = m.periodCityMaterials('emblem.png').neon, old = compiled(pixel);
    assert.equal(sha(old.vertexShader), PIXEL_NEON_VERTEX);
    assert.equal(sha(old.fragmentShader), PIXEL_NEON_FRAGMENT);
    assert.deepEqual(Object.keys(old.uniforms), ['cityTime']);
    assert.equal(pixel.customProgramCacheKey(), 'period-city-neon-v3');
    assert.ok(!old.fragmentShader.includes('rcOpt'), 'no real-picture uniform');
    m.setPicture('real');
    const real = m.periodCityMaterials('emblem.png').neon, lit = compiled(real);
    assert.ok(lit.fragmentShader.includes('totalEmissiveRadiance *= rcOpt14.w;') && 'rcOpt14' in lit.uniforms, 'the real neon follows the lamps');
    assert.ok(real.customProgramCacheKey().includes(':real-neon-v2:'), 'its own program');
    m.setPicture('pixel');
  } finally {
    globals.document = saved.document; globals.Image = saved.Image;
  }
});

test('the city asks for its picture\'s materials at every course and rebuild', () => {
  const source = readFileSync(new URL('../src/game/three/period-city/index.ts', import.meta.url), 'utf8');
  const method = (name: string) => source.slice(source.indexOf(`  ${name}(`), source.indexOf('\n  }\n', source.indexOf(`  ${name}(`)));
  assert.ok(method('setCourse').includes('this.pictureMaterials();'), 'setCourse');
  assert.ok(method('rebuild').includes('this.pictureMaterials();'), 'rebuild');
  assert.ok(source.includes('get water(): THREE.MeshStandardMaterial { this.pictureMaterials();'), 'the moat the world asks for before the course');
});
