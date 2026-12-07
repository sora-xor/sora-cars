import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test, { type TestContext } from 'node:test';
import * as THREE from 'three';
import type { CarModel } from '../src/game/three/car';
import { CAR_DEFAULTS } from '../src/game/three/pixel-art/cars';
import { pixelArtGrid } from '../src/game/three/pixel-art/grid';
import { PIXEL_PALETTE } from '../src/game/three/pixel-art/palette';
import { createSharedUniforms, type PixelArtFrame } from '../src/game/three/pixel-art/stages';
import { createSurfaces, MAX_MOVERS, packCarGroundYaw, SURFACE_DEFAULTS } from '../src/game/three/pixel-art/surfaces';
import { TAIL_REFLECT, tailBrake, tailFacingFade, TailStreaks } from '../src/game/three/tail-streaks';
import { stockBuild, validateCarBuild } from '../src/game/car-builds';
import { createCrashEffects } from '../src/game/three/crash-effects';
import { createDrivingEffects, PUFF_SLOTS, SPRAY, sprayInterval } from '../src/game/three/driving-effects';
import { BOOST_FLAME, carMaterials, createPeriodCar, flameColours, flamePulse, RIM_FINISH, setFlamePaint, setRimFinish } from '../src/game/three/period-cars/model';

const source = (path: string) => readFile(new URL('../src/' + path, import.meta.url), 'utf8');

/** The surface stages with captured draws (as tests/finish-pass-r24-road.test.ts), plus a car in the mover slots. */
function roadFrame(t: TestContext) {
  const shared = createSharedUniforms();
  const surfaces = createSurfaces(shared, PIXEL_PALETTE, {
    exposure: { value: 1 }, lutWeights: { value: new THREE.Vector2() }, band: { paletteFull: { value: 1 } },
  });
  const image = new THREE.WebGLRenderTarget(1, 1);
  const scene = new THREE.Scene(), car = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.3, 4.2).translate(0, .65, .1), new THREE.MeshBasicMaterial());
  car.add(body);
  scene.add(car);
  t.after(() => {
    for (const stage of Object.values(surfaces.stages)) stage.dispose();
    image.dispose(); body.geometry.dispose(); body.material.dispose();
  });
  const draws: { material: THREE.RawShaderMaterial; target: THREE.WebGLRenderTarget | null }[] = [];
  const frame = {
    renderer: {} as THREE.WebGLRenderer, scene, camera: new THREE.PerspectiveCamera(),
    grid: pixelArtGrid(960, 540), time: 0, targets: {} as PixelArtFrame['targets'], uniforms: shared,
    draw(material, target) { draws.push({ material, target }); },
    beginImageWrite: () => image, endImageWrite() {},
  } satisfies PixelArtFrame;
  surfaces.setWetness(.9, 0);
  surfaces.setNight(1);
  surfaces.setMovers([car]);
  function render() {
    scene.updateMatrixWorld(true);
    draws.length = 0;
    for (const stage of [surfaces.stages.surface, surfaces.stages.reflect, surfaces.stages.sparkle]) {
      if (stage.enabled) {
        stage.beginFrame?.(frame);
        stage.render(frame);
      }
    }
    frame.time += 1 / 60;
  }
  function composite() {
    const draw = draws.find(d => d.material.name === 'SORA pixel-art wet composite');
    assert.ok(draw, 'missing wet composite draw');
    return draw.material;
  }
  return { surfaces, render, composite, car };
}

/** Declared non-sampler fragment uniform vectors (the same count as tests/finish-pass-r24-road.test.ts). */
function fragmentVectors(fragment: string) {
  const text = fragment.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '');
  const constants = new Map([...text.matchAll(/\bconst\s+int\s+(\w+)\s*=\s*(\d+)\s*;/g)].map(m => [m[1], Number(m[2])]));
  let total = 0;
  for (const [, type, declarations] of text.matchAll(/\buniform\s+(?:(?:lowp|mediump|highp)\s+)?(\w+)\s+([^;]+);/g)) {
    if (type!.includes('sampler')) continue;
    const columns = /^mat([234])(?:x[234])?$/.exec(type!)?.[1];
    for (const declarator of declarations!.split(',')) {
      const extent = /^\s*\w+\s*(?:\[\s*(\w+)\s*\])?\s*$/.exec(declarator)?.[1];
      total += Number(columns ?? 1) * (extent ? Number(extent) || constants.get(extent)! : 1);
    }
  }
  return total;
}

test('round twenty-five (cars): the kept changes default on, and each has an off value', () => {
  assert.equal(CAR_DEFAULTS.carTailReflect, 1);
  const d = SURFACE_DEFAULTS;
  assert.equal(d.carGround, 1);
  assert.ok(d.carGroundCore > 0 && d.carGroundCore < d.carGroundRim && d.carGroundRim < 1);
  assert.ok(d.carGroundReach > .1 && d.carGroundReach <= 1 && d.carGroundMirror > .8 && d.carGroundMirror <= 1.6);
  // The shoulder strokes are built but off by default (they spread the traced columns' blink over the road in motion).
  assert.equal(d.wetFineShoulder, 0);
  assert.equal(CAR_DEFAULTS.carFxSpray, 0, 'spray is off by default (strobing discs in motion)');
  // The cap stays between the painted ramp's first and second tones (0.08, 0.24 exposed): mid values, not streaks.
  assert.ok(d.wetFineShoulderCap > .08 && d.wetFineShoulderCap < .24);
  assert.ok(d.wetFineShoulderDuty > .2 && d.wetFineShoulderDuty < .8, 'dark intervals stay between the strokes');
});

test('round twenty-five (cars): a tail reflection fades out as the rear lens turns from the camera', () => {
  assert.equal(tailFacingFade(-1), 0);
  assert.equal(tailFacingFade(TAIL_REFLECT.facing[0]), 0);
  assert.equal(tailFacingFade(TAIL_REFLECT.facing[1]), 1);
  assert.equal(tailFacingFade(1), 1);
  let last = 0;
  for (let f = 0; f <= 1.0001; f += .02) {
    const v = tailFacingFade(f);
    assert.ok(v >= last - 1e-12 && v >= 0 && v <= 1);
    last = v;
  }
});

test('round twenty-five (cars): the lens-wide branch runs only with carTailReflect; off is round 24\'s streak', t => {
  const streaks = new TailStreaks(4);
  t.after(() => streaks.dispose());
  const material = streaks.mesh.material as THREE.MeshBasicMaterial;
  const shader = {
    uniforms: {} as Record<string, THREE.IUniform<number>>, vertexShader: 'void main() {',
    fragmentShader: 'void main() {\n#include <alphamap_fragment>',
  };
  material.onBeforeCompile(shader as never, {} as THREE.WebGLRenderer);
  assert.equal(shader.uniforms.tailLook!.value, 0);
  assert.match(shader.fragmentShader, /if \(tailLook > \.5 && tailPaint > \.5 && tailArtCell > 0\.\) \{/);
  assert.match(shader.fragmentShader, /\} else if \(tailFineWidth > 0\. && tailPaint > \.5 && tailArtCell > 0\.\) \{/);
  assert.match(shader.vertexShader, /vStreakGain = length\(instanceMatrix\[1\]\.xyz\);/);
  assert.equal(material.customProgramCacheKey(), 'sora-tail-streaks-v8');
  streaks.setLook(1); assert.equal(shader.uniforms.tailLook!.value, 1); assert.equal(streaks.look, 1);
  streaks.setLook(0); assert.equal(shader.uniforms.tailLook!.value, 0); assert.equal(streaks.look, 0);
});

test('round twenty-five (cars): facing, braking and a smoked lens scale each reflection; off keeps round 24\'s scale', t => {
  const streaks = new TailStreaks(4);
  t.after(() => streaks.dispose());
  const group = new THREE.Group();
  group.userData.tailLamp = { braking: false, smoked: false };
  const car = { group } as unknown as CarModel;
  const matrix = new THREE.Matrix4();
  // Column lengths (Matrix4.decompose reports a unit scale for a degenerate matrix).
  const first = () => {
    streaks.mesh.getMatrixAt(0, matrix);
    const e = matrix.elements;
    return new THREE.Vector3(Math.hypot(e[0]!, e[1]!, e[2]!), Math.hypot(e[4]!, e[5]!, e[6]!), Math.hypot(e[8]!, e[9]!, e[10]!));
  };
  const behind = new THREE.Vector3(0, 1.5, -6), ahead = new THREE.Vector3(0, 1.5, 6);
  streaks.update([car], 1, behind);
  assert.deepEqual(first().toArray().map(v => +v.toFixed(6)), [1, 1, 1], 'off: unit scale while cruising');
  streaks.setLook(1);
  streaks.update([car], 1, behind);
  assert.deepEqual(first().toArray().map(v => +v.toFixed(6)), [1, 1, 1]);
  group.userData.tailLamp.braking = true;
  streaks.update([car], 1, behind);
  const braking = first();
  assert.ok(Math.abs(braking.x - tailBrake.width) < 1e-6 && Math.abs(braking.z - tailBrake.length) < 1e-6);
  assert.ok(Math.abs(braking.y - TAIL_REFLECT.braking) < 1e-6, 'braking brightens through the flat plane\'s height');
  group.userData.tailLamp = { braking: false, smoked: true };
  streaks.update([car], 1, behind);
  assert.ok(Math.abs(first().y - TAIL_REFLECT.smoked) < 1e-6);
  streaks.update([car], 1, ahead);
  assert.equal(streaks.mesh.count, 0, 'a nose-on car lays no red thread');
  streaks.setLook(0);
  streaks.update([car], 1, ahead);
  assert.equal(streaks.mesh.count, 2, 'off: round 24 lays both streaks whatever the facing');
});

test('round twenty-five (cars): the world aims the tail reflections after placing the camera, and a switch is exact', async () => {
  const world = await source('game/three/world.ts'), pass = await source('game/three/pixel-art/pass.ts');
  // Only where the pass paints the wet road (the look's shader branch needs tailPaint).
  assert.ok(world.includes('return this.pixelArtActive && this.pixelArt.wetPaintActive ? this.pixelArt.carTailReflect : 0;'));
  // The look is set before the car loop's streaks, so carTailReflect 0 lays them exactly as round 24 (no frame of
  // the faded matrices after a switch), and re-laid after the camera whenever it is on or has just changed.
  // Round 26 (the real picture's one presentation weather, bb8d8c70): the streaks take realWetness, which outside the
  // real picture IS the race's road wetness (pinned below), so the pixel and clean pictures lay them exactly as before.
  // (The real picture skips this first lay-out: it lays its streaks once, after the camera, below; Codex review 1 #22.)
  assert.match(world, /this\.tailStreaks\.setLook\(this\.tailLook\(\)\);\s*(?:\/\/[^\n]*\n\s*)?if \(!isRealPicture\(\)\) this\.tailStreaks\.update\(this\.cars, realWetness, this\.camera\.position\);/);
  assert.ok(world.includes('else if (this.realActive) this.tailStreaks.update(this.cars, realWetness, this.camera.position);'));
  assert.ok(world.includes('const realRain = isRealPicture() && lightOptions.rig > 0 ? realLightState.rain : this.weather;'));
  // Round 26 LIGHT: in the real picture the road's wetness is the photograph's while the rig draws (a clear moonlit
  // night's road is dry); outside it, still the race's road wetness.
  assert.ok(world.includes('const realWetness = isRealPicture() ? Math.max(lightOptions.rig > 0 ? realLightState.wet : roadWetness, Math.min(1, 1.25 * realRain)) : roadWetness;'));
  assert.match(world, /const tailLook = this\.tailStreaks\.look;\s*this\.tailStreaks\.setLook\(this\.tailLook\(\)\);\s*if \(this\.tailStreaks\.look > 0 \|\| tailLook !== this\.tailStreaks\.look\) this\.tailStreaks\.update\(this\.cars, this\.lastRoadWetness, this\.camera\.position\);/);
  assert.ok(pass.includes('get carTailReflect() { return settings.carTailReflect; },'));
});

test('round twenty-five (cars): each car\'s footprint reaches the composite; carGround 0 and a car on its roof clear it', t => {
  const { surfaces, render, composite, car } = roadFrame(t);
  car.position.set(3, 0, -7);
  car.rotation.y = .6;
  surfaces.configure(SURFACE_DEFAULTS);
  render();
  const material = composite();
  const foot = material.uniforms.carGround!.value as THREE.Vector4[];
  assert.equal(foot.length, MAX_MOVERS);
  const centre = new THREE.Vector3(0, 0, .1).applyMatrix4(car.matrixWorld);
  assert.ok(Math.abs(foot[0]!.x - centre.x) < 1e-5 && Math.abs(foot[0]!.y - centre.z) < 1e-5);
  assert.ok(Math.abs(foot[0]!.z - .6) < 1e-5, 'yaw (at height 0)');
  // The contact height rides with the yaw in whole half metres; the shader decodes both.
  car.position.y = 12.3;
  render();
  assert.ok(Math.abs(foot[0]!.z - packCarGroundYaw(.6, 12.3)) < 1e-3);
  const level = Math.floor((foot[0]!.z + 4) / 8);
  assert.equal(level * .5, 12.5);
  assert.ok(Math.abs(foot[0]!.z - level * 8 - .6) < 1e-3);
  for (const [yaw, height] of [[Math.PI, 1300], [-Math.PI, -40], [0, 0], [2, 999.7]] as const) {
    const packed = Math.fround(packCarGroundYaw(yaw, height)), at = Math.floor((packed + 4) / 8);
    assert.ok(Math.abs(packed - at * 8 - yaw) < 5e-3, 'yaw survives float32 at ' + height + ' m');
    assert.equal(at * .5, Math.round(height * 2) / 2);
  }
  car.position.y = 0;
  const halfLength = Math.floor(foot[0]!.w) / 50, halfWidth = (foot[0]!.w % 1) * 2;
  assert.ok(Math.abs(halfLength - 2.13) < .021, 'half length ' + halfLength);
  assert.ok(Math.abs(halfWidth - .83) < 1e-4, 'half width ' + halfWidth);
  for (let i = 1; i < MAX_MOVERS; i++) assert.equal(foot[i]!.w, 0);
  surfaces.configure({ ...SURFACE_DEFAULTS, carGround: 0 });
  render();
  assert.equal(foot[0]!.w, 0);
  surfaces.configure(SURFACE_DEFAULTS);
  car.rotation.set(Math.PI, 0, 0);
  render();
  assert.equal(foot[0]!.w, 0, 'no footprint under a car on its roof');
});

test('round twenty-five (cars): settings reach the composite with finite bounds; wetFineShoulder 0 is off', t => {
  const { surfaces, render, composite } = roadFrame(t);
  surfaces.configure(SURFACE_DEFAULTS);
  render();
  const material = composite();
  const d = SURFACE_DEFAULTS;
  assert.deepEqual(material.uniforms.carGroundParams!.value.toArray(), [d.carGroundCore, d.carGroundRim, d.carGroundReach, d.carGroundMirror]);
  assert.deepEqual(material.uniforms.fineShoulder!.value.toArray(), [d.wetFineShoulder, d.wetFineShoulderCap, d.wetFineShoulderDuty, d.wetFineShoulderSky]);
  surfaces.configure({ ...d, carGroundCore: NaN, carGroundRim: 4, carGroundReach: 0, carGroundMirror: -1, wetFineShoulder: 0, wetFineShoulderCap: 9 });
  assert.deepEqual(material.uniforms.carGroundParams!.value.toArray(), [d.carGroundCore, 1, .05, 0]);
  assert.equal(material.uniforms.fineShoulder!.value.x, 0);
  assert.equal(material.uniforms.fineShoulder!.value.y, .3);
  surfaces.configure({ ...d, wetFineShoulder: .22 });
  assert.equal(material.uniforms.fineShoulder!.value.x, .22, 'the value judged in stills reaches the composite');
});

test('round twenty-five (cars): the contact shade lands before the dry return; mirrors hide only the far lights', t => {
  const { surfaces, render, composite } = roadFrame(t);
  surfaces.configure(SURFACE_DEFAULTS);
  render();
  const shader = composite().fragmentShader;
  const shade = shader.indexOf('colour *= carGroundShade;'), dry = shader.indexOf('if (fields.y <= 0.) return;');
  assert.ok(shade > 0 && dry > shade, 'dry roads get the contact shade too');
  assert.match(shader, /if \(carGroundMirror\) top = at\.y;\s*int first = bottom >> 5, last = top >> 5;/);
  assert.match(shader, /if \(lampColumnParams\.z > 0\. && emitterCount > 0 && !carGroundMirror\) \{/);
  assert.match(shader, /reflection \*= mix\(1\., carGroundShade, \.6\);\s*vec3 total = colour \* sheen \+ reflection;/);
  assert.match(shader, /if \(fineShoulder\.x > 0\.\) \{/);
  // Only the road the car stands on; bands never narrower than the cell, so they do not blink as a far car moves.
  assert.match(shader, /float level = floor\(\(car\.z \+ 4\.\) \/ 8\.\), yaw = car\.z - level \* 8\.;\s*if \(abs\(world\.y - level \* \.5\) > 1\.5\) continue;/);
  assert.match(shader, /float core = max\(\.2 \* carGroundParams\.z, foot\), rim = max\(carGroundParams\.z, core \+ foot\);/);
  const vectors = fragmentVectors(shader);
  assert.ok(vectors <= 224, 'wet composite needs ' + vectors + ' fragment uniform vectors');
  t.diagnostic('wet composite fragment uniform vectors: ' + vectors);
});

test('round twenty-five (cars): satin rims by default, the stock finish one switch away', () => {
  const rim = carMaterials(stockBuild(0, 'kakeru')).rim;
  assert.deepEqual(rim.userData.stockFinish, { metalness: .75, roughness: .3 });
  assert.equal(rim.metalness, RIM_FINISH.metalness); assert.equal(rim.roughness, RIM_FINISH.roughness);
  setRimFinish(rim, false); assert.equal(rim.metalness, .75); assert.equal(rim.roughness, .3);
  setRimFinish(rim, true); assert.equal(rim.metalness, RIM_FINISH.metalness);
  // White wheels were already satin: the finish never makes a rim more metallic or glossier.
  const white = carMaterials(validateCarBuild({ ...stockBuild(0, 'kakeru'), wheelColour: 'white' })).rim;
  assert.equal(white.metalness, .2); assert.equal(white.roughness, RIM_FINISH.roughness);
  // The detailed coupe's dark gunmetal map is lifted to silver, and comes back exactly when switched off.
  const coupe = new THREE.MeshStandardMaterial({ metalness: .8, roughness: .3 });
  coupe.userData.stockFinish = { metalness: .8, roughness: .3, color: coupe.color.clone(), lift: 3 };
  setRimFinish(coupe, true); assert.deepEqual(coupe.color.toArray(), [3, 3, 3]);
  setRimFinish(coupe, false); assert.deepEqual(coupe.color.toArray(), [1, 1, 1]); assert.equal(coupe.metalness, .8);
  const loose = new THREE.MeshStandardMaterial({ metalness: .9 });
  setRimFinish(loose, true); assert.equal(loose.metalness, .9, 'a material without a stock finish is left alone');
});

test('round twenty-five (cars): the boost flame stretches from its nozzle, white-hot at the root and blue at the tip', () => {
  const cone = new THREE.ConeGeometry(0.064, 0.38, 12, 1, true); cone.rotateX(-Math.PI / 2); cone.translate(0, 0, -0.19);
  flameColours(cone);
  const z = cone.getAttribute('position'), colour = cone.getAttribute('color');
  for (let i = 0; i < z.count; i++) {
    if (Math.abs(z.getZ(i)) < 1e-6) assert.deepEqual([colour.getX(i), colour.getY(i), colour.getZ(i)].map(v => +v.toFixed(4)), BOOST_FLAME.root.map(v => +v.toFixed(4)));
    if (Math.abs(z.getZ(i) + .38) < 1e-6) assert.deepEqual([colour.getX(i), colour.getY(i), colour.getZ(i)].map(v => +v.toFixed(4)), BOOST_FLAME.tip.map(v => +v.toFixed(4)));
  }
  assert.equal(flamePulse(3, false, true), 1);
  assert.equal(flamePulse(3, true, false), .9 + Math.sin(3 * 37) * .14, 'off: the group pulse as before');
  assert.ok(Math.abs(flamePulse(3, true, true) - BOOST_FLAME.length * (.9 + Math.sin(3 * 37) * .14)) < 1e-12);
  const material = new THREE.MeshBasicMaterial({ color: '#72d0ff' });
  setFlamePaint(material, true); assert.equal(material.vertexColors, true); assert.equal(material.color.getHexString(), 'ffffff');
  setFlamePaint(material, false); assert.equal(material.vertexColors, false); assert.equal(material.color.getHexString(), '72d0ff');
  const decals = { flag: new THREE.Texture(), emblem: new THREE.Texture(), strip: new THREE.Texture(), plate: new THREE.Texture(), number: () => new THREE.Texture() };
  const model = createPeriodCar('kakeru', stockBuild(0, 'kakeru'), decals, { dissolve: () => {}, night: () => () => {} });
  const exhaust = model.group.getObjectByName('Boost exhaust')!;
  model.setFinish!(true, true);
  model.animate(30, 0, false, true, 1);
  assert.equal(exhaust.scale.z, 1, 'painted: the group holds still, so the root stays at the nozzle');
  for (const flame of exhaust.children) assert.ok(flame.scale.z > 1);
  model.setFinish!(true, false);
  model.animate(30, 0, false, true, 1.1);
  for (const flame of exhaust.children) assert.equal(flame.scale.z, 1);
  model.dispose!();
});

test('round twenty-five (cars): spray follows the road\'s wetness and speed; carFxPaint 0 throws none', () => {
  assert.equal(sprayInterval(0, 30), Infinity);
  assert.equal(sprayInterval(1, 10), Infinity, 'too slow');
  assert.equal(sprayInterval(.55, 30), Infinity, 'a damp road throws none');
  assert.ok(Math.abs(sprayInterval(1, 30) - SPRAY.interval) < 1e-12);
  assert.ok(sprayInterval(.8, 22) > sprayInterval(1, 30));
  const scene = new THREE.Scene(), effects = createDrivingEffects(scene);
  const smoke = scene.getObjectByName('Tyre smoke in world space') as THREE.Mesh;
  const births = smoke.geometry.getAttribute('particleBirth') as THREE.InstancedBufferAttribute;
  const seeds = smoke.geometry.getAttribute('motion') as THREE.InstancedBufferAttribute;
  const cruising = [{ rearTyres: [new THREE.Vector3(.7, 0, -1.1), new THREE.Vector3(-.7, 0, -1.1)], heading: 0, speed: 28, slip: 0, braking: false, visible: true }];
  const live = () => Array.from(births.array as Float32Array).filter(b => b > -50).length;
  for (let i = 1; i <= 10; i++) effects.update(cruising, i / 30, false, false, 1);
  assert.equal(live(), 0, 'off: no spray');
  assert.equal(effects.painted, false);
  effects.setPainted(true);
  assert.equal(effects.spray, false);
  for (let i = 11; i <= 20; i++) effects.update(cruising, i / 30, false, false, 1);
  assert.equal(live(), 0, 'carFxSpray 0: painted smoke only, no spray');
  effects.setPainted(true, true);
  assert.equal(effects.spray, true);
  for (let i = 21; i <= 30; i++) effects.update(cruising, i / 30, false, false, 1);
  assert.ok(live() >= 10, 'soaked road at speed: spray behind both rear tyres');
  for (let i = 0; i < births.count; i++) if ((births.array as Float32Array)[i]! > -50) assert.ok(seeds.getW(i) < 0, 'spray carries a negative seed');
  for (let i = 31; i <= 40; i++) effects.update(cruising, i / 30, false, false, .3);
  const material = smoke.material as THREE.ShaderMaterial;
  assert.equal(material.uniforms.painted!.value, 1);
  assert.match(material.fragmentShader, /if \(painted > 0\.5\) \{/);
  assert.match(material.vertexShader, /if \(painted > 0\.5 && seed < 0\.0\) \{/);
  // Spray in flight when the switch goes off is clipped by the soft-puff path.
  assert.match(material.vertexShader, /if\(age < 0\.0 \|\| age > 1\.45\) gl_Position = vec4\(2\.0, 2\.0, 2\.0, 1\.0\);\s*\/\/[^\n]*\n\s*if\(seed < 0\.0\) gl_Position = vec4\(2\.0, 2\.0, 2\.0, 1\.0\);/);
  effects.dispose();
});

test('round twenty-five (cars): smoke keeps round 24\'s slots and seeds; spray has its own ring and stays near the camera', () => {
  const scene = new THREE.Scene(), effects = createDrivingEffects(scene);
  const smoke = scene.getObjectByName('Tyre smoke in world space') as THREE.Mesh;
  const geometry = smoke.geometry as THREE.InstancedBufferGeometry;
  const births = geometry.getAttribute('particleBirth') as THREE.InstancedBufferAttribute;
  const motion = geometry.getAttribute('motion') as THREE.InstancedBufferAttribute;
  assert.equal(geometry.instanceCount, PUFF_SLOTS.smoke + PUFF_SLOTS.spray);
  const drifting = [{ rearTyres: [new THREE.Vector3(.7, 0, -1.1), new THREE.Vector3(-.7, 0, -1.1)], heading: 0, speed: 26, slip: .3, braking: false, visible: true }];
  // Off, on a dry road: 180 frames of drift smoke wrap round 24's 96-slot ring with its seeds.
  for (let i = 1; i <= 180; i++) {
    drifting[0]!.rearTyres.forEach(t => { t.z += .8; });
    effects.update(drifting, i / 30, false, false, 0);
  }
  const array = births.array as Float32Array;
  for (let i = 0; i < births.count; i++) {
    if (i >= PUFF_SLOTS.smoke) { assert.equal(array[i], -100, 'off: no slot past round 24\'s ring'); continue; }
    if (array[i]! > -50) assert.ok(Math.abs(motion.getW(i) - i * 2.39996) < 1e-3, 'round 24\'s seed in slot ' + i);
  }
  assert.ok(array.slice(0, PUFF_SLOTS.smoke).every(b => b > -50), 'the smoke ring wrapped');
  // Painted, on a soaked road at speed: spray lands only in its own ring (negative seeds); no smoke on the wet road.
  effects.setPainted(true, true);
  const smokeBefore = Array.from(array.slice(0, PUFF_SLOTS.smoke));
  const cruising = [{ ...drifting[0]!, slip: 0 }];
  const eye = { x: 0, z: cruising[0]!.rearTyres[0]!.z - 6 };
  for (let i = 181; i <= 200; i++) effects.update(cruising, i / 30, false, false, 1, eye);
  assert.deepEqual(Array.from(array.slice(0, PUFF_SLOTS.smoke)), smokeBefore);
  const spray = Array.from(array.slice(PUFF_SLOTS.smoke)).filter(b => b > -50).length;
  assert.ok(spray >= 10, 'spray ' + spray);
  for (let i = PUFF_SLOTS.smoke; i < births.count; i++) if (array[i]! > -50) assert.ok(motion.getW(i) < 0);
  // A car beyond SPRAY.reach of the camera throws none.
  effects.reset();
  for (let i = 1; i <= 20; i++) effects.update(cruising, 10 + i / 30, false, false, 1, { x: SPRAY.reach + 5, z: eye.z });
  assert.equal(Array.from(array).filter(b => b > -50).length, 0);
  effects.dispose();
});

test('round twenty-five (cars): sparks taper and engine smoke is painted only with carFxPaint', () => {
  const scene = new THREE.Scene(), crash = createCrashEffects(scene);
  const sparks = scene.getObjectByName('Crash sparks') as THREE.Mesh, smoke = scene.getObjectByName('Engine smoke') as THREE.Mesh;
  const sparkMaterial = sparks.material as THREE.ShaderMaterial, smokeMaterial = smoke.material as THREE.ShaderMaterial;
  assert.equal(sparkMaterial.uniforms.painted!.value, 0);
  assert.equal(sparkMaterial.uniforms.painted, smokeMaterial.uniforms.painted);
  crash.setPainted(true); assert.equal(sparkMaterial.uniforms.painted!.value, 1);
  crash.setPainted(false); assert.equal(sparkMaterial.uniforms.painted!.value, 0);
  assert.match(sparkMaterial.vertexShader, /\} else view\.xy \+= side \* position\.x \* 0\.11;/);
  assert.match(smokeMaterial.fragmentShader, /paintedPuff\(p, vSeed/);
  crash.dispose();
});

test('round twenty-five (cars): the world passes wetness to the effects and the finish to every car', async () => {
  const world = await source('game/three/world.ts');
  assert.ok(world.includes('this.effects.setPainted(this.pixelArtActive && this.pixelArt.carFxPaint > 0, this.pixelArt.carFxSpray > 0);'));
  // Round 26 (bb8d8c70): the effects take max(realWetness, realRain), which outside the real picture are the race's
  // road wetness and weather (realRain = this.weather, realWetness = roadWetness there), so the pixel and clean
  // pictures' spray and effects are exactly as before.
  assert.ok(world.includes('}), time, wet, this.reduced.matches, Math.max(realWetness, realRain), this.camera.position);'));
  assert.ok(world.includes('const realRain = isRealPicture() && lightOptions.rig > 0 ? realLightState.rain : this.weather;'));
  // Round 26 LIGHT: in the real picture the road's wetness is the photograph's while the rig draws (a clear moonlit
  // night's road is dry); outside it, still the race's road wetness.
  assert.ok(world.includes('const realWetness = isRealPicture() ? Math.max(lightOptions.rig > 0 ? realLightState.wet : roadWetness, Math.min(1, 1.25 * realRain)) : roadWetness;'));
  assert.ok(world.includes('this.crash.setPainted(this.pixelArtActive && this.pixelArt.carFxPaint > 0);'));
  assert.ok(world.includes('model.setFinish?.(!this.pixelArtActive || this.pixelArt.carWheelFinish > 0, this.pixelArtActive && this.pixelArt.carFxPaint > 0);'));
  assert.equal(CAR_DEFAULTS.carWheelFinish, 1); assert.equal(CAR_DEFAULTS.carFxPaint, 1);
});
