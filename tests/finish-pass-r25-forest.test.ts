import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as THREE from 'three';
import { cityGroundLights } from '../src/game/three/period-city/materials';
import { FOREST_BANDS, FOREST_MASS_R25, FOREST_MIN_BEYOND, FOREST_STRIDE, ForestMass, forestMassLook, nearestLamp, planForest,
  type ForestSite } from '../src/game/three/forest-mass';

const source = (file: string) => readFile(new URL(`../src/${file}`, import.meta.url), 'utf8');

/** A straight road north along +Z (heading 0: the driver's left is +X), 6 m from the centre line to each edge. */
const site = (overrides: Partial<ForestSite> = {}): ForestSite => ({
  length: 2000, circuit: false, from: 0, to: 2000,
  pose: p => ({ x: 0, y: 0, z: p, heading: 0, width: 6 }),
  groundAt: () => 0, clear: () => true, wooded: () => true,
  lamps: Array.from({ length: 91 }, (_, i) => [-1, 1].map(side => ({ x: side * (6 + 1.8 - 1.28), y: 6.58, z: i * 22 }))).flat()
    .sort((a, b) => a.x - b.x),
  season: 'summer', ...overrides,
});
const trees = (plan: Float32Array) => Array.from({ length: plan.length / FOREST_STRIDE }, (_, i) => plan.subarray(i * FOREST_STRIDE, (i + 1) * FOREST_STRIDE));

test('round twenty-five forest: on by default, every trunk well clear of the road and its rail', () => {
  assert.equal(FOREST_MASS_R25, true);
  assert.ok(new ForestMass().enabled);
  // The cars' rail is 0.52 m past the edge and the guard rail 0.6 m; the verge band starts beyond both.
  assert.ok(FOREST_MIN_BEYOND >= 5.5);
  assert.ok(FOREST_BANDS.every(band => band.from >= FOREST_MIN_BEYOND && band.to > band.from && band.lanes >= 1 && band.spacing > 0));
  // Kept low enough to leave the sky open over the treeline: no crown above about 26 m (a sugi is 20 m at scale 1).
  assert.ok(FOREST_BANDS.every(band => band.scale[0] < band.scale[1] && band.scale[1] <= 1.3));
  const plan = planForest(site());
  assert.ok(plan.length / FOREST_STRIDE > 1000, 'a 2 km wooded road is planted thickly');
  for (const tree of trees(plan)) {
    const beyond = Math.abs(tree[0]!) - 6;
    assert.ok(beyond >= FOREST_MIN_BEYOND - 1e-4, `trunk ${beyond.toFixed(2)} m past the edge`);
    assert.ok(beyond <= FOREST_BANDS.at(-1)!.to + 1e-4);
    assert.ok(tree[6] === 0 || tree[6] === 1, 'one of the two species');
  }
});

test('round twenty-five forest: planted only on wooded, grounded, clear land, deterministically and in road order', () => {
  // The left side (+1) is a town: nothing there. A gorge at 900-1000 m has no ground; 1400-1500 m is another leg's road.
  const plan = planForest(site({
    wooded: (_p, side) => side < 0,
    groundAt: (_x, z) => z > 900 && z < 1000 ? null : 0,
    clear: (_x, z) => !(z > 1400 && z < 1500),
  }));
  const list = trees(plan);
  assert.ok(list.length > 300);
  for (const tree of list) {
    assert.ok(tree[0]! < 0, 'only on the wooded right-hand side');
    assert.ok(!(tree[2]! > 900 && tree[2]! < 1000) && !(tree[2]! > 1400 && tree[2]! < 1500));
  }
  for (let i = 1; i < list.length; i++) assert.ok(list[i]![14]! >= list[i - 1]![14]!, 'sorted by progress');
  assert.deepEqual(plan, planForest(site({ wooded: (_p, side) => side < 0, groundAt: (_x, z) => z > 900 && z < 1000 ? null : 0,
    clear: (_x, z) => !(z > 1400 && z < 1500) })));
  // Nothing beyond the drawn road on an open course.
  assert.ok(trees(planForest(site({ from: 200, to: 600 }))).every(tree => tree[14]! >= 200 && tree[14]! <= 600));
});

test('round twenty-five forest: a hairpin keeps every trunk 6.5 m off both legs and off the inside of its bend', () => {
  // North 900 m, a left-hand hairpin of 10 m radius, then south on a leg 20 m to the left (its edges 8 m apart).
  const R = 10, turn = 900, back = turn + Math.PI * R;
  const pose = (p: number) => p < turn ? { x: 0, y: 0, z: p, heading: 0, width: 6 }
    : p < back ? { x: R - R * Math.cos((p - turn) / R), y: 0, z: turn + R * Math.sin((p - turn) / R), heading: (p - turn) / R, width: 6 }
      : { x: 2 * R, y: 0, z: turn - (p - back), heading: Math.PI, width: 6 };
  const to = 1400, stations = Array.from({ length: to + 1 }, (_, q) => ({ q, ...pose(q) }));
  // The world's test of the other legs (terrain.ts clearOfOtherLegs): stations more than 30 m along the road away.
  const clear = (x: number, z: number, _radius: number, p: number, road: number) =>
    stations.every(s => Math.abs(s.q - p) <= 30 || Math.hypot(x - s.x, z - s.z) >= s.width + road);
  const list = trees(planForest(site({ to, length: to, pose, clear })));
  assert.ok(list.length > 500);
  for (const tree of list) {
    const nearest = Math.min(...stations.map(s => Math.hypot(tree[0]! - s.x, tree[2]! - s.z) - s.width));
    assert.ok(nearest >= FOREST_MIN_BEYOND - .4, `a trunk ${nearest.toFixed(2)} m from the road at ${tree[14]!.toFixed(1)} m`);
  }
  // Nothing in the 8 m between the legs (the leg back runs south to 431 m).
  assert.ok(list.every(tree => !(tree[0]! > 6 && tree[0]! < 2 * R - 6 && tree[2]! > turn - (to - back) && tree[2]! < turn)));
});

test('round twenty-five forest: each tree remembers its nearest lamp head, and only one within reach', () => {
  const lamps = site().lamps;
  assert.equal(nearestLamp(lamps, 40, 7, 0), null, 'nothing over 30 m from a lamp');
  const near = nearestLamp(lamps, 9, 7, 23)!;
  assert.ok(near.x > 0 && near.z === 22);
  const list = trees(planForest(site()));
  const lit = list.filter(tree => tree[13] === 1), verge = list.filter(tree => Math.abs(tree[0]!) - 6 < 12);
  assert.ok(verge.length > 100 && verge.every(tree => tree[13] === 1), 'every verge tree is in reach of a lamp');
  assert.ok(lit.length < list.length, 'the deep forest is not');
  for (const tree of lit) assert.ok(Math.hypot(tree[10]! - tree[0]!, tree[11]! - tree[1]! - 7, tree[12]! - tree[2]!) <= 30 + 1e-3);
  // No lamps on the course (a course without them): no lamp light anywhere.
  assert.ok(trees(planForest(site({ lamps: [] }))).every(tree => tree[13] === 0));
});

test('round twenty-five forest: seasons tint the crowns (autumn reds and golds, Hakone never teal)', () => {
  const tints = (season: ForestSite['season']) => trees(planForest(site({ season, to: 600, length: 600 }))).filter(tree => tree[6] === 0)
    .map(tree => new THREE.Color(tree[7], tree[8], tree[9]).getHSL({ h: 0, s: 0, l: 0 }));
  // Summer broadleaf: green to olive (hue 85-150 degrees), dark.
  assert.ok(tints('summer').every(({ h, l }) => h * 360 > 80 && h * 360 < 150 && l < .2));
  const autumn = tints('autumn');
  assert.ok(autumn.filter(({ h }) => h * 360 < 50).length > autumn.length * .6, 'mostly crimson, orange and gold');
});

test('round twenty-five forest: the window draws only nearby trees, nearest first, and the switch hides them all', () => {
  const forest = new ForestMass();
  assert.equal(forest.group.visible, false, 'nothing before a course');
  forest.setCourse(site());
  assert.ok(forest.planned > 1000);
  forest.place(1000);
  assert.equal(forest.group.visible, true);
  const counts = forest.counts, drawn = counts.reduce((a, b) => a + b, 0);
  assert.ok(drawn > 200 && drawn < forest.planned, `${drawn} drawn of ${forest.planned}`);
  const meshes = forest.group.children as THREE.InstancedMesh[];
  const matrix = new THREE.Matrix4(), at = new THREE.Vector3();
  for (const mesh of meshes) {
    let last = -Infinity;
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix); at.setFromMatrixPosition(matrix);
      assert.ok(at.z > 1000 - 51 && at.z < 1000 + 561, 'inside the window');
      // Nearest first by the world's distance from the road at the player (a ridge tree level with the car is 50 m off).
      const d = Math.hypot(at.x, at.z - 1000);
      assert.ok(d >= last - 1e-3, 'nearest first'); last = d;
    }
  }
  // Close, near and far levels of detail (35 and 75 m off), finer nearer: no ridge tree (52 m or more past the edge) close.
  for (let i = 0; i < meshes[0]!.count; i++) { meshes[0]!.getMatrixAt(i, matrix); assert.ok(Math.abs(at.setFromMatrixPosition(matrix).x) - 6 < 35); }
  assert.equal(counts.length, 6);
  assert.ok(counts.every(count => count > 0));
  const tris = forest.triangles;
  assert.ok(tris[0]! > tris[1]! && tris[1]! > tris[2]! && tris[3]! > tris[4]! && tris[4]! > tris[5]!);
  // The switch hides the forest at once (no placement while off) and shows it, placed afresh, when turned back on.
  forest.enabled = false;
  assert.equal(forest.group.visible, false);
  forest.place(1300);
  assert.equal(forest.group.visible, false);
  forest.enabled = true;
  assert.equal(forest.group.visible, true);
  meshes[2]!.getMatrixAt(0, matrix);
  assert.ok(Math.abs(at.setFromMatrixPosition(matrix).z - 1300) < 561, 'placed round where the car is now');
  // No course, no forest.
  forest.enabled = true; forest.setCourse(null); forest.place(1040);
  assert.equal(forest.group.visible, false); assert.equal(forest.planned, 0);
  // A circuit wraps its window over the line.
  forest.setCourse(site({ circuit: true }));
  forest.place(10);
  let wrapped = 0;
  for (const mesh of meshes) for (let i = 0; i < mesh.count; i++) { mesh.getMatrixAt(i, matrix); if (at.setFromMatrixPosition(matrix).z > 1900) wrapped++; }
  assert.ok(wrapped > 0, 'the trees just behind the line are drawn');
});

test('round twenty-five forest: the material adds only the nearest lamp’s light, after dark, to the standard shading', () => {
  const forest = new ForestMass(), material = (forest.group.children[0] as THREE.Mesh).material as THREE.MeshStandardMaterial;
  const shader = { uniforms: {} as Record<string, unknown>, vertexShader: THREE.ShaderLib.standard.vertexShader,
    fragmentShader: THREE.ShaderLib.standard.fragmentShader } as unknown as THREE.WebGLProgramParametersWithUniforms;
  material.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
  assert.ok(shader.vertexShader.includes('vColor.xyz *= mix(vec3(1.), forestTint, forestCrown);'));
  assert.ok(shader.vertexShader.includes('vForestLamp = vec4((viewMatrix * vec4(forestLamp.xyz, 1.)).xyz, forestLamp.w);'));
  assert.ok(shader.fragmentShader.includes('if (soraForestNight > 0.) {'), 'nothing by day (the street lamps’ level is 0)');
  assert.equal((shader.uniforms as Record<string, unknown>).soraForestNight, cityGroundLights);
  // The leaf clumps fade out with distance (no aliasing far off) and never touch the trunks.
  assert.ok(shader.fragmentShader.includes('if (vForestCrown > .5) {') && shader.fragmentShader.includes('smoothstep(soraForestLeaves.y, soraForestLeaves.z, length(vViewPosition))'));
  assert.ok(shader.fragmentShader.includes('reflectedLight.indirectDiffuse += diffuseColor.rgb * soraForestLamp.rgb'));
  assert.equal((shader.uniforms as Record<string, unknown>).soraForestLamp, forestMassLook.lamp);
  assert.ok(material.customProgramCacheKey().startsWith('sora-forest-mass'));
  // No shadows cast, culled tree by tree: six draws at most.
  assert.equal(forest.group.children.length, 6);
  for (const mesh of forest.group.children as THREE.InstancedMesh[]) assert.ok(!mesh.castShadow && !mesh.frustumCulled);
});

test('round twenty-five forest: the world plants it on its wooded stretches and places it with the scenery', async () => {
  const world = await source('game/three/world.ts');
  // Round 26 review 3 #4: made once the GPU probe has chosen the picture (tests/real-picture-lifecycle.test.ts).
  assert.ok(world.includes('this.forestMass = new ForestMass();'));
  assert.ok(world.includes('this.scene.add(this.forestMass.group);'));
  assert.ok(world.includes("wooded: (p, side) => wooded(p, side) === 'forest', lamps: this.giLampHeads,"));
  // Every other leg of the road kept as far off as the tree's own (FOREST_MIN_BEYOND), the city's lots by the trunk's radius.
  // Keep both the stops and Nara’s Kasuga clearing clear of the forest.
  assert.ok(world.includes("clear: (x, z, radius, p, road) => stopPlantingClear(stops, x, z, radius)\n        && !(realMomiji && route === 'nara-1986' && kasugaGlade(x, z))"));
  assert.ok(world.includes('&& slope.clearOfOtherLegs(x, z, p, road) && this.periodCity.plantingClear(x, z, radius),'));
  assert.ok(world.includes('this.sceneryCell = cell;\n    this.forestMass.place(progress);'));
  // Not on the city routes (their own lead's streets), Nikkō's cherry avenue (style 2) or a course without the period city.
  // Round 26: in the real picture only, the old capitals' momiji hills too (Nara), past their own maple rows (no verge
  // band), at half the density; the pixel and clean pictures plant exactly as before.
  assert.ok(world.includes('this.forestMass.setCourse(this.periodCity.active && (course.style !== 2 && course.style !== 3 && !sceneFor(course) || realMomiji) && slope && wooded ?'));
  // Round 27: Irohazaka's momiji slopes too (style 2), at a third of the density with half their bands' sugi broadleaf.
  assert.ok(world.includes("const realMomiji = isRealPicture() && (course.style === 3 || course.style === 2) && sceneFor(course)?.trees?.kind === 'momiji';"));
  assert.ok(world.includes("...(realMomiji ? course.style === 2 ? { verge: false, density: .35, sugi: .5 } : { verge: false, density: .5 } : {}) } : null);"));
});
