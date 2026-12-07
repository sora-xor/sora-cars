import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import * as THREE from 'three';
import { SHOP_TILES, SHOP_TILE_GRID } from '../src/game/three/period-city/shop-tiles';
import { SHOP_ROOM_KINDS } from '../src/game/three/period-city/shop-rooms';
import {
  REAL_CITY_ASSETS, REAL_CITY_GLOSS, REAL_FLOODLIGHTS, REAL_FLOODLIT_SIGN, REAL_SHOP_KINDS, realAwningShader, realCity, realNeonShader, realSkyline, realSkylineAir, realGlassShader, realMetalShader, realShopShader, realSignShader, realWallShader,
  type CityUniformSet, type RealShader,
} from '../src/game/three/real/city';
import { realGlossFragment } from '../src/game/three/real/gloss';
import { configureReal, realOptionDefaults } from '../src/game/three/real/options';
import { realLight } from '../src/game/three/real/light-state';

const physical = (): RealShader => ({ uniforms: {}, vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader });
const uniforms = (): CityUniformSet => ({
  windows: { value: new THREE.Vector4(.5, 1, .1, .5) }, cityNight: { value: 1 }, windowLook: { value: new THREE.Vector3(1, 1, 1) },
  upperGain: { value: 1 }, lobbyShare: { value: 2 }, lampHeads: { value: [] }, lampWash: { value: .5 }, groundLights: { value: 1 },
  wallGi: { value: new THREE.Vector4() }, windowLitGlsl: 'float cityWindowLit(float s, float k) { return 1.; }', shopLight: { value: new THREE.Vector4() },
  shopRoom: { value: new THREE.Vector4(1.3, 2.4, 1, 1) }, shopRoomFit: { value: new THREE.Vector3(.4, .3, .45) }, shopRoomDay: { value: .8 }, signs: { value: 1 },
});

/** The pixel picture's neon program as materials.ts leaves it (sharpPrints' mip and the tube modes' last line), for the real edit to land on. */
function neonSource(shader: RealShader): void {
  const source = readFileSync(new URL('../src/game/three/period-city/materials.ts', import.meta.url), 'utf8');
  const line = 'totalEmissiveRadiance *= flicker * mix(1., dropout, .75) * lit;';
  assert.ok(source.includes(line) && source.includes("'texture2D( emissiveMap, vEmissiveMapUv, -1. )'"), 'the neon material changed');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <emissivemap_fragment>', `${THREE.ShaderChunk.emissivemap_fragment.replace('texture2D( emissiveMap, vEmissiveMapUv )', 'texture2D( emissiveMap, vEmissiveMapUv, -1. )')}\n{ ${line} }`);
}

test('every real material edit lands in three\'s physical program (no silent miss)', () => {
  const cases: [string, (shader: RealShader) => void, string[]][] = [
    ['wall', s => realWallShader(s, uniforms(), null), ['rcFinish(rcM', 'rcBump(-vViewPosition', 'rcEmitters(vRcWorld', 'roughnessFactor = rcRough', 'vRcPattern = cityPattern']],
    ['glass', s => realGlassShader(s, uniforms(), { texture: null, ready: { value: 0 } }), ['rcRoom(o, dir', 'vRcWindow = cityWindow', 'normal = normalize(normal + (rcTn']],
    ['shop', s => realShopShader(s, uniforms(), null, { value: 0 }), ['RS_KIND[srTile]', 'rsRadiance', 'mix(.04, rsTimber > .5 ? .7 : .38, rsFrame)', 'float rsShut = srTile ==', 'rsRoom = rsBoutique(map',
      `rsShowpiece = srTile == ${SHOP_TILES.findIndex(t => t.id === 'mannequins')} ? 1. : 0.`, 'rsShowpiece > .5 ? rcOpt4.z : cityShopRoom.y', 'max(rsMid, rsMullions)']],
    ['sign', s => realSignShader(s, uniforms()), ['tubes = .8', 'vRcWorld = (modelMatrix', 'level = rcOpt5.y * rcFlood(cell.xy, cell.z)']],
    ['metal', s => realMetalShader(s), ['roughnessFactor = mix(.45']],
    ['awning', s => realAwningShader(s), ['rcGlossOut = .05']],
    ['neon', s => { neonSource(s); realNeonShader(s); }, ['rcOpt4.w, smoothstep(.5, .95', 'max(emissiveColor.r, max(emissiveColor.g, emissiveColor.b))']],
  ];
  for (const [name, edit, markers] of cases) {
    const shader = physical();
    edit(shader);
    for (const marker of markers) assert.ok((shader.vertexShader + shader.fragmentShader).includes(marker), `${name}: ${marker}`);
    // Every material declares its gloss in main, where PIPELINE's decorator reads it after the lights.
    const main = shader.fragmentShader.indexOf('void main() {'), declared = shader.fragmentShader.indexOf('float rcGlossOut', main);
    assert.ok(main >= 0 && declared > main && declared < shader.fragmentShader.indexOf('#include <lights_fragment_end>'), `${name}: gloss declared`);
    const out = realGlossFragment(shader.fragmentShader, REAL_CITY_GLOSS);
    assert.ok(out.includes(`soraRealGloss = clamp(float(${REAL_CITY_GLOSS})`) && out.includes('gl_FragColor.a = 1.0 - soraRealGloss;'), `${name}: gloss out`);
  }
});

test('a flat shop front never divides by the night\'s window gain (no NaN with the windows out: Codex review #10)', () => {
  const shader = physical();
  realShopShader(shader, uniforms(), null, { value: 0 });
  const at = shader.fragmentShader.indexOf('vec3 rsRadiance'), line = shader.fragmentShader.slice(at, shader.fragmentShader.indexOf(';', at));
  assert.ok(at >= 0 && line.includes('* cityWindows.y : max(cityWindows.y, rsDay * .35))'), line);
  assert.ok(!/\/\s*max\(cityWindows\.y/.test(shader.fragmentShader), 'a division by the window gain');
});

test('the shop trace reads the real atlas\'s room kinds', () => {
  const shader = physical();
  realShopShader(shader, uniforms(), null, { value: 0 });
  assert.ok(!shader.fragmentShader.includes('float srKind = SHOP_ROOM_KIND[srTile];'));
  assert.ok(shader.fragmentShader.includes(`const float RS_KIND[${SHOP_TILES.length}]`));
});

test('real shop kinds: closed fronts and side walls flat, halls deep, lattice fronts rooms behind their lattice', () => {
  assert.equal(REAL_SHOP_KINDS.length, SHOP_TILES.length);
  assert.equal(SHOP_ROOM_KINDS.length, SHOP_TILES.length);
  SHOP_TILES.forEach((tile, i) => {
    const kind = REAL_SHOP_KINDS[i];
    if (tile.set === 'side' || ['shutter', 'shed-doors', 'garage-shutter'].includes(tile.id)) assert.equal(kind, 0, tile.id);
    else if (tile.set === 'lobby' || tile.set === 'dock') assert.equal(kind, 2, tile.id);
    else if (tile.lattice) assert.equal(kind, 3, tile.id);
    else assert.equal(kind, 1, tile.id);
  });
  // The atlas keeps the pixel picture's grid, so every print rectangle the city builds lands on the same trade.
  assert.equal(SHOP_TILE_GRID.columns * SHOP_TILE_GRID.rows, SHOP_TILES.length);
});

test('city options register with defaults and reject unknown keys', () => {
  const defaults = realOptionDefaults().city!;
  assert.ok(defaults.roomGain > 0 && defaults.shopGain > 0 && defaults.glassGloss > 0 && defaults.glassGloss <= 1);
  configureReal('city', { roomGain: 2 });
  assert.equal(realCity.roomGain, 2);
  configureReal('city', { roomGain: defaults.roomGain });
  assert.throws(() => configureReal('city', { nope: 1 }));
});

test('assets are new files under public/assets/r26/city', () => {
  for (const path of Object.values(REAL_CITY_ASSETS)) assert.match(path, /^assets\/r26\/city\/[a-z0-9-]+\.webp$/);
});

test('the far towers take the night haze, and their lights dim through it; by day they keep their own colour', () => {
  realLight.haze.setRGB(.05, .04, .03);
  const walls = new THREE.Color(.3, .2, .4), lights = new THREE.Color(1, 1, 1);
  realSkyline(walls, lights, 0);
  assert.ok(Math.abs(walls.r - (.05 * .8 + .004)) < 1e-6 && Math.abs(walls.b - (.03 * .8 + .007)) < 1e-6);
  assert.equal(lights.r, realCity.skylineLights);
  const day = new THREE.Color(.3, .2, .4);
  realSkyline(day, new THREE.Color(1, 1, 1), 1);
  assert.deepEqual(day.toArray(), [.3, .2, .4]);
  realLight.haze.setRGB(0, 0, 0);
});

test('the far towers\' walls take the real picture\'s air in every mood (LIGHT\'s day frames: no black cut-outs); the others stay unfogged', () => {
  const walls = new THREE.MeshBasicMaterial({ fog: false }), version = walls.version;
  realSkylineAir(walls, false);
  assert.equal(walls.fog, false);
  assert.equal(walls.version, version, 'the pixel and clean pictures never touch the material');
  realSkylineAir(walls, true);
  assert.equal(walls.fog, true);
  assert.equal(walls.version, version + 1, 'recompiled once with the fog');
  realSkylineAir(walls, true);
  assert.equal(walls.version, version + 1);
  realCity.skylineAir = 0;
  realSkylineAir(walls, true);
  assert.equal(walls.fog, false);
  realCity.skylineAir = 1;
  const skyline = readFileSync(new URL('../src/game/three/period-city/skyline.ts', import.meta.url), 'utf8');
  // Set at construction (the course's warm-up compiles it fogged) and kept every frame, in every picture's update.
  assert.equal(skyline.split('realSkylineAir(this.silhouette, isRealPicture());').length - 1, 2);
});

test('a flood-lit board: its own marker, its lamps normalised to a mean of 1 over the board (the GLSL constants)', () => {
  assert.notDeepEqual([...REAL_FLOODLIT_SIGN], [0, 0, 1]);
  assert.notDeepEqual([...REAL_FLOODLIT_SIGN], [1, 1, 1]);
  const shader = physical();
  realSignShader(shader, uniforms());
  const norm = /aspect < 3\. \? ([\d.]+) : ([\d.]+)/.exec(shader.fragmentShader);
  assert.ok(norm, 'rcFlood normalises per aspect');
  const { out, lift, aim, perHeight } = REAL_FLOODLIGHTS;
  const flood = (cx: number, cy: number, aspect: number) => {
    const ay = aim - 1 - lift, az = -out, al = Math.hypot(ay, az), n = aspect * perHeight;
    let e = 0;
    for (let i = 0; i < n; i++) {
      const lx = (i + .5) / n * aspect - cx * aspect, ly = 1 + lift - cy, r2 = lx * lx + ly * ly + out * out, r = Math.sqrt(r2);
      e += Math.max((-ly * ay - out * az) / al / r, 0) ** 3 * (out / r) / r2;
    }
    return e;
  };
  for (const [aspect, k] of [[2, Number(norm[1])], [4, Number(norm[2])]] as const) {
    let sum = 0, count = 0;
    for (let i = 0; i < 80; i++) for (let j = 0; j < 40; j++) { sum += flood((i + .5) / 80, (j + .5) / 40, aspect); count++; }
    assert.ok(Math.abs(sum / count * k - 1) < .02, `aspect ${aspect}: mean ${(sum / count * k).toFixed(3)}`);
    // Bright near the lamps, falling across the ink: the top fifth at least three times the foot.
    assert.ok(flood(.5 / aspect / perHeight, .85, aspect) > 3 * flood(.5 / aspect / perHeight, .05, aspect));
  }
});
