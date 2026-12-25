import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';

// Round 26 review, the LOOK fixes of Codex's third critique of the real picture (output/r26/codex/critique3/answer.md),
// each proven on a BEFORE | AFTER | TARGET sheet (output/r26/fix/look/). The pixel and clean pictures do not change.

const renderer = {} as THREE.WebGLRenderer;
function program() {
  return { vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader,
    uniforms: {} as Record<string, THREE.IUniform> } as unknown as Parameters<THREE.Material['onBeforeCompile']>[0];
}

test('B2: a soaked road drowns the paint\'s beads and lowers its glow floor; a damp or dry road keeps both', async () => {
  const { decorateRealAsphalt, REAL_ROAD_DEFAULTS } = await import('../src/game/three/real/road');
  const { configureReal } = await import('../src/game/three/real/options');
  // Damp and dry roads as merged; the soaked road's lines fall in and out of the lamps' light (tokyo:0:0.25, 0.62).
  assert.equal(REAL_ROAD_DEFAULTS.paintRetro, 3); assert.equal(REAL_ROAD_DEFAULTS.paintGlow, .5);
  assert.equal(REAL_ROAD_DEFAULTS.paintRetroSoaked, 1); assert.equal(REAL_ROAD_DEFAULTS.paintGlowSoaked, .2);
  const material = new THREE.MeshStandardMaterial({ map: new THREE.Texture() });
  decorateRealAsphalt(material);
  const shader = program(); material.onBeforeCompile(shader, renderer);
  const f = shader.fragmentShader;
  assert.equal(shader.uniforms.soraRealPaintRetroSoaked!.value, 1);
  assert.equal(shader.uniforms.soraRealPaintGlowSoaked!.value, .2);
  // The blend follows the film's own soak (wetness .6 to .95), set with the paint before the lights read it.
  const soak = f.indexOf('float sSoaked = smoothstep(.6, .95, sWet);');
  const retro = f.indexOf('soraRealRetroGain = mix(soraRealPaintRetro, soraRealPaintRetroSoaked, sSoaked);');
  const glow = f.indexOf('soraRealGlowGain = mix(soraRealPaintGlow, soraRealPaintGlowSoaked, sSoaked);');
  assert.ok(soak > 0 && retro > soak && glow > soak, 'blended after the soak is known');
  assert.ok(retro < f.indexOf('#include <lights_physical_fragment>') && glow < f.indexOf('#include <lights_physical_fragment>'));
  // Every light's bead return and the glow floor take the blended gains (not the damp road's values whatever the water).
  const wrapper = f.slice(f.indexOf('void soraRealPaintDirect('), f.indexOf('#define RE_Direct soraRealPaintDirect'));
  assert.ok(wrapper.includes('soraRealRetro * (soraRealRetroGain * exp(-observed'));
  assert.ok(!wrapper.includes('soraRealPaintRetro *'));
  assert.ok(f.includes('reflectedLight.indirectDiffuse += soraRealGlowGain * soraRealPaintMask * BRDF_Lambert(material.diffuseColor);'));
  assert.ok(!f.includes('soraRealPaintGlow * soraRealPaintMask'));
  // Live, for A/B captures: the merged look is paintRetroSoaked 3, paintGlowSoaked .5.
  configureReal('road', { paintRetroSoaked: 3, paintGlowSoaked: .5 });
  assert.equal(shader.uniforms.soraRealPaintRetroSoaked!.value, 3); assert.equal(shader.uniforms.soraRealPaintGlowSoaked!.value, .5);
  configureReal('road', { paintRetroSoaked: 1, paintGlowSoaked: .2 });
});

test('B3: the real picture\'s street people keep a third of the night lift; the pixel and clean pictures keep it whole', async () => {
  const { setPicture } = await import('../src/game/three/graphics');
  const { PeriodPeople, PEOPLE_LOOK, REAL_PEOPLE_NIGHT_LIFT } = await import('../src/game/three/period-city/people');
  const ladder = ['ladder-a.png', 'ladder-b.png'];
  /** The lift the shader multiplies the figure's own colour by after dark (spriteShade.w). */
  const lift = (people: InstanceType<typeof PeriodPeople>) => {
    const shader = program(); (people.mesh.material as THREE.Material).onBeforeCompile(shader, renderer);
    assert.ok(shader.fragmentShader.includes('totalEmissiveRadiance += diffuseColor.rgb * spriteNight * (spriteLook.x < .5 ? vec3(.1) : spriteShade.w * vec3(.92, .86, 1.3));'));
    return (shader.uniforms.spriteShade!.value as THREE.Vector4).w;
  };
  assert.equal(REAL_PEOPLE_NIGHT_LIFT, 1 / 3);
  try {
    for (const picture of ['pixel', 'clean'] as const) {
      setPicture(picture);
      const people = new PeriodPeople(undefined, undefined, ladder);
      assert.equal(people.nightLift, 1);
      assert.equal(lift(people), PEOPLE_LOOK.lift, `${picture}: the merged lift`);
    }
    setPicture('real');
    const real = new PeriodPeople(undefined, undefined, ladder);
    assert.equal(real.options().lift, PEOPLE_LOOK.lift, 'the look itself is unchanged');
    assert.ok(Math.abs(lift(real) - PEOPLE_LOOK.lift / 3) < 1e-9, 'a third of it drawn');
    await real.configure({ lift: .6 });
    assert.ok(Math.abs(lift(real) - .2) < 1e-9, 'a changed look keeps the share');
    // Live, for A/B captures: the whole lift back.
    real.nightLift = 1; await real.configure({});
    assert.equal(lift(real), .6);
  } finally { setPicture('pixel'); }
});

test('B7: a far lamp\'s wide glow holds its energy as it widens, so a far row\'s skirts do not pile into a band', async () => {
  const { RealHalos, HALO_SKIRT_FALL } = await import('../src/game/three/real/light-halos');
  const halos = new RealHalos(), material = halos.mesh.material as THREE.ShaderMaterial;
  assert.equal(HALO_SKIRT_FALL, 2);
  assert.equal(material.uniforms.haloSkirtFall!.value, HALO_SKIRT_FALL);
  // Per lamp (its quad's vertices share its distance): the wide glow's coefficient falls as (0.9 / width)^2.
  assert.ok(material.vertexShader.includes('vWide = max(0.90, distance * 0.022);\n          vSkirt = pow(0.90 / vWide, haloSkirtFall);'));
  // Only the wide glow takes it: the lens and the tight shell keep their radiance.
  assert.ok(material.fragmentShader.includes('float shell = exp(-r / .32) * .8 + exp(-r / vWide) * .24 * vSkirt;'));
  assert.ok(!/float lens = [^;]*vSkirt/.test(material.fragmentShader));
  // The same law on the CPU: the glow round a lamp (its radial integral, 2 pi w^2 * coefficient) for lamps at 20 m, at
  // the 41 m where the glow starts to widen, and down a row at 100 and 200 m.
  const wide = (d: number) => Math.max(.9, d * .022), skirt = (d: number) => (.9 / wide(d)) ** HALO_SKIRT_FALL;
  const energy = (d: number, fall: number) => 2 * Math.PI * wide(d) ** 2 * .24 * (.9 / wide(d)) ** fall;
  assert.equal(skirt(20), 1); assert.equal(skirt(40), 1);
  assert.ok(skirt(100) < .17 && skirt(200) < .05);
  for (const d of [60, 100, 200]) {
    assert.ok(Math.abs(energy(d, HALO_SKIRT_FALL) - energy(20, HALO_SKIRT_FALL)) < 1e-9, `${d} m: as much glow as a near lamp's`);
    assert.ok(energy(d, 0) > 4 * energy(20, 0) || d < 100, `${d} m: held radiance, as merged, grew the glow with the area`);
  }
  halos.dispose();
});

test('C2: the real picture\'s autumn verges leave out the plate shrubs and keep every other plant where it was', async () => {
  const { readFileSync } = await import('node:fs');
  const { compileStreetTrack } = await import('../scripts/lib/street-track-compiler');
  const { streetRouteAuthoring } = await import('../scripts/lib/street-routes');
  const { streetScene } = await import('../src/game/three/period-city/street-scenes');
  const { createPeriodCityLayout } = await import('../src/game/three/period-city/layout');
  const { CityMeshBuilder } = await import('../src/game/three/period-city/geometry');
  const { buildStreet, REAL_VERGE } = await import('../src/game/three/period-city/street');
  const { setPicture } = await import('../src/game/three/graphics');
  const track = compileStreetTrack(JSON.parse(readFileSync(new URL(`../${streetRouteAuthoring('nara-1986').track}`, import.meta.url), 'utf8')));
  const scene = streetScene('nara-1986')!, [start] = scene.street!.litter![0]!;
  const poses = track.samples.map(s => ({ p: s.progressMm / 1000, x: -s.eastMm / 1000, z: s.northMm / 1000, y: s.elevationMm / 1000,
    heading: -s.headingMicroturn * Math.PI * 2 / 1e6, width: s.halfWidthMm / 1000 }));
  const nearest = (x: number, z: number) => poses.reduce((best, pose) => Math.hypot(pose.x - x, pose.z - z) < Math.hypot(best.x - x, best.z - z) ? pose : best);
  const layout = createPeriodCityLayout({ length: track.lengthMm / 1000, circuit: false, poses }, { groundHeightAt: (x, z) => nearest(x, z).y - .2,
    districtAt: () => 'forest', street: { footbridges: [], guides: [], litter: [[start, start + 600]] } });
  const build = (shrubs: number) => {
    REAL_VERGE.shrubs = shrubs;
    const b = new CityMeshBuilder(0, 0); buildStreet(b, layout, start + 400, start + 480);
    const meshes = b.finish(), count = (key: string) => meshes.get(key as never)?.toNonIndexed().getAttribute('position').count ?? 0;
    return { ground: count('ground') / 3, leaves: Array.from(meshes.get('leaf' as never)!.toNonIndexed().getAttribute('position').array as Float32Array),
      plants: [...b.flora] };
  };
  try {
    setPicture('real');
    assert.equal(REAL_VERGE.shrubs, 0, 'the real picture leaves them out by default');
    const without = build(0), merged = build(1);
    // About thirty triangles a shrub: dozens of shrubs in 80 m of autumn verge, all gone.
    assert.ok(merged.ground - without.ground > 30 * 20, `${merged.ground - without.ground} triangles of plate shrubs left out`);
    // Their random draws are still taken: the leaves and the modelled plants (the photographed bushes) do not move.
    assert.ok(without.plants.length > 0);
    assert.deepEqual(without.plants, merged.plants); assert.deepEqual(without.leaves, merged.leaves);
    // The pixel picture draws them, whatever the real picture's option.
    setPicture('pixel');
    const pixel = build(0), pixelMerged = build(1);
    assert.equal(pixel.ground, pixelMerged.ground); assert.equal(pixel.ground, merged.ground);
    assert.deepEqual(pixel.leaves, pixelMerged.leaves); assert.deepEqual(pixel.plants, pixelMerged.plants);
  } finally { REAL_VERGE.shrubs = 0; setPicture('pixel'); }
});

test('E1: the real picture\'s lamp lens glows with its fixture and is dark by day; the other pictures keep the palette lens', async t => {
  t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 404 }));
  const never = () => new Promise(() => undefined);
  const context = new Proxy({} as Record<string | symbol, unknown>, {
    get: (target, key) => key in target ? target[key] : key === 'measureText' ? () => ({ width: 8 })
      : key === 'getImageData' || key === 'createImageData' ? (...a: number[]) => {
        const w = a.length >= 4 ? a[2]! : a[0]!, h = a.length >= 4 ? a[3]! : a[1]!;
        return { width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h * 4)) };
      }
      : key === 'createLinearGradient' || key === 'createRadialGradient' || key === 'createPattern' ? () => ({ addColorStop() {} }) : () => undefined,
    set: (target, key, value) => { target[key] = value; return true; },
  });
  const canvas = () => ({ width: 1, height: 1, style: {}, getContext: () => context, addEventListener() {}, toDataURL: () => '' });
  const globals = globalThis as { document?: unknown; Image?: unknown }, saved = { document: globals.document, Image: globals.Image };
  globals.document = { createElement: canvas, createElementNS: canvas, fonts: { load: never, ready: never() } };
  globals.Image = class { src = ''; width = 0; height = 0; onload: unknown = null; onerror: unknown = null; addEventListener() {} removeEventListener() {} decode() { return never(); } };
  const { runnerImport } = await import('vite'), { fileURLToPath } = await import('node:url');
  const { module: { createStreetLamp, realLampLensGlow, REAL_LAMP_LENS, LAMP_LENS_FULL, realLight, setPicture } } =
    await runnerImport<typeof import('./helpers/look-scenery')>(fileURLToPath(new URL('./helpers/look-scenery.ts', import.meta.url)));
  const lens = (lamp: THREE.Group) => {
    const lit = lamp.children.map(child => (child as THREE.Mesh).material as THREE.MeshStandardMaterial).filter(m => m.emissive.getHex() === 0xff9d45);
    assert.equal(lit.length, 1, 'one amber lens'); return lit[0]!;
  };
  const glowAt = (material: THREE.MeshStandardMaterial, cd: number, thrown = cd) => {
    realLight.lamps.lens = cd; realLight.lamps.intensity = thrown;
    material.onBeforeRender({} as THREE.WebGLRenderer, {} as THREE.Scene, {} as THREE.Camera, {} as THREE.BufferGeometry, {} as THREE.Object3D, {} as THREE.Group);
    return material.emissiveIntensity;
  };
  const savedIntensity = realLight.lamps.intensity, savedLens = realLight.lamps.lens;
  try {
    setPicture('pixel');
    const palette = lens(createStreetLamp());
    assert.equal(lens(createStreetLamp('kyoto-1986')), palette);
    assert.notEqual(palette.name, 'real-street-lamp-lens');
    for (const cd of [0, 480]) assert.equal(glowAt(palette, cd), 5, 'the pixel lens is lit whatever the hour, as merged');
    setPicture('real');
    const real = lens(createStreetLamp());
    assert.equal(real.name, 'real-street-lamp-lens'); assert.notEqual(real, palette);
    assert.equal(lens(createStreetLamp()), real, 'one lens material shared by every real lamp');
    const standard = createStreetLamp(), kyoto = createStreetLamp('kyoto-1986'), aizu = createStreetLamp('aizu-wakamatsu-1986');
    assert.equal(lens(kyoto), real);
    assert.deepEqual(kyoto.userData.lightPosition, standard.userData.lightPosition);
    assert.equal(kyoto.children.length, 2);
    const parts = (group: THREE.Group) => group.children.map(part => (part as THREE.Mesh).geometry);
    for (const [i, geometry] of parts(standard).entries()) {
      assert.notEqual(parts(kyoto)[i], geometry);
      assert.equal(parts(aizu)[i], geometry, 'leaving Kyoto restores the original batched geometry');
    }
    // The night (420-480 cd) and dusk (400 cd) keys light it fully; it fades with the lamps and is dark by day (0 cd).
    assert.equal(LAMP_LENS_FULL, 400);
    assert.deepEqual([0, 200, 400, 420, 480].map(cd => glowAt(real, cd)), [0, 2.5, 5, 5, 5]);
    assert.equal(realLampLensGlow(Number.NaN), 0); assert.equal(realLampLensGlow(-3), 0);
    // Round 27 pass 4: the golden hours' lamps glow at the lens (their halos) while the light they throw is 0.
    assert.equal(glowAt(real, 90, 0), 5 * 90 / 400, 'the lens follows the lamps\' glow at the lens, not their thrown light');
    REAL_LAMP_LENS.follow = 0;
    assert.equal(glowAt(real, 0), 5, '`follow` 0: lit by day, as merged');
    REAL_LAMP_LENS.follow = 1;
    // The palette's lens is untouched by the real lens's day.
    glowAt(real, 0); assert.equal(palette.emissiveIntensity, 5);
    setPicture('clean'); assert.equal(lens(createStreetLamp()), palette, 'the clean picture shares the pixel lamp');
  } finally {
    REAL_LAMP_LENS.follow = 1; realLight.lamps.intensity = savedIntensity; realLight.lamps.lens = savedLens; setPicture('pixel');
    globals.document = saved.document; globals.Image = saved.Image;
  }
});

test('E2: the real picture builds only the boundary wall the ground holds up; the other pictures build it all', async t => {
  t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 404 }));
  const { runnerImport } = await import('vite'), { fileURLToPath } = await import('node:url');
  const { module: { createRoadsideInfrastructure, boundaryWallSupported, setPicture } } =
    await runnerImport<typeof import('./helpers/look-infrastructure')>(fileURLToPath(new URL('./helpers/look-infrastructure.ts', import.meta.url)));
  // A straight rural road north along z at 10 m (heading 0: the right side, +1, lies toward +x), a wall span every 20 m.
  const poses = Array.from({ length: 16 }, (_, i) => ({ p: i * 20, x: 0, y: 10, z: i * 20, heading: 0, width: 4 }));
  const flat = () => 10;
  // A hillside falling away 6 m on the right (the Irohazaka bends), beyond 150 m along the road.
  const falling = (x: number, z: number) => x > 0 && z > 150 ? 4 : 10;
  const walls = (ground?: (x: number, z: number) => number | null) => {
    const group = createRoadsideInfrastructure(poses, false, true, ground);
    const count = (name: string) => group.children.filter(o => o.name === name)
      .reduce((sum, o) => sum + (o as THREE.Mesh).geometry.getAttribute('position').count, 0);
    return { wall: count('Masonry boundary retaining wall'), coping: count('Stone wall coping') };
  };
  try {
    setPicture('pixel');
    const merged = walls(), pixel = walls(falling);
    assert.ok(merged.wall > 0);
    assert.deepEqual(pixel, merged, 'the pixel picture builds every span, as merged (its wall still hangs over a valley)');
    setPicture('clean'); assert.deepEqual(walls(falling), merged);
    setPicture('real');
    assert.deepEqual(walls(), merged, 'no ground given: every span');
    assert.deepEqual(walls(flat), merged, 'level ground holds every span');
    // The spans from 140-160 m on have an end over the fall on the right: 6 of its 11 runs (0-40 and 200-240 m are the
    // rural wall's gaps), each 3 faces of 6 vertices; its coping (also 3 faces) goes with it. The left side keeps all.
    const real = walls(falling), runs = (n: number) => n * 3 * 6;
    assert.equal(merged.wall, 2 * runs(11));
    assert.equal(merged.wall - real.wall, runs(6)); assert.equal(merged.coping - real.coping, runs(6));
    // No ground at all there (beyond the hillside's reach, NaN; or null) leaves those spans out too.
    assert.deepEqual(walls((x, z) => x > 0 && z > 150 ? Number.NaN : 10), real);
    assert.deepEqual(walls((x, z) => x > 0 && z > 150 ? null : 10), real);
  } finally { setPicture('pixel'); }
  // The test itself: both ends, both faces; the ground may lie up to .15 m below the wall's foot (-.08 m).
  const a = poses[0]!, b = poses[1]!;
  assert.equal(boundaryWallSupported(a, b, 1, () => 10 - .08 - .15), true);
  assert.equal(boundaryWallSupported(a, b, 1, () => 10 - .08 - .16), false);
  assert.equal(boundaryWallSupported(a, b, 1, () => 30), true, 'a bank rising above the road holds it');
  assert.equal(boundaryWallSupported(a, b, -1, (x, z) => x < -17.8 && z > 10 ? 0 : 10), false, 'the outer face at the far end');
  assert.equal(boundaryWallSupported(a, b, -1, x => x > 0 ? 0 : 10), true, 'the other side’s ground does not count');
});
