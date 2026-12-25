import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import * as THREE from 'three';
import { setPicture, type Picture } from '../src/game/three/graphics';
import { buildLot, realPaint, realShojiMood, type CityFixture } from '../src/game/three/period-city/buildings';
import { CityMeshBuilder, REAL_CLOTH_PATTERN, REAL_FLUSH_PANE, REAL_HOUSE_MOOD, REAL_SHOJI_PANE, WINDOW_KIND, type CityMaterialKey } from '../src/game/three/period-city/geometry';
import { createPeriodCityLayout, tokyoDistrictAt, TOKYO_1986_LANDMARKS, TOKYO_1986_STREET, type PeriodLot, type PeriodStreetPlan } from '../src/game/three/period-city/layout';
import { REAL_CROWD_SHARE, realCrowdShare, thinCrowd } from '../src/game/three/period-city/people';
import { shopTileIndex, shopTilePrint } from '../src/game/three/period-city/shop-tiles';
import { realCityTowers } from '../src/game/three/period-city/skyline';
import { POOL_HUES, REAL_POOL_WET, shopPool, shopPoolMaterial, tradeHue, tradeLightColour } from '../src/game/three/period-city/shop-light';
import { realGroundUniforms } from '../src/game/three/real/road-glsl';
import { ladderRow } from '../src/game/three/period-city/street-sprites';
import { REAL_PINK_SIGN, realCity, realGlassShader, realNeonOn, realNeonShader, realShopShader, realSignShader, realSkyline, realWallShader, type CityUniformSet, type RealShader } from '../src/game/three/real/city';
import { realLight } from '../src/game/three/real/light-state';
import { realFrame } from '../src/game/three/real/frame';
import { RC_ROOM_GLSL } from '../src/game/three/real/city-glsl';
import { configureReal, realOptionDefaults } from '../src/game/three/real/options';

// Round 27 (CITY): the real picture's Tokyo start between glass-walled offices (the owner's decision), and pavements that
// hold what a rainy 1986 evening would.

const straight = [0, 1200].map(p => ({ p, x: 0, y: 0, z: p, heading: 0, width: 5.4 }));
const course = { length: 1200, circuit: false, poses: straight };
const plan: PeriodStreetPlan = { footbridges: [], guides: [], realBlocks: [
  { from: 400, to: 446, side: 1, typology: 'office', style: 'glass-boutique', storeys: 9, depth: 12 },
  { from: 700, to: 735, side: -1, typology: 'office', style: 'glass-shops', storeys: 8, depth: 12 },
] };
const layout = (real: boolean, street = plan) => createPeriodCityLayout(course, { groundHeightAt: () => 0, districtAt: () => 'kanda', street, real });
const key = (lot: PeriodLot) => `${lot.id} ${lot.typology} ${lot.x.toFixed(3)} ${lot.z.toFixed(3)} ${lot.width.toFixed(3)} ${lot.storeys}`;

test('a planned block stands over the frontage lots that give way to it, in the real picture only; every other lot as before', () => {
  const pixel = layout(false), none = layout(false, { footbridges: [], guides: [] }), real = layout(true);
  assert.deepEqual(pixel.lots.map(key), none.lots.map(key), 'outside the real picture the plan changes nothing');
  assert.ok(pixel.lots.every(lot => !lot.style));
  const blocks = real.lots.filter(lot => lot.style);
  assert.deepEqual(blocks.map(lot => lot.style), ['glass-boutique', 'glass-shops']);
  for (const block of plan.realBlocks!) {
    const built = blocks.find(lot => lot.style === block.style)!;
    const gave = pixel.lots.filter(lot => lot.row === 1 && lot.side === block.side && lot.p >= block.from && lot.p < block.to);
    assert.ok(gave.length >= 2, `${gave.length} lots give way to the ${block.style}`);
    const from = Math.min(...gave.map(lot => lot.p - lot.width / 2)), to = Math.max(...gave.map(lot => lot.p + lot.width / 2));
    assert.ok(Math.abs(built.p - (from + to) / 2) < 1e-6 && Math.abs(built.width - (to - from)) < 1e-6, 'over the extent of the lots it replaces');
    assert.equal(built.typology, block.typology); assert.equal(built.storeys, block.storeys); assert.equal(built.row, 1); assert.equal(built.side, block.side);
    assert.ok(Math.abs(built.clearance - 3.4) < 1e-9, 'on the frontage line');
  }
  // Every lot but those that gave way stands exactly where it stood (ids, places, shapes).
  const gaveWay = new Set(pixel.lots.filter(lot => lot.row === 1 && plan.realBlocks!.some(b => b.side === lot.side && lot.p >= b.from && lot.p < b.to)).map(key));
  assert.deepEqual(real.lots.filter(lot => !lot.style).map(key), pixel.lots.map(key).filter(item => !gaveWay.has(item)));
});

test('Tokyo\'s start has its two glass-walled blocks in the plan', () => {
  const blocks = TOKYO_1986_STREET.realBlocks ?? [];
  assert.deepEqual(blocks.map(block => [block.side, block.style]), [[1, 'glass-boutique'], [-1, 'glass-shops']]);
  for (const block of blocks) assert.ok(block.from < 6662 + 20 && block.to > 6662 + 20, 'beside the hero frame (the car stands at 0.95 of the lap, 6662 m)');
});

function build(lot: PeriodLot, lateRooms: readonly [number, number] | null = [.6, 1]): Map<CityMaterialKey, THREE.BufferGeometry> {
  setPicture('real');
  try {
    const builder = new CityMeshBuilder(0, 0);
    builder.lateRooms = lateRooms;
    buildLot(builder, lot, []);
    return builder.finish();
  } finally { setPicture('pixel'); }
}

test('the glass-walled office glazes most of its floors, works late, and shows the boutique bay after bay at the street', () => {
  const block = layout(true).lots.find(lot => lot.style === 'glass-boutique')!;
  const geometries = build({ ...block, x: 0, z: 0, yaw: 0, base: 0, rise: 0 });
  // The street face above the ground floor: glass against wall.
  const area = (name: CityMaterialKey) => {
    const geometry = geometries.get(name)!, position = geometry.getAttribute('position'), normal = geometry.getAttribute('normal');
    let sum = 0;
    for (let i = 0; i + 3 < position.count; i += 4) {
      if (normal.getZ(i) > -.5) continue;
      const a = new THREE.Vector3().fromBufferAttribute(position, i), c = new THREE.Vector3().fromBufferAttribute(position, i + 2);
      if (Math.min(a.y, c.y) > 6 && Math.max(a.y, c.y) < 30) sum += Math.abs(a.x - c.x) * Math.abs(a.y - c.y);
    }
    return sum;
  };
  const glazed = area('glass') / (area('glass') + area('wall'));
  assert.ok(glazed > .6, `${(glazed * 100).toFixed(0)}% of the upper street face is glass`);
  const window = geometries.get('glass')!.getAttribute('cityWindow');
  let offices = 0, late = 0;
  for (let i = 0; i < window.count; i++) if (window.getY(i) === WINDOW_KIND.office) { offices++; if (window.getX(i) < 0) late++; }
  assert.ok(offices > 300, `${offices / 4} office panes`);
  assert.ok(late / offices > .9, 'its floors work late (a late seed on every upper pane)');
  // The boutique: the shop faces at the street show the mannequins' hall.
  const [u0, , u1] = shopTilePrint(shopTileIndex('mannequins'));
  const uv = geometries.get('shop')!.getAttribute('uv');
  let boutique = 0;
  for (let i = 0; i < uv.count; i++) if (uv.getX(i) >= Math.min(u0, u1) - 1e-3 && uv.getX(i) <= Math.max(u0, u1) + 1e-3) boutique++;
  assert.ok(boutique >= 4 * 5, `${boutique / 4} boutique faces`);
});

test('a rainy evening keeps a handful of Kanda\'s crowd, more by day and on the quiet streets, never none', () => {
  const night = realCrowdShare('kanda', 1, 1), dry = realCrowdShare('kanda', 1, 0), day = realCrowdShare('kanda', 0, 0);
  assert.ok(night > .1 && night < .3, `Kanda on a rainy night keeps ${(night * 100).toFixed(0)}%`);
  assert.ok(dry > night && day > dry && day <= 1, 'more when dry, more again by day');
  assert.ok(realCrowdShare('town', 1, 1) > night, 'the towns keep more of their thinner crowds');
  assert.equal(realCrowdShare('kanda', 1, 1, 10), 1, 'a scale of 4 or more keeps everyone');
  for (const share of Object.values(REAL_CROWD_SHARE)) assert.ok(share! > 0);
});

test('thinning keeps people who go together together, keeps the animals, and is the same at every visit', () => {
  const person = ladderRow('salaryman'), cat = ladderRow('calico');
  const list: { p: number; side: 1 | -1; row: number }[] = [];
  for (let k = 0; k < 400; k++) {
    list.push({ p: k * 6 + 1, side: 1, row: person }, { p: k * 6 + 1.3, side: 1, row: person }); // a pair of friends
    list.push({ p: k * 6 + 4, side: -1, row: person }, { p: k * 6 + 5, side: -1, row: cat });
  }
  const kept = thinCrowd(list, 7, () => .3);
  assert.deepEqual(thinCrowd(list, 7, () => .3), kept, 'deterministic');
  assert.equal(kept.filter(f => f.row === cat).length, 400, 'every cat stays');
  for (let k = 0; k < 400; k++) {
    const a = kept.includes(list[k * 4]!), b = kept.includes(list[k * 4 + 1]!);
    assert.equal(a, b, 'friends stay or go together');
  }
  const people = kept.filter(f => f.row === person).length / 1200;
  assert.ok(Math.abs(people - .3) < .06, `${(people * 100).toFixed(0)}% of the people kept`);
  assert.equal(thinCrowd(list, 7, () => 1).length, list.length);
});

test('the real offices are furnished behind the glass (desks\' rows, chairs, cabinets, plants, plates, lit zones), off by city.furnish = 0', () => {
  assert.equal(realOptionDefaults().city!.furnish, 1);
  const uniforms = (): CityUniformSet => ({
    windows: { value: new THREE.Vector4() }, cityNight: { value: 1 }, windowLook: { value: new THREE.Vector3() }, upperGain: { value: 1 }, lobbyShare: { value: 1 },
    lampHeads: { value: [] }, lampWash: { value: 1 }, groundLights: { value: 1 }, wallGi: { value: new THREE.Vector4() }, windowLitGlsl: 'float cityWindowLit(float s, float k) { return 1.; }',
    shopLight: { value: new THREE.Vector4() }, shopRoom: { value: new THREE.Vector4() }, shopRoomFit: { value: new THREE.Vector3() }, shopRoomDay: { value: 1 }, signs: { value: 1 },
  });
  const glass: RealShader = { uniforms: {}, vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader };
  realGlassShader(glass, uniforms(), { texture: null, ready: { value: 0 } });
  const fs = glass.fragmentShader;
  assert.ok(fs.includes('void rcFurnish(') && fs.includes('if (office && rcOpt7.w > 0.) {'), 'the room trace calls the furniture for offices');
  for (const piece of ['chairs', 'tall steel cabinets', 'potted plant', 'department\'s plate', 'schedule board']) assert.ok(fs.includes(piece), piece);
  const opt = () => (glass.uniforms.rcOpt7 as { value: THREE.Vector4 }).value.w;
  assert.equal(opt(), 1);
  configureReal('city', { furnish: 0 });
  try { assert.equal(opt(), 0, 'off: round 26\'s rooms'); } finally { configureReal('city', { furnish: 1 }); }
  assert.equal(realCity.furnish, 1);
});

test('the real picture\'s back rows rise (realRise): taller, the same lots in the same places; a stretch may build offices', () => {
  const rise: PeriodStreetPlan = { footbridges: [], guides: [], realRise: [
    { row: 3, typologies: ['office', 'zakkyo', 'mansion'], storeys: [15, 22], share: 1 },
    { row: 4, typologies: ['office', 'mansion'], storeys: [18, 26], share: 1, from: 300, to: 600, side: -1, as: 'office' },
  ] };
  const before = layout(false, rise), after = layout(true, rise);
  const where = (lot: PeriodLot) => `${lot.id} ${lot.x.toFixed(3)} ${lot.z.toFixed(3)} ${lot.width.toFixed(3)} ${lot.depth.toFixed(3)}`;
  assert.deepEqual(after.lots.map(where), before.lots.map(where), 'every lot where it stood');
  assert.deepEqual(before.lots.map(key), layout(false, { footbridges: [], guides: [] }).lots.map(key), 'outside the real picture nothing changes');
  let raised = 0, retyped = 0;
  before.lots.forEach((was, i) => {
    const now = after.lots[i]!;
    if (now.storeys !== was.storeys) { raised++; assert.ok(now.storeys > was.storeys); assert.ok(now.row >= 3); }
    if (now.typology !== was.typology) { retyped++; assert.equal(now.typology, 'office'); assert.ok(now.row === 4 && now.side === -1 && now.p >= 300 && now.p < 600); }
    if (now.row === 3 && ['office', 'zakkyo', 'mansion'].includes(was.typology)) assert.ok(now.storeys >= 15 && now.storeys <= 22, `${now.id} ${now.storeys}`);
  });
  assert.ok(raised > 5, `${raised} raised`);
  assert.ok(TOKYO_1986_STREET.realRise!.length >= 2 && TOKYO_1986_STREET.realTowers!.clusters > 0);
  void retyped;
});

test('far office towers stand in clusters round a circuit\'s outside, each clear of the road, the same every time', () => {
  const loop = Array.from({ length: 721 }, (_, i) => {
    const a = i / 720 * Math.PI * 2, r = 800;
    // Counter-clockwise round the origin; heading so that (sin h, cos h) is the direction of travel.
    return { p: a * r, x: Math.cos(a) * r, y: 10, z: Math.sin(a) * r, heading: Math.atan2(-Math.sin(a), Math.cos(a)), width: 5.4 };
  });
  const ring = { length: Math.PI * 2 * 800, circuit: true, poses: loop };
  const plan = { clusters: 12, perCluster: [3, 6] as const, near: 170, far: 750, storeys: [12, 26] as const };
  const towers = realCityTowers(ring, plan);
  assert.equal(towers.length, 12);
  for (const item of towers) {
    assert.equal(item.name, 'real-city-towers');
    assert.ok(Math.hypot(item.x, item.z) > 800, 'outside the loop');
    // Every tower's walls: build and check every vertex is clear of the road by `near` less its half width.
    const b = new CityMeshBuilder(0, 0); b.frame(0, 0, 0, 0); item.build(b, () => .5);
    const walls = b.finish().get('wall')!.getAttribute('position');
    for (let i = 0; i < walls.count; i += 3) {
      const r = Math.hypot(item.x + walls.getX(i), item.z + walls.getZ(i));
      assert.ok(r - 800 > plan.near - 30, `a tower ${Math.round(r - 800)} m from the road`);
    }
  }
  assert.deepEqual(realCityTowers(ring, plan).map(t => [t.x, t.z]), towers.map(t => [t.x, t.z]), 'the same towers every run');
  assert.deepEqual(realCityTowers({ ...ring, circuit: false }, plan), [], 'an open road has none');
});

test('a lit window gives back the light the wet air took, as forward-scattered glow (city.windowGlow, 0 = the fog\'s mix)', () => {
  assert.equal(realOptionDefaults().city!.windowGlow, .7);
  const uniforms = (): CityUniformSet => ({
    windows: { value: new THREE.Vector4() }, cityNight: { value: 1 }, windowLook: { value: new THREE.Vector3() }, upperGain: { value: 1 }, lobbyShare: { value: 1 },
    lampHeads: { value: [] }, lampWash: { value: 1 }, groundLights: { value: 1 }, wallGi: { value: new THREE.Vector4() }, windowLitGlsl: 'float cityWindowLit(float s, float k) { return 1.; }',
    shopLight: { value: new THREE.Vector4() }, shopRoom: { value: new THREE.Vector4() }, shopRoomFit: { value: new THREE.Vector3() }, shopRoomDay: { value: 1 }, signs: { value: 1 },
  });
  const glass: RealShader = { uniforms: {}, vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader };
  realGlassShader(glass, uniforms(), { texture: null, ready: { value: 0 } });
  const fs = glass.fragmentShader, fog = fs.indexOf('#include <fog_fragment>'), glow = fs.indexOf('gl_FragColor.rgb += rcGlow * fogFactor * rcOpt9.x;');
  assert.ok(fog > 0 && glow > fog, 'after the fog');
  assert.ok(fs.includes('rcGlow = room * tint * (1. - fres) * (1. - sash) * clamp(cityNight, 0., 1.);'), 'the room\'s own light, at night');
  const opt = () => (glass.uniforms.rcOpt9 as { value: THREE.Vector4 }).value.x;
  assert.equal(opt(), .7);
  configureReal('city', { windowGlow: 0 });
  try { assert.equal(opt(), 0); } finally { configureReal('city', { windowGlow: .7 }); }
});

test('a real shop\'s pavement pool carries its trade\'s light colour; every other pool as before', () => {
  assert.equal(tradeHue('pharmacy'), 1); assert.equal(tradeHue('yakitori'), 3); assert.equal(tradeHue('greengrocer'), 4);
  assert.equal(tradeHue('snack'), 5); assert.equal(tradeHue('mannequins'), 6); assert.equal(tradeHue('no-such-front'), 0);
  const reds = (hue?: number) => {
    const b = new CityMeshBuilder(0, 0); b.frame(0, 0, 0, 0);
    shopPool(b, -2, 2, 3.4, -.02, .8, undefined, hue);
    const colour = b.finish().get('pool')!.getAttribute('color');
    return Array.from({ length: colour.count }, (_, i) => colour.getX(i));
  };
  assert.ok(reds().every(r => Math.abs(r - .8) < 1e-6), 'no hue: the level alone, as before');
  assert.ok(reds(4).every(r => Math.abs(r - 8.8) < 1e-5), 'hue 4: the level in red\'s twos');
  const fs = shopPoolMaterial({ value: 1 }, true).fragmentShader;
  assert.ok(fs.includes('float hue = floor(vPool.r * .5), level = vPool.r - hue * 2.;') && fs.includes('vec3 tint = hue < .5 ? cityPoolColour : cityPoolColour * poolHue(hue);'));
  assert.equal(POOL_HUES.length, 7);
});

test('the glass office over shops sets its glowing drink machines out where the start\'s camera sees them, not at the corner', () => {
  const block = layout(true).lots.find(lot => lot.style === 'glass-shops')!;
  const geometries = build({ ...block, x: 0, z: 0, yaw: 0, base: 0, rise: 0 });
  // The machines' bodies: 1 m wide, 1.83 m tall metal boxes standing on the pavement (z < 0).
  const metal = geometries.get('metal')!, position = metal.getAttribute('position');
  const tops: number[] = [];
  for (let i = 0; i < position.count; i++) if (Math.abs(position.getZ(i) + .77) < .01 && position.getY(i) > 1.7 && position.getY(i) < 2.1) tops.push(position.getX(i));
  assert.ok(tops.length >= 4, `${tops.length} machine corners`);
  for (const x of tops) assert.ok(Math.abs(x) < block.width / 2 - 5, `a machine ${Math.abs(x).toFixed(1)} m from the middle of a ${block.width.toFixed(1)} m front`);
});

// Round 27 (CITY, second pass): daylight. Day glass, rooms and shops lit by day, the openings' depth, the wall kit, warm
// office floors, an inn's paper screens, the furniture's pixel floor and the shop fixtures' trade colour.

function buildIn(picture: Picture, lot: PeriodLot, fixtures: CityFixture[] = []): Map<CityMaterialKey, THREE.BufferGeometry> {
  setPicture(picture);
  try {
    const builder = new CityMeshBuilder(0, 0);
    buildLot(builder, lot, fixtures);
    return builder.finish();
  } finally { setPicture('pixel'); }
}
const placed = (lot: PeriodLot, change: Partial<PeriodLot> = {}): PeriodLot => ({ ...lot, x: 0, z: 0, yaw: 0, base: 0, rise: 0, ...change });
const kinds = (geometries: Map<CityMaterialKey, THREE.BufferGeometry>) => {
  const window = geometries.get('glass')?.getAttribute('cityWindow');
  return window ? Array.from({ length: window.count }, (_, i) => window.getY(i)) : [];
};
const glassUniforms = (): CityUniformSet => ({
  windows: { value: new THREE.Vector4() }, cityNight: { value: 1 }, windowLook: { value: new THREE.Vector3() }, upperGain: { value: 1 }, lobbyShare: { value: 1 },
  lampHeads: { value: [] }, lampWash: { value: 1 }, groundLights: { value: 1 }, wallGi: { value: new THREE.Vector4() }, windowLitGlsl: 'float cityWindowLit(float s, float k) { return 1.; }',
  shopLight: { value: new THREE.Vector4() }, shopRoom: { value: new THREE.Vector4() }, shopRoomFit: { value: new THREE.Vector3() }, shopRoomDay: { value: 1 }, signs: { value: 1 },
});
const physical = (): RealShader => ({ uniforms: {}, vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader });
const vec4 = (shader: RealShader, name: string) => (shader.uniforms[name] as { value: THREE.Vector4 }).value.toArray();

test('shop and upper panes share live plate glass and protect frames, shutters and paper', () => {
  const shop = physical(), upper = physical();
  realShopShader(shop, glassUniforms(), null, { value: 0 });
  realGlassShader(upper, glassUniforms(), { texture: null, ready: { value: 0 } });
  assert.match(shop.fragmentShader, /rsGlass = .*1\. - rsFlat.*1\. - rsFrame.*1\. - rsWall/);
  assert.match(upper.fragmentShader, /paneShare = .*1\. - rcShoji.*1\. - rcReveal/);
  const previous = realCity.plateGlass;
  try {
    for (const strength of [0, .45, 1]) {
      configureReal('city', { plateGlass: strength });
      for (const shader of [shop, upper]) {
        assert.equal(vec4(shader, 'rcOpt10')[3], strength);
        assert.match(shader.fragmentShader, /RcPlate rcPlate\(/);
        assert.match(shader.fragmentShader, /roughnessFactor = mix\(roughnessFactor, (rsPlate|sheet)\.rough/);
      }
    }
  } finally { configureReal('city', { plateGlass: previous }); }
});

test('shared city materials follow Tokyo’s office lighting and clear it on each route change', () => {
  const glass = physical(), wall = physical();
  realGlassShader(glass, glassUniforms(), { texture: null, ready: { value: 0 } });
  realWallShader(wall, glassUniforms(), null);
  const previous = realFrame.route, exposure = realLight.exposure;
  try {
    for (const route of ['tokyo-1986', 'nara-1986', 'tokyo-1986', undefined]) {
      realFrame.route = route;
      realLight.exposure = route ? 1.8 : 1;
      for (const shader of [wall, glass]) {
        const [,, light, active] = vec4(shader, 'rcOpt13');
        assert.equal(light, realLight.exposure);
        assert.equal(active, route === 'tokyo-1986' ? 1 : 0);
      }
    }
  } finally {
    realFrame.route = previous;
    realLight.exposure = exposure;
  }
});

test('a shop\'s light fixture carries its trade\'s light colour (hue) for the street\'s spots; the colour keeps the light\'s strength', () => {
  const lots = layout(true).lots.filter(lot => lot.row === 1 && lot.p > 300 && lot.p < 1000);
  const fixtures: CityFixture[] = [];
  for (const lot of lots) buildIn('real', placed(lot), fixtures);
  const shops = fixtures.filter(fixture => fixture.hue !== undefined);
  assert.ok(shops.length >= 6, `${shops.length} shop fixtures carry a hue`);
  assert.ok(shops.some(fixture => fixture.hue! > 0), 'some trades tint their light');
  for (const fixture of shops) assert.ok(Number.isInteger(fixture.hue) && fixture.hue! >= 0 && fixture.hue! < POOL_HUES.length);
  const base = new THREE.Color(1, .8, .55), out = new THREE.Color();
  const luminance = (c: THREE.Color) => .2126 * c.r + .7152 * c.g + .0722 * c.b;
  for (let hue = 0; hue < POOL_HUES.length; hue++) {
    tradeLightColour(hue, base, out);
    assert.ok(Math.abs(luminance(out) - luminance(base)) < 1e-6, `hue ${hue} keeps the luminance`);
  }
  assert.deepEqual(tradeLightColour(undefined, base, out).toArray(), tradeLightColour(0, base, new THREE.Color()).toArray());
  assert.ok(tradeLightColour(4, base, out).r / out.g !== base.r / base.g, 'a trade\'s hue tints it');
});

test('the real picture marks a flush pane (a back row\'s window, a flank\'s grid) to draw its reveals, and an inn\'s panes for paper screens; the other pictures as before', () => {
  const base = layout(true).lots.find(lot => lot.row === 1 && !lot.style)!;
  const back = placed(base, { row: 3, typology: 'office', storeys: 6 }), inn = placed(base, { typology: 'ryokan', storeys: 3 });
  const realBack = kinds(buildIn('real', back)), pixelBack = kinds(buildIn('pixel', back));
  assert.ok(realBack.filter(k => k >= REAL_FLUSH_PANE && k < REAL_SHOJI_PANE).length > 40, 'a back row\'s panes flush, marked');
  assert.ok(pixelBack.every(k => k < REAL_FLUSH_PANE), 'the pixel picture\'s kinds as before');
  assert.deepEqual(realBack.map(k => k % REAL_FLUSH_PANE), pixelBack, 'the same panes, the same kinds under the mark');
  const realInn = kinds(buildIn('real', inn)), pixelInn = kinds(buildIn('pixel', inn));
  const screens = realInn.filter(k => k >= REAL_SHOJI_PANE).length;
  assert.ok(screens >= realInn.length * .8 && screens >= 8 * 4, `${screens / 4} of an inn's ${realInn.length / 4} panes behind paper screens`);
  assert.ok(pixelInn.every(k => k < REAL_FLUSH_PANE));
  configureReal('city', { reveals: 0, shoji: 0 });
  try {
    assert.deepEqual(kinds(buildIn('real', back)), pixelBack, 'reveals 0: no marks');
    assert.ok(kinds(buildIn('real', inn)).every(k => k < REAL_FLUSH_PANE), 'shoji 0: no marks');
  } finally { configureReal('city', { reveals: 1, shoji: 1 }); }
});

test('the real picture hangs the period\'s wall kit on more of the city (air conditioners on the second row too); the pixel picture as before', () => {
  const base = layout(true).lots.find(lot => lot.row === 1 && !lot.style)!;
  const count = (picture: Picture, lot: PeriodLot) => buildIn(picture, lot).get('metal')?.getAttribute('position').count ?? 0;
  let more = 0;
  for (const typology of ['office', 'zakkyo', 'mansion'] as const) for (const row of [1, 2] as const) {
    const lot = placed(base, { typology, row, storeys: 5 });
    const pixel = count('pixel', lot), real = count('real', lot);
    configureReal('city', { wallKit: 0 });
    try { assert.equal(count('pixel', lot), pixel, 'the pixel picture never reads wallKit'); more += real > count('real', lot) ? 1 : 0; }
    finally { configureReal('city', { wallKit: 1 }); }
  }
  assert.ok(more >= 3, `${more} of 6 fronts carry more units`);
});

test('the real glass by day: the room lit through its window, the openings\' depth, the sky in the glass, warm floors, paper screens, the furniture\'s pixel floor', () => {
  const defaults = realOptionDefaults().city!;
  assert.equal(defaults.dayRooms, 1); assert.equal(defaults.reveals, 1); assert.equal(defaults.warmFloors, 1); assert.equal(defaults.shoji, 1);
  assert.equal(defaults.furnishPx, 12);
  const glass = physical();
  realGlassShader(glass, glassUniforms(), { texture: null, ready: { value: 0 } });
  const fs = glass.fragmentShader;
  for (const piece of [
    'reflectedLight.indirectDiffuse += rcDayLamp * (irradiance + iblIrradiance) * RECIPROCAL_PI;',
    'reflectedLight.directDiffuse *= rcSunIn;', 'reflectedLight.indirectSpecular *= mix(.3, 1., rcSkyIn);',
    'float rcFlush = step(', 'float rcShoji = step(', 'bool rcWarm = rcOpt11.y > 0. && rcLate > .5',
    'rcGlossOut = mix(mix(rcOpt2.x, rcOpt9.y > 0. ? rcOpt10.x : rcOpt2.x, 1. - clamp(cityNight, 0., 1.)), .15, sash);',
    'vec3 dayAlb = rcOpt9.y > 0. ?',
  ]) assert.ok(fs.includes(piece), piece);
  assert.ok(RC_ROOM_GLSL.includes('if (min(dims.x, dims.y) > rcOpt11.z * mpp) rcFurnish('), 'no furniture under the pixel floor');
  assert.ok(RC_ROOM_GLSL.includes('float evening = rcOpt9.y > 0. ? clamp(cityNight, 0., 1.) : 1.;'), 'the offices go home toward night, not by day');
  assert.deepEqual(vec4(glass, 'rcOpt9').slice(0, 3), [defaults.windowGlow, 1, defaults.dayShops]);
  assert.deepEqual(vec4(glass, 'rcOpt10').slice(0, 3), [defaults.dayGlassGloss, 1, defaults.revealDepth]);
  assert.deepEqual(vec4(glass, 'rcOpt11'), [defaults.wallFoot, 1, 12, 1]);
  configureReal('city', { dayRooms: 0, warmFloors: 0, furnishPx: 0, shoji: 0 });
  try {
    assert.equal(vec4(glass, 'rcOpt9')[1], 0, 'dayRooms 0: round 26\'s day rooms');
    assert.deepEqual(vec4(glass, 'rcOpt11').slice(1), [0, 0, 0]);
  } finally { configureReal('city', { dayRooms: 1, warmFloors: 1, furnishPx: 12, shoji: 1 }); }
});

test('an open shop\'s lamps light its goods by day against the sky\'s light on its front; the wall\'s foot takes its contact shade', () => {
  const shop = physical();
  realShopShader(shop, glassUniforms(), null, { value: 0 });
  assert.ok(shop.fragmentShader.includes('rsDayLamp * (irradiance + iblIrradiance) * RECIPROCAL_PI'), 'in proportion to the sky\'s light');
  const wall = physical();
  realWallShader(wall, glassUniforms(), null);
  assert.ok(wall.fragmentShader.includes('diffuseColor.rgb *= 1. - .32 * rcOpt11.x *'), 'the foot\'s shade, by wallFoot');
});

test('by day the far towers\' lit floors fade into their glass (skylineDay); at night as before', () => {
  const night = new THREE.Color(), day = new THREE.Color(), walls = new THREE.Color();
  night.setScalar(1); realSkyline(walls.setScalar(.5), night, 0);
  day.setScalar(1); realSkyline(walls.setScalar(.5), day, 1);
  assert.ok(Math.abs(night.r - realCity.skylineLights) < 1e-9, 'night: the towers\' lights as before');
  assert.ok(Math.abs(day.r - realCity.skylineLights * realCity.skylineDay) < 1e-9, 'day: a share of them');
  assert.ok(realCity.skylineDay < .5);
});

// Round 27 (CITY, third pass): a 1986 street by day (its palette, its kit) and the dusk towns' glow; the shop pools on
// wet flags.

const attribute = (geometries: Map<CityMaterialKey, THREE.BufferGeometry>, key: CityMaterialKey, name: string) =>
  Array.from((geometries.get(key)?.getAttribute(name)?.array ?? []) as ArrayLike<number>);
const streetLots = (typology: PeriodLot['typology'], count: number, change: Partial<PeriodLot> = {}) => {
  const base = layout(true).lots.find(lot => lot.row === 1 && !lot.style)!;
  return Array.from({ length: count }, (_, i) => placed(base, { typology, storeys: 5, seed: 9001 + i * 7919, id: `${typology}-${i}`, ...change }));
};

test('the real picture paints a 1986 street block by block (stucco, tile, concrete, its grey-white), the same buildings; the pixel picture never', () => {
  assert.equal(realOptionDefaults().city!.palette, 1);
  let painted = 0, patterned = 0;
  const lots = [...streetLots('mansion', 12), ...streetLots('office', 12), ...streetLots('zakkyo', 6)];
  for (const lot of lots) {
    const real = buildIn('real', lot);
    configureReal('city', { palette: 0 });
    let plain: Map<CityMaterialKey, THREE.BufferGeometry>, pixel: number[], pixelAfter: number[];
    try { plain = buildIn('real', lot); pixel = attribute(buildIn('pixel', lot), 'wall', 'color'); } finally { configureReal('city', { palette: 1 }); }
    pixelAfter = attribute(buildIn('pixel', lot), 'wall', 'color');
    assert.deepEqual(pixelAfter, pixel, 'the pixel picture never reads the palette');
    assert.deepEqual(attribute(real, 'wall', 'position'), attribute(plain, 'wall', 'position'), 'the same faces');
    for (const key of ['glass', 'sign', 'shop', 'metal'] as const) assert.deepEqual(attribute(real, key, 'color'), attribute(plain, key, 'color'), `${key} as built`);
    const colours = attribute(real, 'wall', 'color'), before = attribute(plain, 'wall', 'color');
    const patterns = attribute(real, 'wall', 'cityPattern'), patternsBefore = attribute(plain, 'wall', 'cityPattern');
    if (colours.some((v, i) => Math.abs(v - before[i]!) > .02)) painted++;
    if (patterns.some((v, i) => v !== patternsBefore[i])) patterned++;
    // (A block already clad in a coloured finish keeps it under its paint.)
    if (paintIn(lot) === null) assert.ok(colours.every((v, i) => v === before[i]) && patterns.every((v, i) => v === patternsBefore[i]), 'unpainted: as built');
  }
  assert.ok(painted >= lots.length * .6, `${painted} of ${lots.length} blocks painted`);
  assert.ok(patterned >= lots.length * .2, `${patterned} of ${lots.length} blocks take a new finish`);
  assert.equal(paintIn(streetLots('machiya', 1)[0]!), null, 'a town house keeps its timber and plaster');
  assert.equal(realPaint(lots[0]!), null, 'none outside the real picture');
});
function paintIn(lot: PeriodLot) {
  setPicture('real');
  try { return realPaint(lot); } finally { setPicture('pixel'); }
}

test('the real picture hangs the street\'s kit: fire stairs, roof kit, futons and wash, stacked signs, a town house\'s signs; the walls as built', () => {
  assert.equal(realOptionDefaults().city!.streetKit, 1);
  const count = (picture: Picture, lot: PeriodLot, key: CityMaterialKey) => buildIn(picture, lot).get(key)?.getAttribute('position').count ?? 0;
  const cloth = (picture: Picture, lot: PeriodLot) => attribute(buildIn(picture, lot), 'wall', 'cityPattern').filter(v => v === REAL_CLOTH_PATTERN).length;
  const inns = streetLots('ryokan', 4);
  assert.ok(inns.every(lot => cloth('real', lot) >= 4), "an inn's noren is cloth");
  assert.ok(inns.every(lot => cloth('pixel', lot) === 0), 'not in the pixel picture');
  for (const [typology, key, least] of [['mansion', 'metal', 6], ['office', 'sign', 3], ['machiya', 'sign', 3]] as const) {
    let more = 0;
    for (const lot of streetLots(typology, 12)) {
      const pixel = count('pixel', lot, key), real = count('real', lot, key), walls = attribute(buildIn('real', lot), 'wall', 'position');
      configureReal('city', { streetKit: 0 });
      try {
        assert.equal(count('pixel', lot, key), pixel, 'the pixel picture never reads it');
        more += real > count('real', lot, key) ? 1 : 0;
        assert.deepEqual(attribute(buildIn('real', lot), 'wall', 'position'), walls, 'the walls as built');
      } finally { configureReal('city', { streetKit: 1 }); }
    }
    assert.ok(more >= least, `${more} of 12 ${typology} lots carry more ${key}`);
  }
});

test('on wet flags a shop\'s pool gives way to their mirror of the shop (ROAD\'s wetness), a faint remainder in its colour; dry pools and other pictures as before', () => {
  assert.equal(realOptionDefaults().city!.poolWet, .85);
  const material = shopPoolMaterial({ value: 1 }, true);
  assert.ok(material.fragmentShader.includes('* (1. - cityPoolWet)'));
  const wet = material.uniforms.cityPoolWet as { value: number }, was = realGroundUniforms.soraRealWet.value;
  try {
    realGroundUniforms.soraRealWet.value = 1;
    assert.equal(wet.value, 0, 'the pixel picture keeps its pools');
    setPicture('real');
    assert.ok(Math.abs(wet.value - REAL_POOL_WET.value) < 1e-9, 'soaked: the pool down to its remainder');
    realGroundUniforms.soraRealWet.value = 0;
    assert.equal(wet.value, 0, 'dry: as before');
  } finally { setPicture('pixel'); realGroundUniforms.soraRealWet.value = was; }
});

test('the dusk towns glow: timber washed warm by the eaves\' lamps, every shop open, sunlit curtains by day (live switches)', () => {
  const defaults = realOptionDefaults().city!;
  const wall = physical();
  realWallShader(wall, glassUniforms(), null);
  assert.ok(wall.fragmentShader.includes('totalEmissiveRadiance += sqrt(diffuseColor.rgb * .1) * vec3(1., .58, .3) * (rcOpt12.x * rcWood * rcBand * cityGroundLights'));
  assert.ok(wall.fragmentShader.includes('if (rcPhoto < .5) totalEmissiveRadiance += sqrt(') && 'rcPhoto' in wall.uniforms, 'only the photographed courses take the weathered wash');
  assert.ok(wall.fragmentShader.includes('bool rcCloth = vRcPattern - rcPat < -.12;') && wall.fragmentShader.includes('if (rcCloth && rcOpt12.x > 0.) {'), 'a noren glows');
  const shop = physical();
  realShopShader(shop, glassUniforms(), null, { value: 0 });
  assert.ok(shop.fragmentShader.includes('vColor.r - 2. * rsWall < max(cityWindows.w, rcOpt12.y)'), 'at least shopsOpen of the shops lit');
  assert.ok(shop.fragmentShader.includes('mix(1., max(rcOpt12.w, 0.), rsLattice * clamp(cityNight, 0., 1.))'), 'a lattice front glows toward night');
  const glass = physical();
  realGlassShader(glass, glassUniforms(), { texture: null, ready: { value: 0 } });
  assert.ok(glass.fragmentShader.includes('alb * (rcOpt12.z > 0. ? rcOpt12.z : .55) * rcOpt9.y'));
  assert.ok(glass.fragmentShader.includes('float sheer = (rcOpt12.z > 0. ? .66 : .36)'), 'a denser lace by day');
  assert.deepEqual(vec4(glass, 'rcOpt12'), [defaults.eaveWash, defaults.shopsOpen, defaults.dayCurtains, defaults.latticeGlow]);
  configureReal('city', { eaveWash: 0 });
  try { assert.equal(vec4(wall, 'rcOpt12')[0], 0); } finally { configureReal('city', { eaveWash: defaults.eaveWash }); }
});

// Round 27 (CITY, fourth pass): the review's three findings, then the street's 1986 signs and clutter, and a frontage
// for Tokyo's dawn.

test('the pixel and clean pictures\' shop pools are the material as it stood before round 27 (its program byte for byte); the real one has its own', () => {
  const sha = (text: string) => createHash('sha256').update(text).digest('hex');
  const night = { value: 0 }, old = shopPoolMaterial(night), real = shopPoolMaterial(night, true);
  // The hashes of c69e000's program text (period-city/shop-light.ts, shopPoolMaterial's two template literals).
  assert.equal(sha(old.vertexShader), 'd843e54302c6557bc2458f76e1daa2fae9f945e1bcb3d357146dd500142cd73f');
  assert.equal(sha(old.fragmentShader), 'ad168e7b8187a54acb815b4bbf08a320e1880960000dedb9b20d82b57553ff6a');
  assert.deepEqual(Object.keys(old.uniforms), ['cityNight', 'cityShopPool', 'cityPoolColour']);
  assert.equal(old.customProgramCacheKey, THREE.Material.prototype.customProgramCacheKey, 'three\'s own cache key');
  assert.ok(real.fragmentShader.includes('poolHue(hue)') && 'cityPoolWet' in real.uniforms);
  assert.equal(real.customProgramCacheKey(), 'period-city-shop-pools-real');
  assert.equal(real.vertexShader, old.vertexShader);
  // A pool with no trade's colour (every pool of the other pictures) keeps its level in red, whatever the level.
  const b = new CityMeshBuilder(0, 0); b.frame(0, 0, 0, 0);
  shopPool(b, -2, 2, 3.4, -.02, 2.4);
  const colour = b.finish().get('pool')!.getAttribute('color');
  assert.ok(Array.from({ length: colour.count }, (_, i) => colour.getX(i)).every(r => Math.abs(r - 2.4) < 1e-6));
});

test('the real picture measures each lot\'s flanks against its neighbours, and a fire stair stands only where the next lot is 1.45 m off', () => {
  const real = layout(true), pixel = layout(false);
  assert.ok(pixel.lots.every(lot => lot.realFlankGap === undefined), 'the other pictures\' lots as before');
  assert.ok(real.lots.every(lot => lot.realFlankGap && lot.realFlankGap.every(g => [0, .2, .5, 1.45].includes(g))));
  // Along the straight road a lot's flank gap never exceeds the room to the next lot of its row (a lot stands 0.3 m from
  // its neighbour at the closest; on the left side local +X runs down the road, on the right up it).
  let hemmed = 0;
  for (const side of [-1, 1] as const) for (const row of [1, 2] as const) {
    const lots = real.lots.filter(lot => lot.side === side && lot.row === row).sort((a, b) => a.p - b.p);
    for (let i = 0; i + 1 < lots.length; i++) {
      const a = lots[i]!, b = lots[i + 1]!, room = (b.p - b.width / 2) - (a.p + a.width / 2);
      const up = a.realFlankGap![side < 0 ? 1 : 0], down = b.realFlankGap![side < 0 ? 0 : 1];
      assert.ok(up <= room + 1e-6 && down <= room + 1e-6, `${a.id} | ${b.id}: ${room.toFixed(2)} m apart, gaps ${up} and ${down}`);
      if (room < 1.45) hemmed++;
    }
  }
  assert.ok(hemmed >= 10, `${hemmed} neighbours closer than a stair`);
  const extent = (geometries: Map<CityMaterialKey, THREE.BufferGeometry>) => {
    const xs = attribute(geometries, 'metal', 'position').filter((_, i) => i % 3 === 0);
    return [Math.min(...xs), Math.max(...xs)];
  };
  // (The kit's own metal tells a stair; the whole build's, with round 26's floodlit flank boards, that nothing passes a
  // neighbour standing closer than the pixel build's own flank kit.)
  const kitExtent = (lot: PeriodLot) => {
    const xs = kitBuild(lot).points.filter(([key]) => key === 'metal').map(([, x]) => x);
    return [Math.min(0, ...xs), Math.max(0, ...xs)];
  };
  let stairs = 0;
  for (const lot of streetLots('mansion', 16)) {
    const w = lot.width / 2, [pixelLow, pixelHigh] = extent(buildIn('pixel', lot));
    const [openLow, openHigh] = kitExtent({ ...lot, realFlankGap: [1.45, 1.45] });
    if (openLow > -w - 1 && openHigh < w + 1) continue;
    stairs++;
    // Hemmed in on both sides: no stair, nothing past the pixel build's own flank kit.
    const [shutLow, shutHigh] = extent(buildIn('real', { ...lot, realFlankGap: [0, 0] }));
    assert.ok(shutLow >= Math.min(pixelLow, -w - .05) - 1e-6 && shutHigh <= Math.max(pixelHigh, w + .05) + 1e-6, `${lot.id}: no stair through a neighbour`);
    // Room on one side only: there.
    const [leftLow, leftHigh] = kitExtent({ ...lot, realFlankGap: [1.45, .2] });
    assert.ok(leftLow < -w - 1 && leftHigh <= w + .2 + 1e-6, `${lot.id}: on its open -X flank (${leftLow.toFixed(2)} ${leftHigh.toFixed(2)} of ${w.toFixed(2)})`);
    const [rightLow, rightHigh] = kitExtent({ ...lot, realFlankGap: [0, 1.45] });
    assert.ok(rightHigh > w + 1 && rightLow >= -w - 1e-6, `${lot.id}: on its open +X flank (${rightLow.toFixed(2)} ${rightHigh.toFixed(2)} of ${w.toFixed(2)})`);
  }
  assert.ok(stairs >= 4, `${stairs} of 16 mansions carry a stair where there is room`);
});

/** One lot's real build with the kit's runs; and every vertex the kit wrote, as [x, y, z]. */
function kitBuild(lot: PeriodLot, signs: CityMeshBuilder['signs'] = null) {
  setPicture('real');
  try {
    const builder = new CityMeshBuilder(0, 0); builder.traceKit = true; builder.signs = signs;
    buildLot(builder, lot, []);
    const runs = [...builder.kitRuns], geometries = builder.finish(), points: [CityMaterialKey, number, number, number][] = [];
    for (const [key, from, to] of runs) {
      const position = geometries.get(key)!.getAttribute('position');
      for (let i = from; i < to; i++) points.push([key, position.getX(i), position.getY(i), position.getZ(i)]);
    }
    return { geometries, points };
  } finally { setPicture('pixel'); }
}
const lit = (geometries: Map<CityMaterialKey, THREE.BufferGeometry>) => (['sign', 'neon', 'lamp'] as const).reduce((sum, key) => sum + (geometries.get(key)?.getAttribute('position').count ?? 0), 0);

test('the real picture hangs a 1986 street\'s signs by district, densest at Kanda, restrained on the old towns\' own streets; none off or in the other pictures', () => {
  const defaults = realOptionDefaults().city!;
  assert.equal(defaults.signage, 1); assert.equal(defaults.clutter, 1);
  const added = (lots: readonly PeriodLot[], signs: CityMeshBuilder['signs'] = null) => {
    let sum = 0;
    for (const lot of lots) {
      const on = lit(kitBuild(lot, signs).geometries);
      configureReal('city', { signage: 0 });
      try { sum += on - lit(kitBuild(lot, signs).geometries); } finally { configureReal('city', { signage: 1 }); }
    }
    return sum;
  };
  const kanda = [...streetLots('zakkyo', 10), ...streetLots('shophouse', 10)];
  const town = kanda.map(lot => ({ ...lot, district: 'residential' as const }));
  const old = { vertical: [0, 1, 2], fascia: [0, 1], board: [0, 1] };
  const atKanda = added(kanda), inTown = added(town), inOldTown = added(kanda, old);
  assert.ok(atKanda > 0 && atKanda > inTown && atKanda > inOldTown, `lit faces added: Kanda ${atKanda}, a quiet street ${inTown}, an old town's ${inOldTown}`);
  // Every sign and every piece of clutter stands off the road: at least 0.4 m short of the kerb (clearance from the facade).
  for (const lot of kanda) for (const [key, x, , z] of kitBuild(lot).points) {
    assert.ok(z > -(lot.clearance - .4), `${lot.id} ${key} reaches ${(-z).toFixed(2)} m of ${lot.clearance.toFixed(2)}`);
    if (z < -.05) assert.ok(Math.abs(x) < lot.width / 2 + .3, `${lot.id} ${key} at ${x.toFixed(2)} stands in front of its own lot`);
  }
  // The pixel picture never reads it.
  for (const lot of kanda.slice(0, 6)) {
    const pixel = buildIn('pixel', lot), count = lit(pixel);
    configureReal('city', { signage: 0, clutter: 0 });
    try { assert.equal(lit(buildIn('pixel', lot)), count); } finally { configureReal('city', { signage: 1, clutter: 1 }); }
  }
  // The start's shop block: its rooftop neon ringed with chasing bulbs.
  const block = placed(layout(true).lots.find(lot => lot.style === 'glass-shops')!);
  const lamps = () => kitBuild(block).geometries.get('lamp')?.getAttribute('position').count ?? 0, withSigns = lamps();
  configureReal('city', { signage: 0 });
  try { assert.ok(withSigns > lamps() + 100, 'the bulbs'); } finally { configureReal('city', { signage: 1 }); }
});

test('the real picture clutters the shop fronts (bicycles, mopeds, cases, plants, a shutter half down) at the front row only, off the road', () => {
  let more = 0;
  const lots = [...streetLots('shophouse', 12), ...streetLots('zakkyo', 6)];
  for (const lot of lots) {
    const metal = (geometries: Map<CityMaterialKey, THREE.BufferGeometry>) => geometries.get('metal')?.getAttribute('position').count ?? 0;
    const on = metal(kitBuild(lot).geometries);
    configureReal('city', { clutter: 0 });
    try { if (on > metal(kitBuild(lot).geometries)) more++; } finally { configureReal('city', { clutter: 1 }); }
    const far = kitBuild({ ...lot, row: 3 }).points.filter(([, , y, z]) => z < -.2 && y < 1.2);
    assert.equal(far.length, 0, 'a back row\'s lot has no clutter on a pavement it does not have');
  }
  assert.ok(more >= lots.length * .6, `${more} of ${lots.length} fronts cluttered`);
});

test('Hayabusachō keeps both forecourts open in every picture and leaves the opposite frontage alone', () => {
  const poses = [1800, 2400].map(p => ({ p, x: 0, y: 0, z: p, heading: 0, width: 12 }));
  const landmarks = TOKYO_1986_LANDMARKS.filter(l => l.kind === 'national-theatre' || l.kind === 'supreme-court');
  assert.deepEqual(landmarks.map(l => [l.p, l.side, l.clearance]), [[2045, -1, 40], [2160, -1, 40]]);
  const make = (real: boolean, planned = true) => createPeriodCityLayout({ poses, length: 2400, circuit: false }, {
    districtAt: (p, side) => side === 1 ? 'kanda' : tokyoDistrictAt(3, p, side),
    groundHeightAt: () => 0, street: planned ? TOKYO_1986_STREET : undefined, landmarks, real,
  });
  const pixel = make(false), real = make(true);
  for (const layout of [pixel, real]) {
    assert.ok(layout.open.some(run => run.side === -1 && run.district === 'park' && run.start < 2045 && run.end > 2160));
    const outer = layout.lots.filter(l => l.side === -1);
    assert.ok(outer.some(l => l.p < 1990) && outer.some(l => l.p > 2215), 'buildings flank the gardens');
    assert.ok(outer.every(l => l.p + l.width / 2 <= 1990 || l.p - l.width / 2 >= 2215), 'no shops or offices spill onto the lawns');
  }
  assert.deepEqual(pixel.lots.map(key), make(false, false).lots.map(key), 'the real plan leaves the other pictures unchanged');
  const front = (l: typeof real) => l.lots.filter(lot => lot.side === 1 && lot.row === 1).map(key);
  assert.ok(front(real).length > 30);
  assert.deepEqual(front(real), front(pixel), 'the opposite street keeps its own shops');
});

test('at dusk the paper screens glow amber over the dusk frame\'s exposure, house by house (dark, lit, a figure), and more rooms are lit before the sky is dark', () => {
  const defaults = realOptionDefaults().city!;
  assert.equal(defaults.duskPaper, 1.2); assert.equal(defaults.duskRooms, 1.4);
  const glass = physical();
  realGlassShader(glass, glassUniforms(), { texture: null, ready: { value: 0 } });
  const fs = glass.fragmentShader;
  assert.ok(fs.includes('float rcMood = floor(vRcWindow.y / 32.), rcKindMood = vRcWindow.y - 32. * rcMood;'), 'the mood under the kind');
  assert.ok(fs.includes('glow *= mix(vec3(1.), (rcOpt14.y > 0. ? vec3(1.2, .7, .34) : vec3(1.1, .8, .5)) * rcOpt13.x / max(rcOpt13.z, 1.), rcDusk);'), 'over the exposure, deeper amber');
  assert.ok(fs.includes('float rcDusk = clamp(cityNight, 0., 1.) * (1. - clamp(rcSky.w, 0., 1.));'), 'only before LIGHT\'s night');
  assert.ok(fs.includes('* (kind > .5 ? rcOpt6.y : rcOpt6.x) * dusk ? 1. : 0.;'), 'the dusk share of lit rooms');
  assert.ok(fs.includes('rcGlossOut *= 1. - .7 * rcDusk;'), 'the glass over paper dull at dusk');
  assert.equal(vec4(glass, 'rcOpt13')[0], 1.2); assert.equal(vec4(glass, 'rcOpt13')[1], 1.4);
  configureReal('city', { duskPaper: 0, duskRooms: 1 });
  try { assert.deepEqual(vec4(glass, 'rcOpt13').slice(0, 2), [0, 1], 'live switches'); } finally { configureReal('city', { duskPaper: 1.2, duskRooms: 1.4 }); }
  // The moods ride on the screens' panes in the real build only, by each house's own hash; the pane kinds under them as before.
  const moods = new Set<number>();
  for (const lot of [...streetLots('ryokan', 12), ...streetLots('machiya', 24)]) {
    const real = kinds(buildIn('real', lot)), pixel = kinds(buildIn('pixel', lot));
    if (lot.typology === 'ryokan') assert.deepEqual(real.map(k => k % REAL_FLUSH_PANE), pixel, 'the same panes and kinds');
    const marks = new Set(real.filter(k => k >= REAL_SHOJI_PANE).map(k => Math.floor(k / REAL_HOUSE_MOOD)));
    assert.ok(marks.size <= 1, 'one mood a house');
    for (const mood of marks) moods.add(mood);
  }
  assert.deepEqual([...moods].sort(), [0, 1, 2], 'lit, dark and figured houses');
});

// Round 27 (CITY, fifth pass).

test('the real picture\'s phone booth is a booth: a frame, open glass, the phone on its shelf; its back pane and tube its only lamp faces, no lit side walls', () => {
  const booth = new THREE.Color('#cfe6da');
  const near = (a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, i: number, c: THREE.Color) => Math.abs(a.getX(i) - c.r) + Math.abs(a.getY(i) - c.g) + Math.abs(a.getZ(i) - c.b) < .02;
  const sideLit = (geometries: Map<CityMaterialKey, THREE.BufferGeometry>) => {
    const lamp = geometries.get('lamp');
    if (!lamp) return 0;
    const colour = lamp.getAttribute('color'), normal = lamp.getAttribute('normal');
    let count = 0;
    for (let i = 0; i < colour.count; i++) if (near(colour, i, booth) && Math.abs(normal.getX(i)) > .9) count++;
    return count;
  };
  let booths = 0;
  for (const lot of streetLots('shophouse', 160, { clearance: 4 })) {
    if (sideLit(buildIn('pixel', lot)) === 0) continue;
    booths++;
    const real = buildIn('real', lot);
    assert.equal(sideLit(real), 0, `${lot.id}: the booth's sides are glass, not lamps`);
    const colour = real.get('lamp')!.getAttribute('color');
    for (let i = 0; i < colour.count; i++) assert.ok(!near(colour, i, booth), `${lot.id}: no glowing booth panel`);
    const metal = real.get('metal')!.getAttribute('color'), phone = new THREE.Color('#3c7e4c');
    assert.ok(Array.from({ length: metal.count }, (_, i) => i).some(i => near(metal, i, phone)), `${lot.id}: the green phone`);
  }
  assert.ok(booths >= 3, `${booths} booths`);
});

test('the real picture\'s drink machines have a lid and their contact shadow; the photographed front stays their only lit face', () => {
  const block = placed(layout(true).lots.find(lot => lot.style === 'glass-shops')!);
  const metal = buildIn('real', block).get('metal')!, position = metal.getAttribute('position'), colour = metal.getAttribute('color');
  const shadow = new THREE.Color('#242220'), ys: number[] = [];
  for (let i = 0; i < position.count; i++)
    if (Math.abs(colour.getX(i) - shadow.r) + Math.abs(colour.getY(i) - shadow.g) + Math.abs(colour.getZ(i) - shadow.b) < .005) ys.push(position.getY(i));
  // (buildLot stands a lot 10 cm over its base.)
  assert.ok(ys.length >= 8 && ys.every(y => Math.abs(y - (block.base + block.rise + .1 + .008)) < 1e-5), `${ys.length} contact-shadow corners 8 mm over the pavement`);
});

test('the real picture keeps dark houses to dwellings: an inn is never dark, an eatery or a teahouse lit over its front, a townhouse may be', () => {
  const ryokan = streetLots('ryokan', 200), machiya = streetLots('machiya', 200);
  setPicture('real');
  try {
    assert.ok(ryokan.every(lot => realShojiMood(lot) !== 1), 'no dark inn');
    assert.ok(ryokan.some(lot => realShojiMood(lot) === 2), 'a figure on an inn\'s screen');
    assert.ok(machiya.filter(lot => realShojiMood(lot) === 1).length > 20, 'dark townhouses by the hash');
  } finally { setPicture('pixel'); }
  const built: number[] = [];
  for (const lot of machiya.slice(0, 120)) {
    setPicture('real');
    const hash = realShojiMood(lot);
    setPicture('pixel');
    if (hash !== 1) continue;
    const marks = new Set(kinds(buildIn('real', lot)).filter(k => k >= REAL_SHOJI_PANE).map(k => Math.floor(k / REAL_HOUSE_MOOD)));
    for (const mood of marks) { assert.ok(mood === 0 || mood === 1, 'never darker than its hash'); built.push(mood); }
  }
  assert.ok(built.includes(0) && built.includes(1), `eateries lit, dwellings dark: ${built.join('')}`);
});

test('at dusk nearly every paper screen and more of the homes\' rooms burn, amber and room by room; at full night as before', () => {
  const defaults = realOptionDefaults().city!;
  assert.equal(defaults.duskInns, .94); assert.equal(defaults.duskGlow, 1.5); assert.equal(defaults.neonDay, 1);
  const glass = physical();
  realGlassShader(glass, glassUniforms(), { texture: null, ready: { value: 0 } });
  const fs = glass.fragmentShader;
  assert.ok(fs.includes('float rcInnShare = mix(.8, rcOpt14.x > 0. ? rcOpt14.x : .8, rcDusk);'), 'the inns\' dusk share');
  assert.ok(fs.indexOf('float rcDusk = ') < fs.indexOf('float rcInnShare'), 'dusk weighed before it is used');
  assert.ok(fs.includes('light *= mix(vec3(1.), vec3(1.1, .8, .52) * rcOpt14.y, rcDusk * step(cityWindows.z * .5, tv));'), 'warmer, brighter homes at dusk, a television blue');
  assert.ok(fs.includes('.55 + .8 * fract(rcSeed * 1371.3 + .41), rcOpt14.y > 0. ? rcDusk : 0.)'), 'screens room by room at dusk');
  assert.deepEqual(vec4(glass, 'rcOpt14').slice(0, 3), [.94, 1.5, 1]);
  configureReal('city', { duskInns: 0, duskGlow: 0, neonDay: 0 });
  try { assert.deepEqual(vec4(glass, 'rcOpt14').slice(0, 3), [0, 0, 0], 'live switches'); } finally { configureReal('city', { duskInns: .94, duskGlow: 1.5, neonDay: 1 }); }
});

test('neon is off by day in the real picture, grey glass on its box, and comes on with LIGHT\'s street lamps; lanterns at the night\'s level once lit', () => {
  assert.equal(realNeonOn(0), 0); assert.equal(realNeonOn(96), 0); assert.equal(realNeonOn(200), .5); assert.equal(realNeonOn(300), 1); assert.equal(realNeonOn(420), 1);
  const neon = physical();
  neon.fragmentShader = neon.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{ totalEmissiveRadiance *= flicker * mix(1., dropout, .75) * lit; }');
  realNeonShader(neon);
  const fs = neon.fragmentShader;
  assert.ok(fs.includes('totalEmissiveRadiance *= rcOpt14.w;'), 'on with the lamps');
  assert.ok(fs.includes('diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.05, .05, .055), rcGlass, rcTube), 1. - rcOpt14.w);'), 'grey glass on a dark box by day');
  assert.ok(fs.includes('totalEmissiveRadiance *= 1. + .45 * rcOpt14.w * (1. - clamp(rcSky.w, 0., 1.));'), 'lanterns at the night\'s level at dusk');
  const lens = realLight.lamps.lens;
  try {
    realLight.lamps.lens = 0; assert.equal(vec4(neon, 'rcOpt14')[3], 0, 'by day');
    realLight.lamps.lens = 420; assert.equal(vec4(neon, 'rcOpt14')[3], 1, 'at night');
  } finally { realLight.lamps.lens = lens; }
});

test('the start\'s glass blocks hang a sleeve on every pier from 3.5 m to 9 m and a lit fascia over each boutique bay; steady neon; all short of the kerb', () => {
  for (const style of ['glass-boutique', 'glass-shops'] as const) {
    const block = placed(layout(true).lots.find(lot => lot.style === style)!), w = block.width, bays = Math.max(3, Math.round(w / 4.8));
    const { geometries, points } = kitBuild(block);
    const piers = Array.from({ length: bays + 1 }, (_, i) => i === 0 ? -w / 2 + .45 : i === bays ? w / 2 - .45 : -w / 2 + w * i / bays);
    const hung = piers.filter(px => points.some(([key, x, y, z]) => (key === 'sign' || key === 'neon') && Math.abs(x - px) < .3 && y >= 3.4 && y <= 4.3 && z < -.3));
    assert.ok(hung.length >= bays - 1, `${style}: sleeves on ${hung.length} of ${bays + 1} piers`);
    for (const [key, , y, z] of points) {
      assert.ok(z > -(block.clearance - .4), `${style} ${key} reaches ${(-z).toFixed(2)} m`);
      if ((key === 'sign' || key === 'neon') && z < -.3 && y < 9.5) assert.ok(y <= 9.1, `${style}: the sleeves end by 9 m (${y.toFixed(2)})`);
    }
    // Every sleeve's tube burns steady (mode 0 in the neon colour's green; 4 a lit box); the roof's neon as it was.
    const neon = geometries.get('neon'), colour = neon?.getAttribute('color'), at = neon?.getAttribute('position');
    if (colour && at) for (let i = 0; i < colour.count; i++) if (at.getY(i) < 10) assert.ok(colour.getY(i) === 0 || colour.getY(i) === 4, `${style}: steady (${colour.getY(i)})`);
    if (style === 'glass-boutique') {
      const fascias = new Set(points.filter(([key, , y, z]) => key === 'sign' && Math.abs(z + .07) < 1e-6 && y > 4.3 && y < 5.4).map(([, x]) => Math.round(x)));
      assert.ok(fascias.size >= bays, `${fascias.size} lit fascia boards over ${bays} bays`);
    }
  }
});

test('a planned street hangs its own signs in the real picture only: the target\'s pink hotel sign and a rooftop board ringed with chasing bulbs', () => {
  const blocks = plan.realBlocks!;
  const zakkyo = layout(true).lots.find(lot => lot.row === 1 && lot.side === 1 && !lot.style && lot.typology === 'zakkyo' && lot.p > 500)!;
  assert.ok(zakkyo, 'a zakkyo on the frontage');
  const signed: PeriodStreetPlan = { ...plan, realSigns: [{ at: (blocks[1]!.from + blocks[1]!.to) / 2, side: -1, sign: 'hotel' }, { at: zakkyo.p, side: 1, sign: 'roof-board' }] };
  const real = layout(true, signed), pixel = layout(false, signed);
  assert.ok(pixel.lots.every(lot => !lot.realSign), 'the other pictures never read it');
  assert.deepEqual(real.lots.map(key), layout(true).lots.map(key), 'every lot stands as before');
  const hotel = real.lots.find(lot => lot.realSign === 'hotel')!, board = real.lots.find(lot => lot.realSign === 'roof-board')!;
  assert.equal(hotel.style, 'glass-shops'); assert.equal(board.id, zakkyo.id);
  const pink = (lot: PeriodLot) => {
    const colour = kitBuild(placed(lot)).geometries.get('sign')!.getAttribute('color');
    return Array.from({ length: colour.count }, (_, i) => i).filter(i => colour.getX(i) === REAL_PINK_SIGN[0] && Math.abs(colour.getY(i) - REAL_PINK_SIGN[1]) < 1e-6 && colour.getZ(i) === REAL_PINK_SIGN[2]).length;
  };
  assert.equal(pink(hotel), 8, 'two printed faces of the magenta lightbox');
  assert.equal(pink(layout(true).lots.find(lot => lot.style === 'glass-shops')!), 0, 'none without the plan');
  const lamps = (lot: PeriodLot) => kitBuild(placed(lot)).geometries.get('lamp')?.getAttribute('position').count ?? 0;
  assert.ok(lamps(board) > lamps(zakkyo) + 40 * 20, 'the board\'s bulbs');
  const over = kitBuild(placed(board)).points.filter(([key, , y]) => key === 'sign' && y > 4 + 3.35 * (Math.max(3, board.storeys) - 1));
  assert.ok(over.length >= 4, 'the board over the roof');
  // Tokyo's plan: the hotel sign on the start's right-hand block, the board down the straight on the left.
  const tokyo = TOKYO_1986_STREET.realSigns ?? [], right = TOKYO_1986_STREET.realBlocks!.find(block => block.side === -1)!;
  const at = tokyo.find(item => item.sign === 'hotel')!, roofBoard = tokyo.find(item => item.sign === 'roof-board')!;
  assert.ok(at.side === -1 && at.at > right.from && at.at < right.to, 'on the glass-shops block');
  assert.ok(roofBoard.side === 1 && roofBoard.at > 6700 && roofBoard.at < 6800, 'in view down the straight');
});

test('a magenta lightbox recolours its print (the hotel sign); every other sign as before', () => {
  const shader = physical();
  realSignShader(shader, glassUniforms());
  const fs = shader.fragmentShader;
  assert.ok(fs.includes(`bool pink = vColor.b > .99 && vColor.r < .01 && abs(vColor.g - ${REAL_PINK_SIGN[1]}) < .02;`));
  assert.ok(fs.includes('vec3 acrylic = mix(vec3(.82, .05, .36), vec3(1., .86, .94), ink);'));
});

test('end windows have frames in narrow alleys and projecting fittings only where they clear the neighbour', () => {
  let frames = 0, hoods = 0, condensers = 0;
  for (const lot of streetLots('mansion', 10, { depth: 12 })) {
    const fittings = (gap: number) => {
      const points = kitBuild({ ...lot, realFlankGap: [gap, gap] }).points;
      return points.filter(([key, , y, z]) => key === 'metal' && y > 3 && y < 15 && z > 1)
        .map(([, x]) => lot.side * x - lot.width / 2).filter(depth => depth > .04);
    };
    assert.equal(fittings(0).length, 0);
    const narrow = fittings(.2), open = fittings(.5);
    assert.ok(narrow.every(d => d < .2) && open.every(d => d < .5));
    frames += narrow.filter(d => Math.abs(d - .055) < 1e-4).length;
    hoods += open.filter(d => Math.abs(d - .28) < 1e-4).length;
    condensers += open.filter(d => Math.abs(d - .33) < 1e-4).length;
  }
  assert.ok(frames && hoods && condensers, `frames ${frames}, hoods ${hoods}, condensers ${condensers}`);
});
