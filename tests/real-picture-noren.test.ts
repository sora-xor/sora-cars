import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { courseDrawing } from '../src/game/drive/course';
import { localArcadeCourse } from '../src/game/drive/setup';
import { getPicture, setPicture } from '../src/game/three/graphics';
import { awningPrint, NOREN_ATLAS, NOREN_COUNT, norenIndex, norenPrint, norenWidth } from '../src/game/three/period-city/awnings';
import { buildLot } from '../src/game/three/period-city/buildings';
import { CityMeshBuilder, REAL_CLOTH_PATTERN } from '../src/game/three/period-city/geometry';
import { arcadePeriodScenery, createPeriodCityLayout } from '../src/game/three/period-city/layout';
import { stationKiosk } from '../src/game/three/period-city/mountain-shops';
import { nikkoStationSquare } from '../src/game/three/period-city/nikko-stations';
import { hangNoren } from '../src/game/three/period-city/noren';
import { INN_ART } from '../src/game/three/period-city/painted-shops';
import { yumotoStation } from '../src/game/three/period-city/yumoto-station';

test('the dyed cloth lighting starts at the first noren even in a row shared with an awning', () => {
  const { first, columns, rows } = NOREN_ATLAS;
  for (let i = 0; i < first + NOREN_COUNT; i++) {
    const [u, v, r, h] = i < first ? awningPrint(i) : norenPrint(i - first);
    for (const x of [u, r]) for (const y of [v, h]) {
      const cell = Math.floor((1 - Math.fround(y)) * rows) * columns + Math.floor(Math.fround(x) * columns);
      assert.equal(cell, i);
    }
  }
});

function verifyNormals(geometry: THREE.BufferGeometry) {
  const p = geometry.getAttribute('position'), n = geometry.getAttribute('normal');
  const points = new Map<string, THREE.Vector3>();
  for (let i = 0; i < p.count; i++) {
    const id = new THREE.Vector3().fromBufferAttribute(p, i).toArray().join();
    const v = new THREE.Vector3().fromBufferAttribute(n, i);
    assert.ok(Math.abs(v.length() - 1) < 1e-5);
    assert.ok(!points.has(id) || points.get(id)!.distanceTo(v) < 1e-5, 'shared normal across the folds');
    points.set(id, v);
  }
  const index = geometry.getIndex()!;
  for (let i = 0; i < index.count; i += 3) {
    const id = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
    const [a, b, c] = id.map(j => new THREE.Vector3().fromBufferAttribute(p, j));
    const face = THREE.Triangle.getNormal(a, b, c, new THREE.Vector3());
    for (const j of id) assert.ok(face.dot(new THREE.Vector3().fromBufferAttribute(n, j)) > .62, 'visible side follows the folded cloth');
  }
}

test('each shop word runs left to right across its own draped panels, including 酒 across two', t => {
  for (let design = 0; design < NOREN_COUNT; design++) {
    const b = new CityMeshBuilder(0, 0), width = norenWidth(design);
    const [u, v, r, h] = norenPrint(design);
    b.tint('#234168');
    const colour = b.colour.clone(), print = b.print, pattern = b.pattern;
    hangNoren(b, 0, width, 1.72, 2.44, -.02, design, design);
    const parts = b.finish();
    t.after(() => parts.forEach(g => g.dispose()));
    assert.deepEqual([...parts.keys()], ['awning']);
    assert.equal(b.print, print);
    assert.equal(b.pattern, pattern);
    assert.deepEqual(b.colour, colour);
    const cloth = parts.get('awning')!;
    verifyNormals(cloth);
    assert.ok(b.triangles <= 42 * Math.round(width / .55));
    const p = cloth.getAttribute('position'), uv = cloth.getAttribute('uv');
    let min = Infinity, max = -Infinity;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      assert.ok(x >= -width / 2 && x <= width / 2);
      assert.ok(y > 1.715 && y < 2.47);
      min = Math.min(min, z); max = Math.max(max, z);
      assert.ok(uv.getX(i) >= u - 1e-6 && uv.getX(i) <= r + 1e-6);
      assert.ok(uv.getY(i) >= v - 1e-6 && uv.getY(i) <= h + 1e-6);
      if (y < 2.34) {
        assert.ok(Math.abs(x + width * ((uv.getX(i) - u) / (r - u) - .5)) < .05);
        assert.ok(Math.abs(y - 1.72 - .672 * (uv.getY(i) - v) / (h - v)) < .02);
      }
    }
    assert.ok(max - min > .068 && max - min < .14);
  }
});

test('the station soba concession uses two panels and the original そば mask under its rod', t => {
  const b = new CityMeshBuilder(0, 0);
  stationKiosk(b, 6, 0, 5.5, -1.4, 'soba', true);
  const parts = b.finish();
  t.after(() => parts.forEach(g => g.dispose()));
  const cloth = parts.get('awning')!;
  const [u, v, r, h] = norenPrint(norenIndex('そば'));
  const p = cloth.getAttribute('position'), uv = cloth.getAttribute('uv');
  verifyNormals(cloth);
  const bottom: number[] = [];
  for (let i = 0; i < p.count; i++) {
    if (p.getY(i) < 2.48) bottom.push(p.getX(i));
    assert.ok(uv.getX(i) >= u - 1e-6 && uv.getX(i) <= r + 1e-6);
    assert.ok(uv.getY(i) >= v - 1e-6 && uv.getY(i) <= h + 1e-6);
    assert.ok(p.getZ(i) > -1.16 && p.getZ(i) < -.99);
  }
  assert.ok(bottom.length > 12 && bottom.every(x => Math.abs(x) > .03), 'a real slit at the hem');
});

test('only Real ryokan replace the flat curtain with folds, leaving an open slit under the crest', t => {
  const picture = getPicture();
  t.after(() => setPicture(picture));
  for (const mode of ['pixel', 'clean', 'real'] as const) {
    setPicture(mode);
    const b = new CityMeshBuilder(0, 0);
    buildLot(b, {
      id: 'inn', seed: 127, typology: 'ryokan', district: 'onsen', row: 1, side: 1, p: 10,
      x: 0, z: 0, yaw: 0, base: 0, rise: 0, clearance: 4, width: 15, depth: 10, storeys: 3,
      footprint: { x: 0, z: 5, yaw: 0, halfX: 7.5, halfZ: 5 },
    }, []);
    const parts = b.finish();
    t.after(() => parts.forEach(g => g.dispose()));
    const wall = parts.get('wall')!, pattern = wall.getAttribute('cityPattern'), p = wall.getAttribute('position');
    const ties: number[] = [];
    for (let i = 0; i < pattern.count; i++) if (pattern.getX(i) === REAL_CLOTH_PATTERN) ties.push(p.getY(i));
    if (mode !== 'real') {
      assert.equal(ties.length, 0);
      continue;
    }
    assert.equal(ties.length, 48);
    assert.ok(Math.abs(Math.max(...ties) - Math.min(...ties) - .118) < 1e-5, 'only the ties, no wall covering the splits');
    const crest = parts.get('painted')!, uv = crest.getAttribute('uv'), v = crest.getAttribute('position');
    const { keys, columns } = INN_ART;
    const rows = Math.ceil(keys.length / columns);
    const panels: number[] = [];
    for (let i = 0; i < uv.count; i++) {
      const tile = Math.floor(uv.getX(i) * columns) + Math.floor((1 - uv.getY(i)) * rows) * columns;
      if (keys[tile] === 'noren') {
        panels.push(v.getZ(i));
        assert.ok(Math.abs(v.getX(i)) < 7.5 && v.getZ(i) < -.02 && v.getZ(i) > -.2);
      }
    }
    assert.ok(panels.length > 64 && panels.length <= 288);
    assert.ok(Math.max(...panels) - Math.min(...panels) > .075);
  }
});

test('muted shops emit no ties or stale normals and preserve the previous drawing state', () => {
  const b = new CityMeshBuilder(0, 0);
  b.mute = true;
  hangNoren(b, 0, 2.6, 2, 2.7, -.068, 127, 'inn');
  assert.equal(b.triangles, 0);
  assert.equal(b.finish().size, 0);
});

test('the rotated Yumoto and Tōbu station halls leave a clear sightline to their concession curtains', t => {
  const picture = getPicture();
  t.after(() => setPicture(picture));
  const material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  t.after(() => material.dispose());
  for (const stage of [0, 2] as const) {
    const drive = localArcadeCourse(stage);
    const course = { poses: courseDrawing(drive), length: drive.finish, circuit: false };
    const plan = arcadePeriodScenery(stage, drive.roadRevision, drive.periodWidths);
    const city = createPeriodCityLayout(course, { ...plan, real: true, groundHeightAt: () => 0 });
    const site = city.landmarks.find(l => l.kind === (stage ? 'tobu-nikko-station' : 'yumoto-station'))!;
    for (const mode of ['pixel', 'clean', 'real'] as const) {
      setPicture(mode);
      const b = new CityMeshBuilder(0, 0);
      if (stage) nikkoStationSquare(b, course, site);
      else yumotoStation(b, course, site);
      const parts = b.finish();
      t.after(() => parts.forEach(g => g.dispose()));
      if (mode !== 'real') {
        assert.equal(parts.has('awning'), false);
        continue;
      }
      const cloth = parts.get('awning')!;
      const p = cloth.getAttribute('position'), uv = cloth.getAttribute('uv');
      assert.equal(p.count, 4 * 42);
      const [u, v, r, h] = norenPrint(norenIndex(stage ? 'そば' : '甘味'));
      // Stand 3.32 m in front of each curtain, clear of the arcade posts.
      const eye = stage ? new THREE.Vector3(-58.985, 12.955, 263.503) : new THREE.Vector3(-9.169, 2.11, 41.319);
      const meshes = [...parts.values()].map(g => new THREE.Mesh(g, material));
      const ray = new THREE.Raycaster(), vertex = new THREE.Vector3();
      for (let i = 0; i < p.count; i += 4) {
        const centre = new THREE.Vector3();
        for (let k = i; k < i + 4; k++) {
          centre.addScaledVector(vertex.fromBufferAttribute(p, k), .25);
          assert.ok(uv.getX(k) >= u - 1e-6 && uv.getX(k) <= r + 1e-6);
          assert.ok(uv.getY(k) >= v - 1e-6 && uv.getY(k) <= h + 1e-6);
        }
        ray.set(eye, centre.sub(eye).normalize());
        assert.ok(ray.intersectObjects(meshes)[0]?.object === meshes.find(m => m.geometry === cloth));
      }
    }
  }
});
