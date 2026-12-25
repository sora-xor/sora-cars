import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { CARS_DEFAULTS, carLayerGrid, cellAt, gridClipAffine, lampRadiance, snapShift, vehicleLampLevel } from '../src/game/three/real/car-layer';

// The real picture's car layer (round 26, CARS): square cells of whole output pixels, a grid anchored at the output's
// top-left, the player's car held on a fixed sub-cell phase, and lamp radiance that is real light.

test('the layer grid has square whole-pixel cells near the requested rows', () => {
  for (const [w, h, rows, cell] of [[1672, 941, 345, 3], [1920, 1080, 345, 3], [2560, 1440, 345, 4], [3840, 2160, 345, 6],
    [1672, 941, 470, 2], [3344, 1882, 400, 5], [390, 844, 345, 1], [1, 1, 345, 1]] as const) {
    const grid = carLayerGrid(w, h, rows);
    assert.equal(grid.cell, cell, `${w}x${h} at ${rows} rows`);
    assert.equal(grid.cellWidth, grid.cell); assert.equal(grid.cellHeight, grid.cell);
    assert.ok(Number.isInteger(grid.cell) && grid.cell >= 1);
    // The grid covers the output and runs past it by less than one cell.
    assert.ok(grid.outputWidth >= w && grid.outputWidth - w < grid.cell);
    assert.ok(grid.outputHeight >= h && grid.outputHeight - h < grid.cell);
    assert.equal(grid.outputWidth, grid.artWidth * grid.cell);
    assert.equal(grid.sceneWidth, grid.artWidth * grid.supersample);
    assert.equal(grid.sceneHeight, grid.artHeight * grid.supersample);
  }
  // Concept linework and lettering use single output pixels through 1080p. Keep the layer bounded above it.
  assert.equal(carLayerGrid(1440, 810).cell, 1);
  assert.equal(carLayerGrid(1672, 941).cell, 1);
  assert.equal(carLayerGrid(1920, 1080).cell, 1);
  assert.equal(carLayerGrid(2560, 1440).cell, 2);
  assert.equal(carLayerGrid(3840, 2160).cell, 3);
  assert.equal(carLayerGrid(NaN, Infinity).cell, 1, 'non-finite sizes fall back to one pixel');
  assert.equal(carLayerGrid(1920, 1080, 345, 9).supersample, 4, 'the supersample is capped');
  assert.equal(CARS_DEFAULTS.gridRows, 810);
  assert.equal(CARS_DEFAULTS.msaa, 0);
  assert.equal(CARS_DEFAULTS.illustration, 1);
});

test('a snapped point lands on its cell centre, never more than half a cell away', () => {
  for (const cell of [1, 2, 3, 4, 6]) {
    for (let x = -10; x < 40; x += 0.37) {
      const shift = snapShift(x, cell);
      assert.ok(Math.abs(shift) <= cell / 2 + 1e-9);
      const snapped = x + shift;
      assert.ok(Math.abs((snapped / cell) % 1 - 0.5) < 1e-9 || Math.abs((snapped / cell) % 1 + 0.5) < 1e-9, `${x} at cell ${cell}`);
    }
  }
  // Within one cell the snapped position does not move (no crawl), and it steps one whole cell at the border.
  assert.equal(10 + snapShift(10, 3), 10.5); assert.equal(11.9 + snapShift(11.9, 3), 10.5);
  assert.equal(12 + snapShift(12, 3), 13.5);
  assert.equal(snapShift(NaN, 3), 0); assert.equal(snapShift(5, 0), 0);
});

test('the clip affine maps the output into the top-left of the grid extent', () => {
  const grid = carLayerGrid(1672, 941);
  const a = gridClipAffine(1672, 941, grid);
  const toGrid = (ndc: number, s: number, t: number) => ndc * s + t;
  const gw = grid.artWidth * grid.cell, gh = grid.artHeight * grid.cell;
  // Output left edge -> grid left edge; output right edge -> grid pixel 1672.
  assert.ok(Math.abs(toGrid(-1, a.sx, a.tx) - -1) < 1e-12);
  assert.ok(Math.abs((toGrid(1, a.sx, a.tx) + 1) / 2 * gw - 1672) < 1e-9);
  // Output top -> grid top; output bottom -> grid pixel (gh - 941) from the bottom.
  assert.ok(Math.abs(toGrid(1, a.sy, a.ty) - 1) < 1e-12);
  assert.ok(Math.abs((toGrid(-1, a.sy, a.ty) + 1) / 2 * gh - (gh - 941)) < 1e-9);
  // A shift moves the image by that many output pixels.
  const shifted = gridClipAffine(1672, 941, grid, 1.25, -0.5);
  assert.ok(Math.abs(((toGrid(0, shifted.sx, shifted.tx) - toGrid(0, a.sx, a.tx)) / 2) * gw - 1.25) < 1e-9);
  assert.ok(Math.abs(((toGrid(0, shifted.sy, shifted.ty) - toGrid(0, a.sy, a.ty)) / 2) * gh + 0.5) < 1e-9);
  // Composite lookup: the output's top-left pixel is the grid's top-left cell; the bottom row may be a partial cell.
  assert.deepEqual(cellAt(0.5, 940.5, 941, grid), [0, grid.artHeight - 1]);
  assert.deepEqual(cellAt(1671.5, 0.5, 941, grid), [grid.artWidth - 1, 0]);
  // The cell the projection puts a point in is the cell the composite reads at that point.
  const m = new THREE.Matrix4().set(a.sx, 0, 0, a.tx, 0, a.sy, 0, a.ty, 0, 0, 1, 0, 0, 0, 0, 1);
  for (const [x, y] of [[100.5, 200.5], [1000.5, 900.5], [3.5, 1.5]]) {
    const ndc = new THREE.Vector4(x / 1672 * 2 - 1, y / 941 * 2 - 1, 0, 1).applyMatrix4(m);
    const gx = (ndc.x + 1) / 2 * gw, gy = (ndc.y + 1) / 2 * gh;
    assert.deepEqual([Math.floor(gx / grid.cell), Math.floor(gy / grid.cell)], cellAt(x, y, 941, grid));
  }
});

test('lamp radiance: brighter under braking and at night, a red lens by day, never negative', () => {
  const night = lampRadiance(1, 0), brake = lampRadiance(1, 1), day = lampRadiance(0, 0), dayBrake = lampRadiance(0, 1);
  assert.equal(night, CARS_DEFAULTS.lampTail);
  assert.equal(brake, CARS_DEFAULTS.lampBrake);
  assert.ok(brake > 3 * night, 'a brake lamp reads at a glance against a tail lamp');
  assert.ok(day < night && day > 0);
  assert.ok(dayBrake > day && dayBrake < brake);
  for (let n = 0; n <= 1; n += .25) for (let b = 0; b <= 1; b += .25) {
    assert.ok(lampRadiance(n, b) >= lampRadiance(n, 0));
    assert.ok(lampRadiance(n, b) >= 0);
  }
  assert.equal(lampRadiance(NaN, NaN), lampRadiance(0, 0));
  assert.equal(lampRadiance(1, 1, { lampTail: 6, lampBrake: 2, lampDay: .5 }), 6, 'a brake level below the tail level keeps the tail');
});

test('tail-lamp reflections: the lamp\'s radiance times the film\'s reflectance', async () => {
  const { realStreakGain } = await import('../src/game/three/tail-streaks');
  const base = { lampTail: 6, lampBrake: 25, lampDay: .45, streaks: 1, streakReflect: .08, streakPeak: 0 };
  assert.ok(Math.abs(realStreakGain(1, false, false, base) - 6 * .08) < 1e-9, 'no peak: the lamp times the return');
  assert.ok(Math.abs(realStreakGain(1, true, false, base) - 25 * .08) < 1e-9, 'brighter under braking');
  // Held under the peak: a braking lamp brighter than a tail lamp, never past the peak (deep red, never orange-white).
  const held = { ...base, streakReflect: .13, streakPeak: .9 };
  const tail = realStreakGain(1, false, false, held), brake = realStreakGain(1, true, false, held);
  assert.ok(tail > .45 && tail < .65, `tail ${tail}`);
  assert.ok(brake > tail && brake < .9, `brake ${brake}`);
  assert.ok(realStreakGain(1, false, true, base) < realStreakGain(1, false, false, base), 'a smoked lens is dimmer');
  assert.ok(realStreakGain(0, false, false, base) < realStreakGain(1, false, false, base), 'a tail lamp by day is barely a light');
  assert.equal(realStreakGain(1, false, false, { ...base, streaks: 0 }), 0);
});

test('the streak and the trace mirror the lamp at one level; the cars\' own light lifts them at night', async () => {
  const { CARS_DEFAULTS, carLift } = await import('../src/game/three/real/car-layer');
  // One owner of the lamp's light: the streak (added; the trace mirrors the lens's finished colour only), or with
  // PIPELINE's alpha rule the trace at lampReflect x about .08 of Fresnel where it sees the car.
  // Round 28: the image of the lens in the water (streakOptics) owns every lit lens. The trace hands none over, or its
  // mask cuts holes in the red.
  if (CARS_DEFAULTS.streakOptics > 0) {
    const { readFileSync } = await import('node:fs');
    const mask = Number(/lampRadiance: ([\d.e]+)/.exec(readFileSync(new URL('../src/game/three/real/pass.ts', import.meta.url), 'utf8'))?.[1]);
    assert.equal(CARS_DEFAULTS.lampReflect, 0);
    assert.ok(mask > 100 * CARS_DEFAULTS.lampBrake, 'no traced car light counts as a lens');
  } else if (CARS_DEFAULTS.streakAlpha > 0) assert.ok(Math.abs(CARS_DEFAULTS.lampReflect * .08 - CARS_DEFAULTS.streakReflect) < .02, 'one level');
  else assert.equal(CARS_DEFAULTS.lampReflect, 0, 'the streak owns the lamp\'s light');
  assert.equal(carLift(1, { lift: 3, liftDay: 1 }), 3);
  assert.equal(carLift(0, { lift: 3, liftDay: 1 }), 1);
  assert.equal(carLift(.5, { lift: 3, liftDay: 1 }), 2);
  assert.equal(carLift(NaN, { lift: NaN, liftDay: NaN }), 1);
  assert.ok(carLift(1) >= 1, 'never darker than the world at night');
});

test('tail-lamp reflections follow ROAD\'s film: a mirror track where filmed, a few patches damp, only a glow dry', async () => {
  const { realStreakWet, roadFilmedShare, roadFilmLift, ROAD_FILM } = await import('../src/game/three/tail-streaks');
  const { decorateRealAsphalt } = await import('../src/game/three/real/road');
  const { createRealNoiseTexture } = await import('../src/game/three/real/road-glsl');
  // ROAD's own curve, read from its asphalt shader: the streak keys to the same numbers.
  const material = new THREE.MeshStandardMaterial({ map: new THREE.Texture() });
  decorateRealAsphalt(material);
  const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader,
    defines: {} } as unknown as THREE.WebGLProgramParametersWithUniforms;
  material.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
  const curve = /sLift = ([\d.]+) \* smoothstep\(([\d.]+), ([\d.]+), sWet\) - ([\d.]+);/.exec(shader.fragmentShader);
  assert.ok(curve, 'the asphalt\'s curve');
  assert.deepEqual(curve!.slice(1).map(Number), [ROAD_FILM.gain, ROAD_FILM.from, ROAD_FILM.to, ROAD_FILM.drop], 'one curve');
  assert.ok(shader.fragmentShader.includes(`soraRGNoiseTex(sW.xz / ${ROAD_FILM.cell} + ${ROAD_FILM.offset}, sFoot / ${ROAD_FILM.cell}).w + sLift`),
    'the same patches');
  // The share from the noise (as ROAD's own test counts it).
  const noise = createRealNoiseTexture().image.data as Uint8Array, n = noise.length / 4;
  const counted = (wet: number) => { const lift = roadFilmLift(wet); let c = 0; for (let i = 0; i < n; i++) if (noise[i * 4 + 3]! / 255 + lift > 0) c++; return c / n; };
  for (const wet of [0, .45, .55, .6, .65, .7, .75, .85, 1]) assert.ok(Math.abs(roadFilmedShare(wet) - counted(wet)) < 1e-9, `share at ${wet}`);
  assert.equal(roadFilmedShare(.45), 0); assert.equal(roadFilmedShare(.85), 1);
  assert.ok(roadFilmedShare(.6) > .05 && roadFilmedShare(.6) < .25, 'a damp night road: a few wet patches');
  const options = { streakGlowDry: .3 };
  const dry = realStreakWet(.45, options), damp = realStreakWet(.6, options), wet = realStreakWet(1, options);
  assert.equal(dry.track, 0, 'no film, no mirror track');
  assert.ok(dry.lift <= -1, 'the shader lays it nowhere');
  assert.ok(Math.abs(dry.glow - .3) < 1e-12, 'but the lamp keeps its glow behind it');
  assert.ok(damp.track > 0 && damp.track < wet.track && damp.length < wet.length, 'damp: shorter, on a few patches');
  assert.ok(damp.glow > 0 && damp.glow < dry.glow, 'the glow gives way to the film');
  assert.deepEqual(wet, { track: 1, length: 1, glow: 0, lift: roadFilmLift(1) }, 'soaked: the broken track alone, no red haze between');
  assert.ok(wet.lift > 0, 'filmed everywhere');
  assert.equal(realStreakWet(NaN, options).track, 0);
});

test('the layer inverts the pipeline\'s grade as its output clamps it', async () => {
  const { layerGrade } = await import('../src/game/three/real/car-layer');
  assert.deepEqual(layerGrade({}), { contrast: 1, saturation: 1 }, 'no pipeline: no grade');
  assert.deepEqual(layerGrade({ contrast: 1.2, saturation: 1.1 }), { contrast: 1.2, saturation: 1.1 });
  assert.deepEqual(layerGrade({ contrast: 9, saturation: -1 }), { contrast: 2, saturation: 0 });
  assert.deepEqual(layerGrade({ contrast: NaN }), { contrast: 1, saturation: 1 });
});

test('contact shadow: four tight tyre contacts in a softer undertray, nothing beyond the car', async () => {
  const { contactShadowAt, contactGlossAt, DEFAULT_SHADOW_SHAPE: shape } = await import('../src/game/three/real/car-shadows');
  const tyre = contactShadowAt(shape.rearX, shape.rearZ, .7), middle = contactShadowAt(0, 0, .7);
  assert.ok(tyre <= .7 && tyre > .7 * .99, `the strength is the darkest point, at a tyre (${tyre})`);
  assert.ok(middle < tyre && middle > .3, `the undertray is softer (${middle})`);
  const lip = contactShadowAt(0, shape.rear, .7);
  assert.ok(lip > middle * .5 && lip < middle, 'the contact still reads directly below the bumper');
  assert.ok(contactShadowAt(0, shape.rear - .15, .7) < lip * .4, 'soft falloff behind the bumper');
  for (const [x, z] of [[shape.frontX, shape.frontZ], [-shape.frontX, shape.frontZ], [-shape.rearX, shape.rearZ]]) {
    assert.ok(Math.abs(contactShadowAt(x!, z!, .7) - tyre) < 1e-9, 'all four tyres alike');
  }
  assert.ok(contactShadowAt(shape.rearX + .25, shape.rearZ, .7) < tyre, 'tight: the contact falls off beside the tyre');
  assert.equal(contactShadowAt(shape.halfWidth + .3, 0, .7), 0, 'nothing beside the car');
  assert.equal(contactShadowAt(0, shape.rear - .3, .7), 0, 'nothing behind it');
  for (let x = shape.rearX + .2; x < 2; x += .1) assert.ok(contactShadowAt(x, 0) >= contactShadowAt(x + .1, 0) - 1e-12, 'monotone toward the edge');
  // The gloss the car hides: under the floor and the tyres, none on the road behind the bumper (it mirrors the body there).
  assert.ok(contactGlossAt(0, 0, .9) > .89);
  assert.equal(contactGlossAt(0, shape.rear - .3, .9), 0);
  assert.equal(contactGlossAt(shape.halfWidth + .3, 0, .9), 0);
});

test('lamp mounts: each model\'s rear red lens and head lamp from its own meshes', async () => {
  const THREE = await import('three');
  const { measureLampMounts, TAIL_MOUNT, HEAD_MOUNT } = await import('../src/game/three/tail-streaks');
  const group = new THREE.Group();
  const add = (name: string, size: [number, number, number], at: [number, number, number]) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), new THREE.MeshStandardMaterial({ name }));
    mesh.position.set(...at); group.add(mesh);
  };
  add('TailightFrame', [1.5, .2, .03], [0, .8, -2.3]);
  for (const side of [-1, 1]) {
    add('LampCovers', [.3, .12, .01], [side * .55, .8, -2.31]); // rear red lens, .4 .. .7 out
    add('LampCovers', [.2, .1, .02], [side * .62, .66, 2.25]); // head lamp
  }
  add('Primary', [1.7, 1, 4.6], [0, .7, 0]);
  group.position.set(-4, 1, 3); group.rotation.set(.1, 2, 0); group.updateMatrixWorld(true);
  const { tail, head } = measureLampMounts(group);
  const near = (a: number, b: number) => Math.abs(a - b) < 1e-5;
  assert.ok(near(tail.x, .55) && near(tail.halfWidth, .15) && near(tail.y, .8) && near(tail.z, -2.315), JSON.stringify(tail));
  assert.ok(near(head.x, .62) && near(head.halfWidth, .1) && near(head.y, .66) && near(head.z, 2.26), JSON.stringify(head));
  const bare = measureLampMounts(new THREE.Group());
  assert.deepEqual(bare, { tail: TAIL_MOUNT, head: HEAD_MOUNT }, 'a model without lamps keeps the AE86 mounts');
});

test('shadow shape: tyres and footprint measured from the model', async () => {
  const THREE = await import('three');
  const { measureShadowShape, DEFAULT_SHADOW_SHAPE } = await import('../src/game/three/real/car-shadows');
  const group = new THREE.Group();
  group.userData.tyreContacts = [[.75, 0, 1.3], [-.75, 0, 1.3], [.72, 0, -1.25], [-.72, 0, -1.25]];
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.2, 4.6), new THREE.MeshStandardMaterial());
  body.position.set(0, .7, .1); group.add(body);
  const flame = new THREE.Mesh(new THREE.BoxGeometry(.2, .2, 3), new THREE.MeshBasicMaterial({ blending: THREE.AdditiveBlending }));
  flame.position.z = -3; group.add(flame);
  group.position.set(10, 0, 5); group.rotation.y = 1; group.updateMatrixWorld(true);
  const shape = measureShadowShape(group);
  assert.ok(Math.abs(shape.frontX - .75) < 1e-9 && Math.abs(shape.rearZ + 1.25) < 1e-9);
  assert.ok(Math.abs(shape.halfWidth - .85) < 1e-6 && Math.abs(shape.rear + 2.2) < 1e-6 && Math.abs(shape.front - 2.4) < 1e-6, JSON.stringify(shape));
  assert.deepEqual(measureShadowShape(new THREE.Group()), DEFAULT_SHADOW_SHAPE);
});

test('wet mirror: the road darkens where its mirrored view ray meets the car, between the car and the camera', async () => {
  const { wetMirrorAt, WET_MIRROR } = await import('../src/game/three/real/car-shadows');
  const camera = { x: 0, y: 2.2, z: -8 }; // a chase camera 6 m behind the rear bumper (car-local -z is rearward)
  const behind = wetMirrorAt(0, -WET_MIRROR.halfLength - .8, camera);
  assert.ok(behind > .5, `the road just behind the bumper mirrors the body (${behind})`);
  assert.equal(wetMirrorAt(2.5, -WET_MIRROR.halfLength - .8, camera), 0, 'beside the car it mirrors the street');
  assert.equal(wetMirrorAt(0, -7, camera), 0, 'near the camera the mirrored ray passes over the roof');
  assert.ok(wetMirrorAt(0, -WET_MIRROR.halfLength - .8, camera, .5) <= .5 * behind + 1e-9);
  assert.equal(wetMirrorAt(0, -3, { x: 0, y: -1, z: -8 }), 0, 'a camera below the road sees no mirror');
});

test('real spray: dim at night, brighter by day', async () => {
  const { realSprayLight, CARS_DEFAULTS: defaults } = await import('../src/game/three/real/car-layer');
  const night = realSprayLight(1, new THREE.Color(), defaults), day = realSprayLight(0, new THREE.Color(), defaults);
  assert.ok(Math.abs(night.g - defaults.sprayNight) < 1e-9 && Math.abs(day.g - defaults.sprayDay) < 1e-9);
  assert.ok(day.g > 5 * night.g);
  assert.ok(night.b > night.r, 'the mist is a little cool');
});

test('spray and smoke are as bright as the sky over them, not as the lamps\' hour', async () => {
  const { skyLightShare } = await import('../src/game/three/real/car-layer');
  const { realLightFrame } = await import('../src/game/three/real/light-moods');
  const sky = (daylight: number) => {
    const c = realLightFrame({ daylight, weather: 1, wet: 1, dawn: 0 } as never).overcast;
    return .2126 * c[0] + .7152 * c[1] + .0722 * c[2];
  };
  const night = sky(0), day = sky(.94);
  for (const hour of [0, .22, .38, .45, .5, .55, .6, .7, .8, .9, .94]) {
    const share = (sky(hour) - night) / (day - night);
    assert.ok(Math.abs(skyLightShare(hour) - share) < .09, `daylight ${hour}: ${skyLightShare(hour)} against the sky's ${share}`);
  }
  assert.equal(skyLightShare(NaN), 0);
});

test('the layer finishes under the pipeline\'s tone map and exposure, or the renderer\'s without a pipeline', async () => {
  const { layerToneAndExposure } = await import('../src/game/three/real/car-layer');
  assert.deepEqual(layerToneAndExposure(1.4, { exposure: 0 }, {}, 2), { tone: 0, finish: 1.4, frame: 1.4 }, 'stub: Neutral at the renderer exposure');
  assert.deepEqual(layerToneAndExposure(1.4, { exposure: 0 }, { tone: 1, exposure: 1.3 }, 2), { tone: 1, finish: 2.6, frame: 2.6 });
  assert.deepEqual(layerToneAndExposure(1.4, { exposure: 0 }, { tone: 7 }, .5), { tone: 2, finish: .5, frame: .5 }, 'tone clamps to AgX');
  // An explicit exposure lights the cars differently, but the export still divides out the frame's own exposure.
  assert.deepEqual(layerToneAndExposure(1.4, { exposure: 3 }, { tone: 1, exposure: 1.3 }, 2), { tone: 1, finish: 3, frame: 2.6 });
  assert.deepEqual(layerToneAndExposure(NaN, { exposure: 0 }, {}, 1), { tone: 0, finish: 1, frame: 1 });
});

test('a city chunk streamed in beneath a kept group re-plans the layer (Codex review 1 #5)', async () => {
  const { hidePlan, planCurrent } = await import('../src/game/three/real/car-layer');
  const { countAttachments, periodCityAttachments } = await import('../src/game/three/period-city/attachments');
  const scene = new THREE.Scene(), city = new THREE.Group(), people = new THREE.Mesh(), chunk = new THREE.Group(), car = new THREE.Group();
  people.userData.pixelInhabitant = true;
  countAttachments(city);
  city.add(people, chunk); scene.add(city, car);
  const plan = hidePlan(scene, [car], true);
  assert.deepEqual(plan.inhabitants, [people]);
  assert.ok(plan.hide.includes(chunk) && !plan.hide.includes(city) && !plan.hide.includes(people) && !plan.hide.includes(car));
  const key = () => ({ scene, children: scene.children.length, attachments: periodCityAttachments.value, inhabitants: 1 });
  const planned = key();
  assert.ok(planCurrent(planned, key()), 'a plan holds until something changes (critique 2 F3: no re-read on a timer)');
  // The streamed chunk joins the city's group: the scene's own child count is unchanged, the old plan misses it.
  const next = new THREE.Group();
  city.add(next);
  assert.equal(scene.children.length, 2);
  assert.ok(!plan.hide.includes(next), 'the old plan would draw the new chunk in the layer');
  assert.ok(!planCurrent(planned, key()), 'the attach makes the plan stale in the next frame');
  assert.ok(hidePlan(scene, [car], true).hide.includes(next), 'the new plan hides it');
  const after = key();
  city.remove(chunk);
  assert.ok(!planCurrent(after, key()), 'a chunk leaving makes it stale too');
  next.visible = false;
  const shown = key();
  next.visible = true;
  assert.ok(planCurrent(shown, key()), 'showing or hiding a chunk changes nothing');
  assert.ok(!planCurrent({ ...key(), scene: new THREE.Scene() }, key()) && !planCurrent(key(), { ...key(), inhabitants: 0 }));
});

test('the rear glass catches the nearby lamps at the real rig\'s intensity (Codex review 1 #19)', async () => {
  const { glassLampHeads, LAYER_PIXEL_OPTIONS } = await import('../src/game/three/real/car-layer');
  const lamps = Array.from({ length: 11 }, (_, i) => ({ position: new THREE.Vector3(i, 6.6, -10 * i), color: new THREE.Color(1, .56, .2), intensity: 0 }));
  const out: import('../src/game/three/pixel-art/surfaces').GroundEmitter[] = [];
  assert.equal(glassLampHeads(lamps, 0, out), 0, 'lamps off (day): no catches');
  assert.equal(glassLampHeads(lamps, NaN, out), 0);
  assert.equal(glassLampHeads(lamps, 900, out), 8, 'the eight nearest (the pass\'s CAR_STREET_LAMPS)');
  assert.ok(out[0]!.position.equals(lamps[0]!.position) && out[7]!.position.equals(lamps[7]!.position) && out[0]!.head === true);
  // Level = intensity / GROUND_EMITTER_NOMINAL (5): 620 cd reads full, as the pixel picture's lamps.
  assert.ok(Math.abs(out[3]!.intensity / 5 - 900 / 620) < 1e-9);
  assert.equal(glassLampHeads(lamps.slice(0, 2), 620, out), 2);
  assert.ok(Math.abs(out[1]!.intensity - 5) < 1e-9);
  // Critique 2 D: a modest warm edge from the nearest lamps on the upper surfaces (the pixel picture's candidate is 2.4;
  // at .6 the cream roof warms by about 7 levels and its bands stay flat: output/r26/cars/sheets/d-car.png).
  assert.ok(LAYER_PIXEL_OPTIONS.carRimLamp! > 0 && LAYER_PIXEL_OPTIONS.carRimLamp! <= 1);
});

test('the tail-lamp glow joins the scene only in a real world: the old pictures warm up no program for it (Codex review 1 #11)', async () => {
  const { TailStreaks } = await import('../src/game/three/tail-streaks');
  const { getPicture, setPicture } = await import('../src/game/three/graphics');
  const before = getPicture();
  try {
    setPicture('pixel');
    const old = new TailStreaks(4);
    assert.equal(old.glow.parent, null, 'a pixel world: the glow is in no scene, so the warm-up never compiles it');
    assert.equal(old.mesh.children.length, 0);
    // A picture change inside one world (tests, tools) still gets its glow.
    setPicture('real');
    old.update([], 1, new THREE.Vector3());
    assert.equal(old.glow.parent, old.mesh);
    old.dispose();
    const real = new TailStreaks(4);
    assert.equal(real.glow.parent, real.mesh, 'a real world carries it from the start');
    real.dispose();
  } finally { setPicture(before); }
});

test('the dry glow behind a lamp follows the night and the brake: none by day unless braking, then faint (critique 2 E)', async () => {
  const { realStreakGlowShare, BRAKE_DAY_GLOW } = await import('../src/game/three/tail-streaks');
  assert.equal(realStreakGlowShare(0, false), 0, 'a tail lamp by day lays no glow on sunlit asphalt');
  assert.equal(realStreakGlowShare(1, false), 1);
  assert.equal(realStreakGlowShare(1, true), 1);
  assert.equal(realStreakGlowShare(0, true), BRAKE_DAY_GLOW);
  assert.ok(BRAKE_DAY_GLOW > 0 && BRAKE_DAY_GLOW <= .25, 'faint');
  assert.ok(realStreakGlowShare(.5, false) < realStreakGlowShare(.5, true));
  assert.equal(realStreakGlowShare(NaN, false), 0);
  assert.equal(realStreakGlowShare(7, false), 1);
});

/**
 * The real track's film read run in WebGL2 (headless Chromium) through ROAD's own GLSL (REAL_GROUND_GLSL: its baked
 * noise, soraRGNoiseMoving and every band of soraRealUndulationSlope), exactly as the compiled streak program has it
 * (its `film`, `along` and `dash` lines), along 2 m of a track's centre line in samples 4 mm apart (a near pixel's
 * narrow side), with the ground uniforms the program binds and the camera travelling along the track at each speed.
 * One row per speed: the track's `dash` (0 gap .. 1 lit) at each sample.
 */
async function trackDashes(fragment: string, uniforms: Record<string, THREE.IUniform>, kmh: readonly number[]): Promise<number[][]> {
  const { REAL_GROUND_GLSL, realGroundNoise } = await import('../src/game/three/real/road-glsl');
  const { launchChromium } = await import('../scripts/lib/browser-launch.mjs');
  // The streak's own lines (ROAD's GLSL above them has an `along` of its own).
  const track = fragment.slice(fragment.indexOf('vec2 film = '));
  const line = (pattern: RegExp) => { const found = pattern.exec(track)?.[0]; assert.ok(found, String(pattern)); return found; };
  const glsl = `#version 300 es
precision highp float;
precision highp sampler2D;
${REAL_GROUND_GLSL}
uniform float tailFilm;
uniform vec4 tailLobe;
uniform vec4 tailShape;
out vec4 outColour;
void main() {
  vec3 axis = vec3(0., 0., -1.);
  vec3 at = vec3(3.7, 0., -12. - (gl_FragCoord.x - .5) * .004);
  float footprint = .004, core = 1.;
  vec2 need = vec2(0.);
  ${line(/vec2 film = [^;]+;/)}
  ${line(/float along = [^;]+;/)}
  ${line(/float dash = [^;]+;/)}
  outColour = vec4(dash, 0., 0., 1.);
}`;
  const floats = Object.fromEntries(Object.entries(uniforms).filter(([name, u]) => name.startsWith('soraReal') && typeof u.value === 'number')
    .map(([name, u]) => [name, u.value as number]));
  const noise = realGroundNoise();
  const { data, width } = noise.image as { data: Uint8Array; width: number };
  const browser = await launchChromium({ headless: true });
  try {
    const page = await browser.newPage();
    const args = {
      glsl, floats, size: width, noise: Buffer.from(data).toString('base64'),
      tail: { film: uniforms.tailFilm!.value as number, lobe: (uniforms.tailLobe!.value as THREE.Vector4).toArray(),
        shape: (uniforms.tailShape!.value as THREE.Vector4).toArray() },
      // The camera's travel per 30 Hz tick along the track (world.ts: heading x speed / 30), as the paving joints have it.
      travels: kmh.map(v => v / 3.6 / 30),
    };
    // A plain script (the test runner's keepNames helpers do not exist in the page).
    return await page.evaluate(`((args) => { const { glsl, floats, tail, noise, size, travels } = args;
      const canvas = document.createElement('canvas');
      canvas.width = 500; canvas.height = 1;
      const gl = canvas.getContext('webgl2', { preserveDrawingBuffer: true });
      function shader(type, source) {
        const s = gl.createShader(type); gl.shaderSource(s, source); gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'compile');
        return s;
      }
      const program = gl.createProgram();
      gl.attachShader(program, shader(gl.VERTEX_SHADER, '#version 300 es\\nvoid main() { gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4. - 1., 0., 1.); }'));
      gl.attachShader(program, shader(gl.FRAGMENT_SHADER, glsl));
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) || 'link');
      gl.useProgram(program);
      const texture = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, texture);
      const bytes = Uint8Array.from(atob(noise), function (c) { return c.charCodeAt(0); });
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, size, size, 0, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.uniform1i(gl.getUniformLocation(program, 'soraRealNoise'), 0);
      for (const [name, value] of Object.entries(floats)) gl.uniform1f(gl.getUniformLocation(program, name), value);
      gl.uniform1f(gl.getUniformLocation(program, 'tailFilm'), tail.film);
      gl.uniform4fv(gl.getUniformLocation(program, 'tailLobe'), tail.lobe);
      gl.uniform4fv(gl.getUniformLocation(program, 'tailShape'), tail.shape);
      return travels.map(function (travel) {
        gl.uniform2f(gl.getUniformLocation(program, 'soraRealTravel'), 0, -travel);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        const pixels = new Uint8Array(500 * 4);
        gl.readPixels(0, 0, 500, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
        return Array.from({ length: 500 }, function (_, i) { return pixels[i * 4] / 255; });
      });
    })(${JSON.stringify(args)})`) as number[][];
  } finally { await browser.close(); }
}

test('the tail-lamp tracks stay dashes in motion and deep red under the grade (m7c, m8a: ROAD\'s motion filters, PIPELINE\'s ratio-keeping grade)', { timeout: 90_000 }, async () => {
  const { TailStreaks } = await import('../src/game/three/tail-streaks');
  const { REAL_GRADE_GLSL } = await import('../src/game/three/real/pipeline-glsl');
  const { getPicture, setPicture } = await import('../src/game/three/graphics');
  // The track's dashes are ROAD's finest film bands read along its centre line, which runs along the camera's travel;
  // ROAD's moving read fades exactly those (m7c: its multi-tap average; m8a: its analytic filter, the along component
  // gone by half a wavelength of travel, while the streak still took .02 of the travel: solid bars at 150 km/h). The
  // track reads the film as it stands, so its dashes stay world-anchored at any speed.
  const before = getPicture();
  let rows: number[][] = [];
  try {
    setPicture('real');
    const streaks = new TailStreaks(4);
    const material = streaks.mesh.material as THREE.MeshBasicMaterial;
    const shader = {
      uniforms: THREE.UniformsUtils.clone(THREE.ShaderLib.basic.uniforms),
      vertexShader: THREE.ShaderLib.basic.vertexShader, fragmentShader: THREE.ShaderLib.basic.fragmentShader,
    } as unknown as THREE.WebGLProgramParametersWithUniforms;
    material.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
    streaks.update([], 1, new THREE.Vector3());
    rows = await trackDashes(shader.fragmentShader, shader.uniforms, [0, 63, 150, 250]);
    streaks.dispose();
  } finally { setPicture(before); }
  const gaps = rows.map(row => row.filter(dash => dash < .5).length / row.length);
  // Standing, a broken track: dashes with dark gaps between, neither a bar nor nothing.
  assert.ok(gaps[0]! > .15 && gaps[0]! < .85, `gap share standing ${gaps[0]}`);
  // At the target's 63 km/h and at race speeds the same dashes (as many gaps as standing).
  for (const [i, kmh] of [[1, 63], [2, 150], [3, 250]] as const) assert.ok(gaps[i]! >= .9 * gaps[0]!, `gap share at ${kmh} km/h ${gaps[i]} against ${gaps[0]} standing`);
  // Deep red under the grade: the grade keeps colour ratios (contrast on Rec. 709 luminance), so the track's hue before
  // the tone map is its tint's; the green tints are the per-channel grade's .03 and .14 raised to its 1.2. If the grade
  // changes again, re-derive streakTint* (the old tints under this grade went orange, m7c). Blue only leans it toward
  // the target's crimson (its red pixels average (182, 49, 41); critique 2 B3), never past the green: red, not pink.
  assert.match(REAL_GRADE_GLSL, /c \*= graded \/ max\(l, 1e-10\);/);
  for (const [value, old] of [[CARS_DEFAULTS.streakTintG, .03], [CARS_DEFAULTS.streakCoreG, .14]] as const)
    assert.ok(value <= old ** 1.2 + 5e-4, `${value} against ${old} ** 1.2`);
  assert.ok(CARS_DEFAULTS.streakTintB <= .03 && CARS_DEFAULTS.streakCoreB <= CARS_DEFAULTS.streakCoreG);
});

test('the tail-lamp tracks start at a small dark gap under the bumper, denser and brighter (critique 2 B3)', async () => {
  const { TailStreaks, realStreakRise, realStreakGain } = await import('../src/game/three/tail-streaks');
  const { getPicture, setPicture } = await import('../src/game/three/graphics');
  const { streakGap: gap, streakRise: rise } = CARS_DEFAULTS;
  // The bumper's shadow on the film: nothing under the car until the rear overhang (the race camera sees the film there,
  // below the layer's dark undertray rows), then the track's peak within a short rise.
  assert.ok(gap > -.9 && gap < 0 && rise > 0 && rise <= .3, `gap ${gap}, rise ${rise}`);
  assert.equal(realStreakRise(-.85), 0, 'none under the car');
  assert.equal(realStreakRise(gap), 0);
  assert.equal(realStreakRise(gap + rise), 1);
  for (let past = gap; past < gap + rise; past += .05) assert.ok(realStreakRise(past + .05) >= realStreakRise(past));
  // Below -UNDER it is off (the track from under the car, as before), and a broken option keeps it ordered.
  assert.equal(realStreakRise(-.85, { streakGap: -2, streakRise: .01 }), 1);
  assert.equal(realStreakRise(.1, { streakGap: NaN, streakRise: NaN }), 1);
  // The critic's "about half the target's energy": a brighter held peak (still under the m3b orange-white limit
  // braking) and a wider film tolerance (the target's tracks are dense columns; red share .44 against its .475).
  // Round 27: the fragmented column's hot specks carry its peak, so the held level sits a little lower (.87).
  assert.ok(realStreakGain(1, false, false) > .8 && realStreakGain(1, true, false) <= CARS_DEFAULTS.streakPeak);
  assert.ok(CARS_DEFAULTS.streakAlong > .013);
  const before = getPicture();
  try {
    setPicture('real');
    const streaks = new TailStreaks(4);
    const shader = {
      uniforms: THREE.UniformsUtils.clone(THREE.ShaderLib.basic.uniforms),
      vertexShader: THREE.ShaderLib.basic.vertexShader, fragmentShader: THREE.ShaderLib.basic.fragmentShader,
    } as unknown as THREE.WebGLProgramParametersWithUniforms;
    (streaks.mesh.material as THREE.MeshBasicMaterial).onBeforeCompile(shader, {} as THREE.WebGLRenderer);
    assert.ok(shader.fragmentShader.includes('float rise = smoothstep(tailGap.x, tailGap.x + tailGap.y, past);'));
    assert.ok(shader.fragmentShader.includes('(lobe * fade * rise * filmed + glow * (1. - filmed))'), 'the dry glow keeps its place');
    streaks.update([], 1, new THREE.Vector3());
    assert.deepEqual((shader.uniforms.tailGap!.value as THREE.Vector2).toArray(), [gap, rise]);
    streaks.dispose();
  } finally { setPicture(before); }
});

test('the car cells at night in the rain: bulb cells, rain beads on the roof, boot and glass, darker glass (critique 2 D)', async () => {
  const { layerBeadShares, LAYER_PIXEL_OPTIONS } = await import('../src/game/three/real/car-layer');
  const { CAR_DEFAULTS } = await import('../src/game/three/pixel-art/cars');
  const [body, glass] = layerBeadShares(1, 1);
  assert.ok(body > 0 && body <= .05 && glass > body && glass <= .15, `beads ${body}, ${glass}: single specks, the glass catching more`);
  assert.deepEqual(layerBeadShares(0, 1), [0, 0], 'no rain, no beads');
  assert.deepEqual(layerBeadShares(1, .4), [0, 0], 'by day none (the lamps they catch are off)');
  assert.deepEqual(layerBeadShares(NaN, NaN), [0, 0]);
  assert.ok(CARS_DEFAULTS.bulbLift > 0 && CARS_DEFAULTS.bulbLift <= 1, 'brighter bulb cells, still orange, not white');
  assert.ok(CARS_DEFAULTS.rainBeadLevel > 0 && CARS_DEFAULTS.rainBeadLevel < 1, 'pale speckles, not white stars');
  // The rear glass darker than the pixel picture's (the target's reads near black with a few sharp catches), on the
  // cabin's darker cells only: the club strip on the glass, emblem and all, keeps its own colours.
  assert.ok(LAYER_PIXEL_OPTIONS.carGlassFloor! < CAR_DEFAULTS.carGlassFloor && LAYER_PIXEL_OPTIONS.carGlassKeep! < CAR_DEFAULTS.carGlassKeep);
  assert.ok(LAYER_PIXEL_OPTIONS.carGlassMax! < CAR_DEFAULTS.carGlassMax);
  // The approved parts stay: the export only lifts the lens's bulb cells and adds beads on body (feature 0) and glass (3),
  // never on a marked cell (ink, the roof emblem, the glass's own catches and rain) nor on the glass's lighter cells.
  const source = (await import('node:fs')).readFileSync(new URL('../src/game/three/real/car-layer.ts', import.meta.url), 'utf8');
  assert.ok(source.includes('if (id > 0 && artCarFeature(cell) == 1 && layerBeads.w > 0.) {'));
  assert.ok(source.includes('bool drawn = marked.r > .5 || marked.g > .3 || marked.b > .5;'));
  assert.ok(source.includes('float share = drawn ? 0. : feature == 3 ? (dot(display, vec3(.2126, .7152, .0722)) < .25 ? layerBeads.y : 0.)'));
  assert.ok(source.includes(': feature == 0 && n.y > .55 ? layerBeads.x : 0.;'));
  assert.ok(source.includes('dot(d, d) < .25 * size * size'), 'one cell per bead');
});

test('the layer draws its objects\' cells: a box or a figure bounds what shows of it, cut at the near plane (critique 2 F3)', async () => {
  const { addBoxBounds, addSphereBounds, clipRowLengths, INHABITANT_REACH } = await import('../src/game/three/real/car-layer');
  const { SPRITE_CELL, SPRITE_PIXELS_PER_METRE } = await import('../src/game/three/period-city/street-sprites');
  const camera = new THREE.PerspectiveCamera(60, 16 / 9, .1, 500);
  camera.position.set(.3, 1.4, 2); camera.lookAt(0, .5, -6); camera.updateMatrixWorld();
  const clip = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  /** Every sampled point in front of the near plane lands inside `bounds` (NDC); returns how many did. */
  const holds = (bounds: THREE.Box2, sample: () => THREE.Vector3) => {
    let shown = 0;
    for (let i = 0; i < 4000; i++) {
      const p = new THREE.Vector4().copy(sample() as unknown as THREE.Vector4).setW(1).applyMatrix4(clip);
      if (p.z + p.w < 0) continue;
      shown++;
      const x = p.x / p.w, y = p.y / p.w;
      assert.ok(x >= bounds.min.x - 1e-9 && x <= bounds.max.x + 1e-9 && y >= bounds.min.y - 1e-9 && y <= bounds.max.y + 1e-9,
        `a shown point (${x.toFixed(3)}, ${y.toFixed(3)}) outside the bounds`);
    }
    return shown;
  };
  const inBox = (box: THREE.Box3) => () => new THREE.Vector3(THREE.MathUtils.lerp(box.min.x, box.max.x, random()),
    THREE.MathUtils.lerp(box.min.y, box.max.y, random()), THREE.MathUtils.lerp(box.min.z, box.max.z, random()));
  // A car ahead, a car beside the camera (through the near plane), one behind it.
  const ahead = new THREE.Box3(new THREE.Vector3(-.9, 0, -9), new THREE.Vector3(.9, 1.3, -5));
  const beside = new THREE.Box3(new THREE.Vector3(.6, 0, -1), new THREE.Vector3(2.4, 1.3, 3.5));
  const behind = new THREE.Box3(new THREE.Vector3(-1, 0, 4), new THREE.Vector3(1, 1.3, 8));
  const bounds = new THREE.Box2();
  addBoxBounds(bounds.makeEmpty(), ahead, clip);
  assert.ok(holds(bounds, inBox(ahead)) === 4000 && bounds.max.x - bounds.min.x < 1, 'a car ahead: its corners bound it');
  addBoxBounds(bounds.makeEmpty(), beside, clip);
  assert.ok(holds(bounds, inBox(beside)) > 500 && Number.isFinite(bounds.max.x) && bounds.max.x > 1, 'a car through the near plane reaches off the grid');
  addBoxBounds(bounds.makeEmpty(), behind, clip);
  assert.ok(bounds.isEmpty(), 'nothing of a car behind the camera');
  // Figures: spheres ahead, through the near plane, behind.
  const rows = clipRowLengths(clip, new THREE.Vector4());
  for (const [centre, radius, shows] of [[new THREE.Vector3(-3, 1.2, -12), 2.1, true], [new THREE.Vector3(-1.6, 1.2, 1.5), 2.1, true],
    [new THREE.Vector3(0, 1.2, 9), 2.1, false]] as const) {
    addSphereBounds(bounds.makeEmpty(), clip, rows, centre.x, centre.y, centre.z, radius);
    const onSphere = () => new THREE.Vector3().randomDirection().multiplyScalar(radius * Math.cbrt(random())).add(centre);
    if (shows) assert.ok(holds(bounds, onSphere) > 0 && !bounds.isEmpty());
    else assert.ok(bounds.isEmpty() && holds(bounds, onSphere) === 0);
  }
  // The street people's quads fit the reach: 2.2 m tall at their largest scale, up to 1.33 times as wide, swaying .08.
  const tall = SPRITE_CELL.height / SPRITE_PIXELS_PER_METRE * 1.05, half = tall * 2 * SPRITE_CELL.width / SPRITE_CELL.height / 2 + .08 * tall;
  for (const [x, y] of [[half, tall], [half, 0], [0, tall]]) assert.ok(Math.hypot(x, y - INHABITANT_REACH.up) <= INHABITANT_REACH.radius);
});

test('the layer draws the tiles its objects touched in this frame and the two before, as few rectangles (critique 2 F3)', async () => {
  const { LayerTiles } = await import('../src/game/three/real/car-layer');
  const tiles = new LayerTiles(), LAYER_TILE = 16;
  tiles.resize(836, 471, LAYER_TILE);
  assert.equal(tiles.cols, Math.ceil(836 / LAYER_TILE)); assert.equal(tiles.rows, Math.ceil(471 / LAYER_TILE));
  let seed = 3;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const history: Set<number>[] = [];
  /** One frame: random objects' cells marked; returns what it draws (null: every cell). */
  const frame = (enabled = true) => {
    tiles.begin();
    const marked = new Set<number>();
    for (let k = 0; k < 1 + Math.floor(random() * 6); k++) {
      const x0 = Math.floor(random() * 900) - 30, y0 = Math.floor(random() * 520) - 30;
      const x1 = x0 + Math.floor(random() * 120), y1 = y0 + Math.floor(random() * 80);
      tiles.mark(x0, y0, x1, y1);
      for (let r = Math.max(0, Math.floor(y0 / LAYER_TILE)); r < Math.min(tiles.rows, Math.ceil(y1 / LAYER_TILE)); r++)
        for (let c = Math.max(0, Math.floor(x0 / LAYER_TILE)); c < Math.min(tiles.cols, Math.ceil(x1 / LAYER_TILE)); c++) marked.add(r * tiles.cols + c);
    }
    history.unshift(marked);
    return tiles.finish(enabled);
  };
  /** The tiles the frame's rectangles cover, each once, ends on tile edges or the grid's. */
  const covered = () => {
    const seen = new Set<number>();
    for (let i = 0; i < tiles.count; i++) {
      const [x0, y0, x1, y1] = tiles.quads.subarray(i * 4, i * 4 + 4);
      assert.ok(x0! % LAYER_TILE === 0 && y0! % LAYER_TILE === 0 && (x1! % LAYER_TILE === 0 || x1 === 836) && (y1! % LAYER_TILE === 0 || y1 === 471));
      for (let y = y0!; y < y1!; y += LAYER_TILE) for (let x = x0!; x < x1!; x += LAYER_TILE) {
        const tile = Math.floor(y / LAYER_TILE) * tiles.cols + Math.floor(x / LAYER_TILE);
        assert.ok(!seen.has(tile), 'a tile drawn twice'); seen.add(tile);
      }
    }
    return seen;
  };
  assert.equal(frame(), false, 'first frame: every cell'); assert.equal(frame(), false, 'second: every cell');
  for (let f = 0; f < 40; f++) {
    const enabled = f % 7 !== 3;
    const some = frame(enabled);
    const union = new Set([...history[0]!, ...history[1]!, ...history[2]!]);
    if (!enabled) { assert.equal(some, false); continue; }
    if (union.size === tiles.cols * tiles.rows) { assert.equal(some, false); continue; }
    assert.ok(some);
    assert.deepEqual([...covered()].sort((a, b) => a - b), [...union].sort((a, b) => a - b), `frame ${f}: the last three frames' tiles`);
    assert.ok(tiles.count <= union.size);
    const [bx, by, bw, bh] = tiles.bounds.toArray();
    for (let i = 0; i < tiles.count; i++) {
      const [x0, y0, x1, y1] = tiles.quads.subarray(i * 4, i * 4 + 4);
      assert.ok(x0! >= bx && y0! >= by && x1! <= bx + bw && y1! <= by + bh);
    }
  }
  // Objects that cannot be bounded, a reset: every cell, until two frames are known again.
  tiles.begin(); tiles.markAll(); assert.equal(tiles.finish(true), false);
  tiles.forget(); assert.equal(frame(), false); assert.equal(frame(), false);
});

/** A renderer that records nothing: enough to build a pixel-art pass or a car layer in Node (the finish-pass tests' pattern). */
function stubRenderer(): THREE.WebGLRenderer {
  const noop = () => {};
  return {
    capabilities: { maxSamples: 4 }, xr: { enabled: false }, toneMappingExposure: 1, toneMapping: THREE.NeutralToneMapping,
    getRenderTarget: () => null, setRenderTarget: noop, getDrawingBufferSize: (size: THREE.Vector2) => size.set(1672, 941),
    getPixelRatio: () => 1, setDrawingBufferSize: noop, getActiveCubeFace: () => 0, getActiveMipmapLevel: () => 0,
    getScissorTest: () => false, setScissorTest: noop, getViewport: noop, setViewport: noop, getScissor: noop, setScissor: noop,
    getClearAlpha: () => 0, getClearColor: noop, setClearColor: noop, clear: noop, async compileAsync() {}, render: noop,
  } as unknown as THREE.WebGLRenderer;
}

test('a disposed car layer leaves no inspection handle behind: the last real scene is not kept (Codex review 3 #5)', async () => {
  const { createCarLayer } = await import('../src/game/three/real/car-layer');
  const global = globalThis as { window?: unknown };
  const had = 'window' in global, saved = global.window;
  const page: { __soraCarLayer?: { layer: unknown } } = {};
  global.window = page;
  try {
    const first = createCarLayer(stubRenderer());
    assert.equal(page.__soraCarLayer?.layer, first, 'captures inspect the live layer');
    // A new real world is built before the old one is released: the old one's dispose leaves the new handle.
    const second = createCarLayer(stubRenderer());
    first.dispose();
    assert.equal(page.__soraCarLayer?.layer, second);
    // A switch to pixel or clean releases the last real world: nothing of it stays reachable from the page.
    second.dispose();
    assert.equal(page.__soraCarLayer, undefined);
  } finally {
    if (had) global.window = saved; else delete global.window;
  }
});

test('the old pictures allocate and upload none of the real cars\' extra room (Codex review 3 #12)', async () => {
  const { createPixelArtPass, LAYER_MAX_QUADS } = await import('../src/game/three/pixel-art/pass');
  const { TailStreaks } = await import('../src/game/three/tail-streaks');
  const { getPicture, setPicture } = await import('../src/game/three/graphics');
  // The layer mode's tile rectangles (two triangles of clip-space positions and uvs per rectangle), counted as the pass
  // is built: only a car layer's pass holds them.
  const tileLengths = new Set([LAYER_MAX_QUADS * 6 * 3, LAYER_MAX_QUADS * 6 * 2]);
  const tileBytes = (build: () => unknown) => {
    const original = globalThis.Float32Array;
    let bytes = 0;
    globalThis.Float32Array = new Proxy(original, {
      construct(target, args: unknown[]) {
        const array = Reflect.construct(target, args) as Float32Array;
        if (tileLengths.has(array.length)) bytes += array.byteLength;
        return array;
      },
    });
    try { build(); } finally { globalThis.Float32Array = original; }
    return bytes;
  };
  const layerMode = { grid: (w: number, h: number) => carLayerGrid(w, h), cells: () => null };
  assert.equal(tileBytes(() => createPixelArtPass(stubRenderer()).dispose()), 0, 'the pixel picture\'s pass holds no tile buffers');
  assert.equal(tileBytes(() => createPixelArtPass(stubRenderer(), layerMode).dispose()), LAYER_MAX_QUADS * 6 * 5 * 4, 'a car layer\'s pass does');
  // The wet tail streaks' instance matrices, uploaded every frame: master's 16 in the old pictures (1,024 bytes), room
  // for the head lamps' reflections too in the real picture.
  const before = getPicture();
  try {
    for (const [picture, bytes] of [['pixel', 1024], ['clean', 1024], ['real', 2048]] as const) {
      setPicture(picture);
      const streaks = new TailStreaks(16);
      assert.equal(streaks.mesh.instanceMatrix.array.byteLength, bytes, picture);
      streaks.dispose();
    }
  } finally { setPicture(before); }
});

test('the tail lamps light up gradually in twilight, leaving room for brighter brake lights', () => {
  assert.equal(vehicleLampLevel(1), 0);
  assert.equal(vehicleLampLevel(0), 1);
  assert.equal(vehicleLampLevel(NaN), 0);
  const dawn = vehicleLampLevel(1,1);
  assert.ok(dawn > vehicleLampLevel(1,.5) && dawn < 1);
  assert.equal(vehicleLampLevel(0,1),1, 'the dawn blend never dims the lamps at night');
  assert.equal(vehicleLampLevel(1,NaN),0);
  assert.ok(lampRadiance(dawn,1) > lampRadiance(dawn,0));
  const atDusk = vehicleLampLevel(.55);
  assert.ok(atDusk > 0 && atDusk < vehicleLampLevel(.4));
  assert.ok(lampRadiance(atDusk, 0) > lampRadiance(0, 0));
  assert.ok(lampRadiance(atDusk, 1) > lampRadiance(atDusk, 0));
});
