import assert from 'node:assert/strict';
import test from 'node:test';
import { Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { periodStreetTrack } from '../src/game/street/period-road';
import { getPicture, setPicture } from '../src/game/three/graphics';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { irohaSpray } from '../src/game/three/period-city/iroha-falls';
import { FLORA_KIND, FLORA_STRIDE } from '../src/game/three/period-city/flora';
import { AKECHI_TUNNEL, CASCADE, INCLINE, UMAGAESHI } from '../src/game/three/period-city/iroha-sites';
import { akechidairaApron, createPeriodCityLayout, periodCityPlantingClear, poseAt } from '../src/game/three/period-city/layout';
import { buildOpenGround } from '../src/game/three/period-city/open-ground';
import { roadPlantingClear } from '../src/game/three/period-city/planting';
import { buildStreet } from '../src/game/three/period-city/street';
import { streetScene } from '../src/game/three/period-city/street-scenes';
import { publishedStreetBundle } from './helpers/published-street';

const track = publishedStreetBundle('irohazaka-1986').track;
const sites = [UMAGAESHI, INCLINE, CASCADE, AKECHI_TUNNEL];

function route(archive: boolean, summer: boolean, real: boolean) {
  const road = archive ? track : periodStreetTrack(track), scene = streetScene(track.id, summer, real)!;
  const poses = road.samples.map(s => ({ p: s.progressMm / 1000, x: -s.eastMm / 1000, z: s.northMm / 1000,
    y: s.elevationMm / 1000, width: s.halfWidthMm / 1000, heading: -s.headingMicroturn * Math.PI * 2 / 1e6 }));
  const course = { poses, circuit: false, length: poses.at(-1)!.p, storySummer: summer };
  return createPeriodCityLayout(course, { real, street: scene.street, crossings: scene.crossings, landmarks: scene.landmarks,
    groundHeightAt: () => null, districtAt: () => 'forest' });
}

test('the climb owns each roadside scene once and keeps the lower and upper switchbacks clear', () => {
  const previous = getPicture();
  try {
    setPicture('real');
    for (const archive of [true, false]) {
      const layout = route(archive, false, true), course = layout.course;
      for (const p of [...sites, layout.street.kurokamidaira!.apex]) {
        const at = poseAt(course, p), b = new CityMeshBuilder(at.x, at.z);
        buildOpenGround(b, layout, p - 1, p);
        assert.equal(b.triangles, 0);
        buildOpenGround(b, layout, p, p + 1);
        assert.ok(b.triangles > 500 && b.triangles < 15000, String(p) + ' has ' + b.triangles + ' triangles');
        for (const [key, geometry] of b.finish()) {
          const v = geometry.getAttribute('position');
          for (let i = 0; i < v.count; i++) {
            const x = v.getX(i) + at.x, y = v.getY(i), z = v.getZ(i) + at.z;
            assert.ok(Number.isFinite(x + y + z));
            assert.ok(roadPlantingClear(course, x, z, 1.4), p + ' ' + key + ' encroaches at ' + [x, y, z]);
          }
          geometry.dispose();
        }
      }
    }
  } finally { setPicture(previous); }
});

test('the old branch has an open, lit tunnel mouth in both seasons', () => {
  const previous = getPicture(), material = new MeshBasicMaterial();
  try {
    setPicture('real');
    for (const summer of [true, false]) {
      const layout = route(false, summer, true), at = poseAt(layout.course, AKECHI_TUNNEL);
      const b = new CityMeshBuilder(at.x, at.z);
      buildOpenGround(b, layout, at.p, at.p + 1);
      const mesh = b.finish(), yaw = at.heading + Math.PI / 2, axis = yaw - .57;
      const direction = new Vector3(Math.sin(axis), 0, Math.cos(axis));
      const mouth = new Vector3(30 * Math.sin(yaw), at.y + 3.8, 30 * Math.cos(yaw));
      assert.equal(periodCityPlantingClear(layout, at.x + mouth.x, at.z + mouth.z, .5), false);
      assert.ok(mesh.has('lamp') && b.beacons.length);
      const walls = [...mesh.values()].map(g => new Mesh(g, material));
      for (const d of [-1.65, 1.65]) {
        const start = mouth.clone().addScaledVector(direction, -4).add(new Vector3(direction.z * d, 0, -direction.x * d));
        const hit = new Raycaster(start, direction).intersectObjects(walls)[0];
        assert.ok(hit && hit.distance > 17, 'both lanes should see into the bore');
      }
      for (const g of mesh.values()) g.dispose();
    }
  } finally { setPicture(previous); material.dispose(); }
});

test('the extra roadside scenes stay out of clean and pixel pictures', () => {
  const prev = getPicture();
  try {
    const layout = route(false, false, false);
    for (const mode of ['pixel', 'clean'] as const) {
      setPicture(mode);
      const b = new CityMeshBuilder(0, 0);
      for (const p of sites) buildOpenGround(b, layout, p, p + 1);
      assert.equal(b.triangles, 0);
      assert.equal(b.flora.length, 0);
    }
  } finally { setPicture(prev); }
});

test('the six streams reach their ledges and their spray stays inside its culling sphere', t => {
  const course = route(false, false, true).course;
  const points = irohaSpray(course, poseAt(course, CASCADE), { value: 0 }, { value: 0 });
  const g = points.geometry, starts = g.getAttribute('position'), motion = g.getAttribute('motion');
  t.after(() => g.dispose());
  const drops = new Map([[11.93, 6.82], [11.89, 6.82], [6.83, 3.64], [6.82, 2.8], [3.64, .75], [2.8, .75]]);
  const streams = new Set<number>();
  for (let i = 0; i < starts.count; i++) {
    const y = starts.getY(i), v = motion.getY(i), time = motion.getW(i), key = Number(y.toFixed(2));
    const end = v > 0 ? y : drops.get(key);
    assert.ok(end !== undefined && time > 0);
    if (v < 0) streams.add(key);
    assert.ok(Math.abs(y + time * (v - 4.905 * time) - end) < .001);
    for (const f of [0, .5, 1]) {
      const s = f * time;
      const p = new Vector3(starts.getX(i) + motion.getX(i) * f, y + s * (v - 4.905 * s), starts.getZ(i) + motion.getZ(i) * f);
      assert.ok(g.boundingSphere!.containsPoint(p));
    }
  }
  assert.equal(streams.size, drops.size);
});

test('the upper lookout keeps its own valley trees when the lower leg leaves the streaming window', () => {
  const previous = getPicture();
  try {
    setPicture('real');
    const base = route(false, false, true), at = poseAt(base.course, base.street.kurokamidaira!.apex);
    const layout = { ...base, vegetationGroundHeightAt: () => at.y - 19 };
    const builder = new CityMeshBuilder(at.x, at.z);
    buildOpenGround(builder, layout, at.p, at.p + 1);
    let crowns = 0;
    for (let i = 0; i < builder.flora.length; i += FLORA_STRIDE) {
      if (builder.flora[i + 2]! > at.y - 15) continue;
      assert.ok(builder.flora[i] === FLORA_KIND.cedar || builder.flora[i] === FLORA_KIND.maple);
      assert.ok(roadPlantingClear(layout.course, at.x + builder.flora[i + 1]!, at.z + builder.flora[i + 3]!, 3));
      crowns++;
    }
    assert.ok(crowns >= 10);
  } finally { setPicture(previous); }
});

test('all twenty kana boards have clear faces from the approaching lane', () => {
  const previous = getPicture(), material = new MeshBasicMaterial();
  try {
    setPicture('real');
    const layout = route(false, false, true);
    assert.equal(layout.street.markers!.length, 20);
    for (const { p, side, text } of layout.street.markers!) {
      const at = poseAt(layout.course, p), b = new CityMeshBuilder(at.x, at.z);
      buildStreet(b, layout, p, p + .1);
      const parts = b.finish(), mesh = [parts.get('sign')!, parts.get('metal')!].map(g => new Mesh(g, material));
      const c = Math.cos(at.heading), s = Math.sin(at.heading);
      const eye = new Vector3(-12 * s, at.y + 1.45, -12 * c);
      for (const h of [1.57, 1.82, 2.21]) for (const u of [-.38, 0, .38]) {
        const x = side * (at.width + .9) + u;
        const to = new Vector3(x * c, at.y + h, -x * s);
        const first = new Raycaster(eye, to.sub(eye).normalize()).intersectObjects(mesh)[0];
        assert.ok(first?.object === mesh[0], text + ' plate obstructed');
      }
      for (const g of parts.values()) g.dispose();
    }
  } finally { setPicture(previous); material.dispose(); }
});

test('Akechidaira keeps the entire drive to the station open past the new coach and parking lamps', () => {
  const previous = getPicture(), material = new MeshBasicMaterial();
  try {
    setPicture('real');
    for (const archive of [true, false]) {
      const layout = route(archive, false, true), end = layout.course.poses.at(-1)!;
      const { yaw } = akechidairaApron(end, layout.street.akechidaira!), c = Math.cos(yaw), s = Math.sin(yaw);
      const b = new CityMeshBuilder(end.x, end.z);
      buildOpenGround(b, { ...layout, vegetationGroundHeightAt: () => end.y }, end.p, end.p + 1);
      const pieces = b.finish(), meshes = [...pieces.values()].map(g => new Mesh(g, material));
      for (let i = 0; i < b.flora.length; i += FLORA_STRIDE) {
        const x = b.flora[i + 1]! * c - b.flora[i + 3]! * s, z = b.flora[i + 1]! * s + b.flora[i + 3]! * c;
        assert.ok(Math.abs(x) > end.width + (16 - end.width) * Math.min(1, z / 24) + 3);
      }
      const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0));
      for (let z = 1; z < 64; z++) for (const x of [-2, 0, 2]) {
        ray.ray.origin.set(c * x + s * z, end.y + 16, c * z - s * x);
        const first = ray.intersectObjects(meshes)[0];
        assert.ok(first?.object instanceof Mesh && first.object.geometry === pieces.get('ground'));
      }
      for (const part of pieces.values()) part.dispose();
    }
  } finally { setPicture(previous); material.dispose(); }
});
