import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { readFileSync } from 'node:fs';

/**
 * Round 27 ROAD: the soaked film's pockets, run in WebGL2 (headless Chromium) through ROAD's own GLSL
 * (REAL_GROUND_GLSL), as the asphalt and PIPELINE's reflection rays call it (`soraRealWaterSlope` from the gloss).
 * Each case is a row of 512 samples 4 mm apart across the road (x) at a near pixel's footprint; the fragment writes the
 * slope's x and z as bytes (slope * 4 + .5).
 */
type Case = { gloss: number; travel: [number, number]; along: number; footprint?: number; pockets?: number; motion?: number; time?: number; tail?: number };

async function slopes(cases: readonly Case[], expression = 'soraRealWaterSlope(vec3(0.), xz, caseFootprint, caseGloss)', rain = 0, dense = 1): Promise<Array<{ x: number[]; z: number[] }>> {
  const { REAL_GROUND_GLSL, realGroundNoise, realGroundUniforms } = await import('../src/game/three/real/road-glsl');
  const { launchChromium } = await import('../scripts/lib/browser-launch.mjs');
  const glsl = `#version 300 es
precision highp float;
precision highp sampler2D;
${REAL_GROUND_GLSL}
uniform float caseGloss, caseAlong, caseFootprint;
out vec4 outColour;
void main() {
  vec2 xz = vec2(-193.1 + (gl_FragCoord.x - .5) * .004, -214.7 + caseAlong);
  vec2 slope = ${expression};
  outColour = vec4(clamp(slope * 4. + .5, 0., 1.), 0., 1.);
}`;
  const floats = Object.fromEntries(Object.entries(realGroundUniforms).filter(([, u]) => typeof u.value === 'number')
    .map(([name, u]) => [name, u.value as number]));
  Object.assign(floats, { soraRealRain: rain, soraRealWet: 1, soraRealDenseGain: dense });
  const noise = realGroundNoise();
  const { data, width } = noise.image as { data: Uint8Array; width: number };
  const browser = await launchChromium({ headless: true });
  try {
    const page = await browser.newPage();
    const args = { glsl, floats, size: width, noise: Buffer.from(data).toString('base64'), cases };
    return await page.evaluate(`((args) => { const { glsl, floats, noise, size, cases } = args;
      const canvas = document.createElement('canvas');
      canvas.width = 512; canvas.height = 1;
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
      return cases.map(function (c) {
        gl.uniform1f(gl.getUniformLocation(program, 'caseGloss'), c.gloss);
        gl.uniform1f(gl.getUniformLocation(program, 'caseAlong'), c.along);
        gl.uniform1f(gl.getUniformLocation(program, 'caseFootprint'), c.footprint === undefined ? .02 : c.footprint);
        gl.uniform1f(gl.getUniformLocation(program, 'soraRealPocketGain'), c.pockets === undefined ? 1 : c.pockets);
        if (c.tail !== undefined) gl.uniform1f(gl.getUniformLocation(program, 'soraRealPocketTail'), c.tail);
        gl.uniform1f(gl.getUniformLocation(program, 'soraRealMotion'), c.motion === undefined ? 1 : c.motion);
        gl.uniform2f(gl.getUniformLocation(program, 'soraRealTravel'), c.travel[0], c.travel[1]);
        gl.uniform1f(gl.getUniformLocation(program, 'soraRealTime'), c.time === undefined ? 0 : c.time);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        const pixels = new Uint8Array(512 * 4);
        gl.readPixels(0, 0, 512, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
        const x = [], z = [];
        for (let i = 0; i < 512; i++) { x.push((pixels[i * 4] / 255 - .5) / 4); z.push((pixels[i * 4 + 1] / 255 - .5) / 4); }
        return { x, z };
      });
    })(${JSON.stringify(args)})`) as Array<{ x: number[]; z: number[] }>;
  } finally { await browser.close(); }
}

const rms = (v: readonly number[]) => Math.sqrt(v.reduce((s, x) => s + x * x, 0) / v.length);
const diff = (a: readonly number[], b: readonly number[]) => a.map((v, i) => v - b[i]!);
/** Sign changes of the slope's deviation from its row mean: how often the row crosses from one tilt to another. */
const crossings = (v: readonly number[]) => {
  const mean = v.reduce((s, x) => s + x, 0) / v.length;
  let n = 0;
  for (let i = 1; i < v.length; i++) if ((v[i - 1]! - mean) * (v[i]! - mean) < 0) n++;
  return n;
};

test('a soaked film breaks into tilted pockets at the pixel\'s scale; calm water and thinner films do not', { timeout: 90_000 }, async () => {
  // 159 km/h is the stills' speed: 1.47 m per 30 Hz tick along -z (world.ts sets the paving travel per tick).
  const still: [number, number] = [0, 0], fast: [number, number] = [0, -1.47];
  const [soaked, flat, calm, damp, moving, movingAhead, standingAhead, ruled] = await slopes([
    { gloss: .93, travel: still, along: 0 },
    { gloss: .93, travel: still, along: 0, pockets: 0 },
    // NATURE's calm water (gloss .88) and a damp film: no pockets.
    { gloss: .88, travel: still, along: 0 },
    { gloss: .7, travel: still, along: 0 },
    { gloss: .93, travel: fast, along: 0 },
    { gloss: .93, travel: fast, along: -.25 },
    { gloss: .93, travel: still, along: -.25 },
    // The A/B switch: motion 0 ignores the travel.
    { gloss: .93, travel: fast, along: 0, motion: 0 },
  ]);
  const pockets = diff(soaked!.x, flat!.x);
  // Several percent of tilt across the road, crossing from tilt to tilt every few centimetres (cells of 5-10 cm here).
  assert.ok(rms(pockets) > .02, `pocket tilt rms ${rms(pockets)}`);
  assert.ok(crossings(soaked!.x) > 12, `crossings ${crossings(soaked!.x)} over 2 m`);
  // Gloss under the soaked film's window: the slope is the round-26 film's alone.
  for (const [name, row] of [['calm water', calm!], ['damp film', damp!]] as const)
    assert.ok(rms(row.x) < .4 * rms(soaked!.x), `${name}: rms ${rms(row.x)} against ${rms(soaked!.x)}`);
  // In motion the pockets keep their spread across the road (a still at speed is fragmented, not one smooth column)...
  assert.ok(rms(diff(moving!.x, flat!.x)) > .7 * rms(pockets), `moving rms ${rms(diff(moving!.x, flat!.x))}`);
  // ...and are drawn long along the travel: a pixel a quarter metre on reads the same pocket, so a frame's pattern holds
  // from one frame to the next instead of boiling, where standing the two rows are different pockets.
  const same = (a: readonly number[], b: readonly number[]) => a.filter((v, i) => Math.abs(v - b[i]!) < .004).length / a.length;
  assert.ok(same(moving!.x, movingAhead!.x) > .5, `moving rows alike ${same(moving!.x, movingAhead!.x)}`);
  assert.ok(same(soaked!.x, standingAhead!.x) < .3, `standing rows alike ${same(soaked!.x, standingAhead!.x)}`);
  assert.deepEqual(ruled!.x, soaked!.x, 'motion 0 is the standing read');
});

test('rain rings stay on the soaked road at the target\'s 63 km/h and fade only at race speeds', { timeout: 90_000 }, async () => {
  // Rows across the road at several places and moments (the rings are sparse in space and time), their slope as the
  // asphalt has it: the pixel's footprint .006 m across and down (soraRealRipples' vector form).
  const tick = (kmh: number): [number, number] => [0, -kmh / 3.6 / 30];
  const count = 48;
  const rows = (kmh: number) => Array.from({ length: count }, (_, i) => ({ gloss: .93, travel: tick(kmh), along: i * .37, time: i * .113, footprint: .006 }));
  const rings = 'soraRealRipples(xz, caseFootprint, vec2(caseFootprint, 0.), vec2(0., caseFootprint)).xy';
  // Compare all three speeds on the same WebGL context. Only the travel uniform changes between runs.
  const speeds = [0, 63, 250], samples = await slopes(speeds.flatMap(rows), rings, 1, 0);
  const energy = (index: number) => {
    const out = samples.slice(index * count, (index + 1) * count);
    assert.equal(out.length, count);
    return Math.sqrt(out.reduce((sum, row) => sum + rms(row.x) ** 2 + rms(row.z) ** 2, 0) / out.length);
  };
  const standing = energy(0), target = energy(1), race = energy(2);
  assert.ok(standing > 3e-4, `rings standing ${standing}`);
  // Round 26 had none left above about 50 km/h: the stills (taken at speed) showed a soaked road without one ring.
  assert.ok(target > .6 * standing, `rings at 63 km/h ${target} against ${standing} standing`);
  assert.ok(race < .5 * standing, `rings at 250 km/h ${race}: what a frame's travel smears is roughness`);
});

/** The real asphalt's fragment program as three compiles it (outside the real picture the decorators still compose). */
async function asphaltFragment(): Promise<string> {
  const { decorateRealAsphalt } = await import('../src/game/three/real/road');
  const { decorateRoadFinish } = await import('../src/game/three/road-finish');
  const material = new THREE.MeshStandardMaterial({ map: new THREE.Texture() });
  decorateRoadFinish(material).setEnabled(false);
  decorateRealAsphalt(material);
  const shader = { vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader,
    uniforms: {} } as unknown as Parameters<THREE.Material['onBeforeCompile']>[0];
  material.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
  return shader.fragmentShader;
}

test('a wet manhole cover and drain grate go dark with the road and sit in it (seam, collar), not a pale disc on black', async () => {
  const { REAL_ROAD_DEFAULTS } = await import('../src/game/three/real/road');
  const f = await asphaltFragment();
  // Under a full film each decal keeps at most twice the share of its albedo the asphalt keeps (round 26: .7 and .75
  // against the asphalt's .21, so the cover read as a dry disc).
  const wet = (sampler: string) => {
    const at = f.indexOf(`textureGrad(${sampler}`);
    const found = /sTex \* mix\(1\., ([\d.]+), sCover\)/.exec(f.slice(at, at + 1400));
    assert.ok(at > 0 && found, sampler);
    return Number(found[1]);
  };
  for (const sampler of ['soraRealManhole', 'soraRealGrate']) assert.ok(wet(sampler) <= 2 * REAL_ROAD_DEFAULTS.wetAlbedo, `${sampler} keeps ${wet(sampler)}`);
  // The cover's joint with its frame is a dark seam filtered by the pixel, and the asphalt laid round it a darker collar.
  assert.ok(f.includes('float sSeam = 1. - .8 * soraRealBand(sR, .309, .318, sRimF);'));
  assert.ok(/float sCollar = .+sR\)/.test(f) && f.includes('sAlbedo *= 1. - .3 * sCollar;'));
  // The cover's recesses take the film's lobe (only its studs and rim count as dry metal).
  assert.ok(f.includes('sMarked = max(sMarked, sIn * .6 * sRaised);'));
});

test('the Second Irohazaka is painted one way uphill in the real picture: two lanes, a white lane line, no centre line', async () => {
  const { decorateRealAsphalt, realRoadOneWay, setRealRoadCrossings } = await import('../src/game/three/real/road');
  const { decorateRoadFinish } = await import('../src/game/three/road-finish');
  assert.equal(realRoadOneWay('irohazaka-1986'), true);
  for (const route of ['tokyo-1986', 'kyoto-1986', 'nara-1986', 'aizu-wakamatsu-1986', 'yokohama-delivery-1986', undefined])
    assert.equal(realRoadOneWay(route), false, String(route));
  const material = new THREE.MeshStandardMaterial({ map: new THREE.Texture() });
  decorateRoadFinish(material).setEnabled(false);
  decorateRealAsphalt(material);
  const shader = { vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader,
    uniforms: {} } as unknown as Parameters<THREE.Material['onBeforeCompile']>[0];
  material.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
  const oneWay = shader.uniforms.soraRealOneWay!;
  // Each course build sets it from its route, so the next course never keeps the last one's paint.
  setRealRoadCrossings([], 'irohazaka-1986');
  assert.equal(oneWay.value, 1);
  setRealRoadCrossings([120], 'tokyo-1986');
  assert.equal(oneWay.value, 0);
  setRealRoadCrossings([], 'irohazaka-1986');
  setRealRoadCrossings([]);
  assert.equal(oneWay.value, 0, 'an arcade course (no route) is two-way');
  // One way: the yellow centre line goes, the dashed divider moves to the middle, the wheel tracks follow the two lanes.
  const f = shader.fragmentShader;
  assert.ok(f.includes('float sCentre = soraRealBand(sAcross, .07, .19, sFx) * (1. - soraRealOneWay);'));
  assert.ok(f.includes('float sDividerAt = mix(sMedian + sBoundary * sPitch, 0., soraRealOneWay);'));
  assert.ok(f.includes('sCount > 1.5 || soraRealOneWay > .5'));
  assert.ok(f.includes('float sFromLane = abs(sAcross - sLane);'));
  // The world passes each street course's route id (an arcade course has none).
  const world = readFileSync(new URL('../src/game/three/world.ts', import.meta.url), 'utf8');
  assert.ok(world.includes("setRealRoadCrossings(this.periodCity.active ? this.periodCity.zebraCrossings() : [], typeof course.key === 'number' ? undefined : (course.key as CompiledStreetTrack).id);"));
});

test('shopping streets take a pale pipe rail in the real picture, posts every 2.5 m; open roads keep the W-beam', async () => {
  const { pedestrianRail, PedestrianRails } = await import('../src/game/three/infrastructure');
  for (const district of ['kanda', 'town', 'nikko', 'onsen', 'residential', 'office', 'government']) assert.equal(pedestrianRail(district), true, district);
  for (const district of ['forest', 'park', 'moat', 'harbour', 'rural', undefined]) assert.equal(pedestrianRail(district), false, String(district));
  let finished = 0;
  const rails = new PedestrianRails(4, () => { finished++; });
  assert.equal(finished, 1, 'the world\'s lighting decorators, once');
  assert.ok(rails.material.customProgramCacheKey().endsWith(':sora-real-rail-paint-v1'), 'painted, not zinc');
  assert.equal(rails.rails.visible, false, 'nothing until a frame adds runs');
  rails.begin();
  for (let i = 0; i < 3; i++) rails.add(new THREE.Vector3(0, .7, -5 * i), new THREE.Vector3(0, .7, -5 * i - 5), 0);
  rails.end();
  assert.equal(rails.rails.count, 3); assert.equal(rails.posts.count, 6);
  // A run's rail spans it; its posts stand on the ground at its start and halfway, their caps at the top pipe.
  const m = new THREE.Matrix4(), at = new THREE.Vector3();
  rails.posts.getMatrixAt(1, m); at.setFromMatrixPosition(m);
  assert.ok(Math.abs(at.z + 2.5) < 1e-6 && Math.abs(at.y - .43) < 1e-6, `post at ${at.toArray()}`);
  rails.rails.getMatrixAt(0, m); const scale = new THREE.Vector3(); m.decompose(at, new THREE.Quaternion(), scale);
  assert.ok(Math.abs(scale.z - 5) < 1e-6 && Math.abs(at.z + 2.5) < 1e-6);
  // Never more than its capacity; an empty frame hides it (a Settings switch to pixel adds none).
  rails.begin();
  for (let i = 0; i < 9; i++) rails.add(new THREE.Vector3(0, .7, -5 * i), new THREE.Vector3(0, .7, -5 * i - 5), 0);
  rails.end();
  assert.equal(rails.rails.count, 4); assert.equal(rails.posts.count, 8);
  rails.begin(); rails.end();
  assert.equal(rails.rails.visible, false); assert.equal(rails.posts.visible, false);
  // The world puts a run there only in the real picture, on a pipe-rail district, in place of that run's W-beam; the
  // rails exist only once the picture has been real, and leave the scene when it is not (the switch proof's twins).
  const world = readFileSync(new URL('../src/game/three/world.ts', import.meta.url), 'utf8');
  assert.ok(world.includes('const district = this.periodDistrictAt?.(p, side as -1 | 1);'));
  assert.ok(world.includes('if (pipes && pedestrianRail(district)) {'));
  assert.ok(world.includes('if (rails?.rails.parent) this.scene.remove(rails.rails, rails.posts);'));
  assert.ok(world.includes('private pedestrianRails: PedestrianRails | null = null;'));
});

test('pedestrian rail sleeves enclose the pipe ends on both sides of each post in a single indexed draw', async t => {
  const { pedestrianPostGeometry } = await import('../src/game/three/infrastructure');
  const geometry = pedestrianPostGeometry();
  const material = new THREE.MeshBasicMaterial();
  t.after(() => { geometry.dispose(); material.dispose(); });
  assert.equal(geometry.groups.length, 0);
  assert.ok(geometry.index && geometry.index.count / 3 <= 310);
  const post = new THREE.Mesh(geometry, material);
  const ray = new THREE.Raycaster();
  for (const sign of [-1, 1]) for (const [y, tube] of [[.37, .035], [.02, .026]]) {
    // Look straight down each pipe towards the end cap, then across the
    // sleeve at the point where the split casting clamps around the pipe.
    ray.set(new THREE.Vector3(.01, y, sign), new THREE.Vector3(0, 0, -sign));
    assert.ok(Math.abs(ray.intersectObject(post)[0]!.point.z - sign * .118) < 1e-6);
    ray.set(new THREE.Vector3(.5, y, sign * .093), new THREE.Vector3(-1, 0, 0));
    assert.ok(ray.intersectObject(post)[0]!.point.x > tube + .01);
  }
});

test('by day the kerb strip is dusty and its edge line dusted over, the wheel tracks polished; rain washes the dust off', async () => {
  const f = await asphaltFragment();
  // Dust over the outer metre, only on a dry road (gone by a wetness of .4); the last 25 cm stained dark.
  assert.ok(f.includes('float sDry0 = 1. - smoothstep(.05, .4, sWet);'));
  assert.ok(/float sDust = smoothstep\(sHalf - 1\.3, sHalf - \.5, sAcross\)/.test(f));
  assert.ok(f.includes('sDust * sDry0) * (1. - .4 * sStain);'));
  assert.ok(f.includes('float sEdgeLine = sUnmarked ? 0. : soraRealBand(sAcross, sLaneEdge - .075, sLaneEdge + .075, sFx) * (1. - .5 * sDust * sDry0);'));
  // The dust is computed before the paint reads it.
  assert.ok(f.indexOf('float sDust =') < f.indexOf('float sEdgeLine ='));
  // Polished tracks: smoother and paler than round 26's (-.1 roughness; fifth pass +15% albedo, so they show by day).
  assert.ok(f.includes('float sDry = clamp(.56 + .38 * sScanRough - .13 * sRut + .08 * sTraffic.y, .48, .98);') && f.includes('(1. + .3 * sRut * (1. - sCover))'));
});

test('on a soaked road a lamp goes through the lamp-wide lobe alone: GGX is not computed and then thrown away', async () => {
  const { REAL_ROAD_DEFAULTS } = await import('../src/game/three/real/road');
  const f = await asphaltFragment();
  const wrapper = f.slice(f.indexOf('void soraRealPaintDirect('), f.indexOf('void main() {'));
  // Where the pixel is all film the wrapper skips RE_Direct and adds three's diffuse (with its Fresnel share) itself.
  assert.ok(wrapper.includes('bool filmOnly = filmLobe >= 1.;'));
  assert.ok(wrapper.includes('if (!filmOnly) RE_Direct('));
  assert.ok(wrapper.includes('if (filmOnly) reflectedLight.directDiffuse += filmNL * directLight.color * BRDF_Lambert(material.diffuseContribution)'));
  // The lobe is short-tailed (Beckmann), softly capped at the lamp's mirror brightness, and has an A/B switch.
  assert.ok(wrapper.includes('float filmD = exp((filmH2 - 1.) / (filmA2 * filmH2)) / (PI * filmA2 * filmH2 * filmH2);'));
  assert.ok(wrapper.includes('filmSpecular *= soraRealLampMirror * (1. - exp(-filmPeak / soraRealLampMirror)) / filmPeak;'));
  // Round 27, fourth pass: with the period paint on, soaked paint is film too (its pockets and long columns), so the
  // lobe leaves out only dry or damp paint.
  assert.ok(f.includes('soraRealFilmLobe = soraRealFilmLobeGain * max(sCover * sSoaked * (1. - sTops), sPool) * (1. - clamp(sMarked - .85 * sSoaked * sPainted * soraRealPeriodPaint, 0., 1.));'));
  assert.equal(REAL_ROAD_DEFAULTS.filmLobe, 1);
});

test('second pass: a tail of the pockets tilts far, so a light up the street lands on pockets all the way down the road', { timeout: 90_000 }, async () => {
  const still: [number, number] = [0, 0];
  const rows = (tail: number) => Array.from({ length: 8 }, (_, i) => ({ gloss: .93, travel: still, along: i * .31, tail }));
  const steep = async (tail: number) => {
    const out = await slopes(rows(tail));
    const all = out.flatMap(row => row.x.map((x, i) => Math.hypot(x, row.z[i]!)));
    return { share: all.filter(v => v > .12).length / all.length, median: all.sort((a, b) => a - b)[all.length >> 1]! };
  };
  const even = await steep(0), tailed = await steep(4);
  // The first pass's even tilts stay under about .1 (tilt and dish together); the tail sends some cells
  // well past it, the stone tops' wet faces, while most pockets keep within a few degrees of level.
  assert.ok(even.share < .01, `even tilts: ${even.share} over .12`);
  assert.ok(tailed.share > .03, `tailed tilts: ${tailed.share} over .12`);
  assert.ok(Math.abs(tailed.median - even.median) < .015, `most pockets stay near level: median ${tailed.median} against ${even.median}`);
});

test('second pass: the sun keeps its long glare on the wet road; only lamps take the lamp-wide lobe', async () => {
  const f = await asphaltFragment();
  const wrapper = f.slice(f.indexOf('void soraRealPaintDirect('), f.indexOf('#define RE_Direct soraRealPaintDirect'));
  // A directional light reaches RE_Direct with its own uniform's direction: compared exactly, it is told from a lamp.
  assert.ok(f.includes('for (int i = 0; i < NUM_DIR_LIGHTS; i++) if (directionalLights[i].direction == direction) return true;'));
  assert.ok(wrapper.includes('float filmLobe = soraRealSkyLight(directLight.direction) ? 0. : soraRealFilmLobe;'));
  assert.ok(wrapper.includes('bool filmOnly = filmLobe >= 1.;'));
  assert.ok(!wrapper.includes('mix(specularAdded, filmSpecular, soraRealFilmLobe)'), 'the lobe share is the per-light one');
});

test('second pass: the soaked road carries a sheen of the street through its rough share, with water\'s Fresnel', async () => {
  const { realRoadOptions } = await import('../src/game/three/real/road');
  const f = await asphaltFragment();
  const at = f.indexOf('getIBLRadiance(geometryViewDir, geometryNormal, soraRealSheenRough)');
  assert.ok(at > 0, 'the sheen reads the environment at the rough share\'s roughness');
  // After the pipeline's gloss rule took the mirror's share of the environment away, so the sheen is not removed with it.
  assert.ok(f.indexOf('reflectedLight.indirectSpecular *= 1.0 - soraRealGloss * soraRealSsrOn;') < at);
  assert.ok(f.includes('soraRealSheenShare = max(sCover * sSoaked, sPool) * mix(1., soraRealPaintSheen, sPainted);'));
  assert.ok(realRoadOptions().sheen > 0 && realRoadOptions().sheenRough > .1);
});

test('second pass: soaked pavements go dark and glossy, just under the pockets\' band (no pocket cost there)', async () => {
  const { REAL_COVERS } = await import('../src/game/three/real/road');
  for (const cover of [REAL_COVERS.kerb, REAL_COVERS.paving, REAL_COVERS.gutter]) {
    const gloss = 1 - cover.wet;
    // soraRealWaterSlope's soaked band (pockets) starts at .895: the flags' film stays a hair under it, and glossy.
    assert.ok(gloss > .85 && gloss < .895, `${cover.key}: soaked gloss ${gloss}`);
    assert.ok(cover.darken < .5, `${cover.key}: soaked flags keep ${cover.darken} of their albedo`);
  }
});

test('second pass: the quality ladder drops the pockets next after the occlusion, at full scale, for shading and rays alike', async () => {
  const { QUALITY_LADDER, rungCost } = await import('../src/game/three/real/scale');
  const { setRealGroundSlope, setRealGroundRung } = await import('../src/game/three/real/ground-detail');
  const { REAL_GROUND_GLSL, realGroundUniforms } = await import('../src/game/three/real/road-glsl');
  const first = QUALITY_LADDER.findIndex(rung => rung.pockets === false);
  assert.equal(first, 2);
  assert.equal(QUALITY_LADDER[first]!.scale, 1);
  assert.ok(QUALITY_LADDER.slice(first).every(rung => rung.pockets === false), 'no later rung brings them back');
  assert.ok(rungCost(QUALITY_LADDER[first]!) < rungCost(QUALITY_LADDER[first - 1]!));
  // The pipeline reports each rung; the ground's shared uniform (materials and reflection rays) follows.
  setRealGroundSlope(REAL_GROUND_GLSL, realGroundUniforms);
  setRealGroundRung(QUALITY_LADDER[first]!);
  assert.equal(realGroundUniforms.soraRealPocketRung.value, 0);
  setRealGroundRung(QUALITY_LADDER[0]!);
  assert.equal(realGroundUniforms.soraRealPocketRung.value, 1);
  assert.ok(REAL_GROUND_GLSL.includes('soraRealPocketGain * soraRealPocketRung'));
});

test('third pass: the Irohazaka one-way paint is a live option, on by default, and off gives the two-way paint back', async () => {
  const { decorateRealAsphalt, setRealRoadCrossings, realRoadOptions } = await import('../src/game/three/real/road');
  const { configureReal, resetReal } = await import('../src/game/three/real/options');
  const { decorateRoadFinish } = await import('../src/game/three/road-finish');
  const material = new THREE.MeshStandardMaterial({ map: new THREE.Texture() });
  decorateRoadFinish(material).setEnabled(false);
  decorateRealAsphalt(material);
  const shader = { vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader,
    uniforms: {} } as unknown as Parameters<THREE.Material['onBeforeCompile']>[0];
  material.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
  const oneWay = shader.uniforms.soraRealOneWay!;
  assert.equal(realRoadOptions().oneWay, 1);
  setRealRoadCrossings([], 'irohazaka-1986');
  assert.equal(oneWay.value, 1);
  configureReal('road', { oneWay: 0 });
  assert.equal(oneWay.value, 0, 'the option switches the course built');
  setRealRoadCrossings([], 'irohazaka-1986');
  assert.equal(oneWay.value, 0, 'and the next build keeps it');
  configureReal('road', { oneWay: 1 });
  assert.equal(oneWay.value, 1);
  setRealRoadCrossings([], 'tokyo-1986');
  assert.equal(oneWay.value, 0, 'a two-way course stays two-way');
  resetReal('road');
});

test('third pass: a soaked film draws each light down the road as a long column; a soaked miss reads the lit street blurred', { timeout: 90_000 }, async () => {
  const { reflectFragment, reflectComposeFragment } = await import('../src/game/three/real/pipeline-glsl');
  const { realSoakedTail, realGroundSlope } = await import('../src/game/three/real/ground-detail');
  const { realRoadOptions } = await import('../src/game/three/real/road');
  const compose = reflectComposeFragment('', 3);
  // The longest level, on the soaked band only, softly capped; the late layer's ownership (alpha) is untouched.
  assert.ok(compose.includes('float soaked = soakedTail.x * smoothstep(0.895, 0.905, gloss) * (1.0 - smoothstep(0.97, 0.975, gloss));'));
  assert.ok(compose.includes('vec4 t = levelAt(3, vUv);'));
  assert.ok(compose.includes('/ (1.0 + dot(rt, vec3(0.2126, 0.7152, 0.0722)) / soakedTail.y)'));
  assert.ok(compose.includes('fragColor = vec4(colour, 1.0 - carShare);'));
  assert.ok(reflectFragment(realGroundSlope().glsl).includes('environment(worldPosition, toWorld * ray, max(roughness, soraRealGroundMissRoughness(gloss)))'));
  // The road's options set the columns; the composite draws them only while the pass redraws the stretch pyramid
  // (review: with \`stretch\` 0 its longest level is an old frame's, a frozen column).
  const { updateRealSoakedTail } = await import('../src/game/three/real/ground-detail');
  realRoadOptions();
  updateRealSoakedTail(true);
  assert.equal(realSoakedTail.value.x, realRoadOptions().soakedTail);
  updateRealSoakedTail(false);
  assert.equal(realSoakedTail.value.x, 0, 'no pyramid, no column');
  assert.equal(realSoakedTail.value.y, realRoadOptions().soakedTailCap);
  updateRealSoakedTail(true);
  const pass = readFileSync(new URL('../src/game/three/real/pass.ts', import.meta.url), 'utf8');
  assert.ok(pass.includes('updateRealSoakedTail(pipelineOptions.stretch > 0);'), 'the pass reports whether it drew the pyramid');
  // The miss rule on the GPU: the soaked band only (decoded through the slope helper's byte encoding, offset by .1).
  const [soaked, standing, film] = await slopes([{ gloss: .93, travel: [0, 0], along: 0 }, { gloss: .99, travel: [0, 0], along: 0 },
    { gloss: .8, travel: [0, 0], along: 0 }], 'vec2(soraRealGroundMissRoughness(caseGloss) - .1, 0.)');
  assert.ok(Math.abs(soaked!.x[0]! + .1 - realRoadOptions().missRough) < .01, `soaked ${soaked!.x[0]! + .1}`);
  assert.ok(Math.abs(standing!.x[0]! + .1) < .01 && Math.abs(film!.x[0]! + .1) < .01);
});

test('third pass: the reflection rays take one octave of pockets (the nearest), the material the cross-fade over a fifth', async () => {
  const { REAL_GROUND_GLSL } = await import('../src/game/three/real/road-glsl');
  const ray = REAL_GROUND_GLSL.slice(REAL_GROUND_GLSL.indexOf('vec2 soraRealPocketsRay('));
  assert.ok(ray.includes('k = floor(lod + .5)'));
  assert.equal(ray.slice(0, ray.indexOf('\n}')).split('soraRGPocketOctave(').length - 1, 1, 'one cell search per ray');
  assert.ok(REAL_GROUND_GLSL.includes('vec3(soraRealPocketsRay(xz, footprint, soraRGTravel()), 0.)'));
  assert.ok(REAL_GROUND_GLSL.includes('float w = smoothstep(.4, .6, t);'));
  // The pockets still break a soaked film's ray slope into tilts (the 4-argument form is the rays' and the covers').
  const [soaked, flat] = await slopes([{ gloss: .93, travel: [0, 0], along: 0 }, { gloss: .93, travel: [0, 0], along: 0, pockets: 0 }]);
  assert.ok(rms(diff(soaked!.x, flat!.x)) > .02);
});

test('review: the water bands are one set of numbers, behaving as the shaders do (CPU mirrors, GPU parity)', { timeout: 90_000 }, async () => {
  const { WATER_BANDS, pooledShare, soakedShare, missRoughness, soakedColumn } = await import('../src/game/three/real/ground-detail');
  const { reflectComposeFragment } = await import('../src/game/three/real/pipeline-glsl');
  const { REAL_GROUND_GLSL } = await import('../src/game/three/real/road-glsl');
  const { realRoadOptions } = await import('../src/game/three/real/road');
  // Behaviour: the soaked band (pockets, columns, the miss rule) holds the soaked asphalt (.9-.97) and nothing else:
  // not a damp film, not NATURE's calm water (.88), not standing water; standing water from .975.
  for (const g of [.5, .8, .88, .89, .98, 1]) assert.equal(soakedShare(g), 0, `no pockets at gloss ${g}`);
  for (const g of [.905, .93, .95, .965]) assert.equal(soakedShare(g), 1, `pockets at gloss ${g}`);
  assert.equal(pooledShare(.96), 0); assert.equal(pooledShare(.975), 1);
  // The soaked pavements (gloss .89) stay a hair under the band, so they pay for no pockets.
  assert.ok(WATER_BANDS.soakedFrom > .89);
  // The columns are softly capped: however bright the reflected light, a column adds under gain x ceiling.
  const { soakedTail, soakedTailCap } = realRoadOptions();
  for (const lum of [.1, 1, 10, 1000]) assert.ok(soakedColumn(.93, lum, soakedTail, soakedTailCap) < soakedTail * soakedTailCap);
  assert.ok(soakedColumn(.93, .05, soakedTail, soakedTailCap) > .9 * soakedTail * .05, 'a dim reflection passes almost whole');
  assert.equal(soakedColumn(.99, 10, soakedTail, soakedTailCap), 0, 'standing water draws no column');
  // Parity: the shaders are built from these numbers (the composite's band reads them) ...
  const compose = reflectComposeFragment('', 3);
  assert.ok(compose.includes(`smoothstep(${WATER_BANDS.soakedFrom}, ${WATER_BANDS.soakedFull}, gloss) * (1.0 - smoothstep(${WATER_BANDS.pooledFrom}, ${WATER_BANDS.pooledFull}, gloss))`));
  assert.ok(!REAL_GROUND_GLSL.includes('.895') || REAL_GROUND_GLSL.includes(String(WATER_BANDS.soakedFrom)));
  // ... and the GPU's miss rule agrees with the CPU mirror across the band edges (decoded through the slope helper).
  const glosses = [.85, .9, .91, .95, .972, .99];
  const got = await slopes(glosses.map(gloss => ({ gloss, travel: [0, 0] as [number, number], along: 0 })), 'vec2(soraRealGroundMissRoughness(caseGloss) - .1, 0.)');
  glosses.forEach((g, i) => assert.ok(Math.abs(got[i]!.x[0]! + .1 - missRoughness(g, realRoadOptions().missRough)) < .01, `gloss ${g}: ${got[i]!.x[0]! + .1}`));
});

test('fifth pass: dry asphalt is aged mid grey (.10-.18), the mountain roads paler, their paint worn; a soaked road is unchanged', async () => {
  // The scan's mean linear albedo, measured from public/assets/materials/asphalt_02/color.jpg (luminance .114).
  const { REAL_ROAD_DEFAULTS } = await import('../src/game/three/real/road');
  const SCAN = .114, o = REAL_ROAD_DEFAULTS;
  const town = SCAN * o.albedo * o.dryLift, mountain = town * o.mountainAge;
  assert.ok(town >= .12 && town <= .16, `town asphalt ${town.toFixed(3)}`);
  assert.ok(mountain > town && mountain <= .18, `old mountain asphalt ${mountain.toFixed(3)}`);
  // Paint against the asphalt in the same light: fresh .62 in town, worn on the mountain; neither glares at 6:1 as before.
  assert.ok(.62 / town < 5 && .62 * o.paintWear / mountain < 4 && o.paintWear < 1);
  // Under a complete film the albedo is wetAlbedo alone, as before the lift (the soaked road and the night hero keep it).
  assert.equal(o.wetAlbedo, .21);
});

test('fifth pass: by day the paint\'s glow falls, the low sun bounces warm onto the road and the scan\'s occlusion eases; at night and soaked, none of it', async () => {
  const { decorateRealAsphalt, updateRealGround, REAL_ROAD_DEFAULTS } = await import('../src/game/three/real/road');
  const { useRealLight, realLight } = await import('../src/game/three/real/frame');
  const { decorateRoadFinish } = await import('../src/game/three/road-finish');
  const material = new THREE.MeshStandardMaterial({ map: new THREE.Texture() });
  decorateRoadFinish(material).setEnabled(false);
  decorateRealAsphalt(material);
  const shader = { vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader,
    uniforms: {} } as unknown as Parameters<THREE.Material['onBeforeCompile']>[0];
  material.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
  const u = shader.uniforms, o = REAL_ROAD_DEFAULTS, previous = realLight();
  // The occlusion share reaches three's own chunk (scaled there, restored after it).
  const f = shader.fragmentShader, define = f.indexOf('#define aoMapIntensity (aoMapIntensity * soraRealAoShare)');
  assert.ok(define > 0 && define < f.indexOf('#include <aomap_fragment>') && f.indexOf('#undef aoMapIntensity') > f.indexOf('#include <aomap_fragment>'));
  const sun = new THREE.Color(1, .7, .4);
  try {
    useRealLight({ ...previous, night: 0, key: { colour: sun, intensity: 3 } } as typeof previous);
    updateRealGround(0, 0, 0);
    assert.ok(Math.abs(u.soraRealPaintGlow!.value - o.paintGlow * o.dayGlow) < 1e-9, 'day: the glow floor falls');
    const bounce = u.soraRealBounce!.value as THREE.Vector3;
    assert.ok(Math.abs(bounce.x - 3 * o.bounce) < 1e-9 && Math.abs(bounce.z - .4 * 3 * o.bounce) < 1e-9 && bounce.x > bounce.z, 'day: warm bounce');
    assert.ok(Math.abs(u.soraRealAoShare!.value - o.dryAo) < 1e-9, 'day, dry: the scan\'s occlusion eased');
    updateRealGround(1, 0, 0);
    assert.equal(u.soraRealAoShare!.value, 1, 'soaked: all of it');
    useRealLight({ ...previous, night: 1, key: { colour: sun, intensity: 3 } } as typeof previous);
    updateRealGround(1, 0, 0);
    assert.equal(u.soraRealPaintGlow!.value, o.paintGlow, 'night: the glow floor whole');
    assert.equal(bounce.length(), 0, 'night: no bounce');
    // No light published (night unknown): as before the pass.
    useRealLight(previous);
    updateRealGround(0, 0, 0);
    assert.equal(u.soraRealPaintGlow!.value, o.paintGlow);
    assert.equal(bounce.length(), 0);
  } finally { useRealLight(previous); updateRealGround(0, 0, 0); }
});

test('fifth pass: soaked paint stays legible: a thin rough film over its full albedo, none of the road\'s sheen, out of the pockets\' band', async () => {
  const { REAL_ROAD_DEFAULTS: o } = await import('../src/game/three/real/road');
  const { soakedShare } = await import('../src/game/three/real/ground-detail');
  // Rougher than the asphalt's mirror (.1 before): the paint reads the sky's average, not the road's mirror image.
  assert.ok(o.paintSoakedRough >= .3, `soaked paint roughness ${o.paintSoakedRough}`);
  assert.equal(soakedShare(1 - o.paintSoakedRough), 0, 'no pockets or columns on the paint itself');
  // Its albedo under the film whole, and none of the sheen that lifted road and lettering alike.
  assert.ok(o.paintSoakedBase >= .95 && o.paintSheen === 0);
  const f = await asphaltFragment();
  assert.ok(f.includes('soraRealPeriodPaint > .5 ? soraRealPaintSoakedRough : .3'));
});

/**
 * The samplers a fragment shader binds once three has resolved it: includes expanded from THREE.ShaderChunk, the
 * preprocessor run with `defines` (#if/#ifdef/#ifndef/#elif/#else/#endif, #define/#undef), and a declared sampler
 * counted (its array length) only where the surviving code reads it, as the driver's active uniforms are.
 */
function activeSamplers(source: string, defines: Record<string, number>): Map<string, number> {
  const chunks = THREE.ShaderChunk as unknown as Record<string, string>;
  const resolve = (s: string): string => s.replace(/^[ \t]*#include +<(\w+)>/gm, (_, name: string) => resolve(chunks[name] ?? ''));
  const macros = new Map(Object.entries(defines));
  const evaluate = (expression: string): boolean => {
    const js = expression.replace(/defined\s*\(\s*(\w+)\s*\)|defined\s+(\w+)/g, (_, a?: string, b?: string) => macros.has((a ?? b)!) ? '1' : '0')
      .replace(/[A-Za-z_]\w*/g, name => String(macros.get(name) ?? 0));
    return Boolean(new Function(`return (${js});`)());
  };
  const stack: Array<{ on: boolean; taken: boolean; parent: boolean }> = [];
  const live = () => stack.every(s => s.on);
  const kept: string[] = [];
  for (const line of resolve(source).split('\n')) {
    const d = /^\s*#\s*(\w+)\s*(.*)$/.exec(line);
    if (!d) { if (live()) kept.push(line); continue; }
    const [, op, rest] = d as unknown as [string, string, string];
    const parent = live();
    if (op === 'ifdef' || op === 'ifndef' || op === 'if') {
      const on = op === 'if' ? evaluate(rest) : (macros.has(rest.trim()) === (op === 'ifdef'));
      stack.push({ on, taken: on, parent });
    } else if (op === 'elif') { const top = stack.at(-1)!; top.on = !top.taken && evaluate(rest); top.taken ||= top.on; }
    else if (op === 'else') { const top = stack.at(-1)!; top.on = !top.taken; top.taken = true; }
    else if (op === 'endif') stack.pop();
    else if (parent && op === 'define') { const [name, ...value] = rest.trim().split(/\s+/); if (!name!.includes('(')) macros.set(name!, Number(value.join(' ')) || 1); }
    else if (parent && op === 'undef') macros.delete(rest.trim());
  }
  const code = kept.join('\n'), out = new Map<string, number>();
  for (const m of code.matchAll(/uniform\s+(?:(?:highp|mediump|lowp)\s+)?[iu]?sampler\w+\s+(\w+)\s*(?:\[\s*(\w+)\s*\])?\s*;/g)) {
    const [declaration, name, size] = m as unknown as [string, string, string | undefined];
    const reads = code.split(declaration).join('').match(new RegExp(`\\b${name}\\b`, 'g'));
    if (reads) out.set(name, size === undefined ? 1 : Number(/^\d+$/.test(size) ? size : macros.get(size) ?? 1));
  }
  return out;
}

test('sixth pass: the real asphalt binds at most 15 texture units with FRAME\'s occlusion on (the WebGL 2 minimum is 16)', async () => {
  const { decorateRealAsphalt } = await import('../src/game/three/real/road');
  const { installRealAo, uninstallRealAo } = await import('../src/game/three/real/ao');
  const { installSkyView, uninstallSkyView } = await import('../src/game/three/real/light-skyview');
  // Vite's import.meta.env (the asset base) does not exist in node: vehicle-ambient reads it when built.
  const { registerHooks } = await import('node:module');
  registerHooks({ load(url, context, next) {
    const loaded = next(url, context);
    if (!url.includes('/src/game/three/vehicle-ambient') || loaded.source == null) return loaded;
    return { ...loaded, source: String(loaded.source).replaceAll('import.meta.env.BASE_URL', '"/"') };
  } });
  const { VehicleAmbientOcclusion } = await import('../src/game/three/vehicle-ambient');
  const { StreetPoolField } = await import('../src/game/three/street-pools');
  const { decorateRoadFinish } = await import('../src/game/three/road-finish');
  installRealAo(); installSkyView();
  try {
    // The road as world.ts builds it in the real picture: the scan's ARM as roughness and occlusion, no metalness map.
    const arm = new THREE.Texture();
    const material = new THREE.MeshStandardMaterial({ map: new THREE.Texture(), normalMap: new THREE.Texture(), roughnessMap: arm, aoMap: arm, metalness: 0 });
    new VehicleAmbientOcclusion().decorate(material);
    decorateRoadFinish(material).setEnabled(false);
    const pools = new StreetPoolField(); pools.enabled = true; pools.decorate(material);
    decorateRealAsphalt(material);
    const shader = { vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader,
      uniforms: {} } as unknown as Parameters<THREE.Material['onBeforeCompile']>[0];
    material.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
    // A lit, shadowed, environment-mapped opaque standard program (the key's shadow; the lamps are the pools' own).
    const defines = { STANDARD: 1, OPAQUE: 1, USE_MAP: 1, USE_NORMALMAP: 1, USE_NORMALMAP_TANGENTSPACE: 1, USE_ROUGHNESSMAP: 1,
      USE_AOMAP: 1, USE_ENVMAP: 1, ENVMAP_TYPE_CUBE_UV: 1, ENVMAP_MODE_REFLECTION: 1, USE_SHADOWMAP: 1, SHADOWMAP_TYPE_PCF: 1,
      NUM_DIR_LIGHTS: 1, NUM_DIR_LIGHT_SHADOWS: 1, NUM_SPOT_LIGHTS: 0, NUM_POINT_LIGHTS: 0, NUM_HEMI_LIGHTS: 1, NUM_RECT_AREA_LIGHTS: 0,
      NUM_SPOT_LIGHT_SHADOWS: 0, NUM_POINT_LIGHT_SHADOWS: 0, NUM_SPOT_LIGHT_MAPS: 0, NUM_SPOT_LIGHT_COORDS: 0, NUM_CLIPPING_PLANES: 0, UNION_CLIPPING_PLANES: 0 };
    const samplers = activeSamplers(shader.fragmentShader, defines);
    const units = [...samplers.values()].reduce((a, b) => a + b, 0);
    // FRAME's occlusion and LIGHT's street canyon are in it (the count is theirs too) ...
    assert.ok(samplers.has('soraRealAoMap') && samplers.has('soraSkyMap') && samplers.has('soraStreetPools'), [...samplers.keys()].join(' '));
    assert.ok(units <= 15, `${units} units: ${[...samplers.keys()].join(' ')}`);
    // ... the scan's occlusion is read through its roughness map (the same texture), not a sampler of its own.
    assert.ok(!samplers.has('aoMap') && samplers.has('roughnessMap'));
  } finally { uninstallSkyView(); uninstallRealAo(); }
});

test('sixth pass: a road going from dry to wet darkens and glosses over the sky\'s seconds, not in a jump; a still shows the steady state', async () => {
  const { updateRealGround, REAL_ROAD_DEFAULTS: o } = await import('../src/game/three/real/road');
  const { realGroundUniforms } = await import('../src/game/three/real/road-glsl');
  const wet = () => realGroundUniforms.soraRealWet.value;
  const { configureReal, resetReal } = await import('../src/game/three/real/options');
  // Dry, then the rain arrives at once (the target is soaked from a third of the rain): eased at 60 Hz.
  let t = 1000;
  updateRealGround(0, 0, t);
  assert.equal(wet(), 0);
  let largest = 0, previous = wet(), soakedAt = NaN;
  for (let frame = 1; frame <= 240; frame++) {
    updateRealGround(0, 1, t += 1 / 60);
    largest = Math.max(largest, wet() - previous); previous = wet();
    if (Number.isNaN(soakedAt) && wet() > .99) soakedAt = frame / 60;
  }
  assert.ok(largest < .04, `largest step in a frame ${largest.toFixed(3)} (it was 1 within 14 frames)`);
  assert.ok(soakedAt > 1.5 && soakedAt < 3, `soaked after ${soakedAt.toFixed(2)} s (the sky takes about 2 s)`);
  // Near soaked (the pockets' gloss band lies there) it creeps: under .007 a frame from .9.
  updateRealGround(0, 0, t += 10); updateRealGround(.9, 0, t += 0);
  updateRealGround(1, 0, t += 1 / 60);
  assert.ok(wet() - .9 < .007, `${wet()}`);
  // A frozen clock (a still), a jump (a seek) or no easing: the target at once.
  updateRealGround(0, 0, t);
  assert.equal(wet(), 0);
  updateRealGround(1, 0, t += 5);
  assert.equal(wet(), 1);
  configureReal('road', { wetOnset: 0 });
  updateRealGround(0, 0, t += 1 / 60);
  assert.equal(wet(), 0);
  resetReal('road');
  assert.equal(o.wetOnset, .5);
  updateRealGround(0, 0, t);
});

/** A cover's material composed as the world composes it (decorators in `order`), its fragment after onBeforeCompile. */
async function coverFragment(key: 'kerb' | 'gutter', order: 'gi-first' | 'cover-first'): Promise<{ fragment: string; uniforms: Record<string, THREE.IUniform> }> {
  const { decorateRealCover, REAL_COVERS } = await import('../src/game/three/real/road');
  const { decorateKerb } = await import('../src/game/three/paving-joints');
  const { decorateWorldGi } = await import('../src/game/three/world-gi');
  const material = new THREE.MeshStandardMaterial({ map: new THREE.Texture() });
  const gi = () => decorateWorldGi(material, { fill: 1.2, shops: 1, floor: .06, key: 'test' });
  if (key === 'kerb') decorateKerb(material);
  if (order === 'gi-first') { gi(); decorateRealCover(material, REAL_COVERS[key]); } else { decorateRealCover(material, REAL_COVERS[key]); gi(); }
  const shader = { vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader,
    uniforms: {} } as unknown as Parameters<THREE.Material['onBeforeCompile']>[0];
  material.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
  return { fragment: shader.fragmentShader, uniforms: shader.uniforms };
}

test('seventh pass: a soaked cover keeps about the soaked asphalt\'s albedo, and the world bounce light it takes falls with it past its floor', async () => {
  const { REAL_COVERS } = await import('../src/game/three/real/road');
  // FRAME measured the soaked asphalt at .018 in the HDR target, and the kerb's flags at .054 under the second pass's .36
  // (so ~.15 dry); the frontage's scan (concrete_pavement_03) averages ~.055 and the gutter strip's ~.068 (grey_plaster_03
  // x its tint x .8). Soaked, each lands at the asphalt's order, not three times it.
  const dry = { kerb: .15, paving: .055, gutter: .068 } as const;
  for (const key of ['kerb', 'paving', 'gutter'] as const) {
    const soaked = dry[key] * REAL_COVERS[key].darken;
    assert.ok(soaked >= .004 && soaked <= .02, `${key}: soaked albedo ${soaked.toFixed(4)} (the asphalt's .018)`);
  }
  // The bounce light's spill lights max(albedo, floor): the cover hands it the dry albedo, then scales what it added by
  // the water's share, whichever decorator came first (the kerb takes the bounce light first, the gutter strip after).
  for (const [key, order] of [['kerb', 'gi-first'], ['gutter', 'cover-first']] as const) {
    const { fragment: f } = await coverFragment(key, order);
    const save = f.indexOf('soraRealCoverEmissive = totalEmissiveRadiance;');
    const dryAlbedo = f.indexOf('diffuseColor.rgb /= max(soraRealCoverKeep, 1e-3);');
    const spill = f.indexOf('max(soraGiAlbedo, vec3(0.0600))');
    const scale = f.indexOf('totalEmissiveRadiance = soraRealCoverEmissive + (totalEmissiveRadiance - soraRealCoverEmissive) * soraRealCoverKeep;');
    const restore = f.indexOf('diffuseColor.rgb = soraRealCoverWetAlbedo;');
    const lights = f.indexOf('#include <lights_fragment_end>'), ao = f.indexOf('#include <aomap_fragment>');
    assert.ok(save > 0 && save < dryAlbedo && dryAlbedo < lights && lights < spill && spill < scale && scale < restore && restore < ao,
      `${key} (${order}): ${[save, dryAlbedo, lights, spill, scale, restore, ao].join(' ')}`);
  }
  // In numbers: the second pass held a soaked kerb flag's spill at the floor (.06); now it falls with the albedo.
  const spillAlbedo = (albedo: number, keep: number, floor: number, scaled: boolean) => scaled ? keep * Math.max(albedo, floor) : Math.max(albedo * keep, floor);
  assert.equal(spillAlbedo(dry.kerb, .36, .06, false), .06);
  assert.ok(spillAlbedo(dry.kerb, REAL_COVERS.kerb.darken, .06, true) < .012);
});

test('seventh pass: wet joints read as darker grooves (less of the film\'s mirror), standing water still mirrors, the film stays out of the soaked band', async () => {
  const { REAL_COVERS, realRoadOptions } = await import('../src/game/three/real/road');
  const { soakedShare } = await import('../src/game/three/real/ground-detail');
  const { configureReal, resetReal } = await import('../src/game/three/real/options');
  const { fragment: f, uniforms } = await coverFragment('kerb', 'gi-first');
  // A groove: dark, its share of the film's reflection (the pipeline's gloss alpha) and its own specular mostly gone.
  assert.ok(f.includes('soraRealCoverGroove = sJointWet * (1. - sPuddle) * soraRealCoverSoak;'));
  assert.ok(f.includes('soraRealGroundGloss = (1. - roughnessFactor) * cUp * (1. - .75 * soraRealCoverGroove);'));
  assert.ok(f.includes('material.specularF90 = 1. - .75 * soraRealCoverGroove;'));
  // Sunken flags and low spots in a downpour still stand in water: a mirror.
  assert.ok(f.includes('roughnessFactor = mix(roughnessFactor, .018, sPuddle);'));
  // The film mirrors the railing and shop fronts at gloss .89; the soaked band's long columns would wash it to a glow.
  for (const cover of Object.values(REAL_COVERS)) assert.equal(soakedShare(1 - cover.wet), 0, cover.key);
  // coverSoak 0 (A/B) restores the second pass's covers, live.
  realRoadOptions();
  assert.equal(uniforms.soraRealCoverSoak!.value, 1);
  configureReal('road', { coverSoak: 0 });
  assert.equal(uniforms.soraRealCoverSoak!.value, 0);
  resetReal('road');
  assert.equal(uniforms.soraRealCoverSoak!.value, 1);
});

test('seventh pass: with LIGHT\'s warm golden-hour fill, the road\'s own bounce is a small warm lift (a twenty-fifth of the key), not a brown cast', async () => {
  const { decorateRealAsphalt, updateRealGround } = await import('../src/game/three/real/road');
  const { useRealLight, realLight } = await import('../src/game/three/real/frame');
  const { decorateRoadFinish } = await import('../src/game/three/road-finish');
  const material = new THREE.MeshStandardMaterial({ map: new THREE.Texture() });
  decorateRoadFinish(material).setEnabled(false);
  decorateRealAsphalt(material);
  const shader = { vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader,
    uniforms: {} } as unknown as Parameters<THREE.Material['onBeforeCompile']>[0];
  material.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
  const previous = realLight();
  try {
    // A low sun of intensity 1: at .08 of it the shaded road at Irohazaka 0:0.3 went brown once LIGHT warmed its fill.
    useRealLight({ ...previous, night: 0, key: { colour: new THREE.Color(1, .7, .4), intensity: 1 } } as typeof previous);
    updateRealGround(0, 0, 0);
    const bounce = shader.uniforms.soraRealBounce!.value as THREE.Vector3;
    assert.ok(bounce.x > .02 && bounce.x <= .05, `warm bounce ${bounce.x.toFixed(3)} of the key`);
  } finally { useRealLight(previous); updateRealGround(0, 0, 0); }
});
