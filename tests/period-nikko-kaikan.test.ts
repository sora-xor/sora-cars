import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { courseDrawing } from '../src/game/drive/course';
import { localArcadeCourse } from '../src/game/drive/setup';
import { FLORA_STRIDE } from '../src/game/three/period-city/flora';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { arcadePeriodScenery, createPeriodCityLayout, periodCityRouteFrame, poseAt } from '../src/game/three/period-city/layout';
import { kaikanMarker, nikkoKaikan } from '../src/game/three/period-city/nikko-kaikan';

const drive = localArcadeCourse(2), course = { poses: courseDrawing(drive), length: drive.finish, circuit: false };
const plan = arcadePeriodScenery(2, drive.roadRevision, drive.periodWidths), frame = periodCityRouteFrame(course, 124);
const layout = createPeriodCityLayout(course, { ...plan, real: true, groundHeightAt(x, z) {
  const station = frame(x, z);
  return station ? poseAt(course, station.p).y - .08 : null;
} });
const at = poseAt(course, 2315), c = Math.cos(at.heading + .62), s = Math.sin(at.heading + .62);
const x0 = at.x + Math.cos(at.heading) * 56, z0 = at.z - Math.sin(at.heading) * 56, y0 = layout.groundHeightAt(x0, z0)!;
const point = (x: number, y: number, z: number) => new Vector3(x0 + c * x + s * z, y0 + y, z0 - s * x + c * z);

test('only the reconstructed course owns the 1972 hall, in one chunk behind its car park', t => {
  const b = new CityMeshBuilder(0, 0);
  nikkoKaikan(b, { ...layout, street: { ...layout.street, nikkoStations: undefined } }, 2280, 2390);
  nikkoKaikan(b, layout, 2280, 2315);
  nikkoKaikan(b, layout, 2316, 2390);
  assert.equal(b.triangles, 0);
  const window = b.window;
  nikkoKaikan(b, layout, 2315, 2316);
  assert.equal(b.window, window);
  const parts = b.finish();
  t.after(() => { for (const part of parts.values()) part.dispose(); });
  assert.ok(parts.has('glass') && parts.has('roof') && parts.has('metal'));
  function setback(x: number, z: number) {
    const a = frame(x, z)!;
    assert.ok(a.side === 1 && a.p >= 2268 && a.p <= 2402 && a.beyond + poseAt(course, a.p).width >= 39.97,
      JSON.stringify(a));
  }
  for (const g of parts.values()) {
    const vertices = g.getAttribute('position');
    assert.ok(vertices.array.every(Number.isFinite));
    for (let i = 0; i < vertices.count; i++) setback(vertices.getX(i), vertices.getZ(i));
  }
  for (let i = 0; i < b.flora.length; i += FLORA_STRIDE) setback(b.flora[i + 1]!, b.flora[i + 3]!);
});

test('the paved approach rises from the sloping road terrace to the doors below a split gable', t => {
  const b = new CityMeshBuilder(0, 0);
  nikkoKaikan(b, layout, 2315, 2316);
  const parts = b.finish(), mat = new MeshBasicMaterial({ side: DoubleSide });
  t.after(() => { mat.dispose(); for (const part of parts.values()) part.dispose(); });
  const down = new Vector3(0, -1, 0);
  const court = (['ground', 'wall'] as const).map(k => new Mesh(parts.get(k)!, mat));
  const p = poseAt(course, 2304);
  const gate = new Vector3(p.x + 40 * Math.cos(p.heading), y0 + 2, p.z - 40 * Math.sin(p.heading));
  const path = (a: Vector3) => {
    const hit = new Raycaster(a, down).intersectObjects(court)[0];
    assert.ok(hit, 'gap on the way to the front doors');
    return hit.point.y;
  };
  let previous = p.y - .03;
  for (let j = 1; j <= 100; j++) {
    const h = path(gate.clone().lerp(point(0, 2, -6.7), j / 100));
    assert.ok(h >= previous - .003 && h - previous < .17);
    previous = h;
  }
  for (let z = -6.67; z < -1.4; z += .07) {
    const h = path(point(1.15, 2, z));
    assert.ok(h >= previous - .009 && h - previous < .17);
    previous = h;
  }
  assert.ok(Math.abs(previous - y0 - .85) < .01);
  const steel = new Mesh(parts.get('metal')!, mat);
  for (const x of [-2.6, 0, 2.6]) {
    const hit = new Raycaster(point(x, 21, -1.2), down).intersectObject(steel)[0];
    if (x === 0) assert.ok(!hit || hit.point.y - y0 < 17.2);
    else assert.ok(hit && hit.point.y - y0 > 18.9);
  }
});

test('the vertical hall marker keeps seven upright glyphs on every face and restores the print frame', t => {
  const b = new CityMeshBuilder(0, 0), print = b.print;
  kaikanMarker(b, 0, 0);
  assert.equal(b.print, print);
  const parts = b.finish();
  t.after(() => { for (const part of parts.values()) part.dispose(); });
  assert.equal(parts.get('sign')!.getAttribute('position').count, 4 * 7 * 4);
});
