import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { shutterFraction } from '../src/game/three/real/shutter';
import * as THREE from 'three';
import { materialTextures, programsNearUnitLimit, releaseRendererHolds } from '../src/game/three/shader-warmup';

const world = readFileSync(new URL('../src/game/three/world.ts', import.meta.url), 'utf8');

test('round 27: the course warm-up compiles the hazard tree before a hazard comes into range', () => {
  // The moving night replay at Tokyo stalled 53-389 ms when the first hazard tree came within 410 m: in the real picture
  // no other tree wears its materials, so three built them on its first draw. One hidden instance joins the scene when
  // the detailed scenery arrives, before the warm-up (three's compile reaches hidden objects).
  const arrival = world.slice(world.indexOf('this.treeBatch = new TreeBatch('), world.indexOf('this.sceneryPlaced();'));
  assert.match(arrival, /const warmTree = assets\.createHazardTree\(0\); warmTree\.visible = false; warmTree\.userData\.soraWarm = true; this\.scene\.add\(warmTree\);/);
  // Its materials are finished in every picture as a pixel world finishes the first street tree's (the switch proof:
  // a real world built after a pixel one compiled them with the pixel world's caps, a fresh real page without).
  assert.ok(arrival.includes('for (const root of [this.trees[0], warmTree]) root?.traverse(object => {'));
});

test('round 27: the warm-up uploads the textures of hidden objects kept for it, wherever they stand', () => {
  // Its 10 textures (13.7 MB) otherwise uploaded in the frame the first hazard tree appeared (10 ms of CPU).
  const scene = new THREE.Scene(), map = new THREE.Texture(), far = new THREE.Texture();
  const kept = new THREE.Group(); kept.visible = false; kept.userData.soraWarm = true;
  kept.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ map })));
  const hidden = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ map: far })); hidden.visible = false;
  kept.position.set(5000, 0, 0); hidden.position.set(1, 0, 0);
  scene.add(kept, hidden); scene.updateMatrixWorld(true);
  const textures = materialTextures(scene, new THREE.Sphere(new THREE.Vector3(), 50));
  assert.ok(textures.includes(map), 'kept for the warm-up: counts though hidden and far');
  assert.ok(!textures.includes(far), 'other hidden objects still do not');
});

test('review 2 #8: a disposed world\'s renderer is let go by the shared materials, geometries, textures and batches', () => {
  // three's own listener: it holds its renderer and removes itself when the object is disposed.
  const renderer = { name: 'disposed renderer' };
  const hold = (object: THREE.EventDispatcher<{ dispose: object }>) => {
    const listener = function (this: unknown) { void renderer; object.removeEventListener('dispose', listener); };
    object.addEventListener('dispose', listener);
  };
  const map = new THREE.Texture(), uniformMap = new THREE.Texture();
  const material = new THREE.MeshStandardMaterial({ map }), shader = new THREE.ShaderMaterial({ uniforms: { lut: { value: uniformMap } } });
  const geometry = new THREE.BoxGeometry();
  const scene = new THREE.Scene(), mesh = new THREE.Mesh(geometry, material), other = new THREE.Mesh(geometry, shader);
  const batch = new THREE.InstancedMesh(geometry, material, 4);
  const hidden = new THREE.Group(); hidden.visible = false; hidden.add(other);
  scene.add(mesh, batch, hidden);
  const held = [map, uniformMap, material, shader, geometry, batch] as THREE.EventDispatcher<{ dispose: object }>[];
  for (const object of held) hold(object);
  let disposals = 0; geometry.addEventListener('dispose', () => { disposals++; });
  releaseRendererHolds(scene);
  for (const object of held) {
    const listeners = (object as unknown as { _listeners?: Record<string, unknown[]> })._listeners?.dispose ?? [];
    assert.ok(listeners.length <= (object === geometry ? 1 : 0), `${(object as { type?: string }).type ?? 'texture'}: three's listener released`);
  }
  assert.equal(disposals, 1, 'shared once, disposed once');
  // The objects stay usable (a later renderer uploads and compiles its own).
  assert.equal(mesh.material, material); assert.equal(material.map, map);
});


test('the finish shares near glare with the cars and keeps dither and grain in the scenery', () => {
  const glsl = readFileSync(new URL('../src/game/three/real/pipeline-glsl.ts', import.meta.url), 'utf8');
  const pass = readFileSync(new URL('../src/game/three/real/pass.ts', import.meta.url), 'utf8');
  const output = glsl.slice(glsl.indexOf('export function outputFragment'), glsl.indexOf('The reflection trace buffer at'));
  // Halation reuses the near levels the core glare reads (no new lookups), in the emulsion's red, scaled by the spread
  // that attenuates the glare over the car layer.
  assert.match(output, /vec3 near = bicubic\(bloom1, vUv\) \+ bicubic\(bloom2, vUv\);/);
  assert.match(output, /glare \+= spread \* halation \* realGradeLuma\(near\) \* halationTint;/);
  assert.equal(output.split('bicubic(bloom1').length - 1, 1, 'the 1/4 level is read once');
  // Edge reconstruction needs the car depth even when grain and dither are off.
  assert.match(output, /float carZ = carLayerDistanceAt\(gl_FragCoord\.xy\);/);
  assert.match(output, /if \(onCar > \.5\) \{\s*source = resolveVehicle\(source,carZ\);/);
  assert.match(output, /wide \/= 1\. \+ [\d.]+ \* innStreet\(\) \* gradeShare \* realGradeLuma\(wide\);/,
    'only compress the broad lamp halo over the inn street, leaving the car palette alone');
  assert.match(output, /splitTone \* \(1\.0 - onCar\)/, 'the colour split should leave the car palette intact');
  assert.equal(output.match(/\* \(1\.0 - onCar\)/g)?.length, 6, 'the veil, the chroma toe, the colour split, both grains and the dither');
  assert.match(output, /colour \+= dither \* \(1\.0 - onCar\) \* \(hash\(seed \* 0\.71\) \+ hash\(seed \* 1\.13 \+ 19\.0\) - 1\.0\) \/ 255\.0;/);
  // The options, and their uniforms set each frame (halation follows the core glare's strength; no bloom, none).
  assert.match(pass, /\n  halation: 0\.64,\n/);
  assert.match(pass, /\n  carGlare: 0\.54,\n/);
  assert.match(output, /float spread = mix\(1\.0, carGlare, onCar\);/);
  assert.match(pass, /\n  dither: 1,\n/);
  assert.match(pass, /output\.uniforms\.halation!\.value = Math\.max\(0, pipelineOptions\.halation\) \* output\.uniforms\.bloomCore!\.value;/);
  assert.match(pass, /output\.uniforms\.dither!\.value = Math\.max\(0, pipelineOptions\.dither\);/);
});

test('item 4: the coupe\'s cabin and brakes receive the sun\'s shadow but cast none in the real picture (the period bodies\' interiors cast none)', () => {
  const car = readFileSync(new URL('../src/game/three/asset-car.ts', import.meta.url), 'utf8');
  const enclosed = car.match(/const ENCLOSED_SHADOW = (\/.+\/);/);
  assert.ok(enclosed, 'the enclosed surfaces are named');
  const pattern = new Function(`return ${enclosed![1]}`)() as RegExp;
  for (const name of ['Interior', 'InteriorPlastic', 'InteriorPlastic2', 'Seatbelt', 'SteeringWheel', 'BrakeCaliper', 'Brake_Disc']) assert.ok(pattern.test(name), name);
  for (const name of ['Primary', 'Secondary', 'Trim1', 'Trim2', 'TireMaterial', 'RimMaterial', 'Mirror', 'Shadow', 'LicensePlate']) assert.ok(!pattern.test(name), name);
  const make = car.slice(car.indexOf("mesh.castShadow = castsCoupeShadow(material.name); mesh.receiveShadow = mesh.castShadow;"));
  // After receiveShadow is decided (they keep receiving), before the shadow index hooks and the opacity list (a car
  // fading back in must not turn their casting on again).
  // (Final sweep: in the real picture only; the pixel and clean pictures' cars cast the shadows they cast before.)
  const off = make.indexOf('if (isRealPicture() && ENCLOSED_SHADOW.test(material.name)) mesh.castShadow = false;');
  assert.ok(off > 0 && off < make.indexOf('if (mesh.castShadow && surface.shadowIndex)') && off < make.indexOf('if (mesh.castShadow) shadowMeshes.push(mesh);'));
});

test('third pass (review 5): a batched mesh let go stays drawable, and letting it go twice throws nothing', () => {
  // three 0.186's BatchedMesh.dispose() nulls its matrices and indirect textures: a later draw, or a second dispose,
  // threw. The renderer's hold is let go by the batch's dispose event and its own textures' and geometry's instead.
  const batch = new THREE.BatchedMesh(4, 64, 64, new THREE.MeshStandardMaterial());
  batch.addGeometry(new THREE.BoxGeometry());
  const scene = new THREE.Scene(); scene.add(batch);
  const internals = batch as unknown as { _matricesTexture: THREE.DataTexture | null; _indirectTexture: THREE.DataTexture | null };
  let released = 0; (batch as unknown as THREE.EventDispatcher<{ dispose: object }>).addEventListener('dispose', () => { released++; });
  let texturesReleased = 0; internals._matricesTexture!.addEventListener('dispose', () => { texturesReleased++; });
  releaseRendererHolds(scene);
  assert.equal(released, 1, 'the renderer\'s listener on the batch is called');
  assert.equal(texturesReleased, 1, 'its matrices texture is released from the renderer');
  assert.ok(internals._matricesTexture && internals._indirectTexture, 'the batch keeps its textures');
  assert.doesNotThrow(() => releaseRendererHolds(scene));
});

test('third pass (review 3): the warm-up names the programs within a texture unit of the fragment stage\'s limit', () => {
  // A stub context: two linked programs (16 and 13 units, a sampler array counting its length) and one unlinked.
  const SAMPLER_2D = 0x8b5e, FLOAT_VEC4 = 0x8b52;
  const programs = new Map<object, { name: string; type: number; size: number }[]>([
    [{}, [{ name: 'map', type: SAMPLER_2D, size: 1 }, { name: 'directionalShadowMap[0]', type: SAMPLER_2D, size: 15 }, { name: 'tint', type: FLOAT_VEC4, size: 1 }]],
    [{}, [{ name: 'map', type: SAMPLER_2D, size: 13 }]],
  ]);
  const unlinked = {};
  const gl = {
    MAX_TEXTURE_IMAGE_UNITS: 0x8872, LINK_STATUS: 0x8b82, ACTIVE_UNIFORMS: 0x8b86, SAMPLER_2D,
    getParameter: (key: number) => key === 0x8872 ? 16 : 0,
    getProgramParameter: (program: object, key: number) => key === 0x8b82 ? program !== unlinked : programs.get(program)?.length ?? 0,
    getActiveUniform: (program: object, i: number) => programs.get(program)![i]!,
  };
  const list = [...programs.keys()].map((program, i) => ({ name: i ? 'light' : 'road', program })).concat([{ name: 'broken', program: unlinked }]);
  const near = programsNearUnitLimit(gl as unknown as WebGL2RenderingContext, list);
  assert.deepEqual(near, [{ name: 'road', units: 16, max: 16 }]);
  assert.deepEqual(programsNearUnitLimit(gl as unknown as WebGL2RenderingContext, list, 3).map(entry => entry.name), ['road', 'light']);
});

test('world shutter is frame-rate independent and never exposes a skipped pose', () => {
  const s = 1 / 210;
  for (const hz of [24,30,60,90,120]) {
    const frame = 1 / hz;
    assert.ok(Math.abs(shutterFraction(s,frame,true) * frame - s) < 1e-8);
  }
  for (const dt of [NaN,-1,0,.1,1]) assert.equal(shutterFraction(s,dt,true),0);
  assert.equal(shutterFraction(s,1 / 60,false),0);
  assert.equal(shutterFraction(0,1 / 60,true),0);
  assert.ok(shutterFraction(s,1 / 360,true) < 1);
});
