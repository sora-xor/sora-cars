import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test, { type TestContext } from 'node:test';
import * as THREE from 'three';
import type { CarModel } from '../src/game/three/car';
import { CAR_DEFAULTS } from '../src/game/three/pixel-art/cars';
import { pixelArtGrid } from '../src/game/three/pixel-art/grid';
import { PIXEL_PALETTE } from '../src/game/three/pixel-art/palette';
import { createSharedUniforms, type PixelArtFrame } from '../src/game/three/pixel-art/stages';
import { createSurfaces, MAX_MOVERS, SURFACE_DEFAULTS } from '../src/game/three/pixel-art/surfaces';
import { TAIL_REFLECT, tailBrake, tailFacingFade, TailStreaks } from '../src/game/three/tail-streaks';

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
  assert.ok(d.wetFineShoulder > 0 && d.wetFineShoulder <= .5);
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
  assert.ok(first().x < 1e-6 && first().z < 1e-6, 'a nose-on car lays no red thread');
});

test('round twenty-five (cars): the world aims the tail reflections after placing the camera', async () => {
  const world = await source('game/three/world.ts'), pass = await source('game/three/pixel-art/pass.ts');
  assert.ok(world.includes('this.tailStreaks.setLook(this.pixelArtActive ? this.pixelArt.carTailReflect : 0);'));
  assert.ok(world.includes('if (this.tailStreaks.look > 0) this.tailStreaks.update(this.cars, this.lastRoadWetness, this.camera.position);'));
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
  assert.ok(Math.abs(foot[0]!.z - .6) < 1e-5, 'yaw');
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
  const vectors = fragmentVectors(shader);
  assert.ok(vectors <= 224, 'wet composite needs ' + vectors + ' fragment uniform vectors');
  t.diagnostic('wet composite fragment uniform vectors: ' + vectors);
});
