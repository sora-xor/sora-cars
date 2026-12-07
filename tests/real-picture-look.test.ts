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
