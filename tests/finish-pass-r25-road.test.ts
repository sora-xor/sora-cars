import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import * as THREE from 'three';
import { pixelArtGrid } from '../src/game/three/pixel-art/grid';
import { PIXEL_PALETTE } from '../src/game/three/pixel-art/palette';
import { createRoadTravel, ROAD_GLOW_ACROSS_PERIOD, ROAD_GLOW_DEFAULTS, ROAD_GLOW_PERIOD, ROAD_GLOW_SCALE, roadGlowNight, roadGlowSize } from '../src/game/three/pixel-art/road-glow';
import { createSharedUniforms, type PixelArtFrame } from '../src/game/three/pixel-art/stages';
import { createSurfaces, SURFACE_DEFAULTS, WET_PAINT_TONES } from '../src/game/three/pixel-art/surfaces';

/** The surface stages with captured draws (as tests/finish-pass-r25-cars.test.ts). */
function roadFrame(t: TestContext) {
  const shared = createSharedUniforms();
  const surfaces = createSurfaces(shared, PIXEL_PALETTE, {
    exposure: { value: 1 }, lutWeights: { value: new THREE.Vector2() }, band: { paletteFull: { value: 1 } },
  });
  const image = new THREE.WebGLRenderTarget(1, 1);
  const camera = new THREE.PerspectiveCamera();
  t.after(() => { for (const stage of Object.values(surfaces.stages)) stage.dispose(); image.dispose(); });
  const draws: { material: THREE.RawShaderMaterial; target: THREE.WebGLRenderTarget | null }[] = [];
  const frame = {
    renderer: {} as THREE.WebGLRenderer, scene: new THREE.Scene(), camera,
    grid: pixelArtGrid(1672, 941), time: 0, targets: {} as PixelArtFrame['targets'], uniforms: shared,
    draw(material, target) { draws.push({ material, target }); },
    beginImageWrite: () => image, endImageWrite() {},
  } satisfies PixelArtFrame;
  surfaces.stages.surface.setSize(frame.grid);
  shared.artHasPrevious.value = 1;
  surfaces.setWetness(.9, 0);
  surfaces.setNight(1);
  function render() {
    camera.updateMatrixWorld(true);
    draws.length = 0;
    for (const stage of [surfaces.stages.surface, surfaces.stages.reflect, surfaces.stages.sparkle]) {
      if (stage.enabled) { stage.beginFrame?.(frame); stage.render(frame); }
    }
    frame.time += 1 / 60;
    return draws.map(d => d.material.name);
  }
  const material = (name: string) => {
    const draw = draws.find(d => d.material.name === name);
    assert.ok(draw, 'missing draw ' + name);
    return draw;
  };
  return { surfaces, render, material, camera, draws, shared };
}

/** Declared non-sampler fragment uniform vectors (the same count as tests/finish-pass-r25-cars.test.ts). */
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

/** Explicitly on (the default too). */
const ON = { ...SURFACE_DEFAULTS, wetRoadGlow: 1 };
const GLOW = 'SORA pixel-art road glow', GATHER = 'SORA pixel-art road glow gather', COMPOSITE = 'SORA pixel-art wet composite';

test('round twenty-five (road): the strokes default on, between the painted ramp\'s low tones', () => {
  const d = SURFACE_DEFAULTS;
  assert.equal(d.wetRoadGlow, 1, 'on by default (Kanda A-B-A 1.64 to 1.78% accepted for the full-frame gain)');
  for (const [key, value] of Object.entries(ROAD_GLOW_DEFAULTS)) assert.equal(d[key as keyof typeof d], value, key);
  // Middle values: the cap sits under the ramp's third tone (orange-gold), over its second (red-orange).
  assert.ok(d.wetRoadGlowCap > WET_PAINT_TONES[1].level && d.wetRoadGlowCap < WET_PAINT_TONES[2].light);
  assert.ok(d.wetRoadGlowDuty > .2 && d.wetRoadGlowDuty < .9, 'dark intervals stay between the strokes');
  assert.ok(d.wetRoadGlowFloor >= 0 && d.wetRoadGlowFloor < .6, 'unlit strokes stay darker than lit ones');
  assert.ok(d.wetRoadGlowHold >= 0 && d.wetRoadGlowHold < .9);
  // At least two frames of the camera's travel per 60 Hz frame of surfaceMotion (captures step 30 Hz).
  assert.ok(d.wetRoadGlowStretch >= 4);
});

test('round twenty-five (road): pure helpers (size, night gate, travel along the road)', () => {
  assert.deepEqual(roadGlowSize(835, 470), { width: 209, height: 119 });
  assert.deepEqual(roadGlowSize(836, 470), { width: 209, height: 119 });
  assert.equal(ROAD_GLOW_SCALE, 4);
  assert.equal(roadGlowNight(0), 0, 'nothing by day');
  assert.equal(roadGlowNight(1), 1);
  assert.equal(roadGlowNight(NaN), 0);
  let last = 0;
  for (let n = 0; n <= 1.0001; n += .05) { const v = roadGlowNight(n); assert.ok(v >= last && v <= 1); last = v; }
  assert.ok(roadGlowNight(.5) > .9, 'dusk takes nearly all of it');

  // dot(p - camera, forward) + travel holds still for a point on the road while the camera drives (its level frame:
  // a yaw turns the lattice about the camera, as it does the ground's lateral dashes).
  const travel = createRoadTravel(), camera = new THREE.PerspectiveCamera(), right = new THREE.Vector4();
  const point = new THREE.Vector3(3.2, 0, -41.5);
  const along = () => {
    camera.updateMatrixWorld(true);
    const e = camera.matrixWorld.elements, length = Math.hypot(e[0]!, e[2]!);
    right.set(e[0]! / length, 0, e[2]! / length, 0);
    const t = travel.update(camera, right);
    const p = camera.getWorldPosition(new THREE.Vector3());
    return (point.x - p.x) * right.z - (point.z - p.z) * right.x + t;
  };
  const start = along();
  for (let i = 1; i <= 30; i++) { camera.position.set(.02 * i, 1.4, -0.42 * i); assert.ok(Math.abs(along() - start) < 1e-9, 'step ' + i); }
  // A cut keeps the travel (the pattern re-rolls once), and the travel wraps into [0, period).
  const before = travel.travel;
  camera.position.set(500, 1.4, 500); along();
  assert.equal(travel.travel, before);
  for (let i = 0; i < 4000; i++) { camera.position.z -= .9; along(); }
  assert.ok(travel.travel >= 0 && travel.travel < ROAD_GLOW_PERIOD);
  travel.reset();
  camera.position.set(0, 0, 0); along();
  assert.ok(travel.travel >= 0 && travel.travel < ROAD_GLOW_PERIOD);
});

test('round twenty-five (road): on, two small passes before the composite; the settings row carries travel, duty and cap', t => {
  const { surfaces, render, material, camera, shared } = roadFrame(t);
  surfaces.configure(ON);
  const names = render();
  const composite = names.indexOf(COMPOSITE), trace = names.indexOf('SORA pixel-art wet trace');
  assert.ok(trace >= 0 && trace < names.indexOf(GATHER) && names.indexOf(GATHER) < names.indexOf(GLOW) && names.indexOf(GLOW) < composite);
  const glow = material(GLOW), gather = material(GATHER);
  assert.equal(glow.target!.width, 209); assert.equal(glow.target!.height, 119);
  assert.equal(gather.target!.width, 209); assert.equal(gather.target!.height, 118);
  assert.equal(glow.target!.texture.magFilter, THREE.LinearFilter, 'the composite samples the glow bilinearly');
  assert.equal(material(COMPOSITE).material.uniforms.roadGlow!.value, glow.target!.texture);
  const d = SURFACE_DEFAULTS, u = glow.material.uniforms;
  assert.deepEqual(u.roadGlowParams!.value.toArray(), [d.wetRoadGlowGain, 0], 'no history on the first frame');
  assert.deepEqual(u.roadGlowStroke!.value.toArray().slice(2), [d.wetRoadGlowDuty, d.wetRoadGlowCap]);
  assert.deepEqual(u.roadGlowShape!.value.toArray(), [d.wetRoadGlowCells, d.wetRoadGlowRows, d.wetRoadGlowFloor, d.wetRoadGlowStretch]);
  camera.position.set(0, 0, -2.75);
  render();
  assert.equal(u.roadGlowParams!.value.y, d.wetRoadGlowHold, 'the second frame keeps a share of the first');
  assert.equal(u.roadGlowStroke!.value.x + u.roadGlowStroke!.value.y, 2.75, 'whole metres and fraction of the travel');
  assert.equal(u.roadGlowStroke!.value.x, 2);
  // The two glow targets alternate; the composite reads this frame's.
  const first = material(COMPOSITE).material.uniforms.roadGlow!.value;
  render();
  assert.notEqual(material(COMPOSITE).material.uniforms.roadGlow!.value, first);
  assert.equal(material(COMPOSITE).material.uniforms.roadGlow!.value, material(GLOW).target!.texture);
  // No history across a camera cut, or on the first frame after the glow comes back on.
  shared.artHasPrevious.value = 0;
  render();
  assert.equal(material(GLOW).material.uniforms.roadGlowParams!.value.y, 0, 'a cut drops the history');
  shared.artHasPrevious.value = 1;
  render();
  assert.equal(material(GLOW).material.uniforms.roadGlowParams!.value.y, d.wetRoadGlowHold);
  // The surfaces' own reset (a production cut) drops it even while the pass still has a previous frame.
  surfaces.resetHistory(); render();
  assert.equal(material(GLOW).material.uniforms.roadGlowParams!.value.y, 0, 'resetHistory drops the history');
  surfaces.configure({ ...d, wetRoadGlow: 0 }); render();
  surfaces.configure({ ...d, wetRoadGlow: 1 }); render();
  assert.equal(material(GLOW).material.uniforms.roadGlowParams!.value.y, 0, 'none on the first frame back on');
  render();
  assert.equal(material(GLOW).material.uniforms.roadGlowParams!.value.y, d.wetRoadGlowHold);
  // Settings are bounded.
  surfaces.configure({ ...d, wetRoadGlow: 1, wetRoadGlowGain: NaN, wetRoadGlowCap: 9, wetRoadGlowDuty: -1, wetRoadGlowHold: 4, wetRoadGlowStretch: -3 });
  render();
  const v = material(GLOW).material.uniforms;
  assert.equal(v.roadGlowParams!.value.x, d.wetRoadGlowGain);
  assert.equal(v.roadGlowParams!.value.y, .9);
  assert.deepEqual(v.roadGlowStroke!.value.toArray().slice(2), [.01, .6]);
  assert.equal(v.roadGlowShape!.value.w, 0);
});

test('round twenty-five (road): wetRoadGlow 0, day and a dry road draw nothing and bind the zero texture', t => {
  const { surfaces, render, material } = roadFrame(t);
  const isZero = (texture: THREE.Texture) => texture instanceof THREE.DataTexture && texture.image.width === 1 && texture.image.height === 1
    && [...(texture.image.data as Uint8Array)].every(v => v === 0);
  surfaces.configure(ON);
  const on = render();
  const glowTexture = material(GLOW).target!.texture;
  surfaces.configure(SURFACE_DEFAULTS);
  assert.ok(render().includes(GLOW), 'the default draws the glow');
  surfaces.configure({ ...SURFACE_DEFAULTS, wetRoadGlow: 0 });
  const off = render();
  assert.ok(!off.includes(GLOW) && !off.includes(GATHER), 'no glow draws while off');
  const zero = material(COMPOSITE).material.uniforms.roadGlow!.value;
  assert.ok(isZero(zero), 'duty 0: the composite returns at once');
  assert.notEqual(zero, glowTexture);
  // The off frame's draws are round 25's: the surface stages without the glow passes.
  assert.deepEqual(on.filter(n => n !== GLOW && n !== GATHER), off);
  assert.deepEqual(render(), off);
  // Day: the gain is 0. A drying road (sunrise) or a dry one: no fine wet road. Neither draws the glow.
  surfaces.configure(ON);
  assert.ok(render().includes(GATHER));
  surfaces.setNight(0);
  assert.deepEqual(render(), off);
  assert.ok(isZero(material(COMPOSITE).material.uniforms.roadGlow!.value));
  surfaces.setNight(1);
  assert.ok(render().includes(GATHER), 'on again at night');
  surfaces.setWetness(.2, 0);
  assert.ok(!render().includes(GATHER));
  assert.ok(isZero(material(COMPOSITE).material.uniforms.roadGlow!.value));
  surfaces.setWetness(.9, 0);
  assert.ok(render().includes(GATHER));
  assert.equal(material(COMPOSITE).material.uniforms.roadGlow!.value, material(GLOW).target!.texture);
});

test('round twenty-five (road): the composite returns at duty 0 before any other work, outside a car\'s mirror, with no new uniform vectors', t => {
  const { surfaces, render, material } = roadFrame(t);
  surfaces.configure(ON);
  render();
  const shader = material(COMPOSITE).material.fragmentShader;
  assert.match(shader, /uniform sampler2D roadGlow;/);
  const body = shader.slice(shader.indexOf('vec3 roadGlowStrokes('));
  const early = body.indexOf('if (stroke.z <= 0.) return vec3(0.);');
  assert.ok(early > 0 && early < body.indexOf('textureLod(roadGlow'), 'the settings row is read first');
  // Inside the fine road's between, after the shoulder strokes, never through a car's mirror; never darker.
  const shoulder = shader.indexOf('if (fineShoulder.x > 0.) {'), call = shader.indexOf('vec3 strokes = roadGlowStrokes(cell, world, depth, cosine);');
  assert.ok(shoulder > 0 && call > shoulder && call < shader.indexOf('reflection = mix(between, streak, cover);'));
  assert.match(shader, /if \(!carGroundMirror\) \{\s*vec3 strokes = roadGlowStrokes\(cell, world, depth, cosine\);\s*if \(artLuminance\(strokes\) > 0\.\) between = max\(between, strokes\);/);
  // Anchored to the asphalt (the road's travel and the lateral anchoring), with a seamless wrap of the travel.
  assert.match(body, /float along = dot\(rel, vec3\(groundAcross\.z, 0\., -groundAcross\.x\)\) \+ stroke\.x \+ stroke\.y;/);
  assert.match(body, /float across = dot\(rel, groundAcross\.xyz\) \+ groundAcross\.w;/);
  assert.ok(body.includes(`${ROAD_GLOW_PERIOD * 64}.`));
  // At speed a stroke is several frames of travel long, and never splits below that.
  assert.match(body, /least = length\(surfaceMotion\.xz\) \* shape\.w;/);
  assert.match(body, /roadGlowLattice\(along, max\([^;]*, 2\. \* least\), 12701, [\d.]+, least, longSize\)/);
  assert.ok(body.includes(`roadGlowLattice(across + shift, cellMetres * shape.x, 12707, ${ROAD_GLOW_ACROSS_PERIOD * 64}., 0., wideSize)`), 'columns wrap with the lateral travel');
  assert.match(shader, /level - k && coarse \* \.5 >= least \? coarse \* \.5 : coarse;/);
  // A dab fades in over the bottom of the first tone's band (a wavering light never switches it fully on and off).
  assert.match(body, /float fade = rung == 1 \? smoothstep\(1\., 1\.4, entry\) : 1\.;\s*float next = rung < 3 \? smoothstep\(\.7, 1\., entry - float\(rung\)\) : 0\.;/);
  const vectors = fragmentVectors(shader);
  // 221 on the merged round: 220 after the cars' work plus one for the nature work's water columns. The glow adds none
  // (its settings ride in the glow texture's last row).
  assert.ok(vectors <= 221, 'the composite stays at round 25\'s 221 vectors (needs ' + vectors + ')');
  t.diagnostic('wet composite fragment uniform vectors: ' + vectors);
  for (const name of [GLOW, GATHER]) assert.ok(fragmentVectors(material(name).material.fragmentShader) <= 224, name);
});
