import test from 'node:test';
import { acrossGorge, hakoneGround } from '../src/game/three/period-city/hakone-ground';
import { yumotoGround } from '../src/game/three/period-city/yumoto-plan';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { runnerImport } from 'vite';
import * as THREE from 'three';
import { setTerrainRelief, type TerrainPose } from '../src/game/three/terrain';
import { courseDrawing } from '../src/game/drive/course';
import { localArcadeCourse } from '../src/game/drive/setup';
import { modulo } from '../src/game/rules';
import { createArcadeGround, createArcadeGroundField } from '../src/game/three/arcade-ground';
import { arcadePeriodScenery, periodCityOpenRuns, type PeriodSide } from '../src/game/three/period-city/layout';
import { QUAY } from '../src/game/three/period-city/open-ground';
import { mountainChannels } from '../src/game/three/period-city/mountain-bridge';
import { poseAt } from '../src/game/three/period-city/layout';
import { illustratedPort } from '../src/game/three/period-city/port-fronts';
import { illustratedApproach } from '../src/game/three/period-city/riverside';
import { streetScene } from '../src/game/three/period-city/street-scenes';
import { periodStreetTrack } from '../src/game/street/period-road';
import { publishedStreetBundle } from './helpers/published-street';

type Point = Pick<TerrainPose, 'x' | 'y' | 'z'>;
type Triangle = [Point, Point, Point];
const cross = (a: Point, b: Point, p: Point) => (b.x - a.x) * (p.z - a.z) - (b.z - a.z) * (p.x - a.x);

// The height difference between two planes reaches its maximum at a vertex
// of their overlap. Clip each real mesh facet to the road in plan view.
function intrusion(terrain: Triangle, road: Triangle) {
  let poly: Point[] = terrain;
  const det = cross(...road);
  for (let i = 0; i < 3; i++) {
    const a = road[i]!, b = road[(i + 1) % 3]!, output: Point[] = [];
    let prev = poly.at(-1)!, d = cross(a, b, prev) / det;
    for (const point of poly) {
      const next = cross(a, b, point) / det;
      if ((d < 0) !== (next < 0)) {
        const t = d / (d - next);
        output.push({ x: prev.x + t * (point.x - prev.x), y: prev.y + t * (point.y - prev.y), z: prev.z + t * (point.z - prev.z) });
      }
      if (next >= 0) output.push(point);
      prev = point; d = next;
    }
    if (!output.length) return -Infinity;
    poly = output;
  }
  let highest = -Infinity;
  const [a, b, c] = road;
  for (const p of poly) highest = Math.max(highest, p.y - a.y - ((b.y - a.y) * cross(c, a, p) + (c.y - a.y) * cross(a, b, p)) / det);
  return highest;
}

function checkRoad(poses: readonly TerrainPose[], group: THREE.Group) {
  // Index the actual drawn triangles, independent of the height sampler and the terrain lattice.
  const bins = new Map<number, Triangle[]>();
  const cell = (n: number) => Math.floor(n / 10);
  const visit = (tri: Triangle, callback: (key: number) => void) => {
    const [a, b, c] = tri;
    const right = cell(Math.max(a.x, b.x, c.x)), far = cell(Math.max(a.z, b.z, c.z));
    for (let x = cell(Math.min(a.x, b.x, c.x)); x <= right; x++)
      for (let z = cell(Math.min(a.z, b.z, c.z)); z <= far; z++) callback(x * 10000 + z);
  };
  for (const mesh of group.children as THREE.Mesh[]) {
    const position = mesh.geometry.getAttribute('position'), index = mesh.geometry.index!;
    const read = (i: number) => ({ x: position.getX(i), y: position.getY(i), z: position.getZ(i) });
    for (let i = 0; i < index.count; i += 3) {
      const tri: Triangle = [read(index.getX(i)), read(index.getX(i+1)), read(index.getX(i+2))];
      visit(tri, key => {
        const bin = bins.get(key);
        if (bin) bin.push(tri); else bins.set(key, [tri]);
      });
    }
    mesh.geometry.dispose();
  }
  let asphalt = 0, kerb = 0;
  for (let i = 1; i < poses.length; i++) for (const extra of [0, 1.65]) {
    const corner = (s: TerrainPose, side: number) => ({ x: s.x + Math.cos(s.heading) * side * (s.width + extra),
      y: s.y - (extra ? .015 : 0), z: s.z - Math.sin(s.heading) * side * (s.width + extra) });
    const a = poses[i-1]!, b = poses[i]!, l = corner(a,-1), r = corner(a,1), nl = corner(b,-1), nr = corner(b,1);
    for (const tri of [[l,nr,r],[l,nl,nr]] as Triangle[]) {
      let max = -Infinity;
      const candidates = new Set<Triangle>();
      visit(tri, key => {
        for (const terrain of bins.get(key) ?? []) candidates.add(terrain);
      });
      for (const terrain of candidates) max = Math.max(max, intrusion(terrain, tri));
      assert.ok(max < -.025, `at ${a.p} m, margin ${extra} m, terrain relative to road ${max} m`);
      if (Number.isFinite(max)) { if (extra) kerb++; else asphalt++; }
    }
  }
  return { asphalt, kerb };
}

for (const id of ['irohazaka-1986', 'nara-1986'] as const) test(`${id} hillside stays below the asphalt and kerb triangles`, async t => {
  const { module: { createSlopeTerrain } } = await runnerImport<typeof import('../src/game/three/terrain')>(
    fileURLToPath(new URL('../src/game/three/terrain.ts', import.meta.url)));
  t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 404 }));
  const track = periodStreetTrack(publishedStreetBundle(id).track);
  const poses = track.samples.map(s => ({ p: s.progressMm / 1000, x: -s.eastMm / 1000, z: s.northMm / 1000,
    y: s.elevationMm / 1000, heading: -s.headingMicroturn * 2 * Math.PI / 1e6, width: s.halfWidthMm / 1000 }));
  const scene = streetScene(id, false, true)!;
  // The Nara hillside ends where the nearest station leaves the forest. Keep
  // the lawn on the park side of the upper road, as in the race.
  // Match the race's metre-to-millimetre lookup, including the final wrap.
  const sectors = new Map(poses.map(({ p }) => {
    const mm = modulo(p, track.lengthMm / 1000) * 1000;
    let lo = 0, hi = track.samples.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >>> 1;
      if (track.samples[mid]!.progressMm <= mm) lo = mid; else hi = mid - 1;
    }
    return [p, track.samples[lo]!.sector];
  }));
  const district = (p: number, side: PeriodSide) => {
    const row = scene.districts[sectors.get(p)!]!;
    return side < 0 ? row.right : row.left;
  };
  const course = { poses, length: track.lengthMm / 1000, circuit: false };
  const slope = id === 'nara-1986' ? createSlopeTerrain(poses, [], p => district(p, -1) === 'forest' || district(p, 1) === 'forest',
    1, (p, side) => district(p, side) === 'park') : createSlopeTerrain(poses, mountainChannels(course, scene.crossings));
  if (id === 'irohazaka-1986') for (const bridge of scene.crossings) {
    const at = poseAt(course, bridge.p);
    // Both sides of the channel stay open under the deck. A circular dip
    // leaves a puddle in the middle and isolated water beyond each bank.
    for (let x = -25; x <= 25; x++) {
      const y = slope.heightAt(at.x + Math.cos(at.heading) * x, at.z - Math.sin(at.heading) * x);
      assert.ok(y < at.y - 8, 'channel blocked at ' + bridge.p + ' m, offset ' + x);
    }
  }
  const { asphalt, kerb } = checkRoad(poses, slope.group);
  if (id === 'irohazaka-1986') {
    // Full coverage, including the lower switchback at 4,784 m.
    assert.equal(asphalt, (poses.length - 1) * 2);
    assert.equal(kerb, asphalt);
  } else assert.ok(asphalt > 1200 && kerb > 1200 && kerb < 1600);
});

for (const id of [0, 2, 1]) test(`Arcade ${id} excludes asphalt and keeps the banks below both shoulders`, () => {
  const drive = localArcadeCourse(id), poses = courseDrawing(drive);
  const base = arcadePeriodScenery(id, drive.roadRevision, drive.periodWidths);
  const { districtAt, crossings, street, bankAt } = id === 1 ? illustratedPort(base) : illustratedApproach(base, id);
  const open = periodCityOpenRuns({ length: drive.finish, circuit: false, poses }, districtAt);
  const material = new THREE.MeshBasicMaterial();
  setTerrainRelief(bankAt);
  try {
    const rawField = createArcadeGroundField(poses, (p, side) => {
      const gorge = acrossGorge(crossings, p);
      const quay = open.some(r => r.district === 'quay' && r.side === side && p >= r.start - 4 && p <= r.end + 4);
      const sea = street?.seaPark, seaward = sea && side === sea.side && p >= sea.from - 4 && p <= sea.to + 4;
      const district = districtAt(p, side);
      return { flat: gorge || (street?.hakone1986 && yumotoGround(p, side).flat) || (street?.nikkoStations && side < 0 && p < 420) || seaward || ['harbour', 'freight-yard', 'quay'].includes(district),
        edge: gorge ? 0 : street?.hakone1986 ? yumotoGround(p, side).edge : district === 'ravine' ? .56 : quay ? QUAY.edge - .5 : seaward ? sea.edge - .5 : Infinity };
    });
    const course = { poses, length: drive.finish, circuit: false };
    const field = street?.hakone1986 ? hakoneGround(rawField, course) : rawField;
    const ground = createArcadeGround(poses, field, { strip: material, bank: material });
    const { asphalt, kerb } = checkRoad(poses, ground);
    assert.equal(asphalt, 0);
    assert.ok(kerb > (poses.length - 1) * 1.8, 'the banks still meet the shoulders except over open water');
  } finally { material.dispose(); setTerrainRelief(null); }
});
