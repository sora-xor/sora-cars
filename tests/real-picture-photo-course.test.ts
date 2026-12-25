import test from 'node:test';
import { readFileSync } from 'node:fs';
import { SPRITE_LADDER_ROWS } from '../src/game/three/period-city/street-sprites';
import { StreetWalkers } from '../src/game/three/period-city/walkers';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { reflectFragment } from '../src/game/three/real/pipeline-glsl';
import { realGroundSlope } from '../src/game/three/real/ground-detail';
import { decorateOilSlick, OIL_SHEEN, setOilSlickWet } from '../src/game/three/real/oil-slick';
import { wearAsphalt, WORN_ASPHALT_GLSL } from '../src/game/three/real/worn-asphalt';
import { layPloughedSnow } from '../src/game/three/real/ploughed-snow';
import { AGED_TIMBER_GLSL, ageTimber } from '../src/game/three/real/aged-timber';
import { getPicture, setPicture } from '../src/game/three/graphics';
import { timberFinish } from '../src/game/three/period-city/komorebi';
import { photoCourse, setPhotoCourse, setPhotoStrength } from '../src/game/three/real/photo-course';
import { decorateRealAsphalt } from '../src/game/three/real/road';
import { type CityUniformSet, realGlassShader } from '../src/game/three/real/city';
import { natureMaterials } from '../src/game/three/real/nature-trees';
import { installSkyView, LOW_BEAM_CUT, SkyView, skyViewUniforms, uninstallSkyView } from '../src/game/three/real/light-skyview';
import { weathered } from '../src/game/three/real/cast-concrete';
import { placeHeadlights } from '../src/game/three/headlight-pose';
import { hydrangea } from '../src/game/three/period-city/hakone-verge';
import { ShopChunk } from '../src/game/three/period-city/mise';
import { lineGear } from '../src/game/three/period-city/line-gear';
import { dressGranite } from '../src/game/three/real/dressed-granite';
import { clubSite } from '../src/game/three/real/club-banners';
import { graniteMaterial, PAINTED_GRANITE } from '../src/game/three/period-city/river-art';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { farLights } from '../src/game/three/period-city/far-lights';
import { anyNobori, NEON_COUNTS, neonPrint, noboriIndex, SORA_NOBORI, TOWN_NOBORI } from '../src/game/three/period-city/signs';
import { arcadePeriodScenery, createPeriodCityLayout } from '../src/game/three/period-city/layout';
import { buildStreet } from '../src/game/three/period-city/street';
import { courseDrawing } from '../src/game/drive/course';
import { localArcadeCourse } from '../src/game/drive/setup';

test('only a photographed course switches the finish on, and its strength scales it live', () => {
  try {
    setPhotoStrength(1);
    setPhotoCourse(false); assert.equal(photoCourse.value, 0);
    setPhotoCourse(true); assert.equal(photoCourse.value, 1);
    setPhotoStrength(0); assert.equal(photoCourse.value, 0, 'the switch turns it off on its own course');
    setPhotoStrength(1); assert.equal(photoCourse.value, 1);
    setPhotoCourse(false); setPhotoStrength(1); assert.equal(photoCourse.value, 0, 'the switch never reaches another course');
  } finally { setPhotoStrength(1); setPhotoCourse(false); }
});

test('aged timber keeps the material\'s own hooks, shares the live switch and has its own program', () => {
  const material = new THREE.MeshStandardMaterial();
  let ran = 0;
  material.onBeforeCompile = () => { ran++; };
  material.customProgramCacheKey = () => 'inn';
  ageTimber(material);
  const shader = { uniforms: {} as Record<string, THREE.IUniform>, vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader };
  material.onBeforeCompile(shader as unknown as THREE.WebGLProgramParametersWithUniforms, null as unknown as THREE.WebGLRenderer);
  assert.equal(ran, 1);
  assert.equal(shader.uniforms.soraTimberAge, photoCourse);
  assert.ok(material.customProgramCacheKey().startsWith('inn') && material.customProgramCacheKey() !== 'inn');
  assert.ok(shader.fragmentShader.includes(AGED_TIMBER_GLSL.trim().slice(0, 40)));
  assert.ok(shader.fragmentShader.indexOf('soraAgedTimber(diffuseColor.rgb') < shader.fragmentShader.indexOf('#include <lights_physical_fragment>'), 'aged before it is lit');
});

test('the asphalt and the pavement ask the shared switch, and keep the painted finish behind it for the other courses', () => {
  const compile = (material: THREE.MeshStandardMaterial) => {
    const shader = { uniforms: {} as Record<string, THREE.IUniform>, vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader };
    material.onBeforeCompile(shader as unknown as THREE.WebGLProgramParametersWithUniforms, null as unknown as THREE.WebGLRenderer);
    return shader;
  };
  const asphalt = new THREE.MeshStandardMaterial(); decorateRealAsphalt(asphalt);
  const road = compile(asphalt);
  assert.equal(road.uniforms.soraRoadPhoto, photoCourse);
  assert.match(road.fragmentShader, /if \(soraRoadPhoto > \.5\) \{[^]*?\} else\s/, 'the painted finish stays the other branch');
  assert.ok(road.fragmentShader.includes('if (soraRoadPhoto > .5) sLidAlbedo *='), 'dry gutter lids are toned on the photographed courses only');
  assert.match(road.fragmentShader, /if \(soraRoadPhoto > \.0\) \{\s+float sOldRoad = [^]*?sFloor = \.082 \* \(1\. - \.8 \* sOldRoad\) \* soraRoadPhoto;/, 'the scan\'s one long crack stays black only along old stretches');
});

test('the inn joinery drops its standing lantern glow on a photographed course, and only in the Real picture', t => {
  const previous = getPicture(); t.after(() => setPicture(previous));
  for (const picture of ['real', 'pixel'] as const) {
    setPicture(picture);
    const shader = { uniforms: {} as Record<string, THREE.IUniform>, vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader };
    timberFinish({ value: 1 }).onBeforeCompile(shader as unknown as THREE.WebGLProgramParametersWithUniforms, null as unknown as THREE.WebGLRenderer);
    const glow = /totalEmissiveRadiance \+= diffuseColor\.rgb \* vec3\(1\.,\.61,\.27\) \* reflected(.*);/.exec(shader.fragmentShader);
    assert.ok(glow, 'the original glow stays as the base of both');
    assert.equal(glow[1], picture === 'real' ? ' * (1. - .72 * soraTimberAge)' : '');
    assert.equal(shader.uniforms.soraTimberAge, picture === 'real' ? photoCourse : undefined);
  }
});

test('conifer needles are rolled off after every lift, in the lit pass only and behind the shared switch', () => {
  const compile = (material: THREE.Material, program: { uniforms: Record<string, THREE.IUniform>; vertexShader: string; fragmentShader: string }) => {
    const shader = { uniforms: THREE.UniformsUtils.clone(program.uniforms), defines: {} as Record<string, string>, vertexShader: program.vertexShader, fragmentShader: program.fragmentShader };
    material.onBeforeCompile(shader as unknown as THREE.WebGLProgramParametersWithUniforms, null as unknown as THREE.WebGLRenderer);
    return shader;
  };
  const { foliage, depth } = natureMaterials('conifer');
  const lit = compile(foliage, THREE.ShaderLib.standard);
  assert.equal(lit.uniforms.naturePhoto, photoCourse);
  const lift = lit.fragmentShader.indexOf('diffuseColor.rgb *= mix(vec3(1.), needles, natureWoodland);');
  const roll = lit.fragmentShader.indexOf('if (naturePhoto > .5) {');
  assert.ok(lift > 0 && roll > lift, 'the tuned needle colour stays, and the ceiling follows it');
  assert.ok(roll < lit.fragmentShader.indexOf('#include <lights_physical_fragment>'), 'rolled off before it is lit');
  assert.ok(!compile(depth, THREE.ShaderLib.depth).fragmentShader.includes('if (naturePhoto > .5) {'), 'shadows need no colour');
});

const cityUniforms = (): CityUniformSet => ({
  windows: { value: new THREE.Vector4() }, cityNight: { value: 1 }, windowLook: { value: new THREE.Vector3() }, upperGain: { value: 1 }, lobbyShare: { value: 1 },
  lampHeads: { value: [] }, lampWash: { value: 1 }, groundLights: { value: 1 }, wallGi: { value: new THREE.Vector4() }, windowLitGlsl: 'float cityWindowLit(float s, float k) { return 1.; }',
  shopLight: { value: new THREE.Vector4() }, shopRoom: { value: new THREE.Vector4() }, shopRoomFit: { value: new THREE.Vector3() }, shopRoomDay: { value: 1 }, signs: { value: 1 },
});

test('an inn\'s paper windows burn room by room on a photographed course, after the levels the other courses keep', () => {
  const shader = { uniforms: {} as Record<string, THREE.IUniform>, vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader };
  realGlassShader(shader, cityUniforms(), { texture: null, ready: { value: 0 } });
  assert.equal(shader.uniforms.rcPhoto, photoCourse);
  const tuned = shader.fragmentShader.indexOf('if (rcShoji > .5 && rcOpt11.w > 0.) level = mix(');
  const filmed = shader.fragmentShader.search(/if \(rcPhoto > \.5 && rcShoji > \.5 && rcOpt11\.w > 0\.\) \{\s+level = /);
  const away = shader.fragmentShader.indexOf('if (rcPhoto > .5 && rcShoji > .5 && rcOpt11.w > 0.) lit *= step(');
  assert.ok(away > shader.fragmentShader.indexOf('lit = max(lit, step(fract(rcSeed * 71.3 + .19)') && away < tuned, 'some guests are out');
  assert.ok(tuned > 0 && filmed > tuned, 'the tuned level stays and the photographed one follows it');
  assert.ok(filmed < shader.fragmentShader.indexOf('vec3 light = colour * level * lit'), 'set before the room is lit');
});

test('a schoolboy wears a tsume-eri: a stand collar round the neck, its white liner and five brass buttons on the cloth', () => {
  const names = ['schoolboy', 'umbrella-schoolboy', 'tourist'];
  const walkers = new StreetWalkers(names.length);
  const cards = new THREE.InstancedMesh(new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial(), names.length);
  const channel = () => new THREE.InstancedBufferAttribute(new Float32Array(4 * names.length), 4);
  const a = channel(), b = channel();
  names.forEach((name, i) => { a.setX(i, SPRITE_LADDER_ROWS.findIndex(r => r.name === name)); b.setZ(i, 1); });
  walkers.update(cards, a, b, { x: 0, z: 0 }, 0, 1);
  const { geometry } = walkers.mesh;
  assert.ok(geometry.index!.array instanceof Uint16Array, 'the crowd stays in one 16-bit batch');
  const p = geometry.getAttribute('position'), c = geometry.getAttribute('color');
  const brass = new THREE.Color(0x947653), linen = new THREE.Color(0xe7e2d7);
  // Vertex paint is the dye times a baked shade, so compare hue, not level.
  const dyed = (v: number, dye: THREE.Color) => {
    const k = c.getX(v) / dye.r;
    return k > .2 && Math.abs(c.getY(v) - k * dye.g) < .01 && Math.abs(c.getZ(v) - k * dye.b) < .01;
  };
  const at = (i: number) => {
    const { vertexStart, vertexCount } = walkers.mesh.getGeometryRangeAt(walkers.mesh.getGeometryIdAt(i))!;
    return Array.from({ length: vertexCount }, (_, v) => vertexStart + v);
  };
  for (const boy of [0, 1]) {
    const cloth = at(boy);
    const buttons = cloth.filter(v => dyed(v, brass) && p.getZ(v) > .09 && Math.abs(p.getX(v)) < .013);
    const rows = [...new Set(buttons.map(v => Math.round(p.getY(v) * 25) ))];
    assert.ok(new Set(buttons.map(v => +p.getY(v).toFixed(2))).size >= 5 && rows.length >= 5, `${names[boy]}: five buttons`);
    const liner = cloth.filter(v => dyed(v, linen) && Math.abs(p.getY(v) - 1.447) < .0005);
    assert.equal(liner.length, 12, `${names[boy]}: the liner shows above the collar`);
    // Clear of the skin (51 mm at this height), and below the chin (1.459 m).
    for (const v of liner) assert.ok(Math.hypot(p.getX(v), p.getZ(v) - .013) > .056);
  }
  assert.ok(!at(2).some(v => dyed(v, linen) && Math.abs(p.getY(v) - 1.447) < .0005), 'a tourist has no such collar');
  walkers.mesh.dispose(); cards.dispose();
});

test('an oil slick is a soaked stain with glossy pools on a photographed course, and the shipped film elsewhere', () => {
  const film = () => {
    const material = new THREE.MeshPhysicalMaterial({ clearcoat: .7 });
    // As world.ts makes it.
    material.onBeforeCompile = shader => {
      shader.fragmentShader = shader.fragmentShader.replace('void main() {', 'varying float oilCoverage; void main() {')
        .replace('#include <alphatest_fragment>', 'diffuseColor.a *= smoothstep(0.0, 0.14, oilCoverage);\n#include <alphatest_fragment>');
    };
    material.customProgramCacheKey = () => 'film';
    return material;
  };
  const compile = (material: THREE.Material) => {
    const shader = { ...THREE.ShaderLib.physical, uniforms: {} } as THREE.WebGLProgramParametersWithUniforms;
    material.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
    return shader;
  };
  const material = film(); decorateOilSlick(material);
  const shader = compile(material);
  assert.equal(shader.uniforms.oilPhoto, photoCourse, 'the one shared switch');
  assert.notEqual(material.customProgramCacheKey(), film().customProgramCacheKey());
  // Every change is a mix on the switch, so at 0 the shipped film is drawn; and the stain ends where the hazard's mesh ends.
  assert.match(shader.fragmentShader, /diffuseColor\.a = mix\(diffuseColor\.a \* smoothstep\(0\.0, 0\.14, oilCoverage\), .*, oilPhoto\);/);
  assert.match(shader.fragmentShader, /oilStain = smoothstep\(0\., \.04, oilCoverage\) \*/);
  for (const [, mixed] of shader.fragmentShader.matchAll(/(?:diffuseColor\.rgb|roughnessFactor|material\.clearcoat(?:Roughness)?) \*?= (mix\(.*oil.*)/g))
    assert.match(mixed!, /oil(?:Photo|Wet)\);$/);
  assert.match(readFileSync(new URL('../src/game/three/world.ts', import.meta.url), 'utf8'), /if \(this\.realPicture\) decorateOilSlick\(this\.oilFilm\);/);
  // A shader it no longer fits must fail here, not draw the oval again.
  const odd = new THREE.MeshPhysicalMaterial(); decorateOilSlick(odd);
  assert.throws(() => compile(odd), /Oil slick/);
});

test('on a wet road the oil floats: it keeps the water\'s gloss, and lies on asphalt again when the road dries', () => {
  const material = new THREE.MeshPhysicalMaterial({ transparent: true }), photo = photoCourse.value;
  try {
    photoCourse.value = 0;
    setOilSlickWet(material, 1);
    assert.equal(material.blending, THREE.CustomBlending);
    assert.equal(material.blendSrcAlpha, THREE.ZeroFactor, 'it writes no roughness of its own over the water');
    assert.equal(material.blendDstAlpha, THREE.OneMinusSrcAlphaFactor, 'and stills the water it covers');
    setOilSlickWet(material, .3);
    assert.equal(material.blending, THREE.NormalBlending);
    assert.ok(OIL_SHEEN.night > OIL_SHEEN.day, 'a driver still sees it at night');
    photoCourse.value = 1; setOilSlickWet(material, 1);
    assert.equal(material.blending, THREE.NormalBlending, 'the photographed courses keep their own slick');
  } finally { photoCourse.value = photo; }
});

test('dry ground on a photographed course takes the blurred street, unmarched, and a wet film keeps its traced mirror', () => {
  const source = reflectFragment(realGroundSlope().glsl);
  const dry = source.indexOf('float dry = dryScatter * smoothstep(.7, .9, worldNormal.y) * (1.0 - smoothstep(.5, .7, gloss));');
  assert.ok(dry > 0, 'level ground under the film band only, and only behind the switch');
  assert.ok(dry < source.indexOf('if (pixels > 1.0 && rayLength > 0.01 && dry < 0.99) {'), 'fully dry ground skips the march');
  assert.ok(source.includes('* (1.0 - dry);'), 'a partly dry texel fades between the two');
  // The same arithmetic: a film (gloss .7 up) is exactly the old reflection, dry stone at a low angle never whitens.
  const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const share = (gloss: number, photo: number) => photo * (1 - smooth(.5, .7, gloss));
  assert.equal(share(.7, 1), 0); assert.equal(share(.95, 1), 0); assert.equal(share(.3, 0), 0); assert.equal(share(.3, 1), 1);
});

test('a forecourt painted in the soil material is worn asphalt on a photographed course, and soil stays soil', () => {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true }); wearAsphalt(material, 'rain');
  const shader = { ...THREE.ShaderLib.standard, uniforms: {} } as THREE.WebGLProgramParametersWithUniforms;
  material.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
  assert.equal(shader.uniforms.soraAsphaltPhoto, photoCourse, 'the one shared switch');
  assert.match(WORN_ASPHALT_GLSL, /return soraAsphaltPhoto \*/, 'off the photographed courses the share is 0');
  for (const line of ['diffuseColor.rgb = mix(diffuseColor.rgb, waLook.rgb * (1. - .46 * waRain), waShare);',
    'roughnessFactor = mix(roughnessFactor, mix(.93, .42, waRain), waShare);', 'mix(normal, nonPerturbedNormal, .9 * waShare)'])
    assert.ok(shader.fragmentShader.includes(line), line);
  // Its mask, on the tints the builders use: asphalt is neutral, everything that grows or was dug is not.
  const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const share = (tint: string) => { const { r, g, b } = new THREE.Color(tint), top = Math.max(r, g, b);
    return (1 - smooth(.16, .2, (top - Math.min(r, g, b)) / top)) * smooth(.05, .09, top) * (1 - smooth(.45, .6, top)); };
  for (const asphalt of ['#777679', '#676567', '#756f6c', '#69686a']) assert.ok(share(asphalt) > .98, asphalt);
  for (const soil of ['#68733d', '#54412d', '#473932', '#5b6139', '#b8ab95', '#312a28', '#34322d', '#aba092']) assert.equal(share(soil), 0, soil);
  for (const [file, colour] of [['nikko-stations', '#777679'], ['hatsuishi', '#676567'], ['yumoto-station', '#756f6c']] as const)
    assert.match(readFileSync(new URL(`../src/game/three/period-city/${file}.ts`, import.meta.url), 'utf8'), new RegExp(`asphalt = '${colour}'`));
});

test('a ploughed bank is lumpy snow on a photographed course, after the worn asphalt and before the light', () => {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true }); wearAsphalt(material, 'rain'); layPloughedSnow(material, 'rain');
  const shader = { uniforms: {} as Record<string, THREE.IUniform>, vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader };
  material.onBeforeCompile(shader as unknown as THREE.WebGLProgramParametersWithUniforms, null as unknown as THREE.WebGLRenderer);
  assert.equal(shader.uniforms.soraSnowPhoto, photoCourse);
  assert.equal(shader.uniforms.soraAsphaltPhoto, photoCourse, 'the asphalt keeps its own edits');
  const snow = shader.fragmentShader.indexOf('psShare = psMask(vColor.rgb);');
  assert.ok(snow > shader.fragmentShader.indexOf('#include <color_fragment>') && snow < shader.fragmentShader.indexOf('#include <lights_physical_fragment>'));
  assert.match(material.customProgramCacheKey(), /:worn-asphalt-1:ploughed-snow-2$/);
});

test('cut stone is lit by the street on a photographed course, and the other courses leave with the painted stone first', () => {
  const material = graniteMaterial(), night = { value: 1 };
  assert.ok(material.isMeshStandardMaterial, 'the lamps, the headlights and the sun reach it');
  dressGranite(material, { ...PAINTED_GRANITE, uniforms: { graniteNight: night } }, '.5');
  const shader = { uniforms: {} as Record<string, THREE.IUniform>, vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader };
  material.onBeforeCompile(shader as unknown as THREE.WebGLProgramParametersWithUniforms, null as unknown as THREE.WebGLRenderer);
  assert.equal(shader.uniforms.soraGranitePhoto, photoCourse);
  assert.equal(shader.uniforms.graniteNight, night);
  const painted = shader.fragmentShader.indexOf('if (soraGranitePhoto < .5) { gl_FragColor = vec4(paintedGranite(');
  assert.ok(painted > 0 && painted < shader.fragmentShader.indexOf('#include <clipping_planes_fragment>'), 'painted before anything else runs');
  assert.ok(shader.fragmentShader.indexOf('dgRelief, 0.') < shader.fragmentShader.indexOf('#include <lights_physical_fragment>'), 'the photograph\'s relief is in the normal the lamps use');
  assert.ok(material.customProgramCacheKey().endsWith(':dressed-granite-1'));
});

test('a far light on a photographed course stands in only for a light near the smallest size it can draw', t => {
  const previous = getPicture(); t.after(() => { setPicture(previous); setPhotoCourse(false); });
  const points = farLights([0, 2, 0, 1, 1, 1, .3])!, material = points.material as THREE.ShaderMaterial;
  const renderer = { getRenderTarget: () => ({ width: 1440, height: 810 }) } as unknown as THREE.WebGLRenderer;
  for (const [picture, course, on] of [['real', true, 1], ['real', false, 0], ['pixel', true, 0]] as const) {
    setPicture(picture); setPhotoCourse(course);
    points.onBeforeRender(renderer, new THREE.Scene(), new THREE.PerspectiveCamera(), points.geometry, material, null as unknown as THREE.Group);
    assert.equal(material.uniforms.farPhoto!.value, on, `${picture}, photographed course ${course}`);
  }
  const near = material.vertexShader.indexOf('vColour = lightColour * smoothstep('), size = material.vertexShader.indexOf('if (farPhoto > .5) vColour *= 1. - smoothstep(1., 2.2,');
  assert.ok(near > 0 && size > near, 'the other courses keep the fade by distance alone');
});

test('the town hangs its own cloths beside the club\'s on the two photographed courses, the same across a chunk boundary', t => {
  assert.equal(SORA_NOBORI.length, 1, 'one club cloth: every other picture\'s pick is the print it always was');
  for (let roll = 0; roll < NEON_COUNTS.nobori * 2; roll++) {
    const index = anyNobori(roll);
    assert.ok(index < TOWN_NOBORI.first || index > TOWN_NOBORI.last, 'the painted streets never fly the town\'s cloths');
  }
  const previous = getPicture(); t.after(() => setPicture(previous));
  setPicture('real');
  for (const [track, words] of [[0, ['歓迎', '交通安全', '温泉']], [2, ['桜まつり', '歓迎', '交通安全']]] as const) {
    const drive = localArcadeCourse(track), course = { poses: courseDrawing(drive), length: drive.finish, circuit: false };
    const layout = createPeriodCityLayout(course, { ...arcadePeriodScenery(track, drive.roadRevision, drive.periodWidths), groundHeightAt: () => 0, real: true });
    const run = (from: number, to: number) => {
      const b = new CityMeshBuilder(0, 0), hung: number[] = [], front = b.front.bind(b);
      b.front = (key, x0, x1, y0, y1, z, face) => {
        if (key === 'flag' && (y0 === 1.5 && y1 === 3.44 || y0 === 1.8 && y1 === 3.42))
          hung.push(Array.from({ length: NEON_COUNTS.nobori }, (_, i) => i).find(i => neonPrint('nobori', i).every((v, j) => v === b.print[j]))!);
        front(key, x0, x1, y0, y1, z, face);
      };
      buildStreet(b, layout, from, to);
      return hung;
    };
    const whole = run(0, drive.finish), club = whole.filter(i => SORA_NOBORI.includes(i)).length, half = Math.round(drive.finish / 160) * 80;
    assert.deepEqual([...run(0, half), ...run(half, drive.finish)], whole);
    assert.ok(whole.length > 20 && club > 3, `track ${track}: ${whole.length} cloths, ${club} the club's`);
    assert.ok(club < whole.length * .45, `track ${track}: the club flies ${club} of ${whole.length}`);
    for (const word of words) assert.ok(whole.includes(noboriIndex(word)), `track ${track}: ${word}`);
  }
});

test('the photographed courses hang half the guardrail banners, at sites the others already use', () => {
  const sites = () => { const at: string[] = []; for (let i = 0; i < 3600; i++) for (const side of [-1, 1]) if (clubSite(i, side, 'forest')) at.push(`${i},${side}`); return at; };
  try {
    setPhotoStrength(1); setPhotoCourse(false);
    const all = sites();
    setPhotoCourse(true);
    const kept = sites();
    assert.ok(kept.every(site => all.includes(site)));
    assert.ok(kept.length > all.length * .35 && kept.length < all.length * .65, `${kept.length} of ${all.length}`);
  } finally { setPhotoCourse(false); }
});

test('a crowd on a photographed course wears its own jackets, and the paint it is told by exists on the figures', () => {
  const names = ['youth', 'tourist', 'denim'], walkers = new StreetWalkers(names.length);
  const cards = new THREE.InstancedMesh(new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial(), names.length);
  const channel = () => new THREE.InstancedBufferAttribute(new Float32Array(4 * names.length), 4), a = channel(), b = channel();
  // Phase .7 carries no luggage: the visitor in the light red jacket.
  names.forEach((name, i) => { a.setX(i, SPRITE_LADDER_ROWS.findIndex(r => r.name === name)); a.setW(i, .7); b.setZ(i, 1); });
  walkers.update(cards, a, b, { x: 0, z: 0 }, 0, 1);
  const shader = { uniforms: {} as Record<string, THREE.IUniform>, vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader };
  (walkers.mesh.material as THREE.Material).onBeforeCompile(shader as unknown as THREE.WebGLProgramParametersWithUniforms, null as unknown as THREE.WebGLRenderer);
  assert.equal(shader.uniforms.walkPhoto, photoCourse);
  assert.equal(shader.vertexShader.match(/vec3 jacketOf\(float lot/g)?.length, 1);
  const hues = [...shader.vertexShader.matchAll(/distance\(hue, vec2\(([\d.]+),([\d.]+)\)\)/g)].map(m => [+m[1]!, +m[2]!] as const);
  assert.equal(hues.length, 2);
  const c = walkers.mesh.geometry.getAttribute('color'), g = walkers.mesh.geometry.getAttribute('garment');
  names.forEach((name, i) => {
    const { vertexStart, vertexCount } = walkers.mesh.getGeometryRangeAt(walkers.mesh.getGeometryIdAt(i))!;
    let cloth = 0, other = 0;
    for (let v = vertexStart; v < vertexStart + vertexCount; v++) {
      const r = c.getX(v); if (r <= .004 || g.getW(v) >= 48) continue;
      if (Math.min(...hues.map(h => Math.hypot(c.getY(v) / r - h[0], .5 * c.getZ(v) / r - h[1]))) >= .03) continue;
      if ([0, 3, 8, 10].includes(g.getW(v))) cloth++; else other++;
    }
    assert.ok(cloth > 80, `${name}: ${cloth} corners of jacket`);
    assert.equal(other, 0, `${name}: ${other} corners of something else`);
  });
  walkers.mesh.dispose(); cards.dispose();
});

test('head lamps are cut off at their own height on a photographed course, and no other spot light is', () => {
  const sky = new SkyView();
  try {
    installSkyView();
    const pars = (THREE.ShaderChunk as unknown as Record<string, string>).lights_pars_begin!;
    assert.equal(pars.split(LOW_BEAM_CUT).length, 2, 'once, inside the spot light function');
    assert.equal(pars.match(/uniform vec4 soraSkyShape;/g)!.length, 1);
    assert.ok(pars.indexOf('uniform vec4 soraSkyShape;') < pars.indexOf(LOW_BEAM_CUT));
    setPhotoCourse(true); sky.update(null, 0, 0, .35, .35); assert.equal(skyViewUniforms.soraSkyShape.value.w, 1);
    setPhotoCourse(false); sky.update(null, 0, 0, .35, .35); assert.equal(skyViewUniforms.soraSkyShape.value.w, 0);
  } finally { setPhotoCourse(false); uninstallSkyView(); }
  // The shader's own sum, for a car on a hill: the road stays lit, and the light stops level with the car.
  const lights = [new THREE.SpotLight('#ffedc3', 18, 32, .35, .7, 2)], pitch = -.09;
  placeHeadlights(lights, new THREE.Vector3(3, 1, 7), 0, pitch, 0xffffff);
  const [lamp] = lights as [THREE.SpotLight], axis = lamp.position.clone().sub(lamp.target.position).normalize();
  assert.ok(lamp.distance === 32 && Math.cos(lamp.angle) > .9, 'the lamp the shader looks for');
  const share = (ahead: number, height: number) => {
    const at = new THREE.Vector3(-.66, height, 2 + ahead).applyMatrix4(new THREE.Matrix4().makeRotationX(pitch)).add(new THREE.Vector3(3, 1, 7));
    const rise = axis.y - lamp.position.clone().sub(at).normalize().y - .036;
    return 1 - .9 * THREE.MathUtils.smoothstep(rise, -.018, .014);
  };
  for (const ahead of [6, 12, 20]) {
    assert.ok(share(ahead, 0) > .99, `the road ${ahead} m ahead`);
    assert.ok(share(ahead, 1.3) < .15, `a rail's top ${ahead} m ahead`);
  }
});

test('a plain pole is smooth concrete on a photographed course, and the bridges\' concrete is weathered in the Real picture', t => {
  const previous = getPicture(); t.after(() => { setPicture(previous); setPhotoCourse(false); });
  const shaft = () => {
    const b = new CityMeshBuilder(0, 0), keys: string[] = [], cylinder = b.cylinder.bind(b);
    b.cylinder = (key, x, y, z, radius, height, ...rest) => { if (height === 9.4) keys.push(key); cylinder(key, x, y, z, radius, height, ...rest); };
    lineGear(b, 0, 1, false, false); return keys;
  };
  setPhotoCourse(false); assert.deepEqual(shaft(), ['stone']);
  setPhotoCourse(true); assert.deepEqual(shaft(), ['wall']);
  const level = (picture: 'real' | 'pixel', splashed: boolean) => { setPicture(picture); return weathered(new CityMeshBuilder(0, 0), '#c7bfb1', splashed).colour.r; };
  const painted = new THREE.Color('#c7bfb1').r;
  assert.ok(Math.abs(level('pixel', true) - painted) < 1e-6 && Math.abs(level('pixel', false) - painted) < 1e-6);
  assert.ok(level('real', true) < level('real', false) && level('real', false) < painted * .6);
});

test('baked shade in a jacket is halved on a photographed course, and the far mist there is a dim grey blue', () => {
  const read = (file: string) => readFileSync(new URL(file, import.meta.url), 'utf8');
  const cut = read('../src/game/three/period-city/walkers.ts'), blouson = read('../src/game/three/real/club-blouson.ts');
  assert.match(cut, /float coatShade\(float baked\) \{ return walkPhoto > \.5 && baked < 1\. \? pow\(max\(baked, \.02\), \.5\) : baked; \}/);
  assert.equal(cut.match(/coatShade\(color\.r/g)!.length, 2, 'the supporters and the borrowed red jacket');
  assert.match(blouson, /#ifdef SORA_COAT_SHADE\s+vLook = vec3\(coatShade\(color\.r \/ \.31\)/);
  const ridges = read('../src/game/three/real/painted-ridges.ts');
  const [, r, g, b] = ridges.match(/airlight = mix\(airlight, murk \* vec3\(([\d.]+),([\d.]+),([\d.]+)\), photoCourse\);/)!.map(Number) as [number, number, number, number];
  assert.ok(.2126 * r + .7152 * g + .0722 * b < .65, 'dimmer than the painted mist');
  assert.ok(b > g && g > r && b / g < 2.2, 'blue, not violet');
});

test('nothing blooms beside the snow: photographed Hakone has dried hydrangeas and nandina, Nikkō no hydrangeas in April', t => {
  const previous = getPicture(); t.after(() => { setPicture(previous); setPhotoCourse(false); });
  const heads = (picture: 'real' | 'pixel', photo: boolean) => {
    setPicture(picture); setPhotoCourse(photo);
    const b = new CityMeshBuilder(0, 0); hydrangea(b, [0, 0, 0], 1, 0, 1986);
    const g = b.finish().get('ajisai')!, uv = g.getAttribute('uv'), c = g.getAttribute('color');
    const sum = [0, 0, 0]; let leaves = 0;
    for (let i = 0; i < uv.count; i += 4) {
      const v = Math.min(uv.getY(i), uv.getY(i + 2));
      if (v < .5) { leaves++; continue; }
      // The sheet's own petals are lavender: about .40, .38, .65 in linear light.
      sum[0]! += c.getX(i) * .4; sum[1]! += c.getY(i) * .38; sum[2]! += c.getZ(i) * .65;
    }
    return { leaves, rgb: sum as [number, number, number], colours: [...c.array] };
  };
  const summer = heads('real', false), winter = heads('real', true);
  assert.ok(summer.rgb[2] > summer.rgb[0], 'blue');
  assert.ok(winter.rgb[0] > winter.rgb[1] && winter.rgb[1] > winter.rgb[2] * 1.4, 'brown paper');
  assert.ok(winter.leaves > 0 && winter.leaves < summer.leaves * .5);
  assert.ok(winter.rgb[1] < summer.rgb[1] * 1.2, 'no brighter than the flowers were');
  assert.deepEqual(heads('pixel', true).colours, summer.colours, 'the other pictures keep the summer flowers');

  const box = new THREE.BoxGeometry(), material = new THREE.MeshBasicMaterial();
  const pots = (photo: boolean, snowy: boolean, spring: boolean) => {
    setPicture('real'); setPhotoCourse(photo);
    const chunk = new ShopChunk(new CityMeshBuilder(0, 0), new Map([['ajisai', box], ['satsuki', box], ['nanten', box]] as const) as never, material);
    chunk.snowy = snowy; assert.equal(chunk.garden(0, 0, 0, spring, 3), true);
    return [...(chunk as unknown as { groups: Map<string, unknown[]> }).groups].map(([k, v]) => `${k} ${v.length}`).join();
  };
  assert.equal(pots(false, true, false), 'ajisai 1'); assert.equal(pots(false, true, true), 'satsuki 1');
  assert.equal(pots(true, true, false), 'nanten 2'); assert.equal(pots(true, true, true), 'nanten 2');
  assert.equal(pots(true, false, false), 'satsuki 1');
});
