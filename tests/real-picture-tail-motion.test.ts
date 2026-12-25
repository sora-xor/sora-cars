import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import * as THREE from 'three';
import { launchChromium } from '../scripts/lib/browser-launch.mjs';
import type { CarModel } from '../src/game/three/car';
import { getPicture, setPicture } from '../src/game/three/graphics';
import { carLayerInputs, carsOptions, lampRadiance } from '../src/game/three/real/car-layer';
import { lateSurface } from '../src/game/three/real/late';
import { TailStreaks, realStreakGain } from '../src/game/three/tail-streaks';

/** `optics` 0: the painted columns (cars.streakOptics 0), 1: the lens's image in the water (the default). */
function setup(t: TestContext, optics = 0) {
  const picture = getPicture(), level = carLayerInputs.lampLevel, model = carsOptions.streakOptics;
  carsOptions.streakOptics = optics;
  setPicture('real');
  carLayerInputs.lampLevel = 1;
  const tracks = new TailStreaks(4);
  t.after(() => { tracks.dispose(); setPicture(picture); carLayerInputs.lampLevel = level; carsOptions.streakOptics = model; });
  return tracks;
}

function checkPair(tracks: TailStreaks, camera: THREE.Vector3, expected: THREE.Vector3) {
  assert.equal(tracks.mesh.count, 2);
  const travel = tracks.mesh.geometry.getAttribute('streakTravel');
  const matrix = new THREE.Matrix4();
  for (let i = 0; i < 2; ++i) {
    tracks.mesh.getMatrixAt(i, matrix);
    const across = new THREE.Vector3().setFromMatrixColumn(matrix, 0).normalize();
    const start = new THREE.Vector3().setFromMatrixPosition(matrix);
    const lens = new THREE.Vector3().fromBufferAttribute(tracks.mesh.geometry.getAttribute('streakLens'), i);
    assert.ok(Math.abs(lens.sub(start).dot(across)) < 1e-5);
    assert.ok(Math.abs(camera.clone().sub(start).dot(across)) < 1e-5);
    assert.ok(Math.abs(travel.getX(i) - expected.x) < 1e-5 && Math.abs(travel.getY(i) - expected.z) < 1e-5);
  }
}

test('each wet track passes through its own reflected lens during a slide on a slope', t => {
  const tracks = setup(t);
  const car = (): CarModel => ({ group: new THREE.Group(), setAppearance() {}, setOpacity() {}, animate() {} });
  const hidden = car(), rival = car(), { group } = rival;
  hidden.group.visible = false;
  group.rotation.set(.08, .37, 0, 'YXZ');
  const camera = new THREE.Vector3(-2, 2, -10);
  const motion = { speed: 36, slip: .24, braking: true };
  tracks.setMotion([{ speed: 8 }, motion]);
  tracks.update([hidden, rival], 1, camera);
  const expected = new THREE.Vector3(-Math.sin(.24), 0, Math.cos(.24)).applyQuaternion(group.quaternion).multiplyScalar(.6);
  checkPair(tracks, camera, expected);
  const matrix = new THREE.Matrix4();
  for (let i = 0; i < 2; ++i) {
    tracks.mesh.getMatrixAt(i, matrix);
    assert.ok(Math.abs(new THREE.Vector3().setFromMatrixColumn(matrix, 1).length() - realStreakGain(1, true, false)) < 1e-5);
  }
  motion.speed = NaN;
  motion.braking = false;
  tracks.update([hidden, rival], 1, camera);
  checkPair(tracks, camera, new THREE.Vector3());
  tracks.mesh.getMatrixAt(0, matrix);
  assert.ok(Math.abs(new THREE.Vector3().setFromMatrixColumn(matrix, 1).length() - realStreakGain(1, false, false)) < 1e-5);
});

test('headlights follow the moving lamps seen from a low oblique angle, including on a bank', t => {
  const tracks = setup(t), group = new THREE.Group();
  group.position.set(-15, 3, 60);
  group.rotation.set(.08, -.33, .15, 'YXZ');
  const car: CarModel = { group, setAppearance() {}, setOpacity() {}, animate() {} };
  const camera = new THREE.Vector3(-2.4, .52, 5.7).applyQuaternion(group.quaternion).add(group.position);
  tracks.setMotion([{ speed: 42, slip: -.21 }]);
  tracks.update([car], 1, camera);
  const expected = new THREE.Vector3(Math.sin(.21), 0, Math.cos(.21)).applyQuaternion(group.quaternion).multiplyScalar(.7);
  checkPair(tracks, camera, expected);
});

async function measure(t: TestContext, optics: number) {
  // Draw the production fragment on a planar strip with a uniform film. This
  // isolates the optical response from the random stones and passing spray.
  const tracks = setup(t, optics);
  const shader = {
    vertexShader: 'void main() {}', uniforms: {},
    fragmentShader: 'void main() { vec4 diffuseColor = vec4(1.);\n#include <alphamap_fragment>\n}',
  } as unknown as THREE.WebGLProgramParametersWithUniforms;
  (tracks.mesh.material as THREE.Material).onBeforeCompile(shader, {} as THREE.WebGLRenderer);
  assert.equal(shader.uniforms.streakSurface, lateSurface.image);
  assert.equal(shader.uniforms.streakSurfaceActive, lateSurface.active);
  for (const [name, uniform] of Object.entries(tracks.tyreWater.streakUniforms)) {
    assert.equal(shader.uniforms[name], uniform, name);
  }
  tracks.update([], 1, new THREE.Vector3());
  const uniforms: Record<string, number[]> = {};
  for (const [key, { value }] of Object.entries(shader.uniforms)) {
    if (key.startsWith('tail')) uniforms[key] = typeof value === 'number' ? [value] : value.toArray();
  }
  const browser = await launchChromium({ headless: true });
  t.after(() => browser.close());
  const page = await browser.newPage();
  return page.evaluate(({ fragment, uniforms, tail, brake }) => {
    const canvas = document.createElement('canvas');
    const w = canvas.width = 64, h = canvas.height = 256;
    const gl = canvas.getContext('webgl2', { antialias: false })!;
    // The low-camera reflection exceeds 1.0 across half a metre of clear
    // water. On the canvas all of those samples tie for the brightest red.
    if (!gl.getExtension('EXT_color_buffer_float')) throw Error('HDR target unavailable');
    gl.bindFramebuffer(gl.FRAMEBUFFER, gl.createFramebuffer());
    const hdr = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, hdr);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.RGBA32F, w, h);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, hdr);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw Error('Incomplete HDR target');
    const program = gl.createProgram()!;
    for (const [type, source] of [
      [gl.VERTEX_SHADER, `
        uniform vec2 travel;
        out vec2 vStreak, vStreakWorld, vStreakTravel;
        out vec3 vStreakPos, vStreakNear, vStreakUp, vStreakSide, vStreakStart;
        out vec4 vStreakLens;
        out float vStreakGain;
        uniform float gain, crossfall; uniform vec3 cameraPosition;
        void main() {
          vStreak = vec2(gl_VertexID & 1, gl_VertexID >> 1);
          vStreakStart = vec3(0., .02, .9);
          vStreakUp = vec3(0., 1., 0.);
          vStreakSide = vec3(1., 0., 0.);
          vStreakPos = vStreakStart + vec3((vStreak.x - .5) * .94, 0., -vStreak.y * 7.9);
          vStreakPos.y += crossfall * vStreakPos.x;
          vStreakNear = vStreakPos - cameraPosition;
          vStreakLens = vec4(0., .75, 0., .17);
          vStreakWorld = vStreakPos.xz;
          vStreakTravel = travel;
          vStreakGain = gain;
          gl_Position = vec4(vStreak * 2. - 1., 0., 1.);
        }`],
      [gl.FRAGMENT_SHADER, `#define varying in
        #define USE_COLOR
        #define gl_FragColor result
        out vec4 result;
        uniform vec3 cameraPosition, vColor;
        const float opacity = .25;
        ${fragment}`],
    ] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, '#version 300 es\nprecision highp float;\n' + source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader)!);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program)!);
    gl.useProgram(program);
    const { u } = { u(name: string) { return gl.getUniformLocation(program, name); } };
    for (const [name, a] of Object.entries(uniforms)) {
      if (a.length === 4) gl.uniform4fv(u(name), a);
      else if (a.length === 2) gl.uniform2fv(u(name), a);
      else gl.uniform1fv(u(name), a);
    }
    gl.uniform1f(u('soraRealMotion'), 1);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([131, 128, 128, 128]));
    const { draw } = { draw(braking: boolean, speed: number, height = 2.5, head = 0, lateral = 0) {
      gl.uniform3f(u('cameraPosition'), 0, height, -10);
      gl.uniform2f(u('travel'), lateral / 60, speed / 60);
      gl.uniform2f(u('soraRealTravel'), 0, speed / 30);
      gl.uniform1f(u('gain'), braking ? brake : tail);
      gl.uniform3f(u('vColor'), 1, braking ? -1 : head, 1);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      const pixels = new Float32Array(w * h * 4);
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.FLOAT, pixels);
      let red = 0, green = 0, blue = 0, firstMoment = 0, across = 0, peak = 0;
      const rows = new Float64Array(h);
      for (let i = 0; i < pixels.length; i += 4) {
        const row = Math.floor(i / (w * 4));
        red += pixels[i]!; green += pixels[i + 1]!; blue += pixels[i + 2]!;
        firstMoment += pixels[i]! * row;
        across += pixels[i]! * (i / 4 % w + .5 - w / 2);
        rows[row] = rows[row]! + pixels[i]!;
      }
      // Peak radiance locates the reflected filament. Integrating across
      // the whole row would bias it towards the wider end of the footprint.
      const centre = (w / 2) * 4;
      for (let i = 1; i < h; i++) if (pixels[i * w * 4 + centre]! > pixels[peak * w * 4 + centre]!) peak = i;
      return { red, green, blue, centre: firstMoment / Math.max(1, red), x: across / Math.max(1, red),
        focus: (peak + .5) * 7.9 / h - .9, concentration: Math.max(...rows) / Math.max(1, red) };
    } };
    const cruise = draw(false, 36), lit = draw(true, 36), idle = draw(true, 0), low = draw(true, 36, .82);
    // A second texture holds the actual road roughness under each lamp.
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.uniform1i(u('streakSurface'), 1);
    gl.uniform1i(u('streakSurfaceActive'), 1);
    const surface = new Uint8Array(w * h * 4);
    for (let i = 3; i < surface.length; i += 4) surface[i] = i < surface.length / 2 ? 4 : 79;
    const { upload } = { upload() {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, surface);
    } };
    upload();
    const white = draw(false, 36, 2.5, 1), amber = draw(false, 36, 2.5, 2);
    const slide = draw(false, 36, 2.5, 1, 18), opposite = draw(false, 36, 2.5, 1, -18);
    surface.fill(4);
    upload();
    const clear = draw(true, 36), clearLow = draw(true, 36, .82);
    gl.uniform1f(u('crossfall'), .04);
    const bankRight = draw(true, 36);
    gl.uniform1f(u('crossfall'), -.04);
    const bankLeft = draw(true, 36);
    gl.uniform1f(u('crossfall'), 0);
    // Project the same lamp over two opposite tyre tracks. The normal
    // turns its reflection the other way on the opposing shoulder. A
    // car directly above the road on another deck has no effect.
    gl.uniform1f(u('soraRealWet'), 1);
    gl.uniform1i(u('tyreWaterCount'), 1);
    gl.uniform4f(u('tyreWaterBounds[0]'), .9, 14, .5, 1);
    for (let j = 0; j < 8; j++) {
      gl.uniform4f(u('tyreWaterDeck[' + j + ']'), 0, 0, .9 - j * 2, 0);
      gl.uniform4f(u('tyreWaterPath[' + j + ']'), .88, .74, 1., 0);
    }
    const rightRidge = draw(true, 36);
    const rightBeam = draw(false, 36, 2.5, 1);
    for (let j = 0; j < 8; j++) gl.uniform4f(u('tyreWaterPath[' + j + ']'), -.88, .74, 1., 0);
    const leftRidge = draw(true, 36);
    const leftBeam = draw(false, 36, 2.5, 1);
    for (let j = 0; j < 8; j++) gl.uniform4f(u('tyreWaterDeck[' + j + ']'), 0, 5, .9 - j * 2, 0);
    const overpass = draw(true, 36);
    gl.uniform1i(u('tyreWaterCount'), 0);
    gl.uniform1f(u('soraRealWet'), 0);
    surface.fill(79);
    upload();
    const coarse = draw(true, 36);
    surface.fill(255);
    upload();
    const masked = draw(true, 36);
    // A non-reflective stripe across only the left half of the image.
    for (let y = 0; y < h; y++) surface.fill(4, (y * w + w / 2) * 4, (y + 1) * w * 4);
    upload();
    const split = draw(true, 36);
    gl.uniform4f(u('tailWet'), 0, .25, .05, -2);
    const dry = draw(true, 36), stopped = draw(true, 0);
    return { cruise, lit, idle, low, dry, stopped, white, amber, slide, opposite, clear, clearLow,
      bankRight, bankLeft, rightRidge, leftRidge, rightBeam, leftBeam, overpass, coarse, masked, split, error: gl.getError() };
  }, { uniforms, fragment: shader.fragmentShader.replace('#include <alphamap_fragment>', ''),
    tail: optics ? lampRadiance(1, 0) : realStreakGain(1, false, false), brake: optics ? lampRadiance(1, 1) : realStreakGain(1, true, false) });
}

test('wet lights follow the mirror angle, speed, lens colour and surface under each pixel', async t => {
  const result = await measure(t, 0);
  assert.equal(result.error, 0);
  assert.ok(result.cruise.red > 0 && result.lit.red > result.cruise.red * 1.5);
  assert.ok(result.lit.red > result.lit.green * 4);
  assert.ok(result.lit.centre > result.idle.centre);
  assert.ok(result.low.centre > result.lit.centre);
  assert.ok(result.white.blue > 2 * result.amber.blue && result.white.green > result.amber.green);
  assert.ok(result.slide.x < result.white.x - 1 && result.opposite.x > result.white.x + 1);
  // Intersect the ray from the eye to the virtual lamp with the plane at y=.02.
  for (const [shot, height] of [[result.clear, 2.5], [result.clearLow, .82]] as const) {
    const mirrorPoint = 10 * (.75 - .02) / (height + .75 - .04);
    assert.ok(Math.abs(shot.focus - mirrorPoint) < .16, `peak ${shot.focus} m vs mirror ${mirrorPoint} m`);
  }
  assert.ok(result.clear.concentration > 1.4 * result.coarse.concentration);
  // On a 4% crossfall the mirror image shifts about 4.5 cm towards the high side.
  assert.ok(result.bankRight.x > result.clear.x + 1 && result.bankLeft.x < result.clear.x - 1);
  // Evaluating the ridge normal also renormalizes the road normal.
  // Allow float rounding, but no shift of the peak or visible energy.
  assert.equal(result.overpass.focus, result.clear.focus);
  for (const k of ['red', 'green', 'blue', 'x', 'centre', 'concentration'] as const) {
    assert.ok(Math.abs(result.overpass[k] - result.clear[k]) < 1e-6 * Math.max(1, result.clear[k]), k);
  }
  assert.ok(Math.abs(result.leftRidge.x - result.rightRidge.x) > .12);
  assert.ok(Math.abs(result.leftBeam.x - result.rightBeam.x) > .12);
  assert.equal(result.masked.red, 0);
  assert.ok(result.split.x > 1 && Math.abs(result.split.red / result.clear.red - .5) < .05);
  assert.deepEqual(result.dry, result.stopped);
  // Only the short diffuse pool at the lamp remains on dry asphalt.
  // A plateau under the bumper would put the first peak 90 cm too early.
  assert.ok(result.dry.red > 0 && result.dry.red < result.cruise.red * .1);
  assert.ok(Math.abs(result.dry.focus) < .04);
});

test('the image of a lens in the water keeps to the mirror, the film and the lens', async t => {
  const result = await measure(t, 1);
  assert.equal(result.error, 0);
  // Braking multiplies the lens's light; the water does not change its colour.
  assert.ok(result.cruise.red > 0 && result.lit.red > result.cruise.red * 1.5);
  assert.ok(Math.abs(result.lit.green / result.lit.red - result.cruise.green / result.cruise.red) < .01);
  assert.ok(result.lit.red > result.lit.green * 4);
  assert.ok(result.white.blue > 2 * result.amber.blue);
  // The eye, the mirrored lens and the brightest water lie on one line, from a chase camera and from a low one.
  for (const [shot, height] of [[result.clear, 2.5], [result.clearLow, .82]] as const) {
    const mirrorPoint = 10 * (.75 - .02) / (height + .75 - .04);
    assert.ok(Math.abs(shot.focus - mirrorPoint) < .35, `peak ${shot.focus} m vs mirror ${mirrorPoint} m`);
  }
  assert.ok(result.clear.concentration > 1.4 * result.coarse.concentration, 'still water closes the image up');
  assert.ok(result.bankRight.x > result.clear.x + 1 && result.bankLeft.x < result.clear.x - 1, 'a crossfall tilts the mirror');
  assert.ok(Math.abs(result.overpass.red - result.clear.red) < 1e-5 * Math.max(1, result.clear.red), 'a road overhead changes nothing');
  assert.ok(Math.abs(result.leftRidge.x - result.rightRidge.x) > .12, 'a tyre ridge bends it');
  assert.equal(result.masked.red, 0, 'dry stone has no image');
  assert.ok(Math.abs(result.split.red / result.clear.red - .5) < .05, 'only the wet half shows it');
  // Dry asphalt: a faint wide pool, brighter under braking, and the same moving or standing.
  assert.ok(result.dry.red > 0 && Math.abs(result.dry.red - result.stopped.red) < 1e-4 * result.dry.red);
  // (A 15 cm glow put an eighth of its light into one row of 256.)
  assert.ok(result.dry.concentration < .04, `no bright line across the road (${result.dry.concentration})`);
});
