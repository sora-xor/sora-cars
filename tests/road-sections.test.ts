import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sampleCourse, type DriveCourse } from '../src/game/drive/course';
import { arcadeCourse, localArcadeCourse, streetDriveRace } from '../src/game/drive/setup';
import { paintRoadLines } from '../src/game/road-lines';
import { roadSection, type RoadSection } from '../src/game/road-sections';
import { STREET_ASSET_MANIFEST } from '../src/game/street/asset-manifest';
import { periodStreetObjects, periodStreetTrack } from '../src/game/street/period-road';
import type { StreetRaceBundle } from '../src/game/street/session';

const streets = STREET_ASSET_MANIFEST.map(({ bundlePath }) => {
  const { track, objects, roster } = JSON.parse(readFileSync(new URL(`../public/${bundlePath}`, import.meta.url), 'utf8')) as StreetRaceBundle;
  return { track, objects, race: streetDriveRace(track, objects, roster) };
});
const courses = [...streets.map(({ race }) => race.course), ...[0, 1, 2].map(localArcadeCourse)];

function sectionAt(course: DriveCourse, p: number): RoadSection {
  return roadSection(course.id, p, sampleCourse(course, p).halfWidth, course.roadRevision);
}

function stripes(a: RoadSection, b = a, dash = true) {
  const lines: { from: number; to: number; colour: string }[] = [];
  paintRoadLines(a, b, dash, (from, to, colour) => lines.push({ from, to, colour }));
  return lines.sort((l, r) => l.from - r.from);
}

test('period streets and Arcade roads distinguish pavement, lanes and central reservations', () => {
  // Station in metres, full paved width, lane count, running width, central reservation.
  const sections: [string, number, number, number, number, number][] = [
    ['tokyo-1986', 100, 22, 6, 19.5, 1],
    ['tokyo-1986', 2000, 24, 8, 22.75, .5],
    ['kyoto-1986', 2500, 15, 4, 13.3, .7],
    ['kyoto-1986', 4600, 14, 2, 7, 6],
    ['nara-1986', 500, 6, 1, 3.5, 0],
    ['nara-1986', 4000, 6.6, 2, 6, 0],
    ['aizu-wakamatsu-1986', 1300, 6.5, 2, 5.5, 0],
    ['irohazaka-1986', 1000, 8, 2, 7, 0],
    ['arcade-0', 700, 5.8, 2, 5.5, 0],
    ['arcade-1', 1200, 8, 2, 7, 0],
    ['arcade-2', 1900, 5.7, 2, 5.5, 0],
  ];
  for (const [id, p, paved, lanes, running, centre] of sections) {
    const course = courses.find(c => c.id === id)!;
    const section = sectionAt(course, p);
    assert.equal(sampleCourse(course, p).halfWidth * 2, paved, id);
    assert.equal(section.lanes, lanes, id);
    assert.equal(section.inner * 2, centre, id);
    assert.ok(Math.abs((section.edge - section.inner) * 2 - running) < 1e-9, id);
  }
});

test('Harbor junctions stay on the same streets on both alignments', () => {
  const original = arcadeCourse(1), pier = localArcadeCourse(1);
  assert.equal(sectionAt(pier, 2100).lanes, 4);
  assert.equal(sectionAt(original, 2100).lanes, 2);
  assert.equal(sectionAt(original, 2300).lanes, 4);
});

test('stripes leave at least 2.75 m per lane on every road, including tapered sections', () => {
  for (const course of courses) {
    if (course.wraps) assert.equal(course.halfWidth[0], course.halfWidth.at(-1), course.id);
    for (const [i, p] of course.stations.entries()) {
      const half = course.halfWidth[i]!, here = `${course.id} at ${p} m`;
      // Each kerb moves at most 1 m in 16 m, allowing for whole-mm rounding.
      if (i) assert.ok(Math.abs(half - course.halfWidth[i - 1]!) <= (p - course.stations[i - 1]!) / 16 + .001, here);
      const section = roadSection(course.id, p, half, course.roadRevision), { lanes, edge, inner } = section;
      const lines = stripes(section);
      assert.ok(edge <= half && edge > inner && inner >= 0, here);
      if (lanes === 1) {
        assert.equal(lines.length, 0, here);
        assert.ok(edge * 2 >= 2.75, here);
        continue;
      }
      const right = lines.map(line => line.from).filter(x => x >= 0);
      assert.equal(right.length, lanes / 2 + 1, here);
      assert.equal(right[0], inner, here);
      assert.equal(right.at(-1), edge, here);
      for (let j = 1; j < right.length; j++) assert.ok(right[j]! - right[j - 1]! >= 2.75 - 1e-9, here);
      assert.equal(lines.length, lanes + (inner ? 2 : 1), here);
      for (const [j, line] of lines.entries()) assert.equal(line.from + lines[lines.length - 1 - j]!.from, 0, here);
    }
  }
});

test('the uphill divider is dashed white, two-way centre lines are solid, and paint breaks at lane changes', () => {
  const shijo = roadSection('kyoto-1986', 2500, 7.5);
  assert.deepEqual(stripes(shijo).map(line => line.from), [-7, -3.6, -.35, .35, 3.6, 7]);
  const uphill = roadSection('irohazaka-1986', 1000, 4);
  assert.deepEqual(stripes(uphill).map(line => line.colour), ['white', 'white', 'white']);
  assert.deepEqual(stripes(uphill, uphill, false).map(line => line.from), [-3.5, 3.5]);
  const climb = roadSection('nara-1986', 4000, 3.3);
  assert.deepEqual(stripes(climb, climb, false).map(line => line.colour), ['white', 'yellow', 'white']);
  const broad = roadSection('tokyo-1986', 2000, 12), taper = roadSection('tokyo-1986', 2005, 11.5);
  assert.notEqual(broad.edge, taper.edge);
  assert.deepEqual(stripes(broad, taper).map(line => line.to), stripes(taper).map(line => line.from));
  assert.deepEqual(stripes(broad, roadSection('tokyo-1986', 2005, 9)), []);
});

test('Street race props omit the planters, preserve ordering and fit across their full collision footprints', () => {
  for (const { track, objects, race } of streets) {
    const start = sectionAt(race.course, 0);
    if (start.lanes > 1) for (const car of race.cars) assert.equal(Math.abs(car.d), start.inner + start.pitch / 2);
    const road = periodStreetTrack(track), placements = periodStreetObjects(track, objects);
    const legacy = periodStreetObjects(track, objects, 3);
    assert.deepEqual(legacy.map(o => o.id), objects.map(o => o.id));
    assert.deepEqual(placements, legacy.filter(o => o.kind !== 'tree_planter'));
    assert.ok(placements.length < legacy.length);
    assert.equal(race.props.length, placements.length);
    assert.ok(race.props.every(o => o.kind !== 'planter'));
    assert.deepEqual(road.samples.map(s => s.halfWidthMm / 1000), [...race.course.halfWidth]);
    for (const [i, object] of placements.entries()) {
      const { s, d, halfWidth, halfLength } = race.props[i]!;
      assert.deepEqual([s, d], [object.progressMm / 1000, object.lateralMm / 1000]);
      // The road edge interpolates linearly between stations. Check both ends and every interior knot.
      const inside = race.course.stations.filter(p => Math.abs(p - s) < halfLength);
      for (const p of [s - halfLength, ...inside, s + halfLength]) {
        assert.ok(Math.abs(d) + halfWidth <= sampleCourse(race.course, p).halfWidth + 1e-9, `${track.id} ${object.id}`);
      }
    }
  }
});
