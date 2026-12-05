import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { aerialHaze, ATMOSPHERE_DEFAULTS, displayToOklab } from '../src/game/three/pixel-art/atmosphere';
import { FINISH_LIGHT_CANDIDATE, FINISH_LIGHT_DEFAULTS, framingAmount, framingDim, RIM_LAMPS } from '../src/game/three/pixel-art/finish-light';
import { LINEWORK_DEFAULTS } from '../src/game/three/pixel-art/linework';
import { createPixelArtPass } from '../src/game/three/pixel-art/pass';
import { DAWN_SUN, dawnSunLight, snapShadowTarget, type SunLightState } from '../src/game/three/sun-light';
import { createPaintedSky } from '../src/poc/painted-sky';

interface Draw {
  material: THREE.RawShaderMaterial; target: THREE.WebGLRenderTarget | null; graded: THREE.Texture | null; image: THREE.Texture | null;
}

/** Submit the real pass to a recording renderer (the round-23 GI test's pattern) and keep each draw's bindings. */
function observePass() {
  const draws: Draw[] = [];
  let target: THREE.WebGLRenderTarget | null = null;
  const noop = () => {};
  const renderer = {
    capabilities: { maxSamples: 4 }, xr: { enabled: false }, toneMappingExposure: 1, toneMapping: THREE.NeutralToneMapping,
    getRenderTarget: () => target, setRenderTarget(next: typeof target) { target = next; },
    getDrawingBufferSize: (size: THREE.Vector2) => size.set(1670, 940), getPixelRatio: () => 1, setDrawingBufferSize: noop,
    getActiveCubeFace: () => 0, getActiveMipmapLevel: () => 0, getScissorTest: () => false, setScissorTest: noop,
    getViewport: noop, setViewport: noop, getScissor: noop, setScissor: noop, getClearAlpha: () => 0,
    getClearColor: noop, setClearColor: noop, clear: noop, async compileAsync() {},
    render(object: THREE.Object3D) {
      if (!(object instanceof THREE.Mesh) || !(object.material instanceof THREE.RawShaderMaterial)) return;
      const material = object.material;
      draws.push({ material, target, graded: material.uniforms.graded?.value ?? null, image: material.uniforms.image?.value ?? null });
    },
  };
  const pass = createPixelArtPass(renderer as unknown as THREE.WebGLRenderer);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, 16 / 9, .1, 600);
  return {
    pass, draws,
    render() { draws.length = 0; pass.render(scene, camera, 1670, 940, 0); },
    find: (name: string) => draws.find(item => item.material.name === 'SORA pixel-art ' + name),
  };
}

/** Same conservative counting rule as the round-23 GI test: a vector per scalar/vec, a column per matrix. */
function uniformVectors(fragment: string): number {
  const source = fragment.replace(/\/\/.*$/gm, '');
  const constants = new Map([...source.matchAll(/const\s+int\s+(\w+)\s*=\s*(\d+)\s*;/g)].map(m => [m[1], Number(m[2])]));
  let vectors = 0;
  for (const [, type, declarations] of source.matchAll(/uniform\s+(?:(?:lowp|mediump|highp)\s+)?(\w+)\s+([^;]+);/g)) {
    if (type.includes('sampler')) continue;
    const columns = /^mat([234])/.exec(type)?.[1];
    assert.ok(columns || /^(?:float|int|uint|bool|[iub]?vec[234])$/.test(type), 'unknown uniform type ' + type);
    for (const item of declarations.split(',')) {
      const length = /\[\s*(\w+)\s*\]/.exec(item)?.[1];
      const count = length ? Number(length) || constants.get(length) : 1;
      assert.ok(count, 'unknown array size in ' + item);
      vectors += Number(columns ?? 1) * count;
    }
  }
  return vectors;
}

const ATMOSPHERE_OFF = { aerial: 0, nightAerial: 0 };

// --- The dawn sun (sun-light.ts) ---

test('round 25 dawn sun: no dawn or a zero share leaves the mood light exactly as it was', () => {
  const mood: SunLightState = { elevation: .19, key: 1.8, fill: 1.45, environment: .4, shadowRadius: 1 };
  for (const [dawn, share] of [[0, 1], [1, 0], [.6, 0], [Number.NaN, 1], [1, Number.NaN], [-1, 1]] as const) {
    const out = { ...mood };
    assert.equal(dawnSunLight(out, dawn, share), out);
    assert.deepEqual(out, mood, `dawn ${dawn} share ${share}`);
  }
});

test('round 25 dawn sun: a full dawn raises the key, moves light from the fill and never lowers a higher sun', () => {
  const out = dawnSunLight({ elevation: .19, key: 1.8, fill: 1.45, environment: .4, shadowRadius: 1 }, 1, 1);
  assert.ok(Math.abs(out.elevation - DAWN_SUN.elevation) < 1e-12);
  assert.ok(Math.abs(out.key - (1.8 + DAWN_SUN.key)) < 1e-12);
  assert.ok(Math.abs(out.fill - (1.45 + DAWN_SUN.fill)) < 1e-12);
  assert.ok(Math.abs(out.environment - (.4 + DAWN_SUN.environment)) < 1e-12);
  // The dawn key's shadows are soft (a low sun's wide penumbra; the thin pole shadows no longer reverse in motion).
  assert.equal(out.shadowRadius, DAWN_SUN.shadowRadius);
  assert.ok(DAWN_SUN.shadowRadius > 1);
  // The sun now carries most of the road's light: the key outweighs the fill by far more than before (1.8 : 1.45).
  assert.ok(out.key / out.fill > 3);
  // Half a dawn is half the change; a sun already higher than the dawn key keeps its elevation; nothing goes negative.
  const half = dawnSunLight({ elevation: .2, key: 1, fill: 1, environment: .1, shadowRadius: 1 }, .5, 1);
  assert.ok(Math.abs(half.elevation - (.2 + (DAWN_SUN.elevation - .2) * .5)) < 1e-12);
  assert.ok(Math.abs(half.key - (1 + DAWN_SUN.key / 2)) < 1e-12);
  assert.ok(Math.abs(half.shadowRadius - (1 + (DAWN_SUN.shadowRadius - 1) * .5)) < 1e-12);
  // A softer shadow already set by the mood is never sharpened.
  assert.equal(dawnSunLight({ elevation: .2, key: 1, fill: 1, environment: .1, shadowRadius: 9 }, 1, 1).shadowRadius, 9);
  assert.equal(dawnSunLight({ elevation: .8, key: 1, fill: 1, environment: .1, shadowRadius: 1 }, 1, 1).elevation, .8);
  const dim = dawnSunLight({ elevation: .2, key: 0, fill: .1, environment: 0, shadowRadius: 1 }, 1, 1);
  assert.ok(dim.fill === 0 && dim.environment === 0 && dim.key > 0);
  // The share and the dawn weight saturate at 1.
  assert.deepEqual(dawnSunLight({ elevation: .19, key: 1.8, fill: 1.45, environment: .4, shadowRadius: 1 }, 1, 3), out);
});

test('round 25 shadow snap: the target moves under half a texel, onto a fixed grid, along the shadow camera axes only', () => {
  const camera = new THREE.OrthographicCamera(-48, 48, 60, -36, 1, 190);
  const mapSize = new THREE.Vector2(1536, 1536);
  const step = 96 / 1536;
  const direction = new THREE.Vector3(Math.cos(2.1) * Math.cos(.44), Math.sin(.44), Math.sin(2.1) * Math.cos(.44));
  const random = (seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647)(7);
  for (let i = 0; i < 200; i++) {
    const original = new THREE.Vector3((random() - .5) * 4000, random() * 40, (random() - .5) * 4000);
    const snapped = snapShadowTarget(original.clone(), direction, camera, mapSize);
    const moved = snapped.clone().sub(original);
    // The move is perpendicular to the light (the shadow camera's depth stays) and within half a texel per axis.
    assert.ok(Math.abs(moved.dot(direction)) < 1e-6);
    assert.ok(moved.length() <= Math.SQRT2 * step / 2 + 1e-6, `moved ${moved.length()}`);
    // Idempotent.
    assert.ok(snapShadowTarget(snapped.clone(), direction, camera, mapSize).distanceTo(snapped) < 1e-6);
  }
  // A light straight overhead, or no direction, leaves the target alone.
  const target = new THREE.Vector3(1.23, 0, 4.56);
  assert.deepEqual(snapShadowTarget(target.clone(), new THREE.Vector3(0, 1, 0), camera, mapSize), target);
  assert.deepEqual(snapShadowTarget(target.clone(), new THREE.Vector3(), camera, mapSize), target);
});

test('round 25 shadow snap: three.js\'s own shadow camera then sees every still world point on whole texels', () => {
  const light = new THREE.DirectionalLight(0xffffff, 1);
  Object.assign(light.shadow.camera, { left: -48, right: 48, top: 60, bottom: -36, near: 1, far: 190 });
  light.shadow.camera.updateProjectionMatrix();
  light.shadow.mapSize.set(1536, 1536);
  const stepX = 96 / 1536, stepY = 96 / 1536;
  const direction = new THREE.Vector3(.31, .42, -.85).normalize();
  const still = [new THREE.Vector3(0, 0, 0), new THREE.Vector3(12.3, 4.5, -67.8)];
  const views: THREE.Vector3[][] = [];
  for (const at of [new THREE.Vector3(100.017, 0, -250.31), new THREE.Vector3(100.6, 0, -251.02), new THREE.Vector3(101.31, 0, -251.9)]) {
    snapShadowTarget(light.target.position.copy(at), direction, light.shadow.camera, light.shadow.mapSize);
    light.position.copy(light.target.position).addScaledVector(direction, 120);
    light.updateMatrixWorld(); light.target.updateMatrixWorld();
    light.shadow.updateMatrices(light);
    views.push(still.map(point => point.clone().applyMatrix4(light.shadow.camera.matrixWorldInverse)));
  }
  for (const frame of views) for (const [i, view] of frame.entries()) {
    const first = views[0]![i]!;
    // Each still point moves across the shadow map by whole texels from frame to frame (no sub-texel crawl).
    const dx = (view.x - first.x) / stepX, dy = (view.y - first.y) / stepY;
    assert.ok(Math.abs(dx - Math.round(dx)) < 1e-4 && Math.abs(dy - Math.round(dy)) < 1e-4, `${dx} ${dy}`);
  }
});

// --- The atmosphere (atmosphere.ts) ---

test('round 25 atmosphere: the haze is zero up close, grows with distance, and never passes its amount', () => {
  const { aerial, aerialStart, aerialDistance } = ATMOSPHERE_DEFAULTS;
  assert.equal(aerialHaze(0, aerial, aerialStart, aerialDistance), 0);
  assert.equal(aerialHaze(aerialStart, aerial, aerialStart, aerialDistance), 0);
  // The player's car (about 6-10 m ahead of the camera) and the road to 40 m keep almost all of their own colour.
  assert.ok(aerialHaze(40, aerial, aerialStart, aerialDistance) < .002);
  assert.ok(Math.abs(aerialHaze(aerialStart + aerialDistance, aerial, aerialStart, aerialDistance) - aerial * (1 - Math.exp(-1))) < 1e-12);
  let last = 0;
  for (let distance = 0; distance <= 600; distance += 5) {
    const haze = aerialHaze(distance, aerial, aerialStart, aerialDistance);
    assert.ok(haze >= last && haze <= aerial);
    last = haze;
  }
  assert.equal(aerialHaze(300, 0, aerialStart, aerialDistance), 0);
  assert.equal(aerialHaze(300, Number.NaN, aerialStart, aerialDistance), 0);
  assert.equal(aerialHaze(1e6, 3, aerialStart, aerialDistance), 1);
  // The air thins with height: the far street at eye level takes the haze, the airship 92 m up keeps its colour.
  const { aerialHeight } = ATMOSPHERE_DEFAULTS;
  const street = aerialHaze(340, aerial, aerialStart, aerialDistance, 0, aerialHeight);
  const airship = aerialHaze(340, aerial, aerialStart, aerialDistance, 90, aerialHeight);
  assert.ok(street > .4 && airship < street * .2, `${street} ${airship}`);
  assert.equal(aerialHaze(340, aerial, aerialStart, aerialDistance, -30, aerialHeight), street);
  assert.equal(aerialHaze(340, aerial, aerialStart, aerialDistance, 90, 0), street);
});

test('round 25 atmosphere: display sRGB converts to OKLab with the shader matrices', () => {
  const white = displayToOklab(1, 1, 1), black = displayToOklab(0, 0, 0);
  assert.ok(Math.abs(white.x - 1) < 1e-4 && Math.abs(white.y) < 1e-4 && Math.abs(white.z) < 1e-4);
  assert.ok(black.length() < 1e-12);
  // A warm peach toward the sun is warm (+a, +b), a violet away from it is cool (+a, -b).
  const peach = displayToOklab(.97, .64, .3), violet = displayToOklab(.55, .5, .72);
  assert.ok(peach.y > 0 && peach.z > .08);
  assert.ok(violet.z < 0);
  assert.ok(displayToOklab(Number.NaN, 2, -1).x > 0);
});

test('round 25 atmosphere: the stage draws right after the grade and hands its image to every later stage', t => {
  const capture = observePass(); t.after(capture.pass.dispose);
  const names = capture.pass.stageNames();
  assert.equal(names.indexOf('atmosphere'), names.indexOf('grade') + 1);
  assert.deepEqual(names.slice(names.indexOf('reflect'), names.indexOf('grade') + 1), ['reflect', 'gi', 'grade']);
  capture.render();
  const index = capture.draws.findIndex(item => item.material.name === 'SORA pixel-art atmosphere');
  assert.ok(index > 0, 'atmosphere draw missing');
  const atmosphere = capture.draws[index]!;
  assert.ok(atmosphere.target);
  assert.equal(atmosphere.target!.texture.type, THREE.HalfFloatType);
  // It reads the grade's image (wherever the grade was fused this frame); the next stage to read the graded image (the car
  // paint) reads the hazed one, and nothing later reads the unhazed one.
  assert.ok(atmosphere.graded && atmosphere.graded !== atmosphere.target!.texture);
  const later = capture.draws.slice(index + 1).filter(item => item.graded);
  assert.ok(later.length > 0);
  assert.equal(later[0]!.graded, atmosphere.target!.texture, later[0]!.material.name);
  for (const item of later) assert.notEqual(item.graded, atmosphere.graded, item.material.name);
  // It is a full-colour post-grade pass of a handful of uniforms.
  assert.ok(uniformVectors(atmosphere.material.fragmentShader) <= 224);
});

for (const night of [0, 1]) {
  test(`round 25 atmosphere: both amounts at 0 skip the stage and hand the grade's own image to the car paint (night ${night})`, t => {
    const capture = observePass(); t.after(capture.pass.dispose);
    capture.pass.setNight(night);
    capture.render();
    // On: the atmosphere reads the fused grade's image (the wet composite, GI composite or grade, whichever ran).
    const fused = capture.find('atmosphere')!.graded;
    assert.ok(fused);
    capture.pass.configure(ATMOSPHERE_OFF);
    capture.render();
    assert.equal(capture.find('atmosphere'), undefined);
    // Off: the car paint reads that same image directly, as before the round.
    assert.equal(capture.find('car paint')!.graded, fused);
    // Back on (one amount is enough at this hour): the stage returns.
    capture.pass.configure(night ? { nightAerial: .5 } : { aerial: .7 });
    capture.render();
    assert.ok(capture.find('atmosphere'));
    capture.pass.configure(night ? { aerial: .7, nightAerial: 0 } : { aerial: 0, nightAerial: .5 });
    capture.render();
    assert.equal(capture.find('atmosphere'), undefined, 'the other hour\'s amount alone does not run it');
  });
}

test('round 25 atmosphere: night, options and the sky reach the uniforms', t => {
  const capture = observePass(); t.after(capture.pass.dispose);
  capture.pass.setNight(0);
  capture.render();
  const u = capture.find('atmosphere')!.material.uniforms;
  const haze = u.atmosphereHaze!.value as THREE.Vector4, shape = u.atmosphereShape!.value as THREE.Vector4;
  assert.deepEqual(haze.toArray(), [ATMOSPHERE_DEFAULTS.aerial, ATMOSPHERE_DEFAULTS.aerialStart, ATMOSPHERE_DEFAULTS.aerialDistance,
    ATMOSPHERE_DEFAULTS.aerialSun]);
  capture.pass.setNight(1);
  assert.ok(Math.abs(haze.x - ATMOSPHERE_DEFAULTS.nightAerial) < 1e-12);
  capture.pass.setNight(.5);
  assert.ok(Math.abs(haze.x - (ATMOSPHERE_DEFAULTS.aerial + ATMOSPHERE_DEFAULTS.nightAerial) / 2) < 1e-12);
  assert.ok(shape.y > shape.x, 'the emitter keep ramp is never empty');
  assert.ok(Math.abs(u.atmosphereThin!.value - 1 / ATMOSPHERE_DEFAULTS.aerialHeight) < 1e-12);
  capture.pass.configure({ aerialHeight: 0 });
  assert.equal(u.atmosphereThin!.value, 0);
  capture.pass.configure({ aerialHeight: ATMOSPHERE_DEFAULTS.aerialHeight });
  capture.pass.configure({ aerialEmitter: 2, aerialEmitterFull: 1 });
  assert.ok(shape.y > shape.x);
  // The sky: the sun direction is normalized (none: overhead), the horizon colours are in OKLab, the glow clamped.
  capture.pass.setAtmosphere(new THREE.Vector3(0, 3, 4), new THREE.Color().setRGB(1, 1, 1, THREE.LinearSRGBColorSpace),
    new THREE.Color().setRGB(0, 0, 0, THREE.LinearSRGBColorSpace), 4);
  assert.ok((u.atmosphereSun!.value as THREE.Vector3).distanceTo(new THREE.Vector3(0, .6, .8)) < 1e-9);
  assert.ok(Math.abs((u.atmosphereToward!.value as THREE.Vector3).x - 1) < 1e-4);
  assert.ok((u.atmosphereAway!.value as THREE.Vector3).length() < 1e-9);
  assert.equal(shape.w, 1);
  capture.pass.setAtmosphere(new THREE.Vector3(), new THREE.Color(), new THREE.Color(), Number.NaN);
  assert.deepEqual((u.atmosphereSun!.value as THREE.Vector3).toArray(), [0, 1, 0]);
  assert.equal(shape.w, 0);
});

test('round 25 atmosphere: sky cells are never hazed, the far shells keep their own haze, emitters keep their light', async () => {
  const { readFile } = await import('node:fs/promises');
  const source = await readFile(new URL('../src/game/three/pixel-art/atmosphere.ts', import.meta.url), 'utf8');
  // A sky-owned cell (resolvedData.w >= .5, as every other sky test decides it) keeps the painted sky.
  assert.ok(source.includes('  if (data.w < .5) {'));
  assert.ok(source.includes('(1. - smoothstep(atmosphereShape.x, atmosphereShape.y, emitter)) * (1. - smoothstep(470., 515., distance))'));
  assert.ok(source.includes('* exp(-max(offset.y, 0.) * atmosphereThin);'));
  // The blend between the toward and away colours is the painted sky's own (painted-sky.ts raceSky).
  assert.ok(source.includes('float sunward = smoothstep(-.25, 1., dot(flatRay, flatSun));'));
  const sky = await readFile(new URL('../src/poc/painted-sky.ts', import.meta.url), 'utf8');
  assert.ok(sky.includes('float sunward = smoothstep(-.25, 1., sunBearing);'));
});

// --- The painted sky's horizon colours (painted-sky.ts racingHorizon) ---

test('round 25 sky: the horizon colours are the race sky\'s own stops toward and away from the sun', () => {
  const sky = createPaintedSky();
  const u = (sky.mesh.material as THREE.ShaderMaterial).uniforms;
  const sun = new THREE.Vector3(0, .1, 1).normalize();
  const toward = new THREE.Color(), away = new THREE.Color();
  const near = (colour: THREE.Color, stop: THREE.Vector3) =>
    Math.abs(colour.r - stop.x) < 1e-6 && Math.abs(colour.g - stop.y) < 1e-6 && Math.abs(colour.b - stop.z) < 1e-6;
  sky.setRacingSky(1, sun, 0);
  sky.setRacingDawn(0);
  sky.racingHorizon(toward, away);
  assert.ok(near(toward, (u.skyRaceToward!.value as THREE.Vector3[])[1]!), 'day toward');
  assert.ok(near(away, (u.skyRaceAway!.value as THREE.Vector3[])[1]!), 'day away');
  // A spring dawn: toward the sun the dawn's own stop.
  sky.setRacingSky(.8, sun, 1);
  sky.setRacingDawn(1);
  sky.racingHorizon(toward, away);
  assert.ok(near(toward, (u.skyRaceDawnToward!.value as THREE.Vector3[])[1]!), 'dawn toward');
  // Night: the dusk/night stops; every value stays a display colour.
  sky.setRacingSky(0, sun, 0);
  sky.setRacingDawn(0);
  sky.racingHorizon(toward, away);
  for (const value of [toward.r, toward.g, toward.b, away.r, away.g, away.b]) assert.ok(value >= 0 && value <= 1);
  sky.dispose();
});

// --- Hot lamp cores (linework.ts glow) ---

test('round 25 glow: practical lamps are on by default and their uniforms follow the option, 0 the frame before', t => {
  assert.equal(LINEWORK_DEFAULTS.glowPractical, .5);
  const capture = observePass(); t.after(capture.pass.dispose);
  capture.pass.setNight(1);
  capture.render();
  const glows = capture.draws.filter(item => item.material.uniforms.glowPractical);
  assert.ok(glows.length >= 2, 'the glow seed and composite carry the practical uniform');
  for (const { material } of glows) {
    const value = material.uniforms.glowPractical!.value as THREE.Vector2;
    assert.ok(value instanceof THREE.Vector2 && Math.abs(value.x - .5) < 1e-12 && value.y === 1, material.name);
    assert.ok(uniformVectors(material.fragmentShader) <= 224, material.name + ' uniform vectors');
  }
  capture.pass.configure({ glowPractical: 0 });
  for (const { material } of glows) {
    const value = material.uniforms.glowPractical!.value as THREE.Vector2;
    assert.ok(value.x === 0 && value.y === 0, material.name);
  }
  capture.pass.configure({ glowPractical: Number.NaN });
  for (const { material } of glows) assert.equal((material.uniforms.glowPractical!.value as THREE.Vector2).x, 0);
  capture.pass.configure({ glowPractical: 5 });
  for (const { material } of glows) assert.equal((material.uniforms.glowPractical!.value as THREE.Vector2).x, 1);
});

test('round 25 glow: every new branch is gated on the option, so 0 runs the earlier seed and halo code', async () => {
  const { readFile } = await import('node:fs/promises');
  const source = await readFile(new URL('../src/game/three/pixel-art/linework.ts', import.meta.url), 'utf8');
  // The sky drops out of a lamp's surround only when on.
  assert.ok(source.includes('if (glowPractical.y > .5 && texelFetch(resolvedData, artClamp(c), 0).w >= .5) return 0.;'));
  assert.ok(source.includes('ring += glowPractical.y > .5 ? surroundLuminance(cell + ivec2(x, y)) : other;'));
  // The hot-centre flag (held with the analytic head) and the near lens gradient.
  assert.ok(source.includes('+ (glowPractical.x > 0. && tier < .5 && h.w >= 1.5'));
  assert.ok(source.includes('if (glowPractical.x > 0. && head && interior && (flags & 768) == 0) {'));
  // The halation: only where the ramp vanished, never over ink, only for lit lamp heads; light added to the background.
  assert.ok(source.includes('if (glowPractical.x > 0. && halo.x < background.x + .03 && prior.r < .5'));
  assert.ok(source.includes('&& (int(winner.w + .5) & 16) != 0) {'));
  assert.ok(source.includes('artLinearToOklab(artOklabToLinear(labOf(background)) + PRACTICAL_AMBER * light)'));
  assert.ok(source.includes('bool practicalLit = false;'));
  assert.ok(source.includes('if (halo.x < background.x + .03 && !practicalLit) return;'));
  // The new flag is the seed's highest: the documented flags 1..1024 sum to 2047, still exact in its half-float target.
  assert.ok(source.includes("1024 round 25: a near head's hot centre") && source.includes('? 1024. : 0.));'));
});

// --- world.ts wiring ---

test('round 25 world: the dawn sun, the shadow snap and the haze are wired with switches whose 0 is the frame before', async () => {
  const { readFile } = await import('node:fs/promises');
  const world = await readFile(new URL('../src/game/three/world.ts', import.meta.url), 'utf8');
  assert.ok(world.includes('  dawnSun = 1;'));
  assert.ok(world.includes('  shadowSnap = 1;'));
  assert.ok(world.includes('dawnSunLight(sun, dawn, this.dawnSun);'));
  // Off (dawnSun 0) the key keeps three.js's default shadow radius, 1, as before the round (nothing else sets it).
  assert.ok(world.includes('sun.shadowRadius = 1;'));
  assert.ok(world.includes('this.keyLight.shadow.radius = sun.shadowRadius;'));
  assert.equal(new THREE.DirectionalLight().shadow.radius, 1);
  assert.equal((world.match(/shadow\.radius\s*=/g) ?? []).length, 1);
  assert.ok(world.includes('if (this.shadowSnap > 0) snapShadowTarget(this.keyLight.target.position, this.keyDirection, this.keyLight.shadow.camera, this.keyLight.shadow.mapSize);'));
  // The shadow camera is placed from the snapped target.
  assert.ok(world.indexOf('if (this.shadowSnap > 0) snapShadowTarget(') < world.indexOf('this.keyLight.position.copy(this.keyLight.target.position)'));
  // The painted sun keeps the true elevation; only the shadow-casting key is raised.
  assert.ok(world.includes('const trueElevation = sun.elevation;'));
  assert.ok(world.includes('} else this.paintedSun.copy(this.trueSun);'));
  assert.ok(world.includes('const low = THREE.MathUtils.lerp(trueElevation, mood.lowSunElevation ?? LOW_SUN_ELEVATION, swing);'));
  assert.ok(world.includes('this.paintedSky.racingHorizon(this.hazeToward, this.hazeAway);'));
  assert.ok(world.includes('this.pixelArt.setAtmosphere(this.paintedSun, this.hazeToward, this.hazeAway, THREE.MathUtils.smoothstep(daylight, .3, .9));'));
  // The haze reads the sky after this frame's sky (and dawn) are set.
  assert.ok(world.indexOf('this.paintedSky.setRacingDawn(dawn);') < world.indexOf('this.paintedSky.racingHorizon('));
});

// --- Second pass: value framing and light on the subject (finish-light.ts) ---

const FINISH_OFF = { framing: 0, framingDusk: 0, framingDay: 0, carRimSun: 0, carRimLamp: 0 };

test('round 25 finish light: off by default until judged, so the frame is the merged one', t => {
  for (const key of Object.keys(FINISH_OFF) as (keyof typeof FINISH_OFF)[]) assert.equal(FINISH_LIGHT_DEFAULTS[key], 0, key);
  const capture = observePass(); t.after(capture.pass.dispose);
  capture.render();
  assert.equal(capture.find('finish light'), undefined);
  assert.ok(capture.find('upscale'));
});

test('round 25 framing: strongest at night and dusk, light at dawn and by day, never past .6', () => {
  const o = FINISH_LIGHT_CANDIDATE;
  assert.equal(framingAmount(o, 0), o.framing);
  assert.ok(Math.abs(framingAmount(o, .45) - o.framingDusk) < 1e-12);
  assert.ok(Math.abs(framingAmount(o, 1) - o.framingDay) < 1e-12);
  assert.ok(Math.abs(framingAmount(o, .9) - o.framingDay) < 1e-12);
  assert.ok(o.framing > o.framingDay && o.framingDusk > o.framingDay);
  assert.equal(framingAmount(o, Number.NaN), o.framing);
  assert.equal(framingAmount({ framing: 5, framingDusk: 5, framingDay: 5 }, .2), .6);
  assert.equal(framingAmount({ framing: -1, framingDusk: Number.NaN, framingDay: 0 }, 0), 0);
});

test('round 25 framing: the centre keeps its light, corners and foot fall away, bright cells keep their value', () => {
  const o = FINISH_LIGHT_CANDIDATE, a = framingAmount(o, 0);
  // The road ahead and the hero car (the centre of light, and the car just under it) are untouched.
  assert.equal(framingDim(.5, o.framingCentre, .3, a, o), 0);
  assert.equal(framingDim(.5, .3, .3, a, o), 0);
  const corner = framingDim(.01, .99, .3, a, o), side = framingDim(.01, o.framingCentre, .3, a, o), foot = framingDim(.5, .01, .3, a, o);
  assert.ok(corner > side && side > 0, `corner ${corner} side ${side}`);
  assert.ok(foot > 0);
  assert.ok(framingDim(.01, .01, .3, 1, o) <= .6, 'never more than .6 of a cell\'s L');
  // A dark cell takes the full share; a white road marking or a lamp keeps its value.
  assert.ok(Math.abs(framingDim(.01, .99, .2, a, o) - corner) < 1e-12);
  assert.equal(framingDim(.01, .99, 1, a, o), 0);
  assert.ok(framingDim(.01, .99, .85, a, o) < corner * .3);
  assert.equal(framingDim(.01, .99, .3, 0, o), 0);
});

test('round 25 finish light: the last stage, after temporal; its image is only shown, never reprojected', t => {
  const capture = observePass(); t.after(capture.pass.dispose);
    capture.pass.configure(FINISH_LIGHT_CANDIDATE);
  const names = capture.pass.stageNames();
  assert.equal(names.at(-1), 'finishLight');
  assert.ok(names.indexOf('finishLight') > names.indexOf('temporal'));
  capture.render();
  const finish = capture.find('finish light')!, upscale = capture.find('upscale')!;
  assert.ok(finish && upscale);
  assert.equal(finish.target!.texture.type, THREE.UnsignedByteType);
  // It reads the finished image and the canvas shows its output.
  assert.ok(finish.image && finish.image !== finish.target!.texture);
  assert.equal(upscale.image, finish.target!.texture);
  // The next frame starts again from the image ping-pong: no stage before it reads the framed image.
  capture.render();
  const order = capture.draws.map(item => item.material.name);
  for (const item of capture.draws.slice(0, order.indexOf('SORA pixel-art finish light'))) {
    assert.notEqual(item.image, finish.target!.texture, item.material.name);
  }
  assert.ok(uniformVectors(finish.material.fragmentShader) <= 224);
});

for (const daylight of [0, .45, 1]) {
  test(`round 25 finish light: every amount at 0 skips it, and the canvas shows the image before (daylight ${daylight})`, t => {
    const capture = observePass(); t.after(capture.pass.dispose);
    capture.pass.configure(FINISH_LIGHT_CANDIDATE);
    capture.pass.setDaylight(daylight);
    capture.render();
    const before = capture.find('finish light')!.image;
    capture.pass.configure(FINISH_OFF);
    capture.render();
    assert.equal(capture.find('finish light'), undefined);
    assert.equal(capture.find('upscale')!.image, before);
    // Either half alone runs it again.
    capture.pass.configure({ carRimLamp: 1 });
    capture.render();
    assert.ok(capture.find('finish light'));
    capture.pass.configure({ ...FINISH_OFF, framing: .3, framingDusk: .3, framingDay: .3 });
    capture.render();
    assert.ok(capture.find('finish light'));
  });
}

test('round 25 finish light: daylight and options reach the uniforms', t => {
  const capture = observePass(); t.after(capture.pass.dispose);
    capture.pass.configure(FINISH_LIGHT_CANDIDATE);
  capture.render();
  const u = capture.find('finish light')!.material.uniforms;
  const framing = u.finishFraming!.value as THREE.Vector4;
  for (const daylight of [0, .2, .45, .7, 1]) {
    capture.pass.setDaylight(daylight);
    assert.ok(Math.abs(framing.x - framingAmount(FINISH_LIGHT_CANDIDATE, daylight)) < 1e-12, `daylight ${daylight}`);
  }
  capture.pass.setDaylight(Number.NaN);
  assert.equal(framing.x, FINISH_LIGHT_CANDIDATE.framing);
  assert.equal((u.finishRimSun!.value as THREE.Vector4).w, FINISH_LIGHT_CANDIDATE.carRimLamp);
  assert.equal((u.finishRimLamps!.value as THREE.Vector4[]).length, RIM_LAMPS);
  capture.pass.configure({ carRimLampReach: 4 });
  assert.equal((u.finishRimLampColour!.value as THREE.Vector4).w, 1 / 16);
  capture.pass.configure({ carRimLampReach: Number.NaN });
  // Non-finite options are ignored by the pass: the reach keeps its last value.
  assert.equal((u.finishRimLampColour!.value as THREE.Vector4).w, 1 / 16);
});

test('round 25 finish light: car body cells only, never ink or sky; bright cells keep their value; the palette index rides along', async () => {
  const { readFile } = await import('node:fs/promises');
  const source = await readFile(new URL('../src/game/three/pixel-art/finish-light.ts', import.meta.url), 'utf8');
  assert.ok(source.includes('id > 0 && artCarKind(cell) == 1'));
  assert.ok(source.includes('texelFetch(marks, cell, 0).r < .5'));
  assert.ok(source.includes('if (data.w < .5 && dot(n, n) > .25)'));
  assert.ok(source.includes('float take = dim * clamp((1. - lab.x) / .65, 0., 1.);'));
  assert.ok(source.includes('outImage = vec4(artLinearToDisplay(linear), texel.a);'));
  // No cool key (the moon) or high sun gives a sun edge: the key's warmth and strength gate it, and a high key fades it.
  assert.ok(source.includes('k.x * k.y * (1 - THREE.MathUtils.smoothstep(direction.y, .45, .85))'));
  const world = await readFile(new URL('../src/game/three/world.ts', import.meta.url), 'utf8');
  assert.ok(world.includes('this.pixelArt.setDaylight(daylight);'));
});
