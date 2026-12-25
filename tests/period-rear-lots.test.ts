import assert from 'node:assert/strict';
import test from 'node:test';
import { buildLot } from '../src/game/three/period-city/buildings';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { periodStreetTrack } from '../src/game/street/period-road';
import { streetSampleIndexAtPosition } from '../src/game/street/track';
import { getPicture, setPicture } from '../src/game/three/graphics';
import { createPeriodCityLayout, type PeriodLot, type PeriodSide } from '../src/game/three/period-city/layout';
import { streetScene } from '../src/game/three/period-city/street-scenes';
import { publishedStreetBundle } from './helpers/published-street';

// The facade faces -Z. A wall built at the road edge from a second-row
// address used to project through the entire first row, including the
// counters and door of the Sanjō confectioner.
function sample(typology: 'house' | 'ministry', row: PeriodLot['row'], seed: number, clearance = row === 1 ? 8 : 23): PeriodLot {
  const width = typology === 'house' ? 9 : 24, depth = 12;
  return { id: 'rear', seed, typology, district: 'residential', row, side: 1, p: 780,
    x: 0, z: 0, yaw: 0, clearance, width, depth, storeys: 2, base: 0, rise: 0,
    footprint: { x: 0, z: depth / 2, yaw: 0, halfX: width / 2, halfZ: depth / 2 } };
}

function nearest(lot: PeriodLot) {
  const b = new CityMeshBuilder(0, 0);
  buildLot(b, { ...lot, x: 0, z: 0, yaw: 0 }, []);
  let min = Infinity;
  for (const g of b.finish().values()) {
    g.computeBoundingBox();
    min = Math.min(min, g.boundingBox!.min.z);
    g.dispose();
  }
  assert.ok(Number.isFinite(min));
  return min;
}

test('only street-facing lots put their walls, gates and shelters at the kerb', t => {
  const previous = getPicture();
  t.after(() => setPicture(previous));
  for (const kind of ['house', 'ministry'] as const) {
    for (const picture of ['pixel', 'clean'] as const) {
      setPicture(picture);
      assert.ok(nearest(sample(kind, 1, 9)) < -5.8, 'the front wall remains');
    }
    // Real has a recessed civic gateway and keeps all rear yards off the street.
    setPicture('real');
    assert.ok(nearest(sample(kind, 1, 9, kind === 'ministry' ? 10 : 8)) < -5.8, 'the front wall remains');
    for (const row of [2, 3, 4] as const) for (let seed = 1; seed <= 12; seed++) {
      assert.ok(nearest(sample(kind, row, seed)) >= (kind === 'house' ? -1 : -2.61), kind + ' in row ' + row);
    }
  }
});

function street(id: string, real: boolean) {
  const options = { real, groundHeightAt: () => 0 };
  const track = periodStreetTrack(publishedStreetBundle(id).track), scene = streetScene(id, false, real)!;
  const poses = track.samples.map(s => ({ p: s.progressMm / 1000, x: -s.eastMm / 1000, z: s.northMm / 1000,
    y: s.elevationMm / 1000, width: s.halfWidthMm / 1000, heading: -s.headingMicroturn * 2 * Math.PI / 1e6 }));
  const course = { length: track.lengthMm / 1000, circuit: track.topology === 'circuit', poses };
  const districtAt = (p: number, side: PeriodSide) => {
    const d = scene.districts[track.samples[streetSampleIndexAtPosition(track, p * 1000)]!.sector]!;
    return scene.overrides?.find(o => o.side === side && o.from <= p && p < o.to)?.district ?? (side === 1 ? d.left : d.right);
  };
  return createPeriodCityLayout(course, { ...scene, ...options, districtAt });
}

test('the rear houses at Zeitaku Mame and ministries at police headquarters respect the reserved frontage in every picture', t => {
  const previous = getPicture();
  t.after(() => setPicture(previous));
  for (const [id, typology, stations] of [
    ['nara-1986', 'house', [771.82, 783.54]],
    ['tokyo-1986', 'ministry', [3568.06, 3643.51]],
  ] as const) {
    for (const real of [false, true]) {
      const { lots } = street(id, real);
      for (const p of stations) {
        const lot = lots.find(l => l.side === 1 && l.row === 2 && Math.abs(l.p - p) < .01);
        assert.ok(lot && lot.typology === typology, id + ' rear building at ' + p);
        for (const picture of real ? ['real'] as const : ['pixel', 'clean'] as const) {
          setPicture(picture);
          assert.ok(nearest(lot) >= (typology === 'house' ? -1 : -2.61), picture + ' lot ' + lot.id);
        }
      }
    }
  }
});
