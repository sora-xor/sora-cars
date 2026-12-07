import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { setPicture } from '../src/game/three/graphics';
import { buildLot, wallSpill } from '../src/game/three/period-city/buildings';
import { CityMeshBuilder, WALL_LAMP_STRIDE, WINDOW_KIND, wallSpillReach, type CityMaterialKey } from '../src/game/three/period-city/geometry';
import type { PeriodDistrict, PeriodLot, PeriodTypology } from '../src/game/three/period-city/layout';
import { realCity, realWallLamps, realWallShader, type CityUniformSet, type RealShader } from '../src/game/three/real/city';
import { configureReal, realOptionDefaults } from '../src/game/three/real/options';

// Round 26 (CITY, the coordinator's hero walls and daylight facades): real-picture-only changes to the period city's
// lots, all decided at build time from the lot's hashes, so the pixel and clean pictures build exactly as before and the
// real picture keeps every draw (the same city, the same signs).

function lot(typology: PeriodTypology, district: PeriodDistrict, seed: number, width: number, storeys: number): PeriodLot {
  return { id: `${typology}-${seed}`, seed, typology, district, row: 1, side: seed % 2 ? 1 : -1, p: 0, x: 0, z: 0, yaw: 0, clearance: 3.5, width, depth: 11, storeys,
    base: 0, rise: 0, footprint: { x: 0, z: 5.5, yaw: 0, halfX: width / 2, halfZ: 5.5 } };
}
function build(picture: 'pixel' | 'real', lots: readonly PeriodLot[], spillBelow = false): Map<CityMaterialKey, THREE.BufferGeometry> {
  setPicture(picture);
  try {
    const builder = new CityMeshBuilder(0, 0);
    builder.spillBelow = spillBelow;
    for (const item of lots) buildLot(builder, item, []);
    return builder.finish();
  } finally { setPicture('pixel'); }
}
const values = (geometry: THREE.BufferGeometry | undefined, name: string) => geometry?.getAttribute(name) ? Array.from(geometry.getAttribute(name).array as ArrayLike<number>) : [];
/** The street face's glazed share above the ground floor (faces turned to the lot's -Z, from 3 m up). */
function glazedAbove(geometries: Map<CityMaterialKey, THREE.BufferGeometry>): number {
  const area = (key: CityMaterialKey) => {
    const geometry = geometries.get(key); if (!geometry) return 0;
    const position = geometry.getAttribute('position'), normal = geometry.getAttribute('normal');
    let sum = 0;
    for (let i = 0; i + 3 < position.count; i += 4) {
      if (normal.getZ(i) > -.5) continue;
      const a = new THREE.Vector3().fromBufferAttribute(position, i), c = new THREE.Vector3().fromBufferAttribute(position, i + 2);
      if (Math.min(a.y, c.y) > 3) sum += Math.hypot(a.x - c.x, a.z - c.z) * Math.abs(a.y - c.y);
    }
    return sum;
  };
  const glass = area('glass'), wall = area('wall');
  return glass / Math.max(1e-6, glass + wall);
}
const STREET: [PeriodTypology, PeriodDistrict, number, number][] = [
  ['zakkyo', 'kanda', 9.5, 6], ['office', 'office', 16, 8], ['mansion', 'kanda', 11, 5], ['parking', 'kanda', 12, 0],
  ['house', 'kanda', 8, 2], ['machiya', 'kanda', 7, 2], ['shophouse', 'kanda', 6.5, 3],
];
const streetLots = (count: number) => STREET.flatMap(([typology, district, width, storeys], i) =>
  Array.from({ length: count }, (_, k) => lot(typology, district, 7000 + i * 131 + k * 29, width, storeys)));

test('the real picture keeps every draw of the lots it changes: the same signs, the same windows and their seeds', () => {
  const lots = streetLots(8), was = realCity.litSpread;
  configureReal('city', { litSpread: 0 }); // each building's own hours scale its seeds: off, the seeds compare one for one
  try {
    const pixel = build('pixel', lots), real = build('real', lots);
    for (const key of ['sign', 'neon', 'flag'] as const) assert.deepEqual(values(real.get(key), 'position'), values(pixel.get(key), 'position'), `${key} faces`);
    const pixelWindows = values(pixel.get('glass'), 'cityWindow'), realWindows = values(real.get('glass'), 'cityWindow');
    assert.equal(realWindows.length, pixelWindows.length, 'one pane for every pane');
    assert.deepEqual(realWindows, pixelWindows, 'every pane its seed and kind');
  } finally { configureReal('city', { litSpread: was }); }
});

test('real zakkyo and punched offices glaze long bands between narrow piers; switched off they build as the pixel picture', () => {
  const zakkyo = Array.from({ length: 24 }, (_, k) => lot('zakkyo', 'kanda', 6000 + k * 23, 9.5, 6));
  const pixel = glazedAbove(build('pixel', zakkyo)), real = glazedAbove(build('real', zakkyo));
  assert.ok(real > pixel + .08 && real > .4, `zakkyo glazed above the shop ${(pixel * 100).toFixed(0)}% -> ${(real * 100).toFixed(0)}%`);
  const was = realCity.windowBands;
  configureReal('city', { windowBands: 0 });
  try {
    assert.deepEqual(values(build('real', zakkyo).get('glass'), 'position'), values(build('pixel', zakkyo).get('glass'), 'position'));
  } finally { configureReal('city', { windowBands: was }); }
});

test('under a sill the wall carries its place in the spill negated, only when the builder asks (the real picture\'s grime)', () => {
  const lots = Array.from({ length: 6 }, (_, k) => lot('zakkyo', 'kanda', 6100 + k * 41, 9.5, 6));
  const plain = values(build('real', lots).get('wall'), 'citySpill'), below = values(build('real', lots, true).get('wall'), 'citySpill');
  assert.ok(plain.every((v, i) => i % 4 !== 1 || v >= 0), 'no negated place unless asked');
  // The pixel picture's hard-edged strips under some sills are left out (b.mute: their draws kept), the wall's own
  // soft grime in their place.
  assert.ok(below.length < plain.length, 'the strips under the sills are dropped');
  let negated = 0;
  for (let i = 0; i < below.length; i += 4) if (below[i + 1]! < 0) {
    negated++;
    assert.ok(below[i + 2]! > .5, 'only corners of an opening\'s spill');
  }
  assert.ok(negated > 0, 'some corners lie below their openings');
  // Only the sign changes: the light reads the length, so with the strips dropped in both builds the places agree.
  const lengths = (spills: number[]) => spills.filter((_, i) => i % 4 === 1).map(Math.abs).sort((p, q) => p - q);
  const plainKept = lengths(plain), belowKept = lengths(below);
  assert.ok(belowKept.every(v => plainKept.includes(v)), 'every place in the spill as without the sign');
  // The pixel picture builds as before: its builder never asks.
  assert.ok(values(build('pixel', lots).get('wall'), 'citySpill').every((v, i) => i % 4 !== 1 || v >= 0));
});

test('a lit window lights realCity.spillReach x as far over the real picture\'s wall', () => {
  const at = (picture: 'pixel' | 'real') => { setPicture(picture); try { return wallSpill(.5, WINDOW_KIND.office, 0, 1, 1, 2); } finally { setPicture('pixel'); } };
  assert.equal(at('pixel').left, wallSpillReach.value);
  assert.ok(Math.abs(at('real').left - wallSpillReach.value * realCity.spillReach) < 1e-9);
  assert.ok(realCity.spillReach >= 1);
});

test('the real wall draws grime under the sills and the stucco\'s relief behind their switches', () => {
  const uniforms: CityUniformSet = {
    windows: { value: new THREE.Vector4(.5, 1, .1, .5) }, cityNight: { value: 1 }, windowLook: { value: new THREE.Vector3(1, 1, 1) },
    upperGain: { value: 1 }, lobbyShare: { value: 2 }, lampHeads: { value: [] }, lampWash: { value: .5 }, groundLights: { value: 1 },
    wallGi: { value: new THREE.Vector4() }, windowLitGlsl: 'float cityWindowLit(float s, float k) { return 1.; }', shopLight: { value: new THREE.Vector4() },
    shopRoom: { value: new THREE.Vector4(1.3, 2.4, 1, 1) }, shopRoomFit: { value: new THREE.Vector3(.4, .3, .45) }, shopRoomDay: { value: .8 }, signs: { value: 1 },
  };
  const shader: RealShader = { uniforms: {}, vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader };
  realWallShader(shader, uniforms, null);
  const source = shader.fragmentShader;
  assert.ok(source.includes('vRcSpill.y < 0. && abs(vRcSpill.x) < .02') && source.includes('rcSillGrime'), 'grime under the sills');
  assert.ok(source.includes('* stipple * rcOpt7.y'), 'the stucco relief on its switch');
  assert.ok(source.includes('float rcSplash = rcWet * rcUpright') && source.includes('rcOpt6.z'), 'the wet splash low on the wall');
  assert.ok(source.includes('rcOpt6.w > 0.'), 'the tiles\' lean on its switch');
});

test('the street\'s small lamps are listed for the walls round them in the real picture only, and the wall shader reads them', () => {
  const lots = [...Array.from({ length: 8 }, (_, k) => lot('zakkyo', 'kanda', 6200 + k * 37, 9.5, 6)), ...Array.from({ length: 8 }, (_, k) => lot('mansion', 'kanda', 6300 + k * 53, 11, 5))]
    .map((item, i) => ({ ...item, p: 100 + i * 10 }));
  const lamps = (picture: 'pixel' | 'real') => {
    setPicture(picture);
    try { const builder = new CityMeshBuilder(0, 0); for (const item of lots) buildLot(builder, item, []); return builder.wallLamps; } finally { setPicture('pixel'); }
  };
  assert.equal(lamps('pixel').length, 0);
  const real = lamps('real');
  assert.ok(real.length >= 5 * WALL_LAMP_STRIDE && real.length % WALL_LAMP_STRIDE === 0, `${real.length / WALL_LAMP_STRIDE} lamps`);
  let street = 0;
  for (let o = 0; o < real.length; o += WALL_LAMP_STRIDE) {
    assert.ok(real[o + 1]! > .5 && real[o + 1]! < 30, 'on the frontage');
    if (real[o + 1]! < 4.5) street++;
    assert.ok(real[o + 3] !== 0 && lots.some(item => item.p === real[o + 4]), 'a level and its lot\'s place');
  }
  assert.ok(street >= 5, `${street} at the street's level (the rest a lightbox's tubes up its height)`);
  const shader: RealShader = { uniforms: {}, vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader };
  realWallShader(shader, {
    windows: { value: new THREE.Vector4() }, cityNight: { value: 1 }, windowLook: { value: new THREE.Vector3() }, upperGain: { value: 1 }, lobbyShare: { value: 1 },
    lampHeads: { value: [] }, lampWash: { value: 1 }, groundLights: { value: 1 }, wallGi: { value: new THREE.Vector4() }, windowLitGlsl: 'float cityWindowLit(float s, float k) { return 1.; }',
    shopLight: { value: new THREE.Vector4() }, shopRoom: { value: new THREE.Vector4() }, shopRoomFit: { value: new THREE.Vector3() }, shopRoomDay: { value: 1 }, signs: { value: 1 },
  }, null);
  assert.equal(shader.uniforms.rcWallLamps, realWallLamps);
  assert.ok(shader.fragmentShader.includes('vec4 lamp = rcWallLamps[i];') && shader.fragmentShader.includes('rcOpt7.z'), 'the wall lamps on their switch');
});

test('round 26\'s city switches register with their defaults', () => {
  const defaults = realOptionDefaults().city!;
  for (const key of ['wallSplash', 'tileTilt', 'windowBands', 'streetLights', 'litSpread', 'glassFaces', 'roofRails', 'sillStreaks', 'deepSills', 'spillReach', 'stucco', 'wallLamps'])
    assert.ok(typeof defaults[key] === 'number', key);
  assert.equal(defaults.glassFaces, 2);
});
