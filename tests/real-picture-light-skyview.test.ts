import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import type { PeriodCityLayout } from '../src/game/three/period-city/layout';
import { installSkyView, SKY_VIEW_TEXEL, SKY_VIEW_TEXELS, skyViewSections, skyViewUniforms, SkyView } from '../src/game/three/real/light-skyview';

/** A straight course up +z (its + side is +x), a block each side at 100-140 m and a tall one behind the + side's. */
function layout(): PeriodCityLayout {
  const poses = Array.from({ length: 101 }, (_, i) => ({ p: i * 10, x: 0, y: 0, z: i * 10, heading: 0, width: 5 }));
  const lot = (x: number, storeys: number, row: number) => ({ p: 120, x, z: 120, width: 40, base: 0, storeys, row });
  return { course: { length: 1000, circuit: false, poses }, lots: [lot(12, 5, 1), lot(-10, 2, 1), lot(30, 20, 2)] } as unknown as PeriodCityLayout;
}
const texel = (x: number, z: number) => {
  const frame = skyViewUniforms.soraSkyFrame.value;
  const tx = Math.floor((x - frame.x) / SKY_VIEW_TEXEL), tz = Math.floor((z - frame.y) / SKY_VIEW_TEXEL), i = (tz * SKY_VIEW_TEXELS * 2 + tx) * 4;
  const data = skyViewUniforms.soraSkyMap.value.image.data as Uint16Array;
  return [0, 1, 2, 3].map(c => THREE.DataUtils.fromHalfFloat(data[i + c]!));
};

test('round 26 review3 #12: a pixel or clean load allocates no sky-view texels; the first real use does', () => {
  // This file's first test: nothing has written the map or installed the canyon in this process yet.
  const map = skyViewUniforms.soraSkyMap.value;
  assert.ok(map.image.data === null, 'loading the module allocates nothing');
  const view = new SkyView();
  view.update(null, 0, 1, .35, .35);
  assert.ok(map.image.data === null, 'nor a rig with no city');
  view.update(layout(), 0, 1, .35, .35);
  const data: unknown = skyViewUniforms.soraSkyMap.value.image.data;
  assert.ok(data instanceof Uint16Array && data.length === SKY_VIEW_TEXELS * 2 * SKY_VIEW_TEXELS * 4, 'the first write allocates it');
  assert.equal(skyViewUniforms.soraSkyMap.value, map, 'in the one shared texture');
  installSkyView();
  assert.ok(map.image.data === data, 'installing keeps the same texels');
});

test('the street canyon takes each side\'s nearest frontage and its steepest block', () => {
  const s = skyViewSections(layout());
  assert.equal(s.plusDistance[120], 12); assert.equal(s.minusDistance[120], 10);
  // The 20-storey block behind (65 m at 30 m) looks steeper than the frontage (17 m at 12 m): the frontage stands as tall.
  assert.ok(Math.abs(s.plusTop[120]! - 12 * 65 / 30) < 1e-3, String(s.plusTop[120]));
  assert.ok(Math.abs(s.minusTop[120]! - 7.4) < 1e-3, String(s.minusTop[120]));
  assert.equal(s.plusDistance[50], 1000); assert.ok(s.plusTop[50]! < -100);
});

test('the street canyon map is written around the car, again only as it moves on, and turns off', () => {
  const view = new SkyView(), city = layout();
  view.update(city, 0, 1, .35, .35);
  assert.equal(view.writes, 1); assert.equal(skyViewUniforms.soraSkyFrame.value.w, 1);
  const [plus, minus, plusTop, minusTop] = texel(1, 120);
  assert.ok(Math.abs(plus! - 11) < .6 && Math.abs(minus! - 11) < .6, `${plus} ${minus}`);
  assert.ok(Math.abs(plusTop! - 26) < .1 && Math.abs(minusTop! - 7.4) < .05, `${plusTop} ${minusTop}`);
  // Open road: no frontage either side.
  assert.ok(texel(1, 40)[0]! > 900 && texel(1, 40)[2]! < -900);
  // Behind the + frontage (inside its block) that side is open.
  assert.ok(texel(20, 120)[0]! > 900);
  // The street's + direction, in the map's right half.
  const axis = texel(1 + SKY_VIEW_TEXELS * SKY_VIEW_TEXEL, 120);
  assert.ok(Math.abs(axis[0]! - 1) < 1e-3 && Math.abs(axis[1]!) < 1e-3 , String(axis));
  assert.ok(Math.abs(axis[2]! - 121) < .1 && axis[3] === 0, 'station at the texel centre and road height');
  view.update(city, 20, 1, .35, .35); assert.equal(view.writes, 1);
  view.update(city, 60, 1, .35, .35); assert.equal(view.writes, 2);
  view.update(city, 60, 0, .35, .35); assert.equal(skyViewUniforms.soraSkyFrame.value.w, 0);
  view.update(null, 60, 1, .35, .35); assert.equal(skyViewUniforms.soraSkyFrame.value.w, 0);
});

test('every lit material takes the canyon through three\'s light chunks, sharing one map', () => {
  installSkyView(); installSkyView();
  const chunk = THREE.ShaderChunk as unknown as Record<string, string>;
  assert.equal(chunk.lights_pars_begin!.split('vec2 soraSkyView(').length, 2);
  assert.ok(chunk.lights_fragment_end!.indexOf('irradiance *= soraSky.x') < chunk.lights_fragment_end!.indexOf('RE_IndirectDiffuse( irradiance'));
  for (const name of ['standard', 'physical', 'lambert', 'phong', 'toon'] as const) {
    const cloned = THREE.UniformsUtils.clone(THREE.ShaderLib[name].uniforms);
    assert.equal(cloned.soraSkyMap!.value, skyViewUniforms.soraSkyMap.value, name);
    assert.equal(cloned.soraSkyFrame!.value, skyViewUniforms.soraSkyFrame.value, name);
  }
  // One sampler (the real road binds 15 already), and no GLSL reserved words as names (flat, smooth, half...).
  const glsl = chunk.lights_pars_begin!.slice(chunk.lights_pars_begin!.indexOf('uniform sampler2D soraSkyMap'));
  assert.equal(glsl.match(/sampler2D/g)!.length, 1);
  assert.doesNotMatch(glsl, /\b(flat|smooth|half|sample|filter|input|output)\b\s*[=,;]/);
});
