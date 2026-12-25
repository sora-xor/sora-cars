import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import * as THREE from 'three';
import { buildingFinish } from '../src/game/three/period-city/omote';
import { SHOP_TILES, SHOP_TILE_GRID } from '../src/game/three/period-city/shop-tiles';
import { SHOP_ROOM_KINDS, SHOP_ROOM_WINDOW } from '../src/game/three/period-city/shop-rooms';
import {
  REAL_CITY_ASSETS, REAL_CITY_GLOSS, REAL_FLOODLIGHTS, REAL_FLOODLIT_SIGN, REAL_SHOP_KINDS, realAwningShader, realCity, realNeonShader, realSkyline, realSkylineAir, realGlassShader, realMetalShader, realShopShader, realSignShader, realWallShader,
  type CityUniformSet, type RealShader,
} from '../src/game/three/real/city';
import { realGlossFragment } from '../src/game/three/real/gloss';
import { configureReal, realOptionDefaults } from '../src/game/three/real/options';
import { realFrame } from '../src/game/three/real/frame';
import { realLight } from '../src/game/three/real/light-state';
import { ManagedTextureLoader } from '../src/game/three/asset-texture-loader';
import { loadShopStock, SHOP_STOCK, stockSizeValid } from '../src/game/three/real/shop-stock';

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

test('Harbor Run lights occupied suites and their walls together, and leaves daylight and other courses unchanged', t => {
  const style = realFrame.courseStyle, night = realLight.night;
  t.after(() => { realFrame.courseStyle = style; realLight.night = night; });
  const wall = physical(), glass = physical(), shop = physical(), city = uniforms();
  realWallShader(wall, city, null);
  realGlassShader(glass, city, { texture: null, ready: { value: 0 } });
  realShopShader(shop, city, null, { value: 0 });
  const shift = wall.uniforms.rcHarbourNight;
  for (const program of [wall, glass, shop]) {
    assert.equal(program.uniforms.rcHarbourNight, shift);
    assert.match(program.fragmentShader, /uniform float rcHarbourNight;/);
  }
  const fitted = buildingFinish(city.cityNight);
  t.after(() => fitted.dispose());
  const model = physical() as Parameters<typeof fitted.onBeforeCompile>[0];
  fitted.onBeforeCompile(model, {} as THREE.WebGLRenderer);
  assert.equal(model.uniforms.omHarbourNight, shift);
  assert.match(model.fragmentShader, /omHarbourNight > 0\. && omSurface\.z < 4\.5/);
  // The same compiled materials survive changes of weather and course.
  realLight.night = 1;
  for (const course of [1, 0, 2, undefined, 1]) {
    realFrame.courseStyle = course;
    assert.equal(shift.value, course === 1 ? 1 : 0);
  }
  realLight.night = .7;
  assert.ok(shift.value > 0 && shift.value < 1);
  realLight.night = 0;
  assert.equal(shift.value, 0);
  const decision = (shader: RealShader) => shader.fragmentShader.match(/float rcRoomLit\([^]*?\n\}/)?.[0];
  assert.ok(decision(glass)?.includes('rcHarbourNight'));
  assert.equal(decision(glass), decision(wall));
  assert.match(shop.fragmentShader, /rcHarbourNight \* rsLit \* \(1\. - rsWall\) \* \(1\. - rsFlat\)/);
});

test('Kannai desk groups share their light with the reveals and retain the floor’s average output', () => {
  const glass = physical(), wall = physical();
  realGlassShader(glass, uniforms(), { texture: null, ready: { value: 0 } });
  realWallShader(wall, uniforms(), null);
  const desks = (s: RealShader) => s.fragmentShader.match(/float rcDeskLight\([^]*?\n\}/)?.[0];
  const curve = desks(glass);
  assert.ok(curve);
  assert.equal(desks(wall), curve);
  assert.ok(glass.fragmentShader.includes('mix(1., rcDeskLight(seed), rcHarbourNight * step(.5, kind))'));
  assert.ok(curve.includes('fract(2.6 * rcRoomSeed(seed) + .033 * rank + .11)'));
  // The rank alone must break up a row whose old room seeds all clipped
  // to .999. Use the actual ranks of a ribbon on the bend by the cinema.
  const weights = curve.match(/return ([\d.]+) \* smoothstep\(([\d.]+), ([\d.]+), abs\(suite - \.5\)\)/);
  assert.ok(weights);
  const [gain, off, on] = weights.slice(1).map(Number);
  const row = [21, 20, 19, 18, 20, 21, 22, 23, 24, 26].map(rank =>
    gain * THREE.MathUtils.smoothstep(Math.abs((2.6 * .999 + .033 * rank + .11) % 1 - .5), off, on));
  assert.ok(Math.min(...row) < .05 && Math.max(...row) > 1 && row.some(x => x > .2 && x < .7));
  // The mean of smoothstep over its ramp is .5, with one ramp on each side.
  assert.ok(Math.abs(gain * (1 - off - on) - 1) < .02);
});

test('the Harbor Run office uses separate blind panels and banks of lights behind the glass', () => {
  const glass = physical();
  realGlassShader(glass, uniforms(), { texture: null, ready: { value: 0 } });
  const source = glass.fragmentShader;
  assert.ok(source.includes('rcKind > .5 && rcKind < 1.5 ? rcHarbourNight * rcLate : 0.'));
  assert.ok(source.includes('rcClothAt(pane, rcDims, dir, .105, shade)'));
  assert.ok(source.includes('step(.5, slats.x)'));
  assert.ok(source.includes('rcJoint(slats.y * rcDims.y'));
  assert.ok(source.includes('rcMpp, dist, officeNight, albRoom)'));
  assert.ok(source.includes('crosswise ? p.zx : p.xz'));
  assert.ok(source.includes('lamp *= mix(1., outputK, officeNight)'));
  const cover = source.indexOf('float cover = mix(');
  assert.ok(cover > 0 && cover < source.indexOf('totalEmissiveRadiance += room * tint'));
});

test('the two glazing passes share the weather, filter actual bar widths and shade timber faces separately', t => {
  const glass = physical(), shop = physical();
  realGlassShader(glass, uniforms(), { texture: null, ready: { value: 0 } });
  realShopShader(shop, uniforms(), null, { value: 0 });
  const wet = realLight.wet, rain = realLight.rain;
  t.after(() => { realLight.wet = wet; realLight.rain = rain; });
  assert.equal(shop.uniforms.rcWeather, glass.uniforms.rcWeather);
  for (const [road, falling] of [[0,0], [.75,0], [1,.6]] as const) {
    realLight.wet = road; realLight.rain = falling;
    assert.deepEqual(glass.uniforms.rcWeather!.value.toArray(), [road, falling]);
  }
  for (const { fragmentShader: source } of [shop, glass]) {
    assert.match(source, /float rcStrip\(/);
    assert.match(source, /vec2 rcBars\(/);
    assert.match(source, /rcPaneRain\((rsPlate|sheet),/);
    assert.match(source, /rcFrameColour\((rsM|pane)/);
    assert.ok(source.indexOf('void rcPaneRain(') < source.indexOf('void main()'));
  }
  assert.match(glass.fragmentShader, /metalnessFactor = .84 \* sash \* \(1. - rcShoji\)/);
  assert.match(glass.fragmentShader, /vec2 pitch = leaf \/ max/);
  assert.match(shop.fragmentShader, /rcStrip\(rsStile,.05,rsFw.x\)/);
  assert.match(shop.fragmentShader, /rcStrip\(rsM.y - 2.05,.04,rsFw.y\)/);
  // At grazing angles the exposed face remains visible. The return
  // takes only the gap between it and its neighbour.
  const dims = shop.fragmentShader.match(/rcBars\(rsM.x - [^,]+, ([.\d]+), ([.\d]+), ([.\d]+) \* srD.x/)!;
  const [, pitch, width, depth] = dims.map(Number);
  for (const slope of [-6,-1,0,1,6]) {
    const run = THREE.MathUtils.clamp(depth * slope, width - pitch, pitch - width);
    const total = (width + Math.abs(run)) / pitch;
    assert.ok(Math.abs(total - (Math.abs(slope) > 1 ? 1 : (28 + 18 * Math.abs(slope)) / 70)) < 1e-6);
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

test('Real shops keep the extended photograph inside the tile and the sliding doors on glazed retail bays', () => {
  const shader = physical();
  realShopShader(shader, uniforms(), null, { value: 0 });
  const fs = shader.fragmentShader;
  const extension = fs.match(/vec2 scale = vec2\(1\., 1\. \+ ([.\d]+) \* finish\)/);
  const anchor = fs.match(/\(at\.y \/ dims\.y - ([.\d]+)\) \* \(scale\.y - 1\.\)/);
  assert.ok(extension && anchor);
  // Check both endpoints of the affine mapping. Keep at least two
  // texels of clearance at full strength even before the atlas padding.
  for (const amount of [0, .5, 1]) {
    const mapY = (y: number) => y + (y - Number(anchor[1])) * Number(extension[1]) * amount;
    const low = mapY(SHOP_ROOM_WINDOW[1]), high = mapY(SHOP_ROOM_WINDOW[3]);
    assert.ok(low >= 2 / SHOP_TILE_GRID.height && high <= 1 - 2 / SHOP_TILE_GRID.height);
    assert.ok(low <= SHOP_ROOM_WINDOW[1] && high >= SHOP_ROOM_WINDOW[3]);
  }
  assert.ok(fs.includes('textureGrad(tex, photo, backDx * span, backDy * span)'));
  assert.ok(fs.includes('srAtlas(cell, clamp(mirror, SR_WIN.xy, SR_WIN.zw))'));
  assert.ok(fs.includes('min(min(z, depth - z), min(y, h - y))'));
  assert.ok(fs.includes('textureLod(tex, uv, log2(max(1., aa * 164.)))'));
  assert.match(fs, /rsJoinery = \(srInside && srKind < 1\.5 && rsLattice < \.5/);
  assert.ok(fs.indexOf('rsFrame = max(rsFrame, max(rsGrip') > fs.indexOf('if (rsJoinery > .0)'));
  assert.ok(fs.indexOf('float rsGlass =') > fs.indexOf('rsFrame = max(rsFrame, max(rsGrip'));
});

test('the detailed shop sheet has six correctly sized displays and only maps to the intended trades', () => {
  const bytes = readFileSync(new URL('../public/' + SHOP_STOCK.url, import.meta.url));
  assert.equal(bytes.subarray(8, 16).toString(), 'WEBPVP8 ');
  assert.ok(stockSizeValid(bytes.readUInt16LE(26) & 0x3fff, bytes.readUInt16LE(28) & 0x3fff));
  assert.ok(stockSizeValid(2048, 1536));
  assert.ok(!stockSizeValid(1536, 2048) && !stockSizeValid(0, 0) && !stockSizeValid(320, 240));
  assert.equal(SHOP_STOCK.columns * SHOP_STOCK.rows, SHOP_STOCK.trades.length);
  const shader = physical();
  realShopShader(shader, uniforms(), null, { value: 0 });
  const fs = shader.fragmentShader;
  const lookup = fs.slice(fs.indexOf('float rsStockIndex('), fs.indexOf('vec2 rsStockUV('));
  SHOP_TILES.forEach((tile, index) => {
    const slot = SHOP_STOCK.trades.findIndex(row => row.some(name => name === tile.id));
    const lookupLine = lookup.split('\n').find(line => new RegExp('tile == ' + index + '\\b').test(line));
    if (slot < 0) assert.equal(lookupLine, undefined);
    else {
      assert.equal(REAL_SHOP_KINDS[index], 1);
      assert.ok(lookupLine?.endsWith('return ' + slot + '.;'));
    }
  });
  assert.ok(fs.includes('textureGrad(rsStock, at, dx * factor, dy * factor)'));
  assert.ok(fs.includes('vec2(uv.x, 1. - uv.y)'));
  assert.ok(fs.includes('clamp(uv, guard, 1. - guard)'));
});

test('stock images warm up with the shop and fall back cleanly on failed load, a live switch or disposal', async () => {
  const loader = new ManagedTextureLoader(), shader = physical();
  let show!: (texture: THREE.Texture<HTMLImageElement>) => void;
  const map = new THREE.Texture<HTMLImageElement>();
  loader.loadOptional = (url, onLoad) => {
    assert.equal(url, '/base/' + SHOP_STOCK.url);
    show = onLoad;
    return { map, ready: Promise.resolve() };
  };
  const stock = loadShopStock('/base/', loader);
  await stock.ready;
  realShopShader(shader, uniforms(), null, { value: 0 }, undefined, undefined, undefined, stock);
  const ready = shader.uniforms.rsStockReady!, sampler = shader.uniforms.rsStock!;
  assert.equal(ready.value, 0);
  assert.equal(sampler.value, null);
  map.image = { width: 1024, height: 768 } as HTMLImageElement;
  show(map);
  assert.equal(ready.value, 1);
  assert.equal(sampler.value, map);
  assert.equal(map.flipY, false);
  assert.equal(map.colorSpace, THREE.SRGBColorSpace);
  const previous = realCity.stockDetail;
  try {
    configureReal('city', { stockDetail: 0 });
    assert.equal(ready.value, 0);
  } finally { configureReal('city', { stockDetail: previous }); }
  assert.equal(ready.value, 1);
  map.dispose();
  assert.equal(ready.value, 0);
  assert.equal(sampler.value, null);
});

test('shop portraits share the street atlas, with a working row fallback on load failure or disposal', () => {
  const shader = physical(), row = new THREE.Texture(), rowReady = { value: 0 };
  const portraits = { map: new THREE.Texture(), loaded: { value: 0 }, ready: Promise.resolve() };
  realShopShader(shader, uniforms(), row, rowReady, undefined, undefined, portraits);
  const map = shader.uniforms.cityShopPeople!, state = shader.uniforms.cityShopPeopleReady!;
  assert.equal(state.value, 0);
  rowReady.value = 1;
  assert.equal(state.value, 1);
  assert.equal(map.value, row);
  portraits.loaded.value = 1;
  assert.equal(state.value, 2);
  assert.equal(map.value, portraits.map);
  portraits.loaded.value = 0;
  assert.equal(state.value, 1);
  assert.equal(map.value, row);
  const fs = shader.fragmentShader;
  assert.ok(fs.indexOf('if (cityShopPeopleReady > 1.5)') > fs.indexOf('if (srInside)'));
  assert.ok(fs.includes('rsFootShade *=') && fs.indexOf('rsFootShade *=') < fs.indexOf('if (tc >= t) continue;'));
  assert.ok(fs.includes('rsRoom *= rsFootShade;') && fs.indexOf('rsRoom *= rsFootShade;') < fs.indexOf('if (srPerson.a > 0.)'));
  assert.match(fs, /18\. \+ floor\(6\. \* variant\) : floor\(12\. \* variant\)/);
  assert.match(fs, /\.95 - \(q\.y - lo\.y\) \/ cellH/);
  assert.ok(fs.includes('rsPersonHit = q.xy') && fs.includes('mix(pointM, rsPersonHit - srMid, occupied)'));
  assert.match(fs, /rsRoom = mix\(rsRoom, customer, srPerson\.a\)/);
  row.dispose();
  portraits.map.dispose();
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

test('cedar and plaster walls bind separate normals and packed occlusion and roughness maps', () => {
  const maps = () => {
    const map = new THREE.Texture(), normalMap = new THREE.Texture(), arm = new THREE.Texture();
    return { map, normalMap, roughnessMap: arm, metalnessMap: arm, aoMap: arm };
  };
  const cedar = maps(), plaster = maps(), shader = physical();
  realWallShader(shader, uniforms(), { cedar, plaster });
  const binding = (name: string) => (shader.uniforms[name] as THREE.IUniform).value;
  assert.equal(binding('rcCedarNormal'), cedar.normalMap);
  assert.equal(binding('rcPlasterArm'), plaster.aoMap);
  assert.equal(binding('rcCedarArm'), cedar.roughnessMap);
  assert.match(shader.fragmentShader, /rcWood \? texture2D\(rcCedarNormal, rcGrain\)/);
  assert.match(shader.fragmentShader, /unit\.x > 0\. \? fw\.x \/ unit\.x : 0\./);
  assert.match(shader.fragmentShader, /unit\.y > 0\. \? fw\.y \/ unit\.y : 0\./);
});

test('Real facade controls reach the same wall, upper room and shop programs without rebuilding the street', () => {
  const wall = physical(), glass = physical(), shop = physical();
  realWallShader(wall, uniforms(), null);
  realGlassShader(glass, uniforms(), { texture: null, ready: { value: 0 } });
  realShopShader(shop, uniforms(), null, { value: 0 });
  const { facadeWear, curtainDepth, displayLight } = realCity;
  try {
    for (const [wear, cloth, lamps] of [[1, 1, 1], [.5, 0, 1], [0, .35, .9], [-1, 2, 0]] as const) {
      configureReal('city', { facadeWear: wear, curtainDepth: cloth, displayLight: lamps });
      for (const shader of [wall, glass, shop]) {
        const value = shader.uniforms.rcFacade!.value as THREE.Vector3;
        assert.deepEqual(value.toArray(), [wear, cloth, lamps].map(v => THREE.MathUtils.clamp(v, 0, 1)));
      }
    }
  } finally { configureReal('city', { facadeWear, curtainDepth, displayLight }); }
  // Register the pigment, pores and slope in one scan frame. Turning a
  // vertical cedar scan onto horizontal siding must also turn its normals.
  for (const id of ['rcCedar', 'rcCedarArm', 'rcCedarNormal']) assert.ok(wall.fragmentShader.includes('texture2D(' + id + ', rcGrain)'));
  for (const id of ['map', 'rcPlasterArm', 'normalMap']) assert.ok(wall.fragmentShader.includes('texture2D(' + id + ', rcRender)'));
  assert.match(wall.fragmentShader, /vec2\(-rcSlope\.y, rcSlope\.x\)/);
  // Both curtains are traced from the eye. The sheer hangs on the track nearest the glass.
  assert.match(glass.fragmentShader, /vec2 drape = rcClothAt\(pane, rcDims, dir, \.13/);
  assert.match(glass.fragmentShader, /vec2 lace = rcClothAt\(pane, rcDims, dir, \.061/);
  assert.match(shop.fragmentShader, /if \(srInside && rsFlat < \.5 && rsWall < \.5 && rcFacade\.z > 0\.\)/);
  assert.match(shop.fragmentShader, /pointM = srAt\.xy - srMid/);
  assert.match(shop.fragmentShader, /rsRoll = rsShut \* rcFacade\.z/);
});
