import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import * as pondModule from '../src/game/three/real/nature-pond';
import { PAD_CAP, planPondEdges, PondEdges, pondShore, POND_STRIDE, REED_CAP, waterTriangles } from '../src/game/three/real/nature-pond';
import { getPicture, setPicture } from '../src/game/three/graphics';
import { decorateRealWater, setRealHarborWater, updateRealWater, waterOptions } from '../src/game/three/real/nature-water';
import { openingBasin, PIER_LIGHTS } from '../src/game/three/real/port-basin';
import { basinShore } from '../src/game/three/real/port-cranes';

test('only the Real harbour reflects the distant port and the next canal keeps its own water', () => {
  const before = getPicture();
  const material = new THREE.MeshStandardMaterial();
  try {
    setPicture('pixel');
    assert.equal(decorateRealWater(material), false);
    setPicture('clean');
    assert.equal(decorateRealWater(material), false);
    setPicture('real');
    assert.equal(decorateRealWater(material), true);
    const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader,
      fragmentShader: THREE.ShaderLib.standard.fragmentShader } as THREE.WebGLProgramParametersWithUniforms;
    material.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
    const lines = [new THREE.Vector4(100, -84, 0, 391), new THREE.Vector4(-220, 91, -272, 0)];
    setRealHarborWater(12, -4, 5500, lines);
    assert.deepEqual(shader.uniforms.natureHarbor!.value.toArray(), [12, -4, 5500]);
    const quays = shader.uniforms.natureQuays!.value as THREE.Vector4[];
    assert.deepEqual(quays, lines);
    // A different road can supply new berths, or just the distant ring.
    // Neither can inherit a nearer reflection from the previous course.
    setRealHarborWater(12, -4, 5500, [lines[1]!]);
    assert.deepEqual(quays[0], lines[1]);
    assert.equal(quays[1]!.lengthSq(), 0);
    setRealHarborWater(12, -4, 5500);
    assert.ok(quays.every(line => line.lengthSq() === 0));
    // The reflected promenades must move with the ships. Check their actual
    // bows and sterns in plan view, including the sign of the yaw.
    const vertices: number[] = [];
    openingBasin({ vertices, colors: [], indices: [], face: [] });
    assert.deepEqual(shader.uniforms.natureBasinShore!.value, basinShore);
    // Project the centres of the actual fender lights into the same local
    // frame the water intersects. A yaw or handedness error shifts the row.
    const pier = shader.uniforms.natureEastPier!.value as THREE.Vector4;
    const { fender } = PIER_LIGHTS;
    const lights: number[] = [];
    for (let i = 0; i < vertices.length; i += 12) {
      const x = .5 * (vertices[i]! + vertices[i + 3]!) - pier.x;
      const z = .5 * (vertices[i + 2]! + vertices[i + 5]!) - pier.y;
      const norm = pier.z ** 2 + pier.w ** 2;
      if (Math.abs((z*pier.z - x*pier.w) / norm - fender.z) > 1e-5) continue;
      const slot = ((x*pier.z + z*pier.w)/norm - fender.centre) / fender.pitch;
      assert.ok(Math.abs(slot - Math.round(slot)) < 1e-5);
      lights.push(Math.round(slot) || 0);
    }
    assert.deepEqual(lights, [-2,-1,0,1,2,3,4,5,6,7,8]);
    const liners = shader.uniforms.natureLiners!.value as THREE.Vector4[];
    assert.equal(liners.length, 2);
    for (const boat of liners) for (const end of [-52, 52]) {
      const x = boat.x + end * boat.z, z = boat.y + end * boat.w;
      assert.ok(vertices.some((v, i) => i % 3 === 0 && Math.hypot(v - x, vertices[i + 2]! - z) < 1e-5));
    }
    setRealHarborWater(0, 0, 0);
    assert.equal(shader.uniforms.natureHarbor!.value.z, 0);
  } finally {
    material.dispose();
    setRealHarborWater(0, 0, 0);
    setPicture(before);
  }
});

/** A pond 40 x 20 m at y 1, as two strips of water (two cells' meshes) meeting along x = 20. */
function pond(): Float32Array {
  const quad = (x0: number, x1: number) => [x0, 1, 0, x1, 1, 0, x1, 1, 20, x0, 1, 0, x1, 1, 20, x0, 1, 20];
  return new Float32Array([...quad(0, 20), ...quad(20, 40)]);
}
const items = (list: Float32Array) => Array.from({ length: list.length / POND_STRIDE }, (_, i) => ({ x: list[i * POND_STRIDE]!, y: list[i * POND_STRIDE + 1]!, z: list[i * POND_STRIDE + 2]!, size: list[i * POND_STRIDE + 4]! }));
const shore = (p: { x: number; z: number }) => Math.min(p.x, 40 - p.x, p.z, 20 - p.z);

test('pond edges: reeds stand in the shallows and lily pads float near the shore, none mid-water or along a seam between cells (round 27)', () => {
  const { pads, reeds } = planPondEdges(pond(), true);
  const p = items(pads), r = items(reeds);
  assert.ok(p.length > 20 && r.length > 20, `${p.length} pads, ${r.length} reeds`);
  // In the water, at its level (the pads just on it), near the shore.
  for (const pad of p) { assert.ok(shore(pad) > 0 && shore(pad) < 4.6, `pad ${shore(pad).toFixed(2)} m out`); assert.ok(Math.abs(pad.y - 1.015) < 1e-4); assert.ok(pad.size >= .2 && pad.size <= .42); }
  for (const reed of r) { assert.ok(shore(reed) > -.5 && shore(reed) < 1.2, `reed ${shore(reed).toFixed(2)} m out`); assert.ok(reed.size >= 1.1 && reed.size <= 1.9); }
  // The seam at x = 20 is no shore: nothing grows along it away from the real edges.
  const seam = [...p, ...r].filter(item => Math.abs(item.x - 20) < 1 && item.z > 5 && item.z < 15);
  assert.equal(seam.length, 0, 'nothing on the seam');
  // In clumps along part of the shore, not a hedge round all of it.
  const bins = new Set(r.map(reed => Math.round((reed.x + reed.z) / 3)));
  assert.ok(bins.size < 20, 'reeds in clumps');
  // Deterministic.
  assert.deepEqual(planPondEdges(pond(), true).pads, pads);
});

test('pond edges: the water is found under the city by its material, in world space', () => {
  const water = new THREE.MeshStandardMaterial(), other = new THREE.MeshStandardMaterial();
  const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 1, 0, 1], 3));
  const root = new THREE.Group(), cell = new THREE.Group();
  cell.position.set(100, 2, 0);
  cell.add(new THREE.Mesh(geometry, water), new THREE.Mesh(geometry, other));
  root.add(cell);
  assert.deepEqual(Array.from(waterTriangles(root, water)), [100, 2, 0, 101, 2, 0, 101, 2, 1]);
});

test('pond edges: reed clumps stay in water and follow the grade across and along a sloping bank', () => {
  const water = pond(), level = (x: number, z: number) => 1 + .023 * x - .015 * z;
  for (let i = 0; i < water.length; i += 3) water[i + 1] = level(water[i]!, water[i + 2]!);
  const { pads, reeds } = planPondEdges(water, true);
  assert.ok(pads.length && reeds.length);
  for (const pad of items(pads)) {
    assert.ok(shore(pad) >= pad.size - 1e-5);
    assert.ok(Math.abs(pad.y - level(pad.x, pad.z) - .015) < 1e-5);
  }
  for (const reed of items(reeds)) {
    assert.ok(shore(reed) >= 0);
    assert.ok(Math.abs(reed.y - level(reed.x, reed.z)) < 1e-5);
  }
});

test('pond edges are culled by their own bounds: a pond streamed in far from the camera draws nothing (round 27)', () => {
  // A pond 1 km east; the camera at the origin looking north (-z), then east at it.
  const far = pond().map((v, i) => i % 3 === 0 ? v + 1000 : v);
  const edges = new PondEdges();
  edges.build(planPondEdges(far, true));
  const meshes = edges.group.children as THREE.InstancedMesh[];
  assert.equal(meshes.length, 2);
  const camera = new THREE.PerspectiveCamera(60, 16 / 9, .1, 3000), frustum = new THREE.Frustum();
  const sees = (mesh: THREE.InstancedMesh) => {
    camera.updateMatrixWorld(); frustum.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    return frustum.intersectsObject(mesh);
  };
  for (const mesh of meshes) {
    assert.ok(mesh.count > 0 && mesh.frustumCulled, `${mesh.name}: ${mesh.count}, culled ${mesh.frustumCulled}`);
    camera.lookAt(0, 0, -1); assert.equal(sees(mesh), false, `${mesh.name} out of view`);
    camera.lookAt(1, 0, 0); assert.equal(sees(mesh), true, `${mesh.name} in view`);
  }
  // Planted anew with nothing: nothing in view either.
  edges.build({ pads: new Float32Array(0), reeds: new Float32Array(0) });
  for (const mesh of meshes) { camera.lookAt(1, 0, 0); assert.equal(sees(mesh), false); }
});

/** Water triangles of an axis-aligned strip from (x0, z0) to (x1, z1) at y 0, cut into cells every `cell` metres along z. */
function strip(x0: number, x1: number, z0: number, z1: number, cell = 40): Float32Array {
  const out: number[] = [];
  for (let z = z0; z < z1; z += cell) {
    const a = z, b = Math.min(z1, z + cell);
    out.push(x0, 0, a, x1, 0, a, x1, 0, b, x0, 0, a, x1, 0, b, x0, 0, b);
  }
  return new Float32Array(out);
}
/** A straight road north along +z (heading 0: across is +x), a pose every 2 m. */
const road = Array.from({ length: 1001 }, (_, i) => ({ p: i * 2, x: 0, z: i * 2, heading: 0 }));

test('pond edges: only the moats\', ponds\' and canals\' shores are planted, not the harbour, a river or a cell\'s seam (review, round 27)', () => {
  const count = (plan: { pads: Float32Array; reeds: Float32Array }) => (plan.pads.length + plan.reeds.length) / POND_STRIDE;
  // Water 8-30 m right of the road from 0 to 400 m, in cells of 40 m (only the first 200 m streamed in).
  const water = strip(8, 30, 0, 200);
  const as = (district: string) => pondShore(road, (p, side) => side > 0 && p < 400 ? district : 'town');
  // A harbour's quay, the sea wall's park, a river: none.
  for (const district of ['quay', 'park', 'town']) assert.equal(count(planPondEdges(water, true, as(district))), 0, district);
  // A moat: its shores along the road are planted, never the seam at 200 m where the moat goes on into a cell not yet in.
  const moat = planPondEdges(water, true, as('moat'));
  const items2 = [...items(moat.pads), ...items(moat.reeds)];
  assert.ok(items2.length > 40, `${items2.length} on the moat`);
  assert.equal(items2.filter(item => item.z > 196 && item.x > 12.5 && item.x < 25.5).length, 0, 'nothing across the seam');
  // Where the moat really ends (the district changes), its end is a shore.
  const ends = planPondEdges(strip(8, 30, 0, 200), true, pondShore(road, (p, side) => side > 0 && p < 200 ? 'moat' : 'town'));
  assert.ok([...items(ends.pads), ...items(ends.reeds)].some(item => item.z > 196 && item.x > 12.5 && item.x < 25.5), 'the moat\'s end planted');
  // Water 300 m out with no road near: none (the harbour's strip running out to sea).
  assert.equal(count(planPondEdges(strip(200, 300, 0, 400), true, as('moat'))), 0);
  // A canal crossing the road along x: its long sides planted, never across it (its pieces' seams).
  const canal = { points: [[-60, 100], [60, 100]] as [number, number][], width: 16 };
  const canalWater: number[] = [];
  for (let x = -60; x < 60; x += 10) canalWater.push(x, 0, 92, x + 10, 0, 92, x + 10, 0, 108, x, 0, 92, x + 10, 0, 108, x, 0, 108);
  const canalPlan = planPondEdges(new Float32Array(canalWater), true, pondShore(road, () => 'town', [canal]));
  const canalItems = [...items(canalPlan.pads), ...items(canalPlan.reeds)];
  assert.ok(canalItems.length > 20, `${canalItems.length} on the canal`);
  assert.ok(canalItems.every(item => item.z < 96 || item.z > 104 || Math.abs(item.x) > 58), 'only along its banks');
});

test('pond edges: never more pads or reeds than their buffers hold, in the plan or the draw (review, round 27)', () => {
  // Shore enough for many more than the caps: a strip 1 m wide and 12 km long.
  const plan = planPondEdges(strip(0, 4, 0, 12000, 12000), true);
  assert.ok(plan.pads.length / POND_STRIDE <= PAD_CAP && plan.reeds.length / POND_STRIDE <= REED_CAP,
    `${plan.pads.length / POND_STRIDE} pads, ${plan.reeds.length / POND_STRIDE} reeds`);
  // A plan longer than the buffers draws what they hold.
  const over = new Float32Array((PAD_CAP + 7) * POND_STRIDE).fill(1);
  const edges = new PondEdges();
  edges.build({ pads: over, reeds: new Float32Array((REED_CAP + 3) * POND_STRIDE).fill(1) });
  for (const mesh of edges.group.children as THREE.InstancedMesh[]) assert.ok(mesh.count <= mesh.instanceMatrix.count, `${mesh.name}: ${mesh.count} of ${mesh.instanceMatrix.count}`);
});

test('pond edges belong to their world: planted, followed and released per instance, none left module-wide (review, round 27)', () => {
  assert.equal((pondModule as Record<string, unknown>).plantRealPondEdges, undefined, 'no module-wide planting');
  const water = new THREE.MeshStandardMaterial(), city = new THREE.Group(), scene = new THREE.Scene(), other = new THREE.Scene();
  city.add(new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pond(), 3)), water));
  try {
    setPicture('real');
    const a = new PondEdges(), b = new PondEdges();
    a.plant(scene, city, water, true);
    b.plant(other, new THREE.Group(), undefined, true);
    assert.equal(a.group.parent, scene); assert.equal(b.group.parent, other);
    const drawn = (edges: PondEdges) => (edges.group.children as THREE.InstancedMesh[]).reduce((sum, mesh) => sum + mesh.count, 0);
    assert.ok(drawn(a) > 0, 'the first world plants its pond');
    assert.equal(drawn(b), 0, 'the second world, without water, plants none');
  } finally { setPicture('pixel'); }
});

test('water: still autumn air, so a pond mirrors its banks rather than a grey sheet (round 27)', () => {
  updateRealWater();
  assert.ok(waterOptions.waterWind! < .6, 'a calm surface by default');
});

test('pond edges: only shown water is planted, so a rebuilt world that keeps hidden cells plants what a fresh one does (sixth pass)', () => {
  const water = new THREE.MeshStandardMaterial();
  const cellOf = (x: number) => {
    const cell = new THREE.Group();
    cell.add(new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pond().map((v, i) => i % 3 === 0 ? v + x : v), 3)), water));
    return cell;
  };
  // A fresh world's city holds the cell in view; a rebuilt one also keeps a cell streamed earlier, hidden.
  const fresh = new THREE.Group(), rebuilt = new THREE.Group(), kept = cellOf(400);
  fresh.add(cellOf(0)); rebuilt.add(cellOf(0), kept);
  kept.visible = false;
  assert.deepEqual(Array.from(waterTriangles(rebuilt, water)), Array.from(waterTriangles(fresh, water)), 'a hidden cell\'s water is not found');
  const drawn = (edges: PondEdges) => (edges.group.children as THREE.InstancedMesh[]).reduce((sum, mesh) => sum + mesh.count, 0);
  try {
    setPicture('real');
    const a = new PondEdges(), b = new PondEdges();
    a.plant(new THREE.Scene(), fresh, water, true);
    b.plant(new THREE.Scene(), rebuilt, water, true);
    assert.ok(drawn(a) > 0);
    assert.equal(drawn(b), drawn(a), 'the rebuilt world plants what the fresh one does');
    // The kept cell shown again: its edges are planted at the next look (every 15th frame).
    kept.visible = true;
    for (let i = 0; i < 15; i++) b.update();
    assert.ok(drawn(b) > drawn(a), 'shown again, planted');
  } finally { setPicture('pixel'); }
});
