import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { setPicture } from '../src/game/three/graphics';
import { buildLot, wallSpill } from '../src/game/three/period-city/buildings';
import { CityMeshBuilder, REAL_FLUSH_PANE, WALL_LAMP_STRIDE, WINDOW_KIND, wallSpillReach, type CityMaterialKey } from '../src/game/three/period-city/geometry';
import type { PeriodDistrict, PeriodLot, PeriodTypology } from '../src/game/three/period-city/layout';
import { nobori } from '../src/game/three/period-city/nightlife';
import { SORA_NOBORI } from '../src/game/three/period-city/signs';
import { realCity, realWallLamps, realWallShader, type CityUniformSet, type RealShader } from '../src/game/three/real/city';
import { realLight } from '../src/game/three/real/light-state';
import { configureReal, realOptionDefaults } from '../src/game/three/real/options';

// Round 26 (CITY, the coordinator's hero walls and daylight facades): real-picture-only changes to the period city's
// lots, all decided at build time from the lot's hashes, so the pixel and clean pictures build exactly as before and the
// real picture keeps every draw (the same city, the same signs).

function lot(typology: PeriodTypology, district: PeriodDistrict, seed: number, width: number, storeys: number): PeriodLot {
  return { id: `${typology}-${seed}`, seed, typology, district, row: 1, side: seed % 2 ? 1 : -1, p: 0, x: 0, z: 0, yaw: 0, clearance: 3.5, width, depth: 11, storeys,
    base: 0, rise: 0, footprint: { x: 0, z: 5.5, yaw: 0, halfX: width / 2, halfZ: 5.5 } };
}
function build(picture: 'pixel' | 'real', lots: readonly PeriodLot[], spillBelow = false, kitRuns?: [CityMaterialKey, number, number][]): Map<CityMaterialKey, THREE.BufferGeometry> {
  setPicture(picture);
  try {
    const builder = new CityMeshBuilder(0, 0);
    builder.spillBelow = spillBelow; builder.traceKit = !!kitRuns;
    for (const item of lots) buildLot(builder, item, []);
    kitRuns?.push(...builder.kitRuns);
    return builder.finish();
  } finally { setPicture('pixel'); }
}
/** A stream's values with the street kit's vertex runs (CityMeshBuilder.kit) taken out. */
function withoutKit(geometry: THREE.BufferGeometry | undefined, name: string, key: CityMaterialKey, runs: readonly [CityMaterialKey, number, number][]): number[] {
  const attribute = geometry?.getAttribute(name);
  if (!attribute) return [];
  const size = attribute.itemSize, all = Array.from(attribute.array as ArrayLike<number>), kit = new Uint8Array(attribute.count);
  for (const [k, from, to] of runs) if (k === key) kit.fill(1, from, to);
  return all.filter((_, i) => !kit[Math.floor(i / size)]);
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
/** One key per banner: the corners of its print. */
const flagPrints = (uv: readonly number[]) => Array.from({ length: uv.length / 8 }, (_, i) => uv.slice(i * 8, i * 8 + 8).join());
function clubPrints(): Set<string> {
  const builder = new CityMeshBuilder(0, 0);
  for (const index of SORA_NOBORI) nobori(builder, 0, 0, index, () => .5, 1);
  return new Set(flagPrints(values(builder.finish().get('flag'), 'uv')));
}
const STREET: [PeriodTypology, PeriodDistrict, number, number][] = [
  ['zakkyo', 'kanda', 9.5, 6], ['office', 'office', 16, 8], ['mansion', 'kanda', 11, 5], ['parking', 'kanda', 12, 0],
  ['house', 'kanda', 8, 2], ['machiya', 'kanda', 7, 2], ['shophouse', 'kanda', 6.5, 3],
];
const streetLots = (count: number) => STREET.flatMap(([typology, district, width, storeys], i) =>
  Array.from({ length: count }, (_, k) => lot(typology, district, 7000 + i * 131 + k * 29, width, storeys)));

test('the same lots keep their base signs, windows and seeds across pictures', () => {
  const lots = streetLots(8), club = clubPrints();
  const { litSpread, raceSigns, tradeSigns, streetKit, signage, clutter } = realCity;
  // Compare the shared prints before the race leases a panel or a particular tenant takes an end bay.
  // The independent overrides are checked below with the full street in place.
  configureReal('city', { litSpread: 0, raceSigns: 0, tradeSigns: 0 });
  try {
    // Round 27 (third and fourth passes): the street kit, the signage and the clutter add faces of their own from their own
    // streams, inside CityMeshBuilder.kit; taken out, every stream is the pixel build's (signs, neon, flags, panes) and the
    // real build's without the kit (every face of every material, in the same meshes' order).
    configureReal('city', { streetKit: 0, signage: 0, clutter: 0 });
    const bareRuns: [CityMaterialKey, number, number][] = [], bare = build('real', lots, false, bareRuns);
    assert.equal(bareRuns.length, 0, 'switched off, no kit');
    for (const kit of [1, 0]) {
      configureReal('city', { streetKit: kit, signage: kit, clutter: kit });
      const runs: [CityMaterialKey, number, number][] = [];
      const pixel = build('pixel', lots), real = build('real', lots, false, runs);
      if (kit) for (const key of ['sign', 'neon', 'lamp', 'metal'] as const) assert.ok(runs.some(([k]) => k === key), `the kit adds ${key}`);
      for (const key of ['sign', 'neon', 'flag'] as const) {
        assert.deepEqual(withoutKit(real.get(key), 'position', key, runs), values(pixel.get(key), 'position'), `${key} faces`);
        if (key !== 'flag') assert.deepEqual(withoutKit(real.get(key), 'uv', key, runs), values(pixel.get(key), 'uv'), `${key} prints`);
      }
      // The lamp posts carry the club's cloth in the real picture, so a shop hangs a trade banner in its place and never
      // the one beside it. Every other print is the pixel picture's.
      const shown = flagPrints(withoutKit(real.get('flag'), 'uv', 'flag', runs)), drawn = flagPrints(values(pixel.get('flag'), 'uv'));
      assert.equal(shown.length, drawn.length);
      const changed = shown.flatMap((print, i) => print === drawn[i] ? [] : [i]);
      assert.ok(changed.length > 0 && changed.length < shown.length, `${changed.length} of ${shown.length} banners changed`);
      for (const i of changed) {
        assert.ok(club.has(drawn[i]!) || drawn[i] === shown[i - 1], `banner ${i} changed only for the club's cloth or a repeat`);
        assert.ok(!club.has(shown[i]!) && shown[i] !== shown[i - 1], `banner ${i} is a trade banner unlike the one beside it`);
      }
      for (const key of bare.keys()) for (const name of ['position', 'color', 'uv'])
        assert.deepEqual(withoutKit(real.get(key), name, key, runs), values(bare.get(key), name), `${key} ${name} as without the kit`);
      assert.deepEqual([...real.keys()].filter(key => bare.has(key)), [...bare.keys()], 'the meshes in the same order');
      // (Round 27: a real pane's kind may carry its flush or paper-screen mark, multiples of REAL_FLUSH_PANE: compared without.)
      const pixelWindows = values(pixel.get('glass'), 'cityWindow');
      const realWindows = withoutKit(real.get('glass'), 'cityWindow', 'glass', runs).map((v, i) => i % 2 ? v % REAL_FLUSH_PANE : v);
      assert.equal(realWindows.length, pixelWindows.length, 'one pane for every pane');
      assert.deepEqual(realWindows, pixelWindows, 'every pane its seed and kind');
    }
  } finally { configureReal('city', { litSpread, raceSigns, tradeSigns, streetKit, signage, clutter }); }
});

test('tenant lettering and race panels change the signs without moving other street fittings or windows', () => {
  const lots = streetLots(8), { raceSigns, tradeSigns, streetKit, signage, clutter } = realCity;
  assert.equal(realOptionDefaults().city!.raceSigns, 1);
  assert.equal(realOptionDefaults().city!.tradeSigns, 1);
  const stage = (race: number, trade: number) => {
    configureReal('city', { raceSigns: race, tradeSigns: trade });
    return build('real', lots);
  };
  try {
    const original = stage(0, 0), tenants = stage(0, 1), race = stage(1, 1);
    assert.notDeepEqual(values(tenants.get('sign'), 'uv'), values(original.get('sign'), 'uv'));
    assert.ok(values(race.get('sign'), 'position').length > values(tenants.get('sign'), 'position').length);
    for (const city of [tenants, race]) {
      for (const key of ['flag', 'awning', 'wall', 'glass'] as const)
        for (const name of ['position', 'uv']) assert.deepEqual(values(city.get(key), name), values(original.get(key), name), key);
      assert.deepEqual(values(city.get('glass'), 'cityWindow'), values(original.get('glass'), 'cityWindow'));
    }
    // With all sign overrides on, the removable kit must still leave the rest of each mesh identical.
    const runs: [CityMaterialKey, number, number][] = [], full = build('real', lots, false, runs);
    configureReal('city', { streetKit: 0, signage: 0, clutter: 0 });
    const bare = build('real', lots);
    for (const key of bare.keys()) for (const name of ['position', 'color', 'uv', 'cityWindow'])
      assert.deepEqual(withoutKit(full.get(key), name, key, runs), values(bare.get(key), name), key + ' ' + name);
  } finally { configureReal('city', { raceSigns, tradeSigns, streetKit, signage, clutter }); }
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

test('the night fill takes the wall\'s relief as a hemisphere, the lit rooms light the wall round them, wet glaze mirrors the night', () => {
  const shader: RealShader = { uniforms: {}, vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader };
  realWallShader(shader, {
    windows: { value: new THREE.Vector4() }, cityNight: { value: 1 }, windowLook: { value: new THREE.Vector3() }, upperGain: { value: 1 }, lobbyShare: { value: 1 },
    lampHeads: { value: [] }, lampWash: { value: 1 }, groundLights: { value: 1 }, wallGi: { value: new THREE.Vector4() }, windowLitGlsl: 'float cityWindowLit(float s, float k) { return 1.; }',
    shopLight: { value: new THREE.Vector4() }, shopRoom: { value: new THREE.Vector4() }, shopRoomFit: { value: new THREE.Vector3() }, shopRoomDay: { value: 1 }, signs: { value: 1 },
  }, null);
  const source = shader.fragmentShader;
  // 1: the fill through the normals, flat with its switch off; a wall facing the street keeps the flat fill's mean.
  assert.ok(source.includes('float rcFillK = 1.;') && source.includes('rcFillK = mix(1., rcHemi * rcOcc, rcOpt8.x);')
    && source.includes('soraGiFill * soraGiLevel.y * rcOpt3.x * rcFillK'), 'the fill shaped on its switch');
  const hemi = '(1.5 * (.5 + .5 * rcFillN.y) + .5 * (.5 + .5 * dot(rcFillN, rcToStreet))) * (1. / 1.2144)';
  assert.ok(source.includes(hemi) && source.includes('normalize(rcStreet - vec3(0., .6, 0.))'), 'the hemisphere as checked here');
  const toStreet = new THREE.Vector3(1, -.6, 0).normalize(), facing = new THREE.Vector3(1, 0, 0);
  const at = (n: THREE.Vector3) => (1.5 * (.5 + .5 * n.y) + .5 * (.5 + .5 * n.dot(toStreet))) / 1.2144;
  assert.ok(Math.abs(at(facing) - 1) < 1e-3, `a street-facing wall ${at(facing)}`);
  assert.ok(at(new THREE.Vector3(0, 1, 0)) > 1.2 && at(new THREE.Vector3(0, -1, 0)) < .4 && at(new THREE.Vector3(0, 0, 1)) < .9, 'up brighter, down and along the street darker');
  // Tilted up and down by the same angle (a joint's two lips), the two faces average to the flat face's fill.
  const tilt = .3, up = at(new THREE.Vector3(Math.cos(tilt), Math.sin(tilt), 0)), down = at(new THREE.Vector3(Math.cos(tilt), -Math.sin(tilt), 0));
  assert.ok(up > 1.1 && down < .9 && Math.abs((up + down) / 2 - at(facing)) < .02, `lips ${up} ${down}`);
  assert.ok(source.includes('(1. - .45 * rcFin.joint) / (1. - .45 * rcFin.jointMean)') && source.includes('f.jointMean = jmx + jmy - jmx * jmy;'),
    'the joints\' shade kept to their share of the face');
  // 2: the rooms' spill on its switch, round 23's with it off.
  assert.ok(source.includes('float rcSpillK = reach * reach * .2;') && source.includes('if (rcOpt8.y > 0.) {')
    && source.includes('rcSpillK = rcOpt8.y * .6 * rcSoft') && source.includes('* rcSpillK * soraGiLevel.z'), 'the rooms\' spill on its switch');
  // 3: the sheen on glazed tile only, at night only (LIGHT's night in rcSky.w).
  assert.ok(source.includes('rcOpt8.z > 0. && rcFin.glazed > 0. && rcSheenNight > 0.') && source.includes('float rcSheenNight = clamp(rcSky.w * 2. - 1., 0., 1.);'),
    'the sheen on glazed tile at night');
  const saved = { haze: realLight.haze.clone(), night: realLight.night };
  try {
    realLight.haze.setRGB(.03, .04, .05); realLight.night = 1;
    const sky = (shader.uniforms.rcSky as { value: THREE.Vector4 }).value;
    assert.deepEqual([sky.x, sky.y, sky.z, sky.w].map(v => +v.toFixed(4)), [.03, .04, .05, 1]);
    realLight.night = 0;
    assert.equal((shader.uniforms.rcSky as { value: THREE.Vector4 }).value.w, 0, 'no sheen by day');
  } finally { realLight.haze.copy(saved.haze); realLight.night = saved.night; }
  configureReal('city', { fillShape: 0, roomSpill: 0, tileSheen: 0 });
  try { assert.deepEqual((shader.uniforms.rcOpt8 as { value: THREE.Vector4 }).value.toArray().slice(0, 3), [0, 0, 0]); }
  finally { configureReal('city', { fillShape: 1, roomSpill: 1, tileSheen: 1 }); }
  assert.deepEqual((shader.uniforms.rcOpt8 as { value: THREE.Vector4 }).value.toArray().slice(0, 3), [1, 1, 1]);
});

test('round 26\'s city switches register with their defaults', () => {
  const defaults = realOptionDefaults().city!;
  for (const key of ['wallSplash', 'tileTilt', 'windowBands', 'streetLights', 'litSpread', 'glassFaces', 'roofRails', 'sillStreaks', 'deepSills', 'spillReach', 'stucco', 'wallLamps',
    'fillShape', 'roomSpill', 'tileSheen', 'lateRooms'])
    assert.ok(typeof defaults[key] === 'number', key);
  assert.equal(defaults.glassFaces, 2);
  assert.equal(defaults.fillShape, 1); assert.equal(defaults.roomSpill, 1); assert.equal(defaults.tileSheen, 1); assert.equal(defaults.lateRooms, 1);
});
