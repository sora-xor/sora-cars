import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import * as THREE from 'three';
import { FADE_FROM, FADE_TO, GROUND_FROM, GROUND_REACH, GROUND_STRIDE, GroundCover, groundFade, groundTuft, KERB_FACE, planGroundCover, WALKWAY_FOOT, type GroundSite } from '../src/game/three/real/nature-ground';
import { GROUND } from '../src/game/three/real/nature-trees';
import { REAL_FLOOR_AFTER, terrainOptions } from '../src/game/three/real/nature-terrain';

/** A straight road north along +Z, 6 m from the centre line to each edge; the left side a wood, the right open grass
 * for its first kilometre and pavement after. */
const site = (overrides: Partial<GroundSite> = {}): GroundSite => ({
  length: 2000, circuit: false, from: 0, to: 2000, season: 'autumn',
  pose: p => ({ x: 0, y: 0, z: p, heading: 0, width: 6 }),
  groundAt: () => 0, clear: () => true, cover: (p, side) => side < 0 ? 'wood' : p < 1000 ? 'open' : null, ...overrides,
});
const plants = (plan: Float32Array) => Array.from({ length: plan.length / GROUND_STRIDE }, (_, i) => ({
  x: plan[i * GROUND_STRIDE]!, y: plan[i * GROUND_STRIDE + 1]!, z: plan[i * GROUND_STRIDE + 2]!, height: plan[i * GROUND_STRIDE + 4]!, template: plan[i * GROUND_STRIDE + 5]!, p: plan[i * GROUND_STRIDE + 9]! }));
/** The kerb's joints (round 27, fourth pass): the gutter against the kerb's face and the walkway's far foot. */
const inJoint = (plant: { x: number }) => Math.abs(Math.abs(plant.x) - 6 - (KERB_FACE - .04)) < .01 || Math.abs(Math.abs(plant.x) - 6 - WALKWAY_FOOT) < .01;

test('ground cover: thick by the road and thinning across the bank, never on the road, the kerb or the pavement (round 27)', () => {
  const all = plants(planGroundCover(site())).filter(plant => !inJoint(plant));
  const beyond = all.map(plant => Math.abs(plant.x) - 6);
  assert.ok(beyond.every(b => b >= GROUND_FROM - 1e-3 && b <= GROUND_REACH + 1e-3), 'only in the band past the kerb and rail');
  // Nothing where nothing grows (the right side past 1 km).
  assert.ok(all.filter(plant => plant.x > 0).every(plant => plant.p < 1000), 'no plant on the pavement');
  // Thickest near the road: the first metres of the band hold far more plants than the last.
  const near = beyond.filter(b => b < GROUND_FROM + 3).length, far = beyond.filter(b => b > GROUND_REACH - 3).length;
  assert.ok(near > far * 2.5, `${near} near against ${far} far`);
  // Thick enough to read as cover: several plants a metre of road a side in the wood.
  const wood = all.filter(plant => plant.x < 0).length;
  assert.ok(wood / 2000 > 4, `${(wood / 2000).toFixed(1)} a metre`);
  // Sorted by progress (the window is a run of the plan).
  assert.ok(all.every((plant, i) => !i || all[i - 1]!.p <= plant.p));
  // The wood's floor is more sasa and fern than grass; open ground mostly grass.
  const share = (list: typeof all, t: number) => list.filter(plant => plant.template === t).length / list.length;
  const woods = all.filter(plant => plant.x < 0), open = all.filter(plant => plant.x > 0);
  assert.ok(share(woods, 0) < .45 && share(woods, 1) + share(woods, 2) > .35, 'the wood: sasa and ferns');
  assert.ok(share(open, 0) > .6, 'open ground: grass');
  // No ground, or a lot, takes no plant.
  // (Without ground beyond the road only the gutter's weeds stay: they grow on the road's own edge.)
  assert.ok(plants(planGroundCover(site({ groundAt: () => null }))).every(plant => Math.abs(Math.abs(plant.x) - 6 - (KERB_FACE - .04)) < .01));
  assert.equal(planGroundCover(site({ clear: () => false })).length, 0);
});

test('ground cover: tufts shrink into the ground with distance (none appears or vanishes at once) and stand on their foot', () => {
  assert.equal(groundFade(0), 1); assert.equal(groundFade(FADE_FROM), 1); assert.equal(groundFade(FADE_TO), 0);
  let last = 1;
  for (let d = 0; d <= FADE_TO + 5; d += .5) { const f = groundFade(d); assert.ok(f <= last + 1e-9); assert.ok(last - f < .05, `a step of ${(last - f).toFixed(3)} at ${d} m`); last = f; }
  const tuft = groundTuft([GROUND.grass[0], GROUND.sasa[0], GROUND.fern]);
  const position = tuft.getAttribute('position'), uv = tuft.getAttribute('uv'), normal = tuft.getAttribute('normal');
  let minY = Infinity, maxY = -Infinity;
  for (let i = 0; i < position.count; i++) { minY = Math.min(minY, position.getY(i)); maxY = Math.max(maxY, position.getY(i)); assert.ok(normal.getY(i) > .7, 'lit as a mound'); }
  assert.equal(minY, 0); assert.equal(maxY, 1);
  // The cards' feet take their cells' bottom edges (each plant grows from its cell's bottom centre).
  for (let i = 0; i < position.count; i++) if (position.getY(i) === 0) assert.ok([GROUND.grass[0]![1], GROUND.sasa[0]![1], GROUND.fern[1]].some(v => Math.abs(uv.getY(i) - v) < 1e-6));
  assert.equal(tuft.index!.count / 3, 6, 'three crossed cards');
});

test('ground cover: the world plants it in the real picture only, beside its wooded and open roads, and lays it every frame', async () => {
  const world = await readFile(new URL('../src/game/three/world.ts', import.meta.url), 'utf8');
  assert.match(world, /this\.groundCover\.setCourse\(isRealPicture\(\) && this\.periodCity\.active && districts \?/);
  assert.match(world, /this\.groundCover\.place\(player\.p, this\.camera\.position, time, cars\); this\.pondEdges\.update\(\);\n    \/\/ Off the period city/);
  assert.match(world, /d === 'forest' \? 'wood' : \['rural', 'park', 'moat', 'shrine', 'temple', 'pond', 'nikko'\]\.includes\(d\) \? 'open' : null/);
});

test('ground cover: a circuit\'s later laps and its start keep their plants (progress counts on across laps; review, round 27)', () => {
  // A ring road 2 km round (Tokyo is a two-lap circuit): the camera 2 m over the road's centre at a progress.
  const length = 2000, radius = length / (2 * Math.PI);
  const pose = (p: number) => ({ x: radius * Math.sin(p / radius), y: 0, z: radius * Math.cos(p / radius), heading: p / radius - Math.PI / 2, width: 6 });
  const cover = new GroundCover();
  cover.setCourse(site({ length, circuit: true, from: 0, to: length, pose }));
  // Laid from elsewhere first: the cover only lays again once the camera has moved.
  const drawn = (progress: number) => {
    const away = pose(progress + 300), at = pose(progress);
    cover.place(progress + 300, new THREE.Vector3(away.x, 2, away.z));
    cover.place(progress, new THREE.Vector3(at.x, 2, at.z));
    // The plants' meshes (the fallen leaves' group is beside them).
    return (cover.group.children.filter(child => (child as THREE.InstancedMesh).isInstancedMesh) as THREE.InstancedMesh[]).reduce((sum, mesh) => sum + mesh.count, 0);
  };
  const middle = drawn(1000);
  assert.ok(middle > 200, `${middle} tufts mid-lap`);
  // Lap two: the same window as lap one (it emptied when the progress passed the plan's last plant).
  assert.equal(drawn(length + 1000), middle, 'lap two keeps its verges');
  assert.equal(drawn(length + 500), drawn(500));
  // Ten metres past the line: the forty metres behind it (the plan's end) are laid too.
  const seam = drawn(length + 10);
  assert.ok(seam > middle * .9, `${seam} at the line against ${middle} mid-lap`);
});

test('terrain: the autumn forest floor is the trees\' fresh fallen leaves in stands by species, small bare openings (round 27)', () => {
  assert.equal(terrainOptions.floorFresh, 1);
  assert.match(REAL_FLOOR_AFTER, /natureFloorFresh \* natureFloor/);
  // A lawn keeps its straw; the bare patches shrink with the fresh floor.
  assert.match(REAL_FLOOR_AFTER, /\(1\. - lawned\)/);
  assert.match(REAL_FLOOR_AFTER, /mix\(\.36, \.2, natureFloorFresh\)/);
});

test('ground cover: weeds and grass in the kerb\'s joints along the whole road, a few in town, small (round 27, fourth pass)', () => {
  const joints = plants(planGroundCover(site({ pose: p => ({ x: 0, y: 2, z: p, heading: 0, width: 6 }), groundAt: () => 2.1 }))).filter(inJoint);
  const gutter = joints.filter(plant => Math.abs(plant.x) < 6.5), foot = joints.filter(plant => Math.abs(plant.x) > 6.5);
  assert.ok(gutter.length > 1000 && foot.length > 1000, `${gutter.length} in the gutter, ${foot.length} at the walkway's foot`);
  // In the gutter on the road (its height), at the walkway's foot on the ground beyond.
  assert.ok(gutter.every(plant => Math.abs(plant.y - 2) < .05) && foot.every(plant => Math.abs(plant.y - 2.1) < .05));
  assert.ok(joints.every(plant => plant.height < .4 && (plant.template === 0 || plant.template === 3)), 'hand-high weeds and grass');
  // Where something grows beside the road more than in town (the right side past 1 km is pavement).
  const town = joints.filter(plant => plant.x > 0 && plant.p >= 1000).length, open = joints.filter(plant => plant.x > 0 && plant.p < 1000).length;
  assert.ok(town > 50 && open > 2 * town, `${open} beside the open grass, ${town} in town`);
  // None where a lot stands.
  assert.equal(plants(planGroundCover(site({ clear: () => false }))).length, 0);
});

test('ground cover: full-size cards clear both the gutter and a nearby return leg without thinning the gutter', () => {
  // A 12 m road and a parallel 6 m road. The far edge of the walkway is just 21 cm from the return leg.
  const clear = (x: number, _z: number, radius: number) => Math.abs(x) > 6 + radius && Math.abs(x - 10.91) > 3 + radius;
  const short = site({ length: 30, to: 30 });
  const gutter = (plan: Float32Array) => plants(plan).filter(plant => Math.abs(plant.x) < 6.5).map(({ x, z, template }) => [x, z, template]);
  const expected = gutter(planGroundCover({ ...short, season: 'summer' }));
  assert.ok(expected.length > 30);
  for (const season of ['summer', 'autumn'] as const) {
    const checked = { ...short, season, clear };
    assert.deepEqual(gutter(planGroundCover(checked)), expected);
    const cover = new GroundCover();
    cover.setCourse(checked);
    cover.place(15, new THREE.Vector3(0, 2, 15)); // Every tuft is within FADE_FROM.
    const matrix = new THREE.Matrix4(), corner = new THREE.Vector3();
    let drawn = 0;
    for (const mesh of cover.group.children) {
      if (!(mesh instanceof THREE.InstancedMesh)) continue;
      const position = mesh.geometry.getAttribute('position');
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, matrix);
        for (let j = 0; j < position.count; j++) {
          corner.fromBufferAttribute(position, j).applyMatrix4(matrix);
          assert.ok(clear(corner.x, corner.z, 0), `${season} card on asphalt at ${corner.x}, ${corner.z}`);
        }
        drawn++;
      }
    }
    assert.ok(drawn > 300);
  }
});

test('ground cover: each tuft laid as three\'s compose and setColorAt lay it (sixth pass: written straight into the buffers)', () => {
  // A road shorter than the window: every plant nearer than the fade's end is laid, in the plan's order.
  const short = site({ length: 150, to: 150 }), plan = planGroundCover(short), cover = new GroundCover();
  cover.setCourse(short);
  const camera = new THREE.Vector3(1.5, 2, 30);
  cover.place(30, camera);
  const meshes = cover.group.children.filter(child => (child as THREE.InstancedMesh).isInstancedMesh) as THREE.InstancedMesh[];
  const slots = meshes.map(() => 0), matrix = new THREE.Matrix4(), turn = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  const want = new Float32Array(16), colour = new THREE.Color(), wantColour = new Float32Array(3);
  const plain = (list: ArrayLike<number>) => Array.from(list, v => v + 0);
  let laid = 0;
  for (let i = 0; i < plan.length / GROUND_STRIDE; i++) {
    const o = i * GROUND_STRIDE, keep = groundFade(Math.sqrt((plan[o]! - camera.x) ** 2 + (plan[o + 1]! - camera.y) ** 2 + (plan[o + 2]! - camera.z) ** 2));
    if (keep <= 0) continue;
    const t = plan[o + 5]!, slot = slots[t]!++, h = plan[o + 4]! * keep;
    new Float32Array(matrix.compose(new THREE.Vector3(plan[o]!, plan[o + 1]!, plan[o + 2]!), turn.setFromAxisAngle(up, plan[o + 3]!), new THREE.Vector3(h, h, h)).elements).forEach((v, k) => { want[k] = v; });
    assert.deepEqual(plain(meshes[t]!.instanceMatrix.array.subarray(slot * 16, slot * 16 + 16)), plain(want), `plant ${i}`);
    colour.setRGB(plan[o + 6]!, plan[o + 7]!, plan[o + 8]!).toArray(wantColour);
    assert.deepEqual(plain(meshes[t]!.instanceColor!.array.subarray(slot * 3, slot * 3 + 3)), plain(wantColour));
    laid++;
  }
  assert.ok(laid > 300, `${laid} plants`);
  meshes.forEach((mesh, t) => assert.equal(mesh.count, slots[t]));
});
