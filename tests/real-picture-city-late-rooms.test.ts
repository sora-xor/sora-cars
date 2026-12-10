import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { setPicture } from '../src/game/three/graphics';
import { buildLot } from '../src/game/three/period-city/buildings';
import { CityMeshBuilder, REAL_FLUSH_PANE, WINDOW_KIND, type CityMaterialKey } from '../src/game/three/period-city/geometry';
import { ARCADE_1986_STREET, TOKYO_1986_STREET, type PeriodDistrict, type PeriodLot, type PeriodTypology } from '../src/game/three/period-city/layout';
import { PeriodSkyline } from '../src/game/three/period-city/skyline';
import { streetScene } from '../src/game/three/period-city/street-scenes';
import { LATE_FLOOR, lateRoomDecode, lateRoomRank, lateRoomSeed, lateShare } from '../src/game/three/period-city/window-suites';
import { LATE_ROOMS_NIGHT, realCity, realGlassShader, realWallShader, type CityUniformSet, type RealShader } from '../src/game/three/real/city';
import { realLightFrame } from '../src/game/three/real/light-moods';
import { configureReal, realOptionDefaults } from '../src/game/three/real/options';

// Round 26 (CITY, the coordinator's lit rooms): Tokyo works late. Its blocks light their upper rooms by whole floors and
// long runs (window-suites.ts LATE_FLOOR), in the real picture only, decided from the lot's hashes and carried in the
// window's seed; every other course and picture builds its windows as before.

function lot(typology: PeriodTypology, district: PeriodDistrict, seed: number, width: number, storeys: number): PeriodLot {
  return { id: `${typology}-${seed}`, seed, typology, district, row: 1, side: seed % 2 ? 1 : -1, p: 0, x: 0, z: 0, yaw: 0, clearance: 3.5, width, depth: 11, storeys,
    base: 0, rise: 0, footprint: { x: 0, z: 5.5, yaw: 0, halfX: width / 2, halfZ: 5.5 } };
}
const STREET: [PeriodTypology, PeriodDistrict, number, number][] = [
  ['zakkyo', 'kanda', 9.5, 6], ['office', 'office', 16, 8], ['mansion', 'kanda', 11, 5], ['zakkyo', 'kanda', 8, 4],
];
const lots = STREET.flatMap(([typology, district, width, storeys], i) =>
  Array.from({ length: 10 }, (_, k) => lot(typology, district, 9100 + i * 137 + k * 31, width, storeys)));
function build(late: readonly [number, number] | null): Map<CityMaterialKey, THREE.BufferGeometry> {
  setPicture('real');
  try {
    const builder = new CityMeshBuilder(0, 0);
    builder.lateRooms = late;
    for (const item of lots) buildLot(builder, item, []);
    return builder.finish();
  } finally { setPicture('pixel'); }
}

test('a late block\'s rank lights about its share, floor by floor, and the seed keeps the room\'s own seed', () => {
  for (const share of [.45, .65, .85]) {
    let lit = 0, rooms = 0, mixed = 0, floors = 0;
    for (let seed = 1; seed < 1500; seed++) for (let floor = 1; floor < 7; floor++) {
      let on = 0;
      for (let column = 0; column < 6; column++) { rooms++; if (lateRoomRank(seed * 7919, 0, floor, column, 6) < share) { lit++; on++; } }
      floors++; if (on > 1 && on < 5) mixed++;
    }
    assert.ok(Math.abs(lit / rooms - share) < .03, `share ${share}: ${(lit / rooms).toFixed(3)} of the rooms lit`);
    // Coherent: most floors lit or dark whole (but for a break), a minority along a run.
    assert.ok(mixed / floors < .35, `share ${share}: ${(mixed / floors * 100).toFixed(0)}% of floors part-lit`);
  }
  let total = 0;
  for (let seed = 1; seed < 2000; seed++) { const s = lateShare([.6, 1], seed); assert.ok(s >= .6 && s < 1); total += s; }
  assert.ok(Math.abs(total / 1999 - .8) < .02, 'blocks\' shares spread over the range');
  for (const [seed, rank, share] of [[.3141, .2, .7], [.999, 1.9, .6], [0, 0, 1], [.5, 3, .6]] as const) {
    const decoded = lateRoomDecode(lateRoomSeed(seed, rank, share));
    assert.ok(Math.abs(decoded.seed - Math.min(.999, seed)) < 2e-5, `seed ${seed} -> ${decoded.seed}`);
    assert.ok(Math.abs(decoded.rank! - Math.min(LATE_FLOOR.most, rank / share)) <= .5 / LATE_FLOOR.steps + 1e-9, `rank ${rank}/${share} -> ${decoded.rank}`);
    assert.ok(lateRoomSeed(seed, rank, share) < 0, 'a late seed is negative');
  }
  assert.deepEqual(lateRoomDecode(.42), { seed: .42 }, 'a plain seed passes');
});

test('only Tokyo works late; its rooms carry the rank, the ground floor, shops and every pane\'s place are as before', () => {
  assert.deepEqual(TOKYO_1986_STREET.lateRooms, [.6, 1]);
  for (const id of ['kyoto-1986', 'nara-1986', 'aizu-wakamatsu-1986', 'irohazaka-1986', 'yokohama-delivery-1986'])
    assert.equal(streetScene(id)?.street?.lateRooms, undefined, `${id} keeps its own evening`);
  assert.equal(streetScene('tokyo-1986')?.street?.lateRooms, TOKYO_1986_STREET.lateRooms);
  for (const plan of ARCADE_1986_STREET) assert.equal(plan.lateRooms, undefined, 'the Arcade roads keep their own');

  const before = build(null), after = build(TOKYO_1986_STREET.lateRooms!);
  for (const key of ['glass', 'wall', 'sign', 'shop'] as const)
    assert.deepEqual(Array.from(after.get(key)?.getAttribute('position').array ?? []), Array.from(before.get(key)?.getAttribute('position').array ?? []), `${key} unchanged`);
  const was = before.get('glass')!.getAttribute('cityWindow'), now = after.get('glass')!.getAttribute('cityWindow');
  const position = after.get('glass')!.getAttribute('position');
  let late = 0, upper = 0;
  for (let i = 0; i < now.count; i++) {
    assert.equal(now.getY(i), was.getY(i), 'kinds unchanged');
    // (Round 27: a real pane's kind may carry its flush or paper-screen mark, multiples of REAL_FLUSH_PANE.)
    const kind = was.getY(i) % REAL_FLUSH_PANE, decoded = lateRoomDecode(now.getX(i));
    assert.ok(Math.abs(decoded.seed - Math.min(.999, was.getX(i))) < 2e-5, 'the room keeps its own seed');
    if (decoded.rank !== undefined) {
      late++;
      assert.ok(kind === WINDOW_KIND.home || kind === WINDOW_KIND.office, 'only homes and offices');
    } else if (kind > WINDOW_KIND.office) assert.equal(now.getX(i), was.getX(i), 'shops, lobbies and halls untouched');
    if ((kind === WINDOW_KIND.home || kind === WINDOW_KIND.office) && position.getY(i) > 4) upper++;
  }
  assert.ok(late > 0 && late >= upper * .9, `${late} late vertices of ${upper} upper ones`);
});

test('the real glass and wall decide a late room by its rank under lateRooms x LIGHT\'s share; 0 keeps today\'s rule', () => {
  assert.equal(realOptionDefaults().city!.lateRooms, 1);
  const night = realLightFrame({ daylight: 0, sunElevation: -.2, night: 'city', weather: 0, golden: 0, dawn: 0, lampsOn: 1 });
  assert.equal(night.windowsUpper, LATE_ROOMS_NIGHT, 'a city night\'s share is the late rooms\' reference');
  const uniforms = (): CityUniformSet => ({
    windows: { value: new THREE.Vector4() }, cityNight: { value: 1 }, windowLook: { value: new THREE.Vector3() }, upperGain: { value: 1 }, lobbyShare: { value: 1 },
    lampHeads: { value: [] }, lampWash: { value: 1 }, groundLights: { value: 1 }, wallGi: { value: new THREE.Vector4() }, windowLitGlsl: 'float cityWindowLit(float s, float k) { return 1.; }',
    shopLight: { value: new THREE.Vector4() }, shopRoom: { value: new THREE.Vector4() }, shopRoomFit: { value: new THREE.Vector3() }, shopRoomDay: { value: 1 }, signs: { value: 1 },
  });
  const physical = (): RealShader => ({ uniforms: {}, vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader });
  const glass = physical(), wall = physical();
  realGlassShader(glass, uniforms(), { texture: null, ready: { value: 0 } });
  realWallShader(wall, uniforms(), null);
  const decide = `floor((-seed - 1.) * .5) < rcOpt8.w * cityWindows.x * rcOpt4.x * ${(LATE_FLOOR.steps / LATE_ROOMS_NIGHT).toFixed(4)}`;
  for (const [name, shader] of [['glass', glass], ['wall', wall]] as const) assert.ok(shader.fragmentShader.includes(decide), `${name}: the late decision`);
  assert.ok(glass.fragmentShader.includes('float rcSeed = rcRoomSeed(vRcWindow.x)') && glass.fragmentShader.includes('rcRoomLit(vRcWindow.x, rcKind)'),
    'the glass looks by the room\'s own seed and decides by the carried one');
  assert.ok(wall.fragmentShader.includes('cityWindowSpill(rcRoomSeed(vRcSpill.w), kind) * (rcRoomLit(vRcSpill.w, kind)'), 'the spill as its window');
  assert.ok(glass.fragmentShader.includes('max(level, .75) * (.9 + .4 * fract(rcSeed * 1371.3 + .41))'), 'late rooms burn evenly');
  // The shader's decision, step by step, matches the rank the build carried.
  const shaderLit = (seed: number, scale: number, share: number) => Math.floor((-seed - 1) * .5) < scale * share * LATE_FLOOR.steps / LATE_ROOMS_NIGHT;
  for (const rank of [.1, .55, .79, .81, 1.2]) assert.equal(shaderLit(lateRoomSeed(.5, rank, .8), 1, .9), rank / .8 < 1 - .5 / LATE_FLOOR.steps, `rank ${rank}`);
  const opt = () => (glass.uniforms.rcOpt8 as { value: THREE.Vector4 }).value.w;
  assert.equal(opt(), 1);
  configureReal('city', { lateRooms: 0 });
  try { assert.equal(opt(), 0, 'off: today\'s lit hours'); } finally { configureReal('city', { lateRooms: 1 }); }
  assert.equal(realCity.lateRooms, 1);
});

test('the far towers light their late floors as a second set of lights, shown while lateRooms is on; today\'s are built as before', () => {
  const origin = { lat: 35.6938, lon: 139.7535 };
  const lamps = (skyline: PeriodSkyline) => {
    const out: THREE.Mesh[] = [];
    skyline.group.traverse(o => { if (o instanceof THREE.Mesh && o.material === (skyline as unknown as { lights: THREE.Material }).lights) out.push(o); });
    return out;
  };
  const plain = new PeriodSkyline(origin), late = new PeriodSkyline(origin, [], TOKYO_1986_STREET.lateRooms!);
  try {
    const a = lamps(plain), b = lamps(late);
    assert.equal(b.length, a.length * 2, 'each tower a second set');
    const bands = (meshes: THREE.Mesh[]) => meshes.reduce((n, m) => n + m.geometry.getAttribute('position').count, 0);
    const today = b.filter((_, i) => i % 2 === 0), lateSet = b.filter((_, i) => i % 2 === 1);
    assert.equal(bands(today), bands(a), 'today\'s lights as before');
    assert.ok(bands(lateSet) > bands(a) * 1.3, `late floors light more of the towers (${bands(lateSet)} vs ${bands(a)} corners)`);
    late.update(new THREE.Vector3(), 0);
    assert.ok(lateSet.every(m => m.visible) && today.every(m => !m.visible), 'lateRooms 1 shows the late set');
    configureReal('city', { lateRooms: 0 });
    try { late.update(new THREE.Vector3(), 0); assert.ok(lateSet.every(m => !m.visible) && today.every(m => m.visible), 'off: today\'s'); }
    finally { configureReal('city', { lateRooms: 1 }); }
  } finally { plain.dispose(); late.dispose(); }
});
