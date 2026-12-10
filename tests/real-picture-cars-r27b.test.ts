import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';

// Round 27 (CARS), second pass: the cars under the integrated light, and the parked cars.

test('by day a car under weak light is raised toward its floor; in good light and at night it is left', async () => {
  const { bodyFloorGain, CARS_DEFAULTS } = await import('../src/game/three/real/car-layer');
  const options = { bodyFloor: CARS_DEFAULTS.bodyFloor, bodyFloorMax: CARS_DEFAULTS.bodyFloorMax };
  // Aizu at dusk measured the white body at light level 0.2 (no key): the most the floor raises.
  assert.equal(bodyFloorGain(.2, 0, options), options.bodyFloorMax);
  assert.ok(bodyFloorGain(.77, 0, options) > 1.2 && bodyFloorGain(.77, 0, options) < 2);
  assert.equal(bodyFloorGain(1.6, 0, options), 1);
  assert.equal(bodyFloorGain(.2, 1, options), 1);
  assert.equal(bodyFloorGain(.2, 0, { bodyFloor: 0, bodyFloorMax: 3 }), 1);
});

test('a car is measured under points that ride on its own body box, two to a texel', async () => {
  const { LEVEL_POINTS } = await import('../src/game/three/real/car-layer');
  assert.equal(LEVEL_POINTS.length % 2, 0);
  assert.ok(LEVEL_POINTS.length >= 24);
  for (const [x, y, z] of LEVEL_POINTS) {
    // On a side of the box (x or z at an edge), at door height.
    assert.ok(x === 0 || x === 1 || z === 0 || z === 1, `${x} ${y} ${z}`);
    assert.ok(y > .3 && y < .7);
  }
});

test('by day a washed rear lens keeps its red; the reverse lamp and amber are left', async () => {
  const { lensHeld } = await import('../src/game/three/real/car-layer');
  const washed = lensHeld([1, .8, .55], 1);
  assert.ok(washed[1] <= .21 && washed[2] <= .17, `washed lens ${washed}`);
  assert.deepEqual(lensHeld([1, .8, .55], 0), [1, .8, .55]);
  const white = lensHeld([.95, .93, .9], 1);
  assert.ok(Math.abs(white[1] - .93) < 1e-6 && Math.abs(white[2] - .9) < 1e-6);
  const amber = lensHeld([1, .6, .1], 1);
  assert.ok(amber[1] > .55, `amber ${amber}`);
});

test('the day rear screen mirrors a cool grey of the haze, at a lower share', async () => {
  const { GLASS_SKY_TINT, CARS_DEFAULTS, glassSkyShare } = await import('../src/game/three/real/car-layer');
  assert.ok(GLASS_SKY_TINT[2] > GLASS_SKY_TINT[1] && GLASS_SKY_TINT[1] > GLASS_SKY_TINT[0]);
  assert.ok(glassSkyShare(0, CARS_DEFAULTS) <= 1.2);
});

test('the export measures each car and despeckles and holds lenses only through day uniforms', () => {
  const source = readFileSync(new URL('../src/game/three/real/car-layer.ts', import.meta.url), 'utf8');
  assert.match(source, /if \(id > 0 && kind == 1 && layerDespeckle > \.5/);
  assert.match(source, /if \(id > 0 && layerLensHold > 0\. && artCarFeature\(cell\) == 1\)/);
  assert.match(source, /exportUniforms\.layerDespeckle\.value = options\.despeckle > 0 && day > \.5 \? 1 : 0;/);
});

test('parked cars fill car park bays deterministically, clear of the road, and the nearest are shown', async () => {
  const { parkedSpots, wantedSpots, PARKED_SLOTS, PARKED_FILL } = await import('../src/game/three/real/parked-spots');
  const lot = (id: string, p: number, side: 1 | -1, typology = 'parking', rise = 0) => ({
    id, seed: p * 7 + 3, typology, district: 'shitamachi', row: 1, side, p, x: p, z: side * 9, yaw: side > 0 ? 0 : Math.PI,
    clearance: 3.4, width: 12, depth: 12, storeys: 0, base: 0, rise, footprint: { x: 0, z: 0, yaw: 0, halfX: 6, halfZ: 6 },
  });
  const lots = Array.from({ length: 40 }, (_, i) => lot(`l${i}`, i * 60, i % 2 ? 1 : -1));
  lots.push(lot('shop', 30, 1, 'shophouse'), lot('slope', 90, 1, 'parking', .4));
  const layout = { course: { length: 2400, circuit: false, poses: [] }, lots } as never;
  const spots = parkedSpots(layout), again = parkedSpots(layout);
  assert.deepEqual(spots, again);
  // Only the level car parks' bays (4 a 12 m lot), about PARKED_FILL of them.
  assert.ok(spots.every(spot => spot.p % 60 === 0));
  const share = spots.length / (40 * 4);
  assert.ok(Math.abs(share - PARKED_FILL) < .15, `filled ${share}`);
  // Each in its bay: 0.35 of the depth plus 2.2 m into the lot, beyond the lot's front (which is past the road's edge).
  for (const spot of spots) {
    const into = spot.z * Math.sign(spot.z);
    assert.ok(into > 9 + 12 * .35 + 1.5, `spot at ${spot.z}`);
  }
  assert.ok(spots.some(spot => spot.kind === 'taxi' && spot.lower));
  const out = new Array(PARKED_SLOTS).fill(null);
  const n = wantedSpots(spots, 2400, false, 600, out);
  assert.ok(n > 0 && n <= PARKED_SLOTS);
  for (let i = 0; i < n; i++) assert.ok(out[i]!.p >= 570 && out[i]!.p <= 770);
  for (let i = 1; i < n; i++) {
    const score = (p: number) => p < 600 ? 2 * (600 - p) : p - 600;
    assert.ok(score(out[i]!.p) >= score(out[i - 1]!.p));
  }
});

test('parked cars borrow the hidden or far race slots, nearest first, and keep them while they stay free', async () => {
  const { MAX_MOVERS } = await import('../src/game/three/pixel-art/surfaces');
  const { RACE_SLOTS, lendSlots } = await import('../src/game/three/real/parked-spots');
  // The pixel-art car programs have no uniform room for more slots: the race's slots are all there is.
  assert.equal(RACE_SLOTS, MAX_MOVERS);
  const lent = new Array(8).fill(-1);
  const free = [false, false, true, false, true, false, true, false];
  // Three free slots, four parked cars: the three nearest (2, 0, 3) take them in slot order.
  assert.equal(lendSlots(free, [2, 0, 3, 1], lent), true);
  assert.deepEqual(lent, [-1, -1, 2, -1, 0, -1, 3, -1]);
  // The order shuffles inside the three: nothing moves.
  assert.equal(lendSlots(free, [3, 2, 0, 1], lent), false);
  // Car 1 comes nearer than 0: it takes 0's slot.
  assert.equal(lendSlots(free, [3, 1, 2, 0], lent), true);
  assert.deepEqual(lent, [-1, -1, 2, -1, 1, -1, 3, -1]);
  // A race car comes back for slot 6: two slots, so the farthest shown (2) leaves and the nearest (3) moves to its slot.
  const back = [false, false, true, false, true, false, false, false];
  assert.equal(lendSlots(back, [3, 1, 2, 0], lent), true);
  assert.deepEqual(lent, [-1, -1, 3, -1, 1, -1, -1, -1]);
  // No parked cars: every slot goes back to its race car.
  assert.equal(lendSlots(back, [-1], lent), true);
  assert.deepEqual(lent, new Array(8).fill(-1));
});

test('on a cold dawn an idling car breathes exhaust, a moving one none; the street lamps reach the mist', async () => {

  const { createDrivingEffects, EXHAUST } = await import('../src/game/three/driving-effects');
  const { getPicture, setPicture } = await import('../src/game/three/graphics');
  const { publishRealFrame } = await import('../src/game/three/real/frame');
  const before = getPicture();
  try {
    setPicture('real');
    const scene = new THREE.Scene(), effects = createDrivingEffects(scene);
    const puffs = scene.children.find(child => child.name === 'Tyre smoke in world space') as THREE.Mesh;
    const exhaustPuffs = () => Array.from((puffs.geometry.getAttribute('motion') as THREE.BufferAttribute).array as Float32Array)
      .filter((seed, i) => i % 4 === 3 && seed > EXHAUST.seed).length;
    const car = (speed: number) => ({ rearTyres: [new THREE.Vector3(.7, 0, -1.1), new THREE.Vector3(-.7, 0, -1.1)], heading: 0, speed,
      slip: 0, braking: false, visible: true });
    const light = new THREE.Color(.5, .5, .5);
    // A lamp head at full candela: its level (times the gain) reaches the mist's uniforms.
    publishRealFrame({ camera: null, view: 'chase', time: 0, cars: [], playerSlot: 0, rain: 0, wetness: 0, night: 1, reset: false },
      [{ lens: new THREE.Vector3(4, 6, 0) }], new THREE.Color(1, .7, .4), 620);
    effects.setPainted(false); effects.setRealSpray(true, light, .5, 0, 6);
    const lamps = (puffs.material as THREE.ShaderMaterial).uniforms.sprayLamps!.value as THREE.Vector4[];
    assert.equal(lamps[0]!.w, 6);
    // No dawn: no exhaust.
    for (let t = 1; t < 3; t += 1 / 30) effects.update([car(0)], t, false, false, 0);
    assert.equal(exhaustPuffs(), 0);
    // A cold dawn: the moving car makes none, the idling one breathes.
    effects.setRealSpray(true, light, .5, 1, 6);
    for (let t = 3; t < 5; t += 1 / 30) effects.update([car(30)], t, false, false, 0);
    assert.equal(exhaustPuffs(), 0);
    for (let t = 5; t < 7; t += 1 / 30) effects.update([car(0)], t, false, false, 0);
    assert.ok(exhaustPuffs() > 5, `${exhaustPuffs()} exhaust puffs`);
    effects.dispose();
  } finally { setPicture(before); }
});

test('in the real picture a crisp street figure is drawn a texel to an art cell, its foot on the grid; the old pictures as before', async () => {
  const { PeriodPeople } = await import('../src/game/three/period-city/people');
  const { getPicture, setPicture } = await import('../src/game/three/graphics');
  const people = new PeriodPeople(undefined, 'ladder.png');
  const program = () => ({ vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader,
    uniforms: {} as Record<string, THREE.IUniform> } as unknown as Parameters<THREE.Material['onBeforeCompile']>[0]);
  const material = people.mesh.material as THREE.Material;
  const shader = program(), old = program();
  const renderer = { getRenderTarget: () => ({ width: 640, height: 360 }) } as unknown as THREE.WebGLRenderer;
  const draw = () => {
    people.mesh.onBeforeRender(renderer, new THREE.Scene(), new THREE.Camera(), people.mesh.geometry, material, null as never);
    return people['whole'].value as number;
  };
  const before = getPicture();
  try {
    // The pixel picture's program keeps its text exactly (an inactive branch moved some of its pixels by a level).
    setPicture('pixel'); material.onBeforeCompile(old, {} as THREE.WebGLRenderer);
    assert.ok(!old.vertexShader.includes('spriteWhole') && old.uniforms.spriteWhole === undefined);
    const pixelKey = material.customProgramCacheKey();
    setPicture('real'); material.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
    assert.notEqual(material.customProgramCacheKey(), pixelKey);
    assert.equal(shader.uniforms.spriteWhole!.value, 0);
    const snap = () => (shader.uniforms.spriteLook!.value as THREE.Vector4).z;
    assert.equal(draw(), 2); assert.equal(snap(), 1); assert.equal(shader.uniforms.spriteWhole!.value, 2);
    people.wholeTexels = 0; assert.equal(draw(), 0); assert.equal(snap(), 0); people.wholeTexels = 2;
    setPicture('pixel'); assert.equal(draw(), 0); assert.equal(snap(), 0);
    setPicture('clean'); assert.equal(draw(), 0);
  } finally { setPicture(before); }
  // The figure scaled to its ladder level's cell height in art cells (after that level is chosen), its foot set on the grid.
  const v = shader.vertexShader, level = v.indexOf('vec4 at = spriteLevels[level];');
  const scale = v.indexOf('if (spriteWhole > 1.5 && spriteLook.x > .5 && spriteArt.x > 0. && cells > 0.) transformed *= at.w / cells;');
  assert.ok(level > 0 && scale > level);
  assert.ok(v.includes('if (spriteLook.z > .5 && spriteArt.x > 0. && spriteFoot.w > 0.) {'));
});

test('at night a dark paint catches the lamps in one warm stepped line where its body turns up; by day and on light paints none', async () => {
  const { CARS_DEFAULTS, DARK_LINE_TINT, EXPORT_FRAGMENT, liveryAlbedo } = await import('../src/game/three/real/car-layer');
  // Faint: a little warm display level, on black and midnight blue only (livery luminance under .1); white and red none.
  assert.ok(CARS_DEFAULTS.darkLine > 0 && CARS_DEFAULTS.darkLine <= .3);
  assert.ok(DARK_LINE_TINT[0] >= DARK_LINE_TINT[1] && DARK_LINE_TINT[1] >= DARK_LINE_TINT[2]);
  assert.ok(liveryAlbedo('#22305a') < .04 && liveryAlbedo('#111111') < .04);
  assert.ok(liveryAlbedo('#f2efe6') > .1 && liveryAlbedo('#c8102e') > .1);
  assert.ok(EXPORT_FRAGMENT.includes('float dark = 1. - smoothstep(.04, .1, layerAlbedoOf(id));'));
  // One cell: the first cell up whose normal passes 45 degrees, over the one below it (the grid's rows run up), the
  // roof's edge over the screen; painted cells only, the drawn marks left; and nothing darker than the paint.
  assert.ok(EXPORT_FRAGMENT.includes('ivec2 below = artClamp(cell - ivec2(0, 1));'));
  assert.ok(EXPORT_FRAGMENT.includes('n.y >= .45 && texelFetch(normals, below, 0).y < .45'));
  assert.ok(EXPORT_FRAGMENT.includes('layerFeature(cell, id, kind, display) == 0 && marked.r <= .5 && marked.g <= .3 && marked.b <= .5'));
  assert.ok(EXPORT_FRAGMENT.includes('radiance = max(radiance, layerRadiance(min(display + layerDarkLine.rgb * edge, vec3(1.))));'));
  // At night only (x night), off by day.
  const source = readFileSync(new URL('../src/game/three/real/car-layer.ts', import.meta.url), 'utf8');
  assert.ok(source.includes('const line = Math.max(0, options.darkLine) * n;'));
});

test('a far car facing the camera lays its head-lamp tracks down the road, white-hot under the lamp and gold beyond', async () => {
  const { realHeadSpan, HEAD_CLEAR, TailStreaks } = await import('../src/game/three/tail-streaks');
  const { CARS_DEFAULTS } = await import('../src/game/three/real/car-layer');
  const { getPicture, setPicture } = await import('../src/game/three/graphics');
  const options = { headGrow: CARS_DEFAULTS.headGrow };
  // Near, the tail's length; a car 25 m off, its track more than twice as long (a fixed length read as two specks under
  // its bumper), never reaching within HEAD_CLEAR metres of the camera; headGrow 0 as round 26.
  assert.equal(realHeadSpan(6, options), 1);
  assert.ok(realHeadSpan(25, options) > 2);
  for (const d of [10, 20, 25, 40, 80]) assert.ok(realHeadSpan(d, options) * 7.9 <= Math.max(7.9, d - HEAD_CLEAR) + 1e-9, `${d} m`);
  for (let d = 5; d < 80; d += 5) assert.ok(realHeadSpan(d + 5, options) >= realHeadSpan(d, options));
  assert.equal(realHeadSpan(25, { headGrow: 0 }), 1);
  assert.equal(realHeadSpan(NaN, options), 1);
  assert.ok(CARS_DEFAULTS.headReach > 1 && CARS_DEFAULTS.headCore > 0);
  // The real program: the span stretches the head quad's metres and its fade; the core turns white past the hot level.
  const before = getPicture();
  let fragment = '';
  try {
    setPicture('real');
    const streaks = new TailStreaks(4);
    const shader = { uniforms: THREE.UniformsUtils.clone(THREE.ShaderLib.basic.uniforms),
      vertexShader: THREE.ShaderLib.basic.vertexShader, fragmentShader: THREE.ShaderLib.basic.fragmentShader } as unknown as THREE.WebGLProgramParametersWithUniforms;
    (streaks.mesh.material as THREE.Material).onBeforeCompile(shader, {} as THREE.WebGLRenderer);
    streaks.update([], 1, new THREE.Vector3());
    assert.deepEqual((shader.uniforms.tailHead!.value as THREE.Vector2).toArray(), [CARS_DEFAULTS.headReach, CARS_DEFAULTS.headCore]);
    fragment = shader.fragmentShader;
    streaks.dispose();
  } finally { setPicture(before); }
  assert.ok(fragment.includes('float past = vStreak.y * 7.900 * span - 0.900'));
  assert.ok(fragment.includes('float reach = max(tailShape.z * tailWet.y * mix(1., tailHead.x * span, headTrack), .05);'));
  assert.ok(fragment.includes('headTint = mix(headTint, vec3(1., .99, .96), tailHead.y * smoothstep(tailHot.w, tailHot.w * 2.5, energy));'));
});
